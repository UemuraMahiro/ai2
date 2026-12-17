# 画面・REST入出力マッピング (db-link)

**最終更新:** 2026-12-17（読み方の案内を追加）

画面から送る入力・成立条件・REST契約・表示結果・遷移先の対応表。画面仕様は[画面設計・PDD](./02_画面設計・PDD.md)、業務条件は[業務ルール・状態遷移](./03_業務ルール・状態遷移.md)、JSON/HTTP契約は[API設計](./05_API設計.md)、項目型は[データモデル](./04_データモデル.md)、業務要件・受入条件は各機能の要件書を正本とする。

## F1の画面とシステムのやり取り

1. 画面から検索条件を送り、条件に合うオーダーを一覧に表示する。
2. 選択したオーダーのIDを送り、詳細を表示する。
3. 取り下げ可能な場合、確認後に取り下げを依頼し、結果を画面に表示する。通信が途切れた場合は、結果が未確認であることを通知する。

以下は項目ごとの詳細。REST・APIは画面とシステムの間で情報をやり取りする仕組み、BEはサーバー側の処理を指す。

## マッピング

### F1-01 検索・一覧

- **画面IN:** `filters:{q,resource_type[],request_type[],status[]}`, `page`, `page_size`
- **REST:** `GET /api/orders?q&resource_type&request_type&status&page&page_size` (複数選択キーは同名で繰返し)
- **条件:** `q` ≤1,000コードポイント / ≤20語 / 1語≤64。超過時は送信しない。対象項目内OR / 項目間AND
- **BE:** 入力検証 → 条件検索 → `updated_at DESC, order_id ASC` → ページ補正
- **REST OUT:** `{items:[{order_id,resource_type,request_type,applied_at,updated_at,status}],total,page,page_size}`
- **画面OUT:** 一覧 / 0件表示 / 入力・取得エラー
- **遷移:** `items[i].order_id` → F1-02 `order_id`
- **参照:** [F1要件](../requirements/f1-orders.md) · [PDD](./02_画面設計・PDD.md) · [業務ルール](./03_業務ルール・状態遷移.md) · [API](./05_API設計.md) · [シーケンス](./08_シーケンス図.md)

### F1-02 詳細

- **FROM:** F1-01 `items[i].order_id` → route `id`
- **REST:** `GET /api/orders/{order_id}`
- **条件:** ID形式・存在確認
- **REST OUT:** `{order:{order_id,resource_id,resource_type,request_type,status,applied_at,updated_at,detail:{before,after,changed_fields},status_history:[{status,occurred_at}]}}`
- **画面OUT:** オーダー詳細 / 形式不正 `400` / 未存在 `404`
- **遷移:** `order.order_id,status` → F1-03。`status`で操作表示を制御し、BEでも最新状態を再検証
- **参照:** [F1要件](../requirements/f1-orders.md) · [PDD](./02_画面設計・PDD.md) · [データモデル](./04_データモデル.md) · [API](./05_API設計.md)

### F1-03 取り下げ

- **画面IN:** `order_id`, `confirm`
- **条件:** `status ∈ {received,processing}` のみ操作可。キャンセル時は送信なし
- **REST:** `POST /api/orders/{order_id}/withdraw`、bodyなし
- **BE:** 最新状態・時刻検証 → 保存
- **REST OUT:** 成功 `200 {order}` / 完了・時計逆転 `409` / 通信断は成否未確認
- **画面OUT:** 成功時に詳細更新。失敗時に通知・再取得
- **参照:** [F1要件](../requirements/f1-orders.md) · [PDD](./02_画面設計・PDD.md) · [業務ルール](./03_業務ルール・状態遷移.md) · [API](./05_API設計.md) · [シーケンス](./08_シーケンス図.md)

### F2-01 回線・ルーター一覧

- **画面IN:** `filters:{q,resource_type[]}`, `page`, `page_size`
- **REST:** `GET /api/resources?q&resource_type&page&page_size` (`resource_type`は同名で繰返し)
- **条件:** `q` ≤100コードポイント、1語。検索対象=`resource_id|name|location`
- **BE:** 対象項目内OR / 種別条件AND / `resource_id ASC` / ページ補正
- **REST OUT:** `{items:[{resource_id,resource_type,name,location,plan_name|model_name}],total,page,page_size}`
- **画面OUT:** 種別別一覧 / 0件・エラー表示
- **遷移:** `items[i].resource_id` → F4-01。新規申込 → F3-01 (`resource_type`は引き継がず未選択)
- **参照:** [F2要件](../requirements/f2-resources.md) · [PDD](./02_画面設計・PDD.md) · [業務ルール](./03_業務ルール・状態遷移.md) · [API](./05_API設計.md) · [データモデル](./04_データモデル.md)

### F3-01 申込確定

