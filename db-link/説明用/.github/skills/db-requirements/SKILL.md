---
name: db-requirements
description: '要件定義：ユーザー要望と参照情報を整理し、要件正本・受入条件を作成して設計者へ引き継ぐ。'
---

ステータス: 運用中
最終更新: 2026-12-15

# /db-requirements

Use this skill to perform the **要件定義者** role. This skill does not switch the active agent. Select the 要件定義者 custom agent when external source access is needed; it is the only project role authorized to use the configured reference site.

## INPUT

ユーザー依頼、対象機能、既存要件正本、必要な参照確認事項。参照URLは要件定義者のAgent設定で管理し、設計者へ渡さない。

## 標準手順

1. `docs/requirements.md` と対象機能の要件正本、共通要件を読む。
2. ユーザー依頼と既存要件を突き合わせ、対象・対象外・入力・出力・条件・受入条件・未決事項を整理する。
3. 必要な場合だけ設定済み参照元を確認し、独自表現の業務情報へ変換する。閲覧できない情報は未確認のまま残す。
4. 曖昧な要件や決裁事項は、ユーザーまたは「お客様」エージェントに確認する。未回答事項を確定済みにしない。
5. 対象機能の `docs/requirements/<feature>.md` を更新し、`docs/requirements.md` の索引を整合させる。共通要件なら `docs/requirements/common.md` を更新する。
6. 設計者へ要件正本のパス、確定事項、未決事項、設計上の確認点を引き継ぐ。参照URL・引用文・画像は渡さない。

## OUTPUT

- [共通の報告・出力ルール](../../copilot-instructions.md#各エージェントの報告出力ルール)に従い、要件定義の入力・整理内容・成果物を示す。
- 更新した要件正本、差分概要
- 入力・出力・条件・受入条件の要点
- 設計者への引継ぎと未決事項
- 外部参照ができなかった場合は未確認事項

決裁後に限り、QAログ・決定ログへ追記する。QAログへ追記する決定内容をAIが作り出してはならない。
