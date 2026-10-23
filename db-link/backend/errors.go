package main

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"time"
)

type AppError struct {
	Code   string
	Status int
	Cause  error
}

func (e *AppError) Error() string { return e.Code }

var messages = map[string]string{
	"INVALID_INPUT":                      "入力内容を確認してください。",
	"ORDER_NOT_FOUND":                    "指定されたオーダーは見つかりません。",
	"RESOURCE_NOT_FOUND":                 "指定されたリソースは見つかりません。",
	"ORDER_NOT_WITHDRAWABLE":             "完了したオーダーは取り下げできません。",
	"IDEMPOTENCY_KEY_CONFLICT":           "同じ送信識別子で異なる申込内容は送信できません。",
	"CLOCK_INCONSISTENT":                 "PCの現在時刻が最終履歴日時より前です。時刻を確認してから再度お試しください。状態は変更されていません。",
	"DATA_READ_FAILED":                   "データを読み込めませんでした。",
	"DATA_WRITE_FAILED":                  "保存できませんでした。状態は変更されていません。",
	"INTERNAL_ERROR":                     "処理中にエラーが発生しました。再確認してください。",
	"FORBIDDEN":                          "操作を許可できません。画面を再読み込みしてから再度お試しください。",
	"METHOD_NOT_ALLOWED":                 "この操作方法は利用できません。",
	"REQUEST_URI_TOO_LONG":               "検索リクエストが長すぎます。入力を確認してください。",
	"MIGRATION_WRITE_FAILED":             "データ移行に失敗しました。アプリを停止し、保存先の権限・ファイルの使用状態を確認してください。",
	"STORAGE_INITIALIZATION_INTERRUPTED": "保存の初期化が中断されています。アプリを停止し、正常なバックアップから復旧してください。",
	"STORAGE_DATA_INVALID":               "保存データが不正です。アプリを停止し、正常なバックアップから復旧してください。",
	"STORAGE_READ_FAILED":                "保存データを読み込めません。保存先の権限・ファイルの使用状態を確認してください。",
	"STORAGE_WRITE_FAILED":               "データを保存できません。保存先の権限・ファイルの使用状態を確認してください。",
	"STORAGE_LOCATION_UNSUPPORTED":       "保存先はローカルNTFSである必要があります。",
	"STORAGE_LOCK_FAILED":                "アプリを起動できません。多重起動・保存先の権限を確認してください。",
	"SERVER_START_FAILED":                "アプリを起動できません。127.0.0.1:8765の使用状態を確認してください。",
}

type Diagnostic struct {
	Time    string `json:"time"`
	Level   string `json:"level"`
	Op      string `json:"op"`
	Code    string `json:"code"`
	Message string `json:"message"`
	Cause   string `json:"cause"`
	OrderID string `json:"order_id,omitempty"`
}

func diagnostic(out io.Writer, op string, e *AppError, id string) {
	cause := e.Code
	if e.Cause != nil {
		cause = e.Cause.Error()
	}
	entry := Diagnostic{time.Now().UTC().Format(time.RFC3339Nano), "ERROR", op, e.Code, messages[e.Code], cause, id}
	if err := json.NewEncoder(out).Encode(entry); err != nil {
		fmt.Fprintln(os.Stderr, "診断ログの出力に失敗しました:", err)
	}
}
