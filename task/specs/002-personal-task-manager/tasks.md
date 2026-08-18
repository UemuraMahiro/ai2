---
description: "Task list for 個人向けタスク管理アプリ (002-personal-task-manager)"
---

# Tasks: 個人向けタスク管理アプリ

**Input**: Design documents from `specs/002-personal-task-manager/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md) (v1.5), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml), [quickstart.md](./quickstart.md)

**Tests**: 憲章原則 II（テスト・品質規律）により、テストコードは実装コードと同時に作成する。各ユーザーストーリーに契約テスト・統合テスト・ユニットテストを含む。

**Organization**: タスクはユーザーストーリー単位でグループ化し、各ストーリーを独立して実装・テストできるようにする。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 並列実行可能（異なるファイル・依存関係なし）
- **[Story]**: 対応するユーザーストーリー（US1〜US7）
- 各タスクに具体的なファイルパスを記載

## Path Conventions

本フィーチャーは Web アプリケーション構成（[plan.md](./plan.md) Project Structure 準拠）:

- バックエンド: `backend/src/{models,services,storage,api}`, `backend/tests/{unit,integration,contract}`, `backend/data/`
- フロントエンド: `frontend/src/{components,pages,services}`, `frontend/tests/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: プロジェクトの初期化と基本構造の構築

- [X] T001 `backend/src/{models,services,storage,api}` および `backend/tests/{unit,integration,contract}`、`backend/data/` ディレクトリ構造を作成する
- [X] T002 `frontend/src/{components,pages,services}` および `frontend/tests/` ディレクトリ構造を作成する
- [X] T003 [P] バックエンド依存関係を `backend/requirements.txt`（FastAPI, Uvicorn, Pydantic, Passlib[bcrypt], openpyxl, jpholiday, pytest, httpx）に定義しインストールする
- [X] T004 [P] フロントエンド依存関係を `frontend/package.json`（React 18, TypeScript, Vite, React Router, Vitest, @testing-library/react）に定義しインストールする
- [X] T005 [P] `backend/data/users.json`, `backend/data/tasks.json`, `backend/data/wbs.json`, `backend/data/calendar_settings.json` を空データ構造で初期化する

**Checkpoint**: プロジェクト構造・依存関係が整い、以降の実装に着手できる状態

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: 全ユーザーストーリーが依存する共通基盤（認証・ストレージ・モデル・エラーハンドリング）

**⚠️ CRITICAL**: このフェーズが完了するまでどのユーザーストーリーも実装を開始できない

### Tests for Foundational

- [X] T085 [P] ユニットテスト（パスワードハッシュ化：bcryptハッシュが生成され平文と一致しないこと、検証関数が正しいパスワードのみを受理すること）を `backend/tests/unit/test_auth_service.py` に作成する（FR-002）
- [X] T086 [P] ユニットテスト（JSON汎用ストレージの同時書き込み時のアトミック性・データ破損防止）を `backend/tests/unit/test_json_store.py` に作成する

### Implementation for Foundational

- [X] T006 JSON 汎用読み書きリポジトリ層を `backend/src/storage/json_store.py` に実装する（ファイルロック・アトミック書き込み）
- [X] T007 [P] User Pydantic モデルを `backend/src/models/user.py` に実装する（[data-model.md](./data-model.md) User エンティティ準拠）
- [X] T008 [P] Task Pydantic モデルを `backend/src/models/task.py` に実装する（`description` フィールド含む、FR-035）
- [X] T009 [P] WbsItem Pydantic モデルを `backend/src/models/wbs_item.py` に実装する（`man_days` 葉項目専用、FR-037）（⚠️ v1.6 で廃止。末尾の「v1.6 WBS/Task 再設計」参照）
- [X] T010 [P] CalendarSetting Pydantic モデルを `backend/src/models/calendar_setting.py` に実装する
- [X] T011 パスワードハッシュ化ユーティリティ（bcrypt）を `backend/src/services/auth_service.py` に実装する（FR-002）
- [X] T012 セッション管理サービスを `backend/src/services/session_service.py` に実装する（発行・後発ログイン優先・24時間タイムアウト判定、FR-004, FR-036）
- [X] T013 FastAPI アプリエントリポイントと CORS 設定を `backend/src/main.py` に実装する
- [X] T014 認証依存関数（get_current_user）を `backend/src/api/dependencies.py` に実装する（Cookie検証・401応答）
- [X] T015 グローバルエラーハンドラ（404→内部処理エラー FR-022、422バリデーション、401認証エラー）を `backend/src/api/error_handlers.py` に実装する
- [X] T016 [P] フロントエンド API クライアントラッパーを `frontend/src/services/apiClient.ts` に実装する（Cookie送信対応）
- [X] T017 [P] フロントエンドルーティング・ベースレイアウトを `frontend/src/App.tsx` に実装する（React Router・保護ルート）

