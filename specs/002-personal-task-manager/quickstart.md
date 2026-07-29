# Quickstart: 個人向けタスク管理アプリ 検証ガイド

| 項目 | 内容 |
|------|------|
| **Feature** | 002-personal-task-manager |
| **Date** | 2026-07-08 |
| **Spec Version** | v1.5 |
| **用途** | 機能が仕様通りに動作することを検証するためのシナリオガイド |

> このガイドはエンドツーエンドの検証シナリオを記述する。
> 実装詳細（コード・テストスイート全文）は tasks.md および実装フェーズに委ねる。
> API 定義: [contracts/openapi.yaml](./contracts/openapi.yaml)
> データモデル: [data-model.md](./data-model.md)

---

## 前提条件

| 項目 | 内容 |
|------|------|
| Python | 3.12 以上 |
| Node.js | 18 以上 |
| 依存パッケージ | `pip install fastapi uvicorn pydantic passlib[bcrypt] openpyxl jpholiday` |
| フロントエンド依存 | `npm install`（frontend/ ディレクトリ内） |
| ポート | バックエンド: 8000 / フロントエンド: 5173 |

---

## サーバー起動

```bash
# バックエンド
cd backend
uvicorn src.main:app --reload --port 8000

# フロントエンド（別ターミナル）
cd frontend
npm run dev
```

---

## シナリオ 1: アカウント作成とログイン（US1 / SC-004）

**目的**: アカウント作成・ログイン・後発ログイン優先を検証する。

### 手順

1. `POST /api/auth/signup` でユーザー `alice` を作成する
2. レスポンスが `201` であることを確認する
3. ブラウザ A で `alice` としてログイン済み状態にする
4. ブラウザ B（または別のクッキー環境）から同じ `alice` でログインする
5. ブラウザ A でタスク一覧を取得しようとする（`GET /api/tasks`）

### 期待結果

| ステップ | 期待値 |
|---------|-------|
| 2 | `201 Created`・Set-Cookie に `session_id` が含まれる |
| 4 | `200 OK`・新しい `session_id` が発行される |
| 5 | `401 Unauthorized`（旧セッションが無効化されている） |

**合格基準**: SC-004（以前のセッションによる操作要求を100%拒否）

---

## シナリオ 2: タスクの基本 CRUD（US2 / SC-001）

**目的**: タスク登録・表示・編集・削除・タスク ID 検索を検証する。

### 手順

1. `POST /api/tasks` でタスク名「設計書作成」優先度 `high` を登録する
2. レスポンスの `id` を記録する（`TASK_ID`）
3. `GET /api/tasks` でタスク一覧を確認する
4. `GET /api/tasks/{TASK_ID}` でタスクを取得する
5. `PUT /api/tasks/{TASK_ID}` でタスク名を「設計書作成 v2」に変更する
6. `GET /api/tasks?task_id={TASK_ID}` でタスク ID 検索を確認する
7. `DELETE /api/tasks/{TASK_ID}` でタスクを削除する
8. 存在しない ID で `GET /api/tasks/{random_uuid}` を実行する

### 期待結果

| ステップ | 期待値 |
|---------|-------|
| 1 | `201 Created`・レスポンスに UUID の `id` が含まれる |
| 3 | タスク一覧に「設計書作成」が含まれる |
| 4 | `200 OK`・タスクの内容が返る |
| 5 | `200 OK`・タイトルが「設計書作成 v2」に更新されている |
| 6 | `200 OK`・該当タスクのみが返る（FR-015） |
| 7 | `204 No Content`・タスクが一覧から消える |
| 8 | `500 Internal Server Error`・`{"code": "INTERNAL_ERROR", "message": "内部処理エラー"}` |

**合格基準**: FR-021（UUID ID付与）、FR-022（存在しないID→内部処理エラー）

---

## シナリオ 3: チェックボックス完了（US2#5 / FR-033）

**目的**: チェックボックスで完了した際に当日の日付が `end_date_actual` に保存されることを検証する。

### 手順

1. `POST /api/tasks` でタスクを登録する（`end_date_actual` なし）
2. `PATCH /api/tasks/{TASK_ID}/completion` で `{"completed": true}` を送信する
3. レスポンスの `end_date_actual` を確認する
4. `PATCH /api/tasks/{TASK_ID}/completion` で再度 `{"completed": true}` を送信する

### 期待結果

| ステップ | 期待値 |
|---------|-------|
| 2 | `200 OK`・`completed=true`・`end_date_actual` が当日の日付（`YYYY-MM-DD`形式） |
| 4 | `200 OK`・`end_date_actual` が変化していない（上書きしない FR-033） |

---

## シナリオ 4: 進捗表示（US3 / SC-007）

**目的**: 遅延・計画通り・巻きの進捗表示と色分けを検証する。

