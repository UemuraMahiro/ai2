# モデル選択ガイド

最終確認日: 2026-12-17

価格は変動します。PMが費用を見積もる際は、モデルカタログの日付と実際の提供経路を照合し、古い・不一致の場合は利用者または明示的な自動委任による調査担当から、その経路の公式価格を受け取ってください。確認できなければ料金を未確認とします。カタログの更新は利用者が依頼し、編集範囲を承認した場合に行います。

## 使い方と制約

ここに記載するモデルは選択候補であり、実際に使えるモデルはCopilotプラン、Claude Codeの契約・接続先、組織ポリシー、モデルピッカーによって異なります。PMは作業ごとにカタログと利用可能モデルを確認し、Agent別の候補・理由・代替・費用を提案します。利用者がホスト上で選ぶまでは実行モデルを切り替えず、使えたと報告しません。

Copilot料金はGitHub公式の従量課金表から抜粋したUSD/100万トークンです。月額プラン内のクレジット、超過分、キャッシュ、ツール呼び出し、長文コンテキストで最終請求は変わります。比較用の概算は「入力10万＋出力1万トークン、通常コンテキスト、キャッシュ・ツール料なし」です。1 AIクレジットは0.01 USDですが、プラン内クレジットと超過請求の扱いは契約を確認してください。

Claude Codeの契約プランは必ずしもトークン単価課金ではありません。APIキー等の従量課金ではAnthropicの料金表、Copilot経由ではGitHubの料金表を使い、異なる提供経路の金額を混ぜません。下表はCopilotでの参考単価です。

## 代表モデル一覧

「注意点」はタスク適性と費用に基づく運用上の弱みであり、正確性の優劣を独立試験した評価ではありません。すべてのモデルは誤り得るため、根拠確認とテストを省略できません。

| モデル | 強み・向く用途 | 注意点・弱み | 入力 / キャッシュ入力 / キャッシュ書込 / 出力 (USD/MTok) | 概算 |
|---|---|---|---:|---:|
| GPT-6.3 Astra | 長時間のAgent作業、複雑な実装・ターミナル作業 | 強力だが高価。単純作業に常用しない。入力272K超は長文単価 | 8 / 0.40 / 10 / 40 | $1.20 |
| GPT-6.2 Sol | 複雑なコーディング、段階的な検証 | Astraより低価格だが、最難関・重大案件では別モデル確認を検討 | 2 / 0.10 / 2.50 / 10 | $0.30 |
| GPT-6.1 Terra | 日常的なAgent作業、一般的な実装・ターミナル作業 | 高リスクの複雑な判断では強いモデルや独立レビューを追加 | 1 / 0.05 / 1.25 / 5 | $0.15 |
| GPT-6 Luna | 簡単・反復的な作業、短い要約 | 複雑な推論や重大な判断の単独担当には不向き | 0.10 / 0.01 / 0.125 / 0.50 | $0.015 |
| Claude Opus 5.5 | 長時間のAgent型コーディング、複雑な知識作業 | Sonnetより高価。難度・リスクが高い場合に絞る | 4 / 0.20 / 5 / 20 | $0.60 |
| Claude Sonnet 5.5 | 範囲が明確な実装、調査、レビュー。速度と能力のバランス | 最難関・重大案件の結論は独立確認を追加 | 2 / 0.10 / 2.50 / 10 | $0.30 |
| Claude Haiku 5.5 | 軽量な分類、抽出、短い応答、補助Agent | 複雑な法務・設計・根本原因の確定には使わない。入力100K超で単価上昇 | ≤100K: 0.10 / 0.01 / 0.125 / 0.50 | $0.015 |
| Gemini 4 Carbon | 複雑なコーディング、Agent作業、推論、セキュリティ関連作業 | 比較的高価。対応プランと利用可能性を確認 | 4 / 0.20 / — / 20 | $0.60 |
| Gemini 4 Hydrogen | 速いAgent型コーディング、複数ステップのツール作業 | Carbonより安価な一般用途候補。高難度は結果を強いモデルで確認 | 1.50 / 0.075 / — / 7.50 | $0.225 |

