# シーケンス図(db-link)

ステータス: F1〜F7のシーケンス図とversion:3初回作成を反映した起動図はAI再レビュー指摘なし・PM承認済み。実装フェーズ完了。試験工程の現況は[進捗](../../progress.md)を参照
最終更新: 2026-10-22

入口: [設計書](../design.md)。図は承認済み仕様と明記されたレビュー待ち変更の可視化。図中の参加者は論理的な責務で、実装のクラスやモジュール構成を確定するものではない。実動作の検証結果ではない。

## 1. 起動・初期化・移行

根拠: [保存・単一起動](./storage-operations.md#legacy-7-2)、[移行と起動エラー](./storage-operations.md#legacy-9-3)、[台帳生成](./seed-performance.md#legacy-9-6)、[起動・アクセス保護](./architecture.md#legacy-7-3)。

```mermaid
sequenceDiagram
    actor User as 利用者
    participant App as Goアプリ
    participant Store as ローカルNTFS保存領域
    participant HTTP as ローカルHTTP受付
    User->>App: exeを起動
    App->>Store: 保存先のローカルNTFS検証・排他的OSロック取得
    alt 保存先不適合またはロック取得失敗
        App-->>User: 明示エラーで終了(HTTP未受付)
    else 検証・ロック成功
        App->>Store: 本体と残存一時ファイルを確認
        alt 本体なし・残存一時ファイルなし
            App->>App: 120オーダー・60台帳・空のsubmissionsを含むversion:3候補を生成・検証
            App->>Store: 全JSON書込み・同期・閉鎖・原子的置換
        else 有効なversion:1本体
            App->>App: 既存ordersを検証・保持して台帳生成
            App->>App: version:2候補を検証
            App->>Store: 全JSON書込み・同期・閉鎖・原子的置換
            App->>App: 空のsubmissionsを加えたversion:3候補を検証
            App->>Store: version:3全JSONを書込み・同期・閉鎖・原子的置換
            Note over App,Store: 各置換前の失敗は直前の完全なversionを保持、HTTP未受付で終了
        else 有効なversion:2本体
            App->>App: orders/resourcesを検証し空のsubmissionsを加えたversion:3候補を作成
            App->>Store: version:3全JSONを書込み・同期・閉鎖・原子的置換
            Note over App,Store: 置換前失敗はversion:2本体を保持
        else 有効なversion:3本体
            App->>App: orders/resources/submissionsを検証・読込み
            Note over App,Store: 本体を正とし、残存一時ファイルを昇格しない・初期データ再投入なし
        else 本体なしで一時ファイルあり・不正本体・読込み失敗
            App-->>User: 起動エラー(終了値1・標準エラー、HTTP未受付)
        end
        alt 保存・検証・読込みが成功
            App->>App: 確定本体からメモリ状態を準備・起動用CSRFトークン生成
            App->>HTTP: 127.0.0.1:8765のみ受付開始
            alt ポート使用中
                App-->>User: 明示エラーで終了(別ポートへ変更しない)
            else 受付成功
                User->>HTTP: 手動でブラウザーから利用URLを開く
                HTTP-->>User: 外部資産を使わない画面HTML
            end
        else 保存・検証・読込みが失敗
            Note over App,HTTP: HTTP未受付のまま終了、修復・初期化・自動再試行なし
        end
    end
```

OSロックはプロセス終了まで保持する。図は失敗で終了した枝から後続処理へ進むことを意図しない。version:1からの移行はversion:2確定後にversion:3へ進み、version:3移行に失敗した場合はversion:2本体を残して次回起動で続行する。新規初期化・各移行の保存確定点は本体の原子的置換であり、確定後の異常は次回起動で新本体を検証する。起動失敗の内部コード・通知・復旧は根拠本文に従う。

## 2. F1・F2の検索と画面復帰

根拠: [画面操作](./screens-pdd.md#legacy-2-2)、[F2画面と共通メニュー](./screens-pdd.md#legacy-9-7)、[検索・ページ処理](./business-rules.md)、[API](./api.md)。

```mermaid
sequenceDiagram
    actor User as 利用者
    participant UI as ブラウザー画面
    participant API as Go API
    participant Data as 検証済みメモリデータ
    User->>UI: 検索ボタンまたは検索欄Enter
    UI->>UI: F1/F2固有の入力制約を検証
    alt 入力不正
        UI-->>User: 入力エラー・直前結果は未適用表示、送信しない
    else 正常入力
        UI->>UI: 適用条件を確定・ページ1・読込中表示
        UI->>API: GET /api/orders または /api/resources
        alt HTTP応答を受信
            API->>API: Host・メソッド・URL上限・クエリを検証
            alt 不正要求または処理失敗
                API-->>UI: 規定のJSONエラー
            else 正常要求・処理成功
                API->>Data: 同期制御下で参照・検索・安定ソート・ページ補正
                Data-->>API: items・total・補正page・page_size
                API-->>UI: 200 JSON・キャッシュ禁止
            end
        else 通信失敗または10秒タイムアウト
            UI->>UI: 当該取得の失敗を検出(表示はまだ変更しない)
        end
        UI->>UI: 成功・エラー・通信失敗・タイムアウト共通で現在の画面・取得との対応を確認
        alt 現在の画面・取得に対応し、待機中
            UI->>UI: 当該取得の待機を解除
            alt 成功応答
                UI-->>User: 結果を表示(0件も正常表示)
            else エラー応答・通信失敗・タイムアウト
                UI-->>User: 失敗通知と再取得案内(旧結果を最新と偽らず、空の成功結果へ置換しない)
            end
        else 古い取得・画面切替後・既に待機終了した取得
            UI->>UI: 現在の結果・条件・通知・待機状態を変更しない
        end
    end
    User->>UI: 共通メニューで別画面へ移動・元の画面へ戻る
    UI->>UI: 画面別の適用条件・件数・ページを復元、未適用入力を破棄
    UI->>API: 復元した条件で再取得
    Note over User,UI: F1取り下げ実行中は共通メニュー・一覧へ戻るを操作不可
```

件数変更・ページ移動は適用済み条件を使用する。ブラウザー再読み込みは表示中画面を保ち、条件は初期化する。F1の複数語・1,000コードポイント上限とF2の単一語・100コードポイント上限を共通化しない。

表示・通知・待機解除は現在の画面・取得に対応する結果だけに適用する。タイムアウト等で待機を終了した取得の遅延応答や、別の取得に切り替えた後のエラーで現在の画面状態を変更しない。画面復帰時の再取得にも同じ判定を適用する。2026-10-08の設計レビュー軽微指摘1件に対し、既存の古い応答除外規則を全結果の共通分岐として可視化した。新たな業務仕様や画面フローは追加していない。

## 3. 取り下げの状態ガード・時計検査・保存

根拠: [日時・状態の整合性](./data-model.md#legacy-4-1)、[API応答](./api.md#legacy-5)、[原子的保存](./storage-operations.md#legacy-7-2)、[画面操作](./screens-pdd.md#legacy-2-2)。

```mermaid
sequenceDiagram
    actor User as 利用者
    participant UI as ブラウザー詳細画面
    participant API as Go API
    participant Data as メモリ状態・更新ロック
    participant Store as ローカルNTFS保存領域
    User->>UI: 確認モーダルで取り下げる
    UI->>UI: 連打・閉鎖・共通メニュー・一覧へ戻るを無効化
    UI->>API: POST /api/orders/{order_id}/withdraw(本文なし・CSRFヘッダー)
    API->>API: Host・Origin・CSRF・メソッド・ID・本文を検証
    alt 不正要求
        API-->>UI: 規定のJSONエラー(更新しない)
    else 正常要求
        API->>Data: 更新ロック取得・最新オーダーを確認
        alt 存在しないオーダー
            API-->>UI: 404 ORDER_NOT_FOUND
        else 取り下げ済み
            API-->>UI: 200 現在のorder(履歴・日時の再変更なし)
        else 完了済み
            API-->>UI: 409 ORDER_NOT_WITHDRAWABLE
        else 受付中または処理中
            API->>API: 現在時刻を1回取得・最終履歴日時とUTC時点で比較
            alt 現在時刻が最終履歴日時より前
                API-->>UI: 409 CLOCK_INCONSISTENT(本体・メモリ・台帳変更なし)
            else 同時刻または後
                API->>Data: コピー上でstatus・updated_at・履歴1件を変更
                Note over Data,Store: 同じ取得時刻を共用、他オーダー・申込情報・resourcesは不変
                API->>Store: 同一ディレクトリの一時ファイルへ全version:2を書込み
                API->>Store: File.Sync・閉鎖・本体読取ハンドル閉鎖
                API->>Store: MoveFileExWで同一ボリューム原子的置換
                alt 確定前の書込み・同期・閉鎖・置換失敗
                    API-->>UI: 500 DATA_WRITE_FAILED(旧本体・旧メモリ保持)
                else 本体置換が確定
                    API->>Data: 保存済み状態をメモリへ反映
                    alt メモリ反映を継続できない致命的異常
                        API->>API: サーバー停止(再起動で確定本体から復元)
                    else メモリ反映成功
                        API-->>UI: 200 保存済みorder
                    end
                end
            end
        end
        API->>Data: 処理終了時に更新ロック解放
    end
    Note over UI,API: 応答完了・通信失敗・10秒タイムアウトで画面の待機を解除
    UI-->>User: 応答に応じた通知・状態別操作可否
```

ロックは最新状態確認から保存・メモリ反映まで保持する。図の「コピー」は変更候補であり、確定前に共有メモリを変更しない。終端状態のガードは時計検査より先で、取り下げ済みの再送は時計逆転時も200。置換確定後の応答断を保存失敗と通知しない。

## 4. 応答断後の確認・再送

根拠: [取り下げ結果の保存](./business-rules.md#legacy-3-2)、[複数タブ方針](./screens-pdd.md#legacy-9-8)、[API](./api.md#legacy-5)。

```mermaid
sequenceDiagram
    actor User as 利用者
    participant UI as ブラウザー詳細画面
    participant API as Go API
    Note over UI,API: 取り下げ要求後、通信断または10秒タイムアウト
    UI-->>User: 結果未確認を通知・待機中の操作制限を解除
    Note over UI,API: 要求の自動再送なし、保存成否を断定しない
    User->>UI: 手動で状態を再取得
    UI->>API: GET /api/orders/{order_id}
    alt 再取得成功
        API-->>UI: 200 最新のorder
        alt 受付中または処理中
            UI-->>User: 詳細更新・取り下げ再実行可能
        else 完了または取り下げ
            UI-->>User: 詳細更新・取り下げ非活性
        end
    else 再取得失敗
        UI-->>User: 結果未確認を維持・失敗通知、利用者による再送は可能
    end
    opt 利用者が取り下げを再実行
        UI->>API: POST /api/orders/{order_id}/withdraw
        API->>API: 最新状態ガード・既存の冪等契約を適用
        API-->>UI: 状態に応じた200・409等の規定応答
    end
    Note over User,UI: 別タブの自動同期なし、ブラウザー終了・再読み込み後は取得で現在状態を確認
```

<a id="draft-5"></a>

## 5. F3申込確定・冪等再送(承認済み)

根拠: [F3要件](../requirements/f3-order-submission.md)、[F3 API](./api.md#draft-9-9)、[データモデル](./data-model.md#draft-9-9)、[保存](./storage-operations.md#draft-9-9)。

```mermaid
sequenceDiagram
    actor User as 利用者
    participant UI as ブラウザー申込画面
    participant API as Go API
    participant Data as メモリ状態・更新ロック
    participant Store as ローカルNTFS保存領域
    User->>UI: フォーム入力・確認・確定
    UI->>UI: 入力検証・Idempotency-Key生成
    UI->>API: POST /api/orders(JSON・同じkeyで再送)
    API->>API: Host/Origin/CSRF・key・payload検証
    API->>Data: 更新ロック取得・Submission keyとOrder申込属性を照合
    alt 既存key・同一正規化payload
        Data-->>API: 既存orderを取得
        API-->>UI: 200 同一order
    else 既存key・異なるpayload
        API-->>UI: 409 IDEMPOTENCY_KEY_CONFLICT
    else 新規key
        API->>Data: 最小の未使用ID採番・Order候補作成
        Data->>Store: version:3全体を一時ファイルへ書込み・同期・原子的置換
        alt 置換失敗
            Store-->>API: 保存失敗
            API-->>UI: 500 DATA_WRITE_FAILED(状態変更なし)
        else 置換成功
            Store-->>Data: 確定
            Data-->>API: メモリへ反映
            API-->>UI: 201 {order}
        end
    end
    alt 通信断・応答未確認
        UI-->>User: 結果未確認・同じkeyで再送またはF1履歴で確認
    else 応答あり
        UI-->>User: ID・受付結果を表示
    end
```

## 6. F4/F5/F6参照取得(承認済み)

根拠: [F4/F5/F6要件](../requirements.md)、[追加API](./api.md#draft-9-9)、[追加業務ルール](./business-rules.md#draft-9-9)。

```mermaid
sequenceDiagram
    actor User as 利用者
    participant UI as ブラウザー画面
    participant API as Go API
    participant Data as 検証済みメモリデータ
    User->>UI: ダッシュボード/詳細/操作履歴を開く
    UI->>API: GET /api/dashboard, /api/resources/{id}, または /api/activity
    API->>API: Host・URL・path/query検証
    alt ダッシュボード
        API->>Data: 全orderを集計し上位5件を選択
    else リソース詳細
        API->>Data: resource特定・完全一致orderを検索
    else 操作履歴
        API->>Data: 全status_historyをflatten・順序確定・ページ処理
    end
    alt 読取失敗・不正入力・対象なし
        API-->>UI: 規定JSONエラー(404と正常0件を区別)
        UI-->>User: エラー通知・再取得案内
    else 成功
        Data-->>API: スナップショット
        API-->>UI: 200 JSON・Cache-Control:no-store
        UI-->>User: 件数/一覧/詳細を表示
    end
    Note over UI,Data: すべて参照専用。台帳・order・status_historyを変更しない
```

## 7. ブラウザー別設定保存(承認済み)

根拠: [F7要件](../requirements/f7-settings.md)、[保存設計](./storage-operations.md#draft-9-9)。

```mermaid
sequenceDiagram
    actor User as 利用者
    participant UI as ブラウザー設定画面
    participant LS as 当該ブラウザープロファイルのlocalStorage
    User->>UI: 20/50/100を選択し保存
    UI->>LS: 許可値を保存
    alt 保存成功
        LS-->>UI: 確定
        UI-->>User: 保存済みを表示
        Note over UI: 対象一覧を次に開いた時から適用
    else localStorage不可/容量/ポリシーエラー
        LS-->>UI: 例外
        UI-->>User: 保存失敗を通知、成功表示しない
    end
```

## 8. version:2→3冪等性データ移行(承認済み)

根拠: [データモデル](./data-model.md#draft-9-9)、[保存・移行](./storage-operations.md#draft-9-9)、[初期データ・性能](./seed-performance.md#draft-9-9)。

```mermaid
sequenceDiagram
    participant App as Goアプリ起動処理
    participant Store as ローカルNTFS保存領域
    App->>Store: 排他ロック後にversion検証
    alt 有効なversion:2
        App->>App: orders/resourcesを従来規則で検証
        App->>App: 空のsubmissions配列を含むversion:3候補を作成・検証
        App->>Store: 同一ディレクトリ一時ファイルへ全JSONを書込み・同期
        alt 置換前失敗
            App-->>Store: 旧version:2本体を保持
            App->>App: 起動失敗・終了値1・HTTP未受付
        else 原子的置換成功
            Store-->>App: version:3本体を確定
            App->>App: 起動処理を継続
        end
    else version:1
        App->>Store: 既存規則でversion:2移行を完了後にversion:3移行
        Note over App,Store: 途中の失敗では直前の完全なversionを保持、HTTP未受付
    else version:3
        App->>App: orders/resources/submissionsの相互整合を検証
    else 不正/未知version
        App->>App: 起動失敗・自動修復なし・HTTP未受付
    end
```

移行ではOrder/Resource内容を改変しない。version:1からの二段階移行は各置換で完全な版だけを残し、次回起動で有効な直前版から継続する。Downgrade起動は非対応で、version:2以前のexeはversion:3を明示的に拒否する。

新しい処理の図を追加するときは機能番号・根拠本文を明記し、成功だけでなく入力不正・業務拒否・保存失敗・結果未確認の該当分岐を確認する。API・データ・保存・画面の本文変更時は図も再確認する。5〜8節はレビュー完了・PM承認済みのF3〜F7追加設計である。
