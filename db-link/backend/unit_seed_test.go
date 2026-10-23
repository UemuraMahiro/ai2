package main

import (
	"fmt"
	"reflect"
	"testing"
)

func TestUnitSeedOrderMatrix(t *testing.T) {
	orders := seedOrders()
	if len(orders) != 120 {
		t.Fatalf("seed count=%d, want 120", len(orders))
	}
	counts := make(map[string]int)
	unassigned := make(map[string]int)
	assigned := make(map[string]int)
	for _, order := range orders {
		if err := validateOrder(order); err != nil {
			t.Fatalf("invalid seed %s: %v", order.ID, err)
		}
		counts[order.ResourceType+"/"+order.RequestType+"/"+order.Status]++
		if order.RequestType == "create" {
			if order.ResourceID == nil {
				unassigned[order.ResourceType+"/"+order.Status]++
			} else {
				assigned[order.ResourceType+"/"+order.Status]++
			}
		}
	}
	for _, kind := range []string{"line", "router"} {
		for _, request := range []string{"create", "change", "delete"} {
			for _, status := range []string{"received", "processing", "completed", "withdrawn"} {
				key := kind + "/" + request + "/" + status
				if counts[key] != 5 {
					t.Errorf("%s count=%d, want 5", key, counts[key])
				}
				if request == "create" && (unassigned[kind+"/"+status] == 0 || assigned[kind+"/"+status] == 0) {
					t.Errorf("%s requires both assigned and unassigned resource IDs", key)
				}
			}
		}
	}
	if !reflect.DeepEqual(orders, seedOrders()) {
		t.Fatal("seed order generation is not deterministic")
	}
}

func TestUnitSeedInventorySelection(t *testing.T) {
	orders := []Order{
		{ResourceID: unitPointer("COLLISION"), ResourceType: "line"},
		{ResourceID: unitPointer("COLLISION"), ResourceType: "router"},
		{ResourceID: unitPointer("LINE-DEMO-0001"), ResourceType: "router"},
		{ResourceID: nil, ResourceType: "line"},
	}
	for i := 20; i >= 1; i-- {
		orders = append(orders, Order{ResourceID: unitPointer(fmt.Sprintf("HISTORY-%02d", i)), ResourceType: "line"})
	}
	orders = append(orders, orders[len(orders)-1])
	before := unitJSON(t, orders)
	resources := seedResources(orders)
	if len(resources) != 60 || !reflect.DeepEqual(resources, seedResources(orders)) {
		t.Fatal("inventory must deterministically produce 60 resources")
	}
	history := make(map[string]bool)
	for _, order := range orders {
		if order.ResourceID != nil {
			history[*order.ResourceID] = true
		}
	}
	counts, fresh := make(map[string]int), make(map[string]int)
	seen := make(map[string]bool)
	for i, resource := range resources {
		if seen[resource.ID] || (i > 0 && resources[i-1].ID >= resource.ID) {
			t.Fatal("inventory IDs must be unique and ASCII sorted")
		}
		seen[resource.ID] = true
		counts[resource.ResourceType]++
		if !history[resource.ID] {
			fresh[resource.ResourceType]++
		}
		if resource.ID == "COLLISION" || resource.ID == "HISTORY-16" {
			t.Fatalf("conflicting ID or candidate beyond first 15 selected: %s", resource.ID)
		}
	}
	for i := 1; i <= 15; i++ {
		if !seen[fmt.Sprintf("HISTORY-%02d", i)] {
			t.Fatalf("ASCII-sorted first 15 history candidates not retained: %d", i)
		}
	}
	if counts["line"] != 30 || counts["router"] != 30 || fresh["line"] < 15 || fresh["router"] < 15 {
		t.Fatalf("incorrect per-kind seed/fresh counts: %v %v", counts, fresh)
	}
	if unitJSON(t, orders) != before {
		t.Fatal("inventory generation changed old history")
	}
	emptyHistory := seedResources([]Order{})
	if len(emptyHistory) != 60 {
		t.Fatal("no historical candidates must still produce 60 inventory resources")
	}
	if err := validateEnvelope(Envelope{Version: 3, Orders: []Order{}, Resources: emptyHistory, Submissions: []Submission{}}); err != nil {
		t.Fatalf("generated inventory invalid: %v", err)
	}
}
