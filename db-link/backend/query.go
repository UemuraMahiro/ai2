package main

import (
	"errors"
	"net/url"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"
)

var decimal = regexp.MustCompile(`^[0-9]+$`)

type Query struct {
	Terms    []string
	Types    []string
	Requests []string
	Statuses []string
	Page     int64
	Size     int
}

func asciiLower(s string) string {
	return strings.Map(func(r rune) rune {
		if r >= 'A' && r <= 'Z' {
			return r + 32
		}
		return r
	}, s)
}

func parseQuery(raw string, inventory bool) (Query, error) {
	values, err := url.ParseQuery(raw)
	if err != nil {
		return Query{}, errors.New("invalid query encoding")
	}
	q := Query{Terms: []string{}, Page: 1, Size: 20}
	allowed := []string{"q", "resource_type", "page", "page_size"}
	if !inventory {
		allowed = append(allowed, "request_type", "status")
	}
	for key := range values {
		if !slices.Contains(allowed, key) {
			return q, errors.New("unknown query parameter")
		}
	}
	for _, key := range []string{"q", "page", "page_size"} {
		if len(values[key]) > 1 {
			return q, errors.New("duplicate query parameter")
		}
	}
	input := values.Get("q")
	if !utf8.ValidString(input) {
		return q, errors.New("invalid UTF-8 query")
	}
	limit := 1000
	if inventory {
		limit = 100
	}
	if utf8.RuneCountInString(input) > limit {
		return q, errors.New("query length exceeded")
	}
	if inventory {
		if term := strings.TrimSpace(input); term != "" {
			q.Terms = []string{asciiLower(term)}
		}
	} else {
		seen := make(map[string]bool)
		count := 0
		for _, part := range strings.Split(input, ",") {
			term := strings.TrimSpace(part)
			if term == "" {
				continue
			}
			count++
			if count > 20 || utf8.RuneCountInString(term) > 64 {
				return q, errors.New("query term limit exceeded")
			}
			term = asciiLower(term)
			if !seen[term] {
				q.Terms = append(q.Terms, term)
				seen[term] = true
			}
		}
	}
	for key, permitted := range map[string][]string{
		"resource_type": {"line", "router"},
		"request_type":  {"create", "change", "delete"},
		"status":        {"received", "processing", "completed", "withdrawn"},
	} {
		selected := make([]string, 0)
		for _, value := range values[key] {
			if !slices.Contains(permitted, value) {
				return q, errors.New("invalid category")
			}
			if !slices.Contains(selected, value) {
				selected = append(selected, value)
			}
		}
		switch key {
		case "resource_type":
			q.Types = selected
		case "request_type":
			q.Requests = selected
		case "status":
			q.Statuses = selected
		}
	}
	if values.Has("page") {
		page := values.Get("page")
		if !decimal.MatchString(page) {
			return q, errors.New("invalid page format")
		}
		value, err := strconv.ParseInt(page, 10, 64)
		if err != nil || value < 1 || value > 9007199254740991 {
			return q, errors.New("invalid page range")
		}
		q.Page = value
	}
	if values.Has("page_size") {
		value := values.Get("page_size")
		if !slices.Contains([]string{"20", "50", "100"}, value) {
			return q, errors.New("invalid page size")
		}
		q.Size, _ = strconv.Atoi(value)
	}
	return q, nil
}

func selected(values []string, value string) bool {
	return len(values) == 0 || slices.Contains(values, value)
}
func containsAny(terms []string, fields ...string) bool {
	if len(terms) == 0 {
		return true
	}
	for _, term := range terms {
		for _, field := range fields {
			if strings.Contains(asciiLower(field), term) {
				return true
			}
		}
	}
	return false
}

type OrderRow struct {
	ID           string `json:"order_id"`
	ResourceType string `json:"resource_type"`
	RequestType  string `json:"request_type"`
	AppliedAt    string `json:"applied_at"`
	UpdatedAt    string `json:"updated_at"`
	Status       string `json:"status"`
}

type Page[T any] struct {
	Items []T   `json:"items"`
	Total int   `json:"total"`
	Page  int64 `json:"page"`
	Size  int   `json:"page_size"`
}

func paginate[T any](items []T, q Query) Page[T] {
	total := len(items)
	pages := int64((total + q.Size - 1) / q.Size)
	if pages < 1 {
		pages = 1
	}
	page := q.Page
	if page > pages {
		page = pages
	}
	start := int(page-1) * q.Size
	end := min(start+q.Size, total)
	return Page[T]{items[start:end], total, page, q.Size}
}

func (s *Store) orders(q Query) Page[OrderRow] {
	s.mu.RLock()
	defer s.mu.RUnlock()
	orders := make([]Order, 0)
	for _, o := range s.data.Orders {
		related := ""
		if o.ResourceID != nil {
			related = *o.ResourceID
		}
		if selected(q.Types, o.ResourceType) && selected(q.Requests, o.RequestType) &&
			selected(q.Statuses, o.Status) && containsAny(q.Terms, o.ID, related) {
			orders = append(orders, o)
		}
	}
	sort.Slice(orders, func(i, j int) bool {
		a, _ := utcInstant(orders[i].UpdatedAt)
		b, _ := utcInstant(orders[j].UpdatedAt)
		if a.Equal(b) {
			return orders[i].ID < orders[j].ID
		}
		return a.After(b)
	})
	rows := make([]OrderRow, 0, len(orders))
	for _, o := range orders {
		rows = append(rows, OrderRow{o.ID, o.ResourceType, o.RequestType, o.AppliedAt, o.UpdatedAt, o.Status})
	}
	return paginate(rows, q)
}

func (s *Store) resources(q Query) Page[Resource] {
	s.mu.RLock()
	defer s.mu.RUnlock()
	items := make([]Resource, 0)
	for _, r := range s.data.Resources {
		if selected(q.Types, r.ResourceType) && containsAny(q.Terms, r.ID, r.Name, r.Location) {
			items = append(items, r)
		}
	}
	sort.Slice(items, func(i, j int) bool { return items[i].ID < items[j].ID })
	return paginate(items, q)
}

func (s *Store) order(id string) (Order, *AppError) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, o := range s.data.Orders {
		if o.ID == id {
			return o, nil
		}
	}
	return Order{}, &AppError{"ORDER_NOT_FOUND", 404, nil}
}
