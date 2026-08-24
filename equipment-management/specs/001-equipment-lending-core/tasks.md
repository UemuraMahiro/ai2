---

description: "Task list for 備品の登録・一覧表示・貸出・返却と入力チェック・エラー表示(コア機能一式)"
---

# Tasks: 備品の登録・一覧表示・貸出・返却と入力チェック・エラー表示(コア機能一式)

**入力**: `/specs/001-equipment-lending-core/` の設計ドキュメント

**前提条件**: plan.md, spec.md, research.md, data-model.md, contracts/equipment-lending-api.md, quickstart.md(いずれも作成済み)

**テスト**: plan.mdのテスト欄(pytest: contract/integration/unit、Vitest + React Testing Library)およびquickstart.mdのテスト実行手順に基づき、各ユーザーストーリーにテストタスクを含める。

**構成**: タスクはユーザーストーリー(spec.md記載のP1〜P2)単位でグループ化し、各ストーリーを独立に実装・検証できるようにする。

**補足(FR-004向けロール判定スタブについて)**: plan.md 制約 / research.md #3のとおり、ログイン認証・ユーザー/ロール管理は本機能の対象外だが、FR-004(管理者・部門長のみ一覧閲覧可)を満たすため、リクエストヘッダ`X-User-Role: admin | dept_manager`による暫定ロール判定スタブ(`api/dependencies.py`)を用意する。これは特定のユーザーストーリーに閉じない全エンドポイント共通の認可基盤であるため、**フェーズ2: 基盤整備**に配置し、各エンドポイント実装タスクがこれに依存する形とする(将来の認証機能実装時にこのスタブを置換する前提、research.md #3参照)。

## フォーマット: `[ID] [P?] [Story] 説明`

- **[P]**: 並列実行可能(別ファイル・依存なし)
- **[Story]**: 対応するUser Story(US1〜US6)
- 各タスクに具体的なファイルパスを含める

## パス規約(plan.md プロジェクト構成に準拠)

- バックエンド: `backend/src/{api,models,services,storage}`, `backend/tests/{contract,integration,unit}`
- フロントエンド: `frontend/src/{pages,components,services}`, `frontend/tests`

---

## フェーズ1: セットアップ(プロジェクト初期化)

**目的**: バックエンド/フロントエンドの基本プロジェクト構造と依存関係を整備する

- [X] T001 plan.md Project Structureに従い、ディレクトリ一式を作成する(`backend/src/{api,models,services,storage}`、`backend/tests/{contract,integration,unit}`、`frontend/src/{pages,components,services}`、`frontend/tests`)。各Pythonパッケージ配下に`__init__.py`を配置する
- [X] T002 [P] `backend/requirements.txt`を作成する(fastapi, pydantic, uvicorn, pytest, httpx等、quickstart.md記載のセットアップに対応)
- [X] T003 [P] `backend/pytest.ini`を作成する(`tests/contract`・`tests/integration`・`tests/unit`を対象に含める設定)
- [X] T004 [P] `frontend/package.json`・`frontend/vite.config.ts`・`frontend/tsconfig.json`・`frontend/index.html`を作成し、React 18 + TypeScript 5.x + Vite 5プロジェクトとして初期化する
- [X] T005 [P] `backend/requirements.txt`の依存関係をインストールする(venv作成含む、quickstart.mdのセットアップ手順に準拠)
- [X] T006 [P] `frontend/package.json`の依存関係をインストールする(React Router含む)
- [X] T007 [P] シードデータを作成する: `backend/data/categories.json`(例: `cat-pc`/「PC」)、`backend/data/employees.json`(例: `E0001`/「山田太郎」)(quickstart.md前提条件に対応)
- [X] T008 [P] 空のデータストアを初期化する: `backend/data/equipment.json`・`backend/data/lending_records.json`(空配列`[]`)

---

## フェーズ2: 基盤整備(全ユーザーストーリーの前提基盤)

**目的**: 全ユーザーストーリーが依存する共通基盤(JSONストア、モデル、ロール判定スタブ、共通バリデーション/エラー処理、リポジトリ層、エントリポイント、フロントエンド共通基盤)を整備する

**⚠️ 重要**: このフェーズが完了するまで、いずれのユーザーストーリー実装にも着手できない

