---
description: "spec.mdの受け入れ条件をもとに試験項目を作成・実行する(試験者)"
agent: speckit.tester
argument-hint: "試験対象のfeature名や範囲(省略時は.specify/feature.jsonのアクティブfeatureを使用)"
---

## ユーザー入力

```text
$ARGUMENTS
```

上記の入力で試験対象の指定がある場合はそれを優先し、無い場合は `.specify/feature.json` の `feature_directory` から対象の `spec.md`・`tasks.md` を特定したうえで、試験項目の作成・実行を進めてください。
