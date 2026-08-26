# 単体テスト観点表(001-equipment-lending-core)

**作成日**: 2026-08-26
**作成者**: 試験者(speckit.tester)
**対象**: `backend/tests/unit`(5ファイル・28件)、`frontend/tests`のコンポーネント単体テスト(`EquipmentForm.test.tsx` 3件、`ErrorMessageList.test.tsx` 4件)
**対象外の注記**: `EquipmentListPage`・`EquipmentRegisterPage`・`LendingPage`・`ReturnPage`などページレベルのテストは、複数コンポーネント・APIクライアントを跨ぐ結合的な検証であるため本表(単体テスト観点表)には含めない。これらの実体件数は[system_test_cases.md](./system_test_cases.md)側のサマリ件数(frontend合計15件)に含まれている。

---

## 1. backend単体テスト

### 1-1. `test_equipment_service_list.py`(EquipmentService一覧ロジック、T064)

| ID | 観点 | 入力 | 期待結果 | 対応テストコード |
|---|---|---|---|---|
| UT-001 | 一覧のカテゴリ名解決(FR-003) | カテゴリ`cat-pc`(名称"PC")登録済みの状態で備品を1件登録し一覧取得 | `category_name`が"PC"に解決される。`lending`は`None` | `test_list_resolves_category_name` |
| UT-002 | 一覧の貸与先社員名解決(FR-003) | 備品を`lent`状態にし、対応する未返却の貸与記録(社員番号`E0001`)を作成した状態で一覧取得 | `lending`が`{employee_number: "E0001", employee_name: "山田太郎"}`に解決される | `test_list_resolves_lending_employee_name_when_lent` |
| UT-003 | 一覧のページング | 備品3件登録後、`page=1,page_size=2`と`page=2,page_size=2`で取得 | `total`は常に3。1ページ目は2件、2ページ目は1件 | `test_list_paginates_results` |

### 1-2. `test_equipment_service_register.py`(EquipmentService登録ロジック)

| ID | 観点 | 入力 | 期待結果 | 対応テストコード |
|---|---|---|---|---|
| UT-004 | 登録時の初期状態設定(FR-002) | 有効な全項目で登録 | `status="available"`、`id`が`"eq-"`で始まる | `test_register_sets_status_available` |
| UT-005 | 管理番号の重複検知(FR-001, FR-013) | 同一`management_number`で2回登録 | `ValidationException`、`field="management_number"`を含む | `test_register_duplicate_management_number_raises` |
| UT-006 | 備品名の文字数上限チェック(FR-012) | `name`に51文字を入力 | `ValidationException`、`field="name"`を含む | `test_register_name_too_long_raises` |
| UT-007 | 金額の正数チェック(FR-019) | `price=0` | `ValidationException`、`field="price"`を含む | `test_register_non_positive_price_raises` |
| UT-008 | 購入日の形式チェック(FR-020) | `purchase_date="2026/08/01"`(スラッシュ区切り、ISO形式でない) | `ValidationException`、`field="purchase_date"`を含む | `test_register_invalid_purchase_date_raises` |
| UT-009 | カテゴリ実在チェック(functional.md入力チェック定義「カテゴリ:登録済みカテゴリマスタの値から選択」、2026-08-24追加/TC-US1-05対応) | `category_id="cat-not-exists"`(未登録のカテゴリID) | `ValidationException`、`field="category_id"`を含む | `test_register_unknown_category_id_raises` |
| UT-010 | 必須項目の一括検出(FR-011, FR-018) | 管理番号・備品名・購入日・金額・カテゴリを全て`None` | `ValidationException`のerrorsに5フィールド全てが含まれる | `test_register_missing_required_fields_reports_all` |

### 1-3. `test_lending_service_lending.py`(LendingService貸出ロジック、T036/T036a)

