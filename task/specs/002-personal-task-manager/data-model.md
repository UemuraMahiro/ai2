# Data Model: 個人向けタスク管理アプリ

| 項目 | 内容 |
|------|------|
| **Feature** | 002-personal-task-manager |
| **Date** | 2026-07-08 |
| **Phase** | 1 — Design & Contracts |
| **Spec Version** | v1.6 |
| **Storage** | JSON ファイル（DD-001） |
| **更新** | 2026-07-10: WBS をタスク階層のビューに統合（WbsItem 廃止、Task に `parent_id`/`man_days` を統合。工数は開始予定日/完了予定日から自動算出する方向に変更） |

> spec.md の Key Entities と Functional Requirements から抽出したデータモデル。
> 検証ルールは要件（FR）に基づく。

---

## Entity: User（ユーザー）

| フィールド | 型 | 必須 | 説明 | 検証ルール |
|-----------|-----|------|------|-----------|
| `id` | string (UUID) | ✅ | ユーザー一意識別子 | システム生成 |
| `username` | string | ✅ | ユーザー名 | 一意・半角英数字・3〜20文字（FR-001） |
| `password_hash` | string | ✅ | bcrypt ハッシュ | 平文保存禁止（FR-002） |
| `active_session_id` | string \| null | ✖ | 現在有効なセッションID | 後発ログイン優先（FR-004）。ログアウト・パスワード更新時は null |
| `created_at` | string (ISO8601) | ✅ | 登録日時 | システム生成 |

**関連**: 1 User → N Task（所有）、1 User → 1 CalendarSetting

**状態遷移**:

```text
[未登録]
  --アカウント作成--> [ログアウト状態(active_session_id=null)]
  --ログイン--> [ログイン状態(active_session_id 設定)]
  --別端末ログイン--> [旧セッション無効化・新 active_session_id に更新]
  --パスワード更新--> [全セッション無効化・active_session_id=null]
```

---

## Entity: Task（タスク）

| フィールド | 型 | 必須 | 説明 | 検証ルール |
|-----------|-----|------|------|-----------|
| `id` | string (UUID) | ✅ | タスク一意識別子（= タスク ID） | システム生成（FR-021） |
| `owner_id` | string (UUID) | ✅ | 所有ユーザーID | 他ユーザーからアクセス不可（FR-020） |
| `title` | string | ✅ | タスクタイトル | 空文字禁止・1〜100文字（FR-005, FR-023） || `description` | string \| null | ✖ | タスク説明（任意） | 0〜1000文字。空文字および null を許容（FR-035） || `priority` | enum(`high`/`medium`/`low`) | ✅ | 優先度 | デフォルト `medium`（FR-011） |
| `start_date_planned` | string (ISO8601 date) \| null | ✖ | 開始予定日 | 任意（FR-006）。`end_date_planned` 以前であること |
| `end_date_planned` | string (ISO8601 date) \| null | ✖ | 終了予定日 | 任意（FR-006）。`start_date_planned` 以降であること |
| `start_date_actual` | string (ISO8601 date) \| null | ✖ | 開始日（実績） | 任意（FR-006） |
| `end_date_actual` | string (ISO8601 date) \| null | ✖ | 終了日（実績） | 任意（FR-006）。入力があれば `completed=true` 扱い（FR-007） |
| `completed` | boolean | ✅ | 完了状態 | デフォルト `false`。`end_date_actual` 非 null 時は強制 `true`（FR-007） |
| `parent_id` | string (UUID) \| null | ✖ | 親タスク ID（WBS 階層） | null の場合は WBS のルート項目。自タスクを親に指定不可。存在しない ID は「内部処理エラー」（FR-022, FR-024）。他ユーザーのタスクを親に指定不可（FR-020） |
| `man_days` | number \| null | ✖（読取専用） | 工数（人日） | ユーザー入力不可。`start_date_planned`・`end_date_planned` の両方が設定されている場合のみ、稼働日設定に基づき自動算出（FR-025）。いずれか未設定なら `null` |
| `deadline_color` | enum(`red`/`yellow`/`normal`) | ✅（読取専用） | WBS 画面の期限色分け | `end_date_planned` から算出（FR-027, FR-028） |
| `created_at` | string (ISO8601) | ✅ | 登録日時 | システム生成 |
| `updated_at` | string (ISO8601) | ✅ | 更新日時 | 更新時に自動更新 |

