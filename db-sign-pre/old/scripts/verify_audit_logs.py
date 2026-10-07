#!/usr/bin/env python3
"""Windows-native port of verify_audit_logs.sh (no bash/jq dependency).

Checks every entry in data/logs/*.json has both "hmac" and "prevHash" keys.
Writes one result line per file to artifacts/tests/verify_audit_logs.json,
matching the shape produced by the original shell script.
"""
import json
import sys
from pathlib import Path

LOG_DIR = Path("data/logs")
OUT_DIR = Path("artifacts/tests")
OUT_FILE = OUT_DIR / "verify_audit_logs.json"


def check_file(path: Path) -> bool:
    try:
        entries = json.loads(path.read_text(encoding="utf-8"))
    except Exception as e:
        print(f"integrity check failed for {path}: could not parse JSON ({e})", file=sys.stderr)
        return False
    if not isinstance(entries, list):
        entries = [entries]
    return all(isinstance(e, dict) and "hmac" in e and "prevHash" in e for e in entries)


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    exit_code = 0
    results = []
    if LOG_DIR.is_dir():
        for f in sorted(LOG_DIR.glob("*.json")):
            ok = check_file(f)
            if not ok:
                print(f"integrity check failed for {f}", file=sys.stderr)
                exit_code = 2
            results.append({"file": str(f), "result": "ok" if ok else "failed"})

    with OUT_FILE.open("a", encoding="utf-8") as out:
        for r in results:
            out.write(json.dumps(r, ensure_ascii=False) + "\n")

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
