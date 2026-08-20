# フェーズ1 データモデル: 備品の登録・一覧表示・貸出・返却と入力チェック・エラー表示

**入力**: [spec.md](./spec.md) 主要エンティティ / [research.md](./research.md)

## 1. 備品 (Equipment)

`backend/data/equipment.json` に配列として保持する。

| フィールド | 型 | 必須 | 説明 | 対応FR |
| --- | --- | --- | --- | --- |
| `id` | string (UUID) | ○ | 備品の内部識別子(登録時にサーバーが採番) | FR-001 |
| `management_number` | string | ○ | 管理番号。既存備品と重複不可 | FR-001, FR-013 |
| `name` | string (最大50文字) | ○ | 備品名 | FR-001, FR-012 |
| `purchase_date` | string (ISO 8601 日付, `YYYY-MM-DD`) | ○ | 購入日 | FR-001, FR-020 |
| `price` | number (0より大きい) | ○ | 金額 | FR-001, FR-019 |
| `category_id` | string | ○ | カテゴリマスタ(`categories.json`)への参照 | FR-001 |
| `status` | enum: `available`(貸与可能) / `lent`(貸与中) / `disposed`(廃棄済み) | ○ | 在庫状態。登録時は常に`available`固定、手動入力不可 | FR-002 |
| `created_at` / `updated_at` | string (ISO 8601 日時) | ○ | 監査用タイムスタンプ | - |

**検証ルール**:
- `management_number`は空文字不可、既存の`equipment.json`内エントリと重複不可(FR-013)
- `name`は空文字不可、50文字を超えると形式エラー(FR-012)
- `price`は必須かつ0より大きい数値でなければ形式エラー(FR-019)
- `purchase_date`は必須かつ日付形式でなければ形式エラー(FR-020)
- `category_id`は必須(未選択はエラー)。`categories.json`に存在しないIDは形式エラー
- `status`はAPI入力として受け付けない(サーバー側で`available`に固定、FR-002)

**状態遷移**(本機能内で遷移するのは`available`⇔`lent`のみ):

```mermaid
stateDiagram-v2
    [*] --> available: 備品登録(FR-002)
    available --> lent: 貸出登録(FR-006)
    lent --> available: 返却処理(FR-009)
    lent --> lent: 貸出登録の再実行はエラー(FR-007、状態変更なし)
    available --> available: 貸与中でない返却実行はエラー(FR-010、状態変更なし)
```

> `disposed`(廃棄済み)は将来機能(FR-3 備品更新・廃棄、前提条件によりスコープ外)で遷移させる状態値であり、本機能では遷移元・遷移先として扱わない(データ上の列挙値としてのみ予約する)。

## 2. 貸与記録 (Lending Record)

`backend/data/lending_records.json` に配列として保持する。

| フィールド | 型 | 必須 | 説明 | 対応FR |
| --- | --- | --- | --- | --- |
| `id` | string (UUID) | ○ | 貸与記録の内部識別子 | FR-005 |
| `equipment_id` | string | ○ | 対象備品(`equipment.json`)への参照 | FR-005 |
| `employee_number` | string | ○ | 貸与先の社員番号(`employees.json`への参照) | FR-005 |
| `lending_date` | string (ISO 8601 日付) | ○ | 貸与日 | FR-005 |
| `return_due_date` | string (ISO 8601 日付) | ○ | 返却予定日。`lending_date`以降でなければならない | FR-005, FR-014 |
| `return_date` | string (ISO 8601 日付) or `null` | - | 返却日。返却処理完了時に設定 | FR-008, FR-021 |
| `created_at` / `updated_at` | string (ISO 8601 日時) | ○ | 監査用タイムスタンプ | - |

**検証ルール**:
- `employee_number`・`lending_date`・`return_due_date`は必須(FR-011)
- `return_due_date`は`lending_date`以降の日付でなければ形式エラー(FR-014)
- 返却処理時、`return_date`は`lending_date`以降の日付でなければ形式エラー(FR-021)
- 貸出登録は、対象備品の`status`が`available`の場合のみ許可(FR-005〜007)
- 返却処理は、対象備品の`status`が`lent`の場合のみ許可(FR-008〜010)

## 3. カテゴリマスタ (Category) — 参照専用

`backend/data/categories.json`。本機能では登録・編集APIを持たず、事前投入されたシードデータを一覧選択・参照するのみ(spec.md 前提条件)。

| フィールド | 型 | 説明 |
| --- | --- | --- |
| `id` | string | カテゴリ識別子 |
| `name` | string | カテゴリ名(例: 「PC」) |

## 4. 社員マスタ (Employee) — 参照専用

`backend/data/employees.json`。本機能では登録・編集APIを持たず、事前投入されたシードデータを貸与先選択・一覧表示(社員名解決)に参照するのみ(spec.md 前提条件)。

| フィールド | 型 | 説明 |
| --- | --- | --- |
| `employee_number` | string | 社員番号(一意) |
| `name` | string | 社員名(一覧表示の「貸与先」に社員番号と併記) |

## エンティティ関連図

```mermaid
erDiagram
    EQUIPMENT ||--o{ LENDING_RECORD : "貸出/返却履歴を持つ"
    EQUIPMENT }o--|| CATEGORY : "属する(参照のみ)"
    LENDING_RECORD }o--|| EMPLOYEE : "貸与先(参照のみ)"

    EQUIPMENT {
        string id
        string management_number
        string name
        string purchase_date
        number price
        string category_id
        string status
    }
    LENDING_RECORD {
        string id
        string equipment_id
        string employee_number
        string lending_date
        string return_due_date
        string return_date
    }
    CATEGORY {
        string id
        string name
    }
    EMPLOYEE {
        string employee_number
        string name
    }
```
