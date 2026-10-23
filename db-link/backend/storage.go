package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

type Store struct {
	mu   sync.RWMutex
	data Envelope
	path string
	lock *OSLock
	log  io.Writer
	now  func() time.Time
}

func openStore(dir string, log io.Writer) (*Store, error) {
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, &AppError{"STORAGE_READ_FAILED", 0, err}
	}
	if err := localNTFS(dir); err != nil {
		return nil, &AppError{"STORAGE_LOCATION_UNSUPPORTED", 0, err}
	}
	lock, err := acquireLock(dir)
	if err != nil {
		return nil, &AppError{"STORAGE_LOCK_FAILED", 0, err}
	}
	s := &Store{path: filepath.Join(dir, "orders.json"), lock: lock, log: log, now: time.Now}
	if err := s.load(); err != nil {
		if releaseErr := lock.Close(); releaseErr != nil {
			diagnostic(log, "unlock", &AppError{"STORAGE_LOCK_FAILED", 0, releaseErr}, "")
		}
		return nil, err
	}
	return s, nil
}

func (s *Store) load() error {
	body, err := os.ReadFile(s.path)
	if errors.Is(err, os.ErrNotExist) {
		entries, scanErr := os.ReadDir(filepath.Dir(s.path))
		if scanErr != nil {
			return &AppError{"STORAGE_READ_FAILED", 0, scanErr}
		}
		for _, entry := range entries {
			if strings.HasPrefix(entry.Name(), filepath.Base(s.path)+".tmp-") {
				return &AppError{"STORAGE_INITIALIZATION_INTERRUPTED", 0, nil}
			}
		}
		orders := seedOrders()
		e := Envelope{Version: 3, Orders: orders, Resources: seedResources(orders), Submissions: []Submission{}}
		if err := validateEnvelope(e); err != nil {
			return &AppError{"STORAGE_DATA_INVALID", 0, err}
		}
		if err := s.save(e); err != nil {
			return &AppError{"STORAGE_WRITE_FAILED", 0, err}
		}
		s.data = e
		return nil
	}
	if err != nil {
		return &AppError{"STORAGE_READ_FAILED", 0, err}
	}
	if !utf8.Valid(body) {
		return &AppError{"STORAGE_DATA_INVALID", 0, errors.New("invalid UTF-8 JSON")}
	}

	var e Envelope
	if err := json.Unmarshal(body, &e); err != nil {
		return &AppError{"STORAGE_DATA_INVALID", 0, errors.New("invalid JSON field structure")}
	}
	if err := validateEnvelope(e); err != nil {
		return &AppError{"STORAGE_DATA_INVALID", 0, err}
	}
	if e.Version == 1 {
		e.Version, e.Resources = 2, seedResources(e.Orders)
		if err := validateEnvelope(e); err != nil {
			return &AppError{"STORAGE_DATA_INVALID", 0, err}
		}
		if err := s.save(e); err != nil {
			return &AppError{"MIGRATION_WRITE_FAILED", 0, err}
		}
	}
	if e.Version == 2 {
		e.Version = 3
		e.Submissions = []Submission{}
		if err := validateEnvelope(e); err != nil {
			return &AppError{"STORAGE_DATA_INVALID", 0, err}
		}
		if err := s.save(e); err != nil {
			return &AppError{"MIGRATION_WRITE_FAILED", 0, err}
		}
	}
	s.data = e
	return nil
}

func (s *Store) save(e Envelope) (result error) {
	body, err := json.Marshal(e)
	if err != nil {
		return err
	}
	f, err := os.CreateTemp(filepath.Dir(s.path), "orders.json.tmp-*")
	if err != nil {
		return err
	}
	temp := f.Name()
	closed := false
	defer func() {
		if !closed {
			if err := f.Close(); err != nil {
				result = errors.Join(result, err)
			}
		}
		if result != nil {
			if err := os.Remove(temp); err != nil && !errors.Is(err, os.ErrNotExist) {
				diagnostic(s.log, "temporary_cleanup", &AppError{"DATA_WRITE_FAILED", 500, err}, "")
			}
		}
	}()
	if _, err := io.Copy(f, bytes.NewReader(body)); err != nil {
		return err
	}
	if err := f.Sync(); err != nil {
		return err
	}
	err = f.Close()
	closed = true
	if err != nil {
		return err
	}
	return replaceFile(temp, s.path)
}

func (s *Store) withdraw(id string) (Order, *AppError) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, o := range s.data.Orders {
		if o.ID != id {
			continue
		}
		if o.Status == "withdrawn" {
			return o, nil
		}
		if o.Status == "completed" {
			return Order{}, &AppError{"ORDER_NOT_WITHDRAWABLE", 409, nil}
		}
		at := s.now().UTC()
		last, err := utcInstant(o.History[len(o.History)-1].OccurredAt)
		if err != nil {
			return Order{}, &AppError{"DATA_READ_FAILED", 500, err}
		}
		if at.Before(last) {
			return Order{}, &AppError{"CLOCK_INCONSISTENT", 409, nil}
		}
		o.Status, o.UpdatedAt = "withdrawn", at.Format(time.RFC3339Nano)
		o.History = append(append([]Event{}, o.History...), Event{"withdrawn", o.UpdatedAt})
		if o.Raw != nil {
			raw := make(map[string]json.RawMessage, len(o.Raw))
			for key, value := range o.Raw {
				raw[key] = value
			}
			status, err := json.Marshal(o.Status)
			if err != nil {
				return Order{}, &AppError{"INTERNAL_ERROR", 500, err}
			}
			updated, err := json.Marshal(o.UpdatedAt)
			if err != nil {
				return Order{}, &AppError{"INTERNAL_ERROR", 500, err}
			}
			var existing []json.RawMessage
			if err := json.Unmarshal(raw["status_history"], &existing); err != nil {
				return Order{}, &AppError{"DATA_READ_FAILED", 500, errors.New("invalid saved history")}
			}
			event, err := json.Marshal(o.History[len(o.History)-1])
			if err != nil {
				return Order{}, &AppError{"INTERNAL_ERROR", 500, err}
			}
			history, err := json.Marshal(append(existing, event))
			if err != nil {
				return Order{}, &AppError{"INTERNAL_ERROR", 500, err}
			}
			raw["status"], raw["updated_at"], raw["status_history"] = status, updated, history
			o.Raw = raw
		}
		candidate := s.data
		candidate.Orders = append([]Order{}, s.data.Orders...)
		candidate.Orders[i] = o
		if err := s.save(candidate); err != nil {
			return Order{}, &AppError{"DATA_WRITE_FAILED", 500, err}
		}
		s.data = candidate
		return o, nil
	}
	return Order{}, &AppError{"ORDER_NOT_FOUND", 404, nil}
}
