#!/usr/bin/env bash
# Gidipea: build a clean, small source zip for handoff (no node_modules, no test output, no screenshots, no .git).
# Usage: scripts/make-zip.sh [out.zip]   (default ../gidipea-source-latest.zip)
set -eu
cd "$(dirname "$0")/.."
OUT="${1:-../gidipea-source-latest.zip}"
rm -f "$OUT"
zip -qr -9 "$OUT" . -x '.git/*' '*/node_modules/*' 'tests/out/*' '*/__pycache__/*' '*.pyc' '.firebase/*' '*.log' '.DS_Store'
ls -la "$OUT"
