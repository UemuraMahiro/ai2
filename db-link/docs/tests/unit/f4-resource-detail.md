# 単体試験項目：F4 リソース詳細

ステータス: 既存6項目は11/02 09:28正式再実行で成功（結果同期済み）。追加・改番したF4表示5ケースも09:28正式実行で成功
最終更新: 2026-11-02

[機能別索引](./README.md) ／ [共通の読み方・データ定義](./guide.md) ／ [この機能のCSV](./f4-resource-detail.csv)

対象：関連申込の完全一致・ページ・詳細応答。本書に正本として置く項目は6件。指定11列・試験項目番号を維持する。

レビュー指摘対応後の現行ケースは[引継ぎ](./handoff.md#2026-10-30レビュー指摘3件の試験補強)を参照する。F4一覧ケースはUT-LD-001/002、詳細表示ケースはUT-RV-001〜003とし、F5/F6のUT-FD-001/002とは番号を分離した。13:56の旧IDログは履歴として保持する。[15:36 frontend TAP](./run-20261030-1535-review-findings-frontend.tap)では5ケースIDすべて成功したが、レビュー内の限定実行（正式区分なしの旧形式記録）であり、その後に両テストが使う共通ヘルパー `load-source.cjs` を変更したため、現行コードの結果としては扱わない（2026-10-30再レビュー指摘1）。その後、[レビュー指摘A〜E対応](./handoff.md#unit-review-a-e-rework)の正式再実行（2026-10-30 16:55、[実行状態](./run-20261030-1655-rework-formal-state.json)・[frontend TAP](./run-20261030-1655-rework-formal-frontend.tap)）で5ケースとも成功し、結果を同期した。新規表示ケースは既存6項目表・CSV・467項目の資料数へ加算しない。

図解は[共通手順図](./images/unit-test-flow.svg)を参照する。各表は自動テスト内の操作であり、製品画面の手動操作ではない。

## 併せて確認する共通処理

- [ページ指定の形式](./common.md#ut-qp)
- [ページ切出し](./common.md#ut-pg)
- [申込モデルの有効値](./common.md#ut-mv)
- [申込モデルの不正値](./common.md#ut-mi)
- [ID長の境界](./common.md#ut-id)
- [保存形式の整合性](./common.md#ut-ev)
- [初期申込生成](./common.md#ut-sd)
- [初期台帳生成](./common.md#ut-si)
- [申込詳細・日時表示](./common.md#ut-fo)
- [要求管理・通信エラー・打切り](./common.md#ut-ap)

<a id="追加表示テスト"></a>

## 追加表示テスト

次のケースはレビュー指摘への対応として追加した偽DOM単体テストであり、既存6項目の資料正本・CSV・467項目の総数には加算しない。15:36の限定実行は根拠にせず、共通ヘルパー変更後の16:55正式実行で5ケースとも成功した。

| ケースID | 条件・入力 | assert/合格条件 | 対応テスト |
|---|---|---|---|
| UT-LD-001 | 回線一覧に架空のID・名称・場所・プランを設定 | 4列それぞれのラベル/値、IDリンクhref、詳細画面遷移先を個別照合。固定種別列なし | [list-display.test.cjs](../../../frontend/tests/unit/list-display.test.cjs) — 成功 |
| UT-LD-002 | ルーター一覧に回線と異なる架空のID・名称・場所・機種を設定 | 4列それぞれのラベル/値、IDリンクhref、詳細画面遷移先を個別照合。固定種別列なし | [list-display.test.cjs](../../../frontend/tests/unit/list-display.test.cjs) — 成功 |
| UT-RV-001 | 回線詳細の現在属性と関連オーダー1件 | 「現在の管理情報」の全ラベル/値、関連オーダー各列の値、オーダーリンクと戻り先を照合 | [resource-detail-display.test.cjs](../../../frontend/tests/unit/resource-detail-display.test.cjs) — 成功 |
| UT-RV-002 | ルーター詳細の現在属性とルーター種別の関連オーダー1件 | 機器名/機種名を含む全ラベル/値、関連オーダー各列の値、オーダーリンクと戻り先を照合 | [resource-detail-display.test.cjs](../../../frontend/tests/unit/resource-detail-display.test.cjs) — 成功 |
| UT-RV-003 | 回線詳細で関連オーダー0件 | 空状態文言・関連オーダー表なし・現在属性の全ラベル/値を照合 | [resource-detail-display.test.cjs](../../../frontend/tests/unit/resource-detail-display.test.cjs) — 成功 |

ページング操作、実ブラウザー描画、実API接続はこの追加ケースの対象外。既存のF4バックエンド詳細取得・ページ境界ケースと、本表示assertを混同しない。

共通処理の項目は本書へ重複掲載せず、全体435件へ一度だけ計上する。参照は共有ロジックの確認であり、機能ごとの画面連携試験を実施済みとするものではない。

## バックエンド サービス

ソース: [unit_service_test.go](../../../backend/unit_service_test.go)。保存する試験は実データではなく一時ディレクトリを使用する。

### TestUnitResourceDetailExactMatchAndPaging

<a id="ut-rd"></a>

| 試験項目番号 | 正常系異常系準正常系 | 試験内容 | 試験データ（パターン） | 手順 | 権限 | その他条件 | 試験日 | 試験結果 | 問処番号 | 備考 |
|---|---|---|---|---|---|---|---|---|---|---|
| UT-RD-001 | 正常系 | 確認：完全一致・ページ補正<br>合格条件：total25/page2/5件<br>0021〜0025<br>現在名称original | [共通データ：サービス用台帳](./guide.md#data-service)<br>[共通データ：申込モデル](./guide.md#data-order)で回線変更・関連ID LINE-1・受付中の申込を25件生成する（申込ID ORDER-DEMO-0001〜0025）。さらにOTHER（関連ID LINE-10）とUNASSIGNED（回線新規・関連IDなし）を各1件追加する<br>取得対象ID=LINE-1、指定ページ999、表示件数20 | ①準備：LINE-1関連25件・LINE-10関連1件・未割当1件と台帳を設定する<br>②実行：指定ID・ページで台帳詳細s.resourceDetailを呼ぶ<br>③確認：現在属性・関連申込件数・順序・ページ番号・エラー・参照前後の値を合格条件と比較する | 対象外（認証・権限機能なし） | バックエンド共通 | 2026-11-02 | 成功 | — | 対応：[TestUnitResourceDetailExactMatchAndPaging](../../../backend/unit_service_test.go) |
| UT-RD-002 | 正常系 | 確認：関連申込なし<br>合格条件：total0/page1/items未設定ではない | [共通データ：サービス用台帳](./guide.md#data-service)<br>[共通データ：申込モデル](./guide.md#data-order)で回線変更・関連ID LINE-1・受付中の申込を25件生成する（申込ID ORDER-DEMO-0001〜0025）。さらにOTHER（関連ID LINE-10）とUNASSIGNED（回線新規・関連IDなし）を各1件追加する<br>取得対象ID=ROUTER-1、指定ページ999、表示件数20（このIDの関連申込は0件） | ①準備：LINE-1関連25件・LINE-10関連1件・未割当1件と台帳を設定する<br>②実行：指定ID・ページで台帳詳細s.resourceDetailを呼ぶ<br>③確認：現在属性・関連申込件数・順序・ページ番号・エラー・参照前後の値を合格条件と比較する | 対象外（認証・権限機能なし） | バックエンド共通 | 2026-11-02 | 成功 | — | 対応：[TestUnitResourceDetailExactMatchAndPaging](../../../backend/unit_service_test.go) |
| UT-RD-003 | 異常系 | 確認：台帳詳細対象なし<br>合格条件：RESOURCE_NOT_FOUND | [共通データ：サービス用台帳](./guide.md#data-service)<br>[共通データ：申込モデル](./guide.md#data-order)で回線変更・関連ID LINE-1・受付中の申込を25件生成する（申込ID ORDER-DEMO-0001〜0025）。さらにOTHER（関連ID LINE-10）とUNASSIGNED（回線新規・関連IDなし）を各1件追加する<br>取得対象ID=MISSING、指定ページ1、表示件数20（台帳に存在しないID） | ①準備：LINE-1関連25件・LINE-10関連1件・未割当1件と台帳を設定する<br>②実行：指定ID・ページで台帳詳細s.resourceDetailを呼ぶ<br>③確認：現在属性・関連申込件数・順序・ページ番号・エラー・参照前後の値を合格条件と比較する | 対象外（認証・権限機能なし） | バックエンド共通 | 2026-11-02 | 成功 | — | 対応：[TestUnitResourceDetailExactMatchAndPaging](../../../backend/unit_service_test.go) |
| UT-RD-004 | 正常系 | 確認：参照で変更しない<br>合格条件：メモリ内の申込・台帳・冪等性記録が実行前と同一 | [共通データ：サービス用台帳](./guide.md#data-service)<br>[共通データ：申込モデル](./guide.md#data-order)で回線変更・関連ID LINE-1・受付中の申込を25件生成する（申込ID ORDER-DEMO-0001〜0025）。さらにOTHER（関連ID LINE-10）とUNASSIGNED（回線新規・関連IDなし）を各1件追加する<br>上記のLINE-1・ROUTER-1・MISSINGの取得処理の前後で、申込・台帳・冪等性記録を含むメモリ全体を比較するため、最初のJSON値を保持する | ①準備：LINE-1関連25件・LINE-10関連1件・未割当1件と台帳を設定する<br>②実行：各詳細参照の前後で保存対象データをJSON化する<br>③確認：現在属性・関連申込件数・順序・ページ番号・エラー・参照前後の値を合格条件と比較する | 対象外（認証・権限機能なし） | バックエンド共通 | 2026-11-02 | 成功 | — | 対応：[TestUnitResourceDetailExactMatchAndPaging](../../../backend/unit_service_test.go) |

## フロント モデル

ソース: [model.test.cjs](../../../frontend/tests/unit/model.test.cjs)。以降の節見出しは `test()` の名前。

### F1/F2/F4/F6：ページ応答の不正値を空の成功結果として扱わない

FPのデータはテスト内で作る有効な空ページ応答から、記載フィールドだけ変更する。全異常行では不正応答を示す `INVALID_RESPONSE` 例外を期待する。3種類の応答検証関数それぞれに11不正パターンを渡す。サーバーへ接続して不正データを送受信する試験ではない。

元の親テストのうち、本書の配置対象だけを掲載する。他機能・共通処理へ移した項目は索引から参照する。親テスト自体は分割・変更していない。

<a id="ut-fp"></a>

| 試験項目番号 | 正常系異常系準正常系 | 試験内容 | 試験データ（パターン） | 手順 | 権限 | その他条件 | 試験日 | 試験結果 | 問処番号 | 備考 |
|---|---|---|---|---|---|---|---|---|---|---|
| UT-FP-037 | 異常系 | 確認：詳細内ページ不正<br>合格条件：不正応答を示すINVALID_RESPONSE例外が発生し、正常データを返さない | [共通データ：フロントの応答](./guide.md#data-front)<br>[共通データ：空ページ応答](./guide.md#data-page)<br>台帳詳細応答{resource:共通の回線台帳, orders:空ページ応答}を作り、orders.pageだけを数値0へ変更する | ①準備：実通信せず、テスト内で有効な空ページから指定フィールドだけ変更する<br>②実行：台帳詳細応答検証parseResourceDetailを呼ぶ<br>③確認：正常時の値一致、異常時の例外を合格条件と比較する | 対象外（認証・権限機能なし） | フロント共通 | 2026-11-02 | 成功 | — | 対応：[F1/F2/F4/F6：ページ応答の不正値を空の成功結果として扱わない](../../../frontend/tests/unit/model.test.cjs) |

### F4：現在の台帳属性と申込当時の属性を別々に解釈する

元の親テストのうち、本書の配置対象だけを掲載する。他機能・共通処理へ移した項目は索引から参照する。親テスト自体は分割・変更していない。

<a id="ut-fr"></a>

| 試験項目番号 | 正常系異常系準正常系 | 試験内容 | 試験データ（パターン） | 手順 | 権限 | その他条件 | 試験日 | 試験結果 | 問処番号 | 備考 |
|---|---|---|---|---|---|---|---|---|---|---|
| UT-FR-001 | 正常系 | 確認：台帳詳細構造読取<br>合格条件：parseResourceDetail入力同値 | [共通データ：フロントの応答](./guide.md#data-front)<br>台帳詳細応答を{resource:共通の回線台帳, orders:申込要約1件のページ応答}とする。台帳の名称currentと申込要約は別のデータとして用意する | ①準備：実通信せず、テスト内で指定種別の台帳・関連申込応答を用意する<br>②実行：台帳詳細応答検証parseResourceDetailを呼ぶ<br>③確認：正常時の値一致、異常時の例外を合格条件と比較する | 対象外（認証・権限機能なし） | フロント共通 | 2026-11-02 | 成功 | — | 対応：[F4：現在の台帳属性と申込当時の属性を別々に解釈する](../../../frontend/tests/unit/model.test.cjs) |
