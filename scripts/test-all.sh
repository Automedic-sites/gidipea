#!/usr/bin/env bash
# Gidipea: run every check that must pass before a deploy. Needs node 18+, python 3.10+, and
# `pip install playwright && python -m playwright install chromium` for the browser tests.
#   scripts/test-all.sh          engine + data + site review (about 3 min)
#   scripts/test-all.sh --full   also the long Shop Bay game loops (about 10 min more)
set -u
cd "$(dirname "$0")/.."
fail=0
# FRC-21: every browser test starts its own static server on a fixed port. If an old server is still holding one of those ports
# (a killed run leaves its http.server behind), the test silently reads THAT server's files instead of this checkout. Refuse to run.
busy=$(python3 -c "
import socket
out=[]
for p in (8766, 8773, 8781, 8791, 8793, 8799, 8802, 8807, 8815, 8817, 8831, 8833, 8835, 8837, 8823, 8841, 8851, 8853, 8855, 8857, 8867):
    s=socket.socket(); s.settimeout(0.3)
    if s.connect_ex(('127.0.0.1', p)) == 0: out.append(str(p))
    s.close()
print(' '.join(out))")
if [ -n "$busy" ]; then echo "FAILED: test ports already in use: $busy (stop the old http.server first, e.g. pkill -f 'http.server 87')"; exit 1; fi
run() { echo; echo "=== $*"; "$@" || { echo "FAILED: $*"; fail=1; }; }
run scripts/check-sync.sh
run node vehicle/engine/test.js
run python3 vehicle/validate.py
run node tests/test_weekly.js
run node tests/test_badges.js
run node tests/test_nudge.js
run python3 tests/test_review.py
run python3 tests/test_adaptive.py
run python3 tests/test_visual.py
run python3 tests/test_gameux.py
run python3 tests/test_hd.py
run python3 tests/test_hdtools.py
run python3 tests/test_carclarity.py
run python3 tests/test_owner.py
run python3 tests/test_touchpan.py
run python3 tests/test_toolshape.py
run python3 tests/test_content.py   # CONTENT-01/02: worksheets, shop-floor lessons, Watch player, cue cards (port 8823)
run node tests/test_sync_merge.js     # SIGNIN-SYNC-01: progress merge never loses anything (node unit test)
run python3 tests/test_sync.py         # SIGNIN-SYNC-01: header Sign in on tablets, Shop Bay account chip, sync end to end (port 8841)
run python3 tests/test_uxinspect.py    # UX-INSPECT-02: labelled chips, one inspection sheet, version B route, ?ux=off (port 8853)
run python3 tests/test_carpaint.py     # CAR-PAINT-01: paint picker, HD + vector repaint, prefs synced, contrast (port 8855)
run python3 tests/test_themes.py       # THEMES-01: 3 themes (?theme / founder switch / prefs), fonts, no purple, vector logo, contrast, no-diagram build guard (port 8857)
run python3 tests/test_hotspots.py     # HOTSPOT-FIX-01: every hotspot on its part at every zoom / pan / HD swap; build matches the fault (port 8851)
run node tests/test_mech_engine.js     # MECH-TESTS-01: Mech engine, every config x mech fault: solvable, comebacks, sourcing (node)
run python3 tests/test_mech_bay.py      # MECH-TESTS-01: Mech Bay UI, 390/768/1024/1280 x themes 1-3, drawings, keyboard, loop, reduced motion (port 8867)
if [ "${1:-}" = "--full" ]; then
  for part in core fuse visual overhaul; do run python3 tests/test_game.py "$part"; done
  run python3 tests/test_pprobe.py
  run python3 tests/test_tools.py
  run python3 tests/test_frc.py
fi
echo; [ $fail = 0 ] && echo "ALL CHECKS PASSED" || echo "SOME CHECKS FAILED"
exit $fail
