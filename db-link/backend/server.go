package main

import (
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"strings"
)

//go:embed web
var bundled embed.FS

type Server struct {
	store  *Store
	log    io.Writer
	token  string
	index  []byte
	assets fs.FS
}

func newServer(store *Store, log io.Writer) (*Server, error) {
	token := make([]byte, 32)
	if _, err := rand.Read(token); err != nil {
		return nil, err
	}
	assets, err := fs.Sub(bundled, "web")
	if err != nil {
		return nil, err
	}
	index, err := fs.ReadFile(assets, "index.html")
	if err != nil {
		return nil, err
	}
	if strings.Count(string(index), "__CSRF_TOKEN__") != 1 {
		return nil, errors.New("built HTML must contain one CSRF placeholder")
	}
	csrf := hex.EncodeToString(token)
	index = []byte(strings.ReplaceAll(string(index), "__CSRF_TOKEN__", csrf))
	return &Server{store, log, csrf, index, assets}, nil
}

func (s *Server) fail(w http.ResponseWriter, r *http.Request, e *AppError, id string) {
	diagnostic(s.log, r.Method+" API", e, id)
	s.json(w, e.Status, map[string]any{"error": map[string]string{"code": e.Code, "message": messages[e.Code]}})
}

func (s *Server) json(w http.ResponseWriter, status int, value any) {
	body, err := json.Marshal(value)
	if err != nil {
		diagnostic(s.log, "encode", &AppError{"INTERNAL_ERROR", 500, errors.New("response encoding failed")}, "")
		status = 500
		body = []byte(`{"error":{"code":"INTERNAL_ERROR","message":"処理中にエラーが発生しました。再確認してください。"}}`)
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if _, err := w.Write(body); err != nil {
		diagnostic(s.log, "response", &AppError{"INTERNAL_ERROR", 500, err}, "")
	}
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Pragma", "no-cache")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
	if r.Host != "127.0.0.1:8765" {
		s.fail(w, r, &AppError{"FORBIDDEN", 403, errors.New("Host validation rejected request")}, "")
		return
	}
	if len(r.RequestURI) > 16384 {
		s.fail(w, r, &AppError{"REQUEST_URI_TOO_LONG", 414, nil}, "")
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/") {
		s.api(w, r)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		s.fail(w, r, &AppError{"METHOD_NOT_ALLOWED", 405, nil}, "")
		return
	}
	if r.URL.Path == "/" || r.URL.Path == "/index.html" {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		if r.Method == http.MethodGet {
			if _, err := w.Write(s.index); err != nil {
				diagnostic(s.log, "html", &AppError{"INTERNAL_ERROR", 500, err}, "")
			}
		}
		return
	}
	name := strings.TrimPrefix(r.URL.Path, "/")
	if !fs.ValidPath(name) || !strings.HasPrefix(name, "assets/") {
		http.NotFound(w, r)
		return
	}
	body, err := fs.ReadFile(s.assets, name)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			http.NotFound(w, r)
		} else {
			s.fail(w, r, &AppError{"INTERNAL_ERROR", 500, err}, "")
		}
		return
	}
	w.Header().Set("Content-Type", mime.TypeByExtension(path.Ext(name)))
	if r.Method == http.MethodGet {
		if _, err := w.Write(body); err != nil {
			diagnostic(s.log, "asset", &AppError{"INTERNAL_ERROR", 500, err}, "")
		}
	}
}

func (s *Server) api(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path == "/api/orders" || r.URL.Path == "/api/resources" {
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", "GET")
			s.fail(w, r, &AppError{"METHOD_NOT_ALLOWED", 405, nil}, "")
			return
		}
		inventory := r.URL.Path == "/api/resources"
		q, err := parseQuery(r.URL.RawQuery, inventory)
		if err != nil {
			s.fail(w, r, &AppError{"INVALID_INPUT", 400, err}, "")
			return
		}
		if inventory {
			s.json(w, 200, s.store.resources(q))
		} else {
			s.json(w, 200, s.store.orders(q))
		}
		return
	}
	parts := strings.Split(strings.TrimPrefix(r.URL.Path, "/"), "/")
	if len(parts) < 3 || len(parts) > 4 || parts[0] != "api" || parts[1] != "orders" ||
		(len(parts) == 4 && parts[3] != "withdraw") {
		s.fail(w, r, &AppError{"ORDER_NOT_FOUND", 404, nil}, "")
		return
	}
	id := parts[2]
	if !idPattern.MatchString(id) {
		s.fail(w, r, &AppError{"INVALID_INPUT", 400, errors.New("invalid ID format")}, "")
		return
	}
	if r.URL.RawQuery != "" {
		s.fail(w, r, &AppError{"INVALID_INPUT", 400, errors.New("query parameters are not supported on this endpoint")}, id)
		return
	}
	if len(parts) == 3 {
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", "GET")
			s.fail(w, r, &AppError{"METHOD_NOT_ALLOWED", 405, nil}, id)
			return
		}
		order, err := s.store.order(id)
		if err != nil {
			s.fail(w, r, err, id)
			return
		}
		s.json(w, 200, map[string]Order{"order": order})
		return
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST")
		s.fail(w, r, &AppError{"METHOD_NOT_ALLOWED", 405, nil}, id)
		return
	}
	if len(r.Header.Values("Origin")) != 1 || r.Header.Get("Origin") != "http://127.0.0.1:8765" {
		s.fail(w, r, &AppError{"FORBIDDEN", 403, errors.New("Origin validation rejected request")}, id)
		return
	}
	if len(r.Header.Values("X-CSRF-Token")) != 1 || subtle.ConstantTimeCompare([]byte(r.Header.Get("X-CSRF-Token")), []byte(s.token)) != 1 {
		s.fail(w, r, &AppError{"FORBIDDEN", 403, errors.New("CSRF validation rejected request")}, id)
		return
	}
	var byteBuffer [1]byte
	n, err := io.ReadFull(r.Body, byteBuffer[:])
	if n != 0 || (err != nil && !errors.Is(err, io.EOF)) {
		s.fail(w, r, &AppError{"INVALID_INPUT", 400, errors.New("withdrawal body must be empty")}, id)
		return
	}
	order, failure := s.store.withdraw(id)
	if failure != nil {
		s.fail(w, r, failure, id)
		return
	}
	s.json(w, 200, map[string]Order{"order": order})
}
