# 試験結果報告書: 備品の登録・一覧表示・貸出・返却と入力チェック・エラー表示(001-equipment-lending-core)

**実施日**: 2026-08-21(初版)/ 2026-08-21 追記(残存2課題への追加試験)
**試験実施者**: 試験者(speckit.tester)
**試験対象**: `specs/001-equipment-lending-core/spec.md`(US1〜US6)、`specs/001-equipment-lending-core/tasks.md`(T001〜T073)
**前提**: 実装レビュー(speckit.implementation-reviewer)通過済みコード(backend/frontend)

---

## 0. 追記(2026-08-21): 残存2課題への追加試験

初版の「6. 残課題・懸念事項」に記載した以下2件の軽微な任意事項について、ユーザー決裁により追加試験を実施した。詳細は4-c・4-dを参照。

1. **返却側二重ガードintegrationテストの非対称性**: `backend/tests/integration/test_lending_double_guard.py`に、返却側の対称ケース(EqStore=`lent`、LendStore側に対応する未返却記録が存在しない不整合をAPI経由で検証)を追加した(4-c参照)。
2. **エッジケース#8のフロントエンド専用テスト不在**: `frontend/tests/EquipmentForm.test.tsx`を新規作成し、修正済みフィールドのエラー表示解除ロジックを専用コンポーネントテストとして検証した(4-d参照)。

追加試験を含めた最終結果: **backend 81件 + frontend 15件 = 計96件、全パス**(初版92件から+4件)。既存試験結果への影響・回帰は無し。詳細は下記2.・4.・6.・7.の更新箇所を参照。

---

## 0-2. 追記(2026-08-26): category_id実在チェック追加分の試験(結合テスト・総合テスト再実施)

総括からの依頼により、2026-08-24のTDDサイクル(コミット`44851bc`、functional.md「カテゴリ: 登録済みカテゴリマスタの値から選択」定義に基づく`category_id`実在チェック追加、docs/decision-log.md 2026-08-24・docs/qa_log.md Q011/Q012・docs/tdd_log.md参照)を反映し、結合テスト(backend/tests/integration)と総合テスト(backend全層+frontend)を再実行した。結果は以下のとおり。

- 結合テスト(`pytest tests/integration -q`): **17 passed**(初版時点と同数、category_id実在チェックはunit層のみの変更のためintegration層に増減なし)。
- 総合テスト(`pytest tests/unit tests/contract tests/integration -q`): **82 passed**(unit 27→28件に増加、既存81件から+1件)。
- frontend(`npx vitest run`): **15 passed (6 files)**(変更なし)。
- 新規追加試験項目は下記TC-US1-05を参照。既存81件+frontend15件への回帰は無し。

---

## 1. 試験方針

1. spec.md 各ユーザーストーリー(US1〜US6)の受入シナリオを正常系・異常系の試験項目に変換した。
2. tasks.md T001〜T073 で実装済みの自動テスト(pytest: unit/contract/integration、Vitest)を実行し、結果を記録した。
3. 実装レビューで指摘・対応済みの以下2点を必須観点として追加試験した。
   - a. `contracts/equipment-lending-api.md` セクション4(返却API)の404/409記載と実際のAPI応答(A案・FR-010二重ガードに基づく409統一)の整合性
   - b. `lending_service.py`・`equipment_service.py` の `threading.Lock` によるTOCTOU対策が、同時並行リクエスト下で実際に機能するか(新規追加テスト)
