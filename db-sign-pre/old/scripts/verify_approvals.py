#!/usr/bin/env python3
"""Validate required approvals and their matching QA log records."""

from __future__ import annotations

import sys
from pathlib import Path

import yaml


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    approvals_path = root / "docs" / "approvals.yml"
    qa_log_path = root / "docs" / "qa_log.md"

    document = yaml.safe_load(approvals_path.read_text(encoding="utf-8")) or {}
    approvals = document.get("required_approvals")
    if not isinstance(approvals, list) or not approvals:
        print("required_approvals must be a non-empty list", file=sys.stderr)
        return 1

    qa_log = qa_log_path.read_text(encoding="utf-8")
    required_fields = ("id", "approver", "date", "doc", "summary")
    missing: list[str] = []
    for approval in approvals:
        approval_id = approval.get("id", "<missing id>") if isinstance(approval, dict) else "<invalid entry>"
        if not isinstance(approval, dict) or not all(str(approval.get(field, "")).strip() for field in required_fields):
            missing.append(f"{approval_id} (missing required fields)")
        else:
            approver = str(approval.get("approver", "")).strip()
            block_found = False
            lines = qa_log.splitlines()
            for i, line in enumerate(lines):
                if approval_id in line:
                    window = "\n".join(lines[i : i + 8])
                    if approver and approver in window:
                        block_found = True
                        break
                    if not approver:
                        block_found = True
                        break
            if not block_found:
                missing.append(f"{approval_id} (not recorded or approver missing in docs/qa_log.md)")

    if missing:
        print("Required approvals are incomplete:", file=sys.stderr)
        for item in missing:
            print(f"- {item}", file=sys.stderr)
        return 1

    print(f"All {len(approvals)} required approvals are complete")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
