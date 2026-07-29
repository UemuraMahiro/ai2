# 個人向けタスク管理アプリ

タスク管理・進捗表示・WBS（作業分解構成）・Excel エクスポート・稼働日設定を備えた個人向けタスク管理アプリケーション。

- バックエンド: FastAPI (Python 3.12+) + JSON ファイル永続化
- フロントエンド: React 18 + TypeScript + Vite

詳細仕様は [specs/002-personal-task-manager/spec.md](./specs/002-personal-task-manager/spec.md) を参照。

## セットアップ

### バックエンド

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS/Linux
pip install -r requirements.txt
```

### フロントエンド

```bash
cd frontend
npm install
```

## 起動

```bash
# バックエンド（ターミナル1）
cd backend
.venv\Scripts\python -m uvicorn src.main:app --reload --port 8000

# フロントエンド（ターミナル2）
cd frontend
npm run dev
```

- バックエンド: http://localhost:8000 （API ドキュメント: http://localhost:8000/docs）
- フロントエンド: http://localhost:5173

## テスト

### バックエンド

```bash
cd backend
.venv\Scripts\python -m pytest -v
.venv\Scripts\python -m pytest --cov=src --cov-report=term-missing
```

### フロントエンド

```bash
cd frontend
npm test
```

## ディレクトリ構成

```
backend/
  src/
    models/    # Pydantic モデル (User, Task, WbsItem, CalendarSetting)
    services/  # ビジネスロジック（認証・セッション・タスク・WBS・稼働日計算・Excel出力）
    storage/   # JSON ファイル永続化リポジトリ
    api/       # FastAPI ルーター
  tests/
    unit/         # ユニットテスト
    integration/  # 統合テスト
    contract/     # 契約テスト（OpenAPI 準拠）
  data/      # JSON データファイル（users.json, tasks.json, wbs.json, calendar_settings.json）

frontend/
  src/
    pages/       # ページコンポーネント
    components/  # 再利用可能なUIコンポーネント
    services/    # API クライアント・型定義・認証状態管理
  tests/     # React Testing Library テスト
```

## 既知の制約

- フロントエンドは Node.js/npm のネットワークアクセスが必要です。社内プロキシ設定が `npm registry`（registry.npmjs.org）への直接アクセスを妨げる環境では、`npm install --proxy=false --https-proxy=false` のようにプロキシを無効化することで回避できます。
- セッションはインメモリで管理されます（サーバー再起動でログアウトされます）。
- `npm audit` にて開発用依存関係（vite/vitest/esbuild）に中〜重大の脆弱性が報告されています。いずれも開発サーバー限定の問題で本番ビルドには影響しませんが、修正には `vite` の破壊的メジャーアップデートが必要なため未対応です（`npm audit fix --force` で修正可能）。
