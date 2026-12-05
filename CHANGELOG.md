# Changelog

Newest first. Each entry: date, who, task ID(s), what changed, tests run, deploy ID if deployed.

## 2026-12-05 · Hark · GAM-02 · Badges with unlock pop-up · deploy: pending
- `public/gdp-player.js`: BADGES list (18: first lesson, first quiz pass, perfect quiz, first fix, 5 / 25 fixes, three-star fix, no-hint fix, Tech / Master fix, 3- and 7-day streaks, 5-fix streak, quest proved, track complete, daily sweep, weekly sweep, Junior Tech rank). Each is derived from stores that already exist (lessons, gdp-player events / claims, the Shop Bay profile gdp-sim-xp), so they are retroactive; only the earned date is stored (`gdp-player.badges`). `badgeCheck()` runs inside `check()` (so after every logged lesson / quiz / job and on site load) and never blocks a challenge award.
- Garage: "Badges · n / 18" grid (`#garage-badges`), earned emblems solid charcoal with a Go Mango hex edge, locked ones dashed with "how to earn". Technical hex emblems (SVG line icons), no gold.
- Unlock pop-up: one dialog (role=dialog, aria-modal, labelled), one summary when several unlock at once (existing players), focus on its 48 px "Nice" button, Escape / backdrop closes, focus returns; waits for the Shop Bay level-up and results card so it never covers them awkwardly; reduced motion = no pop animation.
- Tests: new `tests/test_badges.js` 17/17 (fresh player locked, retroactive unlocks, one pop-up call, date-only store, stamped once, garage HTML, no gold hex). `tests/test_review.py` 80/80 (+ garage badges grid, pop-up = one dialog, focus, >= 46 px, Escape closes, not shown again). Browser tests now dismiss the badge pop-up like a player (same pattern as the level-up handler). Game core 24 + 1, fuse 55, visual 52 + 50, overhaul 44 + 43, pprobe 43/43, tools 176/176, test_weekly 13/13; check-sync OK; engine unchanged.

## 2026-12-05 · Hark · GAM-01 · Weekly challenges · deploy 6b13e22381fd7c446265dbb3 (2026-12-05 5:06 AM ET, live verified: gdp-player.js md5 match, garage card in live index.html)
- `public/gdp-player.js`: new WEEKLY list (9 challenges in three groups: learn, Shop Bay, wild; 100-150 XP each), `weekKey()` (local Monday; Sunday belongs to the week before; resets Monday 00:00 local), `weeklyTally(wk)` computed only from logged events (study / quiz / job events, lesson days, daily sweeps), `weekly()` picks one per group seeded by the week key (same set for everyone that week), claims stored once per week under `claimedW[week]` inside the existing gdp-player store, +100 XP weekly sweep bonus, toasts via the existing toast. XP lands in the one shared rank (bonus). `weeklyHTML()` card with progress bars (role=progressbar) and "n / goal".
- `public/index.html`: "This week's challenges" card on Your garage, right under Today's work orders (`#garage-weekly`). Nothing removed.
- Tests: new `tests/test_weekly.js` (fake dates + fake localStorage) 13/13: week key, same picks all week, rotation, tally only inside the week, claim once, sweep, XP into the shared bonus, toast, Monday rollover. `tests/test_review.py` +1 check (garage weekly card) 76/76; game core-ipad 24/24, overhaul-ipad 44/44; check-sync OK; engine unchanged. `scripts/test-all.sh` now runs test_weekly.js.

## 2026-12-05 · Hark · CAR-01 · Visible car with zoom-to-test-point · deploy 6b13e0af0ac0862c08c22467 (2026-12-05 5:00 AM ET, live verified: JS/CSS md5 match; HTML equal apart from Netlify's injected comment + HUD script)
- New `public/sim-preview/car-stage.js` (header comment; loaded before sim.js) and a `#car-stage` region on the job screen above the tool panels: a plan-view (top-down, 2.5D shading) technical illustration of the Gidipea Reference Vehicle in the product palette (charcoal / off-white, Go Mango focus ring only).
- Picking a part (part picker, a test from the list, a diagram test, the fuse boxes, opening the scan tool = DLC) pans and zooms the "camera" there with one CSS transform (550 ms, instant with reduced motion; no per-frame JS, no layout thrash). Label names the spot; "Whole car" button (46 px) zooms out; new job resets to the whole car.
- Every connector and fuse in the car data maps to a spot (explicit table, then owner / fuse box, then the car data's zone digit marked "approximate spot"; 2 of 116 non-HV parts are approximate). Locations are labelled **illustrative** (a teaching design choice, not a maker's component locator). No specs added; engine and car data unchanged.
- Tests: `tests/test_tools.py` car part 34/34 at iPad, desktop, phone + reduced motion (every part has a location, camera moves for battery / list test / scan / fuse box, <= 600 ms, tap targets, no overflow). Full suite green: check-sync OK, engine 2857/2857, validate PASS (0 errors), review 75/75, game core 24 + 1, fuse 55, visual 52 + 50, overhaul 44 + 43, pprobe 43/43, tools 176/176 (all parts); 0 console errors.

