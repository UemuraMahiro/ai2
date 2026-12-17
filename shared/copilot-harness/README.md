# Copilot / Claude Code ハーネス

db-linkの役割分担を基にした、個人開発向けのAgentとSkillです。MOD作成、小規模ゲーム開発、学習支援に使えます。

## 共通コマンド

| コマンド | Agent |
|---|---|
| `/uem-pm` | 全体統括・計画・担当調整 |
| `/uem-requirements` | 要件定義 |
| `/uem-tech-investigator` | 技術検討 |
| `/uem-designer` | 設計 |
| `/uem-implementer` | 実装 |
| `/uem-review` | レビュー |
| `/uem-test-create` | 試験作成 |
| `/uem-test-review` | 試験レビュー |
| `/uem-test-run` | 試験実行 |
| `/uem-root-cause` | 原因調査・再発防止 |
| `/uem-security-privacy-review` | セキュリティ・プライバシーの読み取り専用レビュー |
| `/uem-legal-research` | 法令・規約・ライセンスの調査 |
| `/uem-legal-cross-check` | 別モデルによる独立確認 |
| `/uem-release-preparer` | リリース準備 |
| `/uem-game-design` | ゲーム企画 |
| `/uem-playtest-analyst` | プレイテスト分析 |
| `/uem-mod-compatibility` | MOD互換性調査 |
| `/uem-learning-coach` | 学習支援 |

`/uem-pm`では、依頼ごとに「計画のみ」または「自動委任」を選べます。指定がなければ計画のみで進めます。CopilotではPM Agentを選択してSkillを実行してください。

利用者向けの応答は原則日本語です。英語の文章や専門用語を出す場合は、日本語の説明も併記します。成果報告や記録には必要な結論・証拠・次の操作だけを残し、会話全文や生ログは保存しません。

AgentとSkillの違い、実行経路、役割一覧は[Agent構成ガイド](docs/agent-structure.md)を参照してください。
法律レビューでのモデルの選び方は[モデル選択ガイド](docs/model-selection.md)を参照してください。

## 導入

