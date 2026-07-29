"""T085: パスワードハッシュ化サービスの単体テスト (FR-002)。"""
from __future__ import annotations

from src.services.auth_service import hash_password, verify_password


def test_hash_password_does_not_return_plaintext():
    hashed = hash_password("supersecret1")
    assert hashed != "supersecret1"
    assert hashed.startswith("$2b$") or hashed.startswith("$2a$")


def test_verify_password_correct():
    hashed = hash_password("supersecret1")
    assert verify_password("supersecret1", hashed) is True


def test_verify_password_incorrect():
    hashed = hash_password("supersecret1")
    assert verify_password("wrongpassword", hashed) is False


def test_hash_password_is_salted_and_differs_each_call():
    h1 = hash_password("supersecret1")
    h2 = hash_password("supersecret1")
    assert h1 != h2
    assert verify_password("supersecret1", h1) is True
    assert verify_password("supersecret1", h2) is True
