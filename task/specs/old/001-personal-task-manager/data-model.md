# Data Model: 個人向けタスク管理アプリ

| 項目 | 内容 |
|------|------|
| **Feature** | 003-personal-task-manager |
| **Date** | 2026-07-08 |
| **Phase** | 1 — Design & Contracts |
| **Spec Version** | v2.0 |
| **Storage** | JSON ファイル（DD-001） |

> spec.md の Key Entities と Functional Requirements から抽出したデータモデル。
> 検証ルールは要件（FR）に基づく。

---

## Entity: User（ユーザー）

| フィールド | 型 | 必須 | 説明 | 検証ルール |
|-----------|-----|------|------|-----------|
| `id` | string (UUID) | ✅ | ユーザー一意識別子 | システム生成 |
| `username` | string | ✅ | ユーザー名 | 一意・半角英数字・3〜20文字（FR-001） |
| `password_hash` | string | ✅ | bcrypt ハッシュ | 平文保存禁止（FR-002） |
| `active_session_id` | string \| null | ✖ | 現在有効なセッションID | 後発ログイン優先（FR-004） |
| `created_at` | string (ISO8601) | ✅ | 登録日時 | システム生成 |

**関連**: 1 User → N Task（所有）

**状態遷移**:

```text
[未登録] --アカウント作成--> [ログアウト状態] --ログイン--> [ログイン状態(active_session_id 設定)]
[ログイン状態] --別端末ログイン--> [旧セッション無効化・新 active_session_id に更新]
[ログイン状態] --パスワード更新--> [全セッション無効化・active_session_id = null]
```

---

## Entity: Task（タスク）

| フィールド | 型 | 必須 | 説明 | 検証ルール |
|-----------|-----|------|------|-----------|
| `id` | string (UUID) | ✅ | タスク一意識別子（= タスク ID） | システム生成（R10: UUID 兼用） |
| `owner_id` | string (UUID) | ✅ | 所有ユーザーID | 他ユーザーからアクセス不可（FR-018） |
| `title` | string | ✅ | タスクタイトル | 空文字禁止・1〜100文字（FR-005） |
| `description` | string | ✖ | タスク詳細 | 0〜1000文字 |
| `priority` | enum(`high`/`medium`/`low`) | ✅ | 優先度 | デフォルト `medium`（FR-010） |
| `start_date_planned` | string (ISO8601 date) \| null | ✖ | 開始予定日 | 任意（FR-011）。`end_date_planned` より後は不可 |
| `end_date_planned` | string (ISO8601 date) \| null | ✖ | 終了予定日 | 任意（FR-011）。`start_date_planned` より前は不可 |
| `start_date_actual` | string (ISO8601 date) \| null | ✖ | 開始日（実績） | 任意（FR-011） |
| `end_date_actual` | string (ISO8601 date) \| null | ✖ | 終了日（実績） | 任意（FR-011）。入力があれば `completed=true` 扱い（FR-023） |
| `completed` | boolean | ✅ | 完了状態 | デフォルト `false`（FR-009）。`end_date_actual` 非 null 時は強制 `true`（FR-023） |
| `created_at` | string (ISO8601) | ✅ | 登録日時 | システム生成 |
| `updated_at` | string (ISO8601) | ✅ | 更新日時 | 更新時に自動更新 |

**関連**: N Task → 1 User（所有）、1 Task → N WbsItem（WBS 作業項目）

**進捗表示ロジック**（FR-024、SC-007）:

| 条件 | 表示 | 文字色 |
|------|------|-------|
| `end_date_actual > end_date_planned` | 「{差}日遅れ」 | 赤 |
| `end_date_actual == end_date_planned` | 「計画通り」 | 通常 |
| `end_date_actual < end_date_planned` | 「{差}日巻き」 | 緑 |
| `end_date_planned` が未設定 | 表示なし | — |

差は暦日数（カレンダー日数）で計算（Assumptions 参照）。

**状態遷移**:

```text
[未完了(completed=false)] --完了操作 or end_date_actual 入力--> [完了済み(completed=true)]
[完了済み] --end_date_actual をクリア--> [未完了(completed=false)]
```

---

## Entity: WbsItem（WBS 作業項目）

| フィールド | 型 | 必須 | 説明 | 検証ルール |
|-----------|-----|------|------|-----------|
| `id` | string (UUID) | ✅ | 作業項目一意識別子 | システム生成 |
| `task_id` | string (UUID) | ✅ | 所属タスク ID | 対応 Task が存在すること（FR-025） |
| `parent_id` | string (UUID) \| null | ✖ | 親作業項目 ID（階層構造） | null の場合はルート項目（FR-025） |
| `title` | string | ✅ | 作業名 | 空文字禁止・1〜200文字 |
| `man_days` | number | ✅ | 工数（人日） | 正の数（0 以下不可・FR-026、Edge Case） |
| `start_date_planned` | string (ISO8601 date) \| null | ✖ | 作業開始予定日 | 任意（FR-026） |
| `end_date_planned` | string (ISO8601 date) \| null | ✖ | 作業終了予定日 | FR-032 の算出結果で自動設定も可 |
| `created_at` | string (ISO8601) | ✅ | 登録日時 | システム生成 |

