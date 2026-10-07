#!/usr/bin/env bash
set -euo pipefail

# Run full local verification: venv, deps, backup, key-rotation, audit-verify, tests
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"
VENV="$ROOT_DIR/.venv"
PYTHON="$VENV/bin/python"
PIP="$VENV/bin/pip"

echo "[run_all] root: $ROOT_DIR"

if [ ! -d "$VENV" ]; then
  echo "[run_all] creating venv at $VENV"
  python3 -m venv "$VENV"
fi

echo "[run_all] upgrading pip and installing requirements"
$PIP install --upgrade pip
$PIP install -r requirements.txt

# Backup data (a failed backup must stop verification)
mkdir -p data/backups
TS=$(date +"%Y%m%d_%H%M%S")
if [ -d data ]; then
  echo "[run_all] backing up data -> data/backups/$TS"
  mkdir -p "data/backups/$TS"
  find data -mindepth 1 -maxdepth 1 ! -path 'data/backups' -exec cp -r {} "data/backups/$TS/" \;
else
  echo "[run_all] no data directory, creating empty data/"
  mkdir -p data
fi

# Audit key rotation is destructive and only runs when explicitly requested.
if [ "${ROTATE_AUDIT_KEY:-0}" = "1" ] && [ -f "$ROOT_DIR/scripts/rotate_audit_key.py" ]; then
  echo "[run_all] generating new audit key (scripts/rotate_audit_key.py --generate --verify)"
  $PYTHON scripts/rotate_audit_key.py --generate --verify
  echo "[run_all] promoting new audit key (scripts/rotate_audit_key.py --promote)"
  $PYTHON scripts/rotate_audit_key.py --promote
elif [ "${ROTATE_AUDIT_KEY:-0}" = "1" ]; then
  echo "[run_all] ROTATE_AUDIT_KEY=1 but scripts/rotate_audit_key.py is missing" >&2
  exit 1
else
  echo "[run_all] audit key rotation skipped (set ROTATE_AUDIT_KEY=1 to request)"
fi

# Verify audit logs: prefer Python verifier on Windows / when available
mkdir -p artifacts/tests
if [ -f "$ROOT_DIR/scripts/verify_audit_logs.py" ]; then
  echo "[run_all] running scripts/verify_audit_logs.py"
  $PYTHON scripts/verify_audit_logs.py 2>&1 | tee artifacts/tests/verify_audit_logs.log
else
  if command -v jq >/dev/null 2>&1 && [ -f "$ROOT_DIR/scripts/verify_audit_logs.sh" ]; then
    echo "[run_all] running scripts/verify_audit_logs.sh"
    bash scripts/verify_audit_logs.sh 2>&1 | tee artifacts/tests/verify_audit_logs.log
  else
    echo "[run_all] no audit verifier found; cannot continue" >&2
    exit 1
  fi
fi

# Required approval gate: pending approvals intentionally stop this runner.
if [ ! -f "$ROOT_DIR/scripts/verify_approvals.py" ]; then
  echo "[run_all] scripts/verify_approvals.py is required; cannot continue" >&2
  exit 1
fi
echo "[run_all] running scripts/verify_approvals.py"
$PYTHON scripts/verify_approvals.py 2>&1 | tee artifacts/tests/verify_approvals.log

# Run tests and collect artifacts
mkdir -p artifacts/tests
echo "[run_all] running pytest"
if [ -x "$VENV/bin/pytest" ]; then
  TEST_CMD="$VENV/bin/pytest"
else
  TEST_CMD="pytest"
fi
$TEST_CMD tests/ --junitxml=artifacts/tests/results.xml -q 2>&1 | tee artifacts/tests/pytest.log

# Append a summary entry to docs/qa_log.md
SUMMARY_TS="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
cat >> docs/qa_log.md <<EOF

## QA-AUTO-${SUMMARY_TS}

- **自動実行者**: scripts/run_all.sh
- **実行日時(UTC)**: ${SUMMARY_TS}
- **成果物**: artifacts/tests/results.xml, artifacts/tests/pytest.log
- **注意**: 実行時にエラーが出ている場合は `artifacts/tests/pytest.log` を確認してください。
EOF

echo "[run_all] finished. Logs: artifacts/tests/pytest.log"
