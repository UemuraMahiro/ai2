package main

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"reflect"
	"testing"
	"time"
)

func unitStore(t *testing.T) *Store {
	t.Helper()
	return &Store{
		data: Envelope{
			Version: 3, Orders: []Order{}, Submissions: []Submission{},
			Resources: []Resource{
				{ID: "LINE-1", ResourceType: "line", Name: "original", Location: "Tokyo", PlanName: unitPointer("standard")},
				{ID: "ROUTER-1", ResourceType: "router", Name: "original", Location: "Tokyo", ModelName: unitPointer("standard")},
			},
		},
		path: filepath.Join(t.TempDir(), "orders.json"), log: io.Discard,
		now: func() time.Time { return time.Date(2026, 1, 2, 0, 0, 0, 123456789, time.UTC) },
	}
}

func unitJSON(t *testing.T, value any) string {
	t.Helper()
	body, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	return string(body)
}

func unitAssertSavedEnvelope(t *testing.T, s *Store, expected Envelope) {
	t.Helper()
	body, err := os.ReadFile(s.path)
	if err != nil {
		t.Fatalf("read saved envelope: %v", err)
	}
	var saved Envelope
	if err := json.Unmarshal(body, &saved); err != nil {
		t.Fatalf("decode saved envelope: %v", err)
	}
	if err := validateEnvelope(saved); err != nil {
		t.Fatalf("invalid saved envelope: %v", err)
	}
	// Compare JSON values independently of Raw fields and object key order.
	var actualValue, expectedValue any
	if err := json.Unmarshal(body, &actualValue); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal([]byte(unitJSON(t, expected)), &expectedValue); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(actualValue, expectedValue) {
		t.Fatalf("saved envelope differs from expected orders, resources, or submissions:\ngot: %s\nwant: %s",
			body, unitJSON(t, expected))
	}
}

func TestUnitWithdrawGuardsAndClockBoundary(t *testing.T) {
	for _, tt := range []struct {
		name    string
		history []string
		delta   time.Duration
		code    string
		status  int
		saves   bool
	}{
		{"received-equal", []string{"received"}, 0, "", 0, true},
		{"processing-after", []string{"received", "processing"}, time.Nanosecond, "", 0, true},
		{"received-before", []string{"received"}, -time.Nanosecond, "CLOCK_INCONSISTENT", 409, false},
		{"processing-before", []string{"received", "processing"}, -time.Nanosecond, "CLOCK_INCONSISTENT", 409, false},
		{"completed-before-clock-check", []string{"received", "processing", "completed"}, -time.Nanosecond, "ORDER_NOT_WITHDRAWABLE", 409, false},
		{"withdrawn-retry-before-clock-check", []string{"received", "withdrawn"}, -time.Nanosecond, "", 0, false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			s := unitStore(t)
			original := unitOrder("ORDER-1", "line", "create", "", tt.history...)
			other := unitOrder("ORDER-2", "router", "create", "", "received")
			s.data.Orders = []Order{original, other}
			before := unitJSON(t, s.data)
			resources := unitJSON(t, s.data.Resources)
			at, err := utcInstant(original.UpdatedAt)
			if err != nil {
				t.Fatal(err)
			}
			calls := 0
			s.now = func() time.Time { calls++; return at.Add(tt.delta) }
			order, appErr := s.withdraw(original.ID)
			if tt.code != "" {
				if appErr == nil || appErr.Code != tt.code || appErr.Status != tt.status {
					t.Fatalf("want %s/%d, got %v", tt.code, tt.status, appErr)
				}
			} else if appErr != nil {
				t.Fatal(appErr)
			}
			if !tt.saves {
				if unitJSON(t, s.data) != before {
					t.Fatal("guard/retry changed stored state")
				}
				wantCalls := 1
				if original.Status == "completed" || original.Status == "withdrawn" {
					wantCalls = 0
				}
				if calls != wantCalls {
					t.Fatalf("clock called %d times, want %d", calls, wantCalls)
				}
				return
			}
			if calls != 1 || order.Status != "withdrawn" || len(order.History) != len(original.History)+1 ||
				order.UpdatedAt != at.Add(tt.delta).Format(time.RFC3339Nano) ||
				order.History[len(order.History)-1].OccurredAt != order.UpdatedAt {
				t.Fatalf("withdraw result/clock mismatch: %+v, calls=%d", order, calls)
			}
			if unitJSON(t, order.Detail) != unitJSON(t, original.Detail) ||
				unitJSON(t, s.data.Resources) != resources || !reflect.DeepEqual(s.data.Orders[1], other) {
				t.Fatal("withdraw changed attributes, inventory, or another order")
			}
			persisted, err := os.ReadFile(s.path)
			if err != nil || string(persisted) != unitJSON(t, s.data) {
				t.Fatalf("persisted result differs: %v", err)
			}
			first := unitJSON(t, s.data)
			s.now = func() time.Time { t.Fatal("retry must not read clock"); return time.Time{} }
			retry, retryErr := s.withdraw(original.ID)
			if retryErr != nil || !reflect.DeepEqual(retry, order) || unitJSON(t, s.data) != first {
				t.Fatal("retry changed withdrawal history or timestamp")
			}
		})
	}
	s := unitStore(t)
	if _, err := s.withdraw("MISSING"); err == nil || err.Code != "ORDER_NOT_FOUND" || err.Status != 404 {
		t.Fatalf("missing order: %v", err)
	}
}

