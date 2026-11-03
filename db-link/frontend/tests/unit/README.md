# 単体試験資料の移動先

ステータス: 資料をdocs/tests/unitへ移動済み。追加テストと資料同期ガードUT-DC-001〜009は11/02 09:28に正式実行（UT-DC-006のみ同期前の検知で失敗、同期後確認待ち）
最終更新: 2026-11-02

試験項目・CSV・手順・結果の扱いは[単体試験資料の索引](../../../docs/tests/unit/README.md)、実行方法と経緯は[引継ぎ資料](../../../docs/tests/unit/handoff.md)を参照する。本フォルダーにはフロント単体試験のコードを置き、資料本文は重複管理しない。

回線/ルーター一覧の列ラベル・値・ID遷移確認は `list-display.test.cjs` のUT-LD-001/002。要件どおり固定種別の「種別」列を含めず、リソースID/名称/設置場所/プラン名または機種名の4列を照合する。要求URLの`resource_type`全値が`['line']`または`['router']`と一致することも検証する。F4詳細表示UT-RV-001〜003は `resource-detail-display.test.cjs` で現在属性・関連オーダー表示と遷移を確認する。5ケースは2026-10-30の指定6ファイル実行で全件成功（55件全件pass）したが、限定実行であり、その後 `load-source.cjs` を変更したため現在は未実行（正式再実行待ち）。[TAPログ](../../../docs/tests/unit/run-20261030-1535-review-findings-frontend.tap)。実ブラウザー/API接続は検証していない。

2026-10-30の単体試験レビュー指摘A〜E対応で次を追加・変更した（すべて未実行。[引継ぎ](../../../docs/tests/unit/handoff.md#unit-review-a-e-rework)）。

- `dashboard-activity-display.test.cjs`：F5ダッシュボードUT-DV-001/002、F6操作履歴UT-AV-001/002の表示ラベル/値。
- `order-display.test.cjs`：F1申込一覧・詳細UT-OV-001〜005。製品の `main.ts` を読み込み、CSS importは `load-source.cjs` の第3引数で空オブジェクトへ差し替える。
- `form.test.cjs`：UT-FF-027〜032の確認画面を順序込みで比較。変更（UT-FF-029/030）は比較表の表題・列見出しも照合。
- `doc-consistency.test.cjs`：資料同期ガードUT-DC-001〜009。`docs/tests/unit` の資料・状態ファイル・旧結果の凍結リストと、テストファイル・依存ファイルだけを読み、MD/CSV/全件CSV、旧PASS表記、状態ファイル形式（依存ファイルハッシュ含む）、状態→資料行と資料行→状態の双方向の結果同期を照合する。UT-DC-009（2026-10-30 17:0x追加、2026-11-02 09:28正式実行で成功）は、凍結リストで成功とする項目行の対応テスト・requireする共通ヘルパー・対象ソースを旧正式実行の状態ファイルの実行前ハッシュと照合し、変更後の成功を検知する（[引継ぎ](../../../docs/tests/unit/handoff.md#unit-legacy-stale-guard)）。
