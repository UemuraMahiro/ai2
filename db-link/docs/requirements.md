# 要件定義書(db-link)

ステータス: F1〜F7と公式最新Stable対象を維持。例外設計レビュー・PM実装再開承認後に端末提供版の限定確認成功、実装レビュー待ち。公式Stable適合・正式試験は未確認
最終更新: 2026-10-29

本書は要件の入口・機能索引。詳細と受入条件は以下の分割文書を正本とし、入口だけを読んで仕様全体を確認したとは扱わない。F1〜F7の要件と2026-10-13追加のF3/F4申込導線・version:3初回作成条件はAI再レビュー指摘なし・PM承認済み(QA-20261019-001)。実装フェーズはレビュー指摘なしで完了し、2026-10-19にユーザー承認済み。2026-10-21にF1〜F7の単体テスト作成着手をPM承認済み。2026-10-22の正式全体実行はGo・フロントとも成功し、2026-10-23の単体試験記録レビュー指摘は資料修正と復元後の回帰確認まで実施済み。修正後の再レビューとPM完了承認は未実施で、結合試験以降は未着手。

その後の2026-10-23の追加外観は、設計完了/実装着手をPM承認済み(QA-20261023-004)で、本実装へ反映した。最新の実装レビューで差し戻された軽微2件（実装不備）は修正・実装者による回帰確認済みだが、再レビューと追加分のPM承認は未実施。上記の既存実装完了承認・過去の単体試験成功を追加外観の完了承認へ拡張しない。

現在の工程状況は[プロジェクト進捗](../progress.md)、運用上のふりかえりは[KPT](../kpt.md)を参照。

現在の適用結果: QA-012例外設計レビュー指摘ゼロ後、PM承認(QA-20261029-013)で両ブラウザーの実装者限定確認を実施し成功した。[最新引継ぎ](./tests/unit/handoff.md#ブラウザー試験ツール導入とstable版照合)を参照。公式最新Stable適合・正式試験とは分離し、対象要件充足・リリース可・実装完了承認を意味しない。以下は設計反映等の各時点の経緯。

最新状況: PM承認(QA-20261029-012)により、今回の環境変更に限る実装者限定確認の例外を[共通要件](./requirements/common.md)と[構成設計](./design/architecture.md#端末提供版による限定確認の例外qa-20261029-012)へ反映した。公式最新Stable適合・正式試験とは分離する。今回は文書反映のみで、変更分の設計レビュー・実装再開承認は未実施。以下の停止経緯や過去承認を例外の確認完了へ転用しない。

ブラウザー試験ツール変更分は設計レビュー指摘ゼロを受け、PMが設計完了・実装着手と依存取得を別々に承認した(QA-20261029-008・009)。分離導入・固定ロック再導入は確認済みだが、対象ブラウザーの公式Stable版との不一致で起動・画面確認は停止中。要件緩和・ブラウザー更新や実装/正式試験の完了を意味しない。[引継ぎ](./tests/unit/handoff.md#ブラウザー試験ツール導入とstable版照合)を参照。

2026-10-29の開発環境変更は[共通・非機能要件](./requirements/common.md)と[QA-20261029-001](./qa_log.md#qa-20261029-001)を参照。変更方針のPM承認を反映したものであり、変更分の設計レビュー完了・実装着手・ビルド/試験合格を意味しない。

その後、変更分の設計再レビュー指摘ゼロを受け設計完了・実装着手をPM承認済み(QA-20261029-003)。現在は[実装者限定確認の引継ぎ](./tests/unit/handoff.md#2026-10-29開発環境変更の実装引継ぎ)と実装レビュー・正式検証の段階であり、過去の結果を新構成の正式成功へ転用しない。

## 内容別の要件文書

2026-10-29に、対象ブラウザーでの検証を再開するための試験ツール方針をPM承認・反映した(QA-20261029-007)。詳細は[共通要件](./requirements/common.md)と[構成設計](./design/architecture.md#ブラウザー試験ツールの適用条件qa-20261029-007)を参照する。アプリの業務要件・ローカル完結・対象ブラウザーは変更せず、今回の方針承認を依存取得や検証完了へ拡張しない。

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
