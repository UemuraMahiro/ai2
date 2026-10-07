# フェーズ2: 実装設計テンプレート集 (ドラフト)

このファイルはフェーズ2（技術選定→実装設計）で使用する標準テンプレートをまとめたドラフト集です。
本テンプレートは `docs/design.md` / `docs/requirements.md` の草案を実装に落とし込む際の雛形として利用してください。

ロールマッピング（簡潔例）:
- **viewer**: 画面閲覧・検索のみ可（例: SIM 一覧の参照、CSV ダウンロードの起点確認）。
- **operator**: 一次操作可能（例: バルク申込作成、ステータス変更依頼。ただし承認は不可）。
- **approver**: 重要操作承認可（例: 申込の最終確定、キャンセル承認）。
- **admin**: システム設定・キー管理・監査ログ閲覧権限を含む全権限。

（注）各ロールの最小権限はフェーズ2で API 毎に厳密化してください。

## 1. API スキーマテンプレート
  - **概要**: バルクオーダー作成
  - **Request (例)**:
    ```json
    { "type":"SIM_SUSPEND", "targetIds":["sim-1"], "params":{}, "idempotencyKey":"<uuidv4>", "requestedBy":"user-1" }
    ```
  - **Response (成功)**: `202`
    ```json
    { "id":"order-1", "status":"RECEIVED", "createdAt":"2026-09-09T12:00:00Z" }
    ```
  - **Response (重複)**: `202`
    ```json
    { "id":"order-1", "status":"RECEIVED", "note":"duplicate" }
    ```
  - **Errors**: 以下のエラーコードテンプレート参照
  - **Notes**: 必須ヘッダ例: `Authorization: Bearer <token>`, `Idempotency-Key: <uuid>`

## 実装テンプレ: Python による RMW 保護の呼び出し例

以下は `file_lock()` コンテキストマネージャで RMW を保護し、書込は `atomic_write(..., use_lock=False)` を使う呼び方の例です。実装チームはこの呼び方を標準として守ってください。

```python
import json
import time

import portalocker

from scripts.atomic_write import file_lock, atomic_write

def update_orders_file(path, modify_fn, max_attempts=20):
    """読み取り→変更→書込 をプロセス間ロックで保護するテンプレ."""
    attempts = 0
    while True:
        attempts += 1
        try:
            with file_lock(path, lock_timeout=5.0):
                # 1) 読み取り
                with open(path, 'r', encoding='utf-8') as f:
                    data = json.load(f)

                # 2) 変更ロジック(アプリケーション実装)
                new_data = modify_fn(data)

                # 3) 書込（ライブラリ側の atomic_write は use_lock=False を使う）
                atomic_write(path, new_data, use_lock=False)

            return True
        except portalocker.exceptions.LockException:
            if attempts >= max_attempts:
                raise
          time.sleep(min(1.0, 0.05 * (1.5 ** (attempts - 1))))

``` 

注: 上記はテンプレであり、`modify_fn` は純粋関数に近い副作用の少ない実装にしてください。また、例外クラスやリトライ上限はチームの運用ポリシーで調整可能です。

## 2. エラーコードテンプレート
- **フォーマット**:
  ```json
  { "code":"ERR_CODE", "message":"ユーザ向け説明", "detail":{...} }
  ```
- **推奨コード一覧**:
  - `ERR_BAD_REQUEST` → HTTP 400
  - `ERR_UNAUTHORIZED` → HTTP 401
  - `ERR_FORBIDDEN` → HTTP 403
  - `ERR_NOT_FOUND` → HTTP 404
  - `ERR_CONFLICT` → HTTP 409 (楽観ロック/業務競合)
  - `ERR_INTERNAL` → HTTP 500

## 3. 監査ログテンプレート
- **必須項目**: `timestamp, actorId, action, resourceType, resourceId, idempotencyKey, requestSummary, resultStatus, serverTraceId`
- **保存期間(暫定)**: PM 承認に従い `324h` を参照。
- **出力例**:
  `2026-09-09T12:00:00Z user-1 CREATE ORDER order-1 key-123 {targets:1} RECEIVED trace-xyz`
- **運用注記**: ログ参照は監査ロールのみ許可。改竄検知のためハッシュ/署名保存を検討。

## 4. 補償(Undo)フローテンプレート
- **適用範囲**: 補償可能な操作の一覧を明示(例: `SIM_SUSPEND`, `GROUP_REMOVE`)。補償不可項目は除外。
- **基本フロー**:
  1. 操作登録 (order.status = `RECEIVED`)
  2. 非同期処理開始 (`PROCESSING`)
  3. 補償受付期間内に `POST /api/orders/{orderId}/undo` を受領したら補償トランザクションを実行
  4. 補償結果を `COMPENSATED` / `COMPENSATION_FAILED` として記録
