"""グローバルエラーハンドラ (FR-022 内部処理エラー・422バリデーション・401認証エラー)。"""
from __future__ import annotations

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class NotFoundInternalError(Exception):
    """存在しないIDを参照した場合に送出する例外 (FR-022)。

    仕様上、404 ではなく「内部処理エラー」として 500 を返す。
    """

    def __init__(self, message: str = "内部処理エラー") -> None:
        self.message = message


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(NotFoundInternalError)
    async def not_found_internal_error_handler(
        request: Request, exc: NotFoundInternalError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"code": "INTERNAL_ERROR", "message": exc.message},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={"code": "VALIDATION_ERROR", "message": str(exc.errors())},
        )