1. ハーネスのフォルダーで`.\scripts\validate-harness.ps1`を実行し、テンプレートの整合性を確認する。検証スクリプトを変更した場合は`.\scripts\test-validate-harness.ps1`も実行する。
2. AIに対象リポジトリを開かせる前に、利用者が[秘密情報の保護手順](docs/agent-structure.md#秘密情報)と、利用するAIサービスの学習・保持条件を確認する。確認できない機密データをAIに渡さない。
3. `templates/project-profile.md`を対象リポジトリへコピーしてから、コピー先にプロジェクト固有の設定を記入する。共有テンプレート自体には記入しない。`docs/model-selection.md`も対象リポジトリのモデルカタログ配置先へコピーし、コピー先のプロフィールにそのパスを設定する。関連資料対応表・AIサービスの学習設定・外部取得条件も記入する。コピー先が既にある場合は上書きせず、差分を確認して統合する。
4. `templates/AGENTS.md`をリポジトリ直下へコピーし、プロフィールのパスを設定する。既存の`AGENTS.md`がある場合は上書きせず、差分を確認して統合する。
5. **Copilot:** `templates/copilot-instructions.md`を`.github/copilot-instructions.md`へ、`templates/agents/`を`.github/agents/`へ、`templates/skills/`を`.github/skills/`へコピーする。`templates/copilot/settings.json`の内容を`.vscode/settings.json`へ統合し、Agentごとのツール許可を維持する。新規チャットの承認方式は`manual`にする。ターミナル承認ルールはVS CodeのUser設定で管理し、広い自動許可を設定しない。利用時は担当Agentを選び、明示的に`/uem-*`を実行する。
6. **Claude Code:** `templates/claude/CLAUDE.md`の`@AGENTS.md`行をリポジトリ直下の`CLAUDE.md`へ配置する。既存の`CLAUDE.md`がある場合は上書きせず、この行を統合する。`templates/claude/settings.json`の内容を`.claude/settings.json`へ統合し、`templates/claude/agents/`と`templates/claude/skills/`をそれぞれ`.claude/agents/`、`.claude/skills/`へコピーする。Claude Codeの`/memory`で共通指示の読込を、`/permissions`で権限ルールを確認する。
7. 両環境でSkillsを明示的な`/uem-*`実行に統一する設定を行い、実際に自動起動が抑止されるか確認する。確認できなければ利用を止める。使わないAgent/Skillは配置せず、下記のファイル存在確認と[導入チェック](docs/adoption-checklist.md)を実施する。

### ファイル存在確認

対象プロジェクト内のプロジェクト設定・モデルカタログの相対パスと、実際に導入する環境・担当を指定します。次は両環境で2担当を使う場合の例です。パスは導入先に合わせて変更してください。

```powershell
.\scripts\check-adoption.ps1 -ProjectRoot 'C:\work\my-project' -ProfilePath 'docs\project-profile.md' -ModelCatalogPath 'docs\model-selection.md' -Hosts Copilot,Claude -Roles uem-pm,uem-implementer
```

この確認は指定したファイルの存在のみを調べ、本文や秘密情報を読みません。存在しても設定内容・未記入・読み込み・有効な権限・学習設定が正しいとは限りません。権限と読込は[導入チェック](docs/adoption-checklist.md)で別途確認してください。シンボリックリンクやネットワークドライブの解決先・通信有無も検証しないため、実行前に利用者が確認します。

### テンプレートの構文確認

Node.jsと`package.json`に固定されたYAML解析ライブラリーが必要です。取得元・利用条件を確認し、承認された場合のみ、ハーネスのフォルダーで`npm install --ignore-scripts --no-audit --no-fund`を実行してください。その後、`npm run check:syntax`でAgent/SkillのYAML前置きと設定JSONの構文を、`npm run test:syntax`で構文検査自体を確認します。ライブラリーがない、または指定版と異なる場合は停止します。構文が正しくてもMarkdown本文の意味、設定の安全性や実際のホスト動作は保証しません。

### Gitleaksの架空データ確認

利用者が許可したローカルGitleaksを用意し、`.\scripts\test-gitleaks-fixture.ps1 -GitleaksExe 'C:\tools\gitleaks.exe'`を実行します。独自ルールを使う場合は、実際のルールファイルの絶対パスを`-ConfigPath`に指定します。GitHub形式の架空トークンがない場合・ある場合を一時フォルダーで検査し、検出、報告の該当欄の伏せ字、標準出力・標準エラー・報告に架空文字列全体が含まれないことを確認します。実プロジェクトの秘密情報は読みません。検査は独立した一時フォルダーで行い、環境変数のGitleaks設定や実プロジェクトの除外設定は読みません。対応しないルール・エラー・伏せ字の不備は失敗です。確認できるのはこの架空文字列と指定した設定・実行オプションだけで、すべての秘密情報や別の設定での検出・伏せ字を保証しません。

既存の検証スクリプトは名前・指定されたメタデータ・一部の権限設定・参照先などを確認します。各担当のツールについて、テンプレートで定めた読み取り・編集・作成・コマンド実行・外部情報取得・委任の不足や想定外の追加を検出します。担当や許可ツールを意図的に変更するときは検証内容も見直してください。テンプレートの設定ファイルについては、想定外のキー、権限リストの型と必須項目を確認します。Copilotの指示に共通指示ファイル名が含まれることも確認しますが、その読み込みや指示の遵守は保証しません。YAML構文は別途上記の構文確認を実行してください。導入先へ統合した設定やコマンド実行の副作用、Markdownの見出しリンク、実行時の権限制御、秘密情報の有無、モデル料金の正確性は検証しません。

`/uem-*`のSkill名・フォルダー名・Agent名は一致させています。権限設定はホストの承認機能で適用してください。プロンプトの指示だけでは権限境界になりません。コピー先に同名の指示、Agent、Skill、設定、モデルカタログが既にある場合は上書きせず、内容と変更を確認して統合してください。db-link固有の仕様・技術設定はコピーしないでください。

法律レビューは日本法を基本にし、配布先・対象地域・プラットフォームが関係する場合は、その規約や法令も確認します。一次調査と独立確認ではモデルピッカーから異なるモデルを選びます。Agent定義ではモデルを固定しません。

ソースコード変更時は、対応する設計書・仕様書と整理事項の同期を確認し、更新内容または未更新の理由と次の担当を必ず報告します。詳しくは[Agent構成ガイド](docs/agent-structure.md)を参照してください。

開発内容の学習利用は禁止です。外部AIサービスを使う前に、実際のプラン・提供経路で学習利用が無効であることを確認してください。外部情報の自動取得前には、対象サイトの規約・ライセンス・スクレイピング可否・商用利用範囲を確認し、許諾不明なら停止します。詳細は[モデル選択ガイド](docs/model-selection.md)を参照してください。

秘密情報の保護・検出、小規模開発、費用上限、中断からの再開、ゲーム・MODの配布確認は[Agent構成ガイド](docs/agent-structure.md#運用手順)を参照してください。

## 導入済みハーネスの更新

1. 更新前に導入時のテンプレート、最新版、導入先の3つを比較する。導入時の版が不明ならその旨を記録し、導入先の設定・変更を正として一つずつ差分を確認する。
2. プロフィール、共通指示、Agent・Skill、Copilot／Claude Codeの設定、モデルカタログを対象に、追加・変更・削除と影響を確認する。秘密情報の実値は比較結果や会話に出さない。
3. プロジェクト固有の設定、既存の未コミット変更、権限・承認条件を保持して必要箇所だけ統合する。設定ファイルや指示を丸ごと上書きせず、権限緩和・削除・競合は利用者に確認する。
4. 元のテンプレートの検証スクリプトを実行し、導入先は[導入チェック](docs/adoption-checklist.md)で読み込み・承認・必要な担当を個別に確認する。未検証事項と差分を報告し、更新しただけで実際の制御が有効とは扱わない。

Claude Codeの仕様: [Project instructions](https://code.claude.com/docs/en/memory)、[Subagents](https://code.claude.com/docs/en/sub-agents)、[Skills](https://code.claude.com/docs/en/skills)
