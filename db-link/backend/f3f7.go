package main

import (
	"errors"
	"fmt"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

type CreateOrderRequest struct {
	ResourceType string
	RequestType  string
	ResourceID   *string
	Attributes   map[string]string
}

type ResourceDetailResponse struct {
	Resource Resource       `json:"resource"`
	Orders   Page[OrderRow] `json:"orders"`
}

type DashboardCounts struct {
	Received   int `json:"received"`
	Processing int `json:"processing"`
}

type DashboardItem struct {
	OrderID      string `json:"order_id"`
	ResourceID   string `json:"resource_id"`
	ResourceType string `json:"resource_type"`
	RequestType  string `json:"request_type"`
	Status       string `json:"status"`
	UpdatedAt    string `json:"updated_at"`
}

type DashboardResponse struct {
	Counts DashboardCounts `json:"counts"`
	Items  []DashboardItem `json:"items"`
}

type ActivityItem struct {
	OrderID      string `json:"order_id"`
	Status       string `json:"status"`
	ResourceID   string `json:"resource_id"`
	ResourceType string `json:"resource_type"`
	RequestType  string `json:"request_type"`
	OccurredAt   string `json:"occurred_at"`
	EventIndex   int    `json:"event_index"`
}

func normalizeAttributeValue(value string) (string, error) {
	if !utf8.ValidString(value) {
		return "", errors.New("invalid UTF-8")
	}
	trimmed := strings.TrimSpace(value)
	runes := utf8.RuneCountInString(trimmed)
	if runes < 1 || runes > 100 {
		return "", errors.New("attribute length out of range")
	}
	return trimmed, nil
}

func normalizeAttributes(input map[string]string, resourceType string) (Attributes, error) {
	if input == nil {
		return nil, errors.New("attributes are required")
	}
	keys := []string{"name", "location"}
	if resourceType == "line" {
		keys = append(keys, "plan_name")
	} else {
		keys = append(keys, "model_name")
	}
	if len(input) != len(keys) {
		return nil, errors.New("incorrect attributes")
	}
	result := make(Attributes, len(keys))
	for _, key := range keys {
		value, ok := input[key]
		if !ok {
			return nil, errors.New("missing attribute")
		}
		normalized, err := normalizeAttributeValue(value)
		if err != nil {
			return nil, err
		}
		result[key] = normalized
	}
	return result, nil
}

func (s *Store) findResource(id string, resourceType string) *Resource {
	for i := range s.data.Resources {
		resource := &s.data.Resources[i]
		if resource.ID == id && resource.ResourceType == resourceType {
			return resource
		}
	}
	return nil
}

func resourceAttributes(resource *Resource) Attributes {
	if resource == nil {
		return nil
	}
	attributes := Attributes{
		"name":     resource.Name,
		"location": resource.Location,
	}
	if resource.ResourceType == "line" && resource.PlanName != nil {
		attributes["plan_name"] = *resource.PlanName
	}
	if resource.ResourceType == "router" && resource.ModelName != nil {
		attributes["model_name"] = *resource.ModelName
	}
	return attributes
}

func changedFields(before Attributes, after Attributes) []string {
	keys := []string{"name", "location"}
	if _, ok := before["plan_name"]; ok {
		keys = append(keys, "plan_name")
	} else {
		keys = append(keys, "model_name")
	}
	changes := make([]string, 0, len(keys))
	for _, key := range keys {
		if before[key] != after[key] {
			changes = append(changes, key)
		}
	}
	sort.Strings(changes)
	return changes
}

func (s *Store) nextOrderID() string {
	existing := make(map[string]bool, len(s.data.Orders))
	for _, order := range s.data.Orders {
		existing[order.ID] = true
	}
	for index := 1; ; index++ {
		candidate := fmt.Sprintf("ORDER-DEMO-%04d", index)
		if !existing[candidate] {
			return candidate
		}
	}
}

func attributesEqual(a Attributes, b Attributes) bool {
	if len(a) != len(b) {
		return false
	}
	for key, value := range a {
		if b[key] != value {
			return false
		}
	}
	return true
}

func sameSubmissionRequest(order Order, request CreateOrderRequest) bool {
	if order.RequestType != request.RequestType || order.ResourceType != request.ResourceType {
		return false
	}
	if (order.ResourceID == nil) != (request.ResourceID == nil) {
		return false
	}
	if order.ResourceID != nil && request.ResourceID != nil && *order.ResourceID != *request.ResourceID {
		return false
	}
	switch request.RequestType {
	case "create", "change":
		return attributesEqual(order.Detail.After, request.Attributes)
	case "delete":
		return true
	default:
		return false
	}
}

func (s *Store) createOrder(request CreateOrderRequest, idempotencyKey string) (Order, int, *AppError) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !slices.Contains([]string{"line", "router"}, request.ResourceType) {
		return Order{}, 0, &AppError{"INVALID_INPUT", 400, errors.New("invalid resource_type")}
	}
	if !slices.Contains([]string{"create", "change", "delete"}, request.RequestType) {
		return Order{}, 0, &AppError{"INVALID_INPUT", 400, errors.New("invalid request_type")}
	}
	if request.RequestType == "create" {
		if request.ResourceID != nil {
			return Order{}, 0, &AppError{"INVALID_INPUT", 400, errors.New("resource_id must be null for create")}
		}
	} else {
		if request.ResourceID == nil || !idPattern.MatchString(*request.ResourceID) {
			return Order{}, 0, &AppError{"INVALID_INPUT", 400, errors.New("resource_id is required")}
		}
	}

	var normalized Attributes
	if request.RequestType == "delete" {
		if len(request.Attributes) > 0 {
			return Order{}, 0, &AppError{"INVALID_INPUT", 400, errors.New("attributes must be omitted for delete")}
		}
	} else {
		normalizedValue, err := normalizeAttributes(request.Attributes, request.ResourceType)
		if err != nil {
			return Order{}, 0, &AppError{"INVALID_INPUT", 400, err}
		}
		normalized = normalizedValue
		request.Attributes = normalized
	}

	for _, submission := range s.data.Submissions {
		if submission.Key != idempotencyKey {
			continue
		}
		for _, order := range s.data.Orders {
			if order.ID != submission.OrderID {
				continue
			}
			if sameSubmissionRequest(order, request) {
				return order, 200, nil
			}
			return Order{}, 0, &AppError{"IDEMPOTENCY_KEY_CONFLICT", 409, nil}
		}
		return Order{}, 0, &AppError{"STORAGE_DATA_INVALID", 0, errors.New("submission points to missing order")}
	}

	var detail Detail
	switch request.RequestType {
	case "create":
		detail = Detail{Before: nil, After: normalized, ChangedFields: []string{}}
	case "change":
		resource := s.findResource(*request.ResourceID, request.ResourceType)
		if resource == nil {
			return Order{}, 0, &AppError{"RESOURCE_NOT_FOUND", 404, nil}
		}
		before := resourceAttributes(resource)
		changes := changedFields(before, normalized)
		if len(changes) == 0 {
			return Order{}, 0, &AppError{"INVALID_INPUT", 400, errors.New("change must include at least one modified field")}
		}
		detail = Detail{Before: before, After: normalized, ChangedFields: changes}
	case "delete":
		resource := s.findResource(*request.ResourceID, request.ResourceType)
		if resource == nil {
			return Order{}, 0, &AppError{"RESOURCE_NOT_FOUND", 404, nil}
		}
		detail = Detail{Before: resourceAttributes(resource), After: nil, ChangedFields: []string{}}
	}

	at := s.now().UTC().Format(time.RFC3339Nano)
	order := Order{
		ID:           s.nextOrderID(),
		ResourceID:   request.ResourceID,
		ResourceType: request.ResourceType,
		RequestType:  request.RequestType,
		Status:       "received",
		AppliedAt:    at,
		UpdatedAt:    at,
		Detail:       detail,
		History:      []Event{{Status: "received", OccurredAt: at}},
	}

	candidate := s.data
	candidate.Orders = append(append([]Order{}, s.data.Orders...), order)
	candidate.Submissions = append(append([]Submission{}, s.data.Submissions...), Submission{Key: idempotencyKey, OrderID: order.ID})
	if err := validateEnvelope(candidate); err != nil {
		return Order{}, 0, &AppError{"STORAGE_DATA_INVALID", 0, err}
	}
	if err := s.save(candidate); err != nil {
		return Order{}, 0, &AppError{"DATA_WRITE_FAILED", 500, err}
	}
	s.data = candidate
	return order, 201, nil
}

