#!/usr/bin/env bash
# Run scripts/test-all.sh in its own network namespace (private loopback), so its fixed test ports (8766 ... 8857) never clash with
# another agent or worktree running the same suite on this machine at the same time (THEMES-01 port fix, 2026-12-06).
# Needs unprivileged user namespaces (`unshare -rn`); falls back to the normal run when they are not available.
# External fetches (Google Fonts, Firebase) fail inside the namespace; the suites already ignore those (ERR_ / 407 lines).
#   scripts/test-isolated.sh [--full]
cd "$(dirname "$0")/.."
if unshare -rn true 2>/dev/null; then
  exec unshare -rn bash -c 'python3 scripts/lo-up.py >/dev/null && exec scripts/test-all.sh "$@"' _ "$@"
fi
echo "(no user namespaces here: running scripts/test-all.sh directly; stop other test servers first)"
exec scripts/test-all.sh "$@"
