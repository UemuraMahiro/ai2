---
name: uem-security-privacy-review
description: セキュリティ実装とプライバシー保護を読み取り専用で確認する。
disable-model-invocation: true
---

# /uem-security-privacy-review

1. `uem-security-privacy-review` Agentを選び、対象の設計・ソース・プロジェクト設定を確認する。
2. 認証・認可、入力検証、出力処理、ファイル操作、秘密情報、依存関係、通信、ログ・保存データ、個人情報保護を確認する。
3. 指摘ごとに重大度、根拠箇所、影響、修正の方向性を報告し、確認済み事実・推測・未確認事項を分ける。
4. 機密情報を外部サービスへ送らない。実攻撃・侵入を試さず、ファイルは変更しない。
5. 法令適合の保証はしない。法律上の判断が必要な事項は `/uem-legal-research` と `/uem-legal-cross-check` へ引き継ぐ。
