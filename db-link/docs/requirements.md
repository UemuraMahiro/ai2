# 要件定義書(db-link)

ステータス: 仕様確定・設計フェーズ完了(内容別分割・追加図・関連エージェント説明をPM承認済み、未実装)
最終更新: 2026-10-08

本書は要件の入口・機能索引。詳細と受入条件は以下の分割文書を正本とし、入口だけを読んで仕様全体を確認したとは扱わない。F1・F2の仕様決裁は維持し、内容別分割・追加図・関連エージェント説明の更新は、再レビュー指摘なしを受けてPM完了承認済み(QA-20261008-036)。実装・実動作試験は未着手。

## 内容別の要件文書

- [共通・非機能要件](./requirements/common.md)
- [F1 オーダー履歴](./requirements/f1-orders.md)
- [F2 回線・ルーター一覧](./requirements/f2-resources.md)

## 今後の追加・更新

- 新機能は `requirements/f<N>-<対象>.md` に目的・対象外・業務要件・受入条件をまとめ、本書の機能索引へ追加する。未決仕様は未確定と明記し、機能番号を再利用しない。
- 対象ユーザー・用語・環境・性能などの共通要件は [common.md](./requirements/common.md) を更新し、機能別文書へ同じ規定を複製しない。
- 実現方法は [設計の入口](./design.md) が案内する内容別設計へ記載する。要件変更時は設計・図・受入条件への影響を確認し、必要なPM決裁とレビューを受ける。
- 各変更文書のステータス・最終更新を更新する。過去の決裁は [QAログ](./qa_log.md)・[決定ログ](./decision-log.md) を保持し、追記で記録する。

## 旧章の移動対応表

| 旧章・機能 | 現在の正本 |
|---|---|
| 1. 概要・背景 | [common.md](./requirements/common.md) |
| 2. 対象ユーザー | [common.md](./requirements/common.md) |
| 3. 用語 | [common.md](./requirements/common.md) |
| 4. 機能要件 | 本書の機能索引 |
| F1. オーダー履歴 | [f1-orders.md](./requirements/f1-orders.md) |
| F2. 回線・ルーター一覧 | [f2-resources.md](./requirements/f2-resources.md) |
| 5. 非機能要件 | [common.md](./requirements/common.md) |
| 6. 参照ルールの遵守 | [common.md](./requirements/common.md) |
