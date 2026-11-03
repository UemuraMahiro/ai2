package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"
)

const integrationToken = "integration-test-token"

func integrationStore(t *testing.T) *Store {
	t.Helper()
	linePlan := "standard"
	routerModel := "standard"
	store := &Store{
		path: filepath.Join(t.TempDir(), "orders.json"),
		log:  io.Discard,
	}
	store.data = Envelope{
		Version: 3,
		Orders:  []Order{},
		Resources: []Resource{
			{ID: "LINE-1", ResourceType: "line", Name: "line-original", Location: "Tokyo", PlanName: &linePlan},
			{ID: "ROUTER-1", ResourceType: "router", Name: "router-original", Location: "Tokyo", ModelName: &routerModel},
		},
		Submissions: []Submission{},
	}
	now := time.Date(2026, 10, 26, 1, 0, 0, 0, time.UTC)
	store.now = func() time.Time {
		now = now.Add(time.Second)
		return now
	}
	if err := store.save(store.data); err != nil {
		t.Fatalf("save integration fixture: %v", err)
	}
	return store
}

func integrationServer(store *Store) *Server {
	return &Server{store: store, log: io.Discard, token: integrationToken}
}

func integrationRequest(
	t *testing.T, server *Server, method, target, body string, headers map[string]string,
) *httptest.ResponseRecorder {
	t.Helper()
	request := httptest.NewRequest(method, target, strings.NewReader(body))
	request.Host = "127.0.0.1:8765"
	for name, value := range headers {
		request.Header.Set(name, value)
	}
	response := httptest.NewRecorder()
	server.ServeHTTP(response, request)
	return response
}

func integrationJSON[T any](t *testing.T, response *httptest.ResponseRecorder) T {
	t.Helper()
	var result T
	if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil {
		t.Fatalf("decode %d response: %v\n%s", response.Code, err, response.Body.String())
	}
	return result
}

func integrationJSONEqual(t *testing.T, got, want any) bool {
	t.Helper()
	gotBody, err := json.Marshal(got)
	if err != nil {
		t.Fatalf("encode actual JSON value: %v", err)
	}
	wantBody, err := json.Marshal(want)
	if err != nil {
		t.Fatalf("encode expected JSON value: %v", err)
	}
	var gotValue, wantValue any
	if err := json.Unmarshal(gotBody, &gotValue); err != nil {
		t.Fatalf("decode actual JSON value: %v", err)
	}
	if err := json.Unmarshal(wantBody, &wantValue); err != nil {
		t.Fatalf("decode expected JSON value: %v", err)
	}
	return reflect.DeepEqual(gotValue, wantValue)
}

func integrationPostHeaders(key string) map[string]string {
	return map[string]string{
		"Origin":          "http://127.0.0.1:8765",
		"X-CSRF-Token":    integrationToken,
		"Idempotency-Key": key,
		"Content-Type":    "application/json",
	}
}

func integrationCreate(
	t *testing.T, server *Server, kind, requestType string, resourceID *string,
	attributes map[string]string, key string,
) (Order, int, string) {
	t.Helper()
	payload := map[string]any{
		"resource_type": kind,
		"request_type":  requestType,
		"resource_id":   resourceID,
	}
	if attributes != nil {
		payload["attributes"] = attributes
	}
	body, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	response := integrationRequest(t, server, http.MethodPost, "/api/orders", string(body), integrationPostHeaders(key))
	var result struct {
		Order Order `json:"order"`
	}
	if response.Code == http.StatusCreated || response.Code == http.StatusOK {
		result = integrationJSON[struct {
			Order Order `json:"order"`
		}](t, response)
	}
	return result.Order, response.Code, response.Body.String()
}

func integrationGet[T any](t *testing.T, server *Server, target string) T {
	t.Helper()
	response := integrationRequest(t, server, http.MethodGet, target, "", nil)
	if response.Code != http.StatusOK {
		t.Fatalf("GET %s status=%d: %s", target, response.Code, response.Body.String())
	}
	return integrationJSON[T](t, response)
}