### 前提: タスクに `end_date_planned: 2026-07-10` を設定する。

### 手順（3パターン）

| # | `end_date_actual` | 期待表示 | 期待色 |
|---|-----------------|---------|-------|
| A | 2026-07-13（3日後） | 「3日遅れ」 | `red` |
| B | 2026-07-10（同日） | 「計画通り」 | `normal` |
| C | 2026-07-08（2日前） | 「2日巻き」 | `green` |

各パターンで `PUT /api/tasks/{TASK_ID}` で `end_date_actual` を設定し、
`GET /api/tasks/{TASK_ID}` のレスポンス `progress_display` フィールドを確認する。

**合格基準**: SC-007（進捗表示が終了日と終了予定日の差と一致し、色分けが仕様通り）

---

## シナリオ 5: 優先度ソートと検索・フィルタ（US4）

**目的**: 優先度ソート・キーワード検索・フィルタ・複合条件を検証する。

### 手順

1. 優先度が異なる3つのタスクを登録する（`low`, `high`, `medium`）
2. `GET /api/tasks?sort=priority` でソートを確認する
3. `GET /api/tasks?q=設計` でキーワード検索を確認する
4. タスクの1つを完了状態にする
5. `GET /api/tasks?completed=true` で完了フィルタを確認する
6. `GET /api/tasks?q=設計&priority=high` で複合条件を確認する

### 期待結果

| ステップ | 期待値 |
|---------|-------|
| 2 | `high` → `medium` → `low` の順に並ぶ（FR-012） |
| 3 | タイトルに「設計」を含むタスクのみ返る（FR-014） |
| 5 | 完了タスクのみ返る（FR-016） |
| 6 | 「設計」を含む かつ `high` のタスクのみ返る（FR-017） |

---

## シナリオ 6: WBS 作成・階層・稼働日計算（US6・US7 / SC-008, SC-009）

**目的**: WBS 階層作成・工数計算・Excel エクスポートを検証する。

### 手順

1. 稼働日設定を更新する：
   ```
   PUT /api/users/me/calendar-settings
   { "weekends_enabled": false, "national_holidays_enabled": false, "paid_leave_dates": [] }
   ```
2. タスクに親 WBS 項目「フロントエンド実装」（工数: 設定なし・次のシナリオ 9 で集計検証、開始: 2026-07-08 金曜日）を追加する
3. レスポンスの `end_date_planned` を確認する
4. 「フロントエンド実装」の子項目「コンポーネント設計」（工数: 1 人日）を追加する
5. `GET /api/tasks/{TASK_ID}/wbs/export` で xlsx ファイルをダウンロードする
6. Excel を開き、内容・階層インデント・色を確認する

### 期待結果

| ステップ | 期待値 |
|---------|-------|
| 3 | 土日（2026-07-11/12）を除いた 3 稼働日後: `end_date_planned = 2026-07-14`（月） |
| 4 | `parent_id` が「フロントエンド実装」の `id` に設定された子項目が追加される |
| 5 | `.xlsx` ファイルがダウンロードされる |
| 6 | 親・子が階層インデント付きで表示され、期限色が仕様通りに付いている（FR-026, FR-027, FR-028） |

---

## シナリオ 7: タスク説明フィールド（FR-035）

**目的**: タスク登録・取得・更新時に説明フィールドが正常に保存・返却されることを検証する。

### 手順

1. `POST /api/tasks` で説明があるタスクを登録する:
   ```json
   { "title": "設計書作成", "description": "ファーストドラフト。レビューを要請すること" }
   ```
2. `GET /api/tasks/{TASK_ID}` で取得し `description` を確認する
3. `PUT /api/tasks/{TASK_ID}` で `description` を空文字列に更新する
4. `POST /api/tasks` で `description` を省略したタスクを登録する
5. `POST /api/tasks` で `description` が 1001 文字のタスクを登録する

### 期待結果

| ステップ | 期待値 |
|---------|-------|
| 2 | `description` が "ファーストドラフト。レビューを要請すること" として返却される |
| 3 | `description` が ""（空文字列）として保存される |
| 4 | `description` が null として返却される |
| 5 | `422 Unprocessable Entity`（文字数超過バリデーションエラー） |

**合格基準**: FR-035（説明フィールドが任意入力・0〜1000文字）

---

## シナリオ 8: セッション有効期限（FR-036）

**目的**: セッション Cookie がブラウザセッション終了で失効すること、およびサーバー側で 24 時間後に失効することを検証する。

### 手順

1. `alice` でログインし、`session_id` Cookie を取得する
2. ブラウザのセッション Cookie を手動で削除する（DevTools → Application → Cookies → `session_id` 削除）
3. `GET /api/tasks` を実行する
4. 再度ログインして `issued_at` を記録する
5. `data/sessions.json`（または `data/users.json`）の `issued_at` を 25 時間前にたなる値に直接編集する
6. `GET /api/tasks` を実行する

