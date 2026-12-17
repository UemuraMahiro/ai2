package main

import (
	"net/url"
	"reflect"
	"strings"
	"testing"
)

// F1/F2: 境界を切り捨てず、語数は重複除去前、文字数はコードポイントで検証する。
func TestUnitQueryBoundaries(t *testing.T) {
	tests := []struct {
		name      string
		input     string
		inventory bool
		valid     bool
	}{
		{"orders-empty", "", false, true},
		{"orders-1000", strings.Repeat(" ", 999) + "a", false, true},
		{"orders-1001-before-trim", strings.Repeat(" ", 1000) + "a", false, false},
		{"term-64-supplementary", strings.Repeat("😀", 64), false, true},
		{"term-65-supplementary", strings.Repeat("😀", 65), false, false},
		{"20-duplicate-terms", strings.Repeat("a,", 19) + "a", false, true},
		{"21-duplicate-terms", strings.Repeat("a,", 20) + "a", false, false},
		{"empty-terms-not-counted", strings.Repeat(" ,", 30), false, true},
		{"inventory-100-supplementary", strings.Repeat("😀", 100), true, true},
		{"inventory-101-supplementary", strings.Repeat("😀", 101), true, false},
		{"inventory-101-before-trim", strings.Repeat(" ", 100) + "a", true, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := parseQuery(url.Values{"q": {tt.input}}.Encode(), tt.inventory)
			if (err == nil) != tt.valid {
				t.Fatalf("valid=%v, error=%v", tt.valid, err)
			}
		})
	}
	for _, character := range []string{"a", "日", "😀"} {
		input := strings.Repeat(strings.Repeat(character, 49)+",", 19) + strings.Repeat(character, 50)
		for _, extra := range []string{"", character} {
			_, err := parseQuery(url.Values{"q": {input + extra}}.Encode(), false)
			if (err == nil) != (extra == "") {
				t.Errorf("1000/1001 non-whitespace boundary for %q: %v", character, err)
			}
		}
	}
}

func TestUnitQueryNormalization(t *testing.T) {
	for _, tt := range []struct {
		name      string
		input     string
		inventory bool
		want      []string
	}{
		{"orders", " A, a, ,B,Ａ,Ä,ä,a，b,%_", false, []string{"a", "b", "Ａ", "Ä", "ä", "a，b", "%_"}},
		{"inventory-comma-is-literal", " A,B ", true, []string{"a,b"}},
		{"inventory-whitespace", " \t ", true, []string{}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			q, err := parseQuery(url.Values{"q": {tt.input}}.Encode(), tt.inventory)
			if err != nil || !reflect.DeepEqual(q.Terms, tt.want) {
				t.Fatalf("terms=%v, want=%v, error=%v", q.Terms, tt.want, err)
			}
		})
	}
	if got := asciiLower("AZ_ÄΣＡ"); got != "az_ÄΣＡ" {
		t.Fatalf("ASCII-only folding changed other code points: %q", got)
	}
}

func TestUnitQueryParameterContracts(t *testing.T) {
	for _, inventory := range []bool{false, true} {
		for _, raw := range []string{
			"q=a&q=a", "page=1&page=1", "page_size=20&page_size=20",
			"unknown=x", "resource_type=", "resource_type=LINE", "page=",
			"page=0", "page=-1", "page=1.5", "page=1e2", "page=9007199254740992",
			"page_size=", "page_size=10", "page_size=020", "q=%FF", "q=%ZZ",
		} {
			if _, err := parseQuery(raw, inventory); err == nil {
				t.Errorf("inventory=%v: accepted invalid query %q", inventory, raw)
			}
		}
	}
	for _, raw := range []string{"request_type=create", "status=received"} {
		if _, err := parseQuery(raw, true); err == nil {
			t.Errorf("inventory accepted order-only filter: %s", raw)
		}
	}
	for _, raw := range []string{"request_type=", "request_type=other", "status=", "status=other"} {
		if _, err := parseQuery(raw, false); err == nil {
			t.Errorf("orders accepted invalid category: %s", raw)
		}
	}
	q, err := parseQuery("page=9007199254740991&page_size=100&status=received&status=received&status=processing", false)
	if err != nil || q.Page != 9007199254740991 || q.Size != 100 ||
		!reflect.DeepEqual(q.Statuses, []string{"received", "processing"}) {
		t.Fatalf("valid repeated categories/max page rejected: %+v, %v", q, err)
	}
	for _, size := range []string{"20", "50", "100"} {
		if _, _, err := parsePageQuery("page_size=" + size); err != nil {
			t.Errorf("valid page size %s: %v", size, err)
		}
	}
	for _, raw := range []string{"q=a", "page=1&page=1", "page_size=0", "page=0", "page=%ZZ"} {
		if _, _, err := parsePageQuery(raw); err == nil {
			t.Errorf("F4/F6 page-only query accepted %q", raw)
		}
	}
	page, size, err := parsePageQuery("")
	if err != nil || page != 1 || size != 20 {
		t.Fatalf("paging defaults: page=%d size=%d error=%v", page, size, err)
	}
}

