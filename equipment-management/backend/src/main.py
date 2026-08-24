"""FastAPIエントリポイント + CORS設定。

現時点では基盤整備(フェーズ2)のみ完了しており、各User Story実装時
(T029: 備品登録, T038/T057: 貸出/返却, T066: 一覧)に対応するルーターを追加登録する。
"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.api import equipment, lending
from src.api.error_handlers import register_error_handlers

app = FastAPI(title="備品管理API", version="0.1.0")

# フロントエンド(Vite dev server)からのリクエストを許可する
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_error_handlers(app)

app.include_router(equipment.router)
app.include_router(lending.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
