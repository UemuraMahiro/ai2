---
description: "実装コードを設計書(spec.md/plan.md/tasks.md)との整合性・品質・セキュリティの観点でレビューする(実装レビュー者)"
agent: speckit.implementation-reviewer
argument-hint: "レビュー対象のファイル・差分・PRの範囲(省略時は直近の変更を対象)"
---

## ユーザー入力

```text
$ARGUMENTS
```

上記の入力でレビュー対象の指定がある場合はそれを優先し、無い場合は直近の変更内容を対象に、対応する `spec.md`・`plan.md`・`tasks.md` と突き合わせながらレビューを進めてください。
