# Gidipea team checklist

Shared task list for the founder and every AI working on Gidipea. Paths are relative to the source root.
Read AGENTS.md first. Step-by-step notes for each task are in HANDOFF-INSTRUCTIONS.md under the same ID.

## How to claim a task

1. Pick a task whose status is `todo` and whose dependencies are `done`. Prefer the lowest priority number.
2. **Before editing any file**, set `Status: in progress` and `Owner: <your name/tool>` here (and return this file with your work).
3. One task per branch / commit / returned zip. Don't bundle unrelated changes.
4. Run the tests listed in AGENTS.md ("How to test"). Everything must pass; 0 console errors; no overflow at 375 / 820 / 1280; tap targets >= 44 px.
5. When done: tick the box, set `Status: done`, add a one-line note (date, what shipped, deploy ID if deployed), and add a CHANGELOG.md entry.
6. If you stop part-way: leave `Status: in progress`, write what is finished and what is not in the task's notes and in HANDOFF-INSTRUCTIONS.md, so the next agent can continue.

Statuses: `todo`, `in progress`, `done`, `blocked` (say on what), `deferred` (founder decision).
Priority: P0 = now, P1 = next, P2 = later, P3 = someday.

---

## Process

> **Deploy freeze (founder, 2026-12-05):** no deploys to Cloudflare Pages or Netlify until the founder says he is ready. Commit, test and build zips only. Hosting is moving to Cloudflare Pages (project `gidipea`, direct upload); Netlify is the backup.

- [ ] **CP-01 · Progress checkpoints** · Status: in progress (standing rule) · Owner: everyone · P0
  - What: after each finished milestone, back up, commit, update CHANGELOG + this checklist, run all tests, and (founder or authorised agent only) do a checkpoint deploy. Never deploy a half-broken state.
  - Files: CHANGELOG.md, TEAM-CHECKLIST.md
  - Acceptance: every milestone has a CHANGELOG entry with test results; every production deploy has its deploy ID recorded.
  - Depends on: none

- [x] **DOC-01 · Collaboration handoff docs** · Status: done · Owner: Hark · P0
  - What: AGENTS.md (+ README.md copy), TEAM-CHECKLIST.md, HANDOFF-INSTRUCTIONS.md, CHANGELOG.md, scripts/, tests/ with repo-relative paths, engine source inside the zip, git repo.
  - Notes: 2026-12-05. No site code changed; public/ equals live deploy 6b13c9efa29de118126bada7.

## Shop Bay: tools and realism (founder priority, 2026-12-05)

