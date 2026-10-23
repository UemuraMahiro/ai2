package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

var idPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)
var idempotencyKeyPattern = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

type Attributes map[string]string

type Detail struct {
	Before        Attributes `json:"before"`
	After         Attributes `json:"after"`
	ChangedFields []string   `json:"changed_fields"`
}

type Event struct {
	Status     string `json:"status"`
	OccurredAt string `json:"occurred_at"`
}

type Order struct {
	ID           string                     `json:"order_id"`
	ResourceID   *string                    `json:"resource_id"`
	ResourceType string                     `json:"resource_type"`
	RequestType  string                     `json:"request_type"`
	Status       string                     `json:"status"`
	AppliedAt    string                     `json:"applied_at"`
	UpdatedAt    string                     `json:"updated_at"`
	Detail       Detail                     `json:"detail"`
	History      []Event                    `json:"status_history"`
	Raw          map[string]json.RawMessage `json:"-"`
}

type orderFields Order

func (o *Order) UnmarshalJSON(data []byte) error {
	var fields orderFields
	if err := json.Unmarshal(data, &fields); err != nil {
		return errors.New("invalid order field types")
	}
	if err := json.Unmarshal(data, &fields.Raw); err != nil {
		return errors.New("invalid order object")
	}
	for _, key := range []string{"order_id", "resource_id", "resource_type", "request_type", "status", "applied_at", "updated_at", "detail", "status_history"} {
		value, ok := fields.Raw[key]
		if !ok || (key != "resource_id" && bytes.Equal(bytes.TrimSpace(value), []byte("null"))) {
			return fmt.Errorf("missing order field: %s", key)
		}
	}
	var detail map[string]json.RawMessage
	if err := json.Unmarshal(fields.Raw["detail"], &detail); err != nil {
		return errors.New("invalid detail object")
	}
	for _, key := range []string{"before", "after", "changed_fields"} {
		if _, ok := detail[key]; !ok {
			return fmt.Errorf("missing detail field: %s", key)
		}
	}
	*o = Order(fields)
	return nil
}

func (o Order) MarshalJSON() ([]byte, error) {
	if o.Raw != nil {
		return json.Marshal(o.Raw)
	}
	return json.Marshal(orderFields(o))
}

type Resource struct {
	ID           string                     `json:"resource_id"`
	ResourceType string                     `json:"resource_type"`
	Name         string                     `json:"name"`
	Location     string                     `json:"location"`
	PlanName     *string                    `json:"plan_name,omitempty"`
	ModelName    *string                    `json:"model_name,omitempty"`
	Raw          map[string]json.RawMessage `json:"-"`
}

type resourceFields Resource

func (r *Resource) UnmarshalJSON(data []byte) error {
	var fields resourceFields
	if err := json.Unmarshal(data, &fields); err != nil {
		return errors.New("invalid inventory field types")
	}
	if err := json.Unmarshal(data, &fields.Raw); err != nil {
		return errors.New("invalid inventory object")
	}
	for _, key := range []string{"resource_id", "resource_type", "name", "location"} {
		value, ok := fields.Raw[key]
		if !ok || bytes.Equal(bytes.TrimSpace(value), []byte("null")) {
			return errors.New("missing inventory field")
		}
	}
	if fields.ResourceType == "line" {
		if _, exists := fields.Raw["model_name"]; exists {
			return errors.New("nonapplicable model_name key")
		}
	} else if fields.ResourceType == "router" {
		if _, exists := fields.Raw["plan_name"]; exists {
			return errors.New("nonapplicable plan_name key")
		}
	}
	*r = Resource(fields)
	return nil
}

func (r Resource) MarshalJSON() ([]byte, error) {
	if r.Raw != nil {
		return json.Marshal(r.Raw)
	}
	return json.Marshal(resourceFields(r))
}

type Submission struct {
	Key     string `json:"key"`
	OrderID string `json:"order_id"`
}

type Envelope struct {
	Version     int          `json:"schema_version"`
	Orders      []Order      `json:"orders"`
	Resources   []Resource   `json:"resources"`
	Submissions []Submission `json:"submissions"`
}

func (e Envelope) MarshalJSON() ([]byte, error) {
	switch e.Version {
	case 1:
		return json.Marshal(struct {
			Version int     `json:"schema_version"`
			Orders  []Order `json:"orders"`
		}{e.Version, e.Orders})
	case 2:
		return json.Marshal(struct {
			Version   int        `json:"schema_version"`
			Orders    []Order    `json:"orders"`
			Resources []Resource `json:"resources"`
		}{e.Version, e.Orders, e.Resources})
	default:
		return json.Marshal(struct {
			Version     int          `json:"schema_version"`
			Orders      []Order      `json:"orders"`
			Resources   []Resource   `json:"resources"`
			Submissions []Submission `json:"submissions"`
		}{e.Version, e.Orders, e.Resources, e.Submissions})
	}
}

func utcInstant(value string) (time.Time, error) {
	t, err := time.Parse(time.RFC3339Nano, value)
	if err != nil {
		return time.Time{}, errors.New("invalid UTC timestamp")
	}
	_, offset := t.Zone()
	if offset != 0 {
		return time.Time{}, errors.New("timestamp is not UTC")
	}
	return t, nil
}

func validText(value string) bool {
	n := utf8.RuneCountInString(value)
	return utf8.ValidString(value) && value == strings.TrimSpace(value) && n >= 1 && n <= 100
}

