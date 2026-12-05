#!/usr/bin/env bash
# Gidipea: run every check that must pass before a deploy. Needs node 18+, python 3.10+, and
# `pip install playwright && python -m playwright install chromium` for the browser tests.
#   scripts/test-all.sh          engine + data + site review (about 3 min)
#   scripts/test-all.sh --full   also the long Shop Bay game loops (about 10 min more)
set -u
cd "$(dirname "$0")/.."
fail=0
run() { echo; echo "=== $*"; "$@" || { echo "FAILED: $*"; fail=1; }; }
run scripts/check-sync.sh
run node vehicle/engine/test.js
run python3 vehicle/validate.py
run node tests/test_weekly.js
run node tests/test_badges.js
run node tests/test_nudge.js
run python3 tests/test_review.py
if [ "${1:-}" = "--full" ]; then
  for part in core fuse visual overhaul; do run python3 tests/test_game.py "$part"; done
  run python3 tests/test_pprobe.py
  run python3 tests/test_tools.py
  run python3 tests/test_frc.py
fi
echo; [ $fail = 0 ] && echo "ALL CHECKS PASSED" || echo "SOME CHECKS FAILED"
exit $fail