- [X] T009 汎用JSONストアを実装する(ファイルロック+一時ファイル書き込み+`os.replace`によるアトミックリネーム) `backend/src/storage/json_store.py`
- [X] T010 [P] 備品モデルを定義する(`status`列挙: `available`/`lent`/`disposed`) `backend/src/models/equipment.py`
- [X] T011 [P] 貸与記録モデルを定義する `backend/src/models/lending_record.py`
- [X] T012 [P] カテゴリマスタモデル(参照専用)を定義する `backend/src/models/category.py`
- [X] T013 [P] 社員マスタモデル(参照専用)を定義する `backend/src/models/employee.py`
- [X] T014 共通バリデーション関数群を実装する(必須項目・文字数上限・日付形式・日付前後比較・正の数値チェック) `backend/src/services/validation.py`
- [X] T015 共通エラーレスポンス整形を実装する(`{"errors": [{"field": string|null, "message": string}]}`形式、400/401/404/409/500対応、FR-016,018) `backend/src/api/error_handlers.py`
- [X] T016 `X-User-Role`ヘッダによるロール判定スタブを実装する(`admin` | `dept_manager`を検証し、ヘッダ無し/不正値は401、FR-004の暫定認可基盤) `backend/src/api/dependencies.py`(depends on T015)
- [X] T017 [P] 備品リポジトリを実装する(`equipment.json`の読み書き) `backend/src/storage/equipment_repository.py`(depends on T009, T010)
- [X] T018 [P] 貸与記録リポジトリを実装する(`lending_records.json`の読み書き) `backend/src/storage/lending_repository.py`(depends on T009, T011)
- [X] T019 [P] カテゴリリポジトリ(参照専用)を実装する `backend/src/storage/category_repository.py`(depends on T009, T012)
- [X] T020 [P] 社員リポジトリ(参照専用)を実装する `backend/src/storage/employee_repository.py`(depends on T009, T013)
- [X] T021 FastAPIエントリポイント・CORSミドルウェアを実装し、この時点では空のルーター(プレースホルダー)を登録する。各User Story実装時(T029, T038/T057, T066)にルートを追加登録する `backend/src/main.py`(depends on T015, T016)
- [X] T022 [P] フロントエンドAPIクライアント(fetchラッパー+共通エラーレスポンス正規化)を実装する `frontend/src/services/apiClient.ts`
- [X] T023 [P] フロントエンド共通エラー表示コンポーネントを実装する(複数エラーの一覧表示、FR-016,018) `frontend/src/components/ErrorMessageList.tsx`
- [X] T024 フロントエンド共通ルーティング・レイアウト・開発用ロール切替UI(`X-User-Role`送信、暫定ログイン画面代替)を実装する `frontend/src/App.tsx`(depends on T022)

**チェックポイント**: 基盤が完成し、以降のユーザーストーリー実装に着手できる

---

## フェーズ3: ユーザーストーリー1 - 備品を登録する (優先度: P1) 🎯 MVP

**ゴール**: 備品名・管理番号・購入日・金額・カテゴリを入力して備品を登録し、状態「貸与可能」で一覧に反映されるようにする(FR-001, FR-002, FR-011〜013, FR-019, FR-020)

**独立したテスト方法**: 備品情報を入力して登録操作を行い、登録完了メッセージと備品IDが返却され、状態「貸与可能」で登録されることを確認する

### ユーザーストーリー1のテスト

- [X] T025 [P] [US1] `POST /api/equipment`の contract test(正常系201・重複400・入力チェック400・`dept_manager`アクセス時403・ロールヘッダ無し/不正時401) `backend/tests/contract/test_equipment_register.py`
- [X] T026 [P] [US1] 備品登録シナリオ(quickstart.mdシナリオ1)の integration test `backend/tests/integration/test_equipment_registration_flow.py`
- [X] T027 [P] [US1] `EquipmentService`登録ロジックの unit test `backend/tests/unit/test_equipment_service_register.py`

### ユーザーストーリー1の実装