- **部分成功時の扱い**: 各対象単位で補償を試行。補償失敗が残る場合は `COMPENSATION_FAILED` を返し手動対応を指示。

## 5. 認証・権限テンプレート
- **方式候補**: `Bearer` トークン (JWT) + RBAC
- **基本ロール例**: `viewer`, `operator`, `approver`, `admin`
- **ヘッダ/クレーム例**: `Authorization: Bearer <token>`; JWT claims に `sub`, `roles` を含める。
- **権限マッピング例**:
  - `POST /api/orders` → `operator` 以上
  - `GET /api/orders` → `viewer` 以上
  - `POST /api/orders/{id}/cancel` → `approver` 以上 (運用で調整)

## 5.x APIごとの権限マッピング（テンプレ）

  - `POST /api/orders` | POST | `operator` 以上 | JWT claim: `sub`, `roles`
  - `GET /api/orders` | GET | `viewer` 以上 | JWT claim: `sub`, `roles`
  - `GET /api/orders/{orderId}` | GET | `viewer` 以上 | JWT claim: `sub`, `roles`
  - `PATCH /api/sims/{simId}/status` | PATCH | `operator` 以上 | JWT claim: `sub`, `roles`
  - `POST /api/orders/{orderId}/undo` | POST | `operator` 以上 | JWT claim: `sub`, `roles`
  - `POST /api/orders/{orderId}/cancel` | POST | `approver` 以上 | JWT claim: `sub`, `roles` (運用で調整)

  注: 上記はテンプレ案です。最終的なロール名・細かいマッピングは組織ポリシーおよび技術選定で確定してください。

## 5.y Undo（補償）API 仕様（テンプレ）

  ```json
  { "requestedBy":"user-1", "reason":"mistake", "clientTime":"2026-09-09T12:01:00Z" }
  ```
  ```json
  { "orderId":"order-1", "status":"COMPENSATION_REQUESTED", "expectedCompletion":"2026-09-09T12:05:00Z" }
  ```
  - 成功: `COMPENSATED`（監査ログに補償結果を記録）
  - 部分成功: `COMPENSATION_PARTIAL`（失敗対象の一覧と手動対応手順を付与）
  - 失敗: `COMPENSATION_FAILED`（エスカレーション手順/管理者手順を提示）

## 6. 受入試験ケーステンプレート
- **例 (同キー再送)**:
  - `id`: TC-001
  - `title`: 同一 `idempotencyKey` の再送で重複処理回避
  - `preconditions`: SIM 存在
  - `request`: `POST /api/orders` (key=K) を 2 回送信
  - `expectedStatus`: `202` / `202`
  - `expectedBodyPattern`: 同一 `orderId` を返す
  - `expectedAuditLog`: 2 件のリクエストログ、1 件の処理エントリ

---
注: 上記テンプレートはフェーズ2 の開始時にチームで合意の上、必要に応じて拡張・修正してください。

## 運用化案: 設計レビューの PR/Merge ガイドライン

目的: 設計段階で繰り返し指摘される項目を未然に防ぎ、マージ時点で必要な承認が揃っていることを保証する。

必須ワークフロー:
1. Pull Request 作成時に `設計レビュー必須チェックリスト` を PR description に貼付し、各項目に `owner` をアサインする。
2. 必須項目(認証/JWKS、監査ログ、冪等性、補償、セキュリティ受入試験基準)は `blocked` 欄に自動的に表示し、未完了の場合は Merge を禁止する。
3. 各 owner は該当項目の完了(ドキュメント更新・承認取得)後、`docs/approvals.yml` の `approver` / `date` を記入し、同じ承認ID・承認内容を `docs/qa_log.md` に追記する。
4. 最終マージ条件: すべてのチェックリスト項目が `Done`、`docs/qa_log.md` に必要な承認エントリが存在、セキュリティ/法務(必要時)の承認が完了していること。

実装手段案（例）:
- `.github/workflows/tests.yml` の `Verify approvals` と `Run pytest` をブランチ保護の必須ステータスチェックに設定する。`scripts/verify_approvals.sh` は `docs/approvals.yml` の必須欄を YAML として検証し、空欄が1件でもあれば非0で終了する。
- Branch protection rule と組み合わせて `main` ブランチへの直接マージを防止し、PR によるレビューフローを強制する。

