# 要件定義書(db-link)

ステータス: F1〜F7要件承認済み。単体試験の正式再実行・記録修正済み、再レビュー・PM承認待ち
最終更新: 2026-10-23

本書は要件の入口・機能索引。詳細と受入条件は以下の分割文書を正本とし、入口だけを読んで仕様全体を確認したとは扱わない。F1〜F7の要件と2026-10-13追加のF3/F4申込導線・version:3初回作成条件はAI再レビュー指摘なし・PM承認済み(QA-20261019-001)。実装フェーズはレビュー指摘なしで完了し、2026-10-19にユーザー承認済み。2026-10-21にF1〜F7の単体テスト作成着手をPM承認済み。2026-10-22の正式全体実行はGo・フロントとも成功し、2026-10-23の単体試験記録レビュー指摘は資料修正と復元後の回帰確認まで実施済み。修正後の再レビューとPM完了承認は未実施で、結合試験以降は未着手。

現在の工程状況は[プロジェクト進捗](../progress.md)、実装フェーズのふりかえりは[KPT](../kpt.md)を参照。

## 内容別の要件文書

- [共通・非機能要件](./requirements/common.md)
- [F1 オーダー履歴](./requirements/f1-orders.md)
- [F2 回線・ルーター一覧](./requirements/f2-resources.md)
- [F3 申込受付](./requirements/f3-order-submission.md)
- [F4 リソース一覧・詳細](./requirements/f4-resource-detail.md)
- [F5 ダッシュボード](./requirements/f5-dashboard.md)
- [F6 通知・操作履歴](./requirements/f6-activity-history.md)
- [F7 表示設定](./requirements/f7-settings.md)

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
| F3. 申込受付 | [f3-order-submission.md](./requirements/f3-order-submission.md) |
| F4. リソース一覧・詳細 | [f4-resource-detail.md](./requirements/f4-resource-detail.md) |
| F5. ダッシュボード | [f5-dashboard.md](./requirements/f5-dashboard.md) |
| F6. 通知・操作履歴 | [f6-activity-history.md](./requirements/f6-activity-history.md) |
| F7. 表示設定 | [f7-settings.md](./requirements/f7-settings.md) |
| 5. 非機能要件 | [common.md](./requirements/common.md) |
| 6. 参照ルールの遵守 | [common.md](./requirements/common.md) |