func TestUnitWritesFailWithoutMemoryCommit(t *testing.T) {
	for _, operation := range []string{"withdraw", "create"} {
		t.Run(operation, func(t *testing.T) {
			s := unitStore(t)
			s.data.Orders = []Order{unitOrder("ORDER-1", "line", "create", "", "received")}
			before := unitJSON(t, s.data)
			// 存在しない親ディレクトリで保存を確実に失敗させ、実データには触れない。
			s.path = filepath.Join(t.TempDir(), "missing-parent", "orders.json")
			var appErr *AppError
			if operation == "withdraw" {
				_, appErr = s.withdraw("ORDER-1")
			} else {
				_, _, appErr = s.createOrder(CreateOrderRequest{
					ResourceType: "line", RequestType: "create",
					Attributes: map[string]string{"name": "new", "location": "Tokyo", "plan_name": "plan"},
				}, "00000000-0000-4000-8000-000000000001")
			}
			if appErr == nil || appErr.Code != "DATA_WRITE_FAILED" || appErr.Status != 500 {
				t.Fatalf("write failure not surfaced: %v", appErr)
			}
			if unitJSON(t, s.data) != before {
				t.Fatal("failed save changed orders, inventory, submissions, or history")
			}
		})
	}
}

func TestUnitCreateRequestVariantsAndReplay(t *testing.T) {
	for _, kind := range []string{"line", "router"} {
		for _, requestType := range []string{"create", "change", "delete"} {
			t.Run(kind+"/"+requestType, func(t *testing.T) {
				s := unitStore(t)
				existing := unitOrder("EXISTING-1", "line", "create", "", "received")
				existingSubmission := Submission{
					Key: "00000000-0000-4000-8000-000000000002", OrderID: existing.ID,
				}
				s.data.Orders = []Order{existing}
				s.data.Submissions = []Submission{existingSubmission}
				request := CreateOrderRequest{ResourceType: kind, RequestType: requestType}
				if requestType != "create" {
					id := "LINE-1"
					if kind == "router" {
						id = "ROUTER-1"
					}
					request.ResourceID = &id
				}
				if requestType != "delete" {
					key := "plan_name"
					if kind == "router" {
						key = "model_name"
					}
					request.Attributes = map[string]string{"name": " new ", "location": " Tokyo ", key: " standard "}
				}
				resources := unitJSON(t, s.data.Resources)
				expected := s.data
				calls := 0
				at := s.now()
				s.now = func() time.Time { calls++; return at }
				key := "00000000-0000-4000-8000-000000000001"
				order, status, err := s.createOrder(request, key)
				if err != nil || status != 201 {
					t.Fatalf("create status=%d error=%v", status, err)
				}
				if calls != 1 || order.ID != "ORDER-DEMO-0001" || order.Status != "received" ||
					order.AppliedAt != order.UpdatedAt || len(order.History) != 1 ||
					order.History[0].Status != "received" || order.History[0].OccurredAt != at.Format(time.RFC3339Nano) {
					t.Fatalf("incorrect initial order: %+v, clock calls=%d", order, calls)
				}
				if err := validateOrder(order); err != nil {
					t.Fatalf("generated order violates model: %v", err)
				}
				if requestType == "change" && (!reflect.DeepEqual(order.Detail.ChangedFields, []string{"name"}) || order.Detail.Before["name"] != "original") {
					t.Fatalf("change snapshot/diff: %+v", order.Detail)
				}
				if requestType == "delete" && (order.Detail.Before["name"] != "original" || order.Detail.After != nil) {
					t.Fatalf("delete snapshot: %+v", order.Detail)
				}
				if requestType != "delete" && order.Detail.After["name"] != "new" {
					t.Fatal("attributes were not trimmed")
				}
				if unitJSON(t, s.data.Resources) != resources || len(s.data.Submissions) != 2 ||
					s.data.Submissions[0] != existingSubmission ||
					s.data.Submissions[1] != (Submission{Key: key, OrderID: order.ID}) {
					t.Fatal("inventory mutated or submission not linked")
				}
				expected.Orders = []Order{existing, order}
				expected.Submissions = []Submission{existingSubmission, {Key: key, OrderID: order.ID}}
				unitAssertSavedEnvelope(t, s, expected)
				beforeRetry := unitJSON(t, s.data)
				retry, retryStatus, retryErr := s.createOrder(request, key)
				if retryErr != nil || retryStatus != 200 || !reflect.DeepEqual(order, retry) ||
					unitJSON(t, s.data) != beforeRetry || calls != 1 {
					t.Fatalf("replay mutated order: status=%d error=%v calls=%d", retryStatus, retryErr, calls)
				}
				unitAssertSavedEnvelope(t, s, expected)
				if requestType != "delete" {
					request.Attributes["name"] = "different"
				} else {
					request.RequestType = "change"
					request.Attributes = map[string]string{"name": "different", "location": "Tokyo"}
					if kind == "line" {
						request.Attributes["plan_name"] = "standard"
					} else {
						request.Attributes["model_name"] = "standard"
					}
				}
				_, _, conflict := s.createOrder(request, key)
				if conflict == nil || conflict.Code != "IDEMPOTENCY_KEY_CONFLICT" || conflict.Status != 409 ||
					unitJSON(t, s.data) != beforeRetry {
					t.Fatalf("different replay not rejected without mutation: %v", conflict)
				}
				unitAssertSavedEnvelope(t, s, expected)
			})
		}
	}
}

