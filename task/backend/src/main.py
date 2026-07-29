"""FastAPI アプリエントリポイント (CORS 設定含む)。"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.api import auth, calendar, tasks, wbs
from src.api.error_handlers import register_error_handlers

app = FastAPI(title="個人向けタスク管理アプリ API", version="1.5")

# フロントエンド(Vite dev server)からの Cookie 付きリクエストを許可する
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_error_handlers(app)

app.include_router(auth.router)
app.include_router(tasks.router)
app.include_router(wbs.router)
app.include_router(calendar.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