**Checkpoint**: 共通基盤が完成し、以降のユーザーストーリー実装を並行して開始できる

---

## Phase 3: User Story 1 - アカウント作成とログイン (Priority: P1) 🎯 MVP

**Goal**: 未登録ユーザーがアカウントを作成し、ログイン後にダッシュボードへ到達できる。後発ログイン優先で旧セッションを無効化する。

**Independent Test**: アカウント作成 → ログイン → 別セッションから再ログイン → 元セッションでの操作失敗、を独立して検証できる。

### Tests for User Story 1

- [X] T018 [P] [US1] 契約テスト `POST /api/auth/signup` を `backend/tests/contract/test_auth_signup.py` に作成する
- [X] T019 [P] [US1] 契約テスト `POST /api/auth/login` を `backend/tests/contract/test_auth_login.py` に作成する
- [X] T020 [P] [US1] 契約テスト `POST /api/auth/logout` を `backend/tests/contract/test_auth_logout.py` に作成する
- [X] T021 [P] [US1] 統合テスト（signup→login→別セッションから再ログイン→旧セッション操作拒否）を `backend/tests/integration/test_auth_flow.py` に作成する（SC-004）
- [X] T083 [P] [US1] ユニットテスト（セッション24時間サーバー側タイムアウト：発行から24時間以内は有効、24時間超過後は無効化される）を `backend/tests/unit/test_session_service.py` に作成する（FR-036）

### Implementation for User Story 1

- [X] T022 [US1] UserRepository（users.json への CRUD）を `backend/src/storage/user_repository.py` に実装する
- [X] T023 [US1] サインアップエンドポイント `POST /api/auth/signup` を `backend/src/api/auth.py` に実装する（ユーザー名一意性・パスワードハッシュ化、FR-001, FR-002）
- [X] T024 [US1] ログインエンドポイント `POST /api/auth/login` を `backend/src/api/auth.py` に実装する（後発ログイン優先、FR-003, FR-004）
- [X] T025 [US1] ログアウトエンドポイント `POST /api/auth/logout` を `backend/src/api/auth.py` に実装する
- [X] T026 [P] [US1] サインアップページを `frontend/src/pages/SignupPage.tsx` に実装する
- [X] T027 [P] [US1] ログインページを `frontend/src/pages/LoginPage.tsx` に実装する
- [X] T028 [US1] 認証状態管理と保護ルーティングを `frontend/src/App.tsx` に組み込む
- [X] T087 [P] [US1] フロントエンド RTL テスト（SignupPage: 入力検証・送信・重複ユーザー名エラー表示）を `frontend/tests/SignupPage.test.tsx` に作成する
- [X] T088 [P] [US1] フロントエンド RTL テスト（LoginPage: ログイン送信・誤ったパスワードエラー表示・ダッシュボード遷移）を `frontend/tests/LoginPage.test.tsx` に作成する
- [X] T089 [P] [US1] フロントエンド RTL テスト（保護ルート: セッション無効化状態でのアクセス→ログインページに遷移）を `frontend/tests/ProtectedRoute.test.tsx` に作成する

**Checkpoint**: User Story 1 が独立して完全に機能・テスト可能

---

## Phase 4: User Story 2 - タスクの基本操作 (Priority: P1)

**Goal**: ログイン済みユーザーがタスクを登録・閲覧・編集・削除・完了できる。各ユーザーは自分のタスクのみ操作できる。

**Independent Test**: ログイン後にタスクの作成・表示・編集・削除・完了を実施し、他ユーザーのタスクが見えないことを検証できる。