## 2026-12-05 · Hark · FUS-01 · Interactive fuse boxes · deploy 6b13de97dd39a88c4e28d2e5 (2026-12-05 4:51 AM ET, live verified: files match)
- New `public/sim-preview/fusebox.js` (header comment) and an overlay `#fbx` in sim-preview/index.html, opened from a new "Fuse boxes" button in the fixed-points row of the Multimeter and Power Probe boards (Escape / ✕ closes).
- Under-hood PDC-U and interior PDC-I drawn from the car data, sorted by id: mini fuses coloured by rating (existing FUSECOL), relays as blocks, and a lid diagram (slot, rating, BATT / IGN-RUN supply, what it feeds) with the car data's note that ratings are design choices.
- Two top test points per fuse (44 px). Test with: **Meter** (RED lead there, BLACK on chassis; same `FUSE:<id>/in|out` checks, readings on the DMM), **Test light** (lights when the engine reads >= 1 V; game-design threshold, labelled), or the **Power Probe tip** (PP-01 display). Points are marked live / dead until the key moves. All billed and logged like any check.
- Tap a fuse to **pull and inspect**: it slides up (400 ms, instant with reduced motion) and shows enlarged with the element intact or broken. Intact vs blown is the engine's ohms reading across the fuse (`FUSE:<id>`, key off; OL = blown), logged as "Pulled and inspected fuse ...". The engine has no fuse-removed state, so this is read-only and the fuse goes back in (noted in code). Relays: tap to bench-test (`RELAY:<id>`).
- **Replace fuse…** routes into the existing repair flow with the fuse preselected, so a short to ground still "blows again" (comeback unchanged). Fuse windows on the box are frosted: you have to pull a fuse to see its link.
- Tests: `tests/test_tools.py` fuse part 46/46 (every fuse/relay in its box, live/dead points, test light, pull, blown-fuse job solved end to end, short job blows again, reduced motion, from the Power Probe). Full suite green: review 75/75, game 25 + 55 + 52 + 50 + 44 + 43, pprobe 43/43, tools 142/142; check-sync OK; validate PASS; engine unchanged; 0 console errors.

## 2026-12-05 · Hark · SCN-01 · Pro scan tool screens · deploy 6b13dc3a165de1c1be63012c (2026-12-05 4:41 AM ET, live verified: Shop Bay loads)
- New `public/sim-preview/scantool.js` (header comment; loaded before sim.js) builds the screens; sim.js scan section calls it.
- Status bar: VCI link LED, battery volts at the DLC (engine reading `S.probe('DLC/16','DLC/4','V', key)`, shown only when the tool has power), clock. Breadcrumb ("Gidipea Ref. Vehicle › Auto scan › Codes").
- Boot screen on first open per job (gold logo + progress, 1.3 s; instant with reduced motion; any tab or SCAN skips it), then a new **Vehicle** tab: build words, config id, protocol, module count, "VIN: none (training vehicle)", tiles for Auto scan and Live data.
- Modules list animates as a sweep after SCAN (rows and status chips in sequence; content is present at once). DTC rows unchanged (code, title, engine status, module, MIL line) plus a **Freeze frame** button on the code that stored the frame.
- Live data: tick up to 4 PIDs and press **Graph**. Each picked PID is read once at the current key (billed and logged like a live read, 0.1 h), then 24 samples come from the engine's own seeded noise streams (`S.reading(tp, key, opts, stream)`); a steady engine value draws a flat line. Min / max and the expected band are shown under each chart.
- CLEAR now asks to confirm (explains that codes and freeze frame are erased and real faults come back on a drive). Costs unchanged: SCAN 0.2 h, CLEAR 0.1 h, DRIVE 0.3 h; all notes, hints and the MIL indicator kept. Gold stays scan-tool only.
- Tests: `tests/test_tools.py` scan part 58/58 (iPad, desktop, phone, reduced motion); full suite green: review 75/75, game core 25/25, fuse 55/55, visual 52+50, overhaul 44+43, pprobe 43/43, tools 96/96; check-sync OK; validate PASS; engine unchanged; 0 console errors.
- Note: tests/test_tools.py already contains the FUS-01 test part (not run until FUS-01 lands).