概算は上記の通常コンテキスト料金で算出しています。GPTモデルの入力272K超、Claude Haikuの入力100K超、キャッシュ書込、長い思考、検索・ツール使用などは別料金です。実際の価格・対応状況は実行日に公式価格表とモデルピッカーで確認してください。

## PMのAgent別モデル提案

PMは全Agentに最上位モデルを割り当てず、作業の複雑さ、影響範囲、失敗時の損失、必要な検索・ツール、予算、データ方針を基に提案します。以下は開始候補で、利用可能モデルの確認後に選択肢を調整します。

| Agent | 標準候補 | 複雑・高リスク時 / 独立確認 |
|---|---|---|
| `uem-pm` | GPT-6.2 Sol / Claude Sonnet 5.5 | GPT-6.3 Astra / Claude Opus 5.5 |
| `uem-requirements` | GPT-6.1 Terra / Claude Sonnet 5.5 | 法域・規制が絡む場合はClaude Opus 5.5等を併用 |
| `uem-tech-investigator` | Claude Sonnet 5.5 / Gemini 4 Hydrogen | GPT-6.2 Sol、公式情報の複数照合 |
| `uem-designer` | GPT-6.2 Sol / Claude Sonnet 5.5 | GPT-6.3 Astra / Claude Opus 5.5 |
| `uem-implementer` | Claude Sonnet 5.5 / GPT-6.2 Sol | 複数機能・長時間作業はAstra / Opus |
| `uem-review` | 実装と異なる提供元のSol / Sonnet | 高リスクならAstra / Opus |
| `uem-test-create` | GPT-6.1 Terra / Claude Sonnet 5.5 | 複雑な状態・境界条件はGPT-6.2 Sol |
| `uem-test-review` | 作成者と異なるモデルのGPT-6.2 Sol / Sonnet | 重要試験は異なる提供元のOpus / Astra |
| `uem-test-run` | GPT-6 Luna / Claude Haiku 5.5 | 失敗分析が必要ならSol / Sonnet。実行権限と環境が優先 |
| `uem-root-cause` | GPT-6.2 Sol / Claude Sonnet 5.5 | GPT-6.3 Astra / Claude Opus 5.5 |
| `uem-security-privacy-review` | Gemini 4 Carbon / GPT-6.2 Sol | Opus / Astraを別モデルで追加確認 |
| `uem-legal-research` | Claude Opus 5.5 / Gemini 4 Carbon | 一次資料・適用法域を必ず確認 |
| `uem-legal-cross-check` | 一次調査と異なるモデル（異なる提供元も推奨） | 別モデルの使用が確認できない場合はモデル間の独立確認と称さない |
| `uem-release-preparer` | GPT-6.1 Terra / Claude Sonnet 5.5 | 法務・ライセンス論点は法律Agentへ分離 |
| `uem-game-design` | Claude Sonnet 5.5 / GPT-6.2 Sol | 複数案の比較・長い企画ならOpus / Astra |
| `uem-playtest-analyst` | GPT-6.1 Terra / Claude Sonnet 5.5 | 多数の観察記録や複雑な因果整理はSol |
| `uem-mod-compatibility` | Gemini 4 Hydrogen / Claude Sonnet 5.5 | 複数版・依存競合はSol。公式資料を都度確認 |
| `uem-learning-coach` | Claude Sonnet 5.5 / GPT-6 Luna | 説明の深さより学習者の理解度を優先 |

モデルの違いだけでは、担当Agentの権限・ツール・専門性は変わりません。一般レビュー・セキュリティレビューは直接編集・コマンド実行ツールを持ちません。一方、試験実行・試験レビュー・原因調査はコマンド実行権限を持つため、読み取り専用の権限境界ではありません。実行内容と副作用を確認し、承認と環境制限を別途設けます。法務・セキュリティの高リスク案件は、モデルを強くするだけでなく一次資料・別モデル・専門家確認を組み合わせます。

## データ保護・学習利用の確認