func (s *Store) resourceDetail(id string, page int64, size int) (ResourceDetailResponse, *AppError) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	var resource *Resource
	for i := range s.data.Resources {
		if s.data.Resources[i].ID == id {
			resource = &s.data.Resources[i]
			break
		}
	}
	if resource == nil {
		return ResourceDetailResponse{}, &AppError{"RESOURCE_NOT_FOUND", 404, nil}
	}
	rows := make([]OrderRow, 0)
	for _, order := range s.data.Orders {
		if order.ResourceID != nil && *order.ResourceID == id {
			rows = append(rows, OrderRow{order.ID, order.ResourceType, order.RequestType, order.AppliedAt, order.UpdatedAt, order.Status})
		}
	}
	sort.Slice(rows, func(i, j int) bool {
		a, _ := utcInstant(rows[i].UpdatedAt)
		b, _ := utcInstant(rows[j].UpdatedAt)
		if a.Equal(b) {
			return rows[i].ID < rows[j].ID
		}
		return a.After(b)
	})
	result := paginate(rows, Query{Page: page, Size: size})
	return ResourceDetailResponse{Resource: *resource, Orders: result}, nil
}

func (s *Store) dashboard() DashboardResponse {
	s.mu.RLock()
	defer s.mu.RUnlock()

	response := DashboardResponse{Counts: DashboardCounts{}, Items: []DashboardItem{}}
	for _, order := range s.data.Orders {
		if order.Status == "received" {
			response.Counts.Received++
		} else if order.Status == "processing" {
			response.Counts.Processing++
		}
	}
	rows := make([]Order, 0)
	for _, order := range s.data.Orders {
		if order.Status == "received" || order.Status == "processing" {
			rows = append(rows, order)
		}
	}
	sort.Slice(rows, func(i, j int) bool {
		a, _ := utcInstant(rows[i].UpdatedAt)
		b, _ := utcInstant(rows[j].UpdatedAt)
		if a.Equal(b) {
			return rows[i].ID < rows[j].ID
		}
		return a.After(b)
	})
	limit := 5
	if len(rows) < limit {
		limit = len(rows)
	}
	response.Items = make([]DashboardItem, 0, limit)
	for index := 0; index < limit; index++ {
		order := rows[index]
		resourceID := ""
		if order.ResourceID != nil {
			resourceID = *order.ResourceID
		}
		response.Items = append(response.Items, DashboardItem{
			OrderID: order.ID, ResourceID: resourceID, ResourceType: order.ResourceType,
			RequestType: order.RequestType, Status: order.Status, UpdatedAt: order.UpdatedAt,
		})
	}
	return response
}

func (s *Store) activity(page int64, size int) Page[ActivityItem] {
	s.mu.RLock()
	defer s.mu.RUnlock()

	events := make([]ActivityItem, 0)
	for _, order := range s.data.Orders {
		resourceID := ""
		if order.ResourceID != nil {
			resourceID = *order.ResourceID
		}
		for index, event := range order.History {
			events = append(events, ActivityItem{
				OrderID: order.ID, Status: event.Status, ResourceID: resourceID,
				ResourceType: order.ResourceType, RequestType: order.RequestType,
				OccurredAt: event.OccurredAt, EventIndex: index,
			})
		}
	}
	sort.Slice(events, func(i, j int) bool {
		a, _ := utcInstant(events[i].OccurredAt)
		b, _ := utcInstant(events[j].OccurredAt)
		if !a.Equal(b) {
			return a.After(b)
		}
		if events[i].OrderID != events[j].OrderID {
			return events[i].OrderID < events[j].OrderID
		}
		return events[i].EventIndex > events[j].EventIndex
	})
	return paginate(events, Query{Page: page, Size: size})
}
