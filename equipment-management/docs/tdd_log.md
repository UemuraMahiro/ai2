# TDD実施ログ

RED→GREEN→REFACTORの手順を実際に踏んで実装した変更を記録する(追記専用)。
T001〜T073(2026-08-21一括実装コミット`ee85763`)は本ログの対象外(実行時のRED確認証跡が無いため。詳細は[qa_log.md](qa_log.md) Q012、[decision-log.md](decision-log.md#2026-08-24続き-既存テストスイートbackend82件frontend15件の品質検証-ミューテーションテストによる網羅的な有効性確認)を参照)。

| No | タスクID | 失敗したテスト | REDの理由 | GREEN時の変更 | REFACTOR内容 |
|----|---|---|---|---|---|
| 1 | 対象外(tasks.md T001〜T073にIDなし。functional.md既存定義に基づく実装漏れ対応としてQ011のTDD演示で実施) | `test_register_unknown_category_id_raises`([test_equipment_service_register.py](../backend/tests/unit/test_equipment_service_register.py)) | `EquipmentService.register()`が`category_id`の非空チェックのみで、`CategoryRepository`に実在するIDかを検証していなかったため、未登録の`category_id`("cat-not-exists")を渡しても`ValidationException`が発生せず`DID NOT RAISE`で失敗した。 | `register()`の`category_id`必須チェックの内側に、`self._category_repository.get_by_id(category_id) is None`の場合`FieldError("category_id", "指定されたカテゴリが見つかりません")`を追加するチェックを追加。対象テスト含むbackend全82件(既存81件+新規1件)がpassし、既存機能への回帰なしを確認。([equipment_service.py](../backend/src/services/equipment_service.py)) | 追加箇所は既存の`if require(...): check(...)`パターン(name/price/purchase_dateと同型)に沿っており、重複や不整合が無いため追加のリファクタリングは不要と判断。 |

**関連**: 2026-08-24 / [decision-log.md](decision-log.md#2026-08-24-備品登録時のカテゴリ実在チェック追加tdd-redgreenrefactor) / [qa_log.md](qa_log.md) Q011
