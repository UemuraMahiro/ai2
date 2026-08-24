# equipment-management: 備品の登録・一覧表示・貸出・返却

備品(PC・什器など)の登録・一覧表示・貸出・返却を行う社内向けシステムのコア機能一式(feature: `001-equipment-lending-core`)。

## セットアップ

```bash
# バックエンド (Python 3.11+)
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt   # Windows
.venv\Scripts\python -m uvicorn src.main:app --reload

# フロントエンド (Node.js 18+, 別ターミナル)
cd frontend
npm install
npm run dev
```

- バックエンド: http://localhost:8000
- フロントエンド: http://localhost:5173

詳細な検証シナリオは[specs/001-equipment-lending-core/quickstart.md](specs/001-equipment-lending-core/quickstart.md)を参照。

## テスト実行

```bash
# バックエンド
cd backend
.venv\Scripts\python -m pytest tests -v

# フロントエンド
cd frontend
"C:\Program Files\nodejs\node.exe" node_modules\vitest\vitest.mjs run
```

## API概要

ベースURL: `http://localhost:8000/api`。全エンドポイント共通でリクエストヘッダ`X-User-Role: admin | dept_manager`が必須。

| メソッド | パス | 概要 | 権限 |
|---|---|---|---|
| POST | `/equipment` | 備品登録 | admin |
| GET | `/equipment` | 備品一覧(ページング) | admin, dept_manager |
| POST | `/equipment/{equipmentId}/lending` | 貸出登録 | admin |
| POST | `/equipment/{equipmentId}/return` | 返却登録 | admin |

詳細は[specs/001-equipment-lending-core/contracts/equipment-lending-api.md](specs/001-equipment-lending-core/contracts/equipment-lending-api.md)を参照。

## 既知の制約・暫定実装

- **`X-User-Role`ロール判定スタブ**: 本機能はログイン認証・ユーザー/ロール管理を対象外としているため、認可はリクエストヘッダ`X-User-Role`による暫定スタブ(`backend/src/api/dependencies.py`)で行っている。将来ログイン認証機能を実装する際に、このスタブを正規の認証・認可機構へ置き換える想定([research.md #3](specs/001-equipment-lending-core/research.md)参照)。
- **二重ガードによる残存リスク**: 貸出・返却処理は備品データ(EqStore)→貸与記録(LendStore)の順で書き込むため、EqStore成功後にLendStoreの書き込みが失敗する稀なケースでは、二重ガード(在庫状態確認+未返却記録確認)により実害(二重貸出・二重返却)は防止されるが、原則上の完全な非破壊は保証されない。詳細は[decision-log.md](docs/decision-log.md)および[specs/001-equipment-lending-core/plan.md](specs/001-equipment-lending-core/plan.md)のConstitution Check欄を参照。
