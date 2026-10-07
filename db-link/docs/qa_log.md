# QAログ(db-link)

ステータス: Draft
最終更新: 2026-10-08

ユーザー決裁が必要だった分岐点のみを「質問/解答/理由/関連」で追記する。既存エントリは書き換えない。

## QA-20261008-001

- 質問: リポジトリ内の `db-sign-pre`(現 `db-link`)配下の資産(docs/mock/scripts等)を全削除し、`.github` のみ残して新規プロジェクト化してよいか。
- 解答: 削除してよい。
- 理由: 新規プロジェクトとして作り直すため。
- 関連: [docs/decision-log.md](./decision-log.md)

## QA-20261008-002

- 質問: 新システムの参照元として docomo business RINK セキュアドWAN(<https://sdpf.ntt.com/services/rink/>)を利用し、db-signからの仕様変更に着手してよいか。概要・詳細情報・プランと料金・APIリファレンスも必要に応じて参照してよいか。
- 解答: 参照してよい。チュートリアルから1画面とその画面に対応する機能を導入する。
- 理由: 新システムの機能検討のため。
- 関連: [docs/requirements.md](./requirements.md) F1. オーダー履歴、[docs/design.md](./design.md)

## 未決事項(PDD、ユーザー回答待ち)

- [docs/design.md](./design.md) 1節のPDD論点(一覧/詳細の画面構成、取り下げ確認UI、デフォルトソート順、ステータス配色)は未確定。設計フェーズで `/pdd-reflection` を通じてユーザーに確認する。
