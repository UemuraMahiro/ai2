<!--
Sync Impact Report
- Version change: [TEMPLATE] → 1.0.0 (initial ratification)
- Modified principles: 全プレースホルダーを具体原則に置換(初回制定のため「変更」ではなく新規策定)
  - [PRINCIPLE_1_NAME] → I. 関心分離の徹底
  - [PRINCIPLE_2_NAME] → II. テスト容易性・TDD(テストファースト)
  - [PRINCIPLE_3_NAME] → III. シンプルさ優先(YAGNI、非交渉)
  - [PRINCIPLE_4_NAME] → IV. データ整合性優先・エラー時非破壊
  - [PRINCIPLE_5_NAME] → V. 観測可能性・エラーの追跡可能性
  - (新設) VI. 意思決定の記録とドキュメント整合性
  - (新設) VII. セキュリティ最小権限・機密情報の非露出
- Added sections: Additional Constraints(技術スタック制約), Development Workflow & Quality Gates
- Removed sections: なし(テンプレート構成を維持)
- Templates requiring updates:
  - .specify/templates/plan-template.md ✅ 整合(Constitution Checkゲートの参照先として本ファイルを利用可能。テンプレート自体の変更は不要)
  - .specify/templates/spec-template.md ✅ 整合(変更不要)
  - .specify/templates/tasks-template.md ✅ 整合(変更不要)
  - .specify/templates/checklist-template.md ✅ 整合(変更不要)
  - specs/001-equipment-lending-core/plan.md ⚠️ 要更新(Constitution Checkセクションの「テンプレートのプレースホルダのまま」という記述を、本原則との照合結果に更新する必要あり。本作業と併せて実施済み)
- Follow-up TODOs: なし
-->

# equipment-management Constitution

## Core Principles

### I. 関心分離の徹底
フロントエンド(表示・入力)/バックエンドAPI(業務ルール・入力チェック)/データストア(永続化)の3層に責務を明確に分離する。フロントエンドは業務ロジックを持たず、バックエンドAPIを介してのみサーバーと通信する。設定値(接続先URL、しきい値等)はハードコードせず、環境変数または設定ファイルで管理する。

### II. テスト容易性・TDD(テストファースト)
重要な業務ロジック(入力チェック、貸与・返却の状態遷移、承認フロー等)には可能な限りテストコードを作成する。各User Storyの実装タスクは、対応するcontract/integration/unitテストの作成・失敗確認を先行させ、その後に実装する順序で進める(tasks.mdのUser Storyフェーズ構成に従う)。テストを作成しない場合は理由を明示すること。

### III. シンプルさ優先(YAGNI、非交渉)
スコープ外と明示された要素(例: 本格的な認証基盤、データベース)を先取りして実装しない。認証・ロール管理のように今後のfeatureで正式実装予定の機能は、現時点では最小限の暫定スタブ(例: リクエストヘッダによるロール判定)にとどめ、将来の置換を前提とした設計にする。個人開発・小規模運用であることを踏まえ、無料サービス・OSS・ローカル実行可能な技術・運用コストの低い構成を優先する。

### IV. データ整合性優先・エラー時非破壊
JSONファイルをデータストアとして用いるため、同時書き込みによるファイル破損・競合を防ぐ排他制御(ファイルロック+一時ファイル書き込み+アトミックリネーム)を必須とする。入力チェック・業務ルール検証はデータ書き込み前にすべて完了させ、エラー発生時は登録前・処理前のデータ・在庫状態を一切変更しない。この保証は実装コードとテストの両方で担保する。

### V. 観測可能性・エラーの追跡可能性
エラー発生時は具体的なエラーメッセージと適切なHTTPステータスコード(400/401/404/409/500等)を返し、原因を追跡可能にする。入力チェックは1件目のエラーで打ち切らず、検出された全エラーをまとめて返す(複数エラー同時表示)。一方、システムエラー(通信断・サーバーエラー等)はスタックトレースや内部情報を利用者に見せず、原因が識別できる汎用的なメッセージのみを表示する。個人情報をログに出力しない。