- **FROM:** F2新規申込 → route `new` (`request_type=create`, `resource_type`未選択)。変更/廃止の対象選択 → `Resource:{resource_id,resource_type,name,location,plan_name|model_name}`。変更初回は`values=Resource.attributes`
- **画面IN:** `resource_type`, `request_type`, `resource_id`, `attributes.*`
- **生成Header:** 確認確定時に `Idempotency-Key` (UUID)
- **変換:** route `new|change|delete` → `request_type=create|change|delete`
- **条件:** 属性1〜100コードポイント。確認段階では送信・保存しない
- **REST:** `POST /api/orders`、JSON≤16KiB
- **BE:** JSON・属性・key検証 / 冪等性確認 / `detail.before`取得 / `Order`採番・`Submission:{key,order_id}`と原子的保存
- **REST OUT:** 新規 `201 {order}` / 同一再送 `200 {order}` / 入力不正 `400` / キー競合 `409`
- **画面OUT:** `order.order_id` → 完了表示・F1詳細リンク / エラー通知
- **参照:** [F3要件](../requirements/f3-order-submission.md) · [PDD](./02_画面設計・PDD.md) · [業務ルール](./03_業務ルール・状態遷移.md) · [API](./05_API設計.md) · [データモデル](./04_データモデル.md) · [シーケンス](./08_シーケンス図.md)

### F4-01 リソース詳細

- **FROM:** F2 `items[i].resource_id` → route `id`
- **REST:** `GET /api/resources/{resource_id}?page&page_size`
- **条件:** Resource存在確認 / `resource_id`完全一致 / `updated_at DESC, order_id ASC`
- **REST OUT:** `{resource:{resource_id,resource_type,name,location,plan_name|model_name},orders:{items:[{order_id,request_type,status,applied_at,updated_at}],total,page,page_size}}`
- **画面OUT:** 現在の台帳属性 + 関連オーダー / 0件 / 不正ID `400` / 未存在 `404`
- **遷移:** `orders.items[i].order_id` → F1-02 `order_id`
- **参照:** [F4要件](../requirements/f4-resource-detail.md) · [PDD](./02_画面設計・PDD.md) · [API](./05_API設計.md) · [シーケンス](./08_シーケンス図.md)

### F5-01 ダッシュボード

- **画面IN:** なし (初期表示)
- **REST:** `GET /api/dashboard`
- **BE:** 全件集計 / `received,processing` / 最新5件
- **REST OUT:** `{counts:{received,processing},items:[{order_id,resource_id,resource_type,request_type,status,updated_at}]}`
- **変換:** `resource_id=null` → `""`
- **画面OUT:** 状態別件数・対象一覧 / 対象なし / 取得エラー
- **遷移:** `items[i].order_id` → F1-02 `order_id`
- **参照:** [F5要件](../requirements/f5-dashboard.md) · [API](./05_API設計.md) · [シーケンス](./08_シーケンス図.md)

### F6-01 通知・操作履歴

- **画面IN:** `page`, `page_size`
- **REST:** `GET /api/activity?page&page_size`
- **BE:** `Order.status_history[i]` → event (`event_index=i`) / `occurred_at DESC, order_id ASC, event_index DESC`
- **REST OUT:** `{items:[{occurred_at,order_id,status,resource_type,request_type,resource_id,event_index}],total,page,page_size}`
- **変換:** `resource_id=null` → `""`。`event_index`は画面非表示
- **画面OUT:** 日時・ID・状態・種別 / 履歴なし / 取得エラー
- **遷移:** `items[i].order_id` → F1-02 `order_id`
- **参照:** [F6要件](../requirements/f6-activity-history.md) · [API](./05_API設計.md) · [データモデル](./04_データモデル.md) · [シーケンス](./08_シーケンス図.md)

### F7-01 表示件数設定

- **画面IN:** `page_size ∈ {20,50,100}`, 保存/キャンセル
- **保存先:** `localStorage` (ブラウザープロファイル単位)
- **キー/値:** `db-link.page-size` = `"20"|"50"|"100"`
- **REST/BE:** なし
- **画面OUT:** 保存結果 → F1/F2/F4/F6 `page_size`
- **条件:** 読込失敗→一時既定値 / 保存失敗→前回値維持
- **参照:** [F7要件](../requirements/f7-settings.md) · [PDD](./02_画面設計・PDD.md) · [シーケンス](./08_シーケンス図.md)

## 条件マトリックス

| 対象 | 条件 | 入出力 |
|---|---|---|
| F1検索 | `q`範囲内 / 超過 | GET / 入力エラー・送信なし |
| F1検索 | 同一項目内OR / 項目間AND | `items[]` |
| F1取り下げ | `received`,`processing` | POST / `{order}` |
| F1取り下げ | `completed` / 時計逆転 | `409` / 状態維持 |
| F1取り下げ | `withdrawn` | 現在の `{order}` / 履歴追加なし |
| F3新規 | `resource_id:null`; `attributes:{name,location,plan_name|model_name}` | 受付中Order |
| F3変更 | `resource_id:id`; `attributes:{name,location,plan_name|model_name}`; 差分あり | before・after付きOrder |
| F3廃止 | `resource_id:id`; `attributes`なし | before付きOrder |
| F3再送 | 同一key・同一body / 同一key・異body | `200 {order}` / `409` |
| F4詳細 | ID存在 / 未存在 | `{resource,orders}` / `404` |
| F7設定 | 20・50・100 | localStorage / RESTなし |
| 共通取得 | 0件 / API失敗・timeout | 空結果 / エラー通知・再取得 |

## 共通条件

- FE・BEで入力条件を独立検証する。詳細条件・エラーコードは[API設計](./05_API設計.md)を正本とする。
- 0件と失敗を区別し、古い応答で現在画面を上書きしない。[画面設計・PDD](./02_画面設計・PDD.md) · [シーケンス図](./08_シーケンス図.md)
