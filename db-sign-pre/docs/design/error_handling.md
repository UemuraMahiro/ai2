# エラー処理ガイド

**ステータス**: 草案
**最終更新**: 2026-10-06

このファイルはシステム全体でのエラー分類と推奨ハンドリングをまとめます。

## エラー分類（優先順）
- CRITICAL: 鍵ファイルの権限不備（Fail-fast）
- HIGH: ファイルロック取得失敗（portalocker エラー）
- MEDIUM: 入力バリデーションエラー
- LOW: UI 表示用の非致命的警告

## API レベルのエラーコード方針
- 400 Bad Request — リクエスト構文/バリデーションエラー
- 401 Unauthorized — 認証失敗
- 403 Forbidden — 権限不足
- 404 Not Found — リソース未存在
- 409 Conflict — 楽観/悲観ロック競合（重複オーダー等）
- 422 Unprocessable Entity — ビジネスルール違反
- 500 Internal Server Error — 予期せぬエラー（監査ログ不整合等）

## ファイルロック／原子的書込失敗時の対処
- リトライポリシー: 最大 10 回、初期バックオフ 0.05s、factor 1.5、max 1.0s
- portalocker 未導入時: 起動時ガードで停止。開発で一時許容する場合は `DB_SIGN_PRE_ALLOW_UNSAFE_LOCKS=1` を用いる（使用は監査必須）。
- PermissionError / os.replace 失敗: 一時ファイルハンドル解放→短時間 sleep→再試行。再試行上限到達で 500 を返す。

## 鍵ファイル権限エラーの運用手順
1. 事前バックアップを取得する。
2. Windows: `scripts/secure_key_windows.ps1 -Path <path>` を実行。
3. POSIX: `chmod 600 data/keys/audit_hmac.key` を実行。
4. `python scripts/verify_audit_logs.py` で検証。
5. 操作ログを `artifacts/ops/` に保存し `docs/qa_log.md` に要約を追記。

## ロギングとモニタリング
- クリティカルエラーは即時アラート送信（Platform Ops 宛）とし、実行ログを `artifacts/ops/` に残す。
- `DB_SIGN_PRE_ALLOW_UNSAFE_LOCKS` が使用された場合は専用ログ `artifacts/ops/unsafe_start.log` を作成する。