func integrationResourceAttributes(resource Resource) Attributes {
	attributes := Attributes{"name": resource.Name, "location": resource.Location}
	if resource.ResourceType == "line" {
		attributes["plan_name"] = *resource.PlanName
	} else {
		attributes["model_name"] = *resource.ModelName
	}
	return attributes
}

func integrationResourceID(value string) *string { return &value }

func integrationAttributes(kind, name string) map[string]string {
	if kind == "line" {
		return map[string]string{"name": name, "location": "Tokyo", "plan_name": "standard"}
	}
	return map[string]string{"name": name, "location": "Tokyo", "model_name": "standard"}
}

func TestIntegrationCreateFeedsOrderDashboardActivityAndResourceViews(t *testing.T) {
	store := integrationStore(t)
	server := integrationServer(store)
	beforeResources := append([]Resource{}, store.data.Resources...)
	created := make([]Order, 0, 2)
	for index, kind := range []string{"line", "router"} {
		key := []string{
			"00000000-0000-4000-8000-000000000001",
			"00000000-0000-4000-8000-000000000002",
		}[index]
		order, status, responseBody := integrationCreate(
			t, server, kind, "create", nil, integrationAttributes(kind, kind+"-new"), key,
		)
		if status != http.StatusCreated {
			t.Fatalf("%s create status=%d: %s", kind, status, responseBody)
		}
		if order.ResourceID != nil || order.Status != "received" || len(order.History) != 1 ||
			order.AppliedAt != order.UpdatedAt || order.History[0].OccurredAt != order.AppliedAt {
			t.Fatalf("%s create did not produce one unassigned received order: %+v", kind, order)
		}
		if strings.Contains(responseBody, key) || strings.Contains(responseBody, "submissions") {
			t.Fatalf("%s response exposed internal idempotency data: %s", kind, responseBody)
		}
		created = append(created, order)

		var detail struct {
			Order Order `json:"order"`
		}
		detailResponse := integrationRequest(t, server, http.MethodGet, "/api/orders/"+order.ID, "", nil)
		if detailResponse.Code != http.StatusOK {
			t.Fatalf("F1 detail status=%d: %s", detailResponse.Code, detailResponse.Body.String())
		}
		detail = integrationJSON[struct {
			Order Order `json:"order"`
		}](t, detailResponse)
		if !integrationJSONEqual(t, detail.Order, order) {
			t.Fatalf("F1 detail differs from F3 result: got %+v want %+v", detail.Order, order)
		}
	}

	list := integrationGet[Page[OrderRow]](t, server,
		"/api/orders?request_type=create&status=received&resource_type=line&resource_type=router")
	if list.Total != 2 || len(list.Items) != 2 {
		t.Fatalf("F1 list did not include both submissions: %+v", list)
	}
	byID := map[string]bool{}
	for _, row := range list.Items {
		byID[row.ID] = true
	}
	for _, order := range created {
		if !byID[order.ID] {
			t.Fatalf("F1 list omitted %s", order.ID)
		}
	}

	dashboard := integrationGet[DashboardResponse](t, server, "/api/dashboard")
	if dashboard.Counts != (DashboardCounts{Received: 2}) || len(dashboard.Items) != 2 {
		t.Fatalf("F5 dashboard did not reflect new orders: %+v", dashboard)
	}
	for _, item := range dashboard.Items {
		found := false
		for _, order := range created {
			found = found || item.OrderID == order.ID && item.Status == order.Status
		}
		if !found {
			t.Fatalf("F5 included an unrelated order: %+v", item)
		}
	}
	activity := integrationGet[Page[ActivityItem]](t, server, "/api/activity?page=1&page_size=20")
	if activity.Total != 2 || len(activity.Items) != 2 {
		t.Fatalf("F6 activity did not include each receipt event: %+v", activity)
	}
	activityOrders := map[string]bool{}
	for _, event := range activity.Items {
		if event.Status != "received" || event.ResourceID != "" || event.EventIndex != 0 {
			t.Fatalf("unexpected activity for unassigned submission: %+v", event)
		}
		activityOrders[event.OrderID] = true
	}
	for _, order := range created {
		if !activityOrders[order.ID] {
			t.Fatalf("F6 omitted receipt for %s", order.ID)
		}
	}
	for _, resourceID := range []string{"LINE-1", "ROUTER-1"} {
		detail := integrationGet[ResourceDetailResponse](t, server,
			"/api/resources/"+resourceID+"?page=1&page_size=20")
		if detail.Orders.Total != 0 || len(detail.Orders.Items) != 0 {
			t.Fatalf("F4 associated unassigned order with %s: %+v", resourceID, detail.Orders)
		}
	}
	resources := integrationGet[Page[Resource]](t, server, "/api/resources?page=1&page_size=20")
	if resources.Total != 2 || !reflect.DeepEqual(store.data.Resources, beforeResources) {
		t.Fatalf("F2 inventory changed during new submissions: %+v", resources)
	}
	if !integrationJSONEqual(t, resources.Items, beforeResources) {
		t.Fatalf("F2 API response differs from the original inventory: %+v", resources.Items)
	}

	reloaded := &Store{path: store.path, log: io.Discard, now: store.now}
	if err := reloaded.load(); err != nil {
		t.Fatalf("reload newly submitted orders: %v", err)
	}
	if len(reloaded.data.Orders) != len(created) ||
		!integrationJSONEqual(t, reloaded.data.Orders, created) ||
		!integrationJSONEqual(t, reloaded.data.Resources, beforeResources) ||
		len(reloaded.data.Submissions) != len(created) {
		t.Fatalf("F3 submissions were not persisted with their attributes and histories: %+v", reloaded.data)
	}
}

