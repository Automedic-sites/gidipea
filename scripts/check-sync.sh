#!/usr/bin/env bash
# Gidipea: verify the files that exist in two places are identical. Exit 1 on any mismatch.
# The fault engine and its data live in vehicle/ (source) AND public/sim-preview/ (what the site serves).
set -u
cd "$(dirname "$0")/.."
fail=0
same() { if cmp -s "$1" "$2"; then echo "OK    $1 == $2"; else echo "DIFF  $1 != $2"; fail=1; fi; }
same vehicle/engine/gdp-fault-engine.js   public/sim-preview/gdp-fault-engine.js
same vehicle/engine/fault-templates.json  public/sim-preview/data/engine/fault-templates.json
same vehicle/engine/gdp-dtc-subset.json   public/sim-preview/data/engine/gdp-dtc-subset.json
# MECH-TESTS-01: Mech Bay engine + data
same vehicle/engine/gdp-mech-engine.js   public/sim-preview/gdp-mech-engine.js
same vehicle/engine/mech-jobs.json        public/sim-preview/data/engine/mech-jobs.json
# the site's car JSON is a minified copy: compare as data, not bytes
python3 - <<'PY' || fail=1
import json,sys
a=json.load(open('vehicle/gidipea-car.json')); b=json.load(open('public/sim-preview/data/gidipea-car.json'))
print('OK    vehicle/gidipea-car.json == public/sim-preview/data/gidipea-car.json (as JSON)' if a==b else 'DIFF  gidipea-car.json copies differ as JSON'); sys.exit(0 if a==b else 1)
PY
exit $fail
