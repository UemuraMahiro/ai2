# 単体試験の実行・引継ぎ

ステータス: UT-DC/UT-DE 15件の正式実行・結果同期済み。同期後確認・レビュー・PM完了承認待ち（用語をフロントエンド／バックエンドに統一）
最終更新: 2026-12-16

## 現在地と担当の受渡し

**次の担当は単体試験者です。** UT-DC-001〜009・UT-DE-001〜006は2026-11-04の正式実行で15件成功し、2026-12-16に項目表・入口・引継ぎへ結果を同期しました。試験者は同期後の限定確認と`--inspect`を行ってください。正式実行ログと手順は[証跡分離の実行記録](#unit-doc-evidence-separation)を参照してください。旧コードでの9件成功は別履歴です。

| 順 | 担当 | 作業・完了の根拠 |
|---|---|---|
| 1 | 単体試験者 | **完了:** 15件を正式実行し、固有TAP・`formal: true`の状態ファイル・環境・終了結果を記録 |
| 2 | 単体試験作成者 | **完了:** 正式証跡に基づきケース結果を項目表・索引・引継ぎへ同期 |
| 3 | 単体試験者 | **次:** 同期後に15件を限定確認し、`--inspect`で入力・コード・ケース・ログの一致を照合 |
| 4 | 単体試験レビュー者 | `/db-review` →「単体試験レビュー者」。網羅性・実効性を独立確認し、指摘を報告 |
| 5 | PM | レビュー完了後に単体試験工程の完了承認を判断。承認までは次工程へ進まない |

試験作成者はテストを実行せず、試験者は資料を編集せず、レビュー担当は作成者の代わりに恒久編集しません。過去のレビュー・実行結果は、その時点のケースとコードの記録として後続の現行結果と区別して保持します。

## 過去の実行・レビュー履歴

以下は各時点の証跡と経緯です。現行の次作業は上の「現在地と担当の受渡し」を正とします。2026-10-21にPMがF1〜F7の単体テスト作成着手を承認し、10/22・10/30・11/02に範囲別の正式実行を記録しました。既存項目のケース別結果、実行数、環境、限定レビューとの差は各履歴節とリンク先を参照してください。本資料は試験者からレビュー者への引継ぎであり、PMの工程完了承認ではありません。

## 2026-10-29：開発環境変更の実装引継ぎ

<a id="node20-unit-creation"></a>

### Node 20構成変更全体の単体試験作成

**現在地：UT-DC/UT-DE 15件の正式実行と結果同期は完了。次は試験者が同期後の限定確認と`--inspect`を行い、その後にレビュー・PM完了承認へ進む。** 11/02 09:28の業務結果同期は[履歴](#unit-legacy-rerun-sync)。資料同期ガードUT-DC-009の追加と既存202行の未実行戻しは[旧正式結果の流用防止](#unit-legacy-stale-guard)、16:55の同期は[正式実行結果の同期](#unit-rework-formal-sync)を参照（いずれも履歴）。以下のF4・UT-SI-001〜010の「未実行」「正式再実行待ち」は16:55実行前の履歴。F4の追加・改番ケース5件は15:36のレビュー内限定実行で成功したが、その後に共通ヘルパー `load-source.cjs` を変更したため「未実行」に戻し、正式再実行範囲に含めた（2026-10-30再レビュー指摘1）。13:18/13:22/13:56の旧F4一覧IDの記録は履歴として保持する。業務435項目の全体レビュー・単体工程完了承認は未完了。

<a id="business-unit-formal-sync"></a>

#### 2026-10-30 08:32以降：業務単体+フォーム追加分の正式実行結果同期

- 正本：[実行状態](./run-20261030-0832-business-1793316907920-state.json)、[バックエンドJSONL](./run-20261030-0832-business-1793316907920-backend.jsonl)、[フロントエンドTAP](./run-20261030-0832-business-1793316907920-frontend.tap)。試験者の報告と固有ログを根拠に、索引/本書/共通ガイド/進捗へ同期した。
- 実行日時：2026-10-30 08:35:10〜08:35:51 JST（stateはUTC記録）。Node v20.13.1／npm10.5.2／Go1.27.3／PowerShell5.1.26100.9444／Windows win32 x64・10.0.26300。
- バックエンドは結合試験同居の影響を避けるため、stateに記録された27親テストの完全一致正規表現を `-run` に渡し、`go test -count=1 -json -run '^(TestUnitOrderStateAndDetailValidation|...|TestDecodeCreateOrderRequestRequiresRequestShape)$' ./...` を実行。**親27成功・サブテスト込み143成功・fail/skip0・exit0。** 正確な全引数はstateの`backend.command`を正本とする。
- フロントエンドは `model/settings/api/form` の4ファイルを実行。**tests50／pass50／fail0／cancelled0／skipped0／todo0、exit0。** UT-FF-001〜032を全件照合した。
- formal stateに列挙された実行対象30ファイルは現在のSHA-256と一致し、changedFilesは空。これは資料ハッシュや一時ディレクトリ残存を示す記録ではない。依存取得・ビルド・実ブラウザー/API接続なし。環境単体32件・レビュー限定変異実行は今回範囲外。
- ログはGo27親/143、フロントエンド50（UT-FF-001〜032含む）の成功を示す。項目表の各IDから備考の対応テスト名を読み、Goは実行stateの`passedParents`/`allPassedNames`、フロントエンドはTAPのテスト名と照合した。下表に残り404行の全IDとログ上の合格テストを対応づける。各項目行には具体的な入力・合格条件が残り、備考から対応ソースへ追跡できる。照合の結果に基づき、正本Markdownと機能別8CSV・全件CSVの435行すべての試験日を2026-10-30へ同期した。項目行の結果はいずれもログ上成功。追加UT-FF-001〜032は既存435行へ加算しない。
- 作成者は今回の表示テストを追加したが、実行していない。今回の変更は後述の「レビュー指摘3件の試験補強」を参照。次は `/db-test-run` →「単体試験者」で対象バックエンド親テストとfrontend全既存・追加テストを実行し、固有ログを共有する。
- 実行コマンド（frontendディレクトリ）：
  `node --test tests\unit\model.test.cjs tests\unit\settings.test.cjs tests\unit\api.test.cjs tests\unit\form.test.cjs tests\unit\list-display.test.cjs tests\unit\resource-detail-display.test.cjs`

##### 2026-10-30 13:18：F4一覧表示UT-FD-001/002修正前実行

- [実行ログ](./run-20261030-1318-frontend-ut-fd.tap)：Node.js v20.13.1で上記frontend全体を実行し、52件中50件成功・2件失敗・skip0。既存50件は成功し、F4一覧表示UT-FD-001/002は失敗した。
- 両ケースとも4列の見出し・値・IDリンクhrefを通過後、遷移先オブジェクトの `deepStrictEqual` がVM realm差で失敗。ログ上、actualとexpectedの `screen` / `id` 値は一致している。テスト側の比較方法を `screen` と `id` の個別assertへ変更した。これは修正前の証跡であり、現在のテストコードに対する結果ではない。

##### 2026-10-30 13:22：F4一覧表示UT-FD-001/002修正後の正式実行

- 正本：[frontend TAPログ](./run-20261030-1322-frontend-ut-fd.tap)。試験者報告と保存ログを照合し、F4一覧表示UT-FD-001/002を含むfrontend全52件の結果を同期した。
- Node.js v20.13.1で、`node --test tests\unit\model.test.cjs tests\unit\settings.test.cjs tests\unit\api.test.cjs tests\unit\form.test.cjs tests\unit\list-display.test.cjs` を実行。**tests 52／pass 52／fail 0／cancelled 0／skipped 0／todo 0**。F4一覧表示UT-FD-001はTAP 38、UT-FD-002はTAP 39として成功を確認。
- 13:18の失敗は比較方法修正前の履歴であり、修正後の結果には流用していない。今回のログは仮想DOMとfetch応答を使うfrontend単体実行で、実ブラウザー/API接続を検証したものではない。
- この結果はF4追加ケースおよび当該frontend全体の実行結果であり、業務435項目の残る404行の個別マッピング、バックエンド試験、全単体試験工程の完了を示すものではない。引き続き全体再レビューとPMの工程完了承認は未実施。

##### 2026-10-30 13:56：F4一覧表示の種別フィルタassert補強後の正式再実行

- 正本：[frontend TAPログ](./run-20261030-1356-frontend-ut-fd.tap)。試験者報告と保存ログを照合し、補強後のF4一覧表示UT-FD-001/002を含む指定frontend 5ファイル全52件の結果を同期した。
- Node.js v20.13.1／npm 10.5.2で、`node --test tests\unit\model.test.cjs tests\unit\settings.test.cjs tests\unit\api.test.cjs tests\unit\form.test.cjs tests\unit\list-display.test.cjs` を実行。**tests 52／pass 52／fail 0／cancelled 0／skipped 0／todo 0**。F4一覧表示UT-FD-001はTAP 38、UT-FD-002はTAP 39として成功を確認。
- 補強assertは要求URLの `resource_type` 全値を取得し、回線一覧は `['line']`、ルーター一覧は `['router']` と厳密比較する。13:22ログは補強前の履歴として保持し、今回ログを補強後の結果とする。
- この13:56実行は指定frontend 5ファイルの単体試験であり、08:32業務実行とは別の範囲である。実ブラウザー/API接続、バックエンド試験、単体工程全体の完了を示さない。全体再レビューとPMの工程完了承認は未実施。

<a id="2026-10-30レビュー指摘3件の試験補強"></a>

### 2026-10-30レビュー指摘3件の試験補強

- **作成状況：F4のテスト成功、backend修正済み・未実行。** PM承認は[QA-20261030-001](../../qa_log.md#qa-20261030-001)。実装コードは変更していない。
- **ルーター履歴候補（backend）:** [TestUnitSeedInventorySelection](../../../backend/unit_seed_test.go)へ回線/ルーター各20候補を投入し、各種別でASCII順の先頭15IDがその種別の台帳に採用され、16〜20が採用されないことをassertする。15:36実行で`ROUTER-HISTORY-15`が未採用という失敗が発生したが、テストデータの`LINE-DEMO-0001`／routerが有効候補としてrouterのASCII順上位15件に割り込んでいた。要件・実装は各種別ごとの全候補をソートして上限を適用するため、一次推定はテスト不備。IDをline/router両方に割り当てるfixtureへ修正し、衝突候補の除外と、補充IDの再利用禁止も検査する。修正版は16:55の正式実行で成功（[同期記録](#unit-rework-formal-sync)）。
- **15:36 backend失敗時のID照合:** Go1.27.3で `go test -count=1 -json -run '^TestUnitSeedInventorySelection$' .` を `backend` から実行し、`TestUnitSeedInventorySelection`親1件が失敗。親内の先行assertではUT-SI-001〜003相当の総数/決定性・一意性/整列・既存COLLISION除外まで通過。UT-SI-004相当はline側の16〜20除外まで確認した後、router側確認の途中で停止した。UT-SI-005相当はROUTER-HISTORY-15の期待で失敗。UT-SI-006〜010相当の件数・履歴不変・空履歴生成・妥当性assertは未到達で、独立ケースのpassとは計上しない。証跡は[backend JSONL](./run-20261030-1535-review-findings-backend.jsonl)と[実行state](./run-20261030-1535-review-findings-state.json)。失敗時のテストコードSHA-256はstateに記録した。
- **F4表示:** [UT-LD-001/002](./f4-resource-detail.md#追加表示テスト)と[UT-RV-001〜003](./f4-resource-detail.md#追加表示テスト)を、Node.js v20.13.1／npm10.5.2で次のfrontendコマンドにより6ファイル中55件として実行：`node --test --test-reporter=tap tests\unit\model.test.cjs tests\unit\settings.test.cjs tests\unit\api.test.cjs tests\unit\form.test.cjs tests\unit\list-display.test.cjs tests\unit\resource-detail-display.test.cjs`。pass55／fail0／cancelled0／skipped0／todo0。5つの対象IDすべて成功した（[frontend TAP](./run-20261030-1535-review-findings-frontend.tap)、[実行state](./run-20261030-1535-review-findings-state.json)）。この実行はレビュー指摘への限定再実行（正式区分なしの旧形式記録）であり、その後レビュー指摘A〜E対応で共通ヘルパー `load-source.cjs` を変更したため、**現行コードの結果としては扱わない**（履歴として保持）。
- **カバレッジ境界:** F4の検索/詳細取得/ページ補正/未存在ID/参照不変は既存のバックエンド項目UT-RD-001〜004と、応答構造はUT-FR-001等で追跡する。今回追加分は画面表示assertのみ。ブラウザー描画、実API、全ページをまたぐ操作は未確認・対象外である。
- **backendの再実行対象:** UT-SI-001〜010（同一親テスト）。`backend`で `go test -count=1 -run '^TestUnitSeedInventorySelection$' .` を実行する。F4の5ケースも、共通ヘルパー変更後の正式再実行が必要（[レビュー指摘A〜E対応](#unit-review-a-e-rework)のfrontend 9ファイルに含む）。
- 試験者は修正版の実行出力/終了コード、Go版、試験日時を新しい固有ログへ保存する。作成者は共有されたログと報告に基づきUT-SI-001〜010の表・CSV・索引・進捗を同期し、その後 `/db-review` →「単体試験レビュー者」へレビューを依頼する。再失敗時は成功扱いへ同期しない。

<a id="unit-review-a-e-rework"></a>

### 2026-10-30 単体試験レビュー指摘A〜E対応と再発防止

- **作成状況：テスト・資料の作成のみ。すべて未実行。** PM承認は[QA-20261030-002](../../qa_log.md#qa-20261030-002)（指摘Dを対象に含め、再発防止策4点を適用）。実装コードは変更していない。作成者は構文確認（`go vet ./...`、`node --check`）のみ実施し、テストは実行していない。
- **指摘A（再実行結果の未反映）:** 15:52の[実行状態](./run-20261030-1550-inventory-state.json)はPASSを記録しているが、役割・正式区分・Node版・開始/終了時刻がなく、同じテストファイルをその後変更したため履歴としてのみ保持する（ファイルは書き換えない）。UT-SI-001〜010は「—／未実行」を維持し、435項目マッピング表の同行へ「【現行未実行】」を付けた（16:55正式実行後に成功へ同期し、印を外した）。再発防止として[結果同期チェックリスト](./guide.md#result-sync-checklist)と資料同期ガード[UT-DC-001〜008](./common.md#ut-dc)を追加した。
- **指摘B（生成IDの形式）:** [UT-SI-011〜013](./common.md#ut-si-add)。
- **指摘C1（集計値・項目値）:** [UT-DA-010/011](./f5-dashboard.md#追加表示テスト)、[UT-DA-012](./f6-activity-history.md#追加表示テスト)。既存の親TestUnitDashboardAndActivityは変更していない。
- **指摘C2（F5/F6表示）:** [UT-DV-001/002](./f5-dashboard.md#追加表示テスト)、[UT-AV-001/002](./f6-activity-history.md#追加表示テスト)。
- **指摘D（F1表示）:** [UT-OV-001〜005](./f1-orders.md#追加表示テスト)。製品のmain.tsを偽DOMで読み込むため、共通ヘルパー `load-source.cjs` に任意の第3引数（import差替え）を追加した。引数省略時の動作は従来どおり。
- **指摘E（確認画面の順序）:** [UT-FF-027〜032](./f3-order-submission.md#追加表示テスト)。新規/廃止をdt/ddペアの順序込み比較へ変更。
- **再発防止:** 結果同期チェックリスト（状態ファイルschemaVersion 2を含む）、資料同期ガード、[表示assertマトリクス](./guide.md#display-assert-matrix)、[変異回帰リスト](./guide.md#mutation-regression)。
- **再実行範囲:** 変更したテストファイル（`unit_seed_test.go`、`unit_service_test.go`、`form.test.cjs`、共通ヘルパー`load-source.cjs`）に属するケースはすべて再実行対象。旧結果を流用しないため、backend 29親・frontend 9ファイルを正式実行する。
  - backend（`backend`ディレクトリ、Go 1.27.3）：`go test -count=1 -json -run '^(TestUnitOrderStateAndDetailValidation|TestUnitIDBoundaries|TestUnitStateTransitionMatrix|TestUnitAttributeNormalizationAndDifferences|TestUnitEnvelopeInvariants|TestUnitQueryBoundaries|TestUnitQueryNormalization|TestUnitQueryParameterContracts|TestUnitOrderFilteringAndStableSort|TestUnitResourceSearchFields|TestUnitPaginationBoundaries|TestUnitSeedOrderMatrix|TestUnitSeedInventorySelection|TestUnitSeedGeneratedIDFormat|TestUnitWithdrawGuardsAndClockBoundary|TestUnitWritesFailWithoutMemoryCommit|TestUnitCreateRequestVariantsAndReplay|TestUnitReplayRejectsDifferentResourceID|TestUnitCreateRejectsInvalidInput|TestUnitOrderIDAllocation|TestUnitResourceDetailExactMatchAndPaging|TestUnitDashboardActivityFieldValues|TestUnitDashboardAndActivity|TestValidateVersionOneWithoutResources|TestVersionThreeMarshalKeepsEmptySubmissions|TestVersionTwoMarshalOmitsSubmissions|TestNormalizeAttributesBeforeIdempotencyComparison|TestRejectDuplicateJSONKeysRecursively|TestDecodeCreateOrderRequestRequiresRequestShape)$' ./...`
  - frontend（`frontend`ディレクトリ、Node.js v20.13.1）：`node --test --test-reporter=tap tests\unit\model.test.cjs tests\unit\settings.test.cjs tests\unit\api.test.cjs tests\unit\form.test.cjs tests\unit\list-display.test.cjs tests\unit\resource-detail-display.test.cjs tests\unit\dashboard-activity-display.test.cjs tests\unit\order-display.test.cjs tests\unit\doc-consistency.test.cjs`
  - 期待件数の目安：backend親29（08:32の27親＋2）。frontendは08:32〜15:36の55件＋UT-DV/AV 4件＋UT-OV 5件＋UT-DC 8件＝72件。
- **試験者への依頼:** 固有ログとともに、[チェックリスト](./guide.md#result-sync-checklist)のschemaVersion 2の状態ファイル（役割・正式区分・版・開始/終了時刻・ケース別testFile/SHA-256/依存ファイルdependencies/結果）を保存する。dependenciesには共通ヘルパー（frontendは `load-source.cjs` 等）と対象ソースを、実行に使ったファイルのSHA-256で記録する。資料同期ガードUT-DC-001〜008は、正式実行の前（新しい状態ファイルなし）の現行資料で成功する想定。状態ファイル保存後・作成者の同期前に再実行するとUT-DC-006が未同期を検知しうる。失敗はそのまま報告し、スキップしない。
- **再レビュー指摘1〜4への対応（2026-10-30 16:4x、作成者）:** 指摘1：UT-LD-001/002・UT-RV-001〜003を「未実行」に戻した（15:36は限定実行で、その後 `load-source.cjs` を変更）。指摘2：状態ファイルのケース別 `dependencies`（file/sha256）を必須化し、UT-DC-006で依存変更後の旧結果も未実行扱いにする。指摘3：UT-DC-008の旧結果の例外を、日付判定から凍結リスト[legacy-formal-results-20261030.json](./legacy-formal-results-20261030.json)（457項目行、件数とダイジェストで追記・書換えを検知）とのID・試験日・試験結果の完全一致へ変更。指摘4：UT-FF-029/030に変更前後表の表題「申込内容」と見出し「項目／変更前／変更後」の順序照合を追加（変異FM05）。作成者はテストを実行していない。frontendの件数は72件のまま（既存ケースの補強のみ）。
- **同期後:** 作成者が結果を同期した後、資料同期ガードを含むfrontendの再実行で同期の整合を確認する。その後 `/db-review` →「単体試験レビュー者」で、変異回帰リストBM01〜03・BM07〜09・FM01〜03・FM05の再適用を含む再レビューを受ける。

<a id="unit-rework-formal-sync"></a>

#### 2026-10-30 16:55：レビュー指摘A〜E・再レビュー指摘1〜4対応後の正式実行結果の同期

- 正本：[実行状態](./run-20261030-1655-rework-formal-state.json)（schemaVersion 2・formal・単体試験者、ケース別testFile/依存ファイルのSHA-256付き）、[backend JSONL](./run-20261030-1655-rework-formal-backend.jsonl)、[frontend TAP](./run-20261030-1655-rework-formal-frontend.tap)。作成者は試験者の実行報告とこれらのログだけを根拠に同期し、テストは実行していない。
- 実行日時：2026-10-30 16:55:17〜16:55:33 JST。Go 1.27.3（windows/amd64）、Node.js v20.13.1、npm 10.5.2。コマンドは上記「再実行範囲」のbackend 29親とfrontend 9ファイル。
- 結果：**backend 親29成功（サブテスト込み148成功）・fail/skip 0・exit 0。frontend tests 72／pass 72／fail 0／cancelled 0／skipped 0／todo 0・exit 0。**
- 状態ファイルの75ケースすべて成功。内訳はUT-AV 2、UT-DA 3（010〜012）、UT-DC 8、UT-DV 2、UT-FF 6（027〜032）、UT-ID 15、UT-LD 2、UT-OV 5、UT-RV 3、UT-SI 13（001〜013）、UT-ST 16。UT-SI-001〜010は親 `TestUnitSeedInventorySelection`、UT-DA-010〜012は親 `TestUnitDashboardActivityFieldValues` の成功で対応づけた（サブテスト名にIDがないため。項目行・追加ケース行の備考に親テスト名を記載済み）。
- 同期内容：項目行UT-SI-001〜010をMarkdown・[common.csv](./common.csv)・[全件CSV](./all-items.csv)で「2026-10-30／成功」へ更新（各10行）。追加ケース行34件（UT-AV/DA-010〜012/DC/DV/FF-027〜032/LD/OV/RV/SI-011〜013）の対応テスト列を「— 成功」へ更新。UT-ID/UT-STの31行は既に同日の成功で変更なし。435項目マッピング表のUT-SI-001〜010行から「【現行未実行】」を外し、16:55のPASSを記載した。項目行の総数（467）・CSV件数は変えていない。
- 実行したが資料に行のないUT-FF-001〜026（form.test.cjs、[フォーム回帰32テスト](#2026-10-23フォーム回帰テスト補強の引継ぎ)の旧来分）は、状態ファイル・項目資料のどちらにも結果行を持たない（TAP上は成功）。環境32項目は今回範囲外。
- 試験者が状態保存後に確認として実行した資料同期ガード（[確認ログ](./run-20261030-1657-post-state-doc-guard-check.tap)、正式結果ではない）では、同期前のためUT-DC-006のみ失敗していた。今回の同期でこの不一致を解消する想定だが、作成者は実行していないため未確認。
- 同期後の確認（当時の想定。下記の旧正式結果の流用防止で置き換え）：試験者は `frontend` で `node --test --test-reporter=tap tests\unit\doc-consistency.test.cjs` を実行し、UT-DC-001〜008の成功を確認する。その後 `/db-review` →「単体試験レビュー者」へ進む。

<a id="unit-legacy-stale-guard"></a>

#### 2026-10-30 17:0x：旧正式結果の流用防止（資料同期ガードUT-DC-009の追加）

- **作成状況：テスト追加・資料是正のみ。すべて未実行。** 作成者は構文確認（`node --check`）だけを行い、テストは実行していない。実装コードは変更していない。根拠は16:55の単体試験者の申し送り「08:32旧正式実行の項目は、その後テストファイルが変わっても凍結リストと一致すれば成功のまま扱われる」。これは[結果同期チェックリスト](./guide.md#result-sync-checklist)の「テスト・共通ヘルパーを変更したら、そのファイルを使う全ケースを未実行へ戻す」の適用漏れであり、作成者の同期不備として是正する。
- **追加ケース:** [UT-DC-009](./common.md#ut-dc)（[doc-consistency.test.cjs](../../../frontend/tests/unit/doc-consistency.test.cjs)）。
  - 対象：凍結リストとID・試験日・試験結果が完全一致して「成功」のままの項目行。v2の正式状態ファイルに記録された行は対象外（UT-DC-006で管理）。
  - 根拠の旧正式実行：その行を対象に含む最新の実行。環境14:54（`caseIds`）、実行時15:30（`expectedCaseIds`、ENV-R01〜R13）、業務08:32（凍結リストのUT-項目すべて）の各状態ファイル。
  - 依存の特定：業務項目は備考のテストリンク、環境項目は備考の「xxx.test.cjs」で対応テストを特定する。テストが `require('./…')` する共通ヘルパーと、旧実行が記録した対象ソースも対象（backendは非テストの`.go`、frontendは`frontend/src`、環境はテスト以外の記録ファイル）。
  - assert：上記ファイルの現行SHA-256が旧状態ファイルの実行前記録と一致する（不一致・記録なしなら当該行は「—／未実行」でなければ失敗）。旧状態ファイル3件自体のSHA-256も固定し、記録ハッシュを現行に合わせる書換えを検知する。
  - 境界の対：一致（成功のまま可）／不一致（未実行必須）、記録あり／記録なし（未実行必須）、v2正式記録あり（本ケース対象外）／なし、ENV-R群（後続の15:30実行が根拠＝現行一致で成功のまま可）／ENV-B/A/P/C群（14:54が根拠）。
- **資料是正（現行ハッシュと旧記録の照合結果）:** 08:32以後に `backend/unit_seed_test.go`、`backend/unit_service_test.go`、`frontend/tests/unit/load-source.cjs` が変わっていたため、それらを使う既存202行を「—／未実行」へ戻した。
  - UT-SD-001〜026（26行、`unit_seed_test.go`）
  - UT-WD/WF/CR/RI/CI/AL/RD・UT-DA-001〜009（62行、`unit_service_test.go`）
  - model/api/settings.test.cjsのUT-AP/FA/FQ/FU/FP/FO/FR/FD/FS（114行、`load-source.cjs`）
  - 機能別Markdown・同名CSV・[全件CSV](./all-items.csv)の各202行を同じ値に更新した（common 42、F1 40、F2 19、F3 48、F4 6、F5 7、F6 22、F7 18）。
  - [435項目マッピング表](#business-435-item-crosswalk)の該当27行（202ID）に「（08:32時点の履歴）【現行未実行】」を付けた（UT-DC-004）。
  - UT-DC-001〜008はテストファイル変更により16:55の記録が古くなったため「— 未実行」へ戻し（UT-DC-006）、UT-DC-009を「— 未実行」で追加した。
  - 環境32行（ENV-R群は15:30記録と現行一致）と、凍結リストの残る業務223行（UT-ID/ST・UT-MV/MI/AT/EV/QB/QN/QP/QF/PG・UT-IR等）は旧記録と一致するため成功のまま。UT-SI-001〜010は16:55の正式記録で成功のまま。
- **再実行範囲:** 16:55と同じbackend 29親・frontend 9ファイル（[上記コマンド](#unit-review-a-e-rework)）。frontendは72件＋UT-DC-009の73件見込み。
  - 状態ファイル（schemaVersion 2）の `cases` には、未実行へ戻した202ID（Goは親テスト、frontendはTAPテスト名で対応づける。対応は[マッピング表](#business-435-item-crosswalk)の各行）と、UT-DC-001〜009を必ず含める。
  - 16:55で記録済みの他67ケースは、テスト・依存ファイルが変わっていなければ再記録は任意。
  - 状態ファイル保存後・作成者の同期前は、UT-DC-006が未同期を検知しうる（従来どおり）。
- **当時の次の流れ（履歴）:** `/db-test-run` →「単体試験者」で正式再実行 → `/db-test-create` →「単体試験作成者」で結果同期 → `/db-review` →「単体試験レビュー者」で再レビュー（変異回帰リストの「旧結果流用」を含む）→ PM工程完了承認。（11/02に再実行・同期済み。下記参照）

<a id="unit-doc-evidence-separation"></a>

#### 2026-11-04：資料同期ガードの証跡分離・正式実行・結果同期

- **旧コードの正式実行（履歴）:** 単体試験者が11/04 14:16にUT-DC-001〜009を実行し、9成功・失敗/中断/skip/todo各0・exit 0。Node.js v20.13.1、npm 10.5.2。[TAP](./run-20261104-1416-doc-consistency-post-sync-1793769360138.tap)と[状態](./run-20261104-1416-doc-consistency-post-sync-1793769360138-state.json)を保持する。これは保存前の資料に対する結果であり、11/04のコード変更後の合格ではない。
- **問題の根拠:** 旧状態では `common.md` を9ケースの依存として記録しており、UT-DC-006の結果を「失敗」から「成功」へ同期すると、依存ハッシュが変わり9ケースへ未実行を要求する可能性を[静的確認](./run-20261104-1416-doc-consistency-post-sync-1793769360138-sync-observation.json)した。これは同期後の再実行ではない。
- **PM承認・対応:** [QA-20261104-001](../../qa_log.md#qa-20261104-001)に従い、コード・固定基準などの依存と資料入力のハッシュを分離し、旧証跡は保持する。[現行ガード](../../../frontend/tests/unit/doc-consistency.test.cjs)、[証跡用ヘルパー](../../../frontend/tests/unit/doc-guard-evidence.cjs)、[実行・記録用コード](../../../frontend/tests/unit/doc-guard-run.cjs)、[証跡検証テスト](../../../frontend/tests/unit/doc-guard-evidence.test.cjs)を作成・変更した。
- **適用範囲:** 資料入力と状態ファイルのSHA-256を実行時に別記録し、結果同期の対象資料をコード依存へ入れない。実行コード・固定基準・実際のテスト/ソースの変更は依然として旧結果を未実行にする。旧業務状態のREADME・node_modulesなどは無条件に現在のコード依存へ継承しない。旧v2状態の追記・上書きはしない。
- **正式実行証跡:** 試験者の記録は[固有TAP](./run-20261104-1500-doc-guard-formal-1793772014388.tap)と[状態ファイル](./run-20261104-1500-doc-guard-formal-1793772014388-state.json)。2026-11-04 15:00:14〜15:00:15 JST、Node.js v20.13.1・npm 10.5.2、`formal: true`。UT-DC-001〜009・UT-DE-001〜006の15件すべて成功、失敗・cancelled・skip・todo各0、exit 0。stateに列挙されたケースID・各結果・入力/コード依存の記録を根拠にする。11/04 14:16の旧コード9成功はこの実行へ合算しない。
- **結果同期（作成者、2026-12-16）:** 15件の結果を[共通処理仕様](./common.md#ut-dc)の追加ケース表、[資料索引](./README.md)、本引継ぎへ同期した。追加ケースは既存467項目の集計やCSVに含めないため、467項目の行数・CSVは変更していない。結果同期による資料変更後の確認は未実施。
- **同期後の限定確認（次の担当）:** 正式実行後に対象資料・状態が更新されたため、試験者がNode.js v20.13.1・npm 10.5.2で`--verify`を実施し、15件すべての成功と`formal: false`を確認する。出力された実際の状態ファイル名を指定して`--inspect`を実行する。正式結果欄へ限定確認を合算しない。

**正式実行コマンド（実施済み）:** 既存依存だけを使用し、プロジェクト直下から`Set-Location .\frontend`した後に実行した記録である。

```powershell
& 'C:\Program Files\nodejs\node.exe' tests\unit\doc-guard-run.cjs --formal
```

- **同期後確認コマンド（試験者）:** 同じ`frontend`で次の`--verify`を実行し、全15件成功・exit 0を確認する。表示された`formal: false`の状態ファイルを指定して`--inspect`を実行し、入力・コード・ケース・TAPの一致を確認する。実際の出力ファイル名を指定すること。限定の成功を正式結果欄へ転用しない。

```powershell
& 'C:\Program Files\nodejs\node.exe' tests\unit\doc-guard-run.cjs --verify
& 'C:\Program Files\nodejs\node.exe' tests\unit\doc-guard-run.cjs --inspect '..\docs\tests\unit\<verifyで出力された状態ファイル名>'
```

- **証跡の参照:** 正式・限定の状態とTAPは[本資料と同じフォルダー](./)に、それぞれ `run-*-doc-guard-formal-*-state.json` と `run-*-doc-guard-verify-*-state.json` の固有名で残る。状態の `logs` に対応するTAP名がある。レビュー者は対象の正式状態に続く限定状態を終了時刻と入力状態一覧で特定し、必要に応じて `--inspect` を再実行できる。限定状態の作成・照合結果を正式合格とは扱わない。
- **最終確認後の変更:** `common.md`・機能別Markdown/CSV・全件CSV・ガイド・引継ぎ、対象状態ファイル集合、または旧状態が参照する追加入力を変更した場合、直前の限定確認は現行の証拠ではない。同期を済ませてから新たに `--verify` と `--inspect` を行う。テスト・依存コード変更なら影響結果を未実行へ戻し、正式実行からやり直す。確認後の証跡を記録するために入力資料を編集した場合も、再確認が必要。
- **工程ゲート:** その後 `/db-review` →「単体試験レビュー者」に変異による実効性チェックを含む再レビューを依頼し、指摘ゼロの後にPMの単体工程完了承認を得る。結合試験への着手承認とは別。作成者はテスト・ビルドを実行していない。

<a id="unit-legacy-rerun-sync"></a>

#### 2026-11-02：正式再実行結果の同期（作成者）

- **根拠（試験者の正式実行、作成者はテストを実行していない）:** [状態ファイル](./run-20261102-0928-legacy-rerun-formal-state.json)・[backend JSONL](./run-20261102-0928-legacy-rerun-formal-backend.jsonl)・[frontend TAP](./run-20261102-0928-legacy-rerun-formal-frontend.tap)。2026-11-02 09:28:27〜09:29:01 JST、Go 1.27.3（windows/amd64）、Node.js v20.13.1、npm 10.5.2。コマンドは[16:55と同じ](#unit-review-a-e-rework)backend 29親・frontend 9ファイル。
- **実行結果:** backend 29親成功・サブテスト込み148成功・fail/skip 0・exit 0。frontend 73件中72成功・1失敗（UT-DC-006）。状態ファイル275ケース（成功274・失敗1）。実行前後で対象テスト・ヘルパー・ソースのハッシュ変化なし。
- **UT-DC-006の失敗:** 直前に保存された同日（10/30）17:13の状態ファイルの結果が資料へ未同期であることの検知（期待「成功」・資料「未実行」）。[上記](#unit-legacy-stale-guard)で予告した同期前の検知であり、製品・テストの不具合ではない（試験者の一次推定）。資料には証跡どおり「失敗」と記録した。
- **10/30 17:13の実行（履歴）:** [状態ファイル](./run-20261030-1713-legacy-rerun-formal-state.json)はbackend全件・frontend 73/73成功だったが、試験者の状態ファイル生成でUT-FF-027〜032・UT-LD-001/002・UT-OV-003〜005・UT-RV-001/002の13件の対応づけが漏れ（252ケース）、09:28を正とした。資料の同期根拠には用いない（UT-DC-006はより新しい09:28を最新として扱う）。
- **同期内容（状態ファイルのケースだけを反映）:**
  - 項目行243行を「2026-11-02／成功」へ更新（Markdown・同名CSV・[全件CSV](./all-items.csv)で同数）。内訳は未実行へ戻していた202行と、09:28で再記録されたUT-ID-001〜015・UT-ST-001〜016・UT-SI-001〜010の41行（試験日を最新の正式実行へ更新）。機能別ではcommon 83、F1 40、F2 19、F3 48、F4 6、F5 7、F6 22、F7 18。
  - 追加ケース行：UT-DC-001〜005/007〜009を「— 成功」、UT-DC-006を「— 失敗」。他の追加ケース行（UT-AV/DV/FF-027〜032/LD/OV/RV/SI-011〜013）は既に「— 成功」で変更なし。
  - UT-DA-010〜012は09:28の状態ファイルに含まれないため、16:55の正式結果（2026-10-30／成功）のまま。
  - [435項目マッピング表](#business-435-item-crosswalk)の27行（202ID）の「【現行未実行】」を「現行は11/02 09:28正式実行でPASS」に置き換えた。表中の `ok N` 番号は08:32のTAPの番号。
- **当時の残る未実行・注意:** 項目行467行のうち未実行0行。UT-DC-006は「失敗」で、同期後確認待ちだった。UT-FF-001〜026は項目行がない（レビュー時の確認事項）。その後の14:16実行と現行の再実行範囲は[証跡分離](#unit-doc-evidence-separation)を参照する。
- **当時の同期後確認依頼（履歴）:** `frontend` で `node --test --test-reporter=tap tests\unit\doc-consistency.test.cjs`（UT-DC-001〜009の9件）。この手順は11/04の旧コードで実施され、その後は[新しい正式実行・同期後確認手順](#unit-doc-evidence-separation)に置き換わった。

<a id="business-435-item-crosswalk"></a>

#### 10/30ログに対する既存435項目の行単位マッピング

| 項目ID | 対応する実行親/サブテスト | 結果 | 正本証跡 |
|---|---|---|---|
| UT-ID-001〜015（15件） | `TestUnitIDBoundaries` | 15件 pass | [実行state](./run-20261030-0832-business-1793316907920-state.json)の`backend.allPassedNames` |
| UT-ST-001〜016（16件） | `TestUnitStateTransitionMatrix` | 16件 pass | 同stateの`backend.allPassedNames` |

上記31件はログ内にID付きサブテスト名があり、項目行と直接照合できる。残り290件のGo項目は項目行の備考に記載された親テストが`passedParents`にあること、114件のフロントエンド項目は備考のテスト名が対応するTAP行で成功したことを照合した。個々の行の入力値・合格条件はリンク先の既存項目表とテストコードを参照する。項目数とランナー実行件数は別であり、親テスト成功に基づく行はその旨を保持する。

**残り404行（Go親テスト290行・frontend TAP114行）の対応表：** 各IDは直前に示す各機能別Markdownの試験項目行にあり、その行の「試験データ」「試験内容/合格条件」と「備考」の対応テスト名・コードリンクが条件→assertの追跡元となる。旧ID UT-FD-001/002は、この表ではF5/F6機能別資料の既存項目を指し、F4一覧ケースは現行ID UT-LD-001/002と区別する。以下のGo結果は[backend JSONL](./run-20261030-0832-business-1793316907920-backend.jsonl)と[state](./run-20261030-0832-business-1793316907920-state.json)で親PASSを確認。frontendの番号は[frontend TAP](./run-20261030-0832-business-1793316907920-frontend.tap)の`ok N`行。

| 項目ID（個別行） | 対応するテスト・10/30実行結果 |
|---|---|
| UT-IR-001 | `TestValidateVersionOneWithoutResources` — PASS |
| UT-IR-002 | `TestVersionThreeMarshalKeepsEmptySubmissions` — PASS |
| UT-IR-003 | `TestVersionTwoMarshalOmitsSubmissions` — PASS |
| UT-IR-004 | `TestNormalizeAttributesBeforeIdempotencyComparison` — PASS |
| UT-IR-005〜007 | `TestRejectDuplicateJSONKeysRecursively` — PASS |
| UT-IR-008〜015 | `TestDecodeCreateOrderRequestRequiresRequestShape` — PASS |
| UT-MV-001〜030、UT-MI-001〜023 | `TestUnitOrderStateAndDetailValidation` — PASS |
| UT-AT-001〜019 | `TestUnitAttributeNormalizationAndDifferences` — PASS |
| UT-EV-001〜014 | `TestUnitEnvelopeInvariants` — PASS |
| UT-QB-001〜017 | `TestUnitQueryBoundaries` — PASS |
| UT-QN-001〜004 | `TestUnitQueryNormalization` — PASS |
| UT-QP-001〜050 | `TestUnitQueryParameterContracts` — PASS |
| UT-QF-001〜007 | `TestUnitOrderFilteringAndStableSort` — PASS |
| UT-QF-008〜014 | `TestUnitResourceSearchFields` — PASS |
| UT-PG-001〜006 | `TestUnitPaginationBoundaries` — PASS |
| UT-SD-001〜026 | `TestUnitSeedOrderMatrix` — PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-SI-001〜010 | `TestUnitSeedInventorySelection` — 08:32はfixture変更前のPASS（履歴）。修正版fixtureを16:55に正式再実行しPASS（[実行状態](./run-20261030-1655-rework-formal-state.json)・[backend JSONL](./run-20261030-1655-rework-formal-backend.jsonl)） |
| UT-WD-001〜009 | `TestUnitWithdrawGuardsAndClockBoundary` — PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-WF-001〜002 | `TestUnitWritesFailWithoutMemoryCommit` — PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-CR-001〜018 | `TestUnitCreateRequestVariantsAndReplay` — PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-RI-001〜008 | `TestUnitReplayRejectsDifferentResourceID` — PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-CI-001〜010 | `TestUnitCreateRejectsInvalidInput` — PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-AL-001〜002 | `TestUnitOrderIDAllocation` — PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-RD-001〜004 | `TestUnitResourceDetailExactMatchAndPaging` — PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-DA-001〜009 | `TestUnitDashboardAndActivity` — PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-AP-001〜004 | `ok 1`「共通：新しい読込開始で前要求を中止し、古い完了処理は新要求を消さない」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-AP-005 | `ok 2`「F1/F3：通信例外は結果未確認とし、同一要求を自動再送しない」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-AP-006 | `ok 3`「共通：10秒で打切り、成否未確認を通知し要求を中止する」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-AP-007〜009 | `ok 4`「共通：応答JSON不正とサーバーエラーを成功値に置き換えない」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-AP-010〜012 | `ok 5`「F3：POSTのCSRF・冪等キー・本文とキャッシュ禁止を保持する」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FA-001〜006 | `ok 39`「F3：属性の必須・前後空白・1/100/101コードポイント境界」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FQ-001〜017 | `ok 38`「F1/F2：検索上限はコードポイント、語数は重複除去前、全体長は空白除去前」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FU-001〜006 | `ok 40`「F1/F2：検索URLは単一項目を1回、選択項目だけを繰り返し指定する」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FP-001〜037 | `ok 41`「F1/F2/F4/F6：ページ応答の不正値を空の成功結果として扱わない」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FO-001〜006 | `ok 42`「F1/F3：申込詳細・状態履歴・未割当ID・日本時間の秒単位表示」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FR-001〜004 | `ok 43`「F4：現在の台帳属性と申込当時の属性を別々に解釈する」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| F5/F6資料のUT-FD-001〜008 | `ok 44`「F5/F6：件数・状態・イベント位置を読み取り、不正応答を通知対象にする」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FS-001〜004 | `ok 45`「F7：未設定は20、正しい保存値20/50/100を復元する」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FS-005〜012 | `ok 46`「F7：不正値は一時20件で通知し、読み込みだけで上書きしない」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FS-013 | `ok 47`「F7：読込例外は一時20件を通知し、保存されたと誤表示しない」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FS-014〜016 | `ok 48`「F7：選択だけでは反映せず、保存後のみ適用し次回生成で復元する」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FS-017 | `ok 49`「F7：キャンセルは未保存の選択を破棄し、有効値と保存値を維持する」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |
| UT-FS-018 | `ok 50`「F7：保存例外では前回有効値と保存値を保持し、成功通知を出さない」— PASS（08:32時点の履歴）。現行は11/02 09:28正式実行でPASS |

上表は、単独出力されないGo項目も親PASSに対応する行を明示するための追跡表であり、親テスト内のassert有効性・要件網羅性を再レビュー済みとするものではない。08:32業務実行時点で既存435行の日付と成功を機能別Markdown/CSV/全件CSVへ同期した。その後TestUnitSeedInventorySelectionを変更したため、同親に対応するUT-SI-001〜010は現時点で試験日「—」・結果「未実行」に戻し、UT-SI以外の既存行の証跡は維持する。環境32行は今回対象外のまま。全体レビューとPMの工程完了承認は別途必要。

#### 履歴：2026-10-30 F4一覧表示ラベル/値のassert追加（当時のID UT-FD-001/002）

| 要件/受入条件 | ケースID | 状態・入力 | 期待値とassert | 実行結果 | 未確認範囲 |
|---|---|---|---|---|---|
| [F4受入条件](../../requirements/f4-resource-detail.md)：一覧IDから正しい詳細へ遷移し、種別に合う列構成・表示値を確認 | UT-FD-001 | 回線一覧にLINE-ID-731、LINE-NAME-418、LINE-LOCATION-926、LINE-PLAN-537を含む一意データ | 要件どおり「リソースID／名称／設置場所／プラン名」の4見出しを順序比較。各セル値を個別比較し、固定種別の「種別」列がないことも見出し配列で確認。IDリンク表示・href・遷移先IDを一致確認。要求URLのresource_type全値がlineの1件だけであることを比較 | 13:56 TAP成功（補強後、TAP 38） | 画面実ブラウザー・API接続 |
| 同上（ルーター種別） | UT-FD-002 | ルーター一覧にROUTER-ID-284、ROUTER-NAME-619、ROUTER-LOCATION-853、ROUTER-MODEL-742を含む一意データ | 要件どおり「リソースID／名称／設置場所／機種名」の4見出しを順序比較。各セル値を個別比較し、固定種別の「種別」列がないことも見出し配列で確認。IDリンク表示・href・遷移先IDを一致確認。要求URLのresource_type全値がrouterの1件だけであることを比較 | 13:56 TAP成功（補強後、TAP 39） | 画面実ブラウザー・API接続 |

テストコードは[list-display.test.cjs](../../../frontend/tests/unit/list-display.test.cjs)に置く。Node仮想DOMとfetch応答を使う単体テストであり、別途の画面連携/ブラウザー試験ではない。前回レビューでテスト期待値に仕様外の「種別」列を含めていたため、F4受入条件どおりの4列へ修正した。さらに13:18実行で遷移先オブジェクトの `deepStrictEqual` がVM realm差で失敗したため、screen/idプロパティを個別assertする形へ修正した。種別混入を検出できないassertへのレビュー指摘を受け、要求URLの `resource_type` 全値が対象種別1件だけであることを `getAll` の配列比較で確認するよう補強し、13:56にfrontend指定5ファイル52件を再実行してすべて成功した（[TAPログ](./run-20261030-1356-frontend-ut-fd.tap)）。F1/F2/F5/F6の全表示属性はこの追加で網羅したものではなく、今回の確定指摘範囲外として未確認のまま扱う。

<a id="runtime-rr-review-sync"></a>

#### 16:45以降：RR01/RR02解消・再レビュー結果の資料同期

- 正本：[再レビュー結果](./review-20261029-1536-1793255907709-summary.json)。対象は共通実行ENV-R01〜R13と関連する起動/片付け状態・結果同期資料。4巡の確認で重大0・軽微0、RR01/RR02は解消確認。環境32行は静的照合であり、全32件の再実行・全体再レビューではない。
- [初回監査](./review-20261029-1536-1793255907709-audit.json)、[補足実行・復元](./review-20261029-1536-1793255907709-supplement.json)、[資料照合](./review-20261029-1536-1793255907709-static.json)、[最終復元後TAP](./review-20261029-1536-1793255907709-final-restored.tap)を参照。前回未検知3件と追加3件の計6変異すべてをENV-R10のassert失敗・exit1で検知した。過去の8/11検知へ合算せず、今回6/6として記録する。

| 指摘/条件 | 変異ID・内容 | 期待/実際の検知 | 判定 |
|---|---|---|---|
| RR01・元エラー保持 | M-R10-error-loss：元spawnErrorを別エラーへ置換 | ENV-R10／ENV-R10・exit1 | 解消確認 |
| RR01・未起動kill回避 | M-R10-unstarted-kill：非同期error時にkill追加 | ENV-R10／ENV-R10・exit1 | 解消確認 |
| RR02・同期例外の片付け | M-R10-sync-outside-try：spawnをtry/finally外へ移動 | ENV-R10／ENV-R10・exit1 | 解消確認 |
| READY待ち境界 | M-R10-ready-early：10000msを9975msへ短縮 | ENV-R10／ENV-R10・exit1 | 検知 |
| 同期例外の専用先削除 | M-R10-cleanup-skip：server未取得時の削除を抑止 | ENV-R10／ENV-R10・exit1 | 検知 |
| 集約エラー数 | M-R10-extra-error：無関係なエラーを追加 | ENV-R10／ENV-R10・exit1 | 検知 |

- レビュー限定baseline/最終復元後は各13成功・fail/cancel/skip0・exit0。Node v20.13.1／npm10.5.2／PowerShell5.1.26100.9444／win32 x64・10.0.26300。保護10ファイルのハッシュ不変・対象元bytes復元、新規一時ディレクトリ残存0をレビュー者が確認した。初回のCRLF非対応アンカー照合失敗は変異書込み前に停止し、復元成功後に補足実行で完遂した経緯も保持する。
- 正式結果は15:30の13成功と不変B/A/P/C19件の旧正式成功のまま。レビュー限定実行・変異結果を正式成功件数へ加算しない。項目表の試験日・成功・問処番号を保持し、RR解消とレビュー証跡だけを関連資料へ同期した。原レビューJSONの「同期未確認」はレビュー実施時点の記録として変更しない。
- 残る未確認：単体工程全体の最終レビューとPM完了承認、実Chrome/Edge・API・公式最新Stable適合。PID未確定かつerrorなしの起動待ち超過、遅延PID取得成功、起動後の後発errorとcleanupの全順序も今回追加検証していない。OSの全通知順・競合を保証しない。B/A/P/C19件・M6は今回再実行/再変異せず、不変範囲の旧証跡だけを保持する。
- 作成者はテスト/実装の変更・試験/構文チェック・変異・ビルド・ブラウザー操作を行っていない。資料だけの変更のため試験者への追加再実行依頼なし。次の対象はPMが確認し、必要な作成は `/db-test-create` →「単体試験作成者」、正式実行は `/db-test-run` →「単体試験者」、単体工程全体の完了レビューは `/db-review` →「単体試験レビュー者」へ別途依頼する。今回の限定指摘ゼロだけでは工程完了・結合着手を承認しない。

#### 15:30：RR01/RR02修正後の共通実行13件・正式結果同期

- 証跡：[全13ID・TAP](./run-20261029-153030-runtime-1793255430138.tap)、[日時・版・コマンド・対象/テストSHA-256・片付け状態](./run-20261029-153030-runtime-1793255430138-state.json)。試験者の報告と両ログを根拠に、共通項目表・共通CSV・全件CSV・索引・本書・共通ガイド・進捗を同期した。原ログのdocumentationSync=pendingは実行時点の記録として保持し、同期後の状態は本節を正とする。
- 実行日時：2026-10-29 15:30:30.138〜15:30:30.902 JST。Node v20.13.1／npm10.5.2／PowerShell5.1.26100.9444／Windows win32 x64・10.0.26300。コマンドは下記のR群1ファイル指定と同一。
- **tests13／pass13／fail0／cancelled0／skipped0／todo0、exit0、duration_ms=222.9658。** ENV-R01〜R13を定義・TAP・状態JSONで照合した。ENV-R10内の4状態も完遂し、独立親テスト/サブテスト数へ加算しない。
- 対象のverification-runtime.cjs・runtime.test.cjs・load-cjs.cjsは実行前後のSHA-256一致、変更0、新規試験用一時ディレクトリ残存0。依存取得・実ブラウザー/API操作なし。
- ENV-R10を2026-10-29・成功へ更新し、R群13件は今回の正式回帰成功に対応づけた。B/A/P/Cの不変19件は14:54〜14:55の既存正式結果を保持する。環境32行の未実行0だが、今回全32件を再実行した意味ではない。既存435業務項目・フォーム追加分・実画面/公式Stable適合へ成功を拡張しない。
- 正式結果同期時は資料だけの変更で、ケース/対象の変更・試験再実行・変異再確認はなかった。その後の3未検知変異の再確認とRR解消は上記の最新節を正とする。PM単体工程完了承認・結合着手は別途必要。

<a id="runtime-r10-test-revision"></a>

#### 15:14以降：RR01/RR02のテスト不備差し戻し修正

- [再レビュー記録](./review-20261029-1506-1793254090904-summary.json)は重大0・軽微2、原因は両方テスト不備。現行実装の再不具合との判定ではなく、原因調査・実装変更は不要。前回01〜04は解消確認、M6はENV-A06で検知した。レビュー限定baseline/復元後は各32成功・他0であり、正式結果へ合算しない。
- 証跡：[変異監査](./review-20261029-1506-1793254090904-audit.json)、[追加変異・復元](./review-20261029-1506-1793254090904-supplement.json)、[資料・正式ハッシュ照合](./review-20261029-1506-1793254090904-static.json)、[復元後TAP](./review-20261029-1506-1793254090904-restored.tap)。12変異試行のうち等価1件を除外し、有効11件中8件検知・3件未検知。全対象を元bytesへ復元、正式18対象ハッシュ一致、新規一時フォルダー残存0をレビュー者が確認した。3未検知を成功へ置き換えない。
- 変更は[共通実行単体テスト](../../../tests/unit/runtime.test.cjs)のみ。setupに同期throwと非同期error通知の遅延設定を追加し、ENV-R10内の4状態を独立の期待値で照合する。親テスト数32（共通実行13）・資料共通201/全467項目は不変。4状態を4親テストやサブテストとして加算しない。

| 条件・指摘 | ケースID・状態/入力 | 具体的assert | 最新実行/実効性 |
|---|---|---|---|
| RR02：同期起動例外の元エラーと専用先片付け | ENV-R10、spawnがTypeError/ERR_INVALID_ARG_TYPEを同期throw | AggregateError内1件・元例外の参照同一性とcode/message保持、spawn1・work0・所有照合0・kill0・専用先だけ削除・stopped/storageRemoved=true・timer0 | 15:30正式成功、try外移動/削除抑止変異を検知・RR02解消 |
| RR01：PID未確定の通知前/後と未起動kill回避 | ENV-R10、子pid未設定、ENOENTを仮想50ms後に通知 | 0/25msは未完了・kill0・削除0、通知後50msに元例外同一性/code/message・集約1件、work/所有照合/kill0、専用先だけ削除・timer0 | 15:30正式成功、元エラー置換/未起動kill変異を検知・RR01解消 |
| RR01関連：起動済み早期終了 | ENV-R10、pid4321・exitCode7 | 集約1件、AssertionErrorの固有メッセージ接頭辞とactual=7/expected=null、集約文も一致、work/所有照合/kill0、専用先削除・timer0 | 15:30正式成功 |
| RR01関連：起動済み通知待ち超過 | ENV-R10、pid4321・READYなし | 9999ms未完了・kill/削除0、10000msに固有timeout文を完全一致、集約1件、work/所有照合0・kill1・専用先削除・timer0 | 15:30正式成功 |
| 正常稼働との対 | ENV-R08、分割READY・所有PID4321 | 正常work1・所有3回・stdout/stderr・kill1・隔離先だけ削除・timer0の既存assertを維持 | 15:30共有fixture変更後の正式回帰成功 |
| 起動前/起動後の失敗と片付け不能との対 | ENV-R09/R11/R12、使用中port/所有誤り/work例外/kill失敗・停止超過・削除失敗 | spawn抑止、元/cleanup両エラー、停止未確認時の削除0、9999/10000ms等の既存assertを維持 | 15:30共有fixture変更後の正式回帰成功 |

- 状態の適用範囲：同期例外・PID未確定の非同期失敗・起動済み早期終了・通知待ち超過・正常を上表で区別した。PID未確定のままerrorも来ない起動成否待ち超過、遅れてPIDを取得する成功、起動後の後発errorとcleanupの全順序は本修正で追加検証していない。OSの全通知順・実プロセス競合は代替単体の保証外であり、今回の4状態成功から推測しない。
- 修正時はENV-R10の項目表/両CSVを未実行へ戻し、共有setupを使うR01〜R13全13親テストを最小回帰範囲とした。現在は上記15:30の正式成功へ同期済み。B/A/P/Cの19件はコード・ヘルパー不変の既存正式結果を保持する。今回の変更は業務テスト・実ブラウザーへ波及しない。
- **試験者への依頼（15:30実施済み）：** 次の1コマンドでR01〜R13を実行し、13件のpass/fail/cancel/skip・全ID・exit・Node/npm/OS/PowerShell・日時・正確なコマンド・対象とテストのSHA-256を固有ログへ保存する。依存取得は不要。ログは過去の正式/レビュー証跡へ上書きしない。

```powershell
& 'C:\Program Files\nodejs\node.exe' --test --test-concurrency=1 tests\unit\runtime.test.cjs
```

- 全体回帰を選ぶ場合は下記の既存4ファイル32件コマンドを使う。いずれの場合も過去結果と今回実行範囲を分離して報告し、試験者の共有後に作成者が項目表/CSV/索引へ同期する。
- **再レビュー依頼（実施済み）：** [元エラー置換](./review-20261029-1506-1793254090904-M-R10-error-loss.tap)、[未起動kill](./review-20261029-1506-1793254090904-M-R10-unstarted-kill.tap)、[同期spawnのtry外移動](./review-20261029-1506-1793254090904-M-R10-sync-outside-try.tap)の3未検知変異は最新テストで全検知し、復元bytes/hashを確認済み。最新節の6/6を参照。過去M6検知は資産テスト/対象が不変の範囲のみ保持し、R群の過去8/11検知を最新結果へ転用しない。
- 作成者は試験・構文チェックコマンド・変異・ビルド・ブラウザー操作を実行していない。RR01/RR02解消・今回対象の再レビュー重大0/軽微0は同期済み。単体工程全体の残件確認・完了レビュー→PM工程完了承認の順を維持し、後続工程は開始しない。
- 静的確認：変更したテスト/資料8ファイルのエディター診断0。共通実行13親テスト・共通Markdown201項目・共通CSV202行/全件CSV468行（各ヘッダー1行込み）を検索で確認し、ENV-R10の正本/両CSVの11列・入力/手順・未実行/問処番号を照合した。これを実行成功や変異検知済みの証跡とは扱わない。

#### 14:54〜14:55：環境単体32件の正式実行・結果同期

- 証跡：[全ID・TAP](./run-20261029-145455-environment.tap)、[実行日時・PM再開承認・正確なコマンド・版・対象/テスト/依存SHA-256](./run-20261029-145455-environment-state.json)。試験者の報告と両ログを根拠に、共通項目表32行・共通CSV・全件CSV・索引・本書・共通ガイド・進捗を同期した。原ログのdocumentationSync=pendingは実行時点の記録として変更せず、本節で同期後の状態を示す。
- 実行日時：2026-10-29 14:54:55〜14:55:41 JST。Node v20.13.1／npm10.5.2／Windows NT10.0.26300.0／PowerShell5.1.26100.9444。指定Node/npm版との差異なし。コマンドは下記の既存4ファイル・一度のランナーで、追加依存取得なし。

```powershell
& 'C:\Program Files\nodejs\node.exe' --test --test-concurrency=1 tests\unit\build.test.cjs tests\unit\assets.test.cjs tests\unit\runtime.test.cjs tests\unit\browser-tools.test.cjs
```

- **tests32／pass32／fail0／cancelled0／skip0、exit0、45.665秒。** ENV-B01〜B05=5、A01〜A08=8、R01〜R13=13、P01〜P05=5、C01=1。TAPの全32IDを項目表へ対応づけた。レビュー01〜04修正とENV-R10を含む。各親内のループを独立件数へ加算しない。
- 実行前後の記録対象コード/テスト等のハッシュ変更0、今回新たに残った試験用一時フォルダー0。HTTP/PID/子プロセス/ブラウザーの代替による単体結果であり、実ブラウザー・共有8765・利用者保存JSONの接続確認ではない。実装者限定11件・修正前レビュー限定32件・画面56項目とは別集計。
- 項目表は環境32行の試験日を2026-10-29・結果を成功へ更新した。既存435項目の2026-10-22結果は保持し、現行構成で467項目全部が正式成功したとは扱わない。共通201行・全件467行、環境32親テストの件数は不変。カバレッジ表の実行欄も今回の正式成功へ同期し、レビュー/変異欄は過去履歴または未確認のまま区別した。
- **再レビュー依頼：** 最新assertと今回ログ/項目表を独立照合し、ENV-A06のM6（両種必須チェック無効化）を再変異して失敗を検知できるか確認する。01〜04の修正後検知性と、対象実装変更の影響を受けるR群の実効性を確認する。過去の「6変異中5検知」を最新状態の検知結果に流用しない。ENV-R10は今回正式成功だが、単体レビュー指摘解消・工程完了承認を成功だけで代替しない。
- 今回の同期は資料のみ。ケース・assert・対象コードを変更していないため、**本同期による追加再実行要求はなし**。再レビューの変異後は確実に復元し、変更が生じた場合は該当範囲の再実行を試験者へ依頼する。作成者は再実行・変異・実装変更をしていない。
- 同期後の静的確認：共通Markdown201項目、共通CSV201データ行、全件CSV467データ行（ヘッダーは除外）。環境32行は3資料とも2026-10-29・成功で、11列形式を検索照合、未実行行0。両CSVのBOM付きヘッダーを保持、変更資料7ファイルのエディター診断0。実行ログの32ID・末尾集計と対応づけた。テスト・ビルド・構文チェックの再実行ではない。
- 未完了：単体再レビュー/M6再検知、単体工程完了のPM承認、既存業務テストの新構成での正式回帰、修正後の実ブラウザー画面確認・公式Stable適合など、下記の単体対象外条件。後続工程を自動開始しない。

#### ENV-R10差し戻し修正と再発防止

- 原因調査で、既存ENV-R10のserver.stopped未設定と、Node 20.13.1実spawn失敗時の「PID未確定→error通知前にkill EINVAL→隔離先片付け未実施」を再現した。原因は実装不備、差戻し先は実装者とPM承認済み。QA-015に経緯を記録した。
- [共通実行処理](../../../tests/browser/verification-runtime.cjs)を修正。PID未確定なら非同期起動失敗またはPID確定を最大10秒待ち、起動失敗を元エラーとして集約する。同期spawn例外もtry/finallyへ含める。未起動が確定した場合はkillせず専用先を削除し、起動済みの場合は所有子だけを停止する。停止未確認・削除失敗は成功扱いせず、元エラーと片付けエラーを保持する。後発のerrorだけで生存中の子を停止済みと扱わない。
- [実装者限定確認](../../../tests/browser/failure-check.cjs)に実Nodeの非同期ENOENT・同期spawn例外・起動済みREADYなしを追加。従来の早期終了と正常も別状態として保持し、11件を確認する。単体テストコードは変更せず、正式ENV-R10の期待値も維持する。

| 状態・設計条件 | コード/限定確認ID | 確認した具体的な結果 |
|---|---|---|
| 起動API同期例外、隔離先の片付け | spawnをtry内へ移動／ENV-R10-synchronous-spawn-error | exe=nullの引数例外保持、work未到達、stopped=true・storageRemoved=true |
| PID未確定・非同期起動失敗 | PIDまたはerrorを待つ／ENV-R10-native-spawn-failure | 存在しないexeでENOENTを検知、PID未設定・所有照合0、集約エラーは元ENOENT1件のみでkillエラーなし、保存先削除 |
| 起動済み・早期終了 | aliveとcleanup／IR04-early-child-exit | 実PIDあり、Owned server exited、work未到達、停止確認・保存先削除 |
| 起動済み・通知待ち超過 | READY照合10秒／ENV-R10-started-without-ready | READYを出さない実子で10000ms timeoutを検知、work未到達、所有子停止・保存先削除 |
| 正常稼働と所有確認 | own/cleanup／normal-response-and-owner-cleanup | HTTP items=[]、所有PID照合、所有子停止・保存先削除 |
| 資産/HTTP/所有異常と占有ポート保護 | 既存IR02/IR03/IR04の6件 | 即時拒否・資産集約・ヘッダー/本文timeout・誤PID拒否・占有先維持、従来のassertを保持して成功 |

- **限定確認11件成功・exit0、正式結果ではない。** コマンドはプロジェクト直下で `& 'C:\Program Files\nodejs\node.exe' .\tests\browser\failure-check.cjs`。Node v20.13.1・npm10.5.2・Windows x64、2026-10-29 14:47頃。[固有JSON](./implementation-20261029-ir02-04-failure-1793252827404.json)にOS/コード状態・各ID・元/cleanupエラー・所有PID・隔離先・停止/削除結果を記録した。動的ポート・固有一時保存先のみ使用し、共有8765・通常プロファイル・利用者JSONへ接続していない。異常系で元エラーを捕捉して期待値照合することを、失敗の握りつぶしと混同しない。
- 確認時SHA-256：verification-runtime.cjs=`554c35112079c799cf0e3ec5eb12af7179468433eddb93de05bbd82adb1cce80`、failure-check.cjs=`b9472c205f7dc6919da99fe4b0d12d97273738b826a3ec3041678df29db3dad0`。旧8件/画面56項目の証跡は修正前コード状態の履歴で、今回の画面確認成功に読み替えない。
- **再発防止は実行と手順の両方へ反映した。** [非同期起動/片付けの確認ゲート](../../agents.md#非同期起動と片付けの確認ゲート)へ5状態・通知順・所有PID・元エラー・停止/片付けの独立対応を追加し、実装者/実装レビュー者のAgent定義とSkill双方から必須参照する。レビュー回数や総件数だけでは完了としない。レビュー者の読み取り専用制約は維持する。
- **再レビュー依頼：** ENV-R10の通知前後の分岐と元エラー保持、未起動時のkill回避、停止未確認時の保存先保持、状態表の実装/証跡対応、再発防止手順の整合性を確認する。正式単体は再レビュー後に試験者が実行する。共通実行処理変更の最小回帰は**R01〜R13全13親テスト**、単体01〜04の資産ドライバー変更も含めると**資産8＋共通実行13＝21親テスト**。正式32件は依然未実行で、全体コマンドは下記を維持する。再実行・資料同期・単体再レビュー・各PM承認、公式Stable適合は未完了。
- 実装者は正式単体テスト・ブラウザープローブ/画面確認・実ビルド・依存取得を再実行していない。業務コード・生成資産・exe・依存定義は変更なし。限定11件の成功は実装レビュー指摘ゼロや工程完了承認ではない。

#### 14:30以降：単体レビュー01〜04の差し戻し修正

直前レビューは重大0・軽微5。[レビュー集計](./review-20261029-1426-summary.json)、[限定baseline](./review-20261029-1426-environment-baseline-utf8.txt)、[変異M1〜M5](./review-20261029-1426-mutation-audit.json)、[M6未検知](./review-20261029-1426-M6-audit.json)、[R10/R13単独結果](./review-20261029-1426-r10-r13.txt)を参照する。レビュー限定baselineは32件中成功24・失敗2・中断6・skip0。変異6件中5件検知・全復元済みであり、正式試験とは別記録。修正前の証跡を修正後の成功へ転用しない。

| 指摘・原因区分 | 条件→ケースID | 修正した入力/状態と具体的assert | 修正後の実行・レビュー |
|---|---|---|---|
| 01・テスト不備 | 不正manifest拒否→ENV-A04 | 壊JSONは非空エラーとFullyQualifiedErrorIdのConvertFromJsonCommand識別子を照合し、置換文字U+FFFDなしも確認。残り5パターンはschema/entry拒否を照合。全6パターンでsnapshot不変・成功通知0 | 2026-10-29正式成功・再レビュー待ち |
| 02・テスト不備 | リンク先保護→ENV-A05 | linked-pathはLinked asset path、assets内linked-assetはNested or linked assetを個別照合。元の6状態とsnapshot不変・成功通知0を保持 | 2026-10-29正式成功・再レビュー待ち |
| 03・テスト不備 | 起動通知/所有照合/片付け→ENV-R08・R11・R12 | R08は0msでREADYのみ到達・work0/kill0、25msへ進めて所有3回・片付けを確認。R11も25msへ進め、timer0を追加。R12は25msでkill1、その後停止待ち9999ms未完了/10000ms拒否・未停止時削除0・元/cleanup両エラー・timer0 | 2026-10-29正式成功・再レビュー待ち |
| 04・テスト不備 | 必須JS/CSSを独立に拒否→ENV-A06 | 既存4状態に、HTML+JS2個/CSS0個とHTML+CSS2個/JS0個を追加。総数3・HTML存在・残存種別2個・欠落種別0を準備時assertし、両種必須エラー・snapshot不変・成功通知0を照合 | 2026-10-29正式成功・M6再変異待ち |
| 05・実装不備（原因調査で確定） | spawn失敗時の片付け→ENV-R10 | PID未確定/error非同期/kill=falseとserver.stopped未設定の限定失敗を原因調査者が調査。PM差戻し承認後に対象実装を修正、元のテスト期待値は維持。上記状態別根拠を参照 | 実装再レビュー指摘ゼロ・PM再開承認後、2026-10-29正式成功・単体再レビュー待ち |

- 変更コードはassets.test.cjs・assets-driver.ps1・runtime.test.cjsのみ。ドライバー標準出力をUTF-8へ統一し、例外messageとerrorIdを返す。変更は資産同期8件全体へ影響し、仮想時計ヘルパーと対象実装は不変。親テスト数32・資料467行（共通201行）は維持する。正式結果32行はすべて未実行のまま。
- 最小の再実行範囲は**資産同期8件＋R08/R11/R12の3件＝11親テスト**。下記の限定コマンドを試験者へ渡す。意図した対象外IDのskipを成功数へ加えず、各ループの完遂・中断0を確認する。ENV-R10を失敗回避のため削除/skip指定しない。11件成功だけでは32件全体の合格としない。

```powershell
& 'C:\Program Files\nodejs\node.exe' --test --test-concurrency=1 '--test-name-pattern=ENV-(A0[1-8]|R08|R11|R12)' tests\unit\assets.test.cjs tests\unit\runtime.test.cjs
```

- Node/npm版・OS/PowerShell・変更したテスト/ドライバーと対象実装のSHA-256、実行日時・コマンド・exit code・pass/fail/cancel/skip・全IDを固有ログへ保存する。依存取得は不要。正式32件の実行コマンドは下記を維持するが、ENV-R10未解決と調査状況を明示し、全体合格を保留する。
- 試験者の結果共有後に資料同期し、`/db-review` →「単体試験レビュー者」へ再レビューを依頼する。ENV-A06のM6（両種必須チェック無効化）を修正後に再検知できるか確認が必要。共有ドライバーが変わった資産同期群の過去レビュー結果は履歴として保持し、最新状態の確認に代用しない。ビルド・ブラウザー入口の未変更範囲の限定結果は修正前コード状態の証跡として保持する。
- 今回は作成のみ。実行・構文チェックコマンド・変異再実行・実装変更・ブラウザー操作は行っていない。01〜04は修正済みだが解消判定前、05は保留。公式Stable適合・正式試験・工程完了承認は未確認。

以下は初回作成時点の記録。

- 新規コードは [tests/unit](../../../tests/unit) のNode標準テスト4ファイル・共通ローダー/仮想時計1ファイル・PowerShellドライバー2ファイル。依存追加・再取得なし。対象のビルド/同期/ブラウザー確認スクリプト、業務コード、既存テストは変更していない。
- **作成32親テスト／実行0／成功未確認／未実行32。** 5ビルド＋8資産同期＋13共通実行＋5ブラウザー入口＋1依存設定。ケース名にIDを埋め込み、親内のループはランナー件数へ加算しない。既存435項目へ32行を追加し資料全体467行（共通201行）としたが、既存435の過去成功を新構成・追加32件へ転用しない。フォーム補強32親テストは従来どおり別記録で、環境単体32とは別物。
- 作成時の静的確認：対象7ファイルのエディター診断0。検索でテスト定義32件、追加Markdown32行・両CSV各32行の11列形式、共通Markdown/CSV各201行・全件CSV467行を確認した。実行・構文チェックコマンド・PowerShellドライバー検証・実効性チェックは行っておらず、実行可能性・合格は未確認。役割分離のため試験者へ引き継ぐ。
- **ENV-R10の重点確認事項（静的な疑義・不具合未確定）：** 起動失敗fixtureは実際のspawn失敗に合わせてPID未確定・非同期error通知・kill=falseを代替する。現行対象ではerrorイベント前に`alive`がPID不在を検知し、`finally`が停止不能と判断すると隔離先削除へ進まない経路が読める。テスト側で架空のPIDやkill成功を与えて隠さず、停止確認・隔離先片付けをassertする。実行していないため正式な失敗結果や原因区分は付けず、試験者はこのIDの結果を必ず個別に報告する。失敗した場合は要件・対象・fixtureを横断して原因調査者に確認し、PMの差戻し承認を経る。作成者が対象を修正したり期待値を緩めたりしない。

#### 条件→ケース→assertのカバレッジ

正本：[共通要件の非機能制約](../../requirements/common.md)、[開発環境変更の適用条件](../../design/01_アーキテクチャ・技術構成.md#開発環境変更の適用条件qa-20261029-001)、[ブラウザー試験ツール条件](../../design/01_アーキテクチャ・技術構成.md#ブラウザー試験ツールの適用条件qa-20261029-007)、[端末提供版の限定例外](../../design/01_アーキテクチャ・技術構成.md#端末提供版による限定確認の例外qa-20261029-012)。各項目の具体的入力・手順・正式結果欄は[共通処理の11列項目表](./common.md#environment-unit)を正本とし、[共通CSV](./common.csv)と[全件CSV](./all-items.csv)へ同期した。

| 要件/受入条件 | ケースID | 状態・入力/経路 | 期待値と具体的assert | 実行結果 | レビュー/変異確認 | 備考・未確認理由 |
|---|---|---|---|---|---|---|
| 構成設計：明示ツール優先・専用候補・Go通信設定 | ENV-B01〜B02 | 明示あり/なし、Go1.27.3・Node20.13.1・npm10.5.2 | 選択パスのdeepEqual、9段階順序、GOPROXY/GOSUMDB=off・GOTOOLCHAIN=local・windows/amd64・Builtパス | 2026-10-29正式成功 | 最新未確認 | 外部コマンドは代替 |
| 構成設計：不在/版/終了コード非適合で停止 | ENV-B03〜B04 | Go/Node/npm不在、旧/新版、版取得exit9 | 各エラー文、呼出履歴の正確な接頭列、preflight・後続の未到達 | 2026-10-29正式成功 | 最新未確認 | 実ツール探索・導入ではない |
| 構成設計：失敗でGo処理/成功通知を抑止 | ENV-B05 | preflight/typecheck/front/sync/vet/build各失敗 | trace件数4〜9、後続なし、Builtなし、作業ディレクトリ復元 | 2026-10-29正式成功 | 最新未確認 | 真の型検査/vet/build実行は別 |
| 構成設計：資産集合/内容一致、旧名除外、範囲保護 | ENV-A01〜A02 | 前回manifestあり/空保存先、source不在preflight | 実ファイル集合・SHA256・旧名不在・空gitkeep/ソース/他領域番兵保持・一時記録残存なし | 2026-10-29正式成功 | 最新未確認 | 実スクリプトを一時rootへ適用 |
| IR-01・構成設計：非空自動採用拒否、手編集/不明/リンク保護 | ENV-A03〜A05 | manifest欠落/不正、余剰/欠落/編集、入れ子/リンク属性 | 拒否メッセージと一時root全ファイルsnapshot不変 | 2026-10-29正式成功 | 01/02再レビュー待ち | リンクは属性を代替、OS実リンクは未検証 |
| 構成設計：必須資産・読取/同期/照合失敗で停止 | ENV-A06〜A08 | HTML/JS/CSS欠落、read/copy例外、コピー後hash差 | 必須条件拒否、元エラー、成功通知0、新manifest未確定 | 2026-10-29正式成功 | 04/M6再変異待ち | コピー後全体ロールバックは要求しない |
| IR-02・構成設計：拒否捕捉・資産タイムアウト | ENV-R01〜R02 | 即時例外・非同期拒否・成功・永続pending | 2エラー文、成功完了、9999ms未完了/10000ms拒否、timer0 | 2026-10-29正式成功 | 最新未確認 | 仮想時計、Nodeランナーが未処理拒否も検出 |
| IR-03・共通要件：HTTP本文まで10秒 | ENV-R03〜R05 | JSON/text、status500、redirect、ヘッダー/本文停止、network/JSON例外、不正形式 | 具体値、redirect=error、未読、9999/10000msのAbort、元例外保持、timer0 | 2026-10-29正式成功 | 最新未確認 | fetch代替、OS実時間の実測ではない |
| IR-04・構成設計：子生存と待受所有 | ENV-R06〜R07 | 正常PID4321、空/複数/非配列/壊JSON/別PID/別住所、不正port、query例外/途中終了 | IPv4/PID/port完全一致、PS実体・10秒設定、不正時拒否/不要query0 | 2026-10-29正式成功 | 最新未確認 | OSのGet-NetTCPConnectionは代替 |
| 構成設計：隔離・起動通知・使用中port拒否・所有子だけ片付け | ENV-R08〜R12 | 正常、使用中、socket失敗、同期throw/非同期error通知前後/早期終了/READYなし、所有誤り/work失敗、kill/削除失敗 | R10の集約1件・元例外同一性/状態固有エラー・kill0/0/0/1は上記RR01/RR02状態表を正とする。他は確認3回、分割stdout復元、work抑止、指定先削除、元/cleanup両エラー、timer0 | 2026-10-29 15:30正式成功（R01〜R13回帰済み） | 前回03解消。最新再レビューでRR01/RR02解消・6/6変異検知 | 共有fixture変更後の回帰成功。実プロセス/ポート競合の全タイミングは別 |
| 構成設計：コード状態・エラー証跡 | ENV-R13 | 入れ子AggregateError、5ファイルfixture | 全名前・SHA256・OS/Node・内外エラー文を比較 | 2026-10-29正式成功 | 最新未確認 | 証跡の実ファイル保存は入口の代替writeを観測 |
| 構成設計：両channel・版・プローブ失敗時停止 | ENV-P01〜P03 | 正常両版、Node/tool非適合、両channel別の5障害 | 起動順・headless/15秒・42評価・close・exit1/後続抑止 | 2026-10-29正式成功 | 最新未確認 | 実Chrome/Edge互換性を保証しない |
| 構成設計：非適合/資産差/port/起動失敗を記録し公式判定分離 | ENV-P04〜P05 | 版不一致・dist差、owned/launch例外 | 不要起動0、failed/exit1、checks0、formal=false、officialStable=unverified、排他wx | 2026-10-29正式成功 | 最新未確認 | 正常UI56項目は単体対象外 |
| 構成設計：具体版・依存分離・取得設定 | ENV-C01 | frontend/browser manifest・lock・npmrc現物 | Node/npm/TS/Vite/Playwright厳密版、3依存集合/結線・公式取得元・sha512文字列形式・専用cache/engine-strict等 | 2026-10-29正式成功 | 最新未確認 | integrityの実体照合・全推移依存engineの実適合は別 |

#### 単体で完了としない条件

以下は適用外ではなく、変更全体に必要な**別途未確認条件**。過去の実装者限定成功は参考にとどめ、正式合格に代用しない。

- 固定ロックからの実再導入、推移依存全体のNode/npm対応・Windowsネイティブ依存、パッケージintegrity実体、共有設定を変更していないことの実環境照合。再取得が必要なら新たなPM承認を得る。
- 実TypeScript/Viteビルド・Go vet/exeビルド・埋込み内容の照合。ENV-Bは呼出順/停止制御、ENV-Aは同期処理単体であり、exe内部の資産や実ツール動作の証明ではない。
- 実ブラウザー9画面・申込6パターンのラベル/属性/ID/前後値・101コードポイント拒否/再編集/戻る保持・詳細リンク・ページ通信監視、実PID所有/競合・ブラウザープロファイル隔離・実OS上の片付け。単体のブラウザースタブを描画や実通信の成功へ読み替えない。
- 端末側最新版証跡と公式Stableの照合、公式Stable版上の正式試験。QA-012は実装者限定例外であり、今回の単体試験を端末提供版の正式画面試験へ拡張しない。
- 既存フロントエンド50親テスト（フォーム補強を含む）の新構成での正式再実行・資料同期・再レビュー。バックエンド業務コードに差分がないため今回新規Goケースは追加しないが、環境差分の回帰範囲は試験者/レビュー者が確認する。Go既存単体の全体コマンドへ結合試験が混在する場合は、そのまま実行して単体合格としない。
- OSリンク/実アクセス拒否/保存媒体障害/競合中資産変更/manifest原子的置換の故障注入/ブラウザーが終了不能な状態は、本単体セットでは未検証。これらを全体網羅済みとせず、後続の対象範囲整理へ残す。

#### 単体試験者への実行依頼

実際のNode/npm実体・版を確認してから、プロジェクト直下で追加4ファイルを**一度のランナー**に指定する。追加依存は不要で、nvm/npx/npm install/ブラウザー導入CLIは使用しない。32件の定義数は静的な数であり、実際のランナー出力と全IDを照合する。

```powershell
& 'C:\Program Files\nodejs\node.exe' --version
& 'C:\Program Files\nodejs\node.exe' 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' --version
& 'C:\Program Files\nodejs\node.exe' --test --test-concurrency=1 tests\unit\build.test.cjs tests\unit\assets.test.cjs tests\unit\runtime.test.cjs tests\unit\browser-tools.test.cjs
```

期待版は `v20.13.1`／`10.5.2`。試験者は上記コマンドの標準出力/エラー・終了コード、全ID、pass/fail/skip、実行日時・OS・Node/npm/PowerShell版、対象/テスト/依存ロックのSHA256、固有の保存ログ先、一時フォルダーの片付け結果を報告する。32追加分の結果を過去435項目やフォーム32件へ無条件に合算しない。失敗はスキップせず作成者へ戻す。結果を受領後、作成者がMarkdown/CSV/索引/引継ぎを同期し、その後 `/db-review` →「単体試験レビュー者」へ実効性チェックとレビューを依頼する。

既存フロントエンド回帰は `frontend` で `node --test tests\unit\model.test.cjs tests\unit\settings.test.cjs tests\unit\api.test.cjs tests\unit\form.test.cjs` の4ファイルが対象（明示実体・版確認は同じ）。これは今回新規32件の実行とは別集計。既存バックエンドの対象ファイル/親テストは本資料の既存指定と差分を確認し、結合試験ファイルを無断で単体対象へ加えない。作成者はどちらも実行していない。

### IR-02〜IR-04差し戻し修正

- **次担当：実装レビュー者（`/db-review` →「実装レビュー者」）。** 直前のレビューは重大0・軽微3。下表はいずれも**実装不備**であり、実装者として修正・限定検証を実施した。再レビュー前のため指摘解消・実装フェーズ完了とは判定しない。以下の旧引継ぎはその時点の履歴として保持する。

| 指摘 | 問題 | 修正内容 |
|---|---|---|
| IR-02 | 資産検証Promiseの拒否が最後の集約まで未処理となり得る | 生成直後に拒否ハンドラーを付け、期限付きで集約。画面確認途中の失敗時もブラウザー終了後に回収し、元エラーと片付けエラーを両方記録 |
| IR-03 | 台帳取得のfetch・本文読込みに期限がない | HTTPヘッダーからJSON本文まで同じ10秒のAbortControllerで中断し、所有exe停止・隔離データ削除へ進む |
| IR-04 | 空きポート検査後に別サーバーの200を採用し得る | 所有子のbind成功通知・生存・待受アドレス/ポート/PIDを照合。HTTP応答後、ブラウザー起動後かつページ接続前、確認後にも再照合。所有不明は失敗し、他PIDを停止しない |

- 対象：[限定画面確認](../../../tests/browser/limited-check.cjs)、[共通実行処理](../../../tests/browser/verification-runtime.cjs)、[異常時限定確認](../../../tests/browser/failure-check.cjs)。業務ソース・依存定義/ロック・生成資産・exeは変更していない。追加取得・ブラウザー更新・共有設定変更・正式試験は行っていない。
- 最終コードの証跡：[異常時8件](./implementation-20261029-ir02-04-failure-1793249942366.json)、[プローブ](./implementation-20261029-ir02-04-probe.txt)、[両ブラウザー56項目](./implementation-20261029-ir02-04-1793249987350.json)。プローブは13:57頃、最終コードの再確認は2026-10-29 13:59〜14:00 JST。Windows x64、Node 20.13.1／npm 10.5.2／Playwright 1.64.1、Chrome 156.0.8078.48／Edge 156.0.4314.42、headless。OS詳細・コード/ロックSHA-256、限定画面確認のexe/資産SHA-256と所有PID・照合日時・片付け結果はJSONに記録した。
- 実行はプロジェクト直下で明示Node実体から `tests\browser\failure-check.cjs` → `tests\browser\probe.cjs` → `tests\browser\limited-check.cjs` の順。8件は即時拒否の別Nodeプロセスでの捕捉、資産status/hash/bodyエラー集約、ヘッダー停止・本文停止、誤所有PID、子の起動途中終了、使用済みポート拒否と既存サーバー維持、正常所有/後片付け。異常系では期待した例外内容と、所有子停止・隔離先削除・使用ポート解放をassertした。HTTP期限は150msを指定して100ms以上3秒未満をassertした限定検証で、本番10秒の実測・全競合タイミング再現・実ブラウザーへの壊れた資産配信の正式試験ではない。
- 最終コード前の限定成功も[初回異常時8件](./implementation-20261029-ir02-04-failure-1793249623348.json)・[初回56項目](./implementation-20261029-ir02-04-1793249692038.json)として保持する。元の56項目JSON・まとめ・プローブログは上書きしていない。各実行は別ファイルを排他的に作成する。
- 13:56〜13:58の[中間異常時8件](./implementation-20261029-ir02-04-failure-1793249794898.json)・[中間56項目](./implementation-20261029-ir02-04-1793249843052.json)も保持した。その後、起動・終了待ちのポーリング自体が期限切れ後に残らないよう有限待機へ変更し、上記の最終コードで再確認した。14:00:46 JSTに最終JSON内の全コード/ロックハッシュを現物と再照合し一致、記録された子PIDの残存0・全隔離先削除・8765待受0・Playwright一時プロファイルを引数に持つChrome/Edgeプロセス0を確認した。exe SHA-256は `ce2c9a7ea625320cc860e7ea99fd7191d5e37b43385ce54d5a37f035eb72a53c` のまま。
- 13:53〜13:54 JST頃に公式情報を再取得した。[Chrome公式API](https://versionhistory.googleapis.com/v1/chrome/platforms/win64/channels/stable/versions/all/releases?filter=endtime=none&order_by=version%20desc&pageSize=3)は157.0.8103.27（fraction 0）、157.0.8103.26／156.0.8078.75（各0.005）、[Edge公式API](https://edgeupdates.microsoft.com/api/products?view=enterprise)はStable/Windows/x64 156.0.4314.50。導入実体は両方とも以前のPM申告版から変更なし。端末側最新版表示は13:24頃のPM申告でAI直接観測ではない。QA-012・013の限定例外を継続し、fraction 0を配信中最新版とは断定しない。公式最新Stable適合は未確認のまま。
- 対象3スクリプトのエディター診断0、`git diff --check`成功（既存作業ツリーのLF→CRLF予告のみ）。正式結果欄・件数へ加算せず、再レビューとPMの工程判断を別途必要とする。

### ブラウザー試験ツール導入とStable版照合

- **最新の引継ぎ先：実装レビュー者（`/db-review`）。** QA-012例外設計のレビュー重大0・軽微0後、PMが設計完了・実装再開を承認した(QA-20261029-013)。両ブラウザーのプローブ成功後、既存exeを隔離LOCALAPPDATA・新規ブラウザーコンテキストで起動して限定確認した。以下の設計者への引継ぎ・未実施・停止記録は各時点の履歴。
- Chrome `156.0.8078.48` / Edge `156.0.4314.42` を各channelでheadless起動し、版・ページ生成・JavaScript評価・終了を確認した。実体・一時プロファイル・PID・終了/片付けは[プローブログ](./implementation-20261029-playwright-probe.log)へ記録。端末側「最新」は2026-10-29 13:24頃のPM申告であり、AIの表示直接観測とは区別する。
- [限定確認まとめ](./implementation-20261029-limited-summary.log)と[JSON証跡](./implementation-20261029-limited.json)に、各ブラウザー28項目・計56項目の期待値/結果、ID・ラベル対応・変更前後値、コード/ロック/資産/exeハッシュ、コマンド、通信観測、後片付け、未実施範囲を保存した。9画面・新規/変更/廃止×回線/ルーター・101コードポイント拒否/再編集・戻る値保持・詳細遷移・CSS/JS内容一致は成功、監視した外部ページ要求/資産失敗/ページ例外は0。保存JSONとプロファイルは利用者のものを使わず、所有exe停止・一時保存先削除・待受/試験ブラウザープロセス残存0を確認した。
- 再取得した公式Stable情報と導入版は不一致のため、**端末提供版での実装者限定確認：成功／公式最新Stable適合：未確認**と分離する。正式ケース・正式結果欄は更新せず、正式試験・リリース・環境変更全体の実装完了承認を意味しない。アプリ業務ソース・依存・生成資産は今回変更せず既存exeを使用した。実装レビュー後も残件と工程可否のPM判断が必要。

- **最新の引継ぎ先：設計者（`/db-designer`）。** 2026-10-29 13:24:55の標準配置実体はChrome `156.0.8078.48`、Edge `156.0.4314.42` のまま。PMは両方のバージョン情報で同じ版が「最新」と表示されると回答した（表示自体をAIが操作確認したものではない）。公式Stableへの適合は未確認であり、配信制御や段階配信を原因と断定しない。
- PMは「端末へ提供されている最新版で限定確認し、公式最新Stableへの適合は未確認として別記する」案の設計者への引継ぎを承認した(QA-20261029-011)。設計者は共通要件の対象ブラウザーと構成設計の停止・限定確認・正式判定の関係を整理し、必要なPM仕様確定と設計レビューへ進める。要件・設計の正本は今回変更していない。設計レビューと必要なPM実装着手承認までは実装者の起動・画面確認を再開せず、正式試験・実装完了とも扱わない。以下の更新待ち記録は過去の経緯。

- QA-20261029-007の変更分設計レビューは重大0・軽微0と報告され、PMは設計完了・実装着手(QA-20261029-008)と今回の依存取得(QA-20261029-009)を別々に承認した。
- [専用パッケージ](../../../tests/browser/README.md)に `@playwright/test`・`playwright`・`playwright-core` の `1.64.1` を分離導入した。Node `20.13.1`・npm `10.5.2`、厳密engine検査付きinstall/ci、ロックと実体の版・公式取得元・integrity、全依存ツリー、ローカルCLIを確認した。アプリ依存・業務ソース・資産は変更せず、ブラウザー取得・更新・共有設定変更は実施していない。
- [導入証跡](./implementation-20261029-playwright-setup.log)にコマンド・環境・期待値/結果・ロックSHA-256・公式参照を記録した。Chromeの導入版 `156.0.8078.48` は公式の稼働中Stableリリース参照と一致せず（段階配信のためAPI最上位のfraction 0を配信中最新版とは断定しない）、Edge `156.0.4314.42` も公式Stable/Windows/x64の `156.0.4314.50` と不一致。最新Stable適合を確認できないため設計どおり停止した。
- 両ブラウザーの実起動・ページ生成・JavaScript評価・終了、9画面・申込6パターン・値保持・資産/通信監視は未実施。設定・画面ケースも未作成。旧ツール非互換が新ツールで解消したとはまだ判定せず、正式試験や実装完了へ転用しない。
- PMは組織で許可されたブラウザー更新後に現要件のまま再確認する方針を選択した(QA-20261029-010)。AIは更新・企業ポリシー変更・要件緩和を行っていない。更新完了の連絡後に公式Stable情報を取り直し、実体・版照合、実装者の限定確認、実装レビューへ戻る。更新は未確認であり、今回はここで停止する。以下は過去の調査・修正の履歴。
- 2026-10-29 13:23の再開依頼後にも実体の版と公式情報を再確認したが、Chrome/Edgeの導入版は上記から変わっていない。更新完了は確認できず、起動・画面確認のブロックを維持した。再照合値は同じ[導入証跡](./implementation-20261029-playwright-setup.log)の末尾へ追記した。

### IR-01再レビュー後の画面検証環境確認

- 実装レビュー者はIR-01解消・重大0件/軽微0件と報告した。ただし対象Edge/Chrome・試験ツール具体版の確認が残り、開発環境変更全体の実装フェーズ完了判定は保留。以下はその未確認を解消するための実装者による環境調査であり、正式試験ではない。
- 導入済みChrome `156.0.8078.48`、Edge `156.0.4314.42` の実体を確認した。標準のインストール先は確認できたが、最新安定版であることの照合は未実施。
- VS Code拡張内の既存Playwright `1.15.0`（Node要件 `>=12`）をNode `v20.13.1` から明示パスで読み込めた。しかしChromeの起動プローブが `Unknown target type: browser_ui` で終了したため、Node要件適合だけでは現行ブラウザーの操作適合を保証できない。続くEdge起動は未実施、アプリの画面確認も未実施。
- [環境調査ログ](./implementation-20261029-browser-tooling.log)に版・実体・実行経路・失敗・残範囲を記録した。アプリ、依存定義/ロック、ブラウザー、拡張のコードを変更せず、依存取得・nvm実行も行っていない。既存の内蔵ブラウザー確認を対象ブラウザー成功へ読み替えない。
- 構成設計の非適合時の扱いに従い、次は `/db-tech-investigator` でNode 20.13.1と対象Edge/Chromeに適合する具体的な試験ツール版・実行/取得経路を検討し、PM決裁を得る。新しい依存をAIだけで確定・取得しない。対応環境準備後、実装者の限定画面確認と再レビューへ戻り、正式試験は別工程・PM承認を維持する。今回の結果からアプリの設計/実装不備を推定しない。

### IR-01差し戻し修正（再レビュー前の記録）

- 実装レビューは重大0・軽微1（IR-01、実装不備）。生成資産名だけで既存ファイルを上書き・削除し、手編集を保護できない指摘を受けた。以下は修正・実装者確認であり、指摘解消の再レビュー判定ではない。
- PM承認(QA-20261029-006)で確認済み3資産の相対パス・SHA-256を初回基準として登録した。生成記録は `backend/web-assets-manifest.json` に置き、`go:embed web` の外に保持する。空の新規埋込み先以外は、記録なしで現物を信頼するフォールバックを行わない。
- `build.ps1` はフロントエンドビルド前に `sync-web-assets.ps1 -ValidateOnly` を呼び、同期本体でも変更前に記録と現物を再照合する。同期・最終照合に成功したときだけ記録を置換する。保存失敗はビルド失敗として扱い、途中状態を黙って再登録しない。
- [IR-01確認ログ](./implementation-20261029-ir01.log)に、現行JS・旧JS・HTMLの手編集、未登録の旧/現行資産、資産欠落、記録欠落・不正JSON・重複パスの9条件を記録した。各条件で事前検査と同期本体の双方が拒否し、変更前後の全ファイル集合・内容と記録が一致することを確認した。正常な旧資産除外、記録更新後の再同期、空フォルダー初期化も確認した。
- 修正後の型検査・Viteビルド・資産同期・Go vet・exeビルドと記録再読込みが成功した。アプリの業務ソース・フロントエンドテスト・依存版はIR-01で変更していないため、以前のフロントエンド50件ログは前回の実装者回帰として保持し、今回新たに正式再実行したとは記録しない。対象ブラウザーと試験ツール具体版の未確認は継続する。
- 実際のビルドでも埋込みJSを排他ロックした読取り失敗を確認し、事前検査で停止してフロントエンド/Goビルド・成功通知へ進まないこと、exeとフロントエンドHTMLのハッシュが不変であることを同ログに記録した。ロック解放後は基準記録との再照合が成功した。隔離検証で発見したWindows PowerShellの一時記録置換エラーは修正・全条件再実行済みで、途中の失敗もログから省略していない。
- 次は `/db-review` → 実装レビュー者へIR-01の再レビューを依頼する。正式ケースの作成・実行や試験結果欄の更新は後続担当に委ねる。ローカル記録を紛失した非空環境は、[READMEの復旧方針](../../../README.md)に従いPMが確認した一覧・SHA-256を用い、手編集を生成物と誤認して自動登録しない。

### 初回実装時の記録（IR-01修正前）

- 設計再レビューでDR-01解消・指摘ゼロの報告後、PMは変更分の設計完了・実装着手を承認した(QA-20261029-003)。依存取得と生成資産同期の範囲も別途承認済み(QA-20261029-004・005)。
- 新しい対象状態はNode 20.13.1・npm 10.5.2・TypeScript 5.9.3・Vite 6.4.1。Rollup 4.66.0・esbuild 0.25.12を含む推移依存をロックした。全78依存の取得元・integrityとNode/npm要件を走査し、Windows x64に適用される19エントリ（ルートを含む）の適合を確認した。Linux専用の任意依存 `@napi-rs/lzma-linux-x64-gnu` はNode要件を満たさないが、OS条件によりWindowsには非適用・未導入であり、互換性を主張しない。未使用の任意peerと他OS用任意依存も導入済みとは扱わない。
- 承認済み接続設定で `npm ci --engine-strict --no-audit --no-fund` による再導入が成功。[ツールチェーン確認ログ](./implementation-20261029-toolchain.log)にコマンド・版・ロック検査・ビルド結果を保存した。途中のシェル引用符エラーと、OS条件を分けずに走査した初回エラーも履歴として含み、後続のWindows x64向け判定と区別して読む。
- ビルドコマンドはプロジェクト直下から `.\scripts\build.ps1 -GoExe 'C:\Users\80970458\AppData\Local\Programs\Go1.27.3\go\bin\go.exe' -NodeDirectory 'C:\Program Files\nodejs'`。型検査・Viteビルド・資産同期・Go vet・Windows x64 exeビルドを確認した。Goサーバー/保存/APIのソースは今回変更していないため、その業務ロジックの正式全体再実行結果は追加しない。
- フロントエンド回帰は `frontend` から `node --test tests\unit\model.test.cjs tests\unit\settings.test.cjs tests\unit\api.test.cjs tests\unit\form.test.cjs` を実装者が実行し、50 tests / 50 pass / 0 fail / 0 cancelled / 0 skipped。UT-FF-001〜032を含む[実装者回帰ログ](./implementation-20261029-frontend.tap)を保存した。正式な単体試験者の結果欄や既存435項目の成功数へ加算しない。
- DR-01は旧資産19ファイルと検証用JS/CSSがある状態からビルドし、旧資産除外・現行3ファイルの相対パス/SHA-256一致を確認した。空の `.gitkeep` は追跡用に保持し、Go埋込みと比較から除外する。[最終資産確認ログ](./implementation-20261029-assets-final.log)には隔離fixtureでの一致・旧資産除外・未知ファイル拒否・排他ロック失敗、実際のビルドでの読取り失敗時停止を記録した。初回限定確認は[初回ログ](./implementation-20261029-assets.log)として分離した。
- ブラウザー確認の経路はVS Code統合Playwrightツール（アプリのNode依存には追加していない）。ブラウザーはCode 1.140.0 / Electron 43.7.3 / Chromium 150.0.7871.250。これは指定の最新安定版Edge/Chromeではないため、正式対象ブラウザー・ブラウザー試験ツール具体版の検証ゲートは未完了とする。限定確認内容と具体値は[ブラウザー確認ログ](./implementation-20261029-browser.log)を参照。
- 次担当は、実装レビュー後のPM承認を経て、試験作成者が資産同期・版不一致・失敗停止・ブラウザー検証のケースと証跡対応を整備し、試験者が正式実行する。Node 24.21.0での再実行待ちは従来環境の記録であり、新構成では今回変更後のNode 20.13.1依存状態で正式再実行・結果同期・レビューが必要。過去結果を読み替えない。

## 2026-10-23：フォーム回帰テスト補強の引継ぎ

- 本会話で追加外観の実装再レビュー指摘ゼロを報告後、PMが追加分の実装完了・既存単体一式の再実行を承認。試験者によるGo親27件（サブテスト込み143件）・フロントエンド18件は成功した。ただし単体レビューで旧エラー表示ロジックを再導入しても18件成功し、1改変中0件検知としてテスト不備で差し戻された。
- [form.test.cjs](../../../frontend/tests/unit/form.test.cjs) にフォーム回帰32テストを作成。新規/変更/廃止×回線/ルーターの確認画面で属性ラベル・値（変更は変更前後）を照合するUT-FF-027〜032を追加した。作成者は実行していない。追加6件を含む現行フロントエンド全体の実行を単体試験者へ依頼した。既存435項目の2026-10-22結果や過去の実行結果へ合算しない。

## 2026-10-28：assert補強前の現行フロントエンド実行報告

- 会話上、単体試験者から現行フロントエンド全体50件成功・失敗0件・skip 0件、Node.js v20.13.1での実行と報告された。実行コマンドは `node --test tests\unit\model.test.cjs tests\unit\settings.test.cjs tests\unit\api.test.cjs tests\unit\form.test.cjs`。資料指定のNode.js 24.21.0とは異なる。
- 当時の実行ログは保存されておらず、会話上の報告に留まっていた。その後assert補強が入ったため、この報告は補強後の証跡として流用しない。

## 2026-10-28 11:41：assert補強後のフロントエンド全体実行

- 実行者: 単体試験者。実行時の作業ツリーにある実装・テストを対象とした。テストコード/実装コードは編集していない。
- コマンド: `node --test tests\unit\model.test.cjs tests\unit\settings.test.cjs tests\unit\api.test.cjs tests\unit\form.test.cjs`（`frontend` ディレクトリから実行）。
- 環境: Node.js v20.13.1。プロジェクト指定Node.js 24.21.0と異なるため、指定環境での確認は未完了。
- 結果: 50 tests / 50 pass / 0 fail / 0 skipped。TAPログにUT-FF-001〜032の各テスト名と成功結果を含む。補強後の新assertを含む結果である。
- 永続ログ: [run-20261028-1141-frontend.tap](./run-20261028-1141-frontend.tap)。435項目の2026-10-22正式成功数には加算しない。
- レビュー者はこの実行結果とケースIDを確認した。変異確認2件は検知したが、指定Node.js環境との差異は残るため、工程完了扱いにはしない。

### 受入条件からassertへのカバレッジ表

既存フォーム26テストを含むフロントエンド44件は、前回の単体試験者実行で成功と報告されたが、当時の実行ログは保存されていない。直近レビューでは必須チェックのlocation/detail除外、全属性同一変更の拒否無効化、1コードポイント拒否を各該当ケースが検知した。一方、新規確認画面の属性値を誤表示させる変異は既存26テストで検知されなかったため、UT-FF-027〜032を追加した。その後のassert補強を含む現行フロントエンド50件の実行証跡は、上記2026-10-28 11:41のTAPログに記録した。

| 要件/受入条件 | ケースID | 状態・入力/手順 | 期待値と具体的なassert | 実行結果 | レビュー/変異確認 | 備考 |
|---|---|---|---|---|---|---|
| [F3受入条件: 前後空白除去後101コードポイントを拒否し、入力値を保持](../../requirements/f3-order-submission.md) | UT-FF-001, 005, 009, 013 | 新規/変更×回線/ルーター。101補助平面文字を3欄へ入力して確認、各欄を102文字へ再編集し再描画 | 3欄のエラー状態、文字数、拒否直後101文字列と再編集後102文字列の保持、全体通知解除、通信0件 | TAPログで各ケース成功 | 同長別値への置換変異をUT-FF-001で検知 | [実行ログ](./run-20261028-1141-frontend.tap) |
| [F3受入条件: 欄単位で入力エラーを更新し有効な欄だけ解除](../../requirements/f3-order-submission.md) | UT-FF-002, 006, 010, 014 | 3欄を101文字で確認後、欄ごとに有効値・空白のみ・再度有効値を入力 | 全欄のエラー状態、該当欄のみ解除、空白再入力時のエラー、文字数、通信0件 | TAPログで各ケース成功 | 個別の変異確認は未記録 | [実行ログ](./run-20261028-1141-frontend.tap) |
| [F3受入条件: 前後空白除去後1〜100コードポイントを許可し、確認から入力へ戻って値を保持](../../requirements/f3-order-submission.md) | UT-FF-003, 007, 011, 015, UT-FF-023〜026 | 100コードポイント値で確認・入力へ戻る。追加4ケースは各フォームの各属性を1コードポイントにして確認 | 100許可・未加工値保持、最小長1文字の確認遷移、通信0件 | TAPログで各ケース成功 | 既存の1コードポイント拒否変異はUT-FF-023〜026で検知 | [実行ログ](./run-20261028-1141-frontend.tap) |
| [F3受入条件: 新規の初期種別未選択、種別別項目表示、切替後の状態初期化](../../requirements/f3-order-submission.md) | UT-FF-004, 008, 012, 016 | 新規/変更×回線/ルーター。入力エラー表示後に反対の種別へ切替 | 初期未選択、切替後の値・通知・エラー初期化、種別別ラベル、必須エラー再表示、通信0件 | TAPログで各ケース成功 | 個別の変異確認は未記録 | [実行ログ](./run-20261028-1141-frontend.tap) |
| [F3受入条件: 変更で全属性が同一なら確定できない](../../requirements/f3-order-submission.md) | UT-FF-017 (回線), UT-FF-018 (ルーター) | 変更画面で全属性を既存値と同一にして確認 | 確認へ進まない、変更不可エラー、入力値とフォーカス維持、通信0件 | TAPログで各ケース成功 | 全属性同一拒否変異をUT-FF-017/018で検知 | [実行ログ](./run-20261028-1141-frontend.tap) |
| [F3受入条件: 必須欠落・空白だけは確定できない](../../requirements/f3-order-submission.md) | UT-FF-019〜022 | 新規/変更×回線/ルーターで、各属性を個別に空欄/空白のみとし、他属性は有効値 | 確認へ進まない、該当属性エラーとフォーカス、invalid状態・入力値、通信0件 | TAPログで各ケース成功 | location/detail必須チェック除外変異を検知 | [実行ログ](./run-20261028-1141-frontend.tap) |
| [F3受入条件: 新規/変更/廃止の属性が確認画面に正しく表示される](../../requirements/f3-order-submission.md) | UT-FF-027〜032 | 新規/変更/廃止×回線/ルーター。申込確定前に確認画面へ進む | 申込種別・リソース種別・リソースID、属性ラベルと値、変更前/変更後を各ケースで照合。API要求0件 | TAPログで各ケース成功 | 申込種別誤表示をUT-FF-027で検知。値誤表示も既存変異で検知 | [実行ログ](./run-20261028-1141-frontend.tap) |

| 観点（各4組） | 入力・手順 | 比較する結果 |
|---|---|---|
| 不正なまま再編集 | 3欄へ補助平面文字101個→確認→各欄102個→再描画 | 全欄のエラー文・表示・aria-invalid・aria-describedby・文字数・入力値を維持。古い全体通知は編集時に消える |
| 欄ごとの訂正 | 3欄101個で検証後、1欄ずつ ` valid ` →空白のみ→ ` valid ` | 有効欄だけ解除、未訂正欄のエラー保持、空白再入力時のエラー再表示。文字数は前後空白除去後 |
| 検証前と上限正常値 | 初期空欄→101個入力（確認前）→確認→前後空白付き100個へ訂正→確認→入力に戻る | 確認前は欄エラーなし、確認時は101個を拒否、100コードポイントを許可、戻りで未加工入力を保持 |
| 種別の切替 | 不正入力を検証→反対種別へ変更→再確認 | 値・通知・検証表示を初期化、切替後の正しい項目ラベル、再確認で空欄エラー。変更では対象解除後に選択済み資源を事前設定 |
| 必須の最小/欠落境界 | 対象の1属性だけを空欄/空白のみ（残り2属性は有効）→確認。各属性を個別に ` x `（残り2属性は有効）→確認 | どの欄でも空欄・空白のみは該当欄のエラーを表示して確認画面へ進まず、1コードポイントはエラーなしで確認へ進む |

- 既存の[ソース読込ヘルパー](../../../frontend/tests/unit/load-source.cjs)を再利用する。実ソースの `FeatureScreens.render` とフォーム・入力・種別変更・戻るイベントを偽DOMで駆動する。変更対象はfixtureとして内部フォーム状態のresourceだけを設定し、検証状態・結果・イベントハンドラーは置き換えない。対象検索ダイアログやAPIの連携試験ではない。
- 偽DOMのselectorはIDだけに限定し、未登録イベントの発火や無効要素への操作は失敗にする。通信要求数0を各ケースで検証。CSS実計算色・実ブラウザー描画・実操作はこの補強に含めない。
- 試験者への依頼：補強後のフロントエンド50件はNode.js v20.13.1で実行済み、[ログ](./run-20261028-1141-frontend.tap)あり。指定環境Node.js 24.21.0で同一コマンドを再実行し、環境差異を解消できるか確認する。作成者は実行しない。
- 再レビュー者への依頼：既存の必須/最小長/全属性同一拒否の変異確認に加え、新規/変更/廃止×回線/ルーターの確認表示値を誤らせる変異をケースIDと対応づけて確認し、必ず復元する。保存ログ・ケース別結果・資料同期が未完了なら工程完了を推奨しない。
- 2026-10-28のレビューで変更申込の「全属性同一」条件がフロントエンド単体で未確認と判明したため、UT-FF-017/018と本表を追加した。前回の検知率・復元後実行結果は追加2件の正式実行証跡ではない。
- 2026-10-28の再レビューで、空欄/空白のみを拒否して確認画面へ進まないことと、最小1コードポイントを許可するフォーム境界が未検知と判明したため、UT-FF-019〜026と該当するカバレッジ行を追加した。作成者は実行していない。
- 2026-10-28の再レビュー指摘を受け、カバレッジ表のUT-FF-019〜026の入力手順・assertをテストコードに合わせて修正した。UT-FF-019〜022は属性を1欄ずつ不正にし、他2欄を有効にする。UT-FF-023〜026も最小長を各属性1欄ずつ検証する。作成者はテストを実行していない。
- 2026-10-28の再レビューで、申込確認画面の属性表示を誤らせる変異が既存フォームテストを通過したため、UT-FF-027〜032を追加した。新規・廃止では全属性のラベル/値、変更では変更前後を照合する。現行フロントエンド全体50件の成功報告を受けたが、保存ログ・ケース別変異結果が未確認であり、レビュー完了を保留する。
- 2026-10-28の単体レビューで、確認画面の申込種別誤表示と101コードポイント拒否後の同長別値への置換が未検知と判明。UT-FF-027〜032に申込種別・リソース種別・リソースIDの期待値assertを追加し、UT-FF-001/005/009/013で拒否直後の入力値保持を比較するよう補強した。既存の50件成功報告はassert補強前の履歴であり、補強後の実行結果ではない。現行フロントエンド全体を再実行し、レビュー者に再確認を依頼する。

## 単体試験で使う対象の区別

- DB製品は使用しない。「クエリ」はURLの検索条件やページ指定でありSQLではない。検索・集計はメモリ上の配列に対する処理。
- 保存試験の一部では、一時フォルダーへの実際のJSON書込みと読取りを行う。製品の保存先は使わない。これを「保存はすべて偽物」と説明しない。
- フロントエンドの通信はテスト用関数へ差し替え、POSTやエラーを模擬する。実サーバーへ接続せず、ヘッダー設定を確認しただけでバックエンドの拒否機能まで合格にしない。
- 設定は代替の画面要素・メモリ上の保存領域を使い、選択・保存イベントを呼ぶ。実ブラウザーでの描画や設定の実保存を確認した試験ではない。
- 10秒打切り試験は、タイマーの設定が10000ミリ秒であることと中止処理を確認する。実時間の性能試験ではない。
- 詳細は[共通の用語と試験範囲](./guide.md#用語と事前データ)を参照する。関数名・JSONキー・ID・具体的な入力値は技術的な識別子として残し、説明だけを平易化する。
- 試験データ欄は全435項目を具体化した。共通の初期値は[共通データ定義](./guide.md#共通データ定義)、行ごとの入力・型・変更箇所は機能別項目表とCSVで確認する。`"20"`と数値20、nullと空文字・空配列は区別する。
- [自作の手順図](./images/unit-test-flow.svg)は「準備→関数呼出し→結果比較」を示す説明用画像。製品画面の手動操作や、実行済みの証跡ではない。

## 現在の状況

| 版・確認対象 | 通常実行 | 実効性チェック | 判定 |
|---|---|---|---|
| 初回 | Go24件（サブテスト込み105件）・フロントエンド18件成功 | 3改変中1件検知 | 2件のテスト不足で差し戻し |
| 再送・保存補強後 | Go25件（サブテスト込み110件）・フロントエンド18件成功 | 前回の検知漏れ2改変を対象10ケースで検知 | 当該2指摘は解消 |
| 追加網羅性レビュー | 元コードのGo全テスト成功 | ID上限を64→63へ変更しても成功（検知漏れ） | 完了推奨を撤回、境界・遷移・可読性を差し戻し |
| ID境界・状態遷移追加後：2026-10-22限定レビュー | 追加31ケース成功（レビュー内実行） | ID上限64→63と禁止遷移許可の2改変とも検知。復元後成功 | 当該範囲の重大0件・軽微0件。工程完了は保留 |
| 最新追加版全体の正式再実行：2026-10-22 | Go27件（サブテスト込み143件）・フロントエンド18件成功。失敗0・skip 0 | 単体試験レビューで5改変中5改変を検知し、全ソース復元・復元後成功 | 正式結果の記録漏れを反映。2026-10-23の再レビューでID上限64→63の改変をUT-ID-004/009/014で検知し、備考を項目表・CSVへ反映。復元後のGo全体・フロントエンド18件も成功。修正後の再レビューとPM承認待ち |

正式実行ログ：[バックエンド全体](./run-20261022-1344-backend.jsonl)、[フロントエンド単体](./run-20261022-1344-frontend.tap)。限定レビューとその実効性チェック：[レビュー記録](./review-20261022.md)、[2026-10-22の改変検知ログ](./unit-review-20261022-mutation.txt)。最新の5改変チェック：[記録更新レビューの証跡](./review-20261022-1347-mutation.txt)。結果欄の更新自体では再実行していない。

件数はGoのトップレベルとサブテストを区別する。1つのテスト内の複数assertやループを独立した実行件数として数えない。今回追加した31ケースは、各試験IDを含む `t.Run` により結果を個別に識別できる。

## 全単体試験項目（指定11列・1項目1行）

個別項目の正本は[機能別索引](./README.md)から開くF1〜F7・共通処理の8つのMarkdownへ分割した。同名の機能別CSVを併置し、[全件CSV](./all-items.csv)は集約出力として維持する。既存のGo単体4ファイル・実装レビュー試験1ファイル・フロントエンド単体3ファイルと追加31ケースを対象に、入力パターンや確認段階ごとに435行へ展開した。独立した実行テストが435件に増えたという意味ではない。機能・親テスト別の見出しでコードを追跡できる。

列は **試験項目番号／正常系異常系準正常系／試験内容／試験データ（パターン）／手順／権限／その他条件／試験日／試験結果／問処番号／備考** の11列。「試験内容」に確認目的・合格条件、「手順」に①準備→②実行→③確認、「備考」に対応テスト名を記載する。「非正常」の表記は項目表で「準正常系」に統一した。

- 全435行を試験日2026-10-22・結果「成功」とした。根拠はバックエンド全体（親27件・サブテスト込み143件）とフロントエンド18件の正式実行ログ。Goの細分化されていない項目は対応親テスト成功に基づき、追加ID/状態31ケースはそれぞれのサブテスト出力も確認できる。
- 行数435は資料上の項目数であり、独立した実行件数ではない。前回の限定レビュー内実行の記録は過去履歴として残し、今回の正式全体実行結果と混同しない。
- 権限は製品の認証・権限機能が対象外であることを明記し、必要な一時領域の書込み条件と区別した。正式な問処番号は発番していない。
- 手順欄の分類名だけの記載をやめ、テスト内での事前データ設定・具体的な関数呼出し・比較対象を全行に記載した。Go（ゴー）はバックエンドに使うプログラミング言語。共通実行手順、事前データ、用語、過去結果の扱いは[共通の読み方](./guide.md)を参照する。次回結果は試験者が実際の実行に基づいて報告する。
- 項目表の絵文字入力は「補助平面文字」と表記し、Unicode U+1F600を使う理由と繰返し個数の意味を共通の読み方に記載した。テストコード・入力データ・期待結果は変更していない。
- 共有ロジックの項目は[共通処理](./common.md)に一度だけ掲載し、各機能の冒頭から該当観点を参照する。番号は振り直さず、分割前の435項目を重複・欠落なく維持する。ファイル分割は既存テストの実行単位を変更しない。
- 説明不足・合格条件の曖昧さ・技術用語・権限欄の混在・横長表の5指摘を資料側で修正した。権限は全行対象外とし、ファイル権限は環境条件に分離。セル内改行と同じ内容の[表計算用CSV](./all-items.csv)を追加した。列数・番号・結果を維持した資料補強で、指摘解消の最終判定やテスト成功を意味しない。

仕様根拠: [データ制約](../../design/04_データモデル.md#legacy-4-2)、[状態遷移](../../design/03_業務ルール・状態遷移.md#legacy-3)。取り下げ済みへのAPI再送が現状を返すことと、履歴への取り下げイベント重複追加の禁止は別契約として項目化した。

## 前回の差し戻し対応履歴

初回実行はGoのトップレベル24件（サブテスト込み105件）とフロントエンド18件が成功。その後の単体レビューで、意図的に入れた3不具合のうちタイムアウト変更1件を検知し、以下2件を検知できなかった。原因区分の一次推定はいずれもテスト不備。作成者が次のテストを補強し、その後の再レビューで対象10ケースの実効性を確認した（上記「現在の状況」を参照）。

| 指摘 | 補強内容 |
|---|---|
| 同じ識別子で別リソースIDを受け入れる改変を検知できない | [TestUnitReplayRejectsDifferentResourceID](../../../backend/unit_service_test.go)を追加。回線/ルーター×変更/廃止の4ケースで、存在する同属性の2対象を用意し、ID以外を変えず再送して409を要求。同一ID再送は200、メモリと保存ファイルは不変、再送時は時計未参照を検証 |
| 申込前のデータを保存する改変を検知できない | [TestUnitCreateRequestVariantsAndReplay](../../../backend/unit_service_test.go)の6ケースに保存JSONの読取・decode・整合性確認・期待Envelope全体比較を追加。新Order/Submissionの保存と既存Order/Submission/台帳の保持を検証。同一再送・競合後も保存内容を確認 |

上記2改変は再レビューで検知済み。ただし、その後の追加レビューでID境界の検知漏れが判明したため、工程全体の完了推奨は撤回された。2026-10-22の限定レビューでは、ID上限64→63の改変をUT-ID-004/009/014、受付中→完了を許可する改変をUT-ST-003で検知した。改変は元に戻し、SHA256一致と復元後の対象試験成功を確認した。詳細は[レビュー記録](./review-20261022.md)に分離する。

## 既存試験の機能別索引（個別項目表ではない）

| 機能 | テスト | 検証すること・理由 |
|---|---|---|
| F1/F2 | [unit_query_test.go](../../../backend/unit_query_test.go)、[model.test.cjs](../../../frontend/tests/unit/model.test.cjs) | ASCIIだけの大小比較、OR/AND、空語・重複語、100/101・1000/1001・64/65・20/21境界、補助平面文字、単一パラメータ重複、種別・ページ・空結果。不正入力の切捨てや別契約の混同を検出する |
| F1/F3 | [unit_model_test.go](../../../backend/unit_model_test.go) | 種別別属性、差分項目、全有効遷移と不正遷移、UTC・非減少時刻、必須配列、Submissionの参照/一意性。保存するデータの整合性を検証する |
| F1 | [unit_service_test.go](../../../backend/unit_service_test.go) | 受付中/処理中の取下げ、同時刻許可・1ns逆転拒否、完了拒否、再送時の時計未参照・履歴不変、保存失敗時のメモリ不変。変更対象外の台帳/オーダー/申込属性も比較する |
| F3 | [unit_service_test.go](../../../backend/unit_service_test.go) | 回線/ルーター×新規/変更/廃止、属性の空白除去、台帳スナップショット、変更なし拒否、最小未使用ID・10000番、同一再送200/異内容409、保存失敗500。重複登録と不正な成功通知を防ぐ |
| F4 | [unit_service_test.go](../../../backend/unit_service_test.go)、[model.test.cjs](../../../frontend/tests/unit/model.test.cjs) | 関連ID完全一致、25件のページ処理、関連0件・対象なし、現在属性と履歴の独立、読取不変、不正応答拒否 |
| F5/F6 | [unit_service_test.go](../../../backend/unit_service_test.go)、[model.test.cjs](../../../frontend/tests/unit/model.test.cjs) | 全件集計と上位5件の区別、全イベントの一度だけの平坦化、同時刻ID/イベント位置順、ナノ秒順、0件応答、不正イベント位置 |
| F7 | [settings.test.cjs](../../../frontend/tests/unit/settings.test.cjs) | 20/50/100の復元、未設定/不正値、読込例外、選択のみ未適用、保存確定、キャンセル、保存例外の前回値維持。設定コンポーネントへ限定した偽DOM・偽localStorageを使う |
| 共通 | [api.test.cjs](../../../frontend/tests/unit/api.test.cjs) | 古い読込の中止、要求世代の判定、10秒の正確な待機上限、通信断の結果未確認、自動再送なし、不正応答、POSTのCSRF/冪等キーとキャッシュ禁止 |
| 初期値 | [unit_seed_test.go](../../../backend/unit_seed_test.go) | 24通り×5件の120オーダー、種別別30台帳、履歴IDのASCII先頭15件・衝突除外・重複除去、履歴のないID、決定性と履歴不変 |

## 試験者への実行依頼

対応する `/db-test-run` →「1：単体試験者」で、以下を実行して結果を報告すること。作成者は実行していない。

- Windows 11・ローカルNTFS・プロジェクト指定のGoツールチェーンで、プロジェクト直下から `Set-Location .\backend` の後に `go test -count=1 ./...` を実行する。既存の [implementation_review_test.go](../../../backend/implementation_review_test.go) も含め、既存挙動を併せて確認する。
- Node.js 24と既存インストール済みTypeScriptを使用し、プロジェクト直下から `Set-Location .\frontend` の後に `node --test tests\unit\model.test.cjs tests\unit\settings.test.cjs tests\unit\api.test.cjs tests\unit\form.test.cjs` を実行する。現行50件の成功報告はNode.js v20.13.1での会話報告で、保存ログとケース別結果が未確認。指定環境との差異を解消し、固有名ログ・実行結果を記録する。
- [load-source.cjs](../../../frontend/tests/unit/load-source.cjs) は既存TypeScriptで実ソースをメモリ内CommonJSへ変換し、Nodeの独立VMで読み込む。ソース・依存マニフェスト・ビルド成果物を書き換えない。依存がない場合は黙って試験を省略せず報告し、再取得前にPMへ確認する。
- Goの書込みテストは `t.TempDir()` 配下だけを利用し、本番の保存先や起動中サーバーへ接続しない。保存失敗は存在しない親ディレクトリで再現する。全障害点での原子的置換保証をこの単体試験だけで確認したとは扱わない。
- 実行結果、環境、失敗テスト、未実施を報告する。失敗時に実装/設計を自分で直さず、原因区分の一次推定と原因調査者への引継ぎを行う。
- 実行後は `/db-review` →「3：単体試験レビュー者」で、網羅性と最低1回の実効性チェックを依頼する。意図的な不具合注入は作成者では実施していない。

## この試験で合格扱いにしないもの

前回の再送・保存補強版は成功・当該2指摘解消済みだが、その後ID正常上限の検知漏れが判明した。追加31ケースの補強後、2026-10-22に正式全体再実行と実効性チェックを行い全対象成功・5改変をすべて検知した。正式実行結果の記録漏れと、2026-10-23再レビューで判明したID境界3項目の備考漏れは資料へ反映した。再レビュー用にID上限64→63を一時改変したところ該当3ケースで検知し、元コード復元後のGo全体とフロントエンド18件も成功した。これは正式実行結果の記録日を変更するものではない。記録修正後の再レビューと単体工程のPM完了承認は未実施。TypeScriptのメモリ内変換は型検査の代替ではない。

実ブラウザーの描画・フォーカス・ダイアログ操作・画面復帰時の検索/ページ復元・別ブラウザー間の設定独立、APIと実ブラウザーの接続、移行/再起動、同時要求、WindowsのOSロックと原子的置換の各障害点、30標本のp95性能、実行時外部通信の遮断は結合/総合/受入で別途確認する。これらを本単体試験の合格で代替しない。