4. US4-AC3(返却時システムエラー)は対応要否がユーザー判断待ちの申し送り事項であるため、合否を左右する必須修正事項としては扱わず、試験観点からの見え方を「6. 残課題・懸念事項」にまとめた。
5. 自動実行できないフロントエンドの一部挙動(エッジケース#8の再検証クリア等)は、ソースコード突き合わせによる机上確認とし、その旨を明記した。

---

## 2. 自動テスト実行結果サマリ

| 対象 | コマンド | 結果 |
|---|---|---|
| backend unit | `pytest tests/unit` | **27 passed** |
| backend contract | `pytest tests/contract` | **37 passed** |
| backend integration(新規TOCTOU試験3件+返却側二重ガード対称テスト1件を含む) | `pytest tests/integration` | **17 passed** |
| frontend | `vitest run` | **15 passed (6 files)** |

- backend合計: **81/81 passed**、frontend合計: **15/15 passed**。既存実装(T001〜T073済み分)の回帰は無し。実測コマンド: `.venv\Scripts\python -m pytest tests/unit tests/contract tests/integration -q` → `81 passed`、`node node_modules/vitest/vitest.mjs run` → `Test Files 6 passed (6)` / `Tests 15 passed (15)`。
- 新規追加(初版): `backend/tests/integration/test_concurrent_race_conditions.py`(3件、後述4-b参照)。
- **新規追加(2026-08-21追記分)**: `backend/tests/integration/test_lending_double_guard.py`への返却側二重ガード対称テスト1件(後述4-c参照)、`frontend/tests/EquipmentForm.test.tsx`新規3件(後述4-d参照)。合計 **+4件**(backend +1、frontend +3)。

---

## 3. ユーザーストーリー別試験項目

凡例: 実施方法 = 自動(pytest/vitest実行) / 机上(コード突き合わせ確認)。結果 = 合格 / 不合格 / 要確認。

### US1 - 備品を登録する (P1)

| 試験ID | 対象 | 前提条件 | 手順 | 期待結果 | 実施方法 | 結果 |
|---|---|---|---|---|---|---|
| TC-US1-01 | AC1/FR-001,002 | カテゴリ`cat-pc`登録済み | 管理者が全項目を入力し`POST /api/equipment` | 201、`status=available`で登録 | 自動(test_register_success_returns_201_with_available_status) | 合格 |
| TC-US1-02 | AC2/FR-001,013 | 管理番号`PC-0001`登録済み | 同一管理番号で再登録 | 400、「この管理番号は既に使用されています」、既存データ不変 | 自動(test_register_duplicate_management_number_returns_400) | 合格 |
| TC-US1-03 | AC3/FR-004a | - | `dept_manager`ヘッダで登録要求 | 403 | 自動(test_register_as_dept_manager_returns_403) | 合格 |
| TC-US1-04 | FR-004a周辺 | - | ロールヘッダ無し/不正値で登録要求 | 401 | 自動(test_register_without/with_invalid_role_header_returns_401) | 合格 |
| TC-US1-05 | 追加観点(functional.md FR-2/入力チェック定義表「カテゴリ:登録済みカテゴリマスタの値から選択」、2026-08-24追加。spec.mdのUS1受入シナリオには明記されていないfunctional.mdベースの振る舞い) | カテゴリ`cat-pc`のみ登録済み | 存在しない`category_id`(`cat-not-exists`)で`POST /api/equipment` | 400、「指定されたカテゴリが見つかりません」検出、既存データ不変 | 自動(test_register_unknown_category_id_raises, unit層) | 合格(要確認注記あり→6.参照) |

### US2 - 備品を貸し出す (P1)

| 試験ID | 対象 | 前提条件 | 手順 | 期待結果 | 実施方法 | 結果 |
|---|---|---|---|---|---|---|
| TC-US2-01 | AC1/FR-005,006 | 備品が`available` | 貸与先・貸与日・返却予定日を入力し貸出登録 | 200、`status=lent`に更新 | 自動(test_lend_success_returns_200_and_updates_status) | 合格 |
| TC-US2-02 | AC2/FR-007 | 備品が`lent` | 同一備品へ再度貸出登録 | 409、在庫状態不変 | 自動(test_lend_already_lent_returns_409) | 合格 |
| TC-US2-03 | AC3/FR-014 | - | `return_due_date < lending_date`で貸出登録 | 400、「返却予定日は貸与日以降の日付を入力してください」 | 自動(test_lend_return_due_date_before_lending_date_returns_400) | 合格 |
| TC-US2-04 | AC4/FR-004a | - | `dept_manager`で貸出登録要求 | 403 | 自動(test_lend_as_dept_manager_returns_403) | 合格 |
| TC-US2-05 | エッジケース#3 | - | 存在しない`equipmentId`で貸出登録 | 404 | 自動(test_lend_nonexistent_equipment_returns_404) | 合格 |

### US3 - 入力値の妥当性を検証する(入力チェック) (P1)

| 試験ID | 対象 | 手順 | 期待結果 | 実施方法 | 結果 |
|---|---|---|---|---|---|
| TC-US3-01 | AC1 管理番号未入力 | 管理番号なしで登録 | 「管理番号を入力してください」検出、未登録 | 自動(test_register_missing_required_fields_returns_400 他) | 合格 |
| TC-US3-02 | AC2 管理番号重複 | 重複管理番号で登録 | 「この管理番号は既に使用されています」検出 | 自動(test_register_duplicate_management_number_returns_400) | 合格 |
| TC-US3-03 | AC3 備品名未入力 | 備品名なしで登録 | 「備品名を入力してください」検出 | 自動(test_register_missing_required_fields_returns_400) | 合格 |
| TC-US3-04 | AC4 備品名51文字以上 | 51文字の備品名で登録 | 形式エラー検出 | 自動(test_register_name_too_long_and_non_positive_price_returns_both_errors) | 合格 |
| TC-US3-05 | AC5 返却予定日<貸与日 | 貸出登録時に逆転日付 | 検出、貸出登録不可 | 自動(test_lend_return_due_date_before_lending_date_returns_400) | 合格 |
| TC-US3-06 | AC6 カテゴリ未選択 | カテゴリなしで登録 | 「カテゴリを選択してください」検出 | 自動(test_register_missing_category_and_invalid_purchase_date_returns_both_errors) | 合格 |
| TC-US3-07 | AC7 金額未入力 | 金額なしで登録 | 「金額を入力してください」検出 | 自動(test_register_missing_required_fields_returns_400) | 合格 |
| TC-US3-08 | AC8 金額0以下 | 金額0または負数で登録 | 形式エラー検出(必須エラーと別メッセージ) | 自動(test_register_zero_price_reports_format_message_not_required_message) | 合格 |
| TC-US3-09 | AC9 購入日未入力 | 購入日なしで登録 | 「購入日を入力してください」検出 | 自動(test_register_missing_required_fields_returns_400) | 合格 |

### US4 - エラー内容を利用者にわかりやすく表示する(エラー表示) (P1)

| 試験ID | 対象 | 手順 | 期待結果 | 実施方法 | 結果 |
|---|---|---|---|---|---|
| TC-US4-01 | AC1/FR-016,017 | 入力チェック違反で登録・貸出・返却を試行 | エラーメッセージ表示、対象データ・在庫状態が変化しない | 自動(各validation系テスト) | 合格 |
| TC-US4-02 | AC2/FR-017例外条項 | 貸出中、EqStore書き込み失敗/LendStore書き込み失敗の2パターンを注入 | (1)失敗時は状態`lent`にならず記録も作成されない (2)EqStore成功後にLendStore失敗した場合は500、かつ再貸出試行はEqStore状態確認で409拒否され二重貸出なし | 自動(test_lending_error_integrity.py 2件) | 合格 |
| TC-US4-03 | AC3/FR-016シナリオ3 | 返却中、EqStore書き込み失敗/LendStore書き込み失敗の2パターンを注入 | (1)失敗時は状態`available`にならず返却日も記録されない (2)EqStore成功後にLendStore失敗した場合は500、かつ再貸出試行は二重ガードで409拒否 | 自動(test_return_error_integrity.py 2件) | **合格(ただし要確認あり→6.参照)** |
| TC-US4-04 | AC4/FR-018 | 管理番号未入力+備品名未入力など複数違反を同時発生させ登録 | 検出された全エラーが一度に返る | 自動(test_multiple_errors_display.py, test_register_all_required_fields_missing_returns_all_errors_at_once) | 合格 |
| TC-US4-05 | エッジケース#8 | エラー表示中に該当項目を修正して再送信 | 修正済み項目のエラー表示は解除され、未修正分のみ残る | 自動(サーバー側: test_fixing_one_field_and_resubmitting_reports_only_remaining_errors) + 机上(フロントエンド: `EquipmentForm.tsx`のtouched項目クリアロジックをソースで確認、専用コンポーネントテストは無し) | **合格(机上確認部分は2026-08-21追記のTC-US4-05aで自動検証済み、4-d参照)** |

### US5 - 備品を返却する (P2)

| 試験ID | 対象 | 手順 | 期待結果 | 実施方法 | 結果 |
|---|---|---|---|---|---|
| TC-US5-01 | AC1/FR-008,009 | 備品が`lent`、返却日を入力し返却 | 200、`status=available`に更新 | 自動(test_return_success_returns_200_and_updates_status) | 合格 |
| TC-US5-02 | AC2/FR-010 | 備品が`available`(未貸出) | 返却操作を試行 | 409 | 自動(test_return_not_lent_equipment_returns_409) | 合格 |
| TC-US5-03 | AC3/FR-021 | 貸与日より前の返却日を入力 | 400、「返却日は貸与日以降の日付を入力してください」 | 自動(test_return_date_before_lending_date_returns_400) | 合格 |
| TC-US5-04 | AC4/FR-004a | `dept_manager`で返却操作 | 403 | 自動(test_return_as_dept_manager_returns_403) | 合格 |
| TC-US5-05 | エッジケース#3 | 存在しない`equipmentId`で返却 | 404 | 自動(test_return_nonexistent_equipment_returns_404) | 合格 |

### US6 - 備品一覧を確認する (P2)

| 試験ID | 対象 | 手順 | 期待結果 | 実施方法 | 結果 |
|---|---|---|---|---|---|
| TC-US6-01 | AC1/FR-003 | 備品複数件登録済み | `admin`または`dept_manager`で一覧取得 | 200、管理番号・備品名・状態・カテゴリ・貸与先を含む | 自動(test_list_success_returns_200_with_items_and_total, test_list_as_dept_manager_returns_200) | 合格 |
| TC-US6-02 | AC2/FR-004 | - | ロールヘッダ無し/不正値で一覧取得 | 401(一般社員相当は401で拒否) | 自動(test_list_without/with_invalid_role_header_returns_401) | 合格 |
| TC-US6-03 | SC-004 | 1,000件シード投入 | 一覧取得の応答時間計測 | 3秒以内 | 自動(test_equipment_list_responds_within_3_seconds_for_1000_records) | 合格 |

---

## 4. 必須観点(実装レビュー指摘事項)の試験結果

### 4-a. contracts セクション4(返却API)の404/409記載とAPI応答の整合性

**試験ID**: TC-CONTRACT-04

**手順**:
1. `contracts/equipment-lending-api.md` セクション4の記載を確認: 「409 Conflict: 対象備品が`status=lent`ではない場合、または`status=lent`であってもLendStore側に対応する未返却の貸与記録が存在しない場合(FR-010、EqStore/LendStore二重ガードによる不整合検知。在庫状態は変更されない)」
2. 実装(`lending_service.py::return_equipment`)を確認: `status != LENT`時、および`status == LENT`でも`find_unreturned_by_equipment_id`がNoneの場合の両方で`ConflictError`(409)を送出
3. `test_equipment_return.py::test_return_not_lent_equipment_returns_409` と `test_lending_double_guard.py::test_lend_blocked_by_lendstore_unreturned_record_when_eqstore_shows_available`(貸出側の対称ケース)、および`test_return_error_integrity.py`の不整合系アサーションで実際の409応答を確認

**結果**: **合格**。ドキュメント記載(A案・FR-010二重ガードに基づく409統一)と実装・自動テストの応答が一致していることを確認した。なお、返却側で「EqStore側は`lent`だがLendStore側に未返却記録が無い」不整合ケース単体を直接データ投入して409になることを検証する専用テスト(貸出側`test_lending_double_guard.py`の対称テスト)は現状backend/tests配下に見当たらなかった。ロジック(`lending_service.py`の`record is None`分岐)自体は実装済みで、`test_lending_service_return.py::test_return_double_guard_detects_missing_unreturned_record_even_if_equipment_status_lent`(unit test)で同等の検証は行われているため実害はないが、integration層での網羅性の観点では軽微な非対称性がある(6.に記載)。

> **【2026-08-21追記・解消済み】** 上記で指摘した非対称性は、下記4-cの追加試験により解消した。

### 4-b. threading.Lockによる TOCTOU対策の同時実行検証(新規追加)

**試験ID**: TC-LOCK-01, TC-LOCK-02, TC-LOCK-03

**前提条件**: 既存の`test_lending_double_guard.py`は「不整合データを直接投入した後の単発リクエスト」を検証するのみで、実際の同時多重リクエスト(スレッド競合)を検証するテストが存在しなかったため、新規ファイル`backend/tests/integration/test_concurrent_race_conditions.py`を追加した。

**手順(共通)**: `ThreadPoolExecutor`で同一対象への同時リクエストを10件発行する。ロック内部の書き込み処理(`EquipmentRepository.update`/`create`)に0.05秒の遅延を注入し、複数スレッドが確実にロック取得を競合するタイミングを作った上で検証した。

| 試験ID | シナリオ | 期待結果 | 実施結果 |
|---|---|---|---|
| TC-LOCK-01 | 同一備品への貸出登録を10並列発行 | 成功(200)は1件のみ、残り9件は409。未返却の貸与記録は1件のみ | **合格** |
| TC-LOCK-02 | 貸与中の同一備品への返却を10並列発行 | 成功(200)は1件のみ、残り9件は409。返却済み記録は1件のみ | **合格** |
| TC-LOCK-03 | 同一管理番号での備品登録を10並列発行 | 成功(201)は1件のみ、残り9件は400(管理番号重複)。登録された備品は1件のみ | **合格** |

**結論**: `threading.Lock`による「チェック→書き込み」区間の排他制御は、実際の並行リクエスト下でも二重貸出・二重返却・管理番号重複登録を防止できていることを確認した。

### 4-c. 返却側二重ガードの対称テスト追加(2026-08-21追記・6.の残課題(2)への対応)

**試験ID**: TC-CONTRACT-04a

**背景**: 4-aで記載したとおり、貸出側は`test_lending_double_guard.py::test_lend_blocked_by_lendstore_unreturned_record_when_eqstore_shows_available`で「不整合データを直接投入→APIリクエスト→409確認」というintegration層のテストが存在したが、返却側の対称ケース(EqStore側は`lent`に更新済みだがLendStore側に対応する未返却の貸与記録が存在しない不整合を、API経由で返却操作して409になることを確認するテスト)が存在しなかった。ユーザー決裁により追加試験を実施した。

**追加したテスト**: `backend/tests/integration/test_lending_double_guard.py::test_return_blocked_by_lendstore_missing_record_when_eqstore_shows_lent`

**手順**:
1. 備品を登録し、`EquipmentRepository`を直接操作して備品状態を`lent`に更新する(対応する貸与記録は作成しない、貸出処理中の障害を模擬した不整合データ)。
2. 当該備品に対して返却API(`POST /api/equipment/{equipmentId}/return`)を呼び出す。
3. 応答が409であること、備品状態が`lent`のまま変更されないこと、`LendingRepository.list_all()`が空のまま(貸与記録が新規作成されない)ことを確認する。

| 試験ID | シナリオ | 期待結果 | 実施結果 |
|---|---|---|---|
| TC-CONTRACT-04a | EqStore=`lent`・LendStore側に対応する未返却記録が無い不整合状態への返却操作(API経由) | 409、在庫状態は`lent`のまま変更されない、貸与記録も作成されない | **合格** |

**結論**: 貸出側`test_lending_double_guard.py`が持つ3ケース(貸出側2ケース+今回追加の返却側1ケース、いずれも同一ファイル内)により、EqStore/LendStore二重ガードの不整合検知が貸出・返却の両方向でintegration層のテストとして対称に網羅された。4-aで残していた軽微な非対称性(6.の残課題(2))は本テストの追加により解消した。

### 4-d. EquipmentForm.test.tsxの新規作成(2026-08-21追記・6.の残課題(3)への対応)

**試験ID**: TC-US4-05a

**背景**: TC-US4-05(エッジケース#8、エラー表示中の入力やり直し)は、サーバー側の再検証テストと`EquipmentForm.tsx`のソースコード突き合わせによる机上確認のみで、フロントエンドの専用コンポーネントテストが存在しなかった。ユーザー決裁により追加試験を実施した。

**追加したテスト**: `frontend/tests/EquipmentForm.test.tsx`(新規ファイル、3件)

| 試験ID | テストケース | 期待結果 | 実施結果 |
|---|---|---|---|
| TC-US4-05a-1 | APIエラー応答の複数フィールドエラーを初期表示する | `management_number`・`name`双方のエラーメッセージが(一覧表示+フィールド直下表示の計2箇所ずつ)表示される | **合格** |
| TC-US4-05a-2 | 修正したフィールドのエラー表示のみが解除される(spec.md エッジケース#8) | `management_number`欄に入力すると当該フィールドのエラー表示のみ解除され、未修正の`name`のエラー表示は残る | **合格** |
| TC-US4-05a-3 | 新しいerrorsが渡されるとeditedFieldsがリセットされ新エラーが表示される | 一度編集して解除された状態でも、再検証結果として新たなerrors(同一フィールドの別内容含む)が渡されれば改めて表示される | **合格** |

**結論**: `EquipmentForm.tsx`のフィールド単位エラー解除ロジック(spec.mdエッジケース#8対応)を専用コンポーネントテストとして自動検証できるようになった。TC-US4-05の机上確認部分(6.の残課題(3))は本テストの追加により解消した。

---

## 5. 全体エッジケース確認一覧(spec.md エッジケース表)

| # | 状況 | 確認結果 |
|---|---|---|
| 1 | 貸与中の備品を貸出登録 | 合格(TC-US2-02) |
| 2 | 貸与中でない備品を返却 | 合格(TC-US5-02) |
| 3 | 未登録の管理番号・存在しない備品IDでの操作 | 合格(TC-US2-05, TC-US5-05) |
| 4 | 重複する管理番号で登録 | 合格(TC-US1-02) |
| 5 | 返却日が貸与日より前 | 合格(TC-US5-03) |
| 6 | 複数の入力チェック違反が同時発生 | 合格(TC-US4-04) |
| 7 | 入力チェック通過後のシステムエラー(部分反映含む) | 合格(TC-US4-02, TC-US4-03。ただし6.の申し送り事項参照) |
| 8 | エラー表示中の入力やり直し | 合格・自動検証済み(TC-US4-05、フロントエンド部分は2026-08-21追記のTC-US4-05aで補完) |

---

## 6. 残課題・懸念事項(申し送り)

1. **US4-AC3(返却時システムエラー)とspec.md文言の非対称性【要確認・ユーザー判断待ち】**
   - spec.md US4-AC3の文言は「対象備品の在庫状態は『貸与可能』に更新されない(返却処理前の状態を維持する)」とのみ記載されており、US4-AC2(貸出側)にある「ただし、書き込み成功後に貸与記録側の書き込みが失敗する稀なケースでは、在庫状態が更新された状態でエラーとなる場合がある」という例外条項が明記されていない。
   - 一方、実装(`return_equipment`)およびT054のintegrationテスト(`test_return_error_integrity.py`)は、貸出側(AC2)と対称的に、EqStore書き込み成功後にLendStore書き込みが失敗した場合は在庫状態`available`のみ更新済みという部分反映を許容し、二重ガードで実害(二重貸出)のみを防止する設計になっている。
   - つまり、**実装・自動テストは合格するが、spec.md US4-AC3の字面だけを厳密に読むと「維持する」という記述と矛盾しうる**。design-decisions.md(2026-08-20)にも「US4-AC3は指示範囲外として意図的に未修正の申し送り事項」と記録されている。
   - 試験の立場としては、実害防止(二重貸出0件)という観点では合格と判定するが、spec.md文言とテスト内容がずれている点は、これ以上わたし個人の判断で「合格」と決めつけることはしない。総括(speckit.project-lead)・ユーザーの側で、spec.md US4-AC3にAC2と同様の例外条項を追記するか、現状の文言のまま据え置くかを決定していただきたい。

2. **返却側の二重ガードintegrationテストの非対称性【解消済み、2026-08-21追記】**
   - 貸出側は`test_lending_double_guard.py`で「不整合データを直接投入→APIリクエスト→409確認」というintegration層のテストがあるが、返却側の同等ケース(EqStore=lent、LendStore側に未返却記録なし、をAPI経由で確認するintegrationテスト)は見当たらなかった。
   - unit test(`test_lending_service_return.py`)ではロジックレベルで検証済みのため実害は無いが、integration層での網羅性を求めるならテスト追加が望ましい(任意)。
   - **【2026-08-21追記】** ユーザー決裁により`test_lending_double_guard.py::test_return_blocked_by_lendstore_missing_record_when_eqstore_shows_lent`を追加し、返却側のintegrationテストを貸出側と対称に整備した。合格。詳細は4-c参照。

3. **エッジケース#8のフロントエンド専用自動テスト不在【解消済み、2026-08-21追記】**
   - `EquipmentForm.tsx`のソースコード上、修正済みフィールドのエラー表示解除ロジック(spec.mdエッジケース#8対応)は実装されているが、これを直接検証する専用コンポーネントテスト(例: `EquipmentForm.test.tsx`)は存在しなかった。現状はサーバー側の再検証テスト(`test_fixing_one_field_and_resubmitting_reports_only_remaining_errors`)と机上確認で代替した。
   - **【2026-08-21追記】** ユーザー決裁により`frontend/tests/EquipmentForm.test.tsx`を新規作成(3件)し、専用コンポーネントテストとして自動検証できるようになった。合格。詳細は4-d参照。

4. **React Router Future Flag警告【実害なし】**
   - frontendテスト実行時に`v7_startTransition`/`v7_relativeSplatPath`のfuture flag警告が出力されるが、テスト結果自体には影響しない(単なる将来バージョン向け情報表示)。

5. **category_id実在チェック(TC-US1-05)のAPI(contract)層専用テスト不在【軽微・任意、2026-08-26追記】**
   - 2026-08-24のTDDサイクルで追加された`category_id`実在チェック(`EquipmentService.register()`)は、`backend/tests/unit/test_equipment_service_register.py::test_register_unknown_category_id_raises`でサービス層のロジックとして検証済みだが、`POST /api/equipment`をHTTP経由で叩き400応答・エラーメッセージを確認する専用のcontractテストは存在しない。
   - `ValidationException`→400変換の共通エラーハンドリングパイプライン(`error_handlers.validation_exception_handler`)は、既存の他フィールド(管理番号・備品名・金額・購入日等)の未入力/形式エラーで21件のミューテーションテスト検知済み(docs/decision-log.md 2026-08-24続き No.18)であり、`category_id`の実在チェックも同一の`FieldError`→例外→ハンドラ経路を通るため、実害としての未検証リスクは低いと判断する。ただし、これはわたし個人が現状のコードを読んだ上での推論であり、API層での直接的な自動アサーションが無いことも事実のため、「合格(要確認注記あり)」として記録する。総括・ユーザー側で専用contractテストの追加要否を判断していただきたい。

---

## 7. サマリ

- **実施件数(2026-08-21追記分含む最終値)**: 自動テスト 96件(backend 81件 + frontend 15件、うち新規追加計4件を含む: TOCTOU試験3件+返却側二重ガード対称テスト1件は初版時点で既に含まれており、今回の2026-08-21追記分はさらに+4件: 返却側二重ガード対称テスト1件+EquipmentForm.test.tsx 3件)。初版92件から計96件に増加。
- **合格**: 96/96(自動テスト全件)。既存テストへの回帰は無し。
- **不合格**: 0件
- **要確認(合否判定を保留し総括・ユーザーの意思決定を仰ぐ項目)**: 1件(US4-AC3とspec.md文言の非対称性、未対応のまま)
- **2026-08-21追記で解消した軽微任意事項**: 2件(返却側二重ガードintegrationテストの非対称性、4-c、エッジケース#8のフロントエンド専用テスト不在、4-d)

全ての試験項目において、実装は仕様・契約書(FR-007, FR-010, FR-016〜018, contracts section 3/4)と一致し、TOCTOUレース対策も同時実行下で機能することを確認した。2026-08-21追記の追加試験(返却側二重ガード対称テスト・EquipmentForm.test.tsx)により、初版で軽微な任意事項として残っていた2件はいずれも解消済み。US4-AC3の文言非対称性のみ、引き続き意思決定待ちの申し送り事項として残す。

---

## 8. 追記(2026-08-26): 結合テスト・総合テスト再実施(category_id実在チェック追加分反映)

**実施者**: 試験者(speckit.tester)
**きっかけ**: 総括からの依頼。直近の変更(2026-08-24 category_id実在チェック追加〈コミット`44851bc`〉、既存テストへのミューテーションテスト検証)を踏まえ、結合テストと総合テストを再実施した。

### 8-1. 結合テスト(backend/tests/integration)

- 実行コマンド: `.venv\Scripts\python -m pytest tests/integration -q`
- 結果: **17 passed**、不合格0件。category_id実在チェックはunit層の変更のためintegration層の件数増減は無し。既存の登録/貸出/返却フロー・二重ガード・TOCTOU同時実行・一覧アクセス制御・性能テストの全17件が回帰なく合格。

### 8-2. 総合テスト(backend全層 + frontend)

- backend実行コマンド: `.venv\Scripts\python -m pytest tests/unit tests/contract tests/integration -q`
- 結果: **82 passed**(unit 27→28件に増加、既存81件から+1件、内訳はTC-US1-05参照)、不合格0件。
- frontend実行コマンド: `npx vitest run`
- 結果: **15 passed (6 files)**、不合格0件。変更なし(category_id実在チェックはbackendのみの変更)。
- **backend + frontend 合計: 97件、全パス**(2026-08-21時点の96件から+1件)。
- spec.md US1〜US6の受入シナリオ・エッジケース8件・quickstart.mdの全シナリオ(シナリオ1〜5)について、上記自動テストおよび3.節の試験項目表(TC-US1-05追加分含む)で網羅していることを確認した。既存の試験項目・判定結果(セクション3〜7)からの書き換えは無く、本節はcategory_id実在チェック追加分の反映確認として追記する。

### 8-3. 懸念事項(新規)

- 上記「6. 残課題・懸念事項」5.に記載のとおり、`category_id`実在チェックのAPI(contract)層専用テストが無い点を軽微な任意事項として追加した。ブロッキングではない。
- それ以外に新規の不合格・回帰・懸念は検出されなかった。