func TestIntegrationDashboardSelectsFiveLatestActiveOrders(t *testing.T) {
	store := integrationStore(t)
	server := integrationServer(store)
	base := time.Date(2026, 10, 26, 1, 0, 0, 0, time.UTC)
	active := []struct {
		id     string
		status string
		offset time.Duration
	}{
		{"ORDER-DEMO-0001", "received", time.Minute},
		{"ORDER-DEMO-0002", "processing", 2 * time.Minute},
		{"ORDER-DEMO-0003", "received", 3 * time.Minute},
		{"ORDER-DEMO-0004", "processing", 4 * time.Minute},
		{"ORDER-DEMO-0005", "received", 5 * time.Minute},
		{"ORDER-DEMO-0006", "processing", 6 * time.Minute},
		{"ORDER-DEMO-0007", "received", 7 * time.Minute},
		{"ORDER-TIE-B", "processing", 8 * time.Minute},
		{"ORDER-TIE-A", "received", 8 * time.Minute},
		{"ORDER-COMPLETED", "completed", 10 * time.Minute},
		{"ORDER-WITHDRAWN", "withdrawn", 9 * time.Minute},
	}
	for _, item := range active {
		occurredAt := base.Add(item.offset).Format(time.RFC3339Nano)
		store.data.Orders = append(store.data.Orders, Order{
			ID: item.id, ResourceType: "line", RequestType: "create", Status: item.status,
			AppliedAt: occurredAt, UpdatedAt: occurredAt, Detail: Detail{ChangedFields: []string{}},
			History: []Event{{Status: item.status, OccurredAt: occurredAt}},
		})
	}

	dashboard := integrationGet[DashboardResponse](t, server, "/api/dashboard")
	if dashboard.Counts != (DashboardCounts{Received: 5, Processing: 4}) {
		t.Fatalf("F5 counts must include every matching order and exclude terminal states: %+v", dashboard.Counts)
	}
	wantIDs := []string{"ORDER-TIE-A", "ORDER-TIE-B", "ORDER-DEMO-0007", "ORDER-DEMO-0006", "ORDER-DEMO-0005"}
	if len(dashboard.Items) != len(wantIDs) {
		t.Fatalf("F5 item count=%d, want five: %+v", len(dashboard.Items), dashboard.Items)
	}
	for index, item := range dashboard.Items {
		if item.OrderID != wantIDs[index] || (item.Status != "received" && item.Status != "processing") {
			t.Fatalf("F5 item[%d]=%+v, want active order %s", index, item, wantIDs[index])
		}
	}
}

