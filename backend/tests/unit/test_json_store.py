"""T086: JSON汎用ストレージの同時書き込み時のアトミック性・データ破損防止テスト。"""
from __future__ import annotations

import json
import threading

import pytest

from src.storage.json_store import JsonStore


def test_write_then_read_roundtrip(tmp_path):
    store = JsonStore(tmp_path / "data.json")
    store.write({"users": [{"id": "1"}]})
    assert store.read() == {"users": [{"id": "1"}]}


def test_read_missing_file_returns_empty_dict(tmp_path):
    store = JsonStore(tmp_path / "missing.json")
    assert store.read() == {}


def test_write_is_atomic_no_partial_file_left(tmp_path):
    """書き込み後、一時ファイルが残存せず本体ファイルのみが存在すること。"""
    path = tmp_path / "data.json"
    store = JsonStore(path)
    store.write({"a": 1})
    assert path.exists()
    assert not (tmp_path / "data.json.tmp").exists()
    # 直接読み込んでも正しい JSON であること（破損していない）
    with open(path, encoding="utf-8") as f:
        assert json.load(f) == {"a": 1}


def test_concurrent_writes_do_not_corrupt_file(tmp_path):
    """複数スレッドから同時に書き込んでも、最終的なファイルは常に有効な JSON であること。"""
    path = tmp_path / "concurrent.json"
    store = JsonStore(path)
    store.write({"counter": 0})

    errors: list[Exception] = []

    def writer(n: int) -> None:
        try:
            for _ in range(20):
                store.write({"counter": n})
        except Exception as e:  # noqa: BLE001
            errors.append(e)

    threads = [threading.Thread(target=writer, args=(i,)) for i in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert not errors
    # 最終状態のファイルが破損せず有効な JSON として読み込めること
    with open(path, encoding="utf-8") as f:
        result = json.load(f)
    assert "counter" in result
