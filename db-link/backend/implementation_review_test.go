package main

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestValidateVersionOneWithoutResources(t *testing.T) {
	envelope := Envelope{Version: 1, Orders: seedOrders()}
	if err := validateEnvelope(envelope); err != nil {
		t.Fatalf("version 1 without resources should be valid for migration: %v", err)
	}
}

func TestVersionThreeMarshalKeepsEmptySubmissions(t *testing.T) {
	envelope := Envelope{
		Version:     3,
		Orders:      seedOrders(),
		Resources:   seedResources(seedOrders()),
		Submissions: []Submission{},
	}
	data, err := json.Marshal(envelope)
	if err != nil {
		t.Fatalf("marshal envelope: %v", err)
	}
	if !strings.Contains(string(data), `"submissions":[]`) {
		t.Fatalf("empty submissions array missing from JSON: %s", data)
	}
}

func TestVersionTwoMarshalOmitsSubmissions(t *testing.T) {
	data, err := json.Marshal(Envelope{Version: 2, Orders: seedOrders(), Resources: seedResources(seedOrders())})
	if err != nil {
		t.Fatalf("marshal envelope: %v", err)
	}
	if strings.Contains(string(data), `"submissions"`) {
		t.Fatalf("version 2 JSON must not contain submissions: %s", data)
	}
}

func TestNormalizeAttributesBeforeIdempotencyComparison(t *testing.T) {
	normalized, err := normalizeAttributes(map[string]string{
		"name":      " line ",
		"location":  " Tokyo ",
		"plan_name": " standard ",
	}, "line")
	if err != nil {
		t.Fatalf("normalize attributes: %v", err)
	}
	resourceID := "LINE-1"
	saved := Order{
		ResourceID:   &resourceID,
		ResourceType: "line",
		RequestType:  "change",
		Detail:       Detail{After: Attributes{"name": "line", "location": "Tokyo", "plan_name": "standard"}},
	}
	request := CreateOrderRequest{
		ResourceID:   &resourceID,
		ResourceType: "line",
		RequestType:  "change",
		Attributes:   normalized,
	}
	if !sameSubmissionRequest(saved, request) {
		t.Fatal("trim-equivalent request should match the saved submission")
	}
}

func TestRejectDuplicateJSONKeysRecursively(t *testing.T) {
	for _, body := range []string{
		`{"request_type":"create","request_type":"delete"}`,
		`{"attributes":{"name":"first","name":"second"}}`,
	} {
		if err := rejectDuplicateJSONKeys([]byte(body)); err == nil {
			t.Errorf("duplicate keys accepted: %s", body)
		}
	}
	if err := rejectDuplicateJSONKeys([]byte(`{"attributes":{"name":"line","location":"Tokyo"}}`)); err != nil {
		t.Fatalf("valid object rejected: %v", err)
	}
}

func TestDecodeCreateOrderRequestRequiresRequestShape(t *testing.T) {
	for _, body := range []string{
		`{"resource_type":"line","request_type":"create","attributes":{"name":"a","location":"b","plan_name":"c"}}`,
		`{"resource_type":"line","request_type":"delete","resource_id":"line-1","attributes":null}`,
		`{"resource_type":"line","request_type":"delete","resource_id":"line-1","attributes":{}}`,
		`{"resource_type":"line","request_type":"change","resource_id":null,"attributes":{"name":"a","location":"b","plan_name":"c"}}`,
		`{"RESOURCE_TYPE":"line","request_type":"create","resource_id":null,"attributes":{"name":"a","location":"b","plan_name":"c"}}`,
		`{"resource_type":"line","request_type":"create","resource_id":null,"ATTRIBUTES":{"name":"a","location":"b","plan_name":"c"}}`,
	} {
		if _, err := decodeCreateOrderRequest([]byte(body)); err == nil {
			t.Errorf("invalid request shape accepted: %s", body)
		}
	}

	created, err := decodeCreateOrderRequest([]byte(
		`{"resource_type":"line","request_type":"create","resource_id":null,"attributes":{"name":"a","location":"b","plan_name":"c"}}`,
	))
	if err != nil || created.ResourceID != nil {
		t.Fatalf("valid create request rejected: request=%+v error=%v", created, err)
	}
	deleted, err := decodeCreateOrderRequest([]byte(
		`{"resource_type":"line","request_type":"delete","resource_id":"line-1"}`,
	))
	if err != nil || deleted.ResourceID == nil || *deleted.ResourceID != "line-1" {
		t.Fatalf("valid delete request rejected: request=%+v error=%v", deleted, err)
	}
}
