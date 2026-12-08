#!/usr/bin/env bash
# Gidipea: copy the engine + data from vehicle/ (source of truth) into public/sim-preview/ (served copy).
# Run after ANY change under vehicle/engine/ or vehicle/gidipea-car.json, then run scripts/test-all.sh.
set -eu
cd "$(dirname "$0")/.."
cp vehicle/engine/gdp-fault-engine.js  public/sim-preview/gdp-fault-engine.js
cp vehicle/engine/fault-templates.json public/sim-preview/data/engine/fault-templates.json
cp vehicle/engine/gdp-dtc-subset.json  public/sim-preview/data/engine/gdp-dtc-subset.json
# MECH-TESTS-01: Mech Bay engine + data (role/mechtests)
cp vehicle/engine/gdp-mech-engine.js   public/sim-preview/gdp-mech-engine.js
cp vehicle/engine/mech-jobs.json       public/sim-preview/data/engine/mech-jobs.json
python3 -c "import json;json.dump(json.load(open('vehicle/gidipea-car.json')),open('public/sim-preview/data/gidipea-car.json','w'),separators=(',',':'))"
scripts/check-sync.sh