**関連**: N Task → 1 User（所有）、N Task → 1 Task（`parent_id` による自己参照。WBS 階層はこの親子関係で表現し、独立した WbsItem エンティティは廃止）

**チェックボックス完了ロジック**（FR-033）:

- チェックボックスで完了にした場合: 当日の日付を `end_date_actual` に保存（`completed=true`）
- 既存の `end_date_actual` が存在する場合は**上書きしない**

**進捗表示ロジック**（FR-013, SC-007）:

| 条件 | 表示 | 文字色 |
|------|------|-------|
| `end_date_actual > end_date_planned` | 「{差}日遅れ」 | 赤 |
| `end_date_actual == end_date_planned` | 「計画通り」 | 通常 |
| `end_date_actual < end_date_planned` | 「{差}日巻き」 | 緑 |
| `end_date_planned` が未設定 | 表示なし | — |

差は暦日数（カレンダー日数）で計算（spec.md Assumptions 参照）。

**状態遷移**:

```text
[未完了(completed=false)]
  --終了日（実績）入力--> [完了済み(completed=true, end_date_actual 設定)]
  --チェックボックス ON（end_date_actual なし）--> [完了済み(end_date_actual=today)]
  --チェックボックス ON（end_date_actual あり）--> [完了済み(end_date_actual 変化なし)]
[完了済み] --end_date_actual をクリア--> [未完了(completed=false)]
```

---

## WBS（タスク階層ビュー）

> v1.6 でエンティティとしての WbsItem を廃止し、WBS は Task の `parent_id` 階層を
> 表示する **ビュー** として再定義した（1 Task = 1 WBS 行）。新規の永続化ファイルは持たない。

**工数（人日）自動算出ロジック**（FR-025, 旧仕様からの変更点）:

- 旧仕様: 工数（人日）をユーザーが入力 → 稼働日設定に基づき終了予定日を算出。
- 新仕様: `start_date_planned`・`end_date_planned` をユーザーが入力 → 稼働日設定に基づき
  工数（人日）を自動算出（逆方向）。工数はユーザー入力・保存不可の読取専用フィールド。

**期限色分けロジック**（FR-027, FR-028）:

| 条件 | 文字色 |
|------|-------|
| `end_date_planned` まで1日前または当日（0〜1日） | 黄色 |
| `end_date_planned` が過去（超過） | 赤色 |
| それ以外（余裕あり・未設定） | 通常 |

**WBS 画面の並び順**: `parent_id` を辿り、親タスクの直後に子タスクを深さ優先で並べる（インデント表示・線表/ガントチャート表示のため）。

**Excel エクスポート時の階層インデント**: 親子の深さに応じてセルに空白インデントを付与する（US6#7）。

---

## Entity: CalendarSetting（稼働日設定）

| フィールド | 型 | 必須 | 説明 | 検証ルール |
|-----------|-----|------|------|-----------|
| `user_id` | string (UUID) | ✅ | 対象ユーザー ID | 1 ユーザー 1 件（FR-029, FR-030, FR-034） |
| `weekends_enabled` | boolean | ✅ | 土日を稼働日とするか | 初期値: `false`（土日非稼働）（FR-029） |
| `national_holidays_enabled` | boolean | ✅ | 国民の祝日を稼働日とするか | 初期値: `false`（祝日非稼働）。`weekends_enabled` とは独立（FR-034） |
| `paid_leave_dates` | array(string date) | ✅ | 有給日集合（ISO8601 date[]） | 重複不可、空配列可（FR-030） |

**稼働日計算仕様**（FR-025, SC-009）:

1. 開始日から1日ずつ進め、稼働日数をカウントする
2. `weekends_enabled=false` の場合、土曜（weekday=5）・日曜（weekday=6）をスキップする
3. `national_holidays_enabled=false` の場合、`jpholiday` が判定する国民の祝日をスキップする（R8, R9）
4. `paid_leave_dates` に含まれる日をスキップする（FR-030）
5. 指定工数（人日）に達した日が `end_date_planned`
6. 全日が非稼働（無限ループ防止）: 最大 `man_days × 365` 日で打ち切り、警告を返す（Edge Case）