### Tests for User Story 2

- [X] T029 [P] [US2] 契約テスト `GET/POST /api/tasks` を `backend/tests/contract/test_tasks_collection.py` に作成する（作成タスクに一意なIDが付与されること、FR-021）
- [X] T030 [P] [US2] 契約テスト `GET/PUT/DELETE /api/tasks/{taskId}` を `backend/tests/contract/test_tasks_item.py` に作成する
- [X] T031 [P] [US2] 契約テスト `PATCH /api/tasks/{taskId}/completion` を `backend/tests/contract/test_tasks_completion.py` に作成する
- [X] T032 [P] [US2] ユニットテスト（タスク名空文字禁止・説明文字数バリデーション・開始予定日が終了予定日より後の場合のバリデーションエラー・優先度未指定時にデフォルト値「中」が設定されること）を `backend/tests/unit/test_task_validation.py` に作成する（日付範囲エッジケース含む、FR-011）
- [X] T033 [P] [US2] 統合テスト（タスクCRUD全体・所有者分離・存在しないID→内部処理エラー・終了日（実績）入力時にタスクが完了状態になること・チェックボックス完了時に既存の終了日（実績）がある場合は上書きしないこと）を `backend/tests/integration/test_task_crud.py` に作成する（FR-007, FR-033 エッジケース含む）

### Implementation for User Story 2

- [X] T034 [US2] TaskRepository（tasks.json への CRUD）を `backend/src/storage/task_repository.py` に実装する
- [X] T035 [US2] タスクサービス（作成・更新・削除・取得・所有者チェック・説明フィールド）を `backend/src/services/task_service.py` に実装する（FR-005〜007, 009, 010, 020〜023, 035）
- [X] T036 [US2] タスク一覧・登録・取得・編集・削除エンドポイントを `backend/src/api/tasks.py` に実装する
- [X] T037 [US2] 完了チェックボックスエンドポイント（当日日付自動保存・上書きなし）を `backend/src/api/tasks.py` に実装する（FR-033）
- [X] T038 [P] [US2] タスク一覧ページを `frontend/src/pages/TaskListPage.tsx` に実装する
- [X] T039 [P] [US2] タスク登録・編集フォーム(説明フィールド含む)を `frontend/src/components/TaskForm.tsx` に実装する
- [X] T040 [P] [US2] タスク完了チェックボックスコンポーネントを `frontend/src/components/TaskCompletionCheckbox.tsx` に実装する
- [X] T090 [P] [US2] フロントエンド RTL テスト(TaskForm: 空文字タスク名拒否・日付範囲エラー・説明文字数上限)を `frontend/tests/TaskForm.test.tsx` に作成する
- [X] T091 [P] [US2] フロントエンド RTL テスト(TaskCompletionCheckbox: チェック→完了表示に変化)を `frontend/tests/TaskCompletionCheckbox.test.tsx` に作成する

**Checkpoint**: User Story 1・2 が両方とも独立して機能する（MVP 完成）

---

## Phase 5: User Story 3 - スケジュール管理と進捗（遅延）表示 (Priority: P2)

**Goal**: タスクに開始/終了予定日・実績日を設定し、進捗（遅れ/計画通り/巻き）を色分け表示する。

**Independent Test**: 各進捗パターン（遅れ・計画通り・巻き）を独立してテストできる。

### Tests for User Story 3

- [X] T041 [P] [US3] ユニットテスト（進捗表示3パターン: 遅れ/計画通り/巻き）を `backend/tests/unit/test_progress_display.py` に作成する（SC-007）
- [X] T084 [P] [US3] 統合テスト（タスク取得・一覧レスポンスに `progress_display` フィールドが正しく含まれることを検証）を `backend/tests/integration/test_task_crud.py` に追加する（FR-013）

### Implementation for User Story 3