- [x] **PP-01 · BUG: Power Probe can't read voltage** · Status: done · Owner: Hark · P0
  - What: when the Power Probe tip touches a point it must show that point's voltage on its display (like a real Power Probe), with polarity LEDs: red = positive voltage present, green = ground, both off = open/floating. Power-feed and ground-feed (the rocker) keep working as now, with the breaker trip on a short.
  - Files: public/sim-preview/sim.js (`boardHTML`, `placePoint`, `ppApply`, Power Probe section), public/sim-preview/sim.css (`.pp-*`), public/sim-preview/index.html (#p-pprobe) if markup changes. Engine not needed (`Scenario.probe(point, 'BAT/NEG', 'V', key)` already returns volts).
  - Acceptance: tip on Battery + reads about battery voltage with the red LED; tip on chassis ground reads 0.0 V with the green LED; tip on an open/floating wire shows no LED and "OPEN"/"----"; reading follows the key position and unplugged connectors; the existing power/ground apply results, warnings and -10 penalty are unchanged; a new test in tests/test_game.py (or a new tests/test_pprobe.py) covers these cases; 0 console errors.
  - Depends on: none
  - Notes: 2026-12-05 Hark. Tip reads volts to battery − via the engine (same check + log as a meter lead), red/green LEDs (thresholds labelled game design), ---- + engine note where not sourced, follows key/plug/repair (display only), billed 0.1 h like a meter read. tests/test_pprobe.py 43/43. Deploy 6b13d692a271b9fb761ad589.

- [x] **SCN-01 · Realistic scan tool (Topdon / Thinkcar / Autel style)** · Status: done · Owner: Hark · P0
  - What: the scan tool should look and behave like a pro tablet scanner: boot screen, vehicle ID screen (VIN-style build, config words), "Auto scan" system list with per-module status (OK / codes / no comm) and a progress sweep, DTC list per module with status (current / pending / history) and a freeze-frame view, live data with PID list and line graphs over time, clear codes with confirm, and the existing DRIVE action. **Keep gold for the scan tool** (it is the only gold in the product).
  - Files: public/sim-preview/sim.js (scan section: `renderScan`, `doScan`, `doClear`, `doDrive`, `readLive`), sim.css (`.scantool`, `.st-*`), index.html (#p-scan). Possibly a new file public/sim-preview/scantool.js.
  - Acceptance: all data still comes from the engine (`scanCodes`, `freezeFrame`, `clearCodes`, `drive`, live PIDs); no invented PID values; codes/titles unchanged; existing hint and scoring flow unchanged; works at 375 / 820 / 1280; reduced motion respected; tests/test_game.py passes (update selectors only if needed, keep the checks' intent).
  - Depends on: none
  - Notes: 2026-12-05 Hark. New public/sim-preview/scantool.js + scan section hooks: status bar (VCI, DLC volts from the engine, clock), breadcrumb, 1.3 s boot (instant with reduced motion), Vehicle ID tab (no VIN invented), system sweep, Freeze-frame button on the DTC that stored it, live-data graph (up to 4 PIDs, 24 samples from the engine's seeded noise streams), clear-codes confirm. Costs unchanged. tests/test_tools.py scan 58/58. Deploy 6b13dc3a165de1c1be63012c.

- [x] **DMM-01 · Realistic multimeter with rotary dial** · Status: done · Owner: Hark · P0
  - What: a realistic DMM face: rotary dial (V DC, V AC, Ω, continuity with beep, A), auto-range readout with unit annunciators, readout settling animation, probe leads that visibly clip/touch on, RED/BLACK jacks. Readings must come from the circuit being probed.
  - Files: public/sim-preview/sim.js (multimeter section: `resetDmm`, `dial`, `showOnDmm`, `pbRead`, `boardHTML`), sim.css (`.dmm`, `.lcd`, `.dial`, `.knob`), index.html (#p-meter).
  - Acceptance: V DC and Ω behave as today (same numbers, same spec judging and citations); continuity beeps (WebAudio, muted when the user prefers, never auto-plays before a tap) under a stated threshold that is cited or labelled design; V AC and A positions exist but only show a reading where the engine supplies one; otherwise the display explains why (no invented numbers); dial is keyboard and touch operable, targets >= 44 px.
  - Depends on: none. (Real amps/AC readings need ENG-02.)
  - Notes: 2026-12-05 Hark. New public/sim-preview/dmm.js: 6-position rotary dial (tap / arrow keys, 46 px targets), charcoal body, A/COM/VΩ jacks, ohms auto-range (unit only), 300 ms settling roll, continuity beep under 20 Ω (Fluke 115/117 spec, cited), Beep on/off switch, lead clip-on animation; V AC and A show ---- with why (ENG-02). tests/test_tools.py dmm 38/38. Deploy 6b13d9c52b1c8f54bdac995b.

- [ ] **PP-02 · Realistic Power Probe look** · Status: in progress · Owner: Hark · P1
  - What: Power Probe body with tip, rocker switch, LCD and polarity LEDs; tip touching animation; breaker reset button. Replace the current yellow accent with the product palette (gold is reserved for the scan tool).
  - Files: sim.js (Power Probe section), sim.css (`--c-pprobe`, `.pp-*`).
  - Acceptance: same behaviour as PP-01; no gold/yellow outside the scan tool; screenshots at 375 / 820 / 1280.
  - Depends on: PP-01
  - Notes: 2026-12-05 Hark. Palette part DONE and deployed (no yellow on the probe: off-white tray tile + Go Mango ring, charcoal body, Go Mango tip LED / tip marker; tests/test_tools.py pp 15/15; deploy 6b13eb216179bde2d5fd3027). STILL OPEN: fuller illustrated probe body, tip-touch animation, dedicated breaker-reset button. Status stays in progress for those.

- [x] **FUS-01 · Interactive fuse boxes** · Status: done · Owner: Hark · P0
  - What: an under-hood box (PDC-U) and interior panel (PDC-I) drawn from the car data (`fuses[].box`, `relays[].box`, ratings, descriptions) with a lid diagram (legend), labelled fuses coloured by rating, top test points on each fuse (test with the meter or a test light), and pull / inspect a fuse with an animation where a blown link is visible. Ties into existing fuse faults (template T-FUSE-OPEN and T-FEED-SHORT-GND).
  - Files: new public/sim-preview/fusebox.js (+ styles in sim.css or a new fusebox.css), small hooks in sim.js (tool tray / part picker / repair "replace fuse"), index.html (panel markup). Uses existing test points `FUSE:<id>/in`, `FUSE:<id>/out`, `FUSE:<id>`.
  - Acceptance: every fuse and relay in the car data appears in the right box; meter readings across the top test points come from the engine; pulling a fuse shows intact vs blown from the engine state (not from a random roll); pulling/inspecting costs shop time like other checks and is logged in work notes; replacing a fuse goes through the existing repair flow (comeback if the short is still there); a blown-fuse job can be solved fully from the fuse box; animation respects reduced motion; tests cover one blown-fuse job end to end.
  - Depends on: none (nicer after DMM-01)
  - Notes: 2026-12-05 Hark. New public/sim-preview/fusebox.js + overlay #fbx, opened by "Fuse boxes" on the Multimeter and Power Probe boards. Both boxes from the car data (33 fuses, relays), lid legend, top test points (meter RED lead / test light / Power Probe tip, all engine readings, billed + logged), pull + inspect = the engine's ohms check across the fuse (broken link drawn when OL), relays bench-test, Replace routes to the repair flow with the fuse preselected (comebacks unchanged). No engine "fuse removed" state, so pull + inspect is read-only and the fuse goes back. tests/test_tools.py fuse 46/46. Deploy 6b13de97dd39a88c4e28d2e5.

- [x] **CAR-01 · Visible car with zoom-to-test-point** · Status: done · Owner: Hark · P1
  - What: a stylized 2D / 2.5D car illustration (technical-illustration quality, not clip art) as the job screen's stage. Picking a test point or part pans/zooms the "camera" smoothly to that spot (fuse box, battery, starter, a connector, a sensor). Not VR.
  - Files: new public/sim-preview/car-stage.js + SVG art in public/sim-preview/img/ or svg/, hooks in sim.js (`showPart`, `syncBoardTo`, `jumpToProbe`), sim.css.
  - Acceptance: every part kind in `partList()` maps to a location on the car; zoom animation <= 600 ms, reduced-motion = instant; works at 375 / 820 / 1280 without overflow; no performance jank on a mid phone (no layout thrash, use transforms).
  - Depends on: none (works best with FUS-01)
  - Notes: 2026-12-05 Hark. New public/sim-preview/car-stage.js: plan-view car SVG, camera = one CSS transform (550 ms, reduced motion instant), follows showPart / list + diagram tests / fuse boxes / scan tool (DLC), Whole car button. Every connector + fuse mapped (2 of 116 non-HV by zone, marked approximate); locations labelled illustrative. tests/test_tools.py car 34/34. Deploy 6b13e0af0ac0862c08c22467.

- [x] **UI-READ · Clear readout window for every tool reading** · Status: done · Owner: Hark · P0 (founder, 2026-12-05)
  - What: tool readings looked bunched up. Keep every on-tool reading (DMM LCD, Power Probe display, scan tool live data, fuse box result line, test-light lamp) and ADD a separate small readout window that mirrors the current reading in its own clear box: tool + mode label, large digits, unit, padding, one short state line; notes and explanations stay on the tool, below its display. Pinned / floating so it stays visible while probing, plus a value chip next to the zoomed car spot.
  - Files: new public/sim-preview/readout.js, hooks in sim.js (showOnDmm, pbRead, dmmNoModel, ppShow, ppApply, fbPoint, fbPull, fbRelay, readLive, openFuseBox, startJob, init), car-stage.js (`reading()` chip), sim.css (`.ro*`, `.cs-read`), index.html (script + `#fbx-ro-dock`).
  - Acceptance: multimeter, Power Probe (tip volts + apply amps), test light, scanner live values, fuse box tests (meter / test light / pull) each mirror their reading exactly (values passed in as the tool shows them, nothing computed); large digits (>= 24 px), never over the tool tray, inside the viewport, docked inside the fuse box overlay (sticky) so it never covers the fuses; Hide button >= 46 px; no overflow at 375 / 820x1180 / 1280; screenshots in human-review/pass3/readouts/.
  - Depends on: none
  - Notes: 2026-12-05 Hark. readout.js window mirrors all six reading types, docks sticky in the fuse box, value chip on the car stage; on-tool displays unchanged. tests/test_tools.py read 96/96. Deploy 6b13e9d58db3e482c6e67edf.

- [x] **UI-IPAD · Adaptive declutter pass: phone / tablet / desktop (calm, compact, tool-first)** · Status: done · Owner: Hark · P0 (founder, 2026-12-05)
  - What: founder on iPad (820x1180 portrait, 1180x820 landscape): "everything is kind of big and cluttered, we need to minimize a lot of stuff." Tighter type, padding, card chrome and button heights (tap targets stay >= 44 px); one primary action visible; secondary info (hints, safety notes, spec citations, explanations, work notes, Torque commentary, XP/streak details) collapsed behind Details toggles instead of always-on blocks; one compact top bar; slimmer tool tray; car stage + active tool + reading fit one iPad screen during a test; landscape iPad = two columns (car/diagram left, tool right). Home / Learn / Garage: tighter hero, fewer stacked cards.
  - Files: public/sim-preview/sim.css (+ new public/sim-preview/ipad.css), small hooks in sim.js / index.html; public/index.html (CSS block).
  - Acceptance: REMOVE NOTHING (collapse only); no overflow at 375 / 820 / 1180x820 / 1280; tap targets >= 44 px; 0 console errors; scripts/test-all.sh --full passes; before/after shots in human-review/ipad/.
  - Scope widened (founder, 2026-12-05): "iPad, iPhone, and computer, it should just be based on whatever device they're using." Phone <= 600 px single column + bottom tray; tablet 601-1199 portrait stacked / landscape two columns; desktop >= 1200 multi-column (car, tool, readout side by side). Breakpoints + pointer/hover queries, iOS safe-area insets, orientation. Screens at 375x812, 820x1180, 1180x820, 1440x900.
  - Depends on: none
  - Notes: 2026-12-05 Hark. Shipped: adaptive.css/.js (phone / tabletP / tabletL / desk), declutter toggles (nothing removed), gdp-adaptive.css for the lesson site, garage locked badges behind a toggle. Full suite on 60766a4 all pass; tests/test_adaptive.py 129/129. Deploy: cb9f8c1a.

- [x] **CAR-02 · BUG: tapping a part on the car jumps the page to the top** · Status: done · Owner: Hark · P0 (founder, 2026-12-05)
  - What: "When you click on a part of the car, it doesn't go to it and it jumps to the top of the page too much. We want to stay where we are at." Car parts become tappable on the car stage (zoom there, open the part on the meter / Power Probe next to it); no tap on a part, list test or tool moves the page more than needed to show it (never to the top).
  - Files: public/sim-preview/car-stage.js, sim.js (setTool, jumpToProbe, meter list), new tests/test_adaptive.py.
  - Acceptance: window.scrollY unchanged when tapping a car part at 375x812, 820x1180, 1180x820, 1440x900 (regression test); the part stays visible.
  - Notes: 2026-12-05 Hark. Car stage is a picker (crowded spots zoom first), pickFromCar / holdPlace / nearView replace the scrollTo jumps. Regression checks in tests/test_adaptive.py at 375x812, 820x1180, 1180x820, 1280x900, 1440x900.

- [x] **DIA-01 · Wiring diagrams readable on every device + Apple Pencil** · Status: done · Owner: Hark · P0 (founder, 2026-12-05; the founder called it FRC-19, but FRC-19 in this list is the difficulty-colour task, left untouched)
  - What: pinch-zoom + pan, double-tap zoom, Fit, heavier wires and test-point badges when zoomed out, tap a wire to highlight its whole circuit with its id / colour code / function (from the car data), full-screen mode. Apple Pencil via Pointer Events: precise pen taps on pins/test points, pen trace mode to mark wires (undo / clear), pen hover previews labels; touch pans, pen marks (no palm conflict).
  - Files: new public/sim-preview/diagram-tools.js, small hooks in sim.js (loadSheet / diagramTap), sim.css / adaptive.css, index.html (buttons).
  - Acceptance: no invented wiring data; REMOVE NOTHING; tests for zoom, wire highlight and pen pointer events.
  - Notes: 2026-12-05 Hark. diagram-tools.js: pinch / pan / double-tap / ctrl-wheel zoom (to 3x), legibility when zoomed out, wire highlight with car-data colour + function, full screen, Apple Pencil marks (undo / clear), pen hover labels, precise pen pin hits; touch never draws. Tests in tests/test_adaptive.py.

- [x] **VIS-01 · Visual overhaul: HD car, shaded tools, richer palette** · Status: done · Owner: Hark · P0 (founder, 2026-12-05)
  - What: founder: "Update the actual car and the gaming mechanism so the car looks snug, make it more HD, add more shades, you can change colors around, really do a visual overhaul on everything." Redraw the car stage SVG (multi-stop paint, reflections, panel gaps, wheel wells, tyres, contact shadow, glass tint, lamps) so it fills its stage on every device; layered shades / bevels / material feel on the tools, HUD, badges, Torque, tray, readout and diagrams; richer shaded palette (deeper charcoals, warm off-whites, steel greys, Go Mango tints/shades; gold stays the scanner's).
  - Files: public/sim-preview/car-stage.js, new public/sim-preview/visual.css (loaded last), index.html (link), small hooks only.
  - Acceptance: REMOVE NOTHING; hotspot ids / test points / CAR-02 tap+zoom unchanged; WCAG AA contrast; reduced motion; tap targets >= 44/46 px; 0 console errors; scripts/test-all.sh --full passes; before/after shots in human-review/visual/.
  - Depends on: CAR-01, CAR-02, UI-IPAD
  - Notes: 2026-12-05 Hark. car-stage.js redrawn in HD vector + snug contain-fit camera; new visual.css (shaded palette, bevels, materials, LCD glow; gold kept on the scanner). Full suite pass. Preview deploy 5445d0e5 (https://preview.gidipea.pages.dev/sim-preview/), not main (founder review first).

- [x] **VIS-02 · The car reflects the job: build variant + visible symptoms** · Status: done · Owner: Hark · P0 (founder, 2026-12-05)
  - What: the car stage matches the job's config (engine layout I4 / V6 / V8, drive FWD / RWD / AWD / 4WD, shifter MT vs automatic) from the car data; generic body (the car data names no body style), labelled illustrative. Visible symptoms come from the fault engine for the live scenario: lamps lit / dark (each lamp load commanded on), dash warning lamps (MIL, ABS, steering, airbag, AWD / 4WD, several-lamps, cluster dark), corroded battery post when the fault is a corroded B+/B- terminal, cooling fan stuck on / dead, rough-idle shake; all clear once the repair fixes the fault.
  - Files: new public/sim-preview/car-visuals.js (engine state -> look), car-stage.js (variant layers, lamp / dash rendering), small hooks in sim.js (startJob, doRepair).
  - Acceptance: no invented specs; symptoms only when the engine says so; test: headlight-out job renders that lamp dark and it lights after the fix; jobs with no mappable visual listed in CHANGELOG.
  - Depends on: VIS-01
  - Notes: 2026-12-05 Hark. car-visuals.js + setLook(); 3,526 of 4,156 job instances show a visible symptom (list of those without one in CHANGELOG; `node tests/car_visuals_map.js`). tests/test_visual.py 79/79. Preview deploy 5445d0e5.

- [x] **UX-GAME-01 · Game-designer UX pass: de-bubble, clear game loop, iPad-first navigation** · Status: done · Owner: Hark · P0 (founder, 2026-12-05)
  - What: founder after VIS-01/02 review: "that looks good but everything looks a bit bubbly, and navigation [is hard]. Come in not as a teacher now but as a game designer and make everything user-friendly from a game perspective on iPad and such." Crisper game HUD (small radii, one button system: primary / secondary / icon), persistent compact objective tracker for the loop Job card -> Verify -> Diagnose -> Repair -> Verify fix -> Payout with one highlighted next action, tool hotbar with active state, back / close in one place, no overlapping floaters. Fix: iPad portrait car stage over the meter LCD, desktop Torque drawn twice, Torque reaction over the left column.
  - Files: new public/sim-preview/gameux.css + gameux.js (loaded last), index.html (links), small hooks only.
  - Acceptance: REMOVE NOTHING; engine / car data untouched; tap targets >= 44/46 px; DIA-01 pen + CAR-02 no-scroll-jump kept; 0 console errors; full suite passes; before / after shots in human-review/gameux/.
  - Depends on: VIS-01, VIS-02
  - Notes: 2026-12-05 Hark. gameux.css / gameux.js (no sim.js or engine change): crisp radii + one button system, objective tracker in the HUD, one next action in the hotbar with its target glowing, keys 1-5, Torque reaction in the tracker strip, reading strip part of the bottom HUD on phone / iPad portrait, sticky offsets measured (LCD no longer covered). tests/test_gameux.py 171/171; full suite pass. Preview deploy b871bc35 (https://b871bc35.gidipea.pages.dev/sim-preview/, alias https://preview.gidipea.pages.dev/sim-preview/), not main, not Netlify.

- [x] **HD-3D-01 · HD car + engine bay (free tools): HD art layer, optional 3D view** · Status: done · Owner: Hark · P0 (founder, 2026-12-05)
  - What: founder (2026-12-05 19:29 ET): make the car, engine bay and visuals far more HD, like a real video game, with FREE tools (no Meshy). Generated HD reference art (unbranded, labelled illustrative); try image-to-3D via Microsoft TRELLIS.2 (MIT) on its free Hugging Face Space, optional "3D view" toggle with the SVG car kept as default / fallback; if 3D is blocked, layer the HD art into the SVG car stage with every hotspot and lamp state still aligned on top.
  - Files: public/sim-preview/ (new hd files + small hooks), tests.
  - Acceptance: REMOVE NOTHING; engine / car data untouched (copies identical); hotspots, CAR-02 no-jump zoom, VIS-02 symptoms, UX-GAME-01 HUD all work; tap targets >= 44/46 px; 0 console errors; full suite passes; page weight reported; before / after shots in human-review/hd3d/.
  - Depends on: VIS-01, VIS-02, UX-GAME-01
  - Notes: 2026-12-05 Hark. 3D blocked (TRELLIS.2 / Hunyuan3D free Spaces: ZeroGPU quota exceeded, no HF token). Shipped HD art mode (img/hd/, hd.css, car-stage.js hooks, HD toggle, vector fallback); tests/test_hd.py 64/64; full suite pass; page weight 1.69 -> 2.01 MB. CF preview a4d07bc9 (not main, not Netlify).

- [ ] **HD-3D-02 · Retry real 3D car (free HF account) + optional "3D view"** · Status: blocked · Owner: Hark · P1 (founder, 2026-12-05)
  - What: founder now has a free Hugging Face account (automedicfl, Read token bound by the proxy to huggingface.co). Retry TRELLIS.2 (and Hunyuan3D-2.1 fallback) with the token; only free routes, max 2 tries per route. If a GLB is produced: optimise < 3 MB, vendor three.js locally, add a "3D view" next to HD / vector (those stay default + fallback), label "illustrative".
  - Acceptance: REMOVE NOTHING; hotspots, CAR-02, VIS-02, UX-GAME-01 kept; tap targets >= 44/46 px; 0 console errors; full suite passes; if 3D fails, no deploy.
  - Depends on: HD-3D-01
  - Notes: 2026-12-05 Hark. Auth solved (Space JWT `accessToken` minted via huggingface.co works as the user). Blocked by free ZeroGPU limits: TRELLIS.2 asks 360 s/task (> free max); Hunyuan3D-2.1 asks 270 s (178 s left today; resets about 22:45 ET 2026-12-06). No GLB, no three.js, no 3D view; nothing deployed for 3D. Details + exact errors: tools/hd-art/README.md.

- [x] **HD-TOOLS-01 · Studio-made HD tool art (scan tool, power probe, multimeter, tray)** · Status: done · Owner: Hark · P1 (founder, 2026-12-05)
  - What: founder add-on: make the in-sim tools look studio-made and realistic, matching the HD car art. Generated unbranded HD art (Hark's built-in generator) as the material of the existing tool parts (meter housing, knob, jacks, probes; scan tool housing; power probe; tray icons); every live value, display text, hotspot and button stays HTML / SVG on top. Same HD pref (localStorage gdp-car-hd) and save-data rule as the car; vector stays fallback. Labelled illustrative.
  - Files: new public/sim-preview/hd-tools.css + hd-tools.js, img/hd/tools/, index.html (2 links), tests/test_hdtools.py.
  - Acceptance: REMOVE NOTHING; gold scanner-only; tools 287, pprobe 43, frc 65, gameux, adaptive etc. pass; tap targets >= 44/46 px; 0 console errors; iPad portrait / landscape no overlap; page weight before / after; before / after shots in human-review/hdtools/.
  - Depends on: HD-3D-01
  - Notes: 2026-12-05 Hark. hd-tools.css / hd-tools.js / img/hd/tools (14 webp, about 145 KB). Multimeter holster + photo knob (rotates with the dial) + jacks + probes; scan tool housing with gold trim; power probe photo; tray photos. Readings / buttons / hotspots unchanged HTML on top; same HD toggle and save-data rule; vector fallback. tests/test_hdtools.py 67/67; full suite pass. iPad page weight 2.10 -> 2.26 MB. Shots in /workspace/work/human-review/hdtools/. Not done: fuse box overlay art (still vector).

- [x] **CAR-CLARITY-01 · Car view clarity: crisp zoom, declutter, collapsible panels** · Status: done · Owner: Hark · P0 (founder, 2026-12-05)
  - What: founder on iPad: car view is blurry when zoomed and everything feels jumbled; wants to minimize / collapse things. (1) Zoom stays sharp: hi-res HD sources (2x/3x) and/or auto-swap to the vector layer past a zoom threshold; labels, hotspots, symptoms stay vector / HTML. (2) Declutter: fewer overlapping labels / dots / overlays; fix dash dots off the painted parts, exhaust / driveline / tank showing through the HD cabin, faint fake lettering on the I4 block. (3) Every panel / overlay around the car gets a collapse control (>= 46 px), state remembered per session, plus one-tap "Clear view". REMOVE NOTHING (collapse only).
  - Files: public/sim-preview/ (new car-clarity.css / car-clarity.js + small hooks), img/hd/, tests/test_carclarity.py.
  - Acceptance: zoom swap + collapse tests; engine / car data untouched; full suite passes; page weight before / after (iPad portrait); before / after shots in human-review/carclarity/; one CF preview at the end.
  - Depends on: HD-3D-01, HD-TOOLS-01
  - Notes: 2026-12-06 Hark. Crisp camera commit + HD->vector swap past the art's resolution (no real 2x art exists); dots fixed size + merged when crowded, labels hide zoomed, HD under-floor clip, HD dash rail, I4 lettering masked; 46 px minimize on 8 regions + legend details, Clear view, session memory. tests/test_carclarity.py 128/128; full suite pass. iPad weight 2.29 -> 2.32 MB. Shots human-review/carclarity/. CF preview: see CHANGELOG.

- [x] **OWNER-LINK-01 · Owner portal link (owners only, client-side visibility)** · Status: done · Owner: Hark · P1 (founder, 2026-12-06)
  - What: the founder's separate owner portal (built elsewhere, same domain family automedic.autos) gets a pathway from the lesson site and the Shop Bay: `public/owner-config.js` (OWNER_PORTAL_URL, default relative `/portal/` placeholder; OWNER_EMAILS) and an "Owner portal" link in the account / profile area, shown only when the Firebase-signed-in user's email is in OWNER_EMAILS. Client-side visibility only: real access control must live on the portal.
  - Acceptance: relative link by default; >= 46 px target; 0 console errors; Firebase sign-in unchanged; test added.
  - Notes: 2026-12-06 Hark. Config moved to ONE file public/owner-config.js (future-owner empty slot); owner-link.js; OWNER-PORTAL.md for the portal builder. tests/test_owner.py 47/47.

- [x] **TOUCH-PAN-01 · Car view owns touch: drag pans, pinch zooms (iPad)** · Status: done · Owner: Hark · P0 (founder, 2026-12-06)
  - What: founder on iPad Safari: one-finger drag in the car view scrolls the page instead of moving the car, so parts (e.g. the alternator) can't be reached, even in Clear view. The car stage must own its gestures: pointer events + touch-action none on the stage; one-finger drag pans, two-finger pinch zooms around the pinch centre, double-tap zooms in / out, taps on hotspots still work (tap vs drag threshold); pan clamped; 46 px recenter / fit button; page still scrollable outside the car (phones: scroll margin / handle); no iOS bounce / page zoom while gesturing. Mouse drag + wheel / trackpad zoom on desktop. Keep crisp zoom swap and collapse. REMOVE NOTHING.
  - Files: public/sim-preview/ (new touch-pan.js / touch-pan.css + small hooks), tests/test_touchpan.py, scripts/test-all.sh.
  - Acceptance: Playwright touch tests (drag pans car not page, pinch zoom, tap hotspot after pan, alternator + every hotspot reachable at max zoom on iPad portrait / landscape, phone, desktop); full suite passes; 0 console errors; one CF preview at the end.
  - Depends on: CAR-CLARITY-01
  - Notes: 2026-12-06 Hark. touch-pan.js/css + car-stage.js live/settle hooks: drag pans, pinch zooms around its centre, double-tap, 46 px recenter, clamp, max 6x, iOS gesture/bounce blocked on the stage only, grip strip + max height on touch screens, mouse drag + wheel / ctrl-wheel. tests/test_touchpan.py (also SECTION-FOCUS-01). No momentum.

- [x] **SECTION-FOCUS-01 · Section view switch: Car | Wiring | Tools | Both** · Status: done · Owner: Hark · P0 (founder, 2026-12-06)
  - What: founder wants to minimize whole sections: view ONLY the wiring diagram (car hidden) or ONLY the car (wiring hidden) and swap. A 46 px segmented control collapses whole sections and gives the chosen one the full width / height; choice remembered per session; the wiring diagram gets the same touch pan / pinch / recenter as the car and stays crisp zoomed. Keep Clear view and per-panel minimize. REMOVE NOTHING.
  - Files: public/sim-preview/ (new section-focus.js / .css), diagram-tools.js (small), tests/test_touchpan.py.
  - Depends on: TOUCH-PAN-01, CAR-CLARITY-01
  - Notes: 2026-12-06 Hark. section-focus.js/css: Car | Wiring | Tools | Both (46 px radios), full width / height for the chosen section, session memory gdp-sf, tool-pick rules; wiring sheet touch parity + crisp. Clear view + minimize kept. tests/test_touchpan.py.

- [x] **TOOL-SHAPE-01 · Real tool silhouettes (not rectangles)** · Status: done · Owner: Hark · P0 (founder, 2026-12-06)
  - What: founder: tools look square and unnatural. Scan tool = handheld with molded side grips, rounded bumpers, screen up top, keys below, cable port on top (gold trim, scanner only, no brands); multimeter = rounded rubber holster, tapered corners, rotary dial, jacks at bottom, probe leads; power probe = long wand with tip and clip lead; test light = pick-style handle with wire and clip; wrench / others their real shapes. SVG / CSS clip-path or mask around the existing art + shaped shadows; readouts / buttons stay HTML and aligned; tray icons use the same silhouettes. Tap targets >= 46 px; 0 console errors; REMOVE NOTHING.
  - Files: public/sim-preview/ (new tool-shape.css / tool-shape.js), tests/test_toolshape.py, human-review/toolshape/ before / after.
  - Depends on: HD-TOOLS-01
  - Notes: 2026-12-06 Hark. tool-shape.js/css: SVG clip paths + shaped shadows (meter holster + leads, scan handheld + grips + port, probe wand + plate, test light pick, wiring / repair plates), tray silhouettes. tests/test_toolshape.py. Shots human-review/toolshape/.

- [x] **TOOL-NAMES-01 · No trademarked names; invented Gidipea tool names** · Status: done · Owner: Hark · P0 (founder, 2026-12-06)
  - What: remove brand names (Power Probe, Fluke, Snap-on, Autel, Bosch ...) from everything players see; Power Probe -> Circuit Probe; Gidipea <name> <XX-n> names on tool labels + tool bar tooltips; web sanity check; test that fails on brand names in user-facing strings.
  - Notes: 2026-12-06 Hark. Names: Pulse DV-7, GildScan GS-9, TipRunner CP-4, GlowPick TL-1, LoomMap WD-3, WrenchHive RK-2 (founder let us choose, 2026-12-06; was placeholder Repair Kit RK-2). Collisions + replacements in CHANGELOG. Lessons reworded; brand-filter.js for frozen engine / data text; one YouTube title kept verbatim (founder decision). tests/test_toolshape.py.

- [x] **HOTSPOT-FIX-01 · BUG: hotspots drift off their parts when zoomed; job build vs fault** · Status: done (branch role/ux) · Owner: Hark · P0 (founder, 2026-12-06 22:49 ET)
  - What: founder on iPad: zoomed in, the alternator hotspot sat off the alternator; a cylinder-6 injector job while the build picker said inline-4, with no injector 6 to test.
  - Notes: 2026-12-06 Hark. Root causes + fix in CHANGELOG. car-stage.js spot() / respot() (dot follows the art on screen: HD sprite spots for I4 injectors + generator and the V8 sprite), ghost parts from other builds removed from the car (sim.js partList uses the engine's connPresent), module connectors (ECM-A/B/C ...) and fuse boxes get hotspots, founder build picker follows the job and refuses a fault from another build. tests/test_hotspots.py (port 8851).

- [x] **UX-INSPECT-02 · Inspection UX overhaul: version A (refined) + version B (guided route)** · Status: done (branch role/ux, preview only) · Owner: Hark · P0 (founder, 2026-12-06 22:49 ET)
  - Notes: 2026-12-07 Hark. ux-inspect.js/css: A = labelled 46 px part chips once zoomed + ONE inspection sheet (listed checks, Do the test, pins volts-to-ground, result = readout value); B (?ux=b) = guided route rail (Next point zooms + opens the sheet); ?ux=off = old behaviour; founder switch. Phone follow-ups: HUD fits one row at 360-430 px ("?" no longer wraps); phone landscape sheet is a right side card so the car + Recenter stay uncovered. tests/test_uxinspect.py (port 8853).
- [x] **CAR-PAINT-01 · Car paint picker** · Status: done (branch role/ux, preview only) · Owner: Hark · P1 (founder, 2026-12-06 22:49 ET)
  - Notes: 2026-12-07 Hark. car-paint.js/css: 7 swatches, Go Mango default unchanged; HD art recolour filter + vector gradient; saved in GDPPrefs (synced by gdp-sync, newest wins). tests/test_carpaint.py, sync-merge.
- [x] **THEMES-01 · Three site themes to choose from (+ vector logo per theme)** · Status: done (branch role/ux, preview only) · Owner: Hark · P1 (founder, 2026-12-06 22:49 ET)
  - Notes: 2026-12-07 Hark. html[data-gdp-theme] 1 Garage (default) / 2 Steel / 3 Field via ?theme=1|2|3 + founder tools switch, saved in GDPPrefs; self-hosted OFL fonts (2 families per theme); wiring-tool purple -> blueprint blue; vector wordmark per theme (gidipea-logo-t1/t2/t3.svg; the PNG is untouched). tests/test_themes.py (port 8857). Founder picks the theme.

- [ ] **ANI-01 · Animation pass** · Status: todo · Owner: · P2
  - What: leads clipping on, meter readout settling, scanner booting, fuse pulling, car camera moves. Purposeful and short.
  - Files: sim.css, sim.js, plus the files of SCN-01 / DMM-01 / FUS-01 / CAR-01.
  - Acceptance: all honour `prefers-reduced-motion`; 0 console errors; no test regressions.
  - Depends on: SCN-01, DMM-01, FUS-01, CAR-01 (do each tool's animation inside its own task where possible)

## Ferrari critique follow-ups (FRC, 2026-12-05)

From human-review/FERRARI-CRITIQUE.md (master-technician play-through). Each item is one task; claim it as usual.

- [x] **FRC-01 · Scoring: scanning first is never an extra check; scanner status bar logs no phantom check** · Status: done · Owner: Hark · P0
  - What: the scan tool status bar reads DLC volts via S.probe(), which logs a check at job start; score() counts SCAN as wasted when the path lacks it. Drop the status-bar entry from the log; score the student order without SCAN (design choice, labelled).
  - Files: public/sim-preview/sim.js (dlcVolts, finish)
  - Acceptance: fresh job + SCAN + exact path = 0 extra checks; engine unchanged; test in tests/test_frc.py
  - Notes: 2026-12-05 Hark. dlcVolts() no longer logs; finish() scores without SCAN unless on the path (design). tests/test_frc.py score 7/7. Not deployed.
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [x] **FRC-02 · Readout window must not cover the tools in use** · Status: done · Owner: Hark · P0
  - What: floating readout becomes a slim one-row strip (label, digits >= 28 px, unit, pill, Hide 46 px), about 64 px tall; docked mode in the fuse box unchanged.
  - Files: public/sim-preview/sim.css (.ro*), readout.js only if needed
  - Acceptance: UI-READ checks still pass; strip height <= 80 px at 375/820/1280; no overflow
  - Notes: 2026-12-05 Hark. Floating readout = one-row strip (~65-70 px) in sim.css; docked fuse-box layout unchanged. test_frc strip 15/15, tools read 96/96. Not deployed.
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [x] **FRC-03 · Phone HUD: clock wraps, streak collides with level badge** · Status: done · Owner: Hark · P1
  - What: keep "0.0 h" on one line, give the streak its own gap at 375 px.
  - Files: public/sim-preview/sim.css (HUD)
  - Acceptance: at 375 the clock value is one line; streak box does not overlap #lvl-num; no overflow
  - Notes: 2026-12-05 Hark. sim.css FRC-03 block: level block / streak / clock flex:none + nowrap on phones. test_frc hud 12/12. Not deployed.
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [x] **FRC-04 · Results title tells the truth** · Status: done · Owner: Hark · P1
  - What: "Perfect fix!" only for a clean job (right first time, no extra checks, no hints, at or under book); else "Fixed!". Stars and score unchanged.
  - Files: public/sim-preview/sim.js (finish)
  - Acceptance: test in tests/test_frc.py
  - Notes: 2026-12-05 Hark. finish(): Perfect fix! only for 3 stars + clean job; else Fixed!. test_frc title 3/3. Not deployed.
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [x] **FRC-05 · Verify the complaint** · Status: done · Owner: Hark · P0
  - What: "Verify the complaint" button on the ticket: reports what the tech observes from the engine symptoms(), logs to work notes, credited on the results card; free, not in the scored log (design).
  - Files: public/sim-preview/index.html (#ticket), sim.js, sim.css
  - Acceptance: button >= 46 px; observation text comes only from symptoms(); results show "Verified the complaint first"; tests
  - Notes: 2026-12-05 Hark. Ticket button + #tk-seen; verifyComplaint() from engine symptoms(); free, unscored (design); results credit. test_frc verify 19/19. Not deployed.
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [x] **FRC-06 · Car stage label "connector connector"** · Status: done · Owner: Hark · P2
  - What: do not append " connector" to part names that already end with it.
  - Files: public/sim-preview/sim.js (part title)
  - Acceptance: DLC label reads "Data link connector"; test
  - Notes: 2026-12-05 Hark. connWord() in sim.js. test_frc label 2/2. Not deployed.
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [x] **FRC-07 · Tool tray in the product palette** · Status: done · Owner: Hark · P1
  - What: off-white tiles, charcoal icons, Go Mango ring on the selected tool; the scan tile keeps the scanner gold. Replace the "5 distinct colours" test with a palette test.
  - Files: public/sim-preview/sim.css (.tool, .tic), tests/test_game.py overhaul
  - Acceptance: no teal/green/purple/red tiles; selected tool obvious; tap targets kept
  - Notes: 2026-12-05 Hark. Off-white tiles + charcoal icons, Go Mango selected ring, gold scan tile; panel accents ink/gold. test_game overhaul tray checks rewritten to the palette (43/43 iPad). Not deployed.
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [x] **FRC-08 · Torque corner bubble covers panel text** · Status: done · Owner: Hark · P2
  - What: reserve space at the bottom of the active panel so the corner pose never covers the explain text.
  - Files: public/sim-preview/sim.css
  - Acceptance: explain text of the scan panel not overlapped by #t-corner at 375/820/1280
  - Notes: 2026-12-05 Hark. corner(): slim chip above the readout strip; pose 96 px <= 900 px. test_frc corner 6/6. Not deployed.
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-09 · Verify the repair before the job closes** · Status: todo · Owner:  · P1
  - What: after a correct repair: clear codes, re-check the complaint from symptoms(), DRIVE + SCAN shows no code returns; small bonus/deduction (design value, labelled).
  - Files: public/sim-preview/sim.js (doRepair, finish), index.html, tests/test_game.py (loops press Verify)
  - Acceptance: all readings from the engine; every game loop updated; 0 console errors
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-10 · Prove the load side is not shorted before a new fuse** · Status: todo · Owner:  · P1
  - What: add FUSE:<id>/out to ground ohms (key off, fuse pulled) as the last step of T-FUSE-OPEN; sourced value or "not a dead short" labelled design. Engine task: claim ENG-01.
  - Files: vehicle/engine/fault-templates.json, gdp-fault-engine.js, sync-engine.sh
  - Acceptance: engine tests + validate pass; debrief text matches what was measured
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-11 · Require voltage drop on a slow-crank / cable job** · Status: todo · Owner:  · P2
  - What: make an Apprentice starting job require B+ and ground-side voltage drop at Crank before condemning starter or battery; cite the 0.2 to 0.3 V cable figure source.
  - Files: vehicle/engine/fault-templates.json, sim.js hints
  - Acceptance: sourced figure cited; engine tests pass
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-12 · Power Probe rocker: press and hold** · Status: todo · Owner:  · P2
  - What: power / ground apply while held (pointer and keyboard), 300 ms minimum; breaker and -10 penalty unchanged.
  - Files: public/sim-preview/sim.js (ppApply), sim.css, tests/test_pprobe.py
  - Acceptance: tests updated to press-and-hold; tap targets >= 46 px
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-13 · Fuse box: test light as the default tool** · Status: todo · Owner:  · P3
  - What: default fuse box mode = Test light, with a Torque hint on why; meter one tap away.
  - Files: public/sim-preview/fusebox.js, tests/test_tools.py fuse
  - Acceptance: tests pass (selectors only)
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-14 · Car stage: "Whole car" shows the whole car** · Status: todo · Owner:  · P2
  - What: home camera fits the plan view to the stage (letterbox) at every viewport.
  - Files: public/sim-preview/car-stage.js, sim.css
  - Acceptance: whole outline visible at 375/820/1280; zoom unchanged
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-15 · Wiring diagram opens zoomed to the part in play on phones** · Status: todo · Owner:  · P2
  - What: at <= 480 px open the sheet zoomed to the current test point / component; Fit one tap away; pinch-zoom.
  - Files: public/sim-preview/sim.js (diagram), sim.css
  - Acceptance: legible labels at 375; tests pass
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-16 · Multimeter details: beep switch, range annunciator, MIN/MAX key** · Status: todo · Owner:  · P3
  - What: beep as a labelled switch by the LCD; range annunciator only where the engine names it; MIN/MAX shown disabled with the reason (ENG-02).
  - Files: public/sim-preview/dmm.js, sim.css
  - Acceptance: no invented ranges; DMM tests pass
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-17 · "+5 XP" chip lands on the shop clock** · Status: todo · Owner:  · P3
  - What: launch XP chips from the reading and fade them below the HUD.
  - Files: public/sim-preview/sim.js (fx), sim.css
  - Acceptance: clock never covered
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-18 · Celebration sequencing on the results card** · Status: todo · Owner:  · P2
  - What: results card → level-up modal → toasts after it closes, about 400 ms apart; reduced motion keeps the order without animation.
  - Files: public/sim-preview/sim.js, public/gdp-player.js (toast queue)
  - Acceptance: no two overlays/toasts stacked at once
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-19 · Difficulty colours: no red Master card** · Status: todo · Owner:  · P3
  - What: level cards and RO badge in charcoal weights; Go Mango only on the selected card.
  - Files: public/sim-preview/sim.css (.lvl-card, .tk-lvl)
  - Acceptance: red only for out of spec
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [ ] **FRC-20 · Gold trophy in the level-up art (founder decision)** · Status: todo · Owner: founder · P3
  - What: gold appears outside the scanner in the Torque level-up pose; founder decides whether to keep it or repaint it in steel / Go Mango.
  - Files: public/sim-preview/img/torque-level-up*.webp
  - Acceptance: founder decision recorded
  - Depends on: none (see human-review/FERRARI-CRITIQUE.md)

- [x] **FRC-22 · Book time includes the opening scan** · Status: done · Owner: Hark · P0
  - What: follow-up to FRC-01 found in the after play-through. Book time was the solution path's cost plus 0.5 h, so on jobs whose path has no SCAN, the 0.2 h opening scan alone pushed a by-the-book tech over book ("plan your tests a bit tighter", −5). Book now adds 0.2 h for the scan when the path does not list it (design choice).
  - Files: public/sim-preview/sim.js (startJob job.book)
  - Acceptance: scan + exact path ends at or under book; jobs whose path includes SCAN unchanged.
  - Notes: 2026-12-05 Hark. tests/test_frc.py score 8/8, title 3/3. Not deployed.
  - Depends on: FRC-01

- [x] **FRC-21 · Test runner: refuse to run when a test port is already taken** · Status: done · Owner: Hark · P0
  - What: each browser test starts its own http.server on a fixed port (8766 game, 8773 review, 8781 frc, 8791 pprobe, 8793 tools). A server left over from a killed run keeps the port, the new server fails silently, and the tests read the OLD files. scripts/test-all.sh now checks the ports first and stops with a clear message.
  - Files: scripts/test-all.sh
  - Acceptance: test-all.sh exits 1 with the busy ports listed when one is held; runs normally otherwise.
  - Notes: 2026-12-05 Hark. Found while running the FRC suites (stale servers from earlier sessions on 8766 / 8773 / 8793 served the main checkout to a worktree run). Not deployed (scripts only).
  - Depends on: none

## Game layer (gdp-player.js)

- [x] **GAM-01 · Weekly challenges** · Status: done · Owner: Hark · P1
  - What: 3 weekly challenges (one learn, one Shop Bay, one wild), same set for everyone in a week, reset Monday 00:00 local time, bigger XP than daily (about 100-150) plus a weekly sweep bonus; shown with progress (for example 2 / 5) on Your garage (quest board area) and optionally the Shop Bay start screen.
  - Files: public/gdp-player.js (new WEEKLY list, `weekKey`, `weeklyTally`, `weekly()`, `weeklyHTML()`, award inside `check()`), public/index.html (garage block), sim.js (`renderHud` if shown in the Shop Bay).
  - Acceptance: computed only from logged events (no new store); claimed once per week; XP lands in the one shared rank; toasts on completion; tests for week rollover (fake dates).
  - Depends on: none
  - Notes: 2026-12-05 Hark. WEEKLY (9 in learn / bay / wild), one per group seeded by the local-Monday week key, tally from events only, claimedW[week] + 100 XP sweep, card on Your garage under the daily work orders. Not yet on the Shop Bay start screen (optional; GAM-03 nudge covers it). tests/test_weekly.js 13/13. Deploy 6b13e22381fd7c446265dbb3.

- [x] **GAM-02 · Badges with unlock pop-up** · Status: done · Owner: Hark · P1
  - What: earned achievements (first lesson, first quiz pass, perfect quiz, first fix, 5 / 25 fixes, three-star fix, no-hint fix, first Tech / Master fix, 3- and 7-day streaks, 5-fix streak, first quest proved, track complete, daily sweep, weekly sweep, rank reached). Shown on Your garage (earned + locked with "how to earn"), with an accessible unlock pop-up (one summary pop-up when several unlock at once, for example for existing players).
  - Files: public/gdp-player.js (BADGES list, `badges()`, `badgeCheck()` called from `check()`, pop-up UI), public/index.html (garage block), sim.js (call after a job; don't cover the results card awkwardly).
  - Acceptance: badges derive from existing stores so they are retroactive; store only the earned date (`gdp-player.badges`); pop-up is a dialog with focus on its button and Escape to close; no gold (gold is the scan tool's); emblem art is technical/industrial.
  - Depends on: GAM-01 for the weekly-sweep badge (others independent)
  - Notes: 2026-12-05 Hark. 18 badges derived from existing stores (retroactive), earned date only in gdp-player.badges, garage grid, one accessible summary pop-up (waits for level-up / results). tests/test_badges.js 17/17, review 80/80. Deploy 6b13e57803f999ec2d50b1e5.

- [x] **GAM-03 · "One more job" nudge** · Status: done · Owner: Hark · P1
  - What: a short nudge on the Shop Bay start screen and on the results card that names the nearest goal: an unfinished daily/weekly challenge one fix away, XP to the next level/rank, a badge one fix away, or keeping the fix streak alive.
  - Files: public/gdp-player.js (`nudge()`), sim.js (`renderHud`, `finish`), sim.css, index.html (#scr-bay, #win-card).
  - Acceptance: always truthful (computed from state), never more than one line + one button, tap target >= 44 px, sits next to the Next customer button.
  - Depends on: nicer after GAM-01 and GAM-02
  - Notes: 2026-12-05 Hark. gdp-player nudge() (daily → weekly → badge → streak → level, always from state), one NEXT GOAL line above Next customer on the bay screen and the results card. tests/test_nudge.js 7/7, game core 27/27. NOT DEPLOYED: Netlify production deploys paused (team out of credits for the billing cycle). Update 2026-12-05: hosting is moving to Cloudflare Pages and the founder froze all deploys; GAM-03 ships in work/gidipea-deploy-ferrari.zip when he lifts the freeze.

## Shop Bay content and engine

- [ ] **MASTER-MULTI-01 · Master faults with more than one cause** · Status: todo · Owner: · P2 (founder, 2026-12-06)
  - What: Master tier faults with more than one cause for the same condition (e.g. two faults combining); the student must find all of them before the job closes.

- [ ] **PWM-01 · PWM / duty-cycle diagnostics** · Status: todo · Owner: · P2 (founder, 2026-12-06)
  - What: PWM / duty-cycle diagnostics lessons + Shop Bay jobs (meter duty-cycle / Hz modes, PWM-controlled components). Every spec sourced; do not invent values.

- [ ] **SCOPE-01 · Gidipea oscilloscope tool + waveform jobs** · Status: todo · Owner: · P2 (founder, 2026-12-06)
  - What: design an invented-brand Gidipea oscilloscope tool (traditional handheld scope silhouette, live waveform canvas, V/div, time/div, trigger; no real brand names), plus waveform-based jobs (injector, ignition, CKP/CMP, PWM).
  - Depends on: TOOL-SHAPE-01, TOOL-NAMES-01; PWM-01 for the PWM jobs.

- [x] **MECH-TESTS-01 · Mech Bay: hands-on mechanical tests** · Status: done (branch role/mechtests, not merged; preview deploy only) · Owner: Hark (branch `role/mechtests`, worktree `../gidipea-mech`) · P2 (founder, 2026-12-07)
  - What: a Mech Bay (opened with `?mech=1`, like the Signal Bay's `?signal=1`) for hands-on tests the main fault engine does not model: smoke machine (EVAP / intake / exhaust ahead of the O2 sensor), cooling system pressure test + cap test, combustion leak (block) test, cylinder leak-down, charging system (rest / charging volts, voltage drop, ripple, amp clamp, belt), wobble and play (12-6 / 3-9, brake held, tie rods, ball joint, bearing, CV, links, mounts, pulleys). Invented Gidipea tool names only; every number sourced or labelled design / generated / 'per service info'.
  - Files: vehicle/engine/gdp-mech-engine.js + mech-jobs.json (served copies in public/sim-preview/), public/sim-preview/mech-bay.js/.css, tests/test_mech_engine.js, tests/test_mech_bay.py, docs/SOURCES-MECH.md.
  - Notes: 2026-12-08 Hark. 31 fault templates (smoke 8, cooling 6, block 3, charging 5, play 9) = 996 job instances over the 18 v1 configs (bank 2 jobs only on V engines, CV jobs only where the front wheels drive, mounts per layout). Invented tool names: Gidipea FogLine SM-3, BrimGauge CP-5, SniffTint BT-4, BreathLine LD-6, AmpHoop IC-3, LeverLine PB-2 (+ Pulse DV-7, GildScan GS-9). Sources MS1-MS10 + car data BAT-1/BAT-2/CHG-1/EVAP-3 (docs/SOURCES-MECH.md); no cap pressure / amp rating / joint play numbers invented ("per service info"). Tests: tests/test_mech_engine.js (node) + tests/test_mech_bay.py (port 8867) in test-all.sh; totals in CHANGELOG. Screenshots /workspace/work/human-review/mech/. Left: lesson-site quests for these tests, a cracked-head job, smart-charge generators, gamepad mapping (GDPMechBay.shake is ready), merge with role/ux / role/pwm.

- [ ] **JOB-01 · Drivetrain Shop Bay jobs (ABS wheel-speed sensor)** · Status: todo · Owner: · P2
  - What: Shop Bay jobs so the Drivetrain lesson quests (GDP-DRV-101..103) get a "Prove it" step. Most realistic first job: an ABS wheel-speed sensor circuit fault (car data already has WSS-LF/RF/LR/RR components, BRK circuits, and the sourced WSS-1 expected values).
  - Files: vehicle/gen_car.py (test points for BRK), vehicle/engine/fault-templates.json and gdp-fault-engine.js (template + monitor + codes), vehicle/gen_svg.py (BRK sheet, see SVG-03), then scripts/sync-engine.sh; public/gdp-player.js (PRACTICE entries for GDP-DRV-*); sim.js (system names).
  - Acceptance: only sourced specs (WSS-1 and cited sources) or values labelled design; DTCs only from data/obdex (no maker-specific codes invented); `node vehicle/engine/test.js` and `python3 vehicle/validate.py` pass; check-sync OK; the DRV quests show 3 steps and can be completed.
  - Depends on: ENG-01 (engine lock), SVG-03
  - Notes: 2026-12-05 Hark (scoping only, not started). DTCs available in data/obdex: C0031 LF WSS, C0032 LF WSS supply, C0034 RF WSS, C0035 RF supply, and the rest of C0030-C003B (tone wheels / rear sensors). Car data: WSS-LF/RF/LR/RR on BRK, expected value WSS-1 [S37][S38][S41] = active 2-wire 7 mA low / 14 mA high (error < 3.9 mA), passive example >= 0.8 V AC at ~5 mph; gen_car.py says sensor type (active vs passive) is not chosen yet, so choose active first (it has the sourced current thresholds) and label that a design choice. Engine has no current (A) readings yet (ENG-02), so a first job should be judged with what the engine can do (open / short / supply volts), no invented mA readings. Needs the BRK sheet (SVG-03) for the Prove-it step.

- [ ] **JOB-02 · EV / hybrid Shop Bay jobs** · Status: todo · Owner: · P2
  - What: jobs for GDP-EVH-101..104 (for example a loss-of-isolation fault judged against the sourced HV-5 threshold, or a 12 V-side contactor/interlock feed fault). HV configs are currently future stubs. Safety first: the game must enforce the de-energize / prove-dead procedure before any HV measurement, and keep every HV safety note.
  - Files: as JOB-01 plus the HV configs in gen_car.py.
  - Acceptance: as JOB-01; HV values only from HV-1..HV-5 sources (HV-4 pack voltages are design values and must be labelled so).
  - Depends on: ENG-01, SVG-05
  - Note (2026-12-05, FRC-06): sim.js showPart() on the HV connector stubs (HV-CONT, HV-MOTOR, HV-CPORT, HV-ACCOMP, HV-HTR) draws a connector face with NaN height (console errors). Not reachable in the UI today; fix when HV jobs land.

- [ ] **ENG-01 · Engine lock / single editor** · Status: todo (standing) · Owner: · P2
  - What: only one agent changes vehicle/engine/ at a time. Claim this task while you do; release it when tests pass and copies are synced.

- [ ] **ENG-02 · Amps and AC volts from the engine** · Status: todo · Owner: · P3
  - What: engine support for current (amp clamp / inline) and AC voltage readings so the DMM's A and V AC positions can show real values. Only sourced or physics-derived numbers.
  - Files: vehicle/engine/gdp-fault-engine.js, test.js. Depends on: ENG-01.

- [ ] **SPEC-01 · Unsourced signal specs** · Status: todo · Owner: · P2
  - What: close the remaining unsourced or generated values: CAN pin voltages and other sensor signal pins that still return "TBD-unsourced", high-resistance voltage drops that are generated numbers, scope waveforms for pulsed drivers, MAP / fuel-trim / ECT effects of vacuum leak, misfire and dead fan, lamp-outage B-codes (maker-specific). See vehicle/engine/README.md "gaps".
  - Files: vehicle/SOURCED-SPECS-*.md (add sources), vehicle/gen_car.py (expected_values), engine.
  - Acceptance: each new number has a cited source in `sources` with URL; validate.py PASS; engine tests pass.

- [ ] **SVG-01 · Wiring sheet: lighting** · Status: todo · Owner: · P2 · Files: vehicle/gen_svg.py → public/sim-preview/svg/ · Acceptance: 0 label overlaps (gen_svg's check), clickable test points (g.tp with data-tp), all 18 v1 configs render.
- [ ] **SVG-02 · Wiring sheet: body / BCM** · Status: todo · Owner: · P2 · same files and acceptance as SVG-01
- [ ] **SVG-03 · Wiring sheet: brakes / ABS** · Status: todo · Owner: · P2 · same; needed by JOB-01
- [ ] **SVG-04 · Wiring sheet: SRS (restraints)** · Status: todo · Owner: · P3 · same; must carry SRS safety notes (no probing airbag circuits with a test light/Power Probe)
- [ ] **SVG-05 · Wiring sheet: high voltage** · Status: todo · Owner: · P2 · same; needed by JOB-02; orange HV cabling per HV-3
- [ ] **SVG-06 · Wiring sheets: steering and driveline** · Status: todo · Owner: · P3 · same

## Site and platform

- [x] **SIGNIN-SYNC-01 · Sign in on Shop Bay + iPad header, progress saved to the account** · Status: done (branch role/sync, not merged; preview only) · Owner: Hark (branch role/sync) · P0 (founder, 2026-12-06 05:27 ET)
  - What: visible Sign in button in the lesson-site header at tablet widths (601-1199, not only in the drawer); compact Sign in / account chip in the Shop Bay HUD (same Firebase Google popup); shared public/gdp-sync.js that merges local progress with Firestore users/{uid} on sign-in (never lose progress), keeps localStorage as the offline cache, debounced writes; guests unchanged; silent local fallback.
  - Files: public/index.html, public/gdp-sync.js (new), public/sim-preview/index.html, public/sim-preview/signin.css + signin.js (new), tests/test_sync.py + tests/test_sync_merge.js (new).
  - Acceptance: header button visible at 768/1024 (>= 46 px), drawer one kept; Shop Bay chip present; merge unit test passes in node; 0 console errors; all suites pass.
  - Depends on: Firestore (default) database + rules (users/{uid} only) created by the founder side.
  - Notes: 2026-12-06 Hark. Header Sign in from 601 px (46 px), Shop Bay HUD chip (signin.js/.css, Firebase lazy), public/gdp-sync.js merge + Firestore users/{uid}, docs/firestore.rules. Tests: sync-merge 30/30, sync 91/91, full set green (CHANGELOG). Preview deploy 7d51559f-5732-4d56-85a4-598ca63e233a (branch preview). Real Firestore round-trip still to verify on an authorized domain.

- [ ] **SYNC-01 · Cross-device progress (Firestore)** · Status: in progress (code done via SIGNIN-SYNC-01 on role/sync; left open until verified live on an authorized domain + rules reviewed) · Owner: Hark (branch role/sync) · P2
  - What: signed-in Google users keep lessons progress, `gdp-player` and `gdp-sim-xp` across devices via Firestore (free Spark plan), guests stay on localStorage, with a merge on first sign-in (never lose local progress).
  - Files: public/index.html (sign-in block), new public/gdp-sync.js, sim-preview/index.html (load it), Firestore security rules (per-user documents only).
  - Acceptance: works on gidipea.netlify.app; offline-safe; security rules reviewed; no secrets in the repo.
  - Depends on: none (needs founder access to the Firebase console)

- [ ] **DOM-01 · Domain move (gidipea.netlify.app → own domain)** · Status: todo · Owner: founder · P2
  - Checklist: links are already relative; add the new domain (and www) to Firebase Authorized domains before switching; Cloudflare Pages custom domain + HTTPS (Netlify is the backup host); optional 301 from netlify.app after sign-in works; add canonical + Open Graph tags with the new absolute domain at move time; decide whether /sim-preview/ stays noindex (_headers); localStorage progress is per origin, so plan SYNC-01 or a one-time export/import link first; YouTube embeds use location.origin (no change).

- [ ] **UI-01 · Gold-only-for-scan-tool consistency** · Status: todo · Owner: · P3
  - What: audit sim.css for yellow/gold outside the scan tool (Power Probe `--c-pprobe`, tip marker `#FFC531`) and move them to the palette. Covered by PP-02 for the probe.

- [ ] **LEG-01 · Legal pages** · Status: todo · Owner: founder · P2 · terms, privacy, disclaimer ("educational only, follow the manufacturer's procedures and specs").
- [ ] **COM-01 · Community view** · Status: todo · Owner: · P3 · threads, filters, ask/share, thread detail with accepted answer (placeholder view exists in index.html, data-view="community").
- [ ] **PRJ-01 · Projects view** · Status: todo · Owner: · P3 · placeholder exists (data-view="projects").
- [ ] **LES-01 · Lesson depth expansion** · Status: todo · Owner: · P2 · split each module into several deep lessons; curriculum stays data-driven in gidipea-lessons.js. Every fact cited.
- [ ] **ILL-01 · Illustration overhaul** · Status: todo · Owner: · P2 · technical-illustration-grade diagrams per lesson (FND-101 first), 2x PNG review, no label overlaps.

## Content (worksheets, shop-floor lessons)

- [x] **CONTENT-01 · Edition 3 worksheets as site downloads** · Status: done (branch role/content, not merged, not deployed) · Owner: Hark (branch role/content) · P1 (founder, 2026-12-06)
  - What: the founder's Edition 3 worksheet pack (19 fillable A4 PDFs + 3 bundles) served as files under `public/worksheets/`: a Worksheets / Shop Forms page (thumbnail, title, one-line use, download link, README usage + limitations note) and a "Shop forms for this lesson" block on each relevant lesson. Relative links; PDFs as files, never inlined. Logo space stays blank (no logo supplied).
  - Notes (2026-12-06): shipped `public/worksheets/` (19 PDFs + 3 bundles + thumbnails + README/ATTRIBUTIONS), Shop forms page, `gdp-forms.js` lesson blocks on all 26 lessons, library link card. tests/test_content.py.
  - Acceptance: every PDF link resolves; thumbnails lazy-load; lesson blocks map to the right sheets (brake/tire sheet on brake lessons, safety check on FND-101); tests in `tests/test_content.py`; full suite passes.
- [x] **CONTENT-02 · Shop-floor diagnostic lessons ("what you see -> what to check -> why")** · Status: done (branch role/content, not merged, not deployed) · Owner: Hark (branch role/content) · P1 (founder, 2026-12-06)
  - What: gap audit of the 20 lessons, then ~6 new lessons in the existing format (Read / Slides / Watch / quiz): tire wear, brake pad wear, wheel play 12-6 / 3-9, steering & suspension noise, fluid leak ID, belts & hoses. Watch = silent animated slides with captions (no TTS, no YouTube). Each lesson: animated SVG diagrams, quiz, printable Job Cue Card, link to the matching Edition 3 worksheet. Cue-card PDFs in the worksheet style.
  - Notes (2026-12-06): gap audit `docs/CONTENT-GAP-AUDIT.md`; GDP-SHOP-101..106 (tire wear, brake pad wear, wheel play 12-6/3-9, steering & suspension noise, fluid leak ID, belts & hoses) from `tools/content/build_shop_lessons.py`; silent animated Watch `gdp-watch.js`; cue cards HTML + PDF (`tools/content/build_cue_cards.py`). Founder brand rule (2026-12-06) applied and test-guarded for the new content. Next candidates in the audit: vibration by speed, cooling/overheating, warning-lamp triage, exhaust leaks.
  - Acceptance: no invented specs (likely causes are possibilities to verify; "verify with OEM procedure/spec"; a wear pattern alone does not prove a failed part); nothing removed from existing lessons; tap targets >= 46 px; 0 console errors; tests added; full suite passes.

## Deferred / founder-only

- [ ] **TTS-01 · Narration voice quality** · Status: deferred · Owner: founder · Do not work on TTS or narration voice until the founder reopens it.
- [ ] **VID-01 · Lesson videos and YouTube** · Status: founder-only · Do not change video visibility or anything on YouTube. Video data for the Watch tab lives in public/gidipea-videos.js.
