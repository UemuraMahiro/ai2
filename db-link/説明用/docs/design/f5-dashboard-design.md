# F5 ダッシュボードの機能別案内

> この文書は機能の概要と処理の流れをまとめたものです。詳しい仕様は番号付き設計書（02〜09）、要件・受入条件は[F5要件](../requirements/f5-dashboard.md#acceptance-criteria)を確認してください。

## 画面と業務条件

- 起動後の初期画面に、全オーダーの現在の状態から「受付中」「処理中」の件数を表示する。
- 確認対象には受付中・処理中のオーダーを最大5件表示する。更新日時の新しい順、同日時はIDのASCII昇順。表示項目はID・リソース種別・申込種別・更新日時・状態。
- IDからF1オーダー詳細へ移動できる。ダッシュボードは参照専用で、状態や台帳を変更しない。F7の表示件数設定は適用しない。
- 対象なしと取得失敗は区別する。失敗時は通知し、再取得を案内する。

画面例は[画面設計9.9節](./02_画面設計・PDD.md#toc-screens-f3-f7)、集計規則は[業務ルール9.9節](./03_業務ルール・状態遷移.md#toc-business-f3-f7)を参照。

## データと他機能との関係

集計元は初期オーダーと利用者が作成したオーダーを含む保存済みデータであり、F1・F3のオーダーと共通。参照時にデータは変更しない。保存形式や移行は[保存・移行9.9節](./06_保存・移行・運用設計.md#toc-storage-f3-f7)、取得手順は[参照取得シーケンス](./08_シーケンス図.md#toc-sequence-read)、測定条件は[初期データ・性能9.9節](./07_初期データ・性能設計.md#toc-seed-f3-f7)を参照。

## 画面操作・入力・出力

以下は操作ごとの順序です。サーバーは起動時に保存JSONを読み込み、取得時はメモリ上のオーダーを集計します。画面が保存JSONを直接読むことや、参照によって変更することはありません。

### F5-01 ダッシュボード

表示・再取得と詳細への遷移を扱います。APIは `GET /api/dashboard`、入力なし、応答は `{counts,items}` です。保存データは変更しません。[API](#apiの入出力)・[JSON定義](#json定義)を参照。

**F5-01のシーケンス（表示の正常時）**

```mermaid
sequenceDiagram
    actor User as 利用者
    participant UI as ダッシュボード
    participant API as サーバー
    participant Data as 読込済みオーダー
    User->>UI: ダッシュボードを開く
    UI->>API: GET /api/dashboard
    API->>Data: 全オーダーの現在状態を参照
    API->>API: 件数を集計し、確認対象を最大5件選ぶ
    API-->>UI: 件数・確認対象
    UI-->>User: 集計結果を表示
```

詳細への遷移、再取得、対象0件・取得失敗の扱いは以下の各操作を参照。

#### F5-01-01 ダッシュボードを開く

- **入力:** アプリ起動後の画面表示。
- **出力:** APIは `{counts,items}`、画面は受付中・処理中の件数と確認対象一覧。取得失敗時は通知。

**シーケンス（処理順）**

1. 利用者がアプリを起動し、ダッシュボードを開く。
2. 画面は入力なしで `GET /api/dashboard` を送る。
3. サーバーは全オーダーの現在状態を集計し、件数と確認対象最大5件を同じ時点のデータから作成して応答JSONで返す。
4. 画面は受付中・処理中の件数と一覧を表示する。0件は正常、取得失敗は通知して再取得を案内する。

#### F5-01-02 オーダー詳細を開く

- **入力:** 確認対象一覧で選択したオーダーID。
- **出力:** F1オーダー詳細または取得失敗の通知。

**シーケンス（処理順）**

1. 利用者が確認対象一覧のオーダーIDを選ぶ。
2. 画面は選択IDで `GET /api/orders/{order_id}` を送り、サーバーから詳細の応答JSONを受け取る。
3. 画面はF1詳細を表示する。ID不正・未存在・取得失敗は通知する。

#### F5-01-03 再取得

- **入力:** 取得失敗時に表示される再取得。
- **出力:** 最新の件数・一覧、または取得失敗の通知。

**シーケンス（処理順）**

1. 利用者が再取得を選ぶ。
2. 画面は `GET /api/dashboard` を再送し、サーバーは現在のオーダーを集計する。
3. 画面は最新の件数と一覧を表示する。失敗時は通知し、0件として扱わない。

#### F5-01-04 詳細から戻る・メニューから開く

- **入力:** F1詳細の戻る、または共通メニューのダッシュボード。
- **出力:** 再集計した件数・一覧、または取得失敗の通知。

**シーケンス（処理順）**

1. 利用者がF1詳細から戻るか、共通メニューでダッシュボードを開く。
2. 画面はダッシュボードを再取得する。
3. 現在の集計を表示する。0件と取得失敗は区別する。

状態変更のボタンは提供しない。共通メニューやブラウザー操作は[F1の共通画面操作](./f1-orders-design.md#common-screen-operations)を参照。[画面設計](./02_画面設計・PDD.md#toc-screens-f3-f7)、[画面入出力](./09_画面・REST入出力マッピング.md#f5-01-ダッシュボード)を参照。

## APIの入出力

GETは本文なし。応答JSONは通信に使うデータで、永続JSONとは別である。

| 要求 | 入力 | 200応答 |
|---|---|---|
| `GET /api/dashboard` | 画面入力なし | `counts.received`、`counts.processing`、`items`。行は`order_id`、`resource_id`、`resource_type`、`request_type`、`status`、`updated_at` |
| `GET /api/orders/{order_id}` | パスに選択ID | `order`の全項目。`detail`と`status_history`を含む |

サーバーは全保存オーダーの現在の`status`を数え、`received`／`processing`の
対象を`updated_at`降順、同日時は`order_id` ASCII昇順に最大5件選ぶ。
件数と一覧は同じ読取時点の状態から作る。`resource_id=null`の応答と
画面変換は[マッピング](./09_画面・REST入出力マッピング.md#f5-01-ダッシュボード)参照。
F1詳細の形式不正は400 `INVALID_INPUT`、未存在は404 `ORDER_NOT_FOUND`。
読込失敗は500 `DATA_READ_FAILED`などで、通信断・10秒タイムアウトも通知する。
エラー応答は`{error:{code,message}}`であり、403・405・414なども
[共通API仕様](./05_API設計.md#legacy-5)に従う。

詳細は[追加API](./05_API設計.md#toc-api-f3-f7)と
[参照取得シーケンス](./08_シーケンス図.md#toc-sequence-read)。

## JSON定義

サーバーの`%LOCALAPPDATA%\db-link\orders.json`は現行形式で
`schema_version`が数値3、`orders`・`resources`・`submissions`は配列。
`orders`の要素の`order_id`は一意な文字列、`status`は
`received`・`processing`・`completed`・`withdrawn`のいずれかである。
`updated_at`はUTCの日時、`resource_type`は`line`／`router`、
`request_type`は`create`／`change`／`delete`。
`resource_id`は文字列または新規作成時の`null`である。
`submissions`の各要素は一意なUUID `key`と既存の一意な`order_id`を持つ。

集計結果は応答として作られ、
F5操作で`orders`や台帳を書き換えない。旧版1・2は移行対象で現行形式と区別する。
[保存形式](./06_保存・移行・運用設計.md#toc-storage-f3-f7)・
[データモデル](./04_データモデル.md#legacy-4)・
[日時と履歴の整合](./04_データモデル.md#legacy-4-1)参照。

### ダッシュボードAPIの応答例

以下は結合試験で使用したデータの応答例です。受付中5件・処理中4件を数え、最新の5件を表示します。完了・取り下げの2件は一覧に含みません。

```json
{
  "counts": {
    "received": 5,
    "processing": 4
  },
  "items": [
    {
      "order_id": "ORDER-TIE-A",
      "resource_id": "",
      "resource_type": "line",
      "request_type": "create",
      "status": "received",
      "updated_at": "2026-10-26T01:08:00Z"
    },
    {
      "order_id": "ORDER-TIE-B",
      "resource_id": "",
      "resource_type": "line",
      "request_type": "create",
      "status": "processing",
      "updated_at": "2026-10-26T01:08:00Z"
    },
    {
      "order_id": "ORDER-DEMO-0007",
      "resource_id": "",
      "resource_type": "line",
      "request_type": "create",
      "status": "received",
      "updated_at": "2026-10-26T01:07:00Z"
    },
    {
      "order_id": "ORDER-DEMO-0006",
      "resource_id": "",
      "resource_type": "line",
      "request_type": "create",
      "status": "processing",
      "updated_at": "2026-10-26T01:06:00Z"
    },
    {
      "order_id": "ORDER-DEMO-0005",
      "resource_id": "",
      "resource_type": "line",
      "request_type": "create",
      "status": "received",
      "updated_at": "2026-10-26T01:05:00Z"
    }
  ]
}
```
