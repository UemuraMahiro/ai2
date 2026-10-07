#!/usr/bin/env bash
set -euo pipefail

LOG_DIR="data/logs"
OUT_DIR="artifacts/tests"
mkdir -p "$OUT_DIR"

EXIT_CODE=0

for f in "$LOG_DIR"/*.json; do
  [ -e "$f" ] || continue
  # simple check: file contains "hmac" and "prevHash"
  if ! jq -e '.[] | has("hmac") and has("prevHash")' "$f" > /dev/null 2>&1; then
    echo "integrity check failed for $f" >&2
    EXIT_CODE=2
    echo "{\"file\": \"$f\", \"result\": \"failed\"}" >> "$OUT_DIR/verify_audit_logs.json"
  else
    echo "{\"file\": \"$f\", \"result\": \"ok\"}" >> "$OUT_DIR/verify_audit_logs.json"
  fi
done

exit $EXIT_CODE