func TestIntegrationChangeAndDeleteFeedOrderResourceAndActivityViews(t *testing.T) {
	store := integrationStore(t)
	server := integrationServer(store)
	beforeResources := append([]Resource{}, store.data.Resources...)
	fixtures := []struct {
		kind        string
		requestType string
		resourceID  string
		key         string
	}{
		{"line", "change", "LINE-1", "00000000-0000-4000-8000-000000000011"},
		{"router", "change", "ROUTER-1", "00000000-0000-4000-8000-000000000012"},
		{"line", "delete", "LINE-1", "00000000-0000-4000-8000-000000000013"},
		{"router", "delete", "ROUTER-1", "00000000-0000-4000-8000-000000000014"},
	}
	orders := make([]Order, 0, len(fixtures))
	for _, fixture := range fixtures {
		resource := store.data.Resources[0]
		if fixture.kind == "router" {
			resource = store.data.Resources[1]
		}
		var attributes map[string]string
		if fixture.requestType == "change" {
			attributes = integrationAttributes(fixture.kind, fixture.kind+"-changed")
		}
		order, status, responseBody := integrationCreate(t, server, fixture.kind, fixture.requestType,
			integrationResourceID(fixture.resourceID), attributes, fixture.key)
		if status != http.StatusCreated {
			t.Fatalf("%s/%s status=%d: %s", fixture.kind, fixture.requestType, status, responseBody)
		}
		before := integrationResourceAttributes(resource)
		if !reflect.DeepEqual(order.Detail.Before, before) {
			t.Fatalf("%s/%s before snapshot differs from F2 resource: got %+v want %+v",
				fixture.kind, fixture.requestType, order.Detail.Before, before)
		}
		if fixture.requestType == "change" {
			if len(order.Detail.ChangedFields) != 1 || order.Detail.ChangedFields[0] != "name" ||
				order.Detail.After["name"] != fixture.kind+"-changed" {
				t.Fatalf("%s change snapshot/diff invalid: %+v", fixture.kind, order.Detail)
			}
		} else if order.Detail.After != nil || len(order.Detail.ChangedFields) != 0 {
			t.Fatalf("%s delete has unexpected after/diff: %+v", fixture.kind, order.Detail)
		}
		orders = append(orders, order)

		detailResponse := integrationRequest(t, server, http.MethodGet, "/api/orders/"+order.ID, "", nil)
		if detailResponse.Code != http.StatusOK {
			t.Fatalf("F1 detail status=%d: %s", detailResponse.Code, detailResponse.Body.String())
		}
		detail := integrationJSON[struct {
			Order Order `json:"order"`
		}](t, detailResponse)
		if !reflect.DeepEqual(detail.Order.Detail, order.Detail) {
			t.Fatalf("F1 detail lost %s/%s snapshot: %+v", fixture.kind, fixture.requestType, detail.Order.Detail)
		}
	}

	for _, resourceID := range []string{"LINE-1", "ROUTER-1"} {
		detail := integrationGet[ResourceDetailResponse](t, server,
			"/api/resources/"+resourceID+"?page=1&page_size=20")
		expectedResource := store.data.Resources[0]
		if resourceID == "ROUTER-1" {
			expectedResource = store.data.Resources[1]
		}
		if !integrationJSONEqual(t, detail.Resource, expectedResource) {
			t.Fatalf("F4 current resource attributes differ for %s: got %+v want %+v",
				resourceID, detail.Resource, expectedResource)
		}
		if detail.Orders.Total != 2 || len(detail.Orders.Items) != 2 {
			t.Fatalf("F4 did not include exactly matching %s orders: %+v", resourceID, detail.Orders)
		}
		want := make(map[string]bool, 2)
		for _, order := range orders {
			if order.ResourceID != nil && *order.ResourceID == resourceID {
				want[order.ID] = true
			}
		}
		for _, row := range detail.Orders.Items {
			if !want[row.ID] || row.ResourceType != detail.Resource.ResourceType ||
				(row.RequestType != "change" && row.RequestType != "delete") {
				t.Fatalf("F4 returned unrelated row for %s: %+v", resourceID, row)
			}
			delete(want, row.ID)
		}
		if len(want) != 0 {
			t.Fatalf("F4 omitted related orders for %s: %v", resourceID, want)
		}
	}
	list := integrationGet[Page[OrderRow]](t, server, "/api/orders?status=received&page=1&page_size=20")
	if list.Total != 4 {
		t.Fatalf("F1 list total=%d, want 4", list.Total)
	}
	dashboard := integrationGet[DashboardResponse](t, server, "/api/dashboard")
	if dashboard.Counts.Received != 4 || len(dashboard.Items) != 4 {
		t.Fatalf("F5 dashboard did not reflect change/delete submissions: %+v", dashboard)
	}
	activity := integrationGet[Page[ActivityItem]](t, server, "/api/activity?page=1&page_size=20")
	if activity.Total != 4 {
		t.Fatalf("F6 activity total=%d, want 4 receipt events", activity.Total)
	}
	resources := integrationGet[Page[Resource]](t, server, "/api/resources?page=1&page_size=20")
	if resources.Total != 2 || !reflect.DeepEqual(store.data.Resources, beforeResources) {
		t.Fatalf("F3 changed F2 inventory: %+v", resources)
	}
	if !integrationJSONEqual(t, resources.Items, beforeResources) {
		t.Fatalf("F3 changed the F2 API response: %+v", resources.Items)
	}
}

