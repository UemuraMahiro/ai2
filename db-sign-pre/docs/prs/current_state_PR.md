PR: Snapshot before project reset

概要
- 現状のリポジトリをそのまま保存するためのスナップショットPRです。
- このPR は `db_link` ブランチを作成し、現在の全ファイルをコミットした上で作成してください。

目的
- 新規プロジェクト化の前に既存資産を保存し、レビューと承認の記録を残す。

変更点
- なし（スナップショットのみ）。

手順（推奨）
1. ローカルで次を実行してブランチを作成し、現在状態をコミットしてください:

```bash
git checkout -b db_link
git add -A
git commit -m "chore: snapshot before project reset"
git push -u origin db_link
```

2. GitHub 上で `db_link` ブランチから PR を作成し、レビューアと承認者をアサインしてください。

備考
- 機密情報(`data/keys/*`)はリポジトリに残さないでください。必要であれば別途安全なストレージへ移行してください。
