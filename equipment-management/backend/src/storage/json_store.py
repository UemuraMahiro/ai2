"""JSON汎用読み書きストア。

equipment.json / lending_records.json / categories.json / employees.json は
いずれもJSON配列をルートとして保持する(data-model.md参照)ため、
read()/write()は`list[dict]`を直接扱う。

ファイルロック(プロセス内直列化)+一時ファイル書き込み+os.replaceによる
アトミックリネームで、同時書き込み時のファイル破損を防止する。
"""
from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Any

_locks: dict[str, threading.Lock] = {}
_locks_guard = threading.Lock()


def _get_lock(path: str) -> threading.Lock:
    with _locks_guard:
        if path not in _locks:
            _locks[path] = threading.Lock()
        return _locks[path]


class JsonStore:
    """単一JSONファイル(配列ルート)への読み書きを担うストア。"""

    def __init__(self, file_path: str | Path) -> None:
        self.file_path = Path(file_path)
        self._lock = _get_lock(str(self.file_path))

    def read(self) -> list[dict[str, Any]]:
        """JSON配列を読み込む。ファイルが存在しない/空の場合は空配列を返す。"""
        with self._lock:
            if not self.file_path.exists():
                return []
            with open(self.file_path, "r", encoding="utf-8") as f:
                content = f.read()
                if not content.strip():
                    return []
                return json.loads(content)

    def write(self, data: list[dict[str, Any]]) -> None:
        """JSON配列をアトミックに書き込む(一時ファイル→os.replace)。"""
        with self._lock:
            self.file_path.parent.mkdir(parents=True, exist_ok=True)
            tmp_path = self.file_path.with_suffix(self.file_path.suffix + ".tmp")
            with open(tmp_path, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2, default=str)
                f.flush()
                os.fsync(f.fileno())
            last_error: OSError | None = None
            for attempt in range(5):
                try:
                    os.replace(tmp_path, self.file_path)
                    return
                except PermissionError as e:  # pragma: no cover - Windows固有の一時ロック
                    last_error = e
                    time.sleep(0.05 * (attempt + 1))
            if last_error is not None:
                raise last_error