## 2026-12-05 · Hark · DMM-01 · Realistic multimeter · deploy 6b13d9c52b1c8f54bdac995b (2026-12-05 4:30 AM ET, live verified: files match)
- New `public/sim-preview/dmm.js` (header comment, loaded before sim.js): rotary dial with OFF, V~, V⎓, Ω, •))) continuity, A. Tap a position or use the arrow keys (radiogroup, 46 px targets). Knob turns with a short spring; instant with reduced motion.
- Meter body is charcoal with off-white legends (was mango); mango only on the pointer, brand and active ring. Jacks A / COM / VΩ•))).
- V⎓ and Ω readings are unchanged (same engine numbers, spec pills, citations, notes). The LCD auto-ranges ohms to kΩ / MΩ by magnitude, keeping the engine's digits. A 300 ms settling roll plays over the final value (aria-hidden; the real value is set at once).
- Continuity: beeps (WebAudio, created only on a tap, "Beep on/off" switch saved in localStorage) when the engine's ohms reading is under 20 Ω, the beeper threshold in the Fluke 115/117 specifications (https://www.fluke.com/en-us/product/electrical-testing/digital-multimeters/fluke-115). OL / higher readings say "no beep" with the reason.
- V~ and A: the engine has no AC-volt or current values for the meter yet (ENG-02), so the LCD shows ---- with an explanation; not billed, no invented number.
- Leads: a placed RED/BLACK lead (and the Power Probe tip) clips on with a short drop animation; fixed-point buttons pulse.
- Kept: Volts/Ohms segment buttons, lead buttons, pin list, every hint and note.
- Tests: new `tests/test_tools.py` (dmm part, iPad/desktop/phone + reduced motion) 38/38; test_pprobe 43/43; site review 75/75; test_game core 25/25, fuse 55/55, visual 52+50, overhaul 44+43; check-sync OK; validate PASS; engine unchanged; 0 console errors.

## 2026-12-05 · Hark · PP-01 · Power Probe reads voltage · deploy 6b13d692a271b9fb761ad589 (2026-12-05 4:17 AM ET, live verified: sim.js hash matches, Shop Bay loads)
- Bug fix: touching the Power Probe tip to a point now reads that point's voltage to battery negative (the probe's own ground clip) on a new display above the amps LCD, with polarity LEDs: red = positive (>= 1 V), green = ground (engine says the node is wired to ground, or chassis / battery −, under 0.1 V), none = open / floating. LED thresholds are labelled game design in sim.js (`PP_RED_V`, `PP_GND_V`).
- Numbers come only from the engine (`S.resolveProbe` + `S.probe(pt, 'BAT/NEG', 'V', key)`), through the same `measure()` path as a meter lead: same check credit, work note ("Power Probe read: ..."), 0.1 h like a meter reading. Where the engine has no number (signal pins not sourced yet, SRS safety rule) the display shows ---- with "NOT SOURCED YET" / "NOT PROBED" and the engine's own note.
- The display follows the key position, the connector plug toggle and repairs (display only, not billed). + Power / − Ground, breaker trip, damage warning and −10 points unchanged.
- Small: `.btn.sm` and `.link-btn` min-height 44 → 46 px so tap-target checks don't flake while a panel animates in (was an intermittent fail on "Founder tools" / "Change part" at 43.9 px).
- New test `tests/test_pprobe.py` (iPad, desktop, phone 375): 43/43. Added to `scripts/test-all.sh --full`.
- Tests: check-sync OK; engine 2,857 passed / 0 failed (unchanged engine); validate PASS; site review 75/75; test_game core 25/25, fuse 55/55, visual 52/52 + 50/50, overhaul 44/44 + 43/43; 0 console errors.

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