**関連**: N WbsItem → 1 Task、N WbsItem → 1 WbsItem（親子階層）

**期限色分けロジック**（FR-028・FR-029）:

| 条件 | 文字色 |
|------|-------|
| `end_date_planned` まで1日前または当日 | 黄色 |
| `end_date_planned` が過去 | 赤色 |
| それ以外（余裕あり・未設定） | 通常 |

---

## Entity: CalendarSetting（稼働日設定）

| フィールド | 型 | 必須 | 説明 | 検証ルール |
|-----------|-----|------|------|-----------|
| `user_id` | string (UUID) | ✅ | 対象ユーザー ID | 1 ユーザー 1 件（FR-030・FR-031） |
| `weekends_enabled` | boolean | ✅ | 土日を稼働日とする | `false`（初期: 土日非稼働）（FR-030） |
| `paid_leave_dates` | array(string date) | ✅ | 有給日集合（ISO8601 date[]） | 重複不可、空配列可（FR-031） |

**稼働日計算仕様**（FR-032）:

1. 開始日から1日ずつ進め、稼働日数をカウントする
2. `weekends_enabled=false` の場合、土曜（weekday=5）・日曜（weekday=6）をスキップする
3. `paid_leave_dates` に含まれる日をスキップする
4. 指定工数（人日）に達した日が `end_date_planned`
5. 全日が非稼働（無限ループ防止）: 最大 `man_days × 10` 日で打ち切り、警告を返す（Edge Case）

---

## Entity: Session（セッション）

> セッションはサーバーサイドで管理し、`User.active_session_id` で有効性を判定する（R5）。
> 独立ストアとしては保持せず、ユーザーごとに最新1件のみ有効とする。

| フィールド | 型 | 必須 | 説明 | 検証ルール |
|-----------|-----|------|------|-----------|
| `session_id` | string (UUID) | ✅ | セッション識別子 | HttpOnly Cookie で保持 |
| `user_id` | string (UUID) | ✅ | 対象ユーザーID | — |
| `issued_at` | string (ISO8601) | ✅ | 発行日時 | — |

**有効性判定**: リクエストの `session_id` が `User.active_session_id` と一致する場合のみ有効（FR-004）。

---

## バリデーション一覧（要件対応）

| 検証 | 対象 | 要件 |
|------|------|------|
| ユーザー名の一意性 | User.username | FR-001 |
| ユーザー名の文字種・長さ | User.username | Assumptions |
| パスワード最低8文字 | 入力パスワード | Assumptions |
| パスワードのハッシュ化保存 | User.password_hash | FR-002 |
| タスクタイトル空文字禁止 | Task.title | FR-005, Edge Case |
| 優先度の列挙値制約 | Task.priority | FR-010 |
| 開始予定日 ≦ 終了予定日 | Task.start/end_date_planned | Edge Case |
| end_date_actual 入力時に completed=true を強制 | Task.completed | FR-023 |
| 所有者以外のタスクアクセス拒否 | Task.owner_id | FR-018 |
| 存在しない Task ID 参照時に「内部処理エラー」 | Task.id | FR-022 |
| WbsItem の man_days が 0 以下を拒否 | WbsItem.man_days | Edge Case |
| WbsItem 作成時に task_id の Task 存在確認 | WbsItem.task_id | FR-025 |
| CalendarSetting の paid_leave_dates 重複排除 | CalendarSetting | FR-031 |

---

## JSON 永続化スキーマ

**`data/users.json`**:

```json
{
  "users": [
    {
      "id": "uuid",
      "username": "string",
      "password_hash": "string",
      "active_session_id": "uuid|null",
      "created_at": "ISO8601"
    }
  ]
}
```

**`data/tasks.json`**:

```json
{
  "tasks": [
    {
      "id": "uuid",
      "owner_id": "uuid",
      "title": "string",
      "description": "string",
      "priority": "high|medium|low",
      "start_date_planned": "ISO8601-date|null",
      "end_date_planned": "ISO8601-date|null",
      "start_date_actual": "ISO8601-date|null",
      "end_date_actual": "ISO8601-date|null",
      "completed": false,
      "created_at": "ISO8601",
      "updated_at": "ISO8601"
    }
  ]
}
```

**`data/wbs.json`**:

```json
{
  "items": [
    {
      "id": "uuid",
      "task_id": "uuid",
      "parent_id": "uuid|null",
      "title": "string",
      "man_days": 1.0,
      "start_date_planned": "ISO8601-date|null",
      "end_date_planned": "ISO8601-date|null",
      "created_at": "ISO8601"
    }
  ]
}
```

**`data/calendar_settings.json`**:

```json
{
  "settings": [
    {
      "user_id": "uuid",
      "weekends_enabled": false,
      "paid_leave_dates": ["2026-07-21", "2026-08-11"]
    }
  ]
}
```
