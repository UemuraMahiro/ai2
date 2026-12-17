---
name: uem-legal-cross-check
description: 一次調査を別モデルで独立確認し、法域・資料・例外・反対解釈の漏れを探す。
context: fork
agent: uem-legal-cross-check
background: false
disable-model-invocation: true
---

# /uem-legal-cross-check

実行前に一次調査と異なるモデルをホストで選択する。このAgentは`model: inherit`を使うため、起動元で選択されたモデルを使う。モデル名が確認できない場合、別モデルでの確認とは報告しない。

一次調査の報告、対象法域・配布先・対象時点、参照資料を受け取る。一次調査の結論を前提にせず、一次資料、適用範囲、定義、例外、反対解釈、更新状況を独立に確認する。一致点、相違点、見落とし、根拠の強さ、未確認事項を分けて報告する。法的助言・適法性保証はせず、ファイルは変更しない。
