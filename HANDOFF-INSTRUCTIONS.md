# Gidipea handoff instructions

Step-by-step notes for every open task in TEAM-CHECKLIST.md (same IDs). Paths are relative to the source root.
Before starting: read AGENTS.md, claim the task in TEAM-CHECKLIST.md, and run `scripts/test-all.sh` once so you know the baseline is green.

## Hosting and deploys (read first, 2026-12-05)

- **Deploy freeze:** the founder has paused ALL deploys (Cloudflare Pages and Netlify) until he says he is ready. Commit, test (`scripts/test-all.sh --full`), and build zips only.
- **Hosting is moving to Cloudflare Pages**, project `gidipea`, by direct upload of the contents of `public/` (dashboard: Workers & Pages, gidipea, Create deployment; or `npx wrangler pages deploy public --project-name=gidipea`). Netlify (site `gidipea`) is kept as the backup host. Full steps are in AGENTS.md, "How to deploy".
- Before Pages goes live, the founder adds its domain (the project's `*.pages.dev` address and any custom domain) to Firebase Authentication, Authorized domains, or Google sign-in fails there.
- `public/_headers` uses the same format on Pages and Netlify; no change needed.

## UI-IPAD / CAR-02 / DIA-01 · Adaptive layout, car taps, diagram tools (DONE 2026-12-05; notes for the next agent)
- Layouts are keyed on `body[data-lay]` (phone, tabletP, tabletL, desk), set by `public/sim-preview/adaptive.js` from media queries. All layout CSS is in `adaptive.css` (overrides only, loaded after sim.css). To change a layout, edit that file, not sim.css.
- adaptive.js MOVES `#car-stage` between columns (desk: its own `.col-car`; tabletL: top of `.col-left`; phone / tabletP: before `#panel-host`) and docks the readout window in `#ro-dock` on desk / tabletL. Select elements by id, never by column.
- Collapsed text (REMOVE NOTHING): ticket "Details" (`.ticket.tk-min`), Torque bubble 2-3 line clamp (tap to read all), meter "Spec & notes" (`#dmm-more`), `<details class="ad-more">` around the scan / Power Probe (safety) / diagram explanations, locked badges in the garage (`details.gp-more`). Tests that read this text still find it in the DOM.
- No page jumps: use `nearView(el)` (scroll only as far as needed, below the sticky HUD / car) and `holdPlace(el)` (keep an element where it is while content changes; iOS Safari has no scroll anchoring). Never `window.scrollTo(0, …)` for a tap.
- Car taps: `GDPCarStage.setParts(ids, fn)`; a crowded spot zooms first (2.4x, then 3.8x), the next tap picks. `pickFromCar()` in sim.js opens the part on the meter (or Power Probe if in hand); PDC-U / PDC-I open the fuse box.
- Diagram: `diagram-tools.js` owns pointer handling on `#sheet-wrap` (touch-action:none; one finger pans the sheet then the page, two fingers pinch). Wire facts come from `E.cm(cfg).circuits[id]` (colour, function) only. Pen marks are per sheet, in memory, study aid only.
- Test: `python3 tests/test_adaptive.py` (port 8799, in the default test-all run).

## Started but not finished

As of 2026-12-05 (after the FRC fixes): nothing is half-built in code. PP-02 is still `in progress` for its illustrated-body part (see PP-02 below). GAM-03 and FRC-01..08 / FRC-21 are committed and tested but NOT deployed (deploy freeze). The tested upload zip is `work/gidipea-deploy-ferrari.zip` (outside the source root). The live site is still Netlify deploy `6b13eb216179bde2d5fd3027` (PP-02). Open FRC tasks (FRC-09..20) come from `human-review/FERRARI-CRITIQUE.md`; their what / files / acceptance lines in TEAM-CHECKLIST.md are the step notes.

## Orientation for the Shop Bay code (read before any SB task)

- `public/sim-preview/sim.js` is one IIFE. Sections start with `// ----------------------------------------------------------------`. Key state: `S` (current engine Scenario), `E` (engine), `job` (current job), `st` (UI state: `st.key` key position, `st.tool`, `st.part`, `st.pb` meter leads `{red, black, mode}`, `st.pp.tip` Power Probe tip, `st.unplugged`), `prof` (Shop Bay profile).
- Tools live in panels `#p-meter`, `#p-scan`, `#p-diagram`, `#p-pprobe`, `#p-repair` in `sim-preview/index.html`; the tray buttons are `#t-meter` etc.; `setTool(t)` switches.
- Every action that costs shop time calls `addHours(h)` and `note(html, h)` (work notes) and usually `job.tests++`. Keep that, scoring depends on it.
- Engine API (see `vehicle/engine/README.md`): `S.measure(tp, condition, opts)`, `S.resolveProbe(red, black, mode)`, `S.probe(red, black, 'V'|'R', condition, {unplug})`, `S.powerProbe(point, 'power'|'ground', condition, opts)`, `S.scanCodes()`, `S.freezeFrame()`, `S.clearCodes()`, `S.drive(cycles)`, `S.repair(...)`, `S.score()`, `S.reveal()`. Conditions: `key_off`, `KOEO`, `KOER`, `cranking`, `load_test`.
- Point names: connector pins `C123/4`, `BAT/POS`, `BAT/NEG`, `CHASSIS`, fuse sides `F10:in` / `F10:out`, test points `TP-...`, `FUSE:F10/in`, `R:<component>`, `PIN:a~b`, `CONT:...`, `GND:...`, `RELAY:K01`.
- Every reading carries a basis tag (sourced / derived / physics / design / generated / TBD-unsourced) and source URLs. Show what the engine gives; never fill a gap with a made-up number. When the engine says a level is not sourced, show "----" and its note.
- Tests drive the game through `window.__sim` (see the bottom of sim.js) and stable element IDs. If you rename an ID, update `tests/test_game.py` in the same change and keep each check's intent.
- Reduced motion: sim.js has `RM` (matchMedia prefers-reduced-motion). Use it for every new animation.
- Mobile layout: the tool tray is fixed at the bottom (`--tray-h`); panels scroll in `#panel-host`. Test at 375x812 with touch.

---

## PP-01 · BUG: Power Probe can't read voltage (DONE 2026-12-05, deploy 6b13d692a271b9fb761ad589; notes kept for reference)

Root cause: the Power Probe panel only has the rocker (apply +12 V or ground). When the tip touches a point (`placePoint(pt, true)`), it just stores `st.pp.tip` and prints "Press + Power or − Ground". It never reads the point. The engine already supports the reading: `S.probe(pt, 'BAT/NEG', 'V', st.key, opts)` returns volts. A node check on config GDP-I4P-FWD-AT: Battery + reads 12.6 V, chassis about 0.0 V, fuse `F10:in`/`F10:out` 12.6 V with key on; about 75% of pins return a number, and the rest return an honest note ("signal circuit: the live level depends on sensor/transceiver output that is not sourced yet", "safety rule"), which must be shown as-is.

Steps:
1. In `boardHTML(pp)` (Power Probe branch) add to the LCD area: a voltage readout element (for example `#pp-volts`) and two LEDs (`.pp-led.red`, `.pp-led.green`) with text labels for accessibility.
2. In `placePoint(pt, pp)` when `pp` is true: compute `opts.unplug` exactly like `ppApply` does, call `S.probe(pt, 'BAT/NEG', 'V', st.key, opts)`, then show `r.display` when `typeof r.value === 'number'`, else `----` plus `r.note`. LED logic: value >= about 1 V → red LED ("positive"); point is a ground (`CHASSIS`, `BAT/NEG`, or |value| < 0.1 V and the point's circuit is a ground circuit) → green LED; otherwise none ("open / floating"). Keep the thresholds labelled as game design in a code comment.
3. Re-read the tip voltage when the key position changes (`setKey`) and after a repair, if a tip is placed.
4. Reading the voltage should cost shop time like a meter test (`addHours(0.1)`, `job.tests++`, `note('Power Probe read: ...')`). Use the same cost as a meter reading; check `KIND_COST` in sim.js.
5. Leave `ppApply` (power/ground feed, breaker trip, damage warning and -10 points) as is, but after applying, show the applied state on the LCD as now.
6. Tests: add a `pprobe` part to `tests/test_game.py` (iPad + desktop): start a job, open the Power Probe, tip on Battery + (`.fx.pos`), expect a 12.x V reading and the red LED; tip on chassis → about 0.0 V and green; then press + Power on a load and expect the existing result text.
Verify: `scripts/test-all.sh --full`, plus a manual check at 375 px that the LCD, LEDs and rocker fit without overflow.

## SCN-01 · Realistic scan tool

Reference look (study screenshots of Topdon Phoenix, Thinkcar Thinktool, Autel MaxiSys): tablet frame, top status bar (VCI connection, battery voltage, time), breadcrumb ("Auto scan > Engine > Codes"), big tiles, system list rows with a coloured status chip and code count, DTC rows with code, description, status (current/pending/history) and a "Freeze frame" button, live-data list with checkboxes and a "Graph" mode showing 1-4 PIDs as line charts, bottom action bar (Clear codes, Report, Back).

Steps:
1. Put the new UI in a new file `public/sim-preview/scantool.js` (header comment!) that exports render functions used by sim.js, so sim.js only changes in the scan section (`renderScan`, `doScan`, `doClear`, `doDrive`, `readLive`). Load it in `sim-preview/index.html` before `sim.js`.
2. Screens: Boot (logo + progress, 1-2 s, instant with reduced motion) → Vehicle ID (config words from `buildWords(cfg)`, "Gidipea Reference Vehicle", no fake VIN unless clearly labelled as a training VIN) → Auto scan (sweep each module from `S.scanCodes().modules`: status OK / codes (n) / no communication) → module DTC list → freeze frame (`S.freezeFrame()`) → Live data (existing live PIDs from `liveEntries()`), with a Graph toggle that samples the PID over a short time (use the engine's value; if the engine returns a single steady value, draw it with the engine's seeded noise only if the engine provides it, otherwise a flat line. Don't invent waveforms).
3. Keep the time costs (SCAN 0.2 h, CLEAR 0.1 h, DRIVE 0.3 h) and the work-note text.
4. Gold: the scan tool is the only gold element. Use a gold frame/accents (the product's gold scan-tool art is the reference) with charcoal screen and off-white text.
5. Keep the existing explanations (for example the "No freeze frame stored..." message) and the MIL indicator.
Verify: full game tests, screenshots at 375 / 820 / 1280, reduced-motion check.

## DMM-01 · Realistic multimeter

Steps:
1. Redraw the meter face (`#p-meter .dmm`): yellow-free charcoal/off-white body, LCD with annunciators (AUTO, DC/AC, units, HOLD), rotary dial with positions V DC, V AC, Ω, continuity (diode/beep icon), A (and OFF). Use SVG so it scales.
2. Dial interaction: tap a position or drag/rotate; arrow keys move it; each position is a 44 px target. Map V DC → mode `V`, Ω and continuity → mode `R` (current `st.pb.mode`). For continuity: beep when the engine's ohms reading is under a threshold. Label the threshold as design in the code and the help text unless you cite a meter manual (many meters beep somewhere under about 30-50 Ω; cite the one you use).
3. V AC and A: the engine has no AC-voltage or current readings for the DMM today. Show the dial position, but the LCD reads `----` with a clear note ("This training car doesn't model AC volts / amps on this circuit yet"). Do not invent numbers. ENG-02 adds real values later.
4. Readout settling: animate digits from the previous value to the new one over about 300 ms (instant with reduced motion). Show auto-range by switching units (mV/V, Ω/kΩ/MΩ) based on magnitude.
5. Leads: animate the RED/BLACK lead markers on the part face when placed (`faceSVG` markers `mk`).
6. Keep `showOnDmm` spec judging (In spec / Out of spec pills), the spec line with citations (`specLine`), and all notes.
Verify: game tests; the same readings as before for V DC and Ω on a fixed seed (compare before/after in the console).

## PP-02 · Realistic Power Probe look

After PP-01. Draw the probe body (tip, rocker, LCD, polarity LEDs, breaker reset), animate the tip touching. Replace `--c-pprobe:#EAB308` and the tip marker `#FFC531` in sim.js `faceSVG` with palette colours (charcoal + mango), since gold is reserved for the scan tool.

## FUS-01 · Interactive fuse boxes

Data you already have: `gidipea-car.json` → `fuses[]` (38: `id`, `box` = `PDC-U` under-hood or `PDC-I` interior, `rating_a`, `supply` BATT / IGN-RUN, `description`, `feeds`), `relays[]` (8, with `box`, terminals 30/87/85/86). sim.js already has `FUSECOL` (fuse colours by rating), `fuseWords`, `relayWords`, test points `FUSE:<id>/in`, `FUSE:<id>/out` (to chassis, key on) and `FUSE:<id>` (ohms across, key off), and the repair category for fuses/relays. Faults: templates `T-FUSE-OPEN` (fuse open, no short) and `T-FEED-SHORT-GND` (short blows the fuse).

Steps:
1. New file `public/sim-preview/fusebox.js`: render each box as SVG from the data: a grid of mini fuses (coloured by rating, labelled with id + amps), relays as cubes, a lid legend (id, amps, description). Lay out deterministically (sorted by id) so screenshots are stable.
2. Each fuse shows its two top test points (the slots on the top of a mini fuse). Tapping a test point with the meter active places a lead there (point names `F10:in` / `F10:out`) and reads via the existing `pbRead()` path; with the Power Probe active it places the tip (PP-01 reads it). Optional: a test light tool that lights when the point is live (derive from the same reading; label as such).
3. Pull / inspect: tapping a fuse offers "Pull and inspect". Animate the fuse sliding up (transform, 400 ms), then show it enlarged with its link drawn intact or broken. Intact vs blown must come from the engine state (an ohms reading `FUSE:<id>` with key off: open = blown), not a guess. Cost: same shop time as an ohms check; add a work note. Pulling removes the fuse from the circuit until reinstalled; if the engine has no "fuse removed" option, treat pull+inspect as a read-only inspection and reinstall automatically (note it in the code).
4. "Replace fuse" from the inspect view routes to the existing repair flow (`doRepair`) with the fuse preselected, so comebacks still happen when a short is still present.
5. Hook: add a "Fuse boxes" entry in the part picker and a button in the meter/probe boards; when CAR-01 exists, zoom to the box location.
6. Tests: start a known fuse job with the founder tools (`__sim.startJob(cfg, faultId, seed)`; find a T-FUSE-OPEN fault id with `E.faultsFor(cfg)`), open the fuse box, test the fuse's top points (one side 12 V, other 0 V), pull it (blown link visible), replace it, expect a win.

## CAR-01 · Visible car with zoom-to-test-point

1. Art: one side/top 2.5D car illustration as SVG layers (body shell semi-transparent, engine bay, battery, under-hood fuse box, interior fuse panel near the dash, starter, alternator, injectors/coils on the engine, sensors, modules: ECM, BCM, ABS, gateway, wheel speed sensors at each wheel). Technical-illustration quality, consistent line weights, palette colours. Store in `public/sim-preview/svg/car/`.
2. A location map (new `public/sim-preview/car-locations.js`): component/connector/module id → {x, y, zoom}. Fall back by system (for example all `FUE` parts → fuel rail area) so every part in `partList()` has a spot. Mark which locations are approximate.
3. Camera: a container with `transform: translate() scale()` and a CSS transition (<= 600 ms, ease-out; instant with reduced motion). Call `carStage.focus(id)` from `showPart`, `syncBoardTo` and `jumpToProbe`.
4. Layout: on phones the car is a short banner above the tool panel (no horizontal overflow); on iPad/desktop it can sit beside the ticket.
5. Performance: one SVG, transforms only, no per-frame JS.

## ANI-01 · Animation pass

Do each tool's animations inside its own task (SCN-01 boot, DMM-01 settling and leads, FUS-01 pull, CAR-01 camera). This task is the final consistency pass: timing tokens in sim.css (for example `--t-fast:150ms; --t-med:300ms; --t-slow:600ms`), reduced-motion audit, and no animation blocking input.

## GAM-01 · Weekly challenges (design notes, not built yet)

In `public/gdp-player.js`:
1. `weekKey(d)`: the local date of that week's Monday, `YYYY-MM-DD`.
2. `WEEKLY` list, each `{id, g: learn|bay|wild, xp, t, s, goal, val(x)}` with `val` returning progress from a week tally. Ideas: Five-car week (fix 5 jobs, 120 XP), Three lessons (study 3 different lessons, 100), Quiz run (pass 3 quizzes, 100), Three-star tech (one 3-star fix, needs `stars` in job events, which the Shop Bay already logs), Show up (active on 4 different days, 120), Master class (fix a Master job, 150), Clean sheet (3 fixes with no comeback, 100), Every system (fix jobs in 3 different systems, 120), Daily grinder (sweep the daily work orders on 2 days; read `store().claimed[day]` for `sweep`).
3. `weeklyTally(wk)`: like `tally()` but over events whose `d` falls in that week (+ distinct days, stars, systems).
4. `weekly()`: seeded pick of 3 (one per group) from the week key, like `challenges()`; return progress and claimed flags. Store claims in `store().claimedW[wk]`; award inside `check()`; add a weekly sweep bonus (about 100 XP).
5. `weeklyHTML()`: same visual language as `dailyHTML()` (`.gp-ch` cards) plus a progress bar and "Resets Monday".
6. index.html: in `garage()` add a card "This week's challenges" next to "Today's work orders".
7. Test with fake dates: `GDPPlayer` functions take an optional date; add a small node test or a Playwright check that sets `Date` via `page.add_init_script`.

## GAM-02 · Badges (design notes, not built yet)

1. `BADGES` list in gdp-player.js: `{id, t, s (how to earn), icon, ok(ctx)}` where `ctx` = `{S: state(), L: lessons(), ev: events, sim: sim()}`; compute best-ever day streak from the set of active days (not just the current streak).
2. `badges()` returns all with `earned` date from `store().badges[id]`; `badgeCheck()` stamps newly true ones and returns them; call it from `check()`.
3. First run for an existing player: several badges unlock at once; show one summary dialog ("You've earned 6 badges") instead of six pop-ups.
4. Pop-up: `role="dialog"`, `aria-modal`, focus the OK button, Escape closes, reduced-motion friendly; in the Shop Bay, show it after the results card's star animation, not on top of the level-up dialog (wait until `#ov-lvlup` is hidden).
5. Garage: a grid of emblems (SVG hexagon or plate, charcoal + mango when earned, dashed outline + "how to earn" when locked), count "7 / 18".

## GAM-03 · One-more-job nudge (design notes, not built yet)

`GDPPlayer.nudge(simXp)` returns the single best line + button label: priority (1) a daily/weekly bay challenge one fix away, (2) a badge one fix away, (3) XP to next level if a typical job (look at recent job XP in events) would get there, (4) keep the fix streak alive. Render it under `#b-next` on the bay screen (`renderHud`) and above `#w-next` on the results card (`finish`). Truthful only, one line, mango left border, button >= 44 px.

## JOB-01 · Drivetrain jobs (ABS wheel-speed sensor)

1. Claim ENG-01. Car data already has `WSS-LF/RF/LR/RR`, `MODULATOR` (ABS), 15 `BRK` circuits, and expected value `WSS-1` (active sensor 7 / 14 mA levels with sources; passive example coil 2000-2500 Ω, min 0.8 V AC at 5 mph). There are no BRK test points yet (30 test points, none in BRK).
2. In `vehicle/gen_car.py` add test points for one wheel's WSS circuit (supply/signal), then `python3 vehicle/gen_car.py && python3 vehicle/validate.py`.
3. In `vehicle/engine/fault-templates.json` add a template (for example WSS signal circuit open) with the monitor that sets a code. Use only codes present in `data/obdex/gidipea-dtc-en.json`. It does contain generic wheel-speed codes: C0031 Left Front Wheel Speed Sensor, C0032 LF ... Supply, C0034 / C0035 right front, C0037 / C0038 left rear, C003A / C003B right rear. Add the ones you use to `gdp-dtc-subset.json` with `node vehicle/engine/build-dtc-subset.js`. Which code a given fault sets (sensor vs supply) and the ABS lamp behaviour are monitor design choices; label them so.
4. Engine: the active-sensor current reading needs ENG-02-style current support or a resistance check (passive example). Start with the resistance/continuity path, which the engine already supports.
5. `node vehicle/engine/test.js`, `python3 vehicle/validate.py`, `scripts/sync-engine.sh`.
6. `public/gdp-player.js` PRACTICE: add `GDP-DRV-102` (brakes) → `{lvl:'tech', sys:['BRK'], what:'an ABS wheel-speed sensor job'}`; sim.js system names; check that the quest shows 3 steps.
7. DRV-101 (transmissions) and DRV-103 (suspension/steering) need their own systems; leave them at 2 steps until data exists.

## JOB-02 · EV / hybrid jobs

HV configs are future stubs in `gen_car.py`. Building them is a large data task: pack, contactors, MSD, inverter/motor, charge port (components already listed: HVBATT, HV-CONT, MSD, HV-MOTOR, HV-CPORT, HV-ACCOMP, HV-HTR). First job idea: loss of isolation judged against HV-5 (100 Ω/V DC minimum; 40 kΩ at 400 V). The game must require the disable procedure and a live-dead-live check before any HV reading, and score unsafe steps. HV-4 pack voltages are design values; label them.

## ENG-02 · Amps and AC volts

Add current readings from the solver (I = V/R on sourced resistances, or sourced currents like STR-3 starter current) and AC readings only where sourced (passive WSS example). Every reading keeps a basis tag.

## SPEC-01 · Unsourced specs

Search `"TBD-unsourced"` and `generated` in `vehicle/engine/gdp-fault-engine.js` and `fault-templates.json`; the list of gaps is in `vehicle/engine/README.md`. For each, find a citable source (SAE, NHTSA/EPA rules, component datasheets, OEM-neutral training references), add it to `vehicle/SOURCED-SPECS-*.md` and the `sources` list in `gen_car.py`, then wire the value and re-run tests.

## SVG-01..06 · Wiring sheets

`vehicle/gen_svg.py` draws sheets from the car JSON. Run: `python3 vehicle/gen_svg.py --config GDP-I4P-FWD-AT` (see `--help`). It needs Inter fonts for text measuring: put `Inter-Regular.ttf` and `Inter-SemiBold.ttf` in `video/fonts/` beside `vehicle/` (path is hard-coded at the top of gen_svg.py; free from Google Fonts / rsms.me), or change that path. Add a sheet function per system following the existing ones (STR-01 is the simplest), keep test points as `g.tp` with `id` and `data-tp`, run the label-overlap check, then copy the output for every config into `public/sim-preview/svg/<config>/` and update `svg/index.json`.

## SIGNIN-SYNC-01 · Sign in on the Shop Bay + iPad header, progress saved to the account (2026-12-06, branch role/sync)

Built (see CHANGELOG): header "Sign in" shown from 601 px up (gdp-adaptive.css; drawer button kept); Shop Bay HUD chip `#hud-acct`
(`sim-preview/signin.js` + `signin.css`); shared `public/gdp-sync.js`. How it works:
- Guests: nothing changes. The Shop Bay does NOT load Firebase for guests; it loads `../firebase-config.js` + compat 10.12.2 when
  localStorage `gdp-auth-email` says this browser is signed in (kept by owner-link.js), or when the player opens the chip's card
  (warmed up on pointerdown / hover / focus so the Google popup opens inside the tap on iPad Safari; redirect fallback otherwise).
- Signed in: `GDPSync.start(user, app)` lazy-loads Firestore compat, reads `users/{uid}`, merges with local (`gdp-progress-<uid>` +
  the guest store, `gdp-player`, `gdp-sim-xp`, `gdp-sim-tut`), writes local, writes the doc when it differs; then polls local every
  4 s and pushes (read-merge-write) 2.5 s after a change, plus on pagehide / tab hidden. Events: `gdp-sync-merged` (index.html
  reloads `G.progress`, sim.js reloads `prof`), `gdp-sync-status` (off / syncing / synced / local).
- Merge rules (tests/test_sync_merge.js): union of lessons, flags, days, events (key t|k|id), claims, badges (earliest date);
  max of best score, Shop Bay counters, challenge bonus (recomputed from merged claims via `GDPPlayer.CLAIM_XP`). Caps as the apps:
  400 days, 600 events.
- Any Firestore failure = status `local`, local progress untouched, Firestore log level silent (0 console errors).
- Known limits: the Shop Bay founder panel's "reset XP" is undone on the next sync for a signed-in player (max-merge never loses
  progress); Google sign-in only works on hosts in Firebase Authorized domains (per-deploy *.pages.dev previews are not).
- Rules reference: `docs/firestore.rules` (users/{uid}, owner only).

## SYNC-01 · Firestore cross-device sync

Sign-in code is the last script block in `public/index.html` (Firebase compat SDK 10.12.2). Plan: new `public/gdp-sync.js`; on sign-in, read `users/<uid>` doc; merge per key (lessons: max of best/flags per lesson; gdp-player: union of events by `t`, union of claims, recompute bonus; gdp-sim-xp: max per counter); write back debounced. Rules: `match /users/{uid} { allow read, write: if request.auth.uid == uid; }`. Needs the founder to enable Firestore in project gidipea-869ee.

## DOM-01 · Domain move

Follow the checklist in TEAM-CHECKLIST.md. The order that avoids breaking sign-in: add the domain in Firebase Authorized domains → add the custom domain in Cloudflare Pages (Netlify if still on the backup) + HTTPS → test sign-in on the new domain → add canonical/OG tags → only then redirect netlify.app (and the old *.pages.dev, if wanted).

## UI-01, LEG-01, COM-01, PRJ-01, LES-01, ILL-01

- UI-01: grep sim.css and sim.js for `#EAB308`, `#FFC531`, `--c-pprobe`; move non-scan-tool uses to palette colours.
- LEG-01: add `public/legal/terms.html`, `privacy.html`, linked from the footer; founder approves the text.
- COM-01 / PRJ-01: placeholder views exist in index.html (`data-view="community"`, `data-view="projects"`, hidden by `data-feature`). Build with static sample data first.
- LES-01: lessons are data in `public/gidipea-lessons.js` (`GDP_LESSONS[id] = {title, steps[], lab, safety, glossary, quiz[]}`); the Learn view reads the module list from it. Cite every fact.
- ILL-01: lesson diagrams are images referenced from lesson steps; render at 2x, check for label overlaps.

## TTS-01, VID-01

Do not work on these (founder decision).


## PWM-01 / SCOPE-01: Signal Bay (2026-12-06, branch role/pwm)
- Add a fault: a new entry in `vehicle/engine/signal-jobs.json` `faults` (model = purge | gen | inj | map | hall | can, `state` flags, OBDex `codes`, `solution` steps with tools + condition, `fix`, original `lesson` text). New circuit behaviour goes in the model's `read` functions in `vehicle/engine/gdp-signal-engine.js`; every number needs a `basis` and a `ref` that resolves (a `sources` id in signal-jobs.json, or a car expected-value / source id). Add the code title to `dtc_titles` (copied from OBDex; the test compares).
- Then: `scripts/sync-engine.sh`, `node tests/test_signal_engine.js` (add the fault's readings to EXPECT and its healthy values to HEALTHY), `python3 tests/test_signal_bay.py`.
- A new model: write it like `MODELS.purge` (points, order, pids, repairs, heal, diagram lanes). The UI draws whatever the engine lists; the wiring view is generated from `diagram.lanes` (from / mid / to / circuit / kind).
- Scope drawing: `drawScope()` in `signal-bay.js` (waveform types pwm, inj, 60-2, 4x, flat). Keep every label inside the grid and text >= 12 px (the test measures it).
- Rules: config filters in `applies.engine` (I4P / V6D / V8G); PWM fan and fuel-pump jobs need a car-data change first (relays on this car).