func TestIntegrationResourceDetailOrdersSortAndPaginate(t *testing.T) {
	store := integrationStore(t)
	server := integrationServer(store)
	resourceID := "LINE-1"
	tieTime := "2026-10-26T01:00:00Z"
	newestTime := "2026-10-26T01:01:00Z"
	store.data.Orders = append(store.data.Orders, Order{
		ID: "ORDER-DETAIL-NEWEST", ResourceID: &resourceID, ResourceType: "line",
		RequestType: "create", Status: "received", AppliedAt: newestTime, UpdatedAt: newestTime,
		Detail: Detail{ChangedFields: []string{}},
		History: []Event{{Status: "received", OccurredAt: newestTime}},
	})
	for index := 1; index <= 21; index++ {
		id := fmt.Sprintf("ORDER-DETAIL-%02d", index)
		store.data.Orders = append(store.data.Orders, Order{
			ID: id, ResourceID: &resourceID, ResourceType: "line",
			RequestType: "change", Status: "received", AppliedAt: tieTime, UpdatedAt: tieTime,
			Detail: Detail{ChangedFields: []string{}},
			History: []Event{{Status: "received", OccurredAt: tieTime}},
		})
	}
	unrelatedResourceID := "ROUTER-1"
	store.data.Orders = append(store.data.Orders, Order{
		ID: "ORDER-UNRELATED", ResourceID: &unrelatedResourceID, ResourceType: "router",
		RequestType: "change", Status: "received", AppliedAt: newestTime, UpdatedAt: newestTime,
		Detail: Detail{ChangedFields: []string{}},
		History: []Event{{Status: "received", OccurredAt: newestTime}},
	})

	firstPage := integrationGet[ResourceDetailResponse](t, server,
		"/api/resources/LINE-1?page=1&page_size=20").Orders
	secondPage := integrationGet[ResourceDetailResponse](t, server,
		"/api/resources/LINE-1?page=2&page_size=20").Orders
	wantFirstPage := []string{"ORDER-DETAIL-NEWEST"}
	for index := 1; index <= 19; index++ {
		wantFirstPage = append(wantFirstPage, fmt.Sprintf("ORDER-DETAIL-%02d", index))
	}
	wantSecondPage := []string{"ORDER-DETAIL-20", "ORDER-DETAIL-21"}
	if firstPage.Total != 22 || firstPage.Page != 1 || firstPage.Size != 20 ||
		secondPage.Total != 22 || secondPage.Page != 2 || secondPage.Size != 20 {
		t.Fatalf("F4 pagination metadata is inconsistent: page1=%+v page2=%+v", firstPage, secondPage)
	}
	if len(firstPage.Items) != len(wantFirstPage) || len(secondPage.Items) != len(wantSecondPage) {
		t.Fatalf("F4 page lengths are incorrect: page1=%+v page2=%+v", firstPage, secondPage)
	}
	for index, item := range firstPage.Items {
		if item.ID != wantFirstPage[index] {
			t.Fatalf("F4 first page item[%d]=%s, want %s", index, item.ID, wantFirstPage[index])
		}
	}
	for index, item := range secondPage.Items {
		if item.ID != wantSecondPage[index] {
			t.Fatalf("F4 second page item[%d]=%s, want %s", index, item.ID, wantSecondPage[index])
		}
	}
}

