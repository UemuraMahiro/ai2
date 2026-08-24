# APIコントラクト: 備品の登録・一覧表示・貸出・返却

**ベースURL**: `http://localhost:8000/api`(開発時。フロントエンドVite dev serverからCORS経由でアクセス)

**認証**: 全エンドポイント共通で、リクエストヘッダ `X-User-Role: admin | dept_manager` を必須とする(research.md #3参照。ログイン認証は本機能対象外の暫定スタブ)。ヘッダが無い/値が不正な場合は`401 Unauthorized`を返す。

**共通エラーレスポンス形式**(FR-016, FR-018):

```json
{
  "errors": [
    { "field": "management_number", "message": "この管理番号は既に使用されています" },
    { "field": "name", "message": "備品名を入力してください" }
  ]
}
```

- `field`はエラー対象の入力項目名(業務エラー・システムエラーの場合は`null`)
- 複数エラーが検出された場合は配列に全件含める

---

## 1. `POST /api/equipment` — 備品登録(FR-001, FR-002, FR-011〜013, FR-019, FR-020)

**権限**: `admin`のみ(部門長は登録不可。備品登録は管理者=総務部門担当の業務)

**リクエストボディ**:

```json
{
  "management_number": "PC-0001",
  "name": "ノートPC",
  "purchase_date": "2026-08-01",
  "price": 120000,
  "category_id": "cat-pc"
}
```

**レスポンス 201 Created**:

```json
{
  "id": "eq-xxxxxxxx",
  "management_number": "PC-0001",
  "name": "ノートPC",
  "purchase_date": "2026-08-01",
  "price": 120000,
  "category_id": "cat-pc",
  "status": "available"
}
```

**レスポンス 400 Bad Request**(入力チェックNG または 管理番号重複):
共通エラーレスポンス形式を参照。

**レスポンス 403 Forbidden**: `X-User-Role`が`dept_manager`の場合(FR-004a、登録は`admin`のみ可)

**レスポンス 401 Unauthorized**: `X-User-Role`ヘッダが無い/不正な場合

---

## 2. `GET /api/equipment` — 備品一覧表示(FR-003, FR-004)

**権限**: `admin` または `dept_manager`(一般社員は利用者アカウントを持たないため、そもそもこのAPIを呼び出せない)

**クエリパラメータ**(docs/requirements/non_functional.md NFR-1準拠、SC-004: 1,000件規模でも3秒以内表示のためのページング):

- `page`(任意、既定値`1`)
- `page_size`(任意、既定値`50`)

**レスポンス 200 OK**:

```json
{
  "items": [
    {
      "id": "eq-xxxxxxxx",
      "management_number": "PC-0001",
      "name": "ノートPC",
      "status": "lent",
      "category_id": "cat-pc",
      "category_name": "PC",
      "lending": {
        "employee_number": "E0001",
        "employee_name": "山田太郎"
      }
    }
  ],
  "total": 1
}
```

- `lending`は`status`が`lent`の場合のみ、現在の貸与記録から解決して含める(`null`可)

**レスポンス 401 Unauthorized**: ロールヘッダが無い/不正な場合

---

## 3. `POST /api/equipment/{equipmentId}/lending` — 貸出登録(FR-005〜007, FR-014)

**権限**: `admin`のみ

**リクエストボディ**:

```json
{
  "employee_number": "E0001",
  "lending_date": "2026-08-20",
  "return_due_date": "2026-08-27"
}
```

**レスポンス 200 OK**:

```json
{
  "id": "lr-xxxxxxxx",
  "equipment_id": "eq-xxxxxxxx",
  "employee_number": "E0001",
  "lending_date": "2026-08-20",
  "return_due_date": "2026-08-27",
  "return_date": null
}
```

同時に対象備品の`status`が`lent`に更新される。

**レスポンス 400 Bad Request**: 入力チェックNG(必須項目未入力、`return_due_date` < `lending_date`)

**レスポンス 404 Not Found**: `equipmentId`が存在しない

**レスポンス 409 Conflict**: 対象備品が既に`status=lent`(FR-007、在庫状態は変更されない)

**レスポンス 403 Forbidden**: `X-User-Role`が`dept_manager`の場合(FR-004a、貸出登録は`admin`のみ可)

**レスポンス 401 Unauthorized**: `X-User-Role`ヘッダが無い/不正な場合

**レスポンス 500 Internal Server Error**: 書き込み中のシステムエラー(在庫状態は`lent`に更新されない、FR-016シナリオ2)

---

## 4. `POST /api/equipment/{equipmentId}/return` — 返却処理(FR-008〜010, FR-021)

**権限**: `admin`のみ

**リクエストボディ**:

```json
{
  "return_date": "2026-08-25"
}
```

**レスポンス 200 OK**:

```json
{
  "id": "lr-xxxxxxxx",
  "equipment_id": "eq-xxxxxxxx",
  "employee_number": "E0001",
  "lending_date": "2026-08-20",
  "return_due_date": "2026-08-27",
  "return_date": "2026-08-25"
}
```

同時に対象備品の`status`が`available`に更新される。

**レスポンス 400 Bad Request**: 入力チェックNG(必須項目未入力、`return_date` < `lending_date`)

**レスポンス 404 Not Found**: `equipmentId`が存在しない

**レスポンス 409 Conflict**: 対象備品が`status=lent`ではない場合、または`status=lent`であってもLendStore側に対応する未返却の貸与記録が存在しない場合(FR-010、EqStore/LendStore二重ガードによる不整合検知。在庫状態は変更されない)

**レスポンス 403 Forbidden**: `X-User-Role`が`dept_manager`の場合(FR-004a、返却処理は`admin`のみ可)

**レスポンス 401 Unauthorized**: `X-User-Role`ヘッダが無い/不正な場合

**レスポンス 500 Internal Server Error**: 書き込み中のシステムエラー(在庫状態は`available`に更新されない、FR-016シナリオ3)
