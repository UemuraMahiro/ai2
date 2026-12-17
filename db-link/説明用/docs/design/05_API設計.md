# API設計(db-link)

> **設計:** F1〜F7のAPI契約は承認済み
>
> **実装:** 実装フェーズ完了・PM承認済み
>
> **試験:** 現在の状況は[プロジェクト進捗](../../progress.md)を参照
>
> **最終更新:** 2026-12-16

入口: [設計書](../00_設計書一覧・概要.md)。旧章番号は移動対応表と過去記録の照合用に保持する。

## この文書の構成

- [API設計](#legacy-5)
- [一覧API](#toc-api-list)
- [F3〜F7 API追加](#toc-api-f3-f7)

<a id="legacy-5"></a>

## 5. API設計

検索契約はエンドポイント別に適用する。F1/F2のq上限を共有して上書きしない。

| エンドポイント | q入力全体の上限(空白除去前) | 解釈 |
|---|---|---|
| GET /api/orders | 1,000 Unicodeコードポイント | カンマ区切り、空語除外後/重複除去前20語、各語64まで |
| GET /api/resources | 100 Unicodeコードポイント | 入力全体を1語、カンマは文字 |

画面は検索実行時に対応する規則を検証し、上限超過時はリクエストを出さず入力エラーを表示する。サーバーも独立して検証し超過は400。F1/F2の画面にはそれぞれ上限と超過した制約を通知し、APIのINVALID_INPUTメッセージは下表の共通文言を維持する。

| メソッド | パス | 概要 |
|---|---|---|
| GET | /api/orders | 検索条件をクエリパラメータで受け取り、オーダー一覧を返す |
| GET | /api/orders/{order_id} | オーダー詳細を返す |
| POST | /api/orders/{order_id}/withdraw | 受付中/処理中を取り下げに変更。取り下げ済みは現在の状態を返す。完了済みは409 |

- APIは保存JSONの架空データに対して操作する。実行時は外部通信を行わない。
- `POST /api/orders/{order_id}/withdraw` はステータスガードをバックエンドでも必ず検証する(クライアント側の非活性表示だけに依存しない)。

API応答契約:

- 一覧: HTTP 200 / `{items,total,page,page_size}`。各itemは一覧の6項目をデータモデルのフィールド名で返す。
- 詳細・取り下げ: HTTP 200 / `{order}`。orderはデータモデルの全フィールドを含む。
- エラー: `{error:{code,message}}`。400 `INVALID_INPUT`、404 `ORDER_NOT_FOUND`、409 `ORDER_NOT_WITHDRAWABLE`、500 `DATA_READ_FAILED` / `DATA_WRITE_FAILED` / `INTERNAL_ERROR`。F3〜F7では `RESOURCE_NOT_FOUND`(404)・`IDEMPOTENCY_KEY_CONFLICT`(409)を追加する。
- 新規取り下げの時計逆転は409 `CLOCK_INCONSISTENT`。ORDER_NOT_WITHDRAWABLEとは区別し、[4.1節](./04_データモデル.md#legacy-4-1)の順序で判定する。保存失敗500とは扱わず、内部ログもCLOCK_INCONSISTENTで記録する。
- 403 `FORBIDDEN` は不正Host・Origin・CSRF、405 `METHOD_NOT_ALLOWED` は非対応メソッド。起動前の失敗はHTTP応答ではなく起動エラーとして表示する。
- 保存データ不正は500 `DATA_READ_FAILED`。利用者向けmessageに内部例外・保存パスを含めない。
- 詳細のID形式不正は400、形式が正しく存在しないIDは404。読み取り失敗を404や空の成功結果へ置き換えない。
- クエリは `q`(共通ID入力)、`resource_type` / `request_type` / `status`(同名パラメータの繰り返し)、`page`(既定1)、`page_size`(既定20)。未指定フィルターは絞り込みなし。
- 列挙値: `line` / `router`、`create` / `change` / `delete`、`received` / `processing` / `completed` / `withdrawn`。画面は日本語名に変換する。
- `q` / `page` / `page_size` は単一指定のみで、同じ値の重複も400。`resource_type` / `request_type` / `status` は繰り返し指定可、同値重複はまとめる。
- `page` は1〜9007199254740991の10進整数文字列、`page_size` は20/50/100。未知のパラメータ・列挙値は400。
- 例: `/api/orders?q=a%2Cb&status=received&status=processing&page=1&page_size=20` は正常。`q=a&q=b` は400、`status=received&status=received` は1値にまとめる。
- 未指定のqは空文字、未指定の複数選択項目は空配列として解釈する。空の列挙値・page・page_sizeは400。qの長さはURLデコード後の文字列で検証する。
- 取り下げPOSTは本文なし。本文がある場合は400。
- orderの `detail` は `{before,after,changed_fields}`。新規はbefore=null/changed_fields=[]、変更は両方の属性と差分属性名、廃止はafter=null/changed_fields=[]。非該当側の属性はnullで表現する。
- 正常・エラーともJSON。JSONの状態値・リソース種別・リクエスト種別は上記の英語列挙値を用いる。
- 対応APIへの応答は `Content-Type: application/json; charset=utf-8`、`Cache-Control: no-store`。表示するmessageは独自の日本語とし、内部ログと分離する。
- 対象ブラウザーはWindows 11の最新安定版Edge/Chrome。パス＋クエリはURL符号化済みの16KiBまで許可し、超過は414 `REQUEST_URI_TOO_LONG` のJSON応答。q=1,000コードポイントがUTF-8のpercent-encodingで最大約12,000文字になる場合も許容する。ブラウザー・サーバー両側で境界を検証し、q上限を黙って縮小しない。
- 画面HTML・APIは `Cache-Control: no-store` と `Pragma: no-cache`。ブラウザーAPI取得もキャッシュなしで行う。

利用者向けエラーメッセージ:

| code | message |
|---|---|
| INVALID_INPUT | 入力内容を確認してください。 |
| ORDER_NOT_FOUND | 指定されたオーダーは見つかりません。 |
| ORDER_NOT_WITHDRAWABLE | 完了したオーダーは取り下げできません。 |
| CLOCK_INCONSISTENT | PCの現在時刻が最終履歴日時より前です。時刻を確認してから再度お試しください。状態は変更されていません。 |
| DATA_READ_FAILED | データを読み込めませんでした。 |
| DATA_WRITE_FAILED | 保存できませんでした。状態は変更されていません。 |
| INTERNAL_ERROR | 処理中にエラーが発生しました。再確認してください。 |
| FORBIDDEN | 操作を許可できません。画面を再読み込みしてから再度お試しください。 |
| METHOD_NOT_ALLOWED | この操作方法は利用できません。 |
| REQUEST_URI_TOO_LONG | 検索リクエストが長すぎます。入力を確認してください。 |
| RESOURCE_NOT_FOUND | 指定されたリソースは見つかりません。 |
| IDEMPOTENCY_KEY_CONFLICT | 同じ申込識別子が異なる内容で使用されています。履歴を確認してください。 |

API応答がないタイムアウト・通信断では「結果を確認できませんでした。再取得して状態を確認してください。」と表示する。内部ログは標準エラー出力に時刻・操作名・オーダーID(該当時)・エラーコード・例外原因を記録し、CSRFトークンと申込属性は記録しない。アプリによるログファイルの保存・ローテーション・保管期間管理は行わない。起動失敗を確認する場合は端末からexeを実行する。

<a id="legacy-9-5"></a>

<a id="toc-api-list"></a>

### 9.5. 一覧API(QA-20261008-016)

- `GET /api/resources` の200応答は `{items,total,page,page_size}`。itemsは[9.1節](./04_データモデル.md#legacy-9-1)のResource。詳細/更新APIは追加しない。
- qは既定空文字で[9.2節](./03_業務ルール・状態遷移.md#legacy-9-2)の入力規則を適用する。resource_typeは `line` / `router` の繰り返し指定可、同値をまとめ、未指定は絞り込みなし。q/page/page_sizeは同値であっても重複400。
- page/page_sizeの既定値・整数形式・許容範囲は[5節](./05_API設計.md#legacy-5)と共通。未知のパラメータ・列挙値、空の種別/page/page_size、不正なqは400 `INVALID_INPUT`。
- 0件はitems=[]/total=0/page=1。範囲外pageは最後へ補正し、応答pageに実際の値を返す。
- JSON/エラー形式、利用者向けメッセージ、Host検証、非対応メソッド405、16KiBのURL上限414、キャッシュ禁止は[5節](./05_API設計.md#legacy-5)・[7.3節](./01_アーキテクチャ・技術構成.md#legacy-7-3)と共通。取得失敗を空の200へ置き換えない。qの上限だけはF2固有の100コードポイント。

<a id="draft-9-9"></a>

<a id="toc-api-f3-f7"></a>

### 9.9. F3〜F7 API追加(承認済み)

この節は承認済みの追加API契約である。全APIは同一ローカルOriginのみ、JSON・`no-store`、共通エラー形式・Host検証・URL上限を適用する。

| Method | Path | 用途 |
|---|---|---|
| POST | `/api/orders` | 申込の新規保存 |
| GET | `/api/resources/{resource_id}` | リソース詳細と完全一致する関連オーダー概要ページ |
| GET | `/api/dashboard` | 全オーダー集計と受付中/処理中の上位5件 |
| GET | `/api/activity` | 全ステータス履歴イベントのページ一覧 |

- `POST /api/orders` は最大16KiBのJSON bodyに `resource_type`, `request_type`, `resource_id`, `attributes`を受け取る。createではresource_id=nullかつattributes必須、changeでは既存resource_idと変更後の全attributes必須、deleteでは既存resource_id必須かつattributes禁止。属性キーは回線なら `name`,`location`,`plan_name`、ルーターなら `name`,`location`,`model_name` のみ。変更/廃止のbefore値はサーバーが台帳から取得し、クライアント値を受け付けない。`Idempotency-Key`ヘッダーは暗号学的乱数によるUUID形式で、重複ヘッダーは400とし、ブラウザーは確認確定時に発行して成否確認まで再利用する。厳密なJSON decode、単一document、列挙値/ID/文字数検証、属性前後空白除去後の正規化を行い、Unicode正規化はしない。オブジェクトキー順は意味を持たず、未知キー/重複キーは400。サーバーは保存済みSubmissionのkeyを更新ロック内で照合し、対応Orderのrequest/resource種別、resource_id、正規化後のdetail.afterと要求内容を比較する。同一キー・同一内容は対応するorderを200で返し、同一キー・異なる内容は409 `IDEMPOTENCY_KEY_CONFLICT`。新規作成は201、キー欠落/形式不正/入力不正は400。成功時はOrderとSubmissionをまとめて保存し、受付中履歴を1件作る。CSRF検証も必須。
- フロントエンドは応答が確定するまで同一画面状態内にIdempotency-Keyと正規化bodyを保持し、画面切替から戻る場合も維持する。通信失敗/10秒タイムアウトは同じ値で利用者が再送できる。成功が確認されたときだけ保留内容を破棄する。自動再送は行わない。
- 採番・重複キー検査・オーダー作成・原子的保存は同じ更新ロック下で行う。保存確定前の失敗はデータ/メモリを変えず500とする。新規成功応答の後の再送は、保存済みの同じオーダーを返す。
- `GET /api/resources/{resource_id}?page&page_size` は `{resource,orders:{items,total,page,page_size}}`。ID形式不正400、台帳にないID404 `RESOURCE_NOT_FOUND`。orders itemは `order_id`,`request_type`,`status`,`applied_at`,`updated_at`。当該IDの完全一致履歴全件をオーダー更新日時降順、同日時ID昇順でページングする。page/page_sizeは既存一覧規則を適用し、ブラウザーはF7件数を送る。取得失敗を空配列にしない。
- `GET /api/dashboard` は `{counts:{received,processing},items:[...]}`。countsは全ordersを対象とする。itemsはreceived/processingのみ、updated_at降順・同日時order_id ASCII昇順で最大5件。状態は読み取り時点のスナップショットで一貫させる。
- `GET /api/activity?page&page_size` は `{items,total,page,page_size}`。itemは `{order_id,status,resource_id,resource_type,request_type,occurred_at,event_index}`。全status_historyを平坦化し、occurred_at降順、同時刻はorder_id ASCII昇順、同じorder内はevent_index降順。page/page_sizeは既存一覧規則を適用する。未知・重複・不正なクエリは400。
- 詳細/イベント一覧の `page` / `page_size` は既存の10進整数・20/50/100規則を適用する。単一パラメータの重複、未知パラメータ、空値は400。未指定page=1、page_sizeはAPI既定20。0件は空items・total=0・page=1、範囲外は最終ページへ補正する。
- ブラウザー別表示件数はブラウザーのローカルストレージで保持し、サーバーAPI/JSONには保存しない。保存値の許容集合は20/50/100、未設定時20。
- 新規エラーコードは `IDEMPOTENCY_KEY_CONFLICT`(409、同一キーを異なる内容で使用)を追加する。すべての入力エラーは既存の利用者向けINVALID_INPUT文言を使用する。
- 既存の9.5節はF2時点の承認記録として維持する。F4追加設計では `GET /api/resources/{resource_id}` を新設し、旧節の「詳細APIを追加しない」範囲を拡張する。読み取り・POST APIのセキュリティ/エラー/キャッシュ共通契約は5節を適用する。
- APIのOrder応答は既存フィールドだけを返し、Submissionのkeyは返さない。keyを標準エラー出力や利用者通知へ記録しない。
