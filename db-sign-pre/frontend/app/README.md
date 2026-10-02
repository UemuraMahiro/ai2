# frontend/app

このフォルダは DB-SIGN-PRE の本実装（フロントエンド）雛形です。

使い方:
- 開発: `python -m http.server -d frontend/app 8000` などでローカル配信できます。
- フォームは `/api/orders` へ POST を送ります（ローカルの Flask サーバを想定）。

設計方針:
- `frontend/mock` はモック参照用、`frontend/app` は本実装を格納します。
