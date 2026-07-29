"""JSON 汎用読み書きリポジトリ層。

ファイルロック・アトミック書き込みにより、同時書き込み時のデータ破損を防止する。
"""
from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Any

# プロセス内での同時書き込みを直列化するためのロック（ファイルパスごと）
_locks: dict[str, threading.Lock] = {}
_locks_guard = threading.Lock()


def _get_lock(path: str) -> threading.Lock:
    with _locks_guard:
        if path not in _locks:
            _locks[path] = threading.Lock()
        return _locks[path]


class JsonStore:
    """単一 JSON ファイルへの読み書きを担うリポジトリ。"""

    def __init__(self, file_path: str | Path) -> None:
        self.file_path = Path(file_path)
        self._lock = _get_lock(str(self.file_path))

    def read(self) -> dict[str, Any]:
        """JSON ファイルの内容を辞書として読み込む。存在しない場合は空辞書を返す。"""
        with self._lock:
            if not self.file_path.exists():
                return {}
            with open(self.file_path, "r", encoding="utf-8") as f:
                content = f.read()
                if not content.strip():
                    return {}
                return json.loads(content)

    def write(self, data: dict[str, Any]) -> None:
        """JSON ファイルへアトミックに書き込む（一時ファイル→os.replace）。

        書き込み中にプロセスが中断してもファイルが破損しないよう、
        同一ディレクトリ内の一時ファイルに書き込んでからリネームする。
        """
        with self._lock:
            self.file_path.parent.mkdir(parents=True, exist_ok=True)
            tmp_path = self.file_path.with_suffix(self.file_path.suffix + ".tmp")
            with open(tmp_path, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2, default=str)
                f.flush()
                os.fsync(f.fileno())
            # Windows ではウイルス対策ソフト等が一時的にファイルをロックすることがあるため、
            # os.replace を数回リトライする。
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