> 注: 土日と国民の祝日は独立設定のため、「土日は稼働・祝日は非稼働」のような組み合わせが可能（FR-034）。

---

## Entity: Session（セッション）

> セッションはサーバーサイドで管理し、`User.active_session_id` で有効性を判定する（R5）。
> 独立ストアとしては保持せず、ユーザーごとに最新1件のみ有効とする。

| フィールド | 型 | 必須 | 説明 | 検証ルール |
|-----------|-----|------|------|-----------|
| `session_id` | string (UUID) | ✅ | セッション識別子 | ブラウザセッション Cookie（persistent=false）で保持。ブラウザを閉じると失効（FR-036） |
| `user_id` | string (UUID) | ✅ | 対象ユーザー ID | — |
| `issued_at` | string (ISO8601) | ✅ | 発行日時 | リクエスト毎に現在時刻と比較し、**24時間超過でサーバー側タイムアウト**（FR-036） |

**有効性判定**: リクエストの `session_id` が `User.active_session_id` と一致，かつ `issued_at` からの経過時間が 24 時間未満の場合のみ有効（FR-004, FR-036）。

---

## バリデーション一覧（要件対応）

| 検証 | 対象 | 要件 |
|------|------|------|
| ユーザー名の一意性 | User.username | FR-001 |
| ユーザー名の文字種・長さ（半角英数字・3〜20文字） | User.username | Assumptions |
| パスワード最低8文字 | 入力パスワード | Assumptions |
| パスワードのハッシュ化保存 | User.password_hash | FR-002 |
| タスクタイトル空文字禁止 | Task.title | FR-005, FR-023 |
| タスク説明（0〜1000文字・ null/空文字許容） | Task.description | FR-035 |
| 優先度の列挙値制約 | Task.priority | FR-011 |
| 開始予定日 ≦ 終了予定日 | Task.start/end_date_planned | Edge Case |
| end_date_actual 入力時に completed=true を強制 | Task.completed | FR-007 |
| チェックボックス完了時に end_date_actual が存在する場合は上書きしない | Task.end_date_actual | FR-033 |
| 所有者以外のタスクアクセス拒否 | Task.owner_id | FR-020 |
| 存在しない Task ID 参照時に「内部処理エラー」 | Task.id | FR-022 |
| 存在しない parent_id 参照時に「内部処理エラー」 | Task.parent_id | FR-022, FR-024 |
| 他ユーザーのタスクを parent_id に指定することを拒否 | Task.parent_id | FR-020 |
| man_days はユーザー入力不可（開始・終了予定日から自動算出） | Task.man_days | FR-025 |
| CalendarSetting の paid_leave_dates 重複排除 | CalendarSetting | FR-030 |
| 全日非稼働（稼働日算出不能）の場合に警告 | CalendarSetting | Edge Case |

---

## JSON 永続化スキーマ

### `data/users.json`

```json
{
  "users": [
    {
      "id": "uuid",
      "username": "string",
      "password_hash": "string",
      "active_session_id": "uuid|null",
      "created_at": "2026-07-08T00:00:00Z"
    }
  ]
}
```

### `data/tasks.json`

```json
{
  "tasks": [
    {
      "id": "uuid",
      "owner_id": "uuid",
      "title": "string",
      "description": "string|null",
      "priority": "high|medium|low",
      "start_date_planned": "2026-07-08|null",
      "end_date_planned": "2026-07-31|null",
      "start_date_actual": "2026-07-08|null",
      "end_date_actual": "2026-07-30|null",
      "completed": false,
      "parent_id": "uuid|null",
      "man_days": 1.5,
      "deadline_color": "normal",
      "created_at": "2026-07-08T00:00:00Z",
      "updated_at": "2026-07-08T00:00:00Z"
    }
  ]
}
```

> `data/wbs.json` は v1.6 で廃止（WBS は tasks.json の `parent_id` 階層をそのまま表示するビューのため、別ファイルを持たない）。

### `data/calendar_settings.json`

```json
{
  "settings": [
    {
      "user_id": "uuid",
      "weekends_enabled": false,
      "national_holidays_enabled": false,
      "paid_leave_dates": ["2026-07-20", "2026-08-11"]
    }
  ]
}
```