開発資料をモデル学習に使わせない方針は、プロンプトだけでは保証できません。利用前に、実際のホスト・契約・モデル提供経路ごとに学習利用設定、データ保持、外部委託先、オプトアウトの適用範囲を確認します。個人向けCopilotでは学習利用設定を無効化し、Claudeの個人向けプランでは学習利用の選択設定を確認します。設定を確認できない場合は、ソース・非公開設計・ログを入力せず、承認済みの商用契約またはローカル環境を使います。

「学習に使わない」は「保存されない」「人が閲覧しない」「第三者処理がない」と同義ではありません。保存・保持期間も別に確認し、プロジェクト設定へ提供者・プラン・設定状態・確認日・根拠URLを記録します。開発内容を外部モデルへ送る前に、その送信自体がプロジェクトで許可されているかも確認してください。

公式条件の確認例（2026-12-17時点）:

- GitHub Copilot個人プランでは、設定によりCopilotの入力・出力・コード等がモデル改善に使われる場合があります。個人設定で学習利用を無効にしてください。Business/Enterpriseの保護条件も、実際のライセンスで確認します。
- Claude Codeの個人向けFree/Pro/Max/Ultraは学習利用の選択設定があります。設定を無効にしてください。商用プラン・APIにも契約条件があるため、アカウントと接続先で確認します。
- Gemini Developer APIはモデルや無料／有料ティアで「サービス改善に利用」の条件が異なります。無料ティアを開発資料に使わず、対象モデル・提供経路の有料ティア条件をその都度確認します。

これらの設定はAgentが代わりに操作できるとは限らず、導入・利用者または管理者が確認します。条件が分からない、無効化を確認できない、または組織ポリシーと矛盾する場合は、そのサービスへ開発資料を送らないでください。

## 外部サイト情報の取得・スクレイピング

外部サイトから情報を取得する前に、利用目的・対象地域・データ種別・取得方法・保存・再配布・商用利用の有無を特定します。規約、API・ライセンス条件、スクレイピングや自動取得の可否、著作権・データベース権、個人情報・プライバシー、アクセス制限、レート制限を公式資料で確認し、URL・該当条項・確認日・許諾範囲を記録します。

`robots.txt`の許可だけでは利用許諾や著作権上の権利を得たことになりません。アクセス可能な公開ページであることだけを根拠に、取得・保存・再利用・再配布・商用利用を許可されたと判断しません。規約が不明、禁止、許諾範囲が不足、または法的評価が割れる場合はスクレイピングを行わず、公式API・明示的ライセンス・サイト運営者の許可を確認するか、法律Agentと利用者へ判断を戻します。認証回避、CAPTCHA回避、アクセス制限・レート制限の迂回は禁止します。

## 公式資料

- [GitHub Copilotのモデル対応状況](https://docs.github.com/copilot/reference/ai-models/supported-models)
- [GitHub Copilotのモデル比較](https://docs.github.com/copilot/reference/ai-models/model-comparison)
- [GitHub Copilotのモデル別料金](https://docs.github.com/copilot/reference/copilot-billing/models-and-pricing)
- [GitHub Copilot個人利用の学習設定](https://docs.github.com/copilot/managing-copilot/managing-copilot-as-an-individual-subscriber/managing-copilot-policies-as-an-individual-subscriber)
- [GitHub Copilotのモデル提供経路・データ扱い](https://docs.github.com/copilot/reference/ai-models/model-hosting)
- [Claude Codeのデータ利用設定](https://code.claude.com/docs/en/data-usage)
- [Anthropicのモデル料金](https://platform.claude.com/docs/en/about-claude/pricing)
- [Claude Opus 5.5の仕様](https://platform.claude.com/docs/en/models/opus-5-5/overview)
- [Claude Sonnet 5.5の仕様](https://platform.claude.com/docs/en/models/sonnet-5-5/overview)
- [Gemini API料金・学習利用表示](https://ai.google.dev/gemini-api/docs/pricing)
- [Gemini 3.8 Flashの料金・データ扱い](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash)
- [スクレイピング対象の利用規約・ライセンス・法域の確認](https://eur-lex.europa.eu/eli/dir/2019/790/oj)（EU著作権指令の例。対象法域に応じて現地の一次資料を別途確認）
