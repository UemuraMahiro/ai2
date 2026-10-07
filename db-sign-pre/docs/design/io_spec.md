# 入出力項目（データモデル仕様）

**ステータス**: 草案
**最終更新**: 2026-10-06

以下は最小データモデルと主要フィールドの一覧です（プロトタイプ / JSON ストア想定）。

## SIM
- `id`: string (UUID)
- `iccid`: string
- `status`: enum {ACTIVE, SUSPENDED, PENDING}
- `workspaceId`: string
- `shareGroupId`: string | null
- `quotaMb`: integer
- `usageMb`: integer
- `createdAt`, `updatedAt`: ISO8601

## ShareGroup
- `id`: string
- `name`: string
- `members`: array of `sim.id`
- `quotaMb`: integer
- `createdAt`, `updatedAt`

## Order
- `orderId`: string (UUID)
- `type`: string
- `targetIds`: array
- `status`: enum {RECEIVED, PROCESSING, COMPLETED, FAILED}
- `requestedBy`: string
- `idempotencyKey`: string
- `createdAt`, `updatedAt`

## AuditRecord
- `id`: string
- `timestamp`: ISO8601
- `entry`: object
- `prevHash`: hex
- `hmac`: base64

## Idempotency Store (ファイルベース)
- `idempotencyKey`, `requestedBy`, `orderId`, `status`, `createdAt`, `updatedAt`, `archivedAt`

注意: すべての書き込みは原子的書込パターン（tmp→fsync→os.replace）とファイルロックで保護してください。