- [X] T028 [US1] `EquipmentService`の登録ロジックを実装する(必須項目・備品名50文字以内・金額>0・購入日形式・管理番号重複チェック、状態を`available`に自動設定) `backend/src/services/equipment_service.py`(depends on T014, T017)
- [X] T029 [US1] `POST /api/equipment`エンドポイントを実装する(`admin`のみ許可) `backend/src/api/equipment.py`(depends on T028, T016, T015)
- [X] T030 [P] [US1] フロントエンド備品登録用サービスを実装する `frontend/src/services/equipmentService.ts`(depends on T022)
- [X] T031 [P] [US1] フロントエンド備品登録フォームコンポーネントを実装する `frontend/src/components/EquipmentForm.tsx`(depends on T023)
- [X] T032 [US1] フロントエンド備品登録ページを実装する `frontend/src/pages/EquipmentRegisterPage.tsx`(depends on T030, T031)
- [X] T033 [P] [US1] フロントエンドテストを実装する `frontend/tests/EquipmentRegisterPage.test.tsx`(depends on T032)

**チェックポイント**: ユーザーストーリー1(備品登録)が単独で機能・検証可能な状態(MVP)

---

## フェーズ4: ユーザーストーリー2 - 備品を貸し出す (優先度: P1)

**ゴール**: 「貸与可能」状態の備品に対し貸与先・貸与日・返却予定日を入力して貸出登録を行い、状態「貸与中」に更新する(FR-005〜007, FR-014)

**独立したテスト方法**: 「貸与可能」状態の備品に貸出登録を行い、登録完了と状態が「貸与中」に更新されることを確認する

### ユーザーストーリー2のテスト

- [X] T034 [P] [US2] `POST /api/equipment/{equipmentId}/lending`の contract test(正常系200・404・409・400・`dept_manager`アクセス時403・ロールヘッダ無し/不正時401) `backend/tests/contract/test_equipment_lending.py`
- [X] T035 [P] [US2] 貸出シナリオ(quickstart.mdシナリオ2)の integration test `backend/tests/integration/test_lending_flow.py`
- [X] T036 [P] [US2] `LendingService`貸出ロジックの unit test `backend/tests/unit/test_lending_service_lending.py`
- [X] T036a [P] [US2] 二重貸出防止の二重ガード(EqStore状態確認+LendStore未返却記録確認)の unit test。EqStore側が`available`であってもLendStore側に対象備品IDの未返却(返却日未設定)の貸与記録が存在する場合(不整合状態のシミュレーション含む)は409となり在庫状態が変更されないことを検証する `backend/tests/unit/test_lending_service_lending.py`(depends on T018)

### ユーザーストーリー2の実装

- [X] T037 [US2] `LendingService`の貸出ロジックを実装する(必須項目・`return_due_date>=lending_date`検証・対象備品の存在確認・`status=available`確認、既に`lent`なら409、FR-005〜007,014。加えてLendStoreを確認し、対象備品IDに対する未返却(返却日未設定)の貸与記録が既に存在しないかを検証する二重ガードを行う。EqStore状態確認とLendStore未返却記録確認のいずれかで検知できれば二重貸出は発生しない設計とする) `backend/src/services/lending_service.py`(depends on T014, T017, T018)
- [X] T038 [US2] `POST /api/equipment/{equipmentId}/lending`エンドポイントを実装する(`admin`のみ許可) `backend/src/api/lending.py`(depends on T037, T016, T015)
- [X] T039 [P] [US2] フロントエンド貸出用サービスを実装する `frontend/src/services/lendingService.ts`(depends on T022)
- [X] T040 [P] [US2] フロントエンド貸出フォームコンポーネントを実装する `frontend/src/components/LendingForm.tsx`(depends on T023)
- [X] T041 [US2] フロントエンド貸出ページを実装する `frontend/src/pages/LendingPage.tsx`(depends on T039, T040)
- [X] T042 [P] [US2] フロントエンドテストを実装する `frontend/tests/LendingPage.test.tsx`(depends on T041)

**チェックポイント**: ユーザーストーリー1・2が両方とも独立して機能する状態

---

## フェーズ5: ユーザーストーリー3 - 入力値の妥当性を検証する(入力チェック) (優先度: P1)

**ゴール**: 備品登録・貸出・返却の各画面において、必須項目・形式・重複禁止・業務ルールに基づく入力チェックが横断的に機能し、不正な値を登録前に検出する(spec.md 受入シナリオ1〜9)

**独立したテスト方法**: 各画面で意図的に不正な値(未入力・重複・形式違反)を入力して登録操作を行い、登録が拒否されエラー内容が返されることを確認する