### 期待結果

| ステップ | 期待値 |
|---------|-------|
| 3 | `401 Unauthorized`（Cookie なしのため認証失敗） |
| 6 | `401 Unauthorized`（サーバー側タイムアウト 24 時間超過） |

**合格基準**: FR-036（ブラウザセッション Cookie+サーバー 24時間タイムアウト）

---

## シナリオ 9: WBS 親項目工数集計（FR-037）

**目的**: WBS 親項目の工数表示が子項目の合計値となり、親項目への直接入力が拒否されることを検証する。

### 手順

1. タスクに親 WBS 項目「フロントエンド実装」（`man_days` なし）を追加する:
   ```json
   { "title": "フロントエンド実装", "man_days": null }
   ```
2. `GET /api/tasks/{TASK_ID}/wbs` で親項目の `aggregated_man_days` を確認する
3. 子項目「コンポーネント設計」（`man_days: 1.5`）を追加する
4. 子項目「テスト実装」（`man_days: 2.0`）を追加する
5. `GET /api/tasks/{TASK_ID}/wbs` で親項目の `aggregated_man_days` を再確認する
6. 親項目に工数を直接入力しようとする:
   ```json
   PUT /api/tasks/{TASK_ID}/wbs/{PARENT_WBS_ID}
   { "man_days": 5.0 }
   ```

### 期待結果

| ステップ | 期待値 |
|---------|-------|
| 2 | 親項目の `man_days: null`、`aggregated_man_days: null`（子なしのため） |
| 5 | 親項目の `man_days: null`、`aggregated_man_days: 3.5`（1.5 + 2.0） |
| 6 | `422 Unprocessable Entity`（親項目への直接入力拒否） |

**合格基準**: FR-037（親項目は子の工数合計を自動集計して表示。親項目自身への工数入力はできない）
**合格基準**: SC-008（xlsx 生成）・SC-009（稼働日設定ベースの予定期間算出）

---

## シナリオ 7: 国民の祝日の稼働日設定（US7#5, US7#6 / FR-034）

**目的**: 国民の祝日設定が工数計算に反映されることを検証する。

### 前提: 2026-07-20（海の日・国民の祝日）を含む期間を利用する。

### 手順

1. `PUT /api/users/me/calendar-settings` で `national_holidays_enabled: false` に設定する
2. WBS 項目（工数: 3 人日、開始: 2026-07-18 土曜・`weekends_enabled: false`）を追加する
   - 稼働日: 2026-07-21（月）、2026-07-22（火）、2026-07-23（木）※07-20(祝)はスキップ
   - `end_date_planned` = 2026-07-23 を期待する
3. `national_holidays_enabled: true` に変更して同条件で算出する
   - 稼働日: 2026-07-21（月）、2026-07-22（火）、2026-07-23（木）→ 07-20 は含まれない（祝日は稼働）
   - 2026-07-20 が稼働日に含まれるため `end_date_planned` = 2026-07-22 を期待する

### 期待結果

| 設定 | `end_date_planned` |
|------|------------------|
| `national_holidays_enabled: false` | 2026-07-23（祝日スキップ） |
| `national_holidays_enabled: true` | 2026-07-22（祝日も稼働） |

**合格基準**: SC-009（国民の祝日含む稼働日設定ベースの算出）

---

## シナリオ 8: パスワード更新（US5）

**目的**: パスワード更新後に旧パスワードが拒否されることを検証する。

### 手順

1. `PUT /api/auth/password` で新パスワードに更新する
2. セッションが無効化されてログインページに遷移することを確認する
3. 旧パスワードでログインを試みる
4. 新パスワードでログインする

### 期待結果

| ステップ | 期待値 |
|---------|-------|
| 2 | セッション無効化（次のリクエストで `401`） |
| 3 | `401 Unauthorized` |
| 4 | `200 OK`・ログイン成功 |

**合格基準**: SC-006（パスワード更新後、旧パスワードによるログインを100%拒否）

---

## バリデーション確認一覧

| ケース | リクエスト例 | 期待レスポンス |
|--------|------------|--------------|
| タスク名が空 | `POST /api/tasks` `{"title": ""}` | `422 Unprocessable Entity` |
| 開始予定日 > 終了予定日 | `start_date_planned: "2026-07-31", end_date_planned: "2026-07-01"` | `422 Unprocessable Entity` |
| WBS 工数が 0 | `{"man_days": 0}` | `422 Unprocessable Entity` |
| WBS 工数が負 | `{"man_days": -1.5}` | `422 Unprocessable Entity` |
| 存在しない ID | `GET /api/tasks/{unknown_uuid}` | `500` + `"内部処理エラー"` |
| 他ユーザーのタスク | 別ユーザーのセッションで操作 | `403 Forbidden` |