- [X] T042 [US3] 進捗表示算出ロジック（差分日数・色）を `backend/src/services/task_service.py` に実装する（FR-013）
- [X] T043 [US3] `progress_display` フィールドをタスク取得・一覧レスポンスに含める処理を `backend/src/api/tasks.py` に実装する
- [X] T044 [P] [US3] 進捗表示コンポーネント(色分け)を `frontend/src/components/ProgressDisplay.tsx` に実装する
- [X] T045 [US3] 進捗表示コンポーネントを `frontend/src/pages/TaskListPage.tsx` に組み込む
- [X] T092 [P] [US3] フロントエンド RTL テスト(ProgressDisplay: 3パターンの文字・色分け表示)を `frontend/tests/ProgressDisplay.test.tsx` に作成する

**Checkpoint**: User Story 1〜3 が独立して機能する

---

## Phase 6: User Story 4 - 優先度ソートと検索・フィルタ (Priority: P2)

**Goal**: タスク一覧を優先度順にソートし、キーワード・ID検索・完了状態/優先度フィルタを組み合わせて利用できる。

**Independent Test**: 複数属性のテストタスクを用意し、ソート・検索・フィルタ・複合条件を独立してテストできる。

### Tests for User Story 4

- [X] T046 [P] [US4] 統合テスト（優先度ソート・キーワード検索・ID検索・フィルタ・複合条件）を `backend/tests/integration/test_task_search_filter.py` に作成する

### Implementation for User Story 4

- [X] T047 [US4] ソート・検索・フィルタ（`sort`, `q`, `task_id`, `completed`, `priority` クエリパラメータ）を `backend/src/services/task_service.py` に実装する（FR-012, 014〜017）
- [X] T048 [US4] クエリパラメータ処理を `GET /api/tasks` に `backend/src/api/tasks.py` で組み込む
- [X] T049 [P] [US4] 検索・フィルタ UI コンポーネントを `frontend/src/components/TaskFilterBar.tsx` に実装する
- [X] T050 [US4] フィルタバーを `frontend/src/pages/TaskListPage.tsx` に組み込む
- [X] T093 [P] [US4] フロントエンド RTL テスト(TaskFilterBar: 検索・フィルタ操作が一覧に反映される)を `frontend/tests/TaskFilterBar.test.tsx` に作成する

**Checkpoint**: User Story 1〜4 が独立して機能する

---

## Phase 7: User Story 5 - パスワード更新 (Priority: P3)

**Goal**: ログイン済みユーザーが現在のパスワードを確認した上でパスワードを更新できる。更新後は全セッションを無効化する。

**Independent Test**: パスワード更新 → 旧パスワードでのログイン失敗 → 新パスワードでのログイン成功、を独立してテストできる。

### Tests for User Story 5

- [X] T051 [P] [US5] 契約テスト `PUT /api/auth/password` を `backend/tests/contract/test_auth_password.py` に作成する
- [X] T052 [P] [US5] 統合テスト（パスワード更新→旧パスワードログイン失敗→新パスワードログイン成功）を `backend/tests/integration/test_password_update.py` に作成する（SC-006）

### Implementation for User Story 5

- [X] T053 [US5] パスワード更新エンドポイント（現パスワード検証・全セッション無効化）を `backend/src/api/auth.py` に実装する（FR-018, FR-019）
- [X] T054 [P] [US5] パスワード更新フォームページを `frontend/src/pages/PasswordUpdatePage.tsx` に実装する
- [X] T094 [P] [US5] フロントエンド RTL テスト(PasswordUpdatePage: 現パスワード誤入力時のエラー表示・更新成功時のログインページ遷移)を `frontend/tests/PasswordUpdatePage.test.tsx` に作成する

**Checkpoint**: User Story 1〜5 が独立して機能する

---

## Phase 8: User Story 6 - WBS 作成と Excel エクスポート (Priority: P3)

**Goal**: タスクごとに階層構造の WBS を作成し、工数・予定期間を設定、`.xlsx` 形式でエクスポートできる。親項目は子の工数合計を自動集計する。

**Independent Test**: タスクに WBS を作成し、工数設定・Excel エクスポート・期限色分け・親項目集計を独立して検証できる。

### Tests for User Story 6

> ⚠️ **v1.6 で内容が実際の実装と不一致（历割記録として保持）**。実際に存在するテスト・実装は末尾の「v1.6 WBS/Task 再設計」を参照。