func TestUnitReplayRejectsDifferentResourceID(t *testing.T) {
	for _, kind := range []string{"line", "router"} {
		for _, requestType := range []string{"change", "delete"} {
			t.Run(kind+"/"+requestType, func(t *testing.T) {
				s := unitStore(t)
				firstID, secondID := "LINE-1", "LINE-2"
				resource := s.data.Resources[0]
				if kind == "router" {
					firstID, secondID = "ROUTER-1", "ROUTER-2"
					resource = s.data.Resources[1]
				}
				resource.ID = secondID
				s.data.Resources = append(s.data.Resources, resource)
				request := CreateOrderRequest{
					ResourceType: kind, RequestType: requestType, ResourceID: unitPointer(firstID),
				}
				if requestType == "change" {
					attribute := "plan_name"
					if kind == "router" {
						attribute = "model_name"
					}
					request.Attributes = map[string]string{
						"name": "changed", "location": "Tokyo", attribute: "standard",
					}
				}
				key := "00000000-0000-4000-8000-000000000001"
				order, status, err := s.createOrder(request, key)
				if err != nil || status != 201 {
					t.Fatalf("initial request: status=%d error=%v", status, err)
				}
				before := unitJSON(t, s.data)
				expected := s.data
				unitAssertSavedEnvelope(t, s, expected)
				s.now = func() time.Time { t.Fatal("replay must not read clock"); return time.Time{} }
				retry, retryStatus, retryErr := s.createOrder(request, key)
				if retryErr != nil || retryStatus != 200 || !reflect.DeepEqual(retry, order) {
					t.Fatalf("same resource replay: status=%d error=%v", retryStatus, retryErr)
				}
				// Only the target ID changes; both targets exist and have identical attributes.
				request.ResourceID = unitPointer(secondID)
				_, _, conflict := s.createOrder(request, key)
				if conflict == nil || conflict.Code != "IDEMPOTENCY_KEY_CONFLICT" || conflict.Status != 409 {
					t.Fatalf("different resource replay must return 409 conflict: %v", conflict)
				}
				if unitJSON(t, s.data) != before {
					t.Fatal("replay changed orders, resources, submissions, timestamps, or history")
				}
				unitAssertSavedEnvelope(t, s, expected)
			})
		}
	}
}