func TestIntegrationWithdrawUpdatesAllViewsAndPersists(t *testing.T) {
	store := integrationStore(t)
	server := integrationServer(store)
	at := time.Date(2026, 10, 26, 1, 0, 0, 0, time.UTC)
	resourceID := "LINE-1"
	before := integrationResourceAttributes(store.data.Resources[0])
	after := Attributes{"name": "line-processing", "location": "Tokyo", "plan_name": "standard"}
	order := Order{
		ID: "ORDER-INTEGRATION-1", ResourceID: &resourceID, ResourceType: "line", RequestType: "change",
		Status: "processing", AppliedAt: at.Format(time.RFC3339Nano), UpdatedAt: at.Add(time.Second).Format(time.RFC3339Nano),
		Detail: Detail{Before: before, After: after, ChangedFields: []string{"name"}},
		History: []Event{
			{Status: "received", OccurredAt: at.Format(time.RFC3339Nano)},
			{Status: "processing", OccurredAt: at.Add(time.Second).Format(time.RFC3339Nano)},
		},
	}
	store.data.Orders = []Order{order}
	if err := store.save(store.data); err != nil {
		t.Fatalf("save processing fixture: %v", err)
	}
	store.now = func() time.Time { return at.Add(2 * time.Second) }
	resourceSnapshot := append([]Resource{}, store.data.Resources...)

	response := integrationRequest(t, server, http.MethodPost, "/api/orders/"+order.ID+"/withdraw", "",
		map[string]string{
			"Origin":       "http://127.0.0.1:8765",
			"X-CSRF-Token": integrationToken,
			"Content-Type": "application/json",
		})
	if response.Code != http.StatusOK {
		t.Fatalf("withdraw status=%d: %s", response.Code, response.Body.String())
	}
	withdrawn := integrationJSON[struct {
		Order Order `json:"order"`
	}](t, response).Order
	if withdrawn.Status != "withdrawn" || len(withdrawn.History) != 3 ||
		withdrawn.UpdatedAt != withdrawn.History[2].OccurredAt ||
		withdrawn.Detail.After["name"] != after["name"] {
		t.Fatalf("withdraw response did not preserve the order snapshot: %+v", withdrawn)
	}

	detailResponse := integrationRequest(t, server, http.MethodGet, "/api/orders/"+order.ID, "", nil)
	if detailResponse.Code != http.StatusOK {
		t.Fatalf("F1 detail status=%d: %s", detailResponse.Code, detailResponse.Body.String())
	}
	detail := integrationJSON[struct {
		Order Order `json:"order"`
	}](t, detailResponse).Order
	if detail.Status != "withdrawn" || len(detail.History) != 3 {
		t.Fatalf("F1 detail did not reflect withdrawal: %+v", detail)
	}
	list := integrationGet[Page[OrderRow]](t, server, "/api/orders?status=withdrawn")
	if list.Total != 1 || list.Items[0].ID != order.ID {
		t.Fatalf("F1 withdrawn filter did not reflect result: %+v", list)
	}
	dashboard := integrationGet[DashboardResponse](t, server, "/api/dashboard")
	if dashboard.Counts != (DashboardCounts{}) || len(dashboard.Items) != 0 {
		t.Fatalf("F5 still counted withdrawn order as active: %+v", dashboard)
	}
	activity := integrationGet[Page[ActivityItem]](t, server, "/api/activity?page=1&page_size=20")
	if activity.Total != 3 || activity.Items[0].Status != "withdrawn" ||
		activity.Items[0].OrderID != order.ID || activity.Items[0].EventIndex != 2 {
		t.Fatalf("F6 did not expose the new withdrawal event first: %+v", activity)
	}
	resourceDetail := integrationGet[ResourceDetailResponse](t, server,
		"/api/resources/LINE-1?page=1&page_size=20")
	if resourceDetail.Orders.Total != 1 || resourceDetail.Orders.Items[0].Status != "withdrawn" {
		t.Fatalf("F4 related history did not reflect withdrawal: %+v", resourceDetail.Orders)
	}
	inventory := integrationGet[Page[Resource]](t, server, "/api/resources?q=LINE-1")
	if inventory.Total != 1 || !reflect.DeepEqual(store.data.Resources, resourceSnapshot) {
		t.Fatalf("F1 withdrawal changed F2 inventory: %+v", inventory)
	}
	if !integrationJSONEqual(t, inventory.Items, []Resource{resourceSnapshot[0]}) {
		t.Fatalf("F2 API response changed after withdrawal: %+v", inventory.Items)
	}

	reloaded := &Store{path: store.path, log: io.Discard, now: store.now}
	if err := reloaded.load(); err != nil {
		t.Fatalf("reload integrated result: %v", err)
	}
	if len(reloaded.data.Orders) != 1 || reloaded.data.Orders[0].Status != "withdrawn" ||
		len(reloaded.data.Orders[0].History) != 3 ||
		!integrationJSONEqual(t, reloaded.data.Resources, resourceSnapshot) {
		t.Fatalf("persisted integrated result is inconsistent: %+v", reloaded.data)
	}
	replay := integrationRequest(t, server, http.MethodPost, "/api/orders/"+order.ID+"/withdraw", "",
		map[string]string{
			"Origin":       "http://127.0.0.1:8765",
			"X-CSRF-Token": integrationToken,
		})
	if replay.Code != http.StatusOK {
		t.Fatalf("withdraw retry status=%d: %s", replay.Code, replay.Body.String())
	}
	if len(store.data.Orders[0].History) != 3 || store.data.Orders[0].UpdatedAt != withdrawn.UpdatedAt {
		t.Fatal("withdraw retry duplicated history or changed timestamp")
	}
}

