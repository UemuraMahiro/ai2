package main

import (
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func unitPointer(value string) *string { return &value }

func unitOrder(id, kind, request, resource string, statuses ...string) Order {
	at := "2026-01-01T00:00:00.123456789Z"
	attributes := Attributes{"name": "original", "location": "Tokyo"}
	if kind == "line" {
		attributes["plan_name"] = "standard"
	} else {
		attributes["model_name"] = "standard"
	}
	order := Order{
		ID: id, ResourceType: kind, RequestType: request,
		AppliedAt: at, UpdatedAt: at, Detail: Detail{ChangedFields: []string{}},
		History: []Event{},
	}
	if resource != "" {
		order.ResourceID = unitPointer(resource)
	}
	switch request {
	case "create":
		order.Detail.After = attributes
	case "change":
		order.Detail.Before = attributes
		order.Detail.After = Attributes{}
		for key, value := range attributes {
			order.Detail.After[key] = value
		}
		order.Detail.After["name"] = "changed"
		order.Detail.ChangedFields = []string{"name"}
	case "delete":
		order.Detail.Before = attributes
	}
	for _, status := range statuses {
		order.History = append(order.History, Event{Status: status, OccurredAt: at})
		order.Status = status
	}
	return order
}

func TestUnitOrderStateAndDetailValidation(t *testing.T) {
	for _, kind := range []string{"line", "router"} {
		for _, request := range []string{"create", "change", "delete"} {
			for _, history := range [][]string{
				{"received"}, {"received", "processing"}, {"received", "processing", "completed"},
				{"received", "withdrawn"}, {"received", "processing", "withdrawn"},
			} {
				resource := "RESOURCE-1"
				if request == "create" {
					resource = ""
				}
				order := unitOrder("ORDER-1", kind, request, resource, history...)
				if err := validateOrder(order); err != nil {
					t.Errorf("%s/%s/%v rejected: %v", kind, request, history, err)
				}
			}
		}
	}
	cases := []struct {
		name string
		edit func(*Order)
	}{
		{"invalid-ID", func(o *Order) { o.ID = "invalid/id" }},
		{"ID-65", func(o *Order) { o.ID = strings.Repeat("a", 65) }},
		{"unknown-type", func(o *Order) { o.ResourceType = "other" }},
		{"unknown-request", func(o *Order) { o.RequestType = "other" }},
		{"null-resource-change", func(o *Order) { o.ResourceID = nil }},
		{"invalid-resource", func(o *Order) { o.ResourceID = unitPointer("日本語") }},
		{"nil-changed-fields", func(o *Order) { o.Detail.ChangedFields = nil }},
		{"incorrect-difference", func(o *Order) { o.Detail.ChangedFields = []string{"location"} }},
		{"duplicate-difference", func(o *Order) { o.Detail.ChangedFields = []string{"name", "name"} }},
		{"no-difference", func(o *Order) { o.Detail.After["name"] = o.Detail.Before["name"]; o.Detail.ChangedFields = []string{} }},
		{"wrong-attribute-key", func(o *Order) { delete(o.Detail.After, "plan_name"); o.Detail.After["model_name"] = "x" }},
		{"empty-value", func(o *Order) { o.Detail.After["name"] = "" }},
		{"untrimmed-value", func(o *Order) { o.Detail.After["name"] = " value " }},
		{"101-code-points", func(o *Order) { o.Detail.After["name"] = strings.Repeat("😀", 101) }},
		{"empty-history", func(o *Order) { o.History = []Event{} }},
		{"wrong-first-state", func(o *Order) { o.History[0].Status = "processing" }},
		{"skipped-processing", func(o *Order) { o.History = append(o.History, Event{"completed", o.UpdatedAt}); o.Status = "completed" }},
		{"duplicate-state", func(o *Order) { o.History = append(o.History, o.History[0]) }},
		{"state-mismatch", func(o *Order) { o.Status = "withdrawn" }},
		{"applied-mismatch", func(o *Order) { o.AppliedAt = "2025-01-01T00:00:00Z" }},
		{"updated-mismatch", func(o *Order) { o.UpdatedAt = "2026-01-02T00:00:00Z" }},
		{"non-UTC", func(o *Order) { o.History[0].OccurredAt = "2026-01-01T09:00:00+09:00" }},
		{"backwards-history", func(o *Order) { o.History = append(o.History, Event{"processing", "2026-01-01T00:00:00.123456788Z"}); o.Status = "processing"; o.UpdatedAt = o.History[1].OccurredAt }},
	}
	for _, tt := range cases {
		t.Run(tt.name, func(t *testing.T) {
			order := unitOrder("ORDER-1", "line", "change", "LINE-1", "received")
			tt.edit(&order)
			if err := validateOrder(order); err == nil {
				t.Fatal("invalid order accepted")
			}
		})
	}
}

func TestUnitIDBoundaries(t *testing.T) {
	for targetIndex, target := range []string{"order", "related-resource", "inventory"} {
		for lengthIndex, length := range []int{0, 1, 63, 64, 65} {
			caseID := fmt.Sprintf("UT-ID-%03d", targetIndex*5+lengthIndex+1)
			t.Run(fmt.Sprintf("%s/%s/length-%d", caseID, target, length), func(t *testing.T) {
				id := strings.Repeat("A", length)
				order := unitOrder("ORDER-1", "line", "change", "LINE-1", "received")
				var err error
				switch target {
				case "order":
					order.ID = id
					err = validateOrder(order)
				case "related-resource":
					order.ResourceID = unitPointer(id)
					err = validateOrder(order)
				case "inventory":
					err = validateEnvelope(Envelope{
						Version: 3, Orders: []Order{}, Submissions: []Submission{},
						Resources: []Resource{{
							ID: id, ResourceType: "line", Name: "line",
							Location: "Tokyo", PlanName: unitPointer("plan"),
						}},
					})
				}
				valid := length >= 1 && length <= 64
				if (err == nil) != valid {
					t.Fatalf("%s: %s ID length=%d, want valid=%v, error=%v", caseID, target, length, valid, err)
				}
			})
		}
	}
}

func TestUnitStateTransitionMatrix(t *testing.T) {
	sources := []struct {
		status  string
		history []string
	}{
		{"received", []string{"received"}},
		{"processing", []string{"received", "processing"}},
		{"completed", []string{"received", "processing", "completed"}},
		{"withdrawn", []string{"received", "withdrawn"}},
	}
	destinations := []string{"received", "processing", "completed", "withdrawn"}
	allowed := map[string]bool{
		"received/processing": true, "received/withdrawn": true,
		"processing/completed": true, "processing/withdrawn": true,
	}
	for sourceIndex, source := range sources {
		for destinationIndex, destination := range destinations {
			transition := source.status + "/" + destination
			caseID := fmt.Sprintf("UT-ST-%03d", sourceIndex*4+destinationIndex+1)
			t.Run(caseID+"/"+transition, func(t *testing.T) {
				order := unitOrder("ORDER-1", "line", "create", "", source.history...)
				// Keep timestamps and current state consistent to isolate transition validation.
				order.History = append(order.History, Event{Status: destination, OccurredAt: order.UpdatedAt})
				order.Status = destination
				err := validateOrder(order)
				if (err == nil) != allowed[transition] {
					t.Fatalf("%s: transition=%s, want valid=%v, error=%v", caseID, transition, allowed[transition], err)
				}
			})
		}
	}
}

func TestUnitAttributeNormalizationAndDifferences(t *testing.T) {
	for _, tt := range []struct {
		input string
		want  string
		valid bool
	}{
		{" x ", "x", true}, {"", "", false}, {" \t ", "", false},
		{strings.Repeat("😀", 100), strings.Repeat("😀", 100), true},
		{strings.Repeat("😀", 101), "", false},
		{"e\u0301", "e\u0301", true}, {string([]byte{0xff}), "", false},
	} {
		got, err := normalizeAttributeValue(tt.input)
		if (err == nil) != tt.valid || (tt.valid && got != tt.want) {
			t.Errorf("input=%q: got=%q error=%v", tt.input, got, err)
		}
	}
	for _, kind := range []string{"line", "router"} {
		key := "plan_name"
		if kind == "router" {
			key = "model_name"
		}
		before := Attributes{"name": "old", "location": "old", key: "old"}
		after, err := normalizeAttributes(map[string]string{"name": " new ", "location": " new ", key: " new "}, kind)
		if err != nil || after["name"] != "new" || after[key] != "new" {
			t.Fatalf("normalize %s: %v, %v", kind, after, err)
		}
		want := []string{"location", "name", "plan_name"}
		if kind == "router" {
			want = []string{"location", "model_name", "name"}
		}
		if got := changedFields(before, after); !reflect.DeepEqual(got, want) {
			t.Errorf("%s difference=%v want=%v", kind, got, want)
		}
		if got := changedFields(before, before); got == nil || len(got) != 0 {
			t.Errorf("unchanged attributes: %v", got)
		}
		for _, invalid := range []map[string]string{
			nil, {}, {"name": "a", "location": "b"},
			{"name": "a", "location": "b", "plan_name": "c", "model_name": "d"},
		} {
			if _, err := normalizeAttributes(invalid, kind); err == nil {
				t.Errorf("%s accepted invalid attributes %v", kind, invalid)
			}
		}
	}
}

func TestUnitEnvelopeInvariants(t *testing.T) {
	newEnvelope := func() Envelope {
		return Envelope{
			Version: 3, Orders: []Order{unitOrder("O-1", "line", "create", "", "received")},
			Resources: []Resource{{ID: "L-1", ResourceType: "line", Name: "current", Location: "Tokyo", PlanName: unitPointer("plan")}},
			Submissions: []Submission{{Key: "00000000-0000-4000-8000-000000000001", OrderID: "O-1"}},
		}
	}
	if err := validateEnvelope(newEnvelope()); err != nil {
		t.Fatalf("valid fixture: %v", err)
	}
	for _, tt := range []struct {
		name string
		edit func(*Envelope)
	}{
		{"unknown-schema", func(e *Envelope) { e.Version = 4 }},
		{"missing-orders", func(e *Envelope) { e.Orders = nil }},
		{"missing-resources", func(e *Envelope) { e.Resources = nil }},
		{"missing-submissions", func(e *Envelope) { e.Submissions = nil }},
		{"duplicate-order", func(e *Envelope) { e.Orders = append(e.Orders, e.Orders[0]) }},
		{"duplicate-resource", func(e *Envelope) { e.Resources = append(e.Resources, e.Resources[0]) }},
		{"wrong-resource-property", func(e *Envelope) { e.Resources[0].ModelName = unitPointer("extra") }},
		{"unknown-resource-type", func(e *Envelope) { e.Resources[0].ResourceType = "other" }},
		{"resource-history-type-mismatch", func(e *Envelope) { e.Orders[0].ResourceID = unitPointer("L-1"); e.Resources[0].ResourceType = "router"; e.Resources[0].PlanName = nil; e.Resources[0].ModelName = unitPointer("model") }},
		{"invalid-submission-key", func(e *Envelope) { e.Submissions[0].Key = "invalid" }},
		{"unknown-submission-order", func(e *Envelope) { e.Submissions[0].OrderID = "missing" }},
		{"duplicate-submission-key", func(e *Envelope) { e.Submissions = append(e.Submissions, e.Submissions[0]) }},
		{"duplicate-submission-order", func(e *Envelope) { e.Submissions = append(e.Submissions, Submission{"00000000-0000-4000-8000-000000000002", "O-1"}) }},
	} {
		t.Run(tt.name, func(t *testing.T) {
			e := newEnvelope()
			tt.edit(&e)
			if err := validateEnvelope(e); err == nil {
				t.Fatal("invalid envelope accepted")
			}
		})
	}
}