func TestUnitCreateRejectsInvalidInput(t *testing.T) {
	for _, tt := range []struct {
		name    string
		request CreateOrderRequest
		code    string
		status  int
	}{
		{"unknown-kind", CreateOrderRequest{ResourceType: "other", RequestType: "create"}, "INVALID_INPUT", 400},
		{"unknown-request", CreateOrderRequest{ResourceType: "line", RequestType: "other"}, "INVALID_INPUT", 400},
		{"create-assigned-ID", CreateOrderRequest{ResourceType: "line", RequestType: "create", ResourceID: unitPointer("LINE-1")}, "INVALID_INPUT", 400},
		{"create-missing-attributes", CreateOrderRequest{ResourceType: "line", RequestType: "create"}, "INVALID_INPUT", 400},
		{"change-null-ID", CreateOrderRequest{ResourceType: "line", RequestType: "change"}, "INVALID_INPUT", 400},
		{"delete-invalid-ID", CreateOrderRequest{ResourceType: "line", RequestType: "delete", ResourceID: unitPointer("bad/id")}, "INVALID_INPUT", 400},
		{"delete-attributes", CreateOrderRequest{ResourceType: "line", RequestType: "delete", ResourceID: unitPointer("LINE-1"), Attributes: map[string]string{"name": "extra"}}, "INVALID_INPUT", 400},
		{"missing-resource", CreateOrderRequest{ResourceType: "line", RequestType: "delete", ResourceID: unitPointer("MISSING")}, "RESOURCE_NOT_FOUND", 404},
		{"wrong-resource-kind", CreateOrderRequest{ResourceType: "router", RequestType: "delete", ResourceID: unitPointer("LINE-1")}, "RESOURCE_NOT_FOUND", 404},
		{"change-no-difference", CreateOrderRequest{ResourceType: "line", RequestType: "change", ResourceID: unitPointer("LINE-1"), Attributes: map[string]string{"name": " original ", "location": " Tokyo ", "plan_name": " standard "}}, "INVALID_INPUT", 400},
	} {
		t.Run(tt.name, func(t *testing.T) {
			s := unitStore(t)
			before := unitJSON(t, s.data)
			_, _, err := s.createOrder(tt.request, "00000000-0000-4000-8000-000000000001")
			if err == nil || err.Code != tt.code || err.Status != tt.status || unitJSON(t, s.data) != before {
				t.Fatalf("want %s/%d without mutation, got %v", tt.code, tt.status, err)
			}
		})
	}
}

func TestUnitOrderIDAllocation(t *testing.T) {
	s := &Store{data: Envelope{Orders: []Order{{ID: "ORDER-DEMO-0001"}, {ID: "ORDER-DEMO-0003"}}}}
	if got := s.nextOrderID(); got != "ORDER-DEMO-0002" {
		t.Fatalf("must choose smallest unused ID, got %s", got)
	}
	s.data.Orders = make([]Order, 9999)
	for i := 1; i <= 9999; i++ {
		s.data.Orders[i-1].ID = fmt.Sprintf("ORDER-DEMO-%04d", i)
	}
	if got := s.nextOrderID(); got != "ORDER-DEMO-10000" {
		t.Fatalf("ID must grow beyond four digits: %s", got)
	}
}

func TestUnitResourceDetailExactMatchAndPaging(t *testing.T) {
	s := unitStore(t)
	for i := 1; i <= 25; i++ {
		s.data.Orders = append(s.data.Orders, unitOrder(fmt.Sprintf("ORDER-DEMO-%04d", i), "line", "change", "LINE-1", "received"))
	}
	s.data.Orders = append(s.data.Orders,
		unitOrder("OTHER", "line", "change", "LINE-10", "received"),
		unitOrder("UNASSIGNED", "line", "create", "", "received"))
	before := unitJSON(t, s.data)
	detail, err := s.resourceDetail("LINE-1", 999, 20)
	if err != nil || detail.Resource.Name != "original" || detail.Orders.Total != 25 ||
		detail.Orders.Page != 2 || len(detail.Orders.Items) != 5 ||
		detail.Orders.Items[0].ID != "ORDER-DEMO-0021" || detail.Orders.Items[4].ID != "ORDER-DEMO-0025" {
		t.Fatalf("exact related orders/pagination: %+v, %v", detail, err)
	}
	empty, emptyErr := s.resourceDetail("ROUTER-1", 999, 20)
	if emptyErr != nil || empty.Orders.Items == nil || empty.Orders.Total != 0 || empty.Orders.Page != 1 {
		t.Fatalf("resource without history: %+v, %v", empty, emptyErr)
	}
	if _, err := s.resourceDetail("MISSING", 1, 20); err == nil || err.Code != "RESOURCE_NOT_FOUND" {
		t.Fatalf("missing resource: %v", err)
	}
	if unitJSON(t, s.data) != before {
		t.Fatal("detail read changed saved state")
	}
}

