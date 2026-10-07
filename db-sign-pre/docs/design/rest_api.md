# REST API 仕様（最小雛形）

**ステータス**: 草案
**最終更新**: 2026-10-06

主要エンドポイントの入出力と想定エラーを記載します。

## POST /api/orders
- 概要: オーダーを受け付ける。`idempotencyKey` を推奨。
- リクエスト JSON:
```json
{ "type": "string", "targetIds": ["id"], "params": {}, "idempotencyKey": "uuid" }
```
- 正常応答: `202 Accepted`
```json
{ "orderId": "uuid", "status": "RECEIVED" }
```
- エラー: `400`, `409`, `422`, `500`

## GET /api/orders/{orderId}
- 概要: オーダー詳細取得
- 正常応答: `200`
```json
{ "orderId": "uuid", "status": "COMPLETED", "requestedBy": "user" }
```

## POST /api/orders/{orderId}/undo
- 概要: 補償（Undo）要求を送る（サーバ補償型のインタフェース）
- 正常応答: `202`（補償開始）
- エラー: `403`（補償不可）、`422`（期限切れ）

## GET /api/sims
- 概要: SIM 一覧取得
- クエリ: `?workspaceId=...&page=...&size=...`
- 正常応答: `200`
```json
{ "items": [ { "id": "...", "status": "ACTIVE" } ], "total": 123 }
```

## GET /api/sims/csv
- 概要: SIM 一覧を CSV で返す。モックではブラウザ生成だが本実装では `text/csv` を返す。

## エラー表現の標準形
```json
{ "code": "ERR_CODE", "message": "説明文", "details": { } }
```

注意: すべての書き込み系エンドポイントはサーバ側で `idempotencyKey` を参照・保護し、並列実行時の整合性を担保してください。