func TestIntegrationActivitySortsAndPaginatesEvents(t *testing.T) {
	store := integrationStore(t)
	server := integrationServer(store)
	tieTime := "2026-10-26T01:00:00Z"
	newestTime := "2026-10-26T01:01:00Z"
	store.data.Orders = append(store.data.Orders, Order{
		ID: "ORDER-Z-NEWEST", ResourceType: "line", RequestType: "create",
		Status: "received", AppliedAt: newestTime, UpdatedAt: newestTime,
		Detail: Detail{ChangedFields: []string{}},
		History: []Event{{Status: "received", OccurredAt: newestTime}},
	})
	for index := 0; index < 11; index++ {
		id := fmt.Sprintf("ORDER-%c", 'A'+rune(index))
		store.data.Orders = append(store.data.Orders, Order{
			ID: id, ResourceType: "line", RequestType: "change",
			Status: "processing", AppliedAt: tieTime, UpdatedAt: tieTime,
			Detail: Detail{ChangedFields: []string{}},
			History: []Event{
				{Status: "received", OccurredAt: tieTime},
				{Status: "processing", OccurredAt: tieTime},
			},
		})
	}

	firstPage := integrationGet[Page[ActivityItem]](t, server, "/api/activity?page=1&page_size=20")
	secondPage := integrationGet[Page[ActivityItem]](t, server, "/api/activity?page=2&page_size=20")
	want := []struct {
		orderID string
		index   int
	}{{orderID: "ORDER-Z-NEWEST", index: 0}}
	for index := 0; index < 11; index++ {
		orderID := fmt.Sprintf("ORDER-%c", 'A'+rune(index))
		want = append(want,
			struct {
				orderID string
				index   int
			}{orderID: orderID, index: 1},
			struct {
				orderID string
				index   int
			}{orderID: orderID, index: 0},
		)
	}
	if firstPage.Total != len(want) || firstPage.Page != 1 || firstPage.Size != 20 ||
		secondPage.Total != len(want) || secondPage.Page != 2 || secondPage.Size != 20 {
		t.Fatalf("F6 pagination metadata is inconsistent: page1=%+v page2=%+v", firstPage, secondPage)
	}
	got := append(append([]ActivityItem{}, firstPage.Items...), secondPage.Items...)
	if len(got) != len(want) {
		t.Fatalf("F6 event count across pages=%d, want %d", len(got), len(want))
	}
	for index, item := range got {
		if item.OrderID != want[index].orderID || item.EventIndex != want[index].index {
			t.Fatalf("F6 event[%d]=%s/%d, want %s/%d",
				index, item.OrderID, item.EventIndex, want[index].orderID, want[index].index)
		}
	}
}