// 状態ごとに発生日時を変えた履歴を作る。最初の時刻を申請日時、最後の時刻を更新日時とする。
func unitTimedOrder(id, kind, request, resource string, events ...Event) Order {
	statuses := make([]string, 0, len(events))
	for _, event := range events {
		statuses = append(statuses, event.Status)
	}
	order := unitOrder(id, kind, request, resource, statuses...)
	for i, event := range events {
		order.History[i].OccurredAt = event.OccurredAt
	}
	order.AppliedAt = events[0].OccurredAt
	order.UpdatedAt = events[len(events)-1].OccurredAt
	return order
}

// F5の各行の状態・リソース・更新日時、F6の各イベントの状態・発生日時を完全な値の列で照合する。
func TestUnitDashboardActivityFieldValues(t *testing.T) {
	at := func(hour int) string { return fmt.Sprintf("2026-01-01T%02d:00:00Z", hour) }
	s := unitStore(t)
	s.data.Orders = []Order{
		unitTimedOrder("P1", "router", "change", "ROUTER-1", Event{"received", at(1)}, Event{"processing", at(5)}),
		unitTimedOrder("R1", "line", "create", "", Event{"received", at(4)}),
		unitTimedOrder("R2", "line", "delete", "LINE-1", Event{"received", at(3)}),
		unitTimedOrder("W1", "line", "change", "LINE-1", Event{"received", at(2)}, Event{"withdrawn", at(6)}),
		unitTimedOrder("P2", "line", "change", "LINE-1", Event{"received", at(0)}, Event{"processing", at(1)}),
		unitTimedOrder("R3", "router", "create", "", Event{"received", at(0)}),
	}
	before := unitJSON(t, s.data)

	dashboard := s.dashboard()
	if dashboard.Counts != (DashboardCounts{Received: 3, Processing: 2}) {
		t.Errorf("UT-DA-010 dashboard counts: got=%+v want received=3 processing=2", dashboard.Counts)
	}
	wantItems := []DashboardItem{
		{OrderID: "P1", ResourceID: "ROUTER-1", ResourceType: "router", RequestType: "change", Status: "processing", UpdatedAt: at(5)},
		{OrderID: "R1", ResourceID: "", ResourceType: "line", RequestType: "create", Status: "received", UpdatedAt: at(4)},
		{OrderID: "R2", ResourceID: "LINE-1", ResourceType: "line", RequestType: "delete", Status: "received", UpdatedAt: at(3)},
		{OrderID: "P2", ResourceID: "LINE-1", ResourceType: "line", RequestType: "change", Status: "processing", UpdatedAt: at(1)},
		{OrderID: "R3", ResourceID: "", ResourceType: "router", RequestType: "create", Status: "received", UpdatedAt: at(0)},
	}
	if !reflect.DeepEqual(dashboard.Items, wantItems) {
		t.Errorf("UT-DA-011 dashboard items:\n got=%+v\nwant=%+v", dashboard.Items, wantItems)
	}

	activity := s.activity(1, 20)
	wantEvents := []ActivityItem{
		{OrderID: "W1", Status: "withdrawn", ResourceID: "LINE-1", ResourceType: "line", RequestType: "change", OccurredAt: at(6), EventIndex: 1},
		{OrderID: "P1", Status: "processing", ResourceID: "ROUTER-1", ResourceType: "router", RequestType: "change", OccurredAt: at(5), EventIndex: 1},
		{OrderID: "R1", Status: "received", ResourceID: "", ResourceType: "line", RequestType: "create", OccurredAt: at(4), EventIndex: 0},
		{OrderID: "R2", Status: "received", ResourceID: "LINE-1", ResourceType: "line", RequestType: "delete", OccurredAt: at(3), EventIndex: 0},
		{OrderID: "W1", Status: "received", ResourceID: "LINE-1", ResourceType: "line", RequestType: "change", OccurredAt: at(2), EventIndex: 0},
		{OrderID: "P1", Status: "received", ResourceID: "ROUTER-1", ResourceType: "router", RequestType: "change", OccurredAt: at(1), EventIndex: 0},
		{OrderID: "P2", Status: "processing", ResourceID: "LINE-1", ResourceType: "line", RequestType: "change", OccurredAt: at(1), EventIndex: 1},
		{OrderID: "P2", Status: "received", ResourceID: "LINE-1", ResourceType: "line", RequestType: "change", OccurredAt: at(0), EventIndex: 0},
		{OrderID: "R3", Status: "received", ResourceID: "", ResourceType: "router", RequestType: "create", OccurredAt: at(0), EventIndex: 0},
	}
	if activity.Total != len(wantEvents) {
		t.Errorf("UT-DA-012 activity total: got=%d want=%d", activity.Total, len(wantEvents))
	}
	if !reflect.DeepEqual(activity.Items, wantEvents) {
		t.Errorf("UT-DA-012 activity events:\n got=%+v\nwant=%+v", activity.Items, wantEvents)
	}
	if unitJSON(t, s.data) != before {
		t.Fatal("dashboard/activity must not modify stored data")
	}
}