func validateAttributes(a Attributes, kind string) error {
	keys := []string{"name", "location"}
	if kind == "line" {
		keys = append(keys, "plan_name")
	} else {
		keys = append(keys, "model_name")
	}
	if len(a) != 3 {
		return errors.New("incorrect attribute fields")
	}
	for _, key := range keys {
		if !validText(a[key]) {
			return errors.New("invalid attribute value")
		}
	}
	return nil
}

func validateOrder(o Order) error {
	if !idPattern.MatchString(o.ID) || !slices.Contains([]string{"line", "router"}, o.ResourceType) ||
		!slices.Contains([]string{"create", "change", "delete"}, o.RequestType) {
		return errors.New("invalid order identifier or category")
	}
	if o.ResourceID == nil {
		if o.RequestType != "create" {
			return errors.New("resource ID required")
		}
	} else if !idPattern.MatchString(*o.ResourceID) {
		return errors.New("invalid resource ID")
	}
	if o.Detail.ChangedFields == nil {
		return errors.New("changed_fields must be an array")
	}
	switch o.RequestType {
	case "create":
		if o.Detail.Before != nil || len(o.Detail.ChangedFields) != 0 {
			return errors.New("invalid create detail")
		}
		if err := validateAttributes(o.Detail.After, o.ResourceType); err != nil {
			return err
		}
	case "delete":
		if o.Detail.After != nil || len(o.Detail.ChangedFields) != 0 {
			return errors.New("invalid delete detail")
		}
		if err := validateAttributes(o.Detail.Before, o.ResourceType); err != nil {
			return err
		}
	case "change":
		if err := validateAttributes(o.Detail.Before, o.ResourceType); err != nil {
			return err
		}
		if err := validateAttributes(o.Detail.After, o.ResourceType); err != nil {
			return err
		}
		diff := make([]string, 0)
		for key, before := range o.Detail.Before {
			if before != o.Detail.After[key] {
				diff = append(diff, key)
			}
		}
		changed := append([]string{}, o.Detail.ChangedFields...)
		sort.Strings(diff)
		sort.Strings(changed)
		if len(diff) == 0 || !slices.Equal(diff, changed) {
			return errors.New("changed_fields does not match attributes")
		}
	}
	if len(o.History) == 0 || o.History[0].Status != "received" {
		return errors.New("history must start with received")
	}
	var previous time.Time
	lastStatus := ""
	for i, event := range o.History {
		at, err := utcInstant(event.OccurredAt)
		if err != nil || (i > 0 && at.Before(previous)) {
			return errors.New("invalid history chronology")
		}
		if i > 0 && !((lastStatus == "received" && (event.Status == "processing" || event.Status == "withdrawn")) ||
			(lastStatus == "processing" && (event.Status == "completed" || event.Status == "withdrawn"))) {
			return errors.New("invalid history transition")
		}
		lastStatus, previous = event.Status, at
	}
	start, err := utcInstant(o.AppliedAt)
	if err != nil {
		return err
	}
	end, err := utcInstant(o.UpdatedAt)
	if err != nil {
		return err
	}
	first, _ := utcInstant(o.History[0].OccurredAt)
	if !start.Equal(first) || !end.Equal(previous) || o.Status != lastStatus {
		return errors.New("history and current state differ")
	}
	return nil
}

func validateEnvelope(e Envelope) error {
	if e.Version != 1 && e.Version != 2 && e.Version != 3 {
		return errors.New("unsupported schema_version")
	}
	if e.Orders == nil || (e.Version != 1 && e.Resources == nil) {
		return errors.New("missing data arrays")
	}
	if e.Version == 3 && e.Submissions == nil {
		return errors.New("missing submissions array")
	}

	orderIDs := make(map[string]bool)
	historyTypes := make(map[string]map[string]bool)
	for _, o := range e.Orders {
		if orderIDs[o.ID] {
			return errors.New("duplicate order ID")
		}
		orderIDs[o.ID] = true
		if err := validateOrder(o); err != nil {
			return err
		}
		if o.ResourceID != nil {
			if historyTypes[*o.ResourceID] == nil {
				historyTypes[*o.ResourceID] = make(map[string]bool)
			}
			historyTypes[*o.ResourceID][o.ResourceType] = true
		}
	}

	resourceIDs := make(map[string]bool)
	for _, r := range e.Resources {
		if !idPattern.MatchString(r.ID) || resourceIDs[r.ID] || !validText(r.Name) || !validText(r.Location) {
			return errors.New("invalid or duplicate inventory resource")
		}
		resourceIDs[r.ID] = true
		if r.ResourceType == "line" {
			if r.PlanName == nil || !validText(*r.PlanName) || r.ModelName != nil {
				return errors.New("invalid line attributes")
			}
		} else if r.ResourceType == "router" {
			if r.ModelName == nil || !validText(*r.ModelName) || r.PlanName != nil {
				return errors.New("invalid router attributes")
			}
		} else {
			return errors.New("invalid resource type")
		}
		for kind := range historyTypes[r.ID] {
			if kind != r.ResourceType {
				return errors.New("inventory and history type differ")
			}
		}
	}

	if e.Version == 3 {
		keys := make(map[string]bool)
		assignedOrder := make(map[string]bool)
		for _, submission := range e.Submissions {
			if !idempotencyKeyPattern.MatchString(submission.Key) {
				return errors.New("invalid submission key")
			}
			if keys[submission.Key] {
				return errors.New("duplicate submission key")
			}
			keys[submission.Key] = true
			if !orderIDs[submission.OrderID] {
				return errors.New("submission order not found")
			}
			if assignedOrder[submission.OrderID] {
				return errors.New("duplicate submission order")
			}
			assignedOrder[submission.OrderID] = true
		}
	}
	return nil
}