> 本フェーズはPhase 2(共通バリデーション基盤)・Phase 3(US1登録チェック)・Phase 4(US2貸出チェック)の実装を前提に、入力チェックの網羅性を横断的に確認・補強することに主眼を置く。返却(US5)側のチェック(FR-021)はPhase 7内で同様に検証する。

- [X] T043 [P] [US3] `validation.py`共通関数群(必須・文字数・日付・金額)の unit test `backend/tests/unit/test_validation.py`(depends on T014)
- [X] T044 [P] [US3] 備品登録における複数入力チェック違反の同時検出(FR-018、spec.md Acceptance Scenario 3-#等)の contract test `backend/tests/contract/test_equipment_register_validation_errors.py`(depends on T029)
- [X] T045 [P] [US3] 貸出における返却予定日検証違反(FR-014)の contract test `backend/tests/contract/test_equipment_lending_validation_errors.py`(depends on T038)
- [X] T046 [US3] spec.md Acceptance Scenario 1〜9(必須項目9パターン・文字数・重複・金額・日付形式)の網羅性をレビューし、不足するチェックを`validation.py`/`equipment_service.py`/`lending_service.py`に追加実装する `backend/src/services/validation.py`, `backend/src/services/equipment_service.py`, `backend/src/services/lending_service.py`(depends on T028, T037, T043-T045)
- [X] T047 [P] [US3] フロントエンドでのフィールド単位エラー表示・再検証時のエラー解除ロジック(spec.md Edge Case「入力をやり直した場合、修正済み項目のエラー表示は解除する」)を実装する `frontend/src/components/EquipmentForm.tsx`, `frontend/src/components/LendingForm.tsx`(depends on T031, T040)

**チェックポイント**: 登録・貸出における入力チェックが横断的に機能することを確認済み

---

## フェーズ6: ユーザーストーリー4 - エラー内容を利用者にわかりやすく表示する(エラー表示) (優先度: P1)

**ゴール**: 入力チェックエラー・業務エラー・システムエラーの発生時に、利用者が原因を理解できる具体的なメッセージを表示し、エラー発生前のデータ・在庫状態を保持する(FR-016〜018)

**独立したテスト方法**: 意図的にエラーとなる操作を行い、画面上に具体的なエラーメッセージが表示され、かつ操作前のデータ・在庫状態が変化していないことを確認する

> 本フェーズでは登録(US1)・貸出(US2)のシナリオでエラー表示とデータ不変性を検証する。返却(US5)側の同様の検証(FR-016シナリオ3)はPhase 7内で実施する。

- [X] T048 [P] [US4] 貸出処理中のシステムエラー発生時の挙動を検証する integration test(FR-016シナリオ2、書き込み順序: EqStore→LendStore)。(1)EqStore書き込み失敗時は在庫状態が`lent`に更新されず貸与記録も作成されないこと(FR-017: 処理前状態を保持)、(2)EqStore書き込み成功後にLendStore書き込みが失敗した場合は500エラーとなり利用者には一般的なシステムエラーメッセージが表示されること、また万一この状態で在庫状態`lent`のみ更新済みで対応する貸与記録が存在しない不整合が生じても、次回同一備品への貸出試行はEqStore状態確認(FR-007)により拒否され二重貸出には至らないことを検証する(本シナリオは一過性のシステム障害として扱い、「手動確認が必要」という設計上の期待値としては扱わない) `backend/tests/integration/test_lending_error_integrity.py`(depends on T038)
- [X] T048a [P] [US4] 二重ガードによる不整合状態からの二重貸出防止を検証する integration test。EqStore/LendStoreの一方のみが更新された不整合データを直接投入したうえで同一備品への貸出を試行し、EqStore状態確認またはLendStore未返却記録確認のいずれかで検知され409となり、在庫状態・貸与記録が変更されないことを確認する `backend/tests/integration/test_lending_double_guard.py`(depends on T038)
- [X] T049 [P] [US4] 備品登録における複数エラー同時表示(FR-018)の integration test `backend/tests/integration/test_multiple_errors_display.py`(depends on T029)
- [X] T050 [US4] エラーメッセージが利用者にとって具体的・識別可能な内容になっているかレビューし、不足するメッセージ・分岐を追加実装する(FR-016) `backend/src/api/error_handlers.py`, `backend/src/services/equipment_service.py`, `backend/src/services/lending_service.py`(depends on T028, T037)
- [X] T051 [P] [US4] `ErrorMessageList`の複数エラー一覧表示に関するフロントエンドテストを実装する `frontend/tests/ErrorMessageList.test.tsx`(depends on T023)

**チェックポイント**: 登録・貸出におけるエラー表示とデータ不変性を確認済み

---

## フェーズ7: ユーザーストーリー5 - 備品を返却する (優先度: P2)

**ゴール**: 「貸与中」状態の備品に返却日を入力して返却処理を行い、状態「貸与可能」に更新する(FR-008〜010, FR-021)。あわせてユーザーストーリー3・4で扱った入力チェック・エラー表示の観点を返却シナリオでも検証する

**独立したテスト方法**: 「貸与中」状態の備品に返却操作を行い、状態が「貸与可能」に更新されることを確認する

### ユーザーストーリー5のテスト

- [X] T052 [P] [US5] `POST /api/equipment/{equipmentId}/return`の contract test(正常系200・404・409・400・`dept_manager`アクセス時403・ロールヘッダ無し/不正時401) `backend/tests/contract/test_equipment_return.py`
- [X] T053 [P] [US5] 返却シナリオ(quickstart.mdシナリオ4)の integration test `backend/tests/integration/test_return_flow.py`
- [X] T054 [P] [US5] 返却処理中のシステムエラー発生時の挙動を検証する integration test(FR-016シナリオ3、US4の観点を返却で検証、書き込み順序: EqStore→LendStore)。(1)EqStore書き込み失敗時は在庫状態が`available`に更新されず貸与記録の返却日も記録されないこと(FR-017: 処理前状態を保持)、(2)EqStore書き込み成功後にLendStore書き込みが失敗した場合は500エラーとなり利用者には一般的なシステムエラーメッセージが表示されること、また万一この状態で在庫状態`available`のみ更新済みで対応する貸与記録に返却日が記録されない不整合が生じても、当該備品への再貸出試行はLendStore未返却記録確認(二重ガード)により安全側でブロックされ意図しない二重貸出には至らないことを検証する(本シナリオは一過性のシステム障害として扱い、「手動確認が必要」という設計上の期待値としては扱わない) `backend/tests/integration/test_return_error_integrity.py`
- [X] T055 [P] [US5] `LendingService`返却ロジックの unit test `backend/tests/unit/test_lending_service_return.py`
- [X] T055a [P] [US5] 返却時の整合性確認(LendStore側に対象備品IDの未返却の貸与記録が見つからない場合の不整合検知)の unit test。EqStore側が`lent`であってもLendStore側に対応する未返却記録が存在しない場合は409となり在庫状態が変更されないことを検証する `backend/tests/unit/test_lending_service_return.py`(depends on T018)

### ユーザーストーリー5の実装

- [X] T056 [US5] `LendingService`の返却ロジックを実装する(必須項目・`return_date>=lending_date`検証・対象備品の存在確認・`status=lent`確認、`lent`でなければ409、FR-008〜010,021。加えてLendStoreを検索し対象備品IDに対する未返却の貸与記録を特定する処理を、貸出側の二重ガードと対称の整合性確認として扱い、該当記録が見つからない場合は409として在庫状態を変更しない) `backend/src/services/lending_service.py`(depends on T037)
- [X] T057 [US5] `POST /api/equipment/{equipmentId}/return`エンドポイントを実装する(`admin`のみ許可) `backend/src/api/lending.py`(depends on T056, T038)
- [X] T058 [P] [US5] フロントエンド返却用サービス関数を追加する `frontend/src/services/lendingService.ts`(depends on T039)
- [X] T059 [P] [US5] フロントエンド返却フォームコンポーネントを実装する `frontend/src/components/ReturnForm.tsx`(depends on T023)
- [X] T060 [US5] フロントエンド返却ページを実装する `frontend/src/pages/ReturnPage.tsx`(depends on T058, T059)
- [X] T061 [P] [US5] フロントエンドテストを実装する `frontend/tests/ReturnPage.test.tsx`(depends on T060)

**チェックポイント**: ユーザーストーリー1・2・5が独立して機能する状態

---

## フェーズ8: ユーザーストーリー6 - 備品一覧を確認する (優先度: P2)

**ゴール**: 管理者・部門長が管理番号・備品名・状態・カテゴリ・貸与先を含む備品一覧を確認できるようにし、一般社員は一覧を閲覧できないようにする(FR-003, FR-004)

**独立したテスト方法**: `admin`または`dept_manager`ロールで一覧画面を開き、登録済み備品が管理番号・備品名・状態・カテゴリ・貸与先とともに表示されることを確認する。ロールヘッダ無し/不正値では401となることを確認する

### ユーザーストーリー6のテスト

- [X] T062 [P] [US6] `GET /api/equipment`の contract test(正常系200・ページング・401アクセス制御) `backend/tests/contract/test_equipment_list.py`
- [X] T063 [P] [US6] 一覧表示・アクセス制御シナリオ(quickstart.mdシナリオ5)の integration test `backend/tests/integration/test_equipment_list_access.py`
- [X] T064 [P] [US6] 一覧ロジック(ページング・貸与先解決)の unit test `backend/tests/unit/test_equipment_service_list.py`

### ユーザーストーリー6の実装

- [X] T065 [US6] `EquipmentService`の一覧ロジックを実装する(`page`/`page_size`によるページング、カテゴリ名解決、`status=lent`時の貸与先(社員番号・社員名)解決、FR-003) `backend/src/services/equipment_service.py`(depends on T028, T018, T019, T020)
- [X] T066 [US6] `GET /api/equipment`エンドポイントを実装する(`admin`または`dept_manager`のみ許可、FR-004) `backend/src/api/equipment.py`(depends on T065, T016)
- [X] T067 [P] [US6] フロントエンド備品一覧テーブルコンポーネントを実装する `frontend/src/components/EquipmentTable.tsx`(depends on T023)
- [X] T068 [US6] フロントエンド備品一覧ページを実装する `frontend/src/pages/EquipmentListPage.tsx`(depends on T030, T067)
- [X] T069 [P] [US6] フロントエンドテストを実装する `frontend/tests/EquipmentListPage.test.tsx`(depends on T068)

**チェックポイント**: 全ユーザーストーリー(US1〜US6)が独立して機能する状態

---

## フェーズ9: 仕上げ・横断的対応

**目的**: 複数ユーザーストーリーにまたがる仕上げ作業

- [X] T070 [P] `backend/tests`(unit → contract → integration の順)を実行し、全件成功することを確認する(77件全パス)
- [X] T070a [P] 1,000件規模のシードデータを投入した状態で`GET /api/equipment`の応答時間が3秒以内であることを検証する性能テストを実装・実行する(SC-004) `backend/tests/integration/test_equipment_list_performance.py`(depends on T065, T066)
- [X] T071 [P] `frontend/tests`(`npm test`)を実行し、全件成功することを確認する(12件全パス)
- [X] T072 quickstart.mdの検証シナリオ1〜5をエンドツーエンドで実行し、完了条件を満たすことを確認する(シナリオ1〜5はそれぞれ`test_scenario1_...`〜`test_scenario5_...`等のintegrationテストとして自動化されており、全件成功で完了条件を満たすことを確認済み)
- [X] T073 [P] `equipment-management/README.md`を作成する(セットアップ手順・API概要・`X-User-Role`ロール判定スタブが暫定実装である旨を明記)

---

## 依存関係と実行順序

### フェーズ間の依存関係

- **セットアップ(フェーズ1)**: 依存なし。即座に着手可能
- **基盤整備(フェーズ2)**: セットアップ完了後。全ユーザーストーリー実装をブロックする
- **ユーザーストーリー1(フェーズ3)**: 基盤整備完了後。他ストーリーに依存しない(MVP)
- **ユーザーストーリー2(フェーズ4)**: 基盤整備完了後。他ストーリーに依存しない(US1と並行実装可能)
- **ユーザーストーリー3(フェーズ5)**: US1(フェーズ3)・US2(フェーズ4)の入力チェック実装に依存(横断的な網羅性確認のため)
- **ユーザーストーリー4(フェーズ6)**: US1(フェーズ3)・US2(フェーズ4)のエラー処理実装に依存(横断的なエラー表示確認のため)
- **ユーザーストーリー5(フェーズ7)**: 基盤整備・US2(フェーズ4、`lending_service.py`の基盤)に依存
- **ユーザーストーリー6(フェーズ8)**: 基盤整備・US1(フェーズ3、`equipment_service.py`の基盤)に依存。US2/US5とは独立
- **仕上げ(フェーズ9)**: 実施する全ユーザーストーリー完了後

### ユーザーストーリー間の依存関係

- **US1(P1)**: Foundational完了後、独立して実装・検証可能(MVP)
- **US2(P1)**: Foundational完了後、独立して実装・検証可能
- **US3(P1)**: US1・US2の入力チェック実装完了後に横断検証可能(優先度はP1だが技術的にはUS1・US2に後続)
- **US4(P1)**: US1・US2のエラー処理実装完了後に横断検証可能(優先度はP1だが技術的にはUS1・US2に後続)
- **US5(P2)**: US2完了後(`lending_service.py`の貸出ロジックを拡張する形で返却ロジックを実装するため)
- **US6(P2)**: US1完了後(`equipment_service.py`の登録ロジックを拡張する形で一覧ロジックを実装するため)、US2/US5とは独立

### 各ユーザーストーリー内での順序

- テストを先に書き、実装前に失敗することを確認する
- モデル/リポジトリ→サービス→エンドポイント→フロントエンドの順で実装する
- 各ストーリーのフロントエンドテストは、対応するページ実装完了後に実施する

### 並列実行の機会

- セットアップ(フェーズ1)内の[P]タスクは並列実行可能
- 基盤整備(フェーズ2)内の[P]タスク(モデル定義T010-T013、リポジトリT017-T020等)は並列実行可能
- 基盤整備完了後、US1とUS2は並列に着手可能(異なる開発者が担当する場合)
- 各Story内のテストタスク([P]付き)は並列実行可能
- 各Story内のモデル/コンポーネント実装で[P]が付いたものは並列実行可能

---

## 並列実行例: ユーザーストーリー1

```bash
# ユーザーストーリー1のテストをまとめて実行:
Task: "POST /api/equipment の contract test in backend/tests/contract/test_equipment_register.py"
Task: "備品登録シナリオの integration test in backend/tests/integration/test_equipment_registration_flow.py"
Task: "EquipmentService登録ロジックの unit test in backend/tests/unit/test_equipment_service_register.py"

# ユーザーストーリー1のフロントエンド部品をまとめて実装:
Task: "フロントエンド備品登録用サービス in frontend/src/services/equipmentService.ts"
Task: "フロントエンド備品登録フォームコンポーネント in frontend/src/components/EquipmentForm.tsx"
```

---

## 実装戦略

### MVPファースト(ユーザーストーリー1のみ)

1. フェーズ1: セットアップを完了する
2. フェーズ2: 基盤整備を完了する(全Storyをブロックするため必須)
3. フェーズ3: ユーザーストーリー1(備品登録)を完了する
4. **一旦停止して検証**: ユーザーストーリー1を独立して検証する(quickstart.mdシナリオ1)
5. 必要であればデプロイ/デモを行う

### 段階的デリバリー

1. セットアップ + 基盤整備完了 → 基盤完成
2. ユーザーストーリー1追加 → 独立検証 → デプロイ/デモ(MVP!)
3. ユーザーストーリー2追加 → 独立検証 → デプロイ/デモ
4. ユーザーストーリー3・4で入力チェック・エラー表示の横断的な網羅性を確認・補強
5. ユーザーストーリー5(返却)追加 → 独立検証(US4の観点も返却で確認) → デプロイ/デモ
6. ユーザーストーリー6(一覧・アクセス制御)追加 → 独立検証 → デプロイ/デモ
7. 仕上げでテスト全件成功・quickstart.md完了条件・README整備を確認

### 並列チーム戦略

複数開発者の場合:

1. 全員でセットアップ + 基盤整備を完了する
2. 基盤整備完了後:
   - 開発者A: ユーザーストーリー1 → その後 ユーザーストーリー6(US1に依存)
   - 開発者B: ユーザーストーリー2 → その後 ユーザーストーリー5(US2に依存)
   - 開発者C: ユーザーストーリー1・2完了を待ってユーザーストーリー3・4(横断確認)を担当
3. 各Storyは独立して完了・統合可能

---

## 補足

- [P]タスク = 別ファイル・依存なし
- [Story]ラベルはタスクを対応するユーザーストーリーに紐付け、トレーサビリティを確保する
- 各ユーザーストーリーは独立して完了・検証可能であることを基本とするが、US3・US4・US5・US6は技術的な依存関係上、US1・US2の後に実行する
- 実装前にテストが失敗することを確認する
- タスク完了ごと、または論理的なまとまりごとにコミットする