- [X] T055 [P] [US6] 契約テスト `GET/POST /api/tasks/{taskId}/wbs` を `backend/tests/contract/test_wbs_collection.py` に作成する
- [X] T056 [P] [US6] 契約テスト `PUT/DELETE /api/tasks/{taskId}/wbs/{itemId}` を `backend/tests/contract/test_wbs_item.py` に作成する
- [X] T057 [P] [US6] 契約テスト `GET /api/tasks/{taskId}/wbs/export` を `backend/tests/contract/test_wbs_export.py` に作成する
- [X] T058 [P] [US6] ユニットテスト（親項目工数集計・葉項目専用バリデーション・工数がゼロまたは負の場合のバリデーションエラー）を `backend/tests/unit/test_wbs_aggregation.py` に作成する（FR-037）
- [X] T059 [P] [US6] ユニットテスト（期限色分けロジック）を `backend/tests/unit/test_wbs_deadline_color.py` に作成する（FR-027, FR-028）
- [X] T060 [P] [US6] 統合テスト（階層作成→エクスポート→xlsx内容/インデント/色検証）を `backend/tests/integration/test_wbs_export.py` に作成する（SC-008）

### Implementation for User Story 6

> ⚠️ **v1.6 で内容が実際の実装と不一致（历割記録として保持）**。実際の実装は末尾の「v1.6 WBS/Task 再設計」を参照。

- [X] T061 [US6] WbsItemRepository（wbs.json への CRUD・再帰削除）を `backend/src/storage/wbs_repository.py` に実装する
- [X] T062 [US6] WBS サービス（作成・更新・削除、葉項目専用 man_days バリデーション、親項目入力拒否）を `backend/src/services/wbs_service.py` に実装する（FR-024, FR-037）
- [X] T063 [US6] 親項目工数の再帰集計ロジックを `backend/src/services/wbs_service.py` に実装する（FR-037）
- [X] T064 [US6] 期限色分けロジック（黄色/赤色/通常）を `backend/src/services/wbs_service.py` に実装する（FR-027, FR-028）
- [X] T065 [US6] WBS 一覧（階層順）・作成・更新・削除エンドポイントを `backend/src/api/wbs.py` に実装する
- [X] T066 [US6] Excel エクスポートサービス（openpyxl・階層インデント・色分け）を `backend/src/services/excel_export_service.py` に実装する（FR-026, FR-027, FR-028）
- [X] T067 [US6] エクスポートエンドポイント `GET /api/tasks/{taskId}/wbs/export` を `backend/src/api/wbs.py` に実装する
- [X] T068 [P] [US6] WBS 階層編集コンポーネントを `frontend/src/components/WbsEditor.tsx` に実装する
- [X] T069 [P] [US6] WBS ページを `frontend/src/pages/WbsPage.tsx` に実装する
- [X] T070 [US6] Excel エクスポートボタン・ダウンロード処理を `frontend/src/pages/WbsPage.tsx` に組み込む
- [X] T095 [P] [US6] フロントエンド RTL テスト(WbsEditor: 子作業項目追加・親の集計値表示・親項目への工数入力拒否)を `frontend/tests/WbsEditor.test.tsx` に作成する

**Checkpoint**: User Story 1〜6 が独立して機能する

---

## Phase 9: User Story 7 - WBS 稼働日・工数・有給設定 (Priority: P3)

**Goal**: 土日・国民の祝日の稼働/非稼働、平日の有給日を設定でき、WBS の予定期間算出に反映される。

**Independent Test**: 稼働日設定・有給設定を変更し、工数から算出される予定期間が正しく変わることを独立して検証できる。

### Tests for User Story 7

- [X] T071 [P] [US7] 契約テスト `GET/PUT /api/users/me/calendar-settings` を `backend/tests/contract/test_calendar_settings.py` に作成する
- [X] T072 [P] [US7] ユニットテスト（稼働日計算: 土日/祝日/有給の組み合わせ、全日が有給・祝日・土日で稼働日が算出できない場合の警告）を `backend/tests/unit/test_calendar_calculation.py` に作成する（SC-009）
- [X] T073 [P] [US7] 統合テスト（設定変更→予定終了日の変化を検証）を `backend/tests/integration/test_calendar_settings_flow.py` に作成する

### Implementation for User Story 7