### VI. 意思決定の記録とドキュメント整合性
技術選定・設計変更・ライブラリ追加・DB設計変更・API仕様変更・要件に影響のある変更を行った場合は、決定内容・採用理由・不採用案・メリット・デメリット・想定リスクをdecision-log.mdに記録する。ドキュメント(spec.md/plan.md/tasks.md/docs/requirements/*)とコードの間に差異が生じた場合は、速やかに整合性を回復する。エラーメッセージの文言はdocs/requirements/functional.mdまたはspec.mdのFR定義に記載された文言をそのまま使用し、独自に言い換えない。

### VII. セキュリティ最小権限・機密情報の非露出
APIキー・secretsをソースコードへ直接記載せず環境変数で管理し、機密情報をGitへコミットしない。備品一覧の閲覧・登録・承認等の操作は、業務要件で定義されたアクター(管理者・部門長等)の権限範囲を超えて許可しない(最小権限原則)。認証基盤が未整備の間も、暫定的なロール判定によって権限逸脱を防ぐ設計とする。

## Additional Constraints

- **技術スタック**: バックエンドはPython 3.11+ / FastAPI / Pydantic v2 / uvicorn、フロントエンドはTypeScript 5.x / React 18 / Vite 5。データストアはRDB/NoSQLを使わずJSONファイル(ファイルベース)とする。
- **対象環境**: 社内LAN向けWebアプリケーション。大規模な同時アクセスは想定せず、備品1,000件程度・利用者数名〜十数名の規模を前提とした構成でよい。
- **段階的な認証導入**: ログイン認証・ユーザー/ロール管理は正式な認証feature導入までの間、暫定スタブでの代替を許容する。ただし暫定スタブである旨と置換予定をコード・ドキュメント双方に明記する。
- **高額備品の承認証跡**: 購入金額が10,000円を超える備品(高額備品)の貸与時は部門長承認を必須とし、承認ID・承認者・日時を記録として残す(BR-4)。

## Development Workflow & Quality Gates

- 実装はSetup(環境構築)→ Foundational(全User Story共通基盤)→ User Story(優先度P1から順)→ Polish/仕上げ、の順で段階的に進める(tasks.mdのフェーズ構成に従う)。
- 実装を提案する前に、要件との整合性・既存設計との整合性・他機能への影響・テスト方針・ドキュメント更新要否を確認する。
- 大きな機能追加や設計変更を提案する場合は、実装概要・採用理由・他の選択肢・メリット・デメリット・コスト影響・保守性への影響を説明する。
- 実装完了時は、変更ファイル・実装内容・テスト内容・未対応事項・今後の課題・更新対象ドキュメントを明確にする。
- 診断・エラー関連のコードを変更した後は、静的解析エラー(型チェック等)が発生していないことを確認してから完了とする。
- spec.md/plan.md/tasks.mdの作成・変更は、必ず本Constitutionとの整合性(Constitution Check)を通過させる。違反する場合は正当化するか設計を見直す。

## Governance

本Constitutionは、equipment-managementプロジェクトにおける他のあらゆる開発慣習・個別ドキュメントの記述に優先する。原則との矛盾が判明した場合は、個別ドキュメント側を本Constitutionに合わせて修正する。

改定(Amendment)は以下の手順で行う。
1. 変更内容・理由をSync Impact Report(本ファイル冒頭のHTMLコメント)として記録する。
2. セマンティックバージョニングに従いバージョンを更新する: MAJOR=既存原則の後方非互換な削除・再定義、MINOR=新しい原則・セクションの追加、PATCH=文言修正・明確化等の非意味的変更。
3. 影響を受ける可能性のあるテンプレート(plan-template.md、spec-template.md、tasks-template.md、checklist-template.md)および進行中のfeatureのplan.mdのConstitution Checkセクションとの整合性を確認し、必要に応じて追従修正する。

すべてのplan.mdレビュー・設計書レビューは、本Constitutionの原則に照らしたConstitution Checkを実施し、複雑さの追加は正当化を要する。日常的な開発判断の指針としては、`.github/copilot-instructions.md`を参照する。

**Version**: 1.0.0 | **Ratified**: 2026-08-20 | **Last Amended**: 2026-08-20