func TestIntegrationIdempotentReplayConflictAndCSRFLeaveConsistentViews(t *testing.T) {
	store := integrationStore(t)
	server := integrationServer(store)
	key := "00000000-0000-4000-8000-000000000021"
	order, status, responseBody := integrationCreate(
		t, server, "line", "create", nil, integrationAttributes("line", "name"), key,
	)
	if status != http.StatusCreated {
		t.Fatalf("initial create status=%d: %s", status, responseBody)
	}
	countBefore := len(store.data.Orders)
	replayed, replayStatus, replayBody := integrationCreate(
		t, server, "line", "create", nil,
		map[string]string{"name": " name ", "location": " Tokyo ", "plan_name": " standard "}, key,
	)
	if replayStatus != http.StatusOK || replayed.ID != order.ID || len(store.data.Orders) != countBefore {
		t.Fatalf("normalized replay created a duplicate: status=%d body=%s", replayStatus, replayBody)
	}
	_, conflictStatus, conflictBody := integrationCreate(
		t, server, "line", "create", nil, integrationAttributes("line", "different"), key,
	)
	var conflict struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if conflictStatus != http.StatusConflict {
		t.Fatalf("conflicting replay status=%d: %s", conflictStatus, conflictBody)
	}
	if err := json.Unmarshal([]byte(conflictBody), &conflict); err != nil {
		t.Fatalf("decode idempotency conflict: %v: %s", err, conflictBody)
	}
	if conflict.Error.Code != "IDEMPOTENCY_KEY_CONFLICT" || len(store.data.Orders) != countBefore {
		t.Fatalf("conflicting replay changed state or returned wrong error: code=%q orders=%d",
			conflict.Error.Code, len(store.data.Orders))
	}

	body, err := json.Marshal(map[string]any{
		"resource_type": "line",
		"request_type":  "create",
		"resource_id":   nil,
		"attributes":    integrationAttributes("line", "blocked"),
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, headers := range []map[string]string{
		{
			"Origin":          "http://127.0.0.1:8765",
			"X-CSRF-Token":    "invalid-token",
			"Idempotency-Key": "00000000-0000-4000-8000-000000000022",
			"Content-Type":    "application/json",
		},
		{
			"Origin":          "http://example.invalid",
			"X-CSRF-Token":    integrationToken,
			"Idempotency-Key": "00000000-0000-4000-8000-000000000023",
			"Content-Type":    "application/json",
		},
	} {
		response := integrationRequest(t, server, http.MethodPost, "/api/orders", string(body), headers)
		if response.Code != http.StatusForbidden {
			t.Fatalf("invalid POST security headers status=%d: %s", response.Code, response.Body.String())
		}
		if len(store.data.Orders) != countBefore || len(store.data.Submissions) != countBefore {
			t.Fatalf("rejected POST changed orders or submissions: %+v", store.data)
		}
	}
	dashboard := integrationGet[DashboardResponse](t, server, "/api/dashboard")
	if dashboard.Counts.Received != 1 || len(dashboard.Items) != 1 ||
		dashboard.Items[0].OrderID != order.ID {
		t.Fatalf("cross-feature views diverged after rejected/replayed POST: %+v", dashboard)
	}
}
