# シーケンス図

**ステータス**: 草案
**最終更新**: 2026-10-06

このファイルは主要フローのシーケンス図をまとめます。図は mermaid 形式で記述しています。

## 注文作成と監査ログ書込みフロー

```mermaid
sequenceDiagram
    participant UI
    participant API
    participant AuditService
    participant FileLock

    UI->>API: POST /api/orders {idempotencyKey, params}
    API->>FileLock: acquire(order-store)
    FileLock-->>API: locked
    API->>API: validate request
    API->>AuditService: write_audit(entry)
    AuditService->>FileLock: acquire(audit-log)
    AuditService-->>FileLock: locked
    AuditService->>AuditService: atomic_write(log.json.tmp)
    AuditService->>AuditService: fsync + os.replace
    AuditService->>FileLock: release(audit-log)
    FileLock-->>AuditService: released
    API->>FileLock: release(order-store)
    API-->>UI: 202 Accepted {orderId}
```

## 鍵ローテーション（簡易）

```mermaid
sequenceDiagram
    participant Ops
    participant RotateScript
    participant AuditService

    Ops->>RotateScript: python scripts/rotate_audit_key.py --generate
    RotateScript-->>Ops: data/keys/audit_hmac.key.new
    Ops->>AuditService: deploy new key (併用)
    Ops->>RotateScript: python scripts/rotate_audit_key.py --promote
    RotateScript-->>Ops: audit_hmac.key replaced
```

--
参照: `docs/design/rest_api.md`, `docs/design/error_handling.md`
