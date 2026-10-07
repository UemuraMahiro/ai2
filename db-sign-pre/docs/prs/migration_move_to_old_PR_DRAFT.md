# PR: Move existing source & mock to `old/` and bootstrap `service/`

## 概要
このPRは既存のソース一式（モック・スクリプト・テスト等）を `old/` に退避し、新規実装用の `service/` を初期化するためのドラフトです。実行はリポジトリ管理者/Platform Ops が行い、設計チームは手順と検査リストを提供します。

## 何をするか（要点）
- `pre-migration-YYYYMMDD` タグを作成しスナップショットを保存
- ブランチ `migration/move-to-old-YYYYMMDD` を作成
- `git mv` で以下を `old/` に移動してコミット
- `data/keys/` 等の機密ファイルはリポジトリ外の安全な保管場所へ移動（運用担当が実施）
- `service/` ディレクトリを作成し初期ファイルを追加
- CI ワークフローを分離するためのコメント/PR を作成（CI 設定は管理者が適用）

## 想定移動対象（レビュー時に差分確定）
- mock/
- scripts/
- services/
- tests/ (存在する場合)
- artifacts/
- src/ または app.py 等のルート実行ファイル
- その他: プロジェクト固有のランタイム・ビルド成果物

※ 実際の移動対象はPR作成時の `git status`/`git ls-tree` を基に最終決定してください。

## 実行コマンド（最小）

```bash
# 必須: 現状を同期・クリーンにする
git fetch --all --prune
git checkout main
git pull --ff-only

# スナップショット
git tag -a pre-migration-20261007 -m "pre-migration snapshot"
git push origin pre-migration-20261007

# ブランチ作成
git checkout -b migration/move-to-old-20261007

# git mv による移動(例)
git mv mock old/mock
git mv scripts old/scripts
git mv services old/services
git mv tests old/tests || true
git mv artifacts old/artifacts || true
git mv src old/src || true
git mv app.py old/app.py || true

git commit -m "chore: move existing code and assets to old/ (preparing new service/)"
git push origin migration/move-to-old-20261007
```

### 機密ファイルの移行（運用担当が実行）

```powershell
# 例: Windows の PowerShell
mkdir C:\secure-storage\db-sign-pre-keys
Move-Item -Path data\keys\* -Destination C:\secure-storage\db-sign-pre-keys\
git rm --cached -r data/keys || true
git commit -m "chore: remove sensitive keys from repo; moved to secure storage"
git push origin migration/move-to-old-20261007
```

## `service/` ブートストラップ（最小）

```bash
mkdir service
echo "# service - new implementation" > service/README.md
echo "portalocker" > service/requirements.txt
git add service/README.md service/requirements.txt
git commit -m "chore: create service/ bootstrap for new implementation"
git push origin migration/move-to-old-20261007
```

## PR本文テンプレ（レビュー用）

Title: chore(migration): move existing code and assets to old/ and bootstrap service/

Body:
- 目的: 既存のソース一式を `old/` に退避し、新規実装を `service/` で開始する準備を行う。
- 実行者: リポジトリ管理者 / Platform Ops
- 実行内容(要約): `mock/`, `scripts/`, `services/`, `tests/`, `artifacts/`, `src/`, `app.py` を `old/` に移動。`data/keys/` はリポジトリ外の安全な保管場所へ移動（運用担当が実施）。
- 影響範囲: PR マージ後、既存ファイルのパスが変更されるため一部参照パスや CI が一時失敗する可能性あり。CI 設定の更新を同時に行うことを推奨。
- ロールバック手順: タグ `pre-migration-20261007` を用いてリポジトリを復元する手順を PR に記載。

## チェックリスト（PR 作成者）
- [ ] `pre-migration-YYYYMMDD` タグを作成し push した
- [ ] 退避対象の一覧が PR に明記されている
- [ ] 機密ファイルの移行計画が Security / Platform Ops により確認済み
- [ ] CI/Workflow 変更案を PR に添付（管理者が適用）
- [ ] 実行ログ出力先 `artifacts/ops/migration_20261007.log` を指定

## レビュワー候補
- Platform Ops (owner)
- リポジトリ管理者
- Security (機密ファイルハンドリング確認)
- QA (テストおよび回帰確認)

---
作業を実行しますか? 実行希望の場合は私が PR 用のブランチ作成とコミット（`git mv`）のドラフトを生成し、PR本文を含むコミットメッセージを作成します。ただし、実際の `git push`/PR 作成はユーザーのクレデンシャル環境で行う必要があります。
