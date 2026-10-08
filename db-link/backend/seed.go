package main

import (
	"fmt"
	"sort"
	"time"
)

func seedOrders() []Order {
	orders := make([]Order, 0, 120)
	base := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	for _, kind := range []string{"line", "router"} {
		for _, request := range []string{"create", "change", "delete"} {
			for _, status := range []string{"received", "processing", "completed", "withdrawn"} {
				for i := 0; i < 5; i++ {
					id := fmt.Sprintf("%s-HISTORY-%04d", kind, len(orders)+1)
					resourceID := fmt.Sprintf("%s-ASSET-%04d", kind, (len(orders)%24)+1)
					var related *string
					if request != "create" || i%2 == 1 {
						related = &resourceID
					}
					attrs := Attributes{"name": "履歴対象 " + resourceID, "location": "旧設置区画"}
					if kind == "line" {
						attrs["plan_name"] = "学習用プラン"
					} else {
						attrs["model_name"] = "学習用機種"
					}
					detail := Detail{ChangedFields: []string{}}
					switch request {
					case "create":
						detail.After = attrs
					case "delete":
						detail.Before = attrs
					case "change":
						detail.Before = attrs
						detail.After = make(Attributes)
						for k, v := range attrs {
							detail.After[k] = v
						}
						detail.After["location"] = "変更後区画"
						detail.ChangedFields = []string{"location"}
					}
					at := base.Add(time.Duration(len(orders)/2) * time.Hour)
					history := []Event{{Status: "received", OccurredAt: at.Format(time.RFC3339Nano)}}
					if status == "processing" || status == "completed" {
						history = append(history, Event{"processing", at.Add(time.Minute).Format(time.RFC3339Nano)})
					}
					if status == "completed" || status == "withdrawn" {
						history = append(history, Event{status, at.Add(2 * time.Minute).Format(time.RFC3339Nano)})
					}
					orders = append(orders, Order{
						ID: id, ResourceID: related, ResourceType: kind, RequestType: request,
						Status: status, AppliedAt: history[0].OccurredAt, UpdatedAt: history[len(history)-1].OccurredAt,
						Detail: detail, History: history,
					})
				}
			}
		}
	}
	return orders
}

func seedResources(orders []Order) []Resource {
	types := make(map[string]map[string]bool)
	used := make(map[string]bool)
	for _, o := range orders {
		if o.ResourceID == nil {
			continue
		}
		id := *o.ResourceID
		used[id] = true
		if types[id] == nil {
			types[id] = make(map[string]bool)
		}
		types[id][o.ResourceType] = true
	}
	resources := make([]Resource, 0, 60)
	for _, kind := range []string{"line", "router"} {
		candidates := make([]string, 0)
		for id, kinds := range types {
			if len(kinds) == 1 && kinds[kind] {
				candidates = append(candidates, id)
			}
		}
		sort.Strings(candidates)
		if len(candidates) > 15 {
			candidates = candidates[:15]
		}
		prefix := "LINE-DEMO"
		if kind == "router" {
			prefix = "ROUTER-DEMO"
		}
		for n := 1; len(candidates) < 30; n++ {
			id := fmt.Sprintf("%s-%04d", prefix, n)
			if used[id] {
				continue
			}
			used[id] = true
			candidates = append(candidates, id)
		}
		for i, id := range candidates {
			r := Resource{
				ID: id, ResourceType: kind,
				Name:     fmt.Sprintf("管理対象 %s %02d", kind, i+1),
				Location: []string{"東区画", "West area", "試験室,北"}[i%3],
			}
			if i == 0 {
				r.Name = "Alpha,学習端末"
			}
			value := fmt.Sprintf("属性専用 %s %02d", kind, i+1)
			if kind == "line" {
				r.PlanName = &value
			} else {
				r.ModelName = &value
			}
			resources = append(resources, r)
		}
	}
	sort.Slice(resources, func(i, j int) bool { return resources[i].ID < resources[j].ID })
	return resources
}
