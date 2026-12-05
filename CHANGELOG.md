# Changelog

Newest first. Each entry: date, who, task ID(s), what changed, tests run, deploy ID if deployed.

## 2026-12-05 · Hark · DOC-01 · Collaboration handoff (no site code changed)
- Made the source folder self-contained for other AIs: `vehicle/` (car data generator, validator, fault engine source + tests), `data/obdex/` (DTC list used by the validator), `tests/` (browser tests, now using repo-relative paths, output in `tests/out/`), `scripts/` (`check-sync.sh`, `sync-engine.sh`, `test-all.sh`, `make-zip.sh`).
- Added AGENTS.md (README.md is a copy), TEAM-CHECKLIST.md, HANDOFF-INSTRUCTIONS.md, this CHANGELOG, .gitignore; initialised git.
- `public/` is unchanged and equals live deploy 6b13c9efa29de118126bada7.
- Tests: check-sync all OK; `node vehicle/engine/test.js` 2,857 passed / 0 failed; `python3 vehicle/validate.py` PASS (0 errors, 0 warnings); `python3 tests/test_review.py` 75/75, 0 console errors.
- Found while documenting: the Power Probe never reads voltage (PP-01). The engine already supports it via `Scenario.probe(point, 'BAT/NEG', 'V', key)`; the fix is UI-only.

## 2026-12-05 · Hark · human review + gamer-mechanic pass · deploy 6b13c9efa29de118126bada7
- One rank/XP/streak across lessons and the Shop Bay (`public/gdp-player.js`), 3 daily work orders, lesson quests (Study → Pass the check → Prove it in the Shop Bay) with practice links (`sim-preview/?level=&sys=&from=`), Shop Bay in nav/drawer/footer/hero, Home "shop floor" hub, dynamic hero CTA, Learn next-step box and quest marks, `#lesson/<id>` deep links, Read tab default until a video premieres, jump bar, tap-to-explain terms + "More shop words", quiz pass mark (80%) with review and Prove-it button, Library status badges, "Your garage" page (rank path, quest board).
- Shop Bay: practice banner, How to play / Lessons buttons, Start-here tag, daily work orders, shop-words glossary, meter legend, hint 1 says how to prove it, hint labels, ground points take the BLACK lead, meter search covers every system, next-job level picker, learn-it link on results.
- Engine unchanged (v0.1.3). Tests: game loops all parts pass; site review 75/75; 0 console errors.

## 2026-12-02 · Hark · Shop Bay visual + engine v0.1.2 / v0.1.3
- Visual lead probing (part faces drawn from car data, RED/BLACK leads, Volts/Ohms), Power Probe tool (apply power/ground), wiring diagram quick view, inline result pills.
- Engine v0.1.2: `probe()`, `resolveProbe()`, `powerProbe()`; v0.1.3: sourced specs wired in (5 V reference, idle rpm, injector/ECT/TPS/WSS/HV values) with source URLs on every judged reading.

## 2026-12-01 to 2026-12-02 · Hark · Reference vehicle
- Spec (`vehicle/gidipea-car.md`), data model + generator + validator, SVG wiring sheet generator (11 sheets), fault engine with 26 templates and 2,991 generated scenarios.
