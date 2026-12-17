# 単体試験資料の移動先

ステータス: 試験資料はdocs/tests/unitへ移動済み。資料同期ガードと証跡検証の15件は変更後の正式実行待ち（用語をフロントエンド／バックエンドに統一）
最終更新: 2026-12-16

試験項目・CSV・手順・結果の扱いは[単体試験資料の索引](../../../docs/tests/unit/README.md)、実行方法と経緯は[引継ぎ資料](../../../docs/tests/unit/handoff.md)を参照する。本フォルダーにはフロントエンド単体試験のコードを置き、資料本文は重複管理しない。

回線/ルーター一覧の列ラベル・値・ID遷移確認は `list-display.test.cjs` のUT-LD-001/002。要件どおり固定種別の「種別」列を含めず、リソースID/名称/設置場所/プラン名または機種名の4列を照合する。要求URLの`resource_type`全値が`['line']`または`['router']`と一致することも検証する。F4詳細表示UT-RV-001〜003は `resource-detail-display.test.cjs` で現在属性・関連オーダー表示と遷移を確認する。5ケースの2026-10-30の[55件成功](../../../docs/tests/unit/run-20261030-1535-review-findings-frontend.tap)は限定実行で、その後の共通ヘルパー変更で未実行へ戻した。11/02の正式再実行結果は[同期記録](../../../docs/tests/unit/handoff.md#unit-legacy-rerun-sync)を参照する。実ブラウザー/API接続は検証していない。

2026-10-30の単体試験レビュー指摘A〜E対応で次を追加・変更した（当時は未実行。[引継ぎ](../../../docs/tests/unit/handoff.md#unit-review-a-e-rework)）。その後の実行・結果同期は単体試験資料を参照する。

- `dashboard-activity-display.test.cjs`：F5ダッシュボードUT-DV-001/002、F6操作履歴UT-AV-001/002の表示ラベル/値。
- `order-display.test.cjs`：F1申込一覧・詳細UT-OV-001〜005。製品の `main.ts` を読み込み、CSS importは `load-source.cjs` の第3引数で空オブジェクトへ差し替える。
- `form.test.cjs`：UT-FF-027〜032の確認画面を順序込みで比較。変更（UT-FF-029/030）は比較表の表題・列見出しも照合。
- `doc-consistency.test.cjs`：資料同期ガードUT-DC-001〜009。MD/CSV、旧PASS、状態形式、結果の双方向同期、旧正式結果の変更後流用を照合する。11/04の証跡分離後は全9件が未実行。
- `doc-guard-evidence.test.cjs`：入力ハッシュ、コード依存との分離、旧状態からの過剰継承、TAPと限定確認を検証するUT-DE-001〜006。6件とも未実行。
- `doc-guard-evidence.cjs` / `doc-guard-run.cjs`：ガード入力のスナップショットと、正式実行・同期後の限定確認・証跡照合を扱う試験用コード。手順と未完了事項は[証跡分離の引継ぎ](../../../docs/tests/unit/handoff.md#unit-doc-evidence-separation)を参照する。