- [X] T074 [US7] CalendarSettingRepository を `backend/src/storage/calendar_setting_repository.py` に実装する
- [X] T075 [US7] 稼働日計算サービス（土日・国民の祝日・有給除外、jpholiday 使用）を `backend/src/services/calendar_service.py` に実装する（FR-025, FR-029, FR-030, FR-034）
- [X] T076 [US7] 稼働日設定取得・更新エンドポイントを `backend/src/api/calendar.py` に実装する
- [X] T077 [US7] `calendar_service` を WBS 終了予定日算出に組み込む処理を `backend/src/services/wbs_service.py` に実装する（FR-025）
- [X] T078 [P] [US7] 稼働日設定フォームページを `frontend/src/pages/CalendarSettingsPage.tsx` に実装する
- [X] T096 [P] [US7] フロントエンド RTL テスト(CalendarSettingsPage: 設定トグル・保存操作)を `frontend/tests/CalendarSettingsPage.test.tsx` に作成する

**Checkpoint**: 全ユーザーストーリー（US1〜US7）が独立して機能する

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: 複数のユーザーストーリーに影響する改善

- [X] T079 [P] モバイル対応 CSS(最小画面幅 320px 以上)を `frontend/src/**/*.css` に適用する(FR-032, SC-003)
- [X] T080 [P] 全画面操作1秒以内の性能検証テストを `backend/tests/integration/test_performance.py` に作成する（FR-031, SC-002）
- [X] T081 [P] セットアップ・使い方を `README.md` に記載する
- [X] T082 [quickstart.md](./quickstart.md) の全シナリオ（1〜9）を実行し、動作を最終検証する

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: 依存なし。即座に開始可能
- **Foundational (Phase 2)**: Setup 完了後。全ユーザーストーリーをブロックする
- **User Stories (Phase 3〜9)**: すべて Foundational 完了後に開始可能
  - 優先度順（P1→P2→P3）に順次進める、またはチーム体制があれば並行実施
- **Polish (Phase 10)**: 対象とする全ユーザーストーリー完了後

### User Story Dependencies

- **US1 アカウント作成とログイン (P1)**: Foundational 後に開始可能。他ストーリーへの依存なし
- **US2 タスクの基本操作 (P1)**: Foundational 後に開始可能。認証（US1）を前提として利用するが、モデル・エンドポイントは独立して実装・テスト可能
- **US3 スケジュール管理と進捗表示 (P2)**: US2 の Task モデル・エンドポイントに依存（進捗表示は Task の付加機能）
- **US4 優先度ソートと検索・フィルタ (P2)**: US2 の Task 一覧エンドポイントに依存
- **US5 パスワード更新 (P3)**: US1 の認証基盤に依存
- **US6 WBS 作成と Excel エクスポート (P3)**: US2 の Task に依存（WBS は Task に紐づく）
- **US7 WBS 稼働日・工数・有給設定 (P3)**: US6 の WBS 終了日算出ロジックと連携（設定自体は独立実装可能）

### Within Each User Story

- テストを先に作成し、実装前に失敗することを確認する
- モデル → サービス → エンドポイントの順に実装する
- コア実装 → フロントエンド統合の順に進める
- 1つのストーリーが完了してから次の優先度に着手する

### Parallel Opportunities

- Setup フェーズの [P] タスクはすべて並列実行可能
- Foundational フェーズの [P] タスク（モデル定義等）はすべて並列実行可能
- Foundational 完了後、チーム体制があれば US1〜US7 を並行して着手可能
- 各ストーリー内のテスト（[P] 付き）は並列実行可能
- 異なるユーザーストーリーは別担当者が並行して作業可能

---

## Parallel Example: User Story 1

```bash
# User Story 1 のテストを並行して作成:
Task: "契約テスト POST /api/auth/signup を backend/tests/contract/test_auth_signup.py に作成"
Task: "契約テスト POST /api/auth/login を backend/tests/contract/test_auth_login.py に作成"
Task: "契約テスト POST /api/auth/logout を backend/tests/contract/test_auth_logout.py に作成"
Task: "統合テスト（認証フロー）を backend/tests/integration/test_auth_flow.py に作成"

# User Story 1 のフロントエンドページを並行して実装:
Task: "サインアップページを frontend/src/pages/SignupPage.tsx に実装"
Task: "ログインページを frontend/src/pages/LoginPage.tsx に実装"
```

