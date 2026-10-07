# API スキーマ & エラーコード（テンプレ）

## 共通エラーコード

- CODE | HTTP | 説明
- AUTH001 | 401 | `TOKEN_INVALID` - トークンが無効/期限切れ/署名不正
- AUTH002 | 403 | `INSUFFICIENT_SCOPE` - 権限不足
- ORD001 | 400 | `INVALID_PAYLOAD` - リクエストボディの検証エラー
- ORD002 | 409 | `ORDER_CONFLICT` - オーダー競合(楽観ロック等)
- ORD003 | 409 | `IDEMPOTENCY_CONFLICT` - 別キーによる競合
- SYS001 | 500 | `INTERNAL_ERROR`

### 追加エラー例
- `ORD004` — `Idempotency key header/body mismatch`
  - 状況: リクエストでヘッダとボディの `idempotencyKey` が不一致のとき
  - HTTP: `400 Bad Request`
  - 例: `{ "code":"ORD004", "message":"Idempotency key header/body mismatch" }`

## `POST /api/orders` - JSON Schema (例)

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "required": ["type","targetIds"],
  "properties": {
    "type": { "type":"string", "enum":["SIM_SUSPEND","SIM_RESUME","GROUP_CREATE"] },
    "targetIds": { "type":"array", "minItems":1, "items": { "type":"string" } },
    "params": { "type":"object" },
    "idempotencyKey": { "type":"string", "format":"uuid" },
    "requestedBy": { "type":"string" }
  },
  "additionalProperties": false
}
```

## レスポンスの共通形式(成功/エラー)

- 成功例:
```json
{ "id":"order-1", "status":"RECEIVED", "createdAt":"2026-09-09T12:00:00Z" }
```

- エラー例:
```json
{ "code":"ORD001", "message":"idempotencyKey is not a valid uuid", "detail":{ ... } }
```

---
注: 上記はテンプレートです。実装段階でスキーマの拡張(フィールド追加、型厳密化)とエラーコードの整理を行ってください。