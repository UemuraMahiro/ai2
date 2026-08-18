---
description: "spec.md(機能仕様書)を仮想のお客様(設計書レビュー者)視点でレビューする"
agent: speckit.design-reviewer
argument-hint: "レビュー対象のfeature名やspec.mdのパス(省略時は.specify/feature.jsonのアクティブfeatureを使用)"
---

## ユーザー入力

```text
$ARGUMENTS
```

上記の入力で対象feature・spec.mdの指定がある場合はそれを優先し、無い場合は `.specify/feature.json` の `feature_directory` から対象の `spec.md` を特定したうえで、仮想のお客様としてレビューを進めてください。
