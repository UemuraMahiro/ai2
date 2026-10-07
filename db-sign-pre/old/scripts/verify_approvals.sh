#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
python "$ROOT_DIR/scripts/verify_approvals.py"
PY