---

## Implementation Strategy

### MVP First (User Story 1 + User Story 2)

1. Phase 1: Setup を完了する
2. Phase 2: Foundational を完了する（全ストーリーをブロックする重要フェーズ）
3. Phase 3: User Story 1（アカウント作成とログイン）を完了する
4. Phase 4: User Story 2（タスクの基本操作）を完了する
5. **STOP and VALIDATE**: US1・US2 を独立して検証する（quickstart.md シナリオ1〜3）
6. MVP としてデプロイ・デモ可能

### Incremental Delivery

1. Setup + Foundational 完了 → 基盤準備完了
2. US1 + US2 追加 → 独立テスト → デプロイ/デモ（MVP）
3. US3 + US4 追加 → 独立テスト → デプロイ/デモ（進捗表示・検索性向上）
4. US5 追加 → 独立テスト → デプロイ/デモ（セキュリティ強化）
5. US6 + US7 追加 → 独立テスト → デプロイ/デモ（WBS・Excelエクスポート機能）
6. 各ストーリーは前のストーリーを壊さずに価値を追加する

---

## v1.6 WBS/Task 再設計（2026-07-10）

**背景**: 「工数は開始予定日・完了予定日から算出する」「WBS はタスクに個別に紐づくのではなく、タスクを WBS で管理する（自己参照の階層）」「WBS 画面に線表（ガントチャート）を追加する」という要件変更に伴い、
上記 US6/US7 の一部タスク（T009, T055〜T067）で構築した WbsItem 独立エンティティ方式を廃止し、Task の `parent_id` 自己参照による階層モデルへ再設計した。
本節は実際に行った変更の記録であり、上記の該当タスクは実装内容としては本節に置き換わる（チェックボックスの `[X]` はそのまま履歴として残す）。

### 廃止したファイル
- `backend/src/models/wbs_item.py`（T009 で作成）
- `backend/src/services/wbs_service.py`（T062〜T064, T077 で作成）
- `backend/src/storage/wbs_repository.py`（T061 で作成）
- `frontend/src/components/WbsEditor.tsx`（T068 で作成）
- `frontend/tests/WbsEditor.test.tsx`（T095 で作成）

### 新規実装タスク（すべて完了）

- [X] T-R1 `calculate_man_days(start, end, setting)` を `backend/src/services/calendar_service.py` に実装（稼働日ベースで日数を算出）
- [X] T-R2 `Task`/`TaskInput` モデル（`backend/src/models/task.py`）に `parent_id`・`man_days`（読取専用）・`deadline_color` を追加
- [X] T-R3 `TaskService`（`backend/src/services/task_service.py`）に `ParentNotFoundError`/`ParentForbiddenError`・`_validate_parent`・`compute_man_days`・`deadline_color`・`list_wbs`（階層順）・再帰削除を実装
- [X] T-R4 `TaskRepository.list_all()` を `backend/src/storage/task_repository.py` に追加
- [X] T-R5 `backend/src/api/tasks.py` を `parent_id`/`calendar_setting` 対応に更新（404/403 エラーハンドリング含む）
- [X] T-R6 `backend/src/api/wbs.py` を `GET /api/wbs`・`GET /api/wbs/export` の2エンドポイントに再実装
- [X] T-R7 `excel_export_service.export_wbs_to_xlsx` を `list[Task]` 直接受け取りに変更（列: タスク名/工数（人日）/開始予定日/完了予定日/期限状態）
- [X] T-R8 バックエンドテスト（unit: `test_wbs_aggregation.py`, `test_wbs_deadline_color.py` / contract: `test_wbs_collection.py`, `test_wbs_item.py`, `test_wbs_export.py` / integration: `test_calendar_settings_flow.py`, `test_wbs_export.py`）を新方式に合わせて全面書き換え
- [X] T-R9 フロントエンド `types.ts`（`WbsItem` 型削除、`Task`/`TaskInput` に新フィールド追加）・`TaskForm.tsx`（親タスク選択・実績日入力追加）・`TaskListPage.tsx`（テーブル表示化）を更新
- [X] T-R10 `WbsPage.tsx` をグローバル `/wbs` ページとして再実装（階層インデント表示 + 線表（ガントチャート）列 + Excel エクスポートボタン）
- [X] T-R11 `App.tsx` のルーティングを `/tasks/:taskId/wbs` → `/wbs`（NavBar からグローバルリンク）に変更
- [X] T-R12 `TaskForm.test.tsx` を新ラベル・新フィールドに合わせて更新