注意: GitHub のブランチ保護設定はリポジトリ管理者が設定してください。CI が緑でも必要承認者による署名が代替されることはありません。

## 7. 認証 (JWT) 実装テンプレ

- **発行者 / 検証**: トークンの `iss`(issuer) を明示し、検証時は `iss` と `aud`、`exp`、`nbf` をチェックすること。検証に用いる公開鍵は **JWKS URL** を経由して取得する運用を標準とする。
- **鍵ローテーション**: 鍵ローテーションは定期的に行い、ローテーション時は旧鍵の猶予期間を設ける(例: 48 時間)。JWKS の `kid` により鍵識別を行い、正しくフォールバックできることを確認する。
- **失効・リフレッシュ**: 長期認証が必要な場合はリフレッシュトークン運用を採用する。失効トークン(ブラックリスト)の管理方法と TTL を定義する。短期アクセストークン(例: 5〜15 分)を推奨。
- **検証手順(簡易)**: 1) `Authorization` ヘッダの存在確認、2) Bearer トークン抽出、3) JWT 構文・署名検証、4) `iss`/`aud`/`exp`/`nbf` チェック、5) `roles` クレーム確認。

## 8. 監査ログ仕様(拡張)

- **必須フィールド**: `timestamp`, `actorId`, `action`, `resourceType`, `resourceId`, `idempotencyKey`, `requestSummary`, `responseSummary`, `resultStatus`, `serverTraceId`, `signature`
- **保持期間(暫定)**: 法務要件に従うが、暫定で 1 年を基本とする。`idempotencyKey` に関わる操作ログの短期間検索要件(324h)を満たすよう、直近 324h 分は即時検索可能領域に保持する。
- **改竄検知**: 監査ログには HMAC-SHA256 等によるレコード単位の署名またはチェーンハッシュを付与する。署名鍵は監査用の専用鍵で管理し、鍵ローテーション方針を定める。
- **保存場所とアクセス制御**: 監査ログは本番とは分離された監査ストア(読み取り専用ミラー等)に保存し、閲覧・エクスポートは `admin` ロールのみ許可する。エクスポート時は手動承認ワークフローを経る。
- **監査ログのエクスポート/アーカイブ**: 古いログは暗号化アーカイブへ移行し、復元/照合プロセスを文書化する。

## 9. 冪等性ストレージ運用(実運用ガイド)

- **保存戦略**: `idempotencyKey` は専用テーブル/コレクションに `idempotencyKey, orderId, requestedBy, status, createdAt, updatedAt` を保存する。参照はインデックスを張ること。
- **GC ポリシー(暫定)**:
  1. 完了済 (COMPLETED/FAILED) かつ 保持期間(324h)超過 → アーカイブ→90日後に完全削除。
  2. 未完了 (PROCESSING 等) で期限超過 → 自動アラートを発行し運用担当が確認・再試行または手動処理を行う。
- **監視/アラート**: テーブルサイズが閾値(例: ストレージ容量の80%)を超えた場合、または一定期間 `PROCESSING` のオーダーが閾値を超えた場合にアラートを出す。
- **ヘッダ優先ルール**: `Idempotency-Key` ヘッダが存在する場合はヘッダ値を優先する。リクエストボディに `idempotencyKey` があり両者が不一致の場合は `400 Bad Request` を返す。

## 10. 補償(Undo) 運用詳細

- **補償受付ウィンドウ(暫定)**: 操作確定から 24 時間以内は補償リクエストを高優先で受け付ける。324 時間を超える補償は管理者による個別判断とする。
- **補償可否判定**: 補償可能な操作（内部状態変更のみで完結するもの）と補償不可の操作（外部請求確定等）を列挙し、API は補償不可の場合 `400`/`409` を返却する。
- **再試行とエスカレーション**: 補償処理は自動再試行(指数バックオフ)を最大 3 回実施。全自動で失敗した場合は管理者にエスカレーションし、手動介入ログを作成する。
- **監査**: 補償の各試行は必ず監査ログへ記録する(試行回数・結果・担当者/自動フラグ等)。

## 11. セキュリティ試験テンプレート

- **IDOR テスト**: 他ユーザーの `orderId` / `simId` を参照・更新できないことを検証するケースを追加。
- **JWT 改竄検証**: 署名を改竄した JWT を送付した場合に `401` となることを確認するケース。
- **権限昇格テスト**: `viewer` ロールで `POST /api/orders` 等の操作が拒否されることを確認するケース。
- **CSRF テスト**: 重要操作に対して CSRF 保護が必要な場合はトークン検証を実施する(必要性は技術選定で確定)。

