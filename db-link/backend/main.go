package main

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"time"
)

func run() (result error) {
	root := os.Getenv("LOCALAPPDATA")
	if root == "" {
		return &AppError{"STORAGE_READ_FAILED", 0, errors.New("LOCALAPPDATA is not set")}
	}
	store, err := openStore(filepath.Join(root, "db-link"), os.Stderr)
	if err != nil {
		return err
	}
	defer func() {
		if err := store.lock.Close(); err != nil {
			diagnostic(os.Stderr, "unlock", &AppError{"STORAGE_LOCK_FAILED", 0, err}, "")
			result = errors.Join(result, &AppError{"STORAGE_LOCK_FAILED", 0, err})
		}
	}()
	handler, err := newServer(store, os.Stderr)
	if err != nil {
		return &AppError{"INTERNAL_ERROR", 0, err}
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:8765")
	if err != nil {
		return &AppError{"SERVER_START_FAILED", 0, err}
	}
	server := &http.Server{Handler: handler, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 64 * 1024}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	finished := make(chan struct{})
	shutdownFinished := make(chan struct{})
	go func() {
		defer close(shutdownFinished)
		select {
		case <-ctx.Done():
			if err := server.Shutdown(context.Background()); err != nil {
				diagnostic(os.Stderr, "shutdown", &AppError{"INTERNAL_ERROR", 0, err}, "")
				if closeErr := server.Close(); closeErr != nil {
					diagnostic(os.Stderr, "shutdown_close", &AppError{"INTERNAL_ERROR", 0, closeErr}, "")
				}
			}
		case <-finished:
		}
	}()
	fmt.Println("回線管理コンソール: http://127.0.0.1:8765")
	err = server.Serve(listener)
	close(finished)
	<-shutdownFinished
	if err != nil && !errors.Is(err, http.ErrServerClosed) {
		return &AppError{"SERVER_START_FAILED", 0, err}
	}
	return nil
}

func main() {
	if err := run(); err != nil {
		var failure *AppError
		if !errors.As(err, &failure) {
			failure = &AppError{"INTERNAL_ERROR", 0, err}
		}
		diagnostic(os.Stderr, "startup", failure, "")
		os.Exit(1)
	}
}
