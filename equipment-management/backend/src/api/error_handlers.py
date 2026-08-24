"""共通エラーレスポンス整形(FR-016, FR-018)。

`{"errors": [{"field": string|null, "message": string}]}`形式で400/401/403/404/409/500を統一的に返す。
"""
from __future__ import annotations

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from src.services.validation import ValidationException


class ApiError(Exception):
    """HTTPステータスコード付きの業務/認可エラー基底クラス。"""

    def __init__(self, status_code: int, message: str, field: str | None = None) -> None:
        self.status_code = status_code
        self.message = message
        self.field = field


class UnauthorizedError(ApiError):
    def __init__(self, message: str = "認証情報が不正です。X-User-Roleヘッダを確認してください") -> None:
        super().__init__(status.HTTP_401_UNAUTHORIZED, message)


class ForbiddenError(ApiError):
    def __init__(self, message: str = "この操作を行う権限がありません") -> None:
        super().__init__(status.HTTP_403_FORBIDDEN, message)


class NotFoundError(ApiError):
    def __init__(self, message: str = "対象のデータが見つかりません") -> None:
        super().__init__(status.HTTP_404_NOT_FOUND, message)


class ConflictError(ApiError):
    def __init__(self, message: str) -> None:
        super().__init__(status.HTTP_409_CONFLICT, message)


def _error_body(errors: list[dict[str, str | None]]) -> dict[str, list[dict[str, str | None]]]:
    return {"errors": errors}


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ValidationException)
    async def validation_exception_handler(
        request: Request, exc: ValidationException
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content=_error_body([e.to_dict() for e in exc.errors]),
        )

    @app.exception_handler(RequestValidationError)
    async def request_validation_error_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        errors = [
            {"field": ".".join(str(p) for p in e["loc"][1:]) or None, "message": e["msg"]}
            for e in exc.errors()
        ]
        return JSONResponse(status_code=status.HTTP_400_BAD_REQUEST, content=_error_body(errors))

    @app.exception_handler(ApiError)
    async def api_error_handler(request: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_body([{"field": exc.field, "message": exc.message}]),
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=_error_body(
                [{"field": None, "message": "システムエラーが発生しました。しばらくしてから再度お試しください"}]
            ),
        )
