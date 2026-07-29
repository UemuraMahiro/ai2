"""T083: セッション24時間サーバー側タイムアウトのユニットテスト (FR-036)。"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from src.services.session_service import SessionService
from src.storage.user_repository import UserRepository


def _make_service(tmp_path):
    repo = UserRepository(tmp_path / "users.json")
    user = repo.create("alice123", "hashed")
    return SessionService(repo), user


def test_session_valid_within_24_hours(tmp_path):
    service, user = _make_service(tmp_path)
    session_id = service.issue_session(user)
    assert service.validate_session(session_id) is not None


def test_session_expires_after_24_hours(tmp_path):
    service, user = _make_service(tmp_path)
    session_id = service.issue_session(user)
    # 24時間超過を模擬する
    service._sessions[session_id]["issued_at"] = datetime.now(timezone.utc) - timedelta(
        hours=24, minutes=1
    )
    assert service.validate_session(session_id) is None


def test_later_login_invalidates_previous_session(tmp_path):
    service, user = _make_service(tmp_path)
    old_session = service.issue_session(user)
    user = service._users.get_by_id(user.id)
    new_session = service.issue_session(user)
    assert service.validate_session(old_session) is None
    assert service.validate_session(new_session) is not None


def test_invalidate_session_logout(tmp_path):
    service, user = _make_service(tmp_path)
    session_id = service.issue_session(user)
    service.invalidate_session(session_id)
    assert service.validate_session(session_id) is None


def test_invalidate_all_sessions_for_user(tmp_path):
    service, user = _make_service(tmp_path)
    session_id = service.issue_session(user)
    user = service._users.get_by_id(user.id)
    service.invalidate_all_sessions_for_user(user)
    assert service.validate_session(session_id) is None
