# API設計(db-link)

ステータス: 仕様確定・設計フェーズ完了(内容別分割・追加図・関連エージェント説明をPM承認済み、未実装)
最終更新: 2026-10-08

入口: [設計書](../design.md)。旧章番号は移動対応表と過去記録の照合用に保持する。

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
- `POST /api/orders/{order_id}/withdraw` はステータスガードをサーバー側でも必ず検証する(クライアント側の非活性表示だけに依存しない)。

API応答契約:

- 一覧: HTTP 200 / `{items,total,page,page_size}`。各itemは一覧の6項目をデータモデルのフィールド名で返す。
- 詳細・取り下げ: HTTP 200 / `{order}`。orderはデータモデルの全フィールドを含む。
- エラー: `{error:{code,message}}`。400 `INVALID_INPUT`、404 `ORDER_NOT_FOUND`、409 `ORDER_NOT_WITHDRAWABLE`、500 `DATA_READ_FAILED` / `DATA_WRITE_FAILED` / `INTERNAL_ERROR`。
- 新規取り下げの時計逆転は409 `CLOCK_INCONSISTENT`。ORDER_NOT_WITHDRAWABLEとは区別し、[4.1節](./data-model.md#legacy-4-1)の順序で判定する。保存失敗500とは扱わず、内部ログもCLOCK_INCONSISTENTで記録する。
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

API応答がないタイムアウト・通信断では「結果を確認できませんでした。再取得して状態を確認してください。」と表示する。内部ログは標準エラー出力に時刻・操作名・オーダーID(該当時)・エラーコード・例外原因を記録し、CSRFトークンと申込属性は記録しない。アプリによるログファイルの保存・ローテーション・保管期間管理は行わない。起動失敗を確認する場合は端末からexeを実行する。

<a id="legacy-9-5"></a>

### 9.5. 一覧API(QA-20261008-016)

- `GET /api/resources` の200応答は `{items,total,page,page_size}`。itemsは[9.1節](./data-model.md#legacy-9-1)のResource。詳細/更新APIは追加しない。
- qは既定空文字で[9.2節](./business-rules.md#legacy-9-2)の入力規則を適用する。resource_typeは `line` / `router` の繰り返し指定可、同値をまとめ、未指定は絞り込みなし。q/page/page_sizeは同値であっても重複400。
- page/page_sizeの既定値・整数形式・許容範囲は[5節](./api.md#legacy-5)と共通。未知のパラメータ・列挙値、空の種別/page/page_size、不正なqは400 `INVALID_INPUT`。
- 0件はitems=[]/total=0/page=1。範囲外pageは最後へ補正し、応答pageに実際の値を返す。
- JSON/エラー形式、利用者向けメッセージ、Host検証、非対応メソッド405、16KiBのURL上限414、キャッシュ禁止は[5節](./api.md#legacy-5)・[7.3節](./architecture.md#legacy-7-3)と共通。取得失敗を空の200へ置き換えない。qの上限だけはF2固有の100コードポイント。
