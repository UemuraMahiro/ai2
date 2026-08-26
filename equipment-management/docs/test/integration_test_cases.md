# 結合テストケース表(001-equipment-lending-core)

**作成日**: 2026-08-26
**作成者**: 試験者(speckit.tester)
**対象**: `backend/tests/integration`配下10ファイル・17件(IT-001〜IT-017)
**実施結果の根拠**: 2026-08-26再実施分。実行コマンド `.venv\Scripts\python -m pytest tests/integration -q` → **17 passed**(不合格0件)。詳細は[test-evidence-2026-08-21.md](../../specs/001-equipment-lending-core/test-evidence-2026-08-21.md) セクション8-1を参照。

---

| ケースID | シナリオ | 前提条件 | 操作 | 期待結果 | 対応テストコード | 実施結果 |
|---|---|---|---|---|---|---|
| IT-001 | 同一備品への貸出登録を10並列発行してもTOCTOUレースで二重貸出が発生しない | 備品登録済み(`available`) | `ThreadPoolExecutor`で貸出APIを10並列発行(`EquipmentRepository.update`に0.05秒の遅延を注入) | 成功(200)は1件のみ、残り9件は409。未返却の貸与記録は1件のみ | `test_concurrent_race_conditions.py::test_concurrent_lending_requests_prevent_double_lending` | 合格 |
| IT-002 | 貸与中の同一備品への返却を10並列発行しても二重返却が発生しない | 備品登録済み・貸出済み(`lent`) | 返却APIを10並列発行(`EquipmentRepository.update`に遅延注入) | 成功(200)は1件のみ、残り9件は409。返却済み記録は1件のみ | `test_concurrent_race_conditions.py::test_concurrent_return_requests_prevent_double_return` | 合格 |
| IT-003 | 同一管理番号での備品登録を10並列発行しても重複登録が発生しない | - | 登録APIを同一`management_number`で10並列発行(`EquipmentRepository.create`に遅延注入) | 成功(201)は1件のみ、残り9件は400。登録された備品は1件のみ | `test_concurrent_race_conditions.py::test_concurrent_registration_same_management_number_prevents_duplicate` | 合格 |
| IT-004 | 一覧表示にカテゴリ名・貸与先社員名が解決されて表示され、ロールヘッダ無し/不正値は401(quickstartシナリオ5、FR-003/FR-004) | 備品登録済み・貸出済み | `admin`/`dept_manager`で一覧取得→ロールヘッダ無し/不正値`"guest"`で取得 | `admin`/`dept_manager`は200で管理番号・備品名・状態・カテゴリ名・貸与先(社員番号・社員名)を含む。ヘッダ無し/不正値は401 | `test_equipment_list_access.py::test_scenario5_list_shows_details_and_enforces_role_header` | 合格 |
| IT-005 | 1,000件シードデータでの一覧取得が3秒以内に完了する(SC-004) | 備品1,000件をシード投入(5件に1件は`lent`) | 一覧取得API(`page_size=1000`)を呼び出し応答時間を計測 | 200、`total=1000`、`items`が1000件、応答時間3秒以内 | `test_equipment_list_performance.py::test_equipment_list_responds_within_3_seconds_for_1000_records` | 合格 |
| IT-006 | 備品登録→重複登録エラー→dept_manager権限エラー(quickstartシナリオ1、US1) | - | 登録→同一管理番号で再登録→別管理番号で登録→dept_managerで登録 | 1回目201かつ`status=available`、2回目400(重複)、3回目201(別ID)、4回目403 | `test_equipment_registration_flow.py::test_scenario1_register_then_duplicate_then_forbidden` | 合格 |
| IT-007 | EqStore=lent・LendStoreに対応する貸与記録が無い不整合状態への貸出操作(二重ガード、T048a) | 備品のEqStore側のみ`lent`に直接更新 | 貸出API呼び出し | 409。状態は`lent`のまま、貸与記録は作成されない | `test_lending_double_guard.py::test_lend_blocked_by_eqstore_status_when_lentstore_shows_available` | 合格 |
| IT-008 | EqStore=available・LendStoreに未返却記録が残る不整合状態への貸出操作(二重ガード、T048a) | LendStore側にのみ未返却の貸与記録を直接投入 | 貸出API呼び出し | 409。状態は`available`のまま、既存の不整合記録も変更されない | `test_lending_double_guard.py::test_lend_blocked_by_lendstore_unreturned_record_when_eqstore_shows_available` | 合格 |
| IT-009 | EqStore=lent・LendStoreに対応する未返却記録が無い不整合状態への返却操作(二重ガード、2026-08-21追加) | 備品のEqStore側のみ`lent`に直接更新 | 返却API呼び出し | 409。状態は`lent`のまま、貸与記録は作成されない | `test_lending_double_guard.py::test_return_blocked_by_lendstore_missing_record_when_eqstore_shows_lent` | 合格 |
| IT-010 | 貸出処理中、EqStore書き込み失敗時は状態が変更されない(FR-016シナリオ2、FR-017、T048) | 備品登録済み(`available`) | `EquipmentRepository.update`に例外を注入し貸出API呼び出し | 500。状態は`available`のまま、貸与記録は作成されない | `test_lending_error_integrity.py::test_equipment_write_failure_keeps_status_available_and_creates_no_record` | 合格 |
| IT-011 | 貸出処理中、EqStore成功後LendStore書き込み失敗時は500かつ再貸出試行はEqStore状態確認で409拒否(FR-017例外条項、T048) | 備品登録済み(`available`) | `LendingRepository.create`に例外を注入し貸出API呼び出し→同一備品へ再度貸出API呼び出し | 1回目500(状態は`lent`のみ更新済みで貸与記録は無し)、2回目409(二重貸出には至らない) | `test_lending_error_integrity.py::test_lending_record_write_failure_after_equipment_updated_returns_500_and_guards_against_double_lending` | 合格 |
| IT-012 | 貸出成功→重複貸出エラー→返却予定日逆転エラー→dept_manager権限エラー(quickstartシナリオ2、US2) | 備品登録済み(`available`) | 貸出→同一備品へ再貸出→別備品へ`return_due_date<lending_date`で貸出→dept_managerで貸出→adminで再貸出 | 1回目200、2回目409、3回目400(`field=return_due_date`)、4回目403、5回目200 | `test_lending_flow.py::test_scenario2_lend_then_conflict_then_validation_then_forbidden` | 合格 |
| IT-013 | 複数の入力チェック違反が同時発生した登録操作で全エラーが一度に返る(FR-018、エッジケース#6) | - | `management_number`/`name`未入力かつ`price=0`で登録 | 400、`errors`のフィールドが`{management_number, name, price}`の3件。登録前状態(一覧が空)は変更されない | `test_multiple_errors_display.py::test_multiple_validation_errors_are_returned_together_and_no_data_is_written` | 合格 |
| IT-014 | エラー表示中の入力やり直しで修正済み項目のエラーのみ解除される(エッジケース#8) | - | 1回目: `management_number`/`name`未入力で登録→2回目: `management_number`のみ修正して再登録 | 1回目400(`errors`=`{management_number,name}`)、2回目400(`errors`=`{name}`のみ)。登録前状態は変更されない | `test_multiple_errors_display.py::test_fixing_one_field_and_resubmitting_reports_only_remaining_errors` | 合格 |
| IT-015 | 返却処理中、EqStore書き込み失敗時は状態が変更されない(FR-016シナリオ3、FR-017、T054) | 備品登録済み・貸出済み(`lent`) | `EquipmentRepository.update`に例外を注入し返却API呼び出し | 500。状態は`lent`のまま、貸与記録の`return_date`も未設定のまま | `test_return_error_integrity.py::test_equipment_write_failure_keeps_status_lent_and_leaves_record_unreturned` | 合格 |
| IT-016 | 返却処理中、EqStore成功後LendStore書き込み失敗時は500かつ再貸出試行は二重ガードで409拒否(FR-017例外条項、T054) | 備品登録済み・貸出済み(`lent`) | `LendingRepository.update`に例外を注入し返却API呼び出し→同一備品へ貸出API呼び出し | 1回目500(状態は`available`のみ更新済みで貸与記録は未返却のまま残存)、2回目409(二重貸出には至らない) | `test_return_error_integrity.py::test_lending_record_write_failure_after_equipment_updated_returns_500_and_guards_against_double_lending` | 合格 |
| IT-017 | 返却成功→非貸与状態への返却エラー→返却日逆転エラー→dept_manager権限エラー(quickstartシナリオ4、US5) | 備品登録済み・貸出済み(`lent`) | 返却→同一備品へ再度返却→別備品へ`return_date<lending_date`で返却→dept_managerで返却→adminで再返却 | 1回目200、2回目409、3回目400(`field=return_date`)、4回目403、5回目200 | `test_return_flow.py::test_scenario4_return_then_conflict_then_validation_then_forbidden` | 合格 |

---

## サマリ

- **実施件数**: 17件(IT-001〜IT-017)
- **合格**: 17/17
- **不合格**: 0件
- category_id実在チェック追加(2026-08-24)はunit層のみの変更であり、本表(integration層)の件数・内容に増減は無い(初版〈2026-08-21〉時点と同一の17件)。
- 詳細な懸念事項・要確認事項は本表では扱わない。[test-evidence-2026-08-21.md](../../specs/001-equipment-lending-core/test-evidence-2026-08-21.md) を正とする。