func TestUnitDashboardAndActivity(t *testing.T) {
	s := unitStore(t)
	s.data.Orders = []Order{
		unitOrder("Z", "line", "create", "", "received", "processing", "completed"),
		unitOrder("Y", "line", "create", "", "received", "withdrawn"),
	}
	for _, id := range []string{"G", "F", "E", "D", "C", "B", "A"} {
		s.data.Orders = append(s.data.Orders, unitOrder(id, "line", "create", "", "received"))
	}
	s.data.Orders = append(s.data.Orders, unitOrder("H", "router", "change", "ROUTER-1", "received", "processing"))
	before := unitJSON(t, s.data)
	dashboard := s.dashboard()
	if dashboard.Counts.Received != 7 || dashboard.Counts.Processing != 1 || len(dashboard.Items) != 5 {
		t.Fatalf("counts must use all orders, not top 5: %+v", dashboard)
	}
	for i, id := range []string{"A", "B", "C", "D", "E"} {
		if dashboard.Items[i].OrderID != id {
			t.Fatalf("dashboard stable sort: %+v", dashboard.Items)
		}
	}
	events := s.activity(1, 20)
	if events.Total != 14 || len(events.Items) != 14 {
		t.Fatalf("all history events must appear exactly once: %+v", events)
	}
	seen := make(map[string]map[int]bool)
	for _, event := range events.Items {
		if seen[event.OrderID] == nil {
			seen[event.OrderID] = make(map[int]bool)
		}
		if seen[event.OrderID][event.EventIndex] {
			t.Fatal("duplicate activity event")
		}
		seen[event.OrderID][event.EventIndex] = true
	}
	if events.Items[7].OrderID != "H" || events.Items[7].EventIndex != 1 ||
		events.Items[8].OrderID != "H" || events.Items[8].EventIndex != 0 ||
		events.Items[13].OrderID != "Z" || events.Items[13].EventIndex != 0 {
		t.Fatalf("activity equal-time ID/index order: %+v", events.Items)
	}
	if events.Items[0].ResourceID != "" || unitJSON(t, s.data) != before {
		t.Fatal("unassigned resource representation or read-only contract violated")
	}
	// 同一秒のナノ秒差も日時降順に反映する。
	s.data.Orders[8].UpdatedAt = "2026-01-01T00:00:00.123456790Z"
	s.data.Orders[8].AppliedAt = s.data.Orders[8].UpdatedAt
	s.data.Orders[8].History[0].OccurredAt = s.data.Orders[8].UpdatedAt
	if got := s.dashboard().Items[0].OrderID; got != "A" {
		t.Fatalf("dashboard ignored fractional timestamp: %s", got)
	}
	if got := s.activity(1, 20).Items[0].OrderID; got != "A" {
		t.Fatalf("activity ignored fractional timestamp: %s", got)
	}
	s.data.Orders = []Order{}
	if got := s.dashboard(); got.Items == nil || len(got.Items) != 0 || got.Counts != (DashboardCounts{}) {
		t.Fatalf("empty dashboard must be a successful empty array: %+v", got)
	}
	if got := s.activity(99, 20); got.Items == nil || got.Total != 0 || got.Page != 1 {
		t.Fatalf("empty activity pagination: %+v", got)
	}
}
