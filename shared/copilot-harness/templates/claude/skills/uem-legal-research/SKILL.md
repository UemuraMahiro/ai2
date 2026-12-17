---
name: uem-legal-research
description: 法域・配布先・一次資料を確認し、法律上の論点を根拠付きで調査する。
context: fork
agent: uem-legal-research
background: false
disable-model-invocation: true
---

# /uem-legal-research

実行前にホストでモデルを選択する。このAgentは`model: inherit`を使うため、起動元で選択されたモデルを使う。プロジェクト設定の法域、配布先、外部通信ルールを確認し、不明な条件が結論を左右する場合は利用者へ確認する。

公式の一次資料を優先し、対象法域・適用時点・適用範囲・出典URL・確認日を記録する。確認済み事実、前提、解釈、未確認事項を分け、適法性を保証しない。機密情報や非公開コードを外部へ送らず、ファイルを変更しない。

独立確認が必要な場合は、一次調査のモデル名と結果を引き継ぎ、別モデルを選んでから `/uem-legal-cross-check` を実行する。
