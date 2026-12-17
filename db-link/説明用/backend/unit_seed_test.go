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
		{ResourceID: unitPointer("LINE-DEMO-0001"), ResourceType: "line"},
		{ResourceID: unitPointer("LINE-DEMO-0001"), ResourceType: "router"},
		{ResourceID: nil, ResourceType: "line"},
	}
	for i := 20; i >= 1; i-- {
		orders = append(orders,
			Order{ResourceID: unitPointer(fmt.Sprintf("LINE-HISTORY-%02d", i)), ResourceType: "line"},
			Order{ResourceID: unitPointer(fmt.Sprintf("ROUTER-HISTORY-%02d", i)), ResourceType: "router"},
		)
	}
	orders = append(orders, orders[len(orders)-2], orders[len(orders)-1])
	before := unitJSON(t, orders)
	resources := seedResources(orders)
	if len(resources) != 60 || !reflect.DeepEqual(resources, seedResources(orders)) {
		t.Fatal("inventory must deterministically produce 60 resources")
	}
	history := map[string]map[string]bool{"line": {}, "router": {}}
	for _, order := range orders {
		if order.ResourceID != nil {
			history[order.ResourceType][*order.ResourceID] = true
		}
	}
	counts, fresh := make(map[string]int), make(map[string]int)
	seen := make(map[string]bool)
	selected := map[string]map[string]bool{"line": {}, "router": {}}
	for i, resource := range resources {
		if seen[resource.ID] || (i > 0 && resources[i-1].ID >= resource.ID) {
			t.Fatal("inventory IDs must be unique and ASCII sorted")
		}
		seen[resource.ID] = true
		kindSelected, ok := selected[resource.ResourceType]
		if !ok {
			t.Fatalf("unexpected resource type in generated inventory: %s", resource.ResourceType)
		}
		kindSelected[resource.ID] = true
		counts[resource.ResourceType]++
		if !history[resource.ResourceType][resource.ID] {
			fresh[resource.ResourceType]++
		}
		if resource.ID == "COLLISION" {
			t.Fatalf("conflicting ID or candidate beyond first 15 selected: %s", resource.ID)
		}
		if resource.ID == "LINE-DEMO-0001" {
			t.Fatal("cross-kind conflicting ID must not be selected or reused for generated inventory")
		}
	}
	for _, candidate := range []struct {
		kind   string
		prefix string
	}{
		{"line", "LINE-HISTORY"},
		{"router", "ROUTER-HISTORY"},
	} {
		for i := 1; i <= 15; i++ {
			id := fmt.Sprintf("%s-%02d", candidate.prefix, i)
			if !selected[candidate.kind][id] {
				t.Fatalf("%s ASCII-sorted history candidate not retained for its kind: %s", candidate.kind, id)
			}
		}
		for i := 16; i <= 20; i++ {
			id := fmt.Sprintf("%s-%02d", candidate.prefix, i)
			if selected[candidate.kind][id] {
				t.Fatalf("%s candidate beyond the first 15 was retained: %s", candidate.kind, id)
			}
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

func unitSeedIDs(prefix string, numbers ...int) []string {
	ids := make([]string, 0, len(numbers))
	for _, n := range numbers {
		ids = append(ids, fmt.Sprintf("%s-%04d", prefix, n))
	}
	return ids
}

func unitSeedRange(from, to int, skip ...int) []int {
	skipped := make(map[int]bool)
	for _, n := range skip {
		skipped[n] = true
	}
	numbers := make([]int, 0)
	for n := from; n <= to; n++ {
		if !skipped[n] {
			numbers = append(numbers, n)
		}
	}
	return numbers
}

// 生成IDの接頭辞・4桁ゼロ埋め・1からの昇順・履歴使用済みIDの飛ばしを、種別ごとの完全なID列で照合する。
func TestUnitSeedGeneratedIDFormat(t *testing.T) {
	mainHistory := []Order{
		{ResourceID: unitPointer("COLLISION"), ResourceType: "line"},
		{ResourceID: unitPointer("COLLISION"), ResourceType: "router"},
		{ResourceID: unitPointer("LINE-DEMO-0001"), ResourceType: "line"},
		{ResourceID: unitPointer("LINE-DEMO-0001"), ResourceType: "router"},
	}
	for i := 20; i >= 1; i-- {
		mainHistory = append(mainHistory,
			Order{ResourceID: unitPointer(fmt.Sprintf("LINE-HISTORY-%02d", i)), ResourceType: "line"},
			Order{ResourceID: unitPointer(fmt.Sprintf("ROUTER-HISTORY-%02d", i)), ResourceType: "router"},
		)
	}
	historyIDs := func(prefix string) []string {
		ids := make([]string, 0, 15)
		for i := 1; i <= 15; i++ {
			ids = append(ids, fmt.Sprintf("%s-%02d", prefix, i))
		}
		return ids
	}
	tests := []struct {
		name          string
		orders        []Order
		wantLine      []string
		wantRouter    []string
		wantGenerated map[string][]string
	}{
		{
			name:       "UT-SI-011 main history skips cross-kind LINE-DEMO-0001",
			orders:     mainHistory,
			wantLine:   append(unitSeedIDs("LINE-DEMO", unitSeedRange(2, 16)...), historyIDs("LINE-HISTORY")...),
			wantRouter: append(unitSeedIDs("ROUTER-DEMO", unitSeedRange(1, 15)...), historyIDs("ROUTER-HISTORY")...),
			wantGenerated: map[string][]string{
				"line":   unitSeedIDs("LINE-DEMO", unitSeedRange(2, 16)...),
				"router": unitSeedIDs("ROUTER-DEMO", unitSeedRange(1, 15)...),
			},
		},
		{
			name:       "UT-SI-012 empty history generates 0001-0030 for each kind",
			orders:     []Order{},
			wantLine:   unitSeedIDs("LINE-DEMO", unitSeedRange(1, 30)...),
			wantRouter: unitSeedIDs("ROUTER-DEMO", unitSeedRange(1, 30)...),
			wantGenerated: map[string][]string{
				"line":   unitSeedIDs("LINE-DEMO", unitSeedRange(1, 30)...),
				"router": unitSeedIDs("ROUTER-DEMO", unitSeedRange(1, 30)...),
			},
		},
		{
			name:       "UT-SI-013 adopted history ID ROUTER-DEMO-0003 is skipped by generation",
			orders:     []Order{{ResourceID: unitPointer("ROUTER-DEMO-0003"), ResourceType: "router"}},
			wantLine:   unitSeedIDs("LINE-DEMO", unitSeedRange(1, 30)...),
			wantRouter: unitSeedIDs("ROUTER-DEMO", unitSeedRange(1, 30)...),
			wantGenerated: map[string][]string{
				"line":   unitSeedIDs("LINE-DEMO", unitSeedRange(1, 30)...),
				"router": unitSeedIDs("ROUTER-DEMO", unitSeedRange(1, 30, 3)...),
			},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			history := make(map[string]bool)
			for _, order := range tt.orders {
				if order.ResourceID != nil {
					history[*order.ResourceID] = true
				}
			}
			gotIDs := map[string][]string{"line": {}, "router": {}}
			gotGenerated := map[string][]string{"line": {}, "router": {}}
			for _, resource := range seedResources(tt.orders) {
				gotIDs[resource.ResourceType] = append(gotIDs[resource.ResourceType], resource.ID)
				if !history[resource.ID] {
					gotGenerated[resource.ResourceType] = append(gotGenerated[resource.ResourceType], resource.ID)
				}
			}
			if !reflect.DeepEqual(gotIDs["line"], tt.wantLine) {
				t.Errorf("line inventory IDs:\n got=%v\nwant=%v", gotIDs["line"], tt.wantLine)
			}
			if !reflect.DeepEqual(gotIDs["router"], tt.wantRouter) {
				t.Errorf("router inventory IDs:\n got=%v\nwant=%v", gotIDs["router"], tt.wantRouter)
			}
			for _, kind := range []string{"line", "router"} {
				if !reflect.DeepEqual(gotGenerated[kind], tt.wantGenerated[kind]) {
					t.Errorf("%s generated IDs:\n got=%v\nwant=%v", kind, gotGenerated[kind], tt.wantGenerated[kind])
				}
			}
		})
	}
}