## 12. ロール定義（簡易）

- `viewer`: 一覧・照会のみ可能。`GET` 系に限定。
- `operator`: 一般的な操作(オーダー作成等)が可能。`POST /api/orders` 等。
- `approver`: 承認系操作(キャンセル/承認)を行える。
- `admin`: 全権限。監査ログのエクスポート等特権操作を行える。

---
注: 上記はテンプレ案です。鍵管理・監査仕様・補償 SLA 等の最終値はセキュリティ/法務チームと合意の上で確定してください。

## Appendix A: 全退避 (old/) 実行チェックリスト と 最小コマンド集

目的: リポジトリ内の「既存ソース一式・モック・スクリプト・テスト」等を安全に `old/` に退避し、新規実装を `service/` 配下で開始するための最小実行手順を示します。設計チームは手順書を作成し、実行はリポジトリ管理者/Platform Ops が行ってください。

前提:
- 実行はローカルクローンまたは CI の保守 runner 上で行う。必ず事前に以下を満たすこと:
  - ワーキングツリーはクリーン(`git status` が空)であること
  - 重要な未コミット変更は別ブランチへ保存済みであること
  - 管理者権限でのファイル操作権限があること

主要手順(最小):
1) スナップショットを作成 (タグ)

```bash
git fetch --all --prune
git checkout main
git pull --ff-only
git tag -a pre-migration-20261007 -m "pre-migration snapshot"
git push origin pre-migration-20261007
```

2) 新規ブランチ作成(任意だが推奨)

```bash
git checkout -b migration/move-to-old-20261007
```

3) `old/` を作成し、既存ファイルを `git mv` で移動 (履歴保持)

注: ファイル数が多い場合はディレクトリ単位で `git mv` を実行してください。

```bash
git mv mock old/mock
git mv scripts old/scripts
git mv services old/services
git mv tests old/tests
git mv artifacts old/artifacts
git mv src old/src || true
git mv app.py old/app.py || true
git commit -m "chore: move existing code and assets to old/ (preparing new service/)"
```

Windows PowerShell の場合は `Move-Item` ではなく `git mv` を優先してください（履歴保持のため）。どうしても GUI/OSコマンドで移動した場合は `git add -A` と `git rm --cached` の手順で履歴取り扱いを検討してください。

4) 機密ファイルの扱い

- `data/keys/` 等の機密ファイルは `old/` に残さず、別の安全な保管場所へ移動するか、削除する。
- 実行例（運用担当が実行）:

```powershell
# PowerShell (運用側で実行)
mkdir C:\secure-storage\db-sign-pre-keys
Move-Item -Path data\keys\* -Destination C:\secure-storage\db-sign-pre-keys\
# Git 上には秘密情報を残さない
git rm --cached -r data/keys || true
git commit -m "chore: remove sensitive keys from repo; moved to secure storage"
```

5) 新規 `service/` ディレクトリの初期化

```bash
mkdir service
echo "# service - new implementation" > service/README.md
echo "portalocker" > service/requirements.txt
git add service/README.md service/requirements.txt
git commit -m "chore: create service/ bootstrap for new implementation"
```

6) CI ワークフローの分離案（例）
- 旧コード用ジョブ: `ci/legacy-tests`（保守用）
- 新規用ジョブ: `ci/service-tests`（開発用）

簡易変更例 (`.github/workflows/tests.yml`) の案コメントを PR に含めて提出してください。CIの有効化/変更はリポジトリ管理者が行います。

7) 検証

- リポジトリ状態を確認:

```bash
git status --porcelain
git ls-tree -r HEAD --name-only | sed -n '1,200p'
```

- テストを実行 (旧コードのテストが必要な場合は保守ジョブで実行):

```bash
pytest -q
```

8) 既定のロールバック手順 (最小)

- 退避直後で問題があれば、タグをチェックアウトして元に戻す:

```bash
git checkout -b rollback-to-pre-migration pre-migration-20261007
# もしくは main へ強制リセット(管理者のみ)
git checkout main
git reset --hard pre-migration-20261007
git push --force origin main
```

運用上の注意:
- 実行は必ず管理者が行い、作業ログ(`artifacts/ops/migration_20261007.log`) を残すこと。
- PR を作成して変更内容をレビュー・承認後にマージすること。
- 機密情報の移動・削除は Security / Platform Ops の承認を得てから実行すること。

テンプレ完了: 設計チームは上記を `docs/implementation-templates.md` に追加しました。実行希望であれば、移行実行用の PR 用ドラフトを作成します（運用担当がその PR をレビュー・マージして実行してください）。