func TestUnitOrderFilteringAndStableSort(t *testing.T) {
	line, router := "LINE-X", "ROUTER-X"
	s := &Store{data: Envelope{Orders: []Order{
		{ID: "C", ResourceID: &line, ResourceType: "line", RequestType: "change", Status: "completed", UpdatedAt: "2026-01-01T00:00:01Z"},
		{ID: "B", ResourceID: &router, ResourceType: "router", RequestType: "delete", Status: "processing", UpdatedAt: "2026-01-01T00:00:00Z"},
		{ID: "A", ResourceType: "line", RequestType: "create", Status: "received", UpdatedAt: "2026-01-01T00:00:00Z"},
	}}}
	tests := []struct {
		name string
		raw  string
		want []string
	}{
		{"all-newest-then-id", "", []string{"C", "A", "B"}},
		{"ID-and-resource-OR", "q=a,router-x", []string{"A", "B"}},
		{"categories-AND", "resource_type=line&status=received&status=processing&request_type=create", []string{"A"}},
		{"type-OR", "resource_type=line&resource_type=router", []string{"C", "A", "B"}},
		{"unassigned-is-not-searchable", "q=未割当", []string{}},
		{"literal-not-wildcard", "q=%25", []string{}},
		{"no-Unicode-case-fold", "q=K", []string{}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			q, err := parseQuery(tt.raw, false)
			if err != nil {
				t.Fatal(err)
			}
			result := s.orders(q)
			got := make([]string, 0, len(result.Items))
			for _, row := range result.Items {
				got = append(got, row.ID)
			}
			if !reflect.DeepEqual(got, tt.want) || result.Total != len(tt.want) || result.Page != 1 {
				t.Fatalf("got=%v total=%d page=%d want=%v", got, result.Total, result.Page, tt.want)
			}
		})
	}
}

func TestUnitResourceSearchFields(t *testing.T) {
	plan, model := "plan-only", "model-only"
	s := &Store{data: Envelope{Resources: []Resource{
		{ID: "B", ResourceType: "router", Name: "Second", Location: "Osaka", ModelName: &model},
		{ID: "A", ResourceType: "line", Name: "Alpha,Beta", Location: "Tokyo", PlanName: &plan},
	}}}
	for _, tt := range []struct {
		raw  string
		want []string
	}{
		{"", []string{"A", "B"}},
		{"q=alpha,beta", []string{"A"}},
		{"q=tokYO", []string{"A"}},
		{"q=second&resource_type=line", []string{}},
		{"q=plan-only", []string{}},
		{"q=model-only", []string{}},
		{"q=A&resource_type=router", []string{"B"}},
	} {
		q, err := parseQuery(tt.raw, true)
		if err != nil {
			t.Fatal(err)
		}
		result := s.resources(q)
		got := make([]string, 0, len(result.Items))
		for _, row := range result.Items {
			got = append(got, row.ID)
		}
		if !reflect.DeepEqual(got, tt.want) {
			t.Errorf("%q: got=%v want=%v", tt.raw, got, tt.want)
		}
	}
}

func TestUnitPaginationBoundaries(t *testing.T) {
	items := make([]int, 121)
	for i := range items {
		items[i] = i
	}
	for _, tt := range []struct {
		size int
		page int64
		want int64
		from int
		n    int
	}{
		{20, 1, 1, 0, 20}, {20, 2, 2, 20, 20}, {20, 999, 7, 120, 1},
		{50, 999, 3, 100, 21}, {100, 9007199254740991, 2, 100, 21},
	} {
		got := paginate(items, Query{Size: tt.size, Page: tt.page})
		if got.Total != 121 || got.Page != tt.want || got.Size != tt.size ||
			len(got.Items) != tt.n || got.Items[0] != tt.from {
			t.Errorf("size=%d page=%d: %+v", tt.size, tt.page, got)
		}
	}
	empty := paginate([]int{}, Query{Size: 20, Page: 999})
	if empty.Items == nil || len(empty.Items) != 0 || empty.Total != 0 || empty.Page != 1 {
		t.Fatalf("empty result must be an array at page 1: %+v", empty)
	}
}