**検証結果**: バックエンド 100/100 pytest 成功（unit 42 / contract 39 / integration 19）。フロントエンド TypeScript コンパイルエラー 0 件、Vitest 22/22 成功。

**未対応事項**: `docs/decision-log.md` への記録はユーザー指示により見送り。開発サーバーの再起動・ブラウザでの目視確認は本セッションでは実施していない。

### 追加改善（2026-07-10 続き）

**背景**: 「線表を1年単位・日次で描画」「エクスポートは画面をそのまま出力」「有給日を削除できるように」「タスク一覧で実績日を直接入力」「WBS画面に工数列を表示」という追加要望に対応。

- [X] T-R13 `WbsPage.tsx` に年セレクター（対象年±の範囲）を追加し、線表を選択年の 1/1〜12/31・1日単位のグリッド（月ラベル付きヘッダー）で描画するよう変更
- [X] T-R14 `WbsPage.tsx` のテーブルに「工数(人日)」列を追加（`Task.man_days` をそのまま表示）
- [X] T-R15 `excel_export_service.export_wbs_to_xlsx` を刷新し、WBS画面と同じ列構成 + 指定年 1年分の日次列を出力、各タスクの予定期間セルを期限色で塗りつぶして線表を再現（`year` 引数追加）
- [X] T-R16 `GET /api/wbs/export` に `year` クエリパラメータを追加（未指定時は今日時点の年）
- [X] T-R17 `CalendarSettingsPage.tsx` に有給日の削除ボタンを追加（ローカル一覧から除去→保存で反映）
- [X] T-R18 `TaskListPage.tsx` のテーブルに開始日(実績)/完了日(実績)の日付入力欄を追加し、変更時に即時 `PUT /api/tasks/{id}` で保存
- [X] T-R19 `index.css` を全体的に見直し、カード型フォーム・配色・ボタン装飾（`btn-primary`/`btn-danger`）・テーブルスタイル・線表グリッドの CSS を整備
- [X] T-R20 バックエンド統合テスト（`test_wbs_export.py`）の列インデックスを新レイアウトに合わせて更新、`TaskCompletionCheckbox.test.tsx` の `Task` フィクスチャに不足フィールドを追加

**検証結果**: バックエンド 100/100 pytest 成功。フロントエンド TypeScript コンパイルエラー 0 件、Vitest 22/22 成功。

### 開発環境整備・テストエビデンス整備（2026-07-29）

**背景**: プロジェクト本体が `ai/` 直下から `ai/task/` 配下に移設されたことを確認した上で、「作業に関わる許可設定を自動承認にしてほしい」「テストのエビデンスを出してほしい」という要望に対応。

- [X] T-R21 `.vscode/settings.json` に `chat.permissions.default` を追加しチャットの許可レベルを自動承認（`autoApprove`）に設定（新規セッションのデフォルト適用、既存セッションは手動切替が必要）
- [X] T-R22 バックエンド（`backend/`）・フロントエンド（`frontend/`）の全テストを移設後のパス（`ai/task/`配下）で再実行し、実行結果を [docs/test-evidence-2026-07-29.md](../../docs/test-evidence-2026-07-29.md) に保存（カテゴリ別内訳・Red/Green分類を含む）

**検証結果**: バックエンド pytest 100/100 成功（Red 0件）。フロントエンド Vitest 22/22 成功（Red 0件）、TypeScript コンパイルエラー 0 件。合計 122/122 Green。

**未対応事項**: `chat.permissions.default` の変更は新規チャットセッションから有効。現行セッションへ即時反映するには、チャット入力欄の許可レベルドロップダウンからの手動切替、または新規セッション開始が必要。