| ID | 観点 | 入力 | 期待結果 | 対応テストコード |
|---|---|---|---|---|
| UT-011 | 貸出成功時の状態更新(FR-005, FR-006) | `available`備品へ`lend()` | 貸与記録の`equipment_id`が一致、`return_date=None`、備品`status=LENT`に更新 | `test_lend_updates_equipment_status_to_lent` |
| UT-012 | 存在しない備品への貸出(エッジケース#3) | `equipment_id="eq-notfound"` | `NotFoundError` | `test_lend_nonexistent_equipment_raises_not_found` |
| UT-013 | 二重貸出の防止(FR-007、エッジケース#1) | 貸出済み備品へ再度`lend()` | `ConflictError` | `test_lend_already_lent_raises_conflict` |
| UT-014 | 必須項目未入力(FR-011) | `employee_number`/`lending_date`/`return_due_date`を全て`None` | `ValidationException`のerrorsに3フィールド全てが含まれる | `test_lend_missing_required_fields_raises_validation` |
| UT-015 | 返却予定日の順序チェック(FR-014) | `return_due_date`が`lending_date`より前 | `ValidationException`、`field="return_due_date"`を含む | `test_lend_return_due_date_before_lending_date_raises_validation` |
| UT-016 | 二重ガード: EqStore=available・LendStoreに未返却記録が残る不整合(T036a) | 不整合データ(未返却の貸与記録)を直接投入した状態で`lend()` | `ConflictError`。備品状態・貸与記録は変更されない | `test_lend_double_guard_detects_unreturned_record_even_if_equipment_status_available` |

### 1-4. `test_lending_service_return.py`(LendingService返却ロジック、T055/T055a)

| ID | 観点 | 入力 | 期待結果 | 対応テストコード |
|---|---|---|---|---|
| UT-017 | 返却成功時の状態更新(FR-008, FR-009) | `lent`備品へ`return_equipment()` | 貸与記録の`return_date`が設定される。備品`status=AVAILABLE`に更新 | `test_return_updates_equipment_status_to_available` |
| UT-018 | 存在しない備品への返却(エッジケース#3) | `equipment_id="eq-notfound"` | `NotFoundError` | `test_return_nonexistent_equipment_raises_not_found` |
| UT-019 | 貸与中でない備品への返却拒否(FR-010、エッジケース#2) | `available`備品へ`return_equipment()` | `ConflictError` | `test_return_not_lent_equipment_raises_conflict` |
| UT-020 | 必須項目未入力(FR-011) | `return_date=None` | `ValidationException`、`field="return_date"`を含む | `test_return_missing_required_fields_raises_validation` |
| UT-021 | 返却日の順序チェック(FR-021、エッジケース#5) | `return_date`が`lending_date`より前 | `ValidationException`、`field="return_date"`を含む | `test_return_date_before_lending_date_raises_validation` |
| UT-022 | 返却側二重ガード: EqStore=lent・LendStoreに対応する未返却記録がない不整合(T055a) | 備品状態のみ`lent`に直接更新(貸与記録は作成しない)した状態で`return_equipment()` | `ConflictError`。備品状態は`lent`のまま、貸与記録は空のまま | `test_return_double_guard_detects_missing_unreturned_record_even_if_equipment_status_lent` |

### 1-5. `test_validation.py`(共通バリデーション関数、T043)

| ID | 観点 | 入力 | 期待結果 | 対応テストコード |
|---|---|---|---|---|
| UT-023 | `require()`の必須チェック | `None`、`"   "`(空白のみ)、`"value"` | `None`/空白は`False`+エラー追加、正常値は`True`。エラー計2件 | `test_require_detects_none_and_blank` |
| UT-024 | `check_max_length()`の文字数上限(上限5) | 5文字の文字列、6文字の文字列 | 5文字は`True`、6文字は`False`+エラー1件 | `test_check_max_length_detects_overflow` |
| UT-025 | `check_positive_number()`の正数チェック | `100`、`0`、`-1`、`None`、`True`(bool値) | `100`のみ`True`、他4件は`False`+エラー追加(計4件) | `test_check_positive_number_rejects_non_positive_and_non_numeric` |
| UT-026 | `parse_date()`のISO日付形式チェック | `"2026-08-20"`、`"2026/08/20"`、`None`、`""` | ISO形式のみ`date`オブジェクトを返す。他3件は`None`+エラー追加(計3件) | `test_parse_date_accepts_iso_format_and_rejects_others` |
| UT-027 | `check_date_order()`の日付順序チェック | `(8/20, 8/27)`、`(8/20, 8/20)`(同日)、`(8/20, 8/1)` | 前2つは`True`、最後は`False`+エラー1件 | `test_check_date_order_requires_later_not_before_earlier` |
| UT-028 | `check_date_order()`のNone時のスキップ(日付形式エラーとの二重報告防止) | 開始日・終了日のいずれかが`None` | いずれも`True`を返し、エラー追加なし | `test_check_date_order_skips_when_either_is_none` |

---

## 2. frontendコンポーネント単体テスト

### 2-1. `EquipmentForm.test.tsx`(2026-08-21追記、エッジケース#8対応)

| ID | 観点 | 入力 | 期待結果 | 対応テストコード |
|---|---|---|---|---|
| UT-029 | APIエラー応答の複数フィールドエラー初期表示 | `errors=[{management_number,...},{name,...}]`を渡して描画 | 一覧表示+フィールド直下表示の計2箇所ずつ、両エラーメッセージが表示される | `APIエラー応答の複数フィールドエラーを初期表示する` |
| UT-030 | 修正済みフィールドのエラー表示解除(spec.mdエッジケース#8) | 上記状態で`management_number`欄に入力 | `management_number`のエラー表示のみ解除され、未修正の`name`のエラー表示は残る | `修正したフィールドのエラー表示のみが解除される(spec.md エッジケース#8)` |
| UT-031 | 新規errors受信時のeditedFieldsリセット | 一度編集してエラー解除後、同一フィールドに別内容の`errors`を再度渡して再描画(`rerender`) | 新たなエラーメッセージが改めて表示される(editedFieldsが再検証結果でリセットされる) | `新しいerrorsが渡されるとeditedFieldsがリセットされ新エラーが表示される` |

### 2-2. `ErrorMessageList.test.tsx`

| ID | 観点 | 入力 | 期待結果 | 対応テストコード |
|---|---|---|---|---|
| UT-032 | エラー無し時の非表示 | `errors=[]` | DOM要素が空(何も表示されない) | `エラーが無い場合は何も表示しない` |
| UT-033 | 単一エラーのalertロール表示(FR-016) | `errors=[1件]` | `role="alert"`の要素に当該メッセージが含まれる | `単一エラーをalertロールで表示する` |
| UT-034 | 複数エラーの同時一覧表示(FR-018) | `errors=[3件]` | `role="alert"`の要素に3件全てのメッセージが含まれ、`listitem`が3件表示される | `複数エラーを同時に一覧表示する(FR-018)` |
| UT-035 | field=nullの業務/システムエラー表示 | `errors=[{field:null, message:"システムエラーが発生しました"}]` | `role="alert"`の要素に当該メッセージが含まれる | `フィールドがnullの業務/システムエラーも表示する` |

---

## 3. サマリ

- **実施件数**: backend 28件(unit) + frontend 7件(コンポーネント単体、`EquipmentForm.test.tsx` 3件 + `ErrorMessageList.test.tsx` 4件) = **計35件**
- **結果**: 全件合格(2026-08-26時点、[test-evidence-2026-08-21.md](../../specs/001-equipment-lending-core/test-evidence-2026-08-21.md) セクション2・8-2の自動テスト実行結果に基づく。backend unitは27→28件に増加〈2026-08-24 category_id実在チェック追加分UT-009〉)
- 詳細な懸念事項・要確認事項は本表では扱わない。[test-evidence-2026-08-21.md](../../specs/001-equipment-lending-core/test-evidence-2026-08-21.md) を正とする。
