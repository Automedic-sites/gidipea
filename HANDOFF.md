> **New here? Read [ROLES.md](ROLES.md) first, pick an open role.**
>
> **Owner portal integration (for the AI / person building it): read [OWNER-PORTAL.md](OWNER-PORTAL.md).**

# HANDOFF (read first, then AGENTS.md)

Updated: 2026-12-08 ~01:30 ET by Hark (GAMEPAD-01 on role/gamepad). Before that: 2026-12-07 ~01:00 ET by Hark (UX-INSPECT-02 / CAR-PAINT-01 / THEMES-01 on role/ux). Before that: 2026-12-06 ~06:45 ET by Hark (SIGNIN-SYNC-01 on role/sync). Before that: 2026-12-06 ~05:10 ET by Hark (GO-LIVE: PR #1 role/integration -> main merged, Cloudflare Pages production deploy). Before that: 2026-12-06 ~03:30 ET (branch `role/integration` = role/visual (TOUCH-PAN-01 + SECTION-FOCUS-01 + TOOL-SHAPE-01 + TOOL-NAMES-01 + REPAIR-KIT-NAME) merged with role/content (CONTENT-01/02)). Founder rule: refresh this file at every checkpoint and ship it in every source zip.

## NOW (2026-12-08): GAMEPAD-01 done on branch `role/gamepad` (from save-ux-2026-12-06; not merged, preview only)
- Founder 2026-12-07 01:43 ET: "controller compatible too, like a web game". Shop Bay plays with a game controller (standard Gamepad API: Xbox / PlayStation / Switch Pro / generic) or the keyboard alone: focus ring + spatial navigation, A select, B back, X tray, Y inspect / scan, LB / RB tabs / tools, LT / RT zoom, right stick pan, hold A to repair, Start menu, Select = controls card. Touch unchanged. Map + API: `CONTROLLER.md`.
- Files: `public/sim-preview/gdp-input.js` (reusable layer, `window.GDPInput`), `gdp-input-shopbay.js` (bindings), `gdp-input.css`; 3 lines in `sim-preview/index.html` (linked last). Other modules (Signal Bay, mech tests, 3D) subscribe with `GDPInput.on(...)`; the right stick already routes to `GDPMechBay.shake(dx, dy)` if that module is loaded (guarded).
- Tests: `tests/test_gamepad.py` (port 8865) 421/421, in `scripts/test-all.sh`; full suite counts in CHANGELOG. UI QA screenshots: `/workspace/work/human-review/gamepad/`.
- Preview (Cloudflare Pages branch `gamepad`, NOT main): see CHANGELOG.
- Pick up: **check on a real iPad (Safari) with a Bluetooth controller** (checklist at the end of CONTROLLER.md); then merge with the other role branches (pwm, wiring, mechtests, 3d) before a PR to main (founder merges). Merge note: `index.html` gets 3 added lines at the end of the head links / body scripts; `test-all.sh` gets 1 line + port 8865.

## NOW (2026-12-07, ~01:00 ET): UX-INSPECT-02 + CAR-PAINT-01 + THEMES-01 + HOTSPOT-FIX-01 done on branch `role/ux` (not merged, preview only)
- Founder 2026-12-06 22:49 ET asks. Built on `role/ux` (from role/sync): HOTSPOT-FIX-01 (907f75e), UX-INSPECT-02 version A (labelled part chips + one inspection sheet) and version B (`?ux=b`, guided route rail), `?ux=off` = old behaviour, founder switch (0374db0, c0c012e); CAR-PAINT-01 paint picker, 7 swatches, Go Mango default (69c5b94); THEMES-01: 3 themes `?theme=1|2|3` (1 Garage default, 2 Steel, 3 Field) + founder switch, self-hosted fonts, wiring purple -> blueprint blue, vector wordmark per theme (b0fc27a, 5e90d16, 94cd1e1); no-diagram build guard (6ba84c9); ui-design-qa pass (9a7c498); phone follow-ups (HUD "?" no longer wraps at 360-430 px; phone landscape inspection sheet is a side card so the car + Recenter button stay uncovered).
- Tests: full suite green on a private loopback (`scripts/test-isolated.sh --full`), counts in CHANGELOG. adaptive + touchpan run their original flow with `?ux=off` (A/B covered by test_uxinspect).
- Tag `save-ux-2026-12-06`, zip in `/workspace/work/saves/`. Preview deploy: see CHANGELOG (Cloudflare Pages branch `preview`, NOT main).
- Pick up: founder chooses A or B and a theme on the preview, then PR `role/ux` -> main (founder merges). `role/pwm` is a separate worktree/branch (not part of this).

## Custom domain gidipea.automedic.autos (2026-12-06 ~22:53-23:00 ET, pending DNS)
- Cloudflare Pages project `gidipea` (acct 1f33f5cffae66456a8b576ff8258ad99): custom domain gidipea.automedic.autos ADDED, id a02e4a61-516e-4309-83b5-da3736b2533c, validation method http, CA google. Status pending: "CNAME record not set".
- DNS (Porkbun, NS *.ns.porkbun.com): NOT yet added. Needed record: CNAME  host `gidipea`  answer `gidipea.pages.dev`  TTL 600. No TXT needed (HTTP validation). Porkbun browser sign-in timed out (no saved Porkbun login; secure login form unanswered).
- Firebase gidipea-869ee Authorized domains: gidipea.automedic.autos ADDED (confirmed after reload).
- No deploys made. Production still main 71d94a5 / deploy ed4aef51.
- To finish: founder signs in to Porkbun (re-run browser session "porkbun"), add the CNAME, then poll GET /accounts/{acct}/pages/projects/gidipea/domains until status active; curl -I https://gidipea.automedic.autos.

## NOW (2026-12-06, ~06:45 ET): SIGNIN-SYNC-01 done on branch `role/sync` (not merged, preview only)
- Founder 05:27 ET: Sign in on the Shop Bay screen and in the iPad header, accounts save progress. Built: header "Sign in" from 601 px (46 px; drawer kept); Shop Bay HUD account chip (`sim-preview/signin.js` + `signin.css`, Firebase lazy-loaded); `public/gdp-sync.js` (Firestore `users/{uid}`, merge never loses progress, localStorage = offline cache, guests unchanged, silent fallback). Rules reference `docs/firestore.rules`. How it works: HANDOFF-INSTRUCTIONS.md "SIGNIN-SYNC-01".
- Tests: new sync-merge 30/30 (node) + sync 91/91 (port 8841); full set green (counts in CHANGELOG). Tag `save-sync-2026-12-06`, zip in `/workspace/work/saves/`.
- Preview deploy (Cloudflare Pages branch `preview`, NOT main, NOT Netlify): `7d51559f-5732-4d56-85a4-598ca63e233a`, https://7d51559f.gidipea.pages.dev (Shop Bay /sim-preview/). Google sign-in does not work on per-deploy *.pages.dev hosts unless added to Firebase Authorized domains (expected).
- Pick up: founder checks sign-in + sync on an authorized domain (netlify.app today, or add gidipea.pages.dev) once the Firestore database and rules are live; then PR `role/sync` -> main (founder merges).

## Current state
- **Source of truth: GitHub [Automedic-sites/gidipea](https://github.com/Automedic-sites/gidipea) (private).** Clone, create a branch named `role/<your-name>`, open a PR; the founder or the Art & Site lead merges; never push directly to `main`.

- **Live (production)**: Cloudflare Pages main `ed4aef51-1d6b-44c8-a2a8-19422fef69e2` (https://gidipea.pages.dev, deploy URL https://ed4aef51.gidipea.pages.dev) = Shop Bay go-live (merged main 71d94a5, tag `save-golive-2026-12-06`), deployed 2026-12-06 ~05:08 ET, founder approved. Previous CF main: `cb9f8c1a` (UI-IPAD). Netlify: updated 2026-12-06 by manual upload, id pending (previous `6b13eb216179bde2d5fd3027`, PP-02).
- **Newest preview**: `0fa5c295-e237-4e39-9726-6a5024f9e328`, https://0fa5c295.gidipea.pages.dev/sim-preview/ = INTEGRATE (role/visual + role/content). Before it: `f1a9caca` (touch-pan pass), `f937e1bb-f731-41a1-92dc-cb9674a216d7`, https://f937e1bb.gidipea.pages.dev/sim-preview/ = CAR-CLARITY-01 + OWNER-LINK-01 (+ HD-TOOLS-01, HD-3D-01, UX-GAME-01). Not main, not Netlify.
- Previous preview: `8f063658` = HD-TOOLS-01.
- **Older previews** (Cloudflare Pages project `gidipea`, branch `preview`): `a4d07bc9` = HD-3D-01 (includes UX-GAME-01); older `b871bc35` = UX-GAME-01, https://b871bc35.gidipea.pages.dev/sim-preview/ (alias https://preview.gidipea.pages.dev/). Founder review pending.
- **Repo**: `main` branch. Latest tag: `save-carclarity-final-2026-12-06` (CAR-CLARITY-01 + OWNER-LINK-01; full suite pass). GitHub branch `role/visual` holds this work (PR to main pending founder). Before that: `save-hdtools-final-2026-12-05` (HD-TOOLS-01 done, HD-3D-02 blocked, ROLES.md; full suite pass). Before that: `save-hd3d2-blocked-2026-12-05`, `save-hd3d-2026-12-05`. Earlier saves: `save-hd3d-checkpoint-now-2026-12-05`, `save-hd3d-step2-tests-2026-12-05`.
- **TOUCH-PAN-01 / SECTION-FOCUS-01 / TOOL-SHAPE-01 / TOOL-NAMES-01 preview deploy (2026-12-06)**: `f1a9caca-e79e-468b-95a2-1c74553e198a`, https://f1a9caca.gidipea.pages.dev/sim-preview/. Ignore `737487b2-1b1b-4aa2-96fb-0899da1bfee8` (empty upload, broken). Not main, not Netlify.
- **HD-3D-01 preview deploy**: `a4d07bc9-d932-4f35-ac15-e5c47889ee29`, https://a4d07bc9.gidipea.pages.dev/sim-preview/ (alias https://preview.gidipea.pages.dev/sim-preview/, which now shows HD-3D-01, not UX-GAME-01). Not main, not Netlify.

## NOW (2026-12-06, ~05:10 ET): GO-LIVE (founder: "make Shop Bay live", 04:34 ET)
- PR #1 `role/integration` -> `main` merged (merge commit `71d94a5`, history kept, no conflicts, nothing removed; tree identical to `79076c3`).
- Full suite on merged main passed (counts in CHANGELOG).
- **Cloudflare Pages PRODUCTION (branch main)**: `ed4aef51-1d6b-44c8-a2a8-19422fef69e2`, https://gidipea.pages.dev (https://ed4aef51.gidipea.pages.dev). 188 files; curl 200 on /, /sim-preview/, /worksheets/; live tool-shape.js contains "WrenchHive".
- Netlify: updated 2026-12-06 by manual upload (gidipea-deploy-integration.zip), id pending.
- **Firebase**: `gidipea.pages.dev` is NOT yet in Firebase Authorized domains (project gidipea-869ee; list as of 2026-12-06: localhost, gidipea-869ee.firebaseapp.com, gidipea-869ee.web.app, hark.com, gidipea.netlify.app). Google sign-in will fail on gidipea.pages.dev until the founder adds it. Netlify sign-in unaffected.
- Deploy freeze: lifted for this release only. Future deploys still need the founder's go.

## NOW (2026-12-06, ~04:00 ET): INTEGRATE done on branch `role/integration` (not main)
- `role/integration` = `role/visual` (TOUCH-PAN-01, SECTION-FOCUS-01, TOOL-SHAPE-01, TOOL-NAMES-01, REPAIR-KIT-NAME: repair kit is now **Gidipea WrenchHive RK-2**) + `role/content` (CONTENT-01/02). Conflicts kept both sides; nothing removed. Brand pass: Pico channel label in GDP-DIAG-103 reworded; brand-filter covers Pico; the YouTube title "Picoscope Basics Part 1 ..." stays verbatim.
- Full suite passed (carclarity one timing flake, re-run 128/128); counts in CHANGELOG. Tag `save-integration-2026-12-06`.
- **Integration preview deploy**: `0fa5c295-e237-4e39-9726-6a5024f9e328`, https://0fa5c295.gidipea.pages.dev/sim-preview/ (Shop forms https://0fa5c295.gidipea.pages.dev/worksheets/). Cloudflare Pages project `gidipea`, branch `preview`; NOT main, NOT Netlify. Google sign-in needs the pages.dev host in Firebase authorized domains to work on previews.
- Backlog added (unclaimed): MASTER-MULTI-01, PWM-01, SCOPE-01.
- Pick up: founder review of the integration preview, then PR `role/integration` -> main (founder merges).

## NOW (2026-12-06, ~03:00 ET): TOUCH-PAN-01, SECTION-FOCUS-01, TOOL-SHAPE-01, TOOL-NAMES-01 done (branch role/visual)
- **TOUCH-PAN-01** (founder on iPad Safari could not drag the car to the alternator; the page scrolled instead). `public/sim-preview/touch-pan.js` + `.css`, hooks `GDPCarStage.live/settle/view/toCar` in `car-stage.js`. Car view: touch-action none; one finger / mouse drag pans, pinch zooms around its centre, double-tap zooms in / out, taps (< 8 px) still pick hotspots, wheel / ctrl-wheel zoom (wheel-down on the whole car scrolls the page), 46 px recenter button, clamped pan, max 6x, iOS gesture / bounce blocked on the stage only. Touch screens: stage max = screen - 120 px + a "Drag here to scroll the page" grip strip. Crisp commit + HD swap + Clear view unchanged. No momentum.
- **SECTION-FOCUS-01**: `section-focus.js` + `.css`. "View" switch at the top of the job screen: Car | Wiring | Tools | Both (46 px radios, session memory `gdp-sf`). Car = car full width + height; Wiring = diagram tool opened full width + height (car hidden); Tools = the tool in hand full width; Both = normal. Key bar, HUD, tray, reading window always stay. Tool pick on Car -> Both; another tool on Wiring -> Tools. Wiring sheet: pan / pinch / double-tap / Fit (46 px) / mouse drag; vector resized = crisp.
- **TOOL-SHAPE-01**: `tool-shape.js` + `.css`. SVG clip paths (objectBoundingBox) + drop shadows on a `.ts-shell` wrapper: meter holster (tapered, grip waist, probe leads), scan handheld (side grips, bumpers, top cable port; gold trim only here), probe wand + name plate, test light pick silhouette (fuse-box mode), wiring sheet / wrench plates; tray = silhouettes (no square tiles). Readings / keys untouched HTML. Shots: `/workspace/work/human-review/toolshape/before|after/` + `compare-*.png`.
- **TOOL-NAMES-01**: "Power Probe" -> Circuit Probe (ids stay `pprobe`). Names: Gidipea Pulse DV-7 (meter), GildScan GS-9 (scan), TipRunner CP-4 (circuit probe), GlowPick TL-1 (test light), LoomMap WD-3 (wiring manual), WrenchHive RK-2 (repair kit; founder let us choose 2026-12-06, was placeholder "Repair Kit RK-2"). Founder names that collided (web check, not legal clearance): GoldScan, Pulse DM-7 (model), LivePin, + WireBook / ShopHand / GripTurn / FixFlex for the others; see CHANGELOG. Lessons reworded (Fluke / HELLA / Denso / Delphi -> generic makers, values unchanged). `brand-filter.js` (loaded first) rewrites brand names coming from the frozen engine / data on screen. One third-party YouTube title ("Picoscope Basics Part 1 ...") kept verbatim (no-YouTube rule), allow-listed in the test.
- Full suite `scripts/test-all.sh --full` (2026-12-06 ~02:04 ET): ALL CHECKS PASSED. check-sync OK; engine 2857/2857; validate PASS (0 errors, 0 warnings); weekly 13/13; badges 17/17; nudge 7/7; review 80/80; adaptive 129/129; visual 79/79; gameux 171/171; hd 64/64; hdtools 67/67; carclarity 128/128; owner 47/47; **touchpan 138/138; toolshape 107/107**; game core 27/27, fuse 55/55, visual 102/102, overhaul 85/85 (read manually: FAILS [] ERRORS [] each); pprobe 43/43; tools 287/290 (FAILS [], 3 informational rows as before); frc 65/65.
- Tests: `tests/test_touchpan.py` (8835) + `tests/test_toolshape.py` (8837) in the default run + port guard. Adjusted (same intent): test_pprobe / test_tools (rename), test_game visual + test_hdtools (tray silhouettes), test_review (waits for the 1.7 s level-up instead of racing it).
- Pick up: nothing in progress. Open: (repair-kit name now WrenchHive RK-2) founder confirms the other names), the YouTube title exception, review of the preview. Shared files touched: index.html (links / scripts + 3 label strings), sim.js (strings only), car-stage.js (hooks), diagram-tools.js (1 line), gidipea-lessons.js (12 attribution strings; the content lane's branch does not touch this file).

## NOW (2026-12-06): CAR-CLARITY-01 done, OWNER-LINK-01 done
- **CAR-CLARITY-01** (founder on iPad: car blurry when zoomed, everything jumbled, wants to minimize things). New `public/sim-preview/car-clarity.css` + `car-clarity.js` (index.html: one link + one script, loaded last), hooks in `car-stage.js` and `hd.css`, `img/hd/engine-i4.webp` re-masked.
  - **Crisp zoom**: the camera animates with a CSS scale, then commits: the svg is redrawn at its real size (translate only), so vectors / labels / dots re-render sharp (no stretched bitmap, no permanent `will-change`). Raster art has a fixed resolution (the generator gives at most 1408 px wide; no real 2x / 3x source exists), so past a zoom where it would be upscaled (source px per device px < 0.6) the stage swaps that layer to the crisp vector drawing (`data-hdz="vec"`: body + bay art; `"vec2"`: engine sprite too) and back on the whole car. iPad: swap at about 1.5x; 1x desktop rarely. `GDPCarStage.clarity()` / `setThreshold()` for tests. How to get real hi-res art later: `tools/hd-art/README.md`.
  - **Declutter**: hotspot dots keep about 4-6 px on screen at every zoom; dots closer than ~12 px merge into one ringed dot until zoomed in (all still pickable); zone labels hide once zoomed; under-floor driveline / exhaust clipped to bay + rear in HD and the dashed tank outline tucked away in HD (pump spot stays) = no x-ray through the painted cabin; an HD dash rail with module chips puts the dash dots on drawn parts; fake lettering on the I4 block painted out (`tools/hd-art/mask_lettering.py`).
  - **Minimize**: 46 px minimize on Job card, Torque's tip (+ Ask), Key bar, Tool area, Next-action bar, reading window, dash lamps, build plate; meter symbol legend is a `<details>`. Collapsed = slim bar / chip that restores in one tap (summary shown: complaint, Torque's line, key, tool, lit-lamp count). Remembered per session (`sessionStorage["gdp-cc"]`). **Clear view** (stage bar) collapses all of it, tucks the bars away, grows the stage (full width on iPad landscape / desktop); "Show all" or picking a tool restores the previous layout. Nothing removed (hints, safety notes, spec citations still in the DOM). Phone only: the decorative ignition dial (aria-hidden) gives its room to the key minimize button.
  - Page weight (iPad portrait 820x1180, job + meter, `human-review/carclarity/shoot.py`): 2.29 MB before, 2.32 MB after (+24 KB: car-clarity css/js, owner files). Zooming loads nothing extra.
  - Shots: `/workspace/work/human-review/carclarity/before|after/` (phone, ipad, ipadL, desktop: job, stage, zoom engine, zoom dash, zoom cabin floor, meter, clear view); side-by-sides `compare-ipad-zoom-engine.png`, `compare-ipadL-clear-view.png`.
- **OWNER-LINK-01**: "Owner portal" link for owners only (client-side visibility). ONE config file `public/owner-config.js` (`OWNER_PORTAL_URL` default `/portal/` placeholder; `OWNER_EMAILS` = ntginvests@gmail.com, automedicflorida1@gmail.com + a marked empty slot for the future owner email). `public/owner-link.js` shows the link in the lesson site's account menu and the Shop Bay HUD; the lesson site's Firebase block calls `GDPOwner.set(email)` on sign-in / sign-out (Firebase config and sign-in flow unchanged). **How to set the real URL / owner email and why real access control must live on the portal: [OWNER-PORTAL.md](OWNER-PORTAL.md).**
- Tests: see CHANGELOG (new `tests/test_carclarity.py`, `tests/test_owner.py`, both in the default run; ports 8831 / 8833 added to the FRC-21 guard; `tests/test_tools.py` battery-zoom check now reads the committed zoom, same intent).
- Pick up: nothing in progress. Open: real 2x art (regenerate at >= 2816 px), founder review of the preview.

## NOW (2026-12-06, branch `role/content`): CONTENT-01 + CONTENT-02 done, not merged, not deployed
- **Branch**: `role/content` (worktree `../fbdeploy-content`, base `0df1b66`). Tags `save-content-step1-2026-12-06`, `save-content-step2-2026-12-06`, `save-content-final-2026-12-06`; zips in `/workspace/work/saves/`. Pushed to GitHub as `role/content` (see CHANGELOG / report). Merge via PR; never to main directly.
- **CONTENT-01**: `public/worksheets/` (19 Edition 3 PDFs byte-identical to the founder pack, 3 bundles, webp thumbnails, README/ATTRIBUTIONS, cue cards), Shop forms page `worksheets/index.html`, `gdp-forms.js` ("Shop forms for this lesson" on all 26 lessons), library link card. Logo space left blank on purpose.
- **CONTENT-02**: audit `docs/CONTENT-GAP-AUDIT.md`. Track "Shop Floor Diagnostics": GDP-SHOP-101..106. Source of truth `tools/content/build_shop_lessons.py` (+ `diagrams.py`, `svg.py`) -> `public/gidipea-lessons-shop.js` (never edit the output). Watch = silent animated slides with captions (`gdp-watch.js`, `gdp-content.css`); no TTS, no YouTube. Cue cards: `python3 tools/content/build_cue_cards.py` (writes `public/worksheets/cue-cards/` and `/workspace/work/worksheets-ed3/cue-cards/`).
- **Rebuild**: `python3 tools/content/build_shop_lessons.py && python3 tools/content/build_cue_cards.py && python3 tests/test_content.py` (needs reportlab + pymupdf + pillow; `pip install reportlab pymupdf`).
- **Tests (2026-12-06, detached `scripts/test-all.sh --full` in the worktree)**: check-sync OK; engine 2857/2857; validate PASS; weekly 13/13; badges 17/17; nudge 7/7; review 80/80; adaptive 129/129; visual 79/79; gameux 170/171 in the full run (1440x900 tap-target check; the car-clarity agent was running its own suite on the shared ports at the same time), re-run alone 171/171 (base 0df1b66 also 171/171); hd 64/64; hdtools 67/67; **content 112/112 (new)**; game core 27/27, fuse 55/55, visual 102/102, overhaul 85/85 (FAILS [] each, read by hand); pprobe 43/43; tools 287/290 (FAILS [], 3 informational rows as before); frc 65/65.
- **Merge notes**: `public/index.html` hooks are small and marked `CONTENT-0x`. The main checkout is applying the founder's brand-name rule to `public/gidipea-lessons.js` (existing lessons still cite "Fluke" guidance and a "Pico" video channel on this branch); `tests/test_content.py` compares existing lessons by structure, so those wording edits merge cleanly. Test port 8823 is new (added to the FRC-21 guard).
- **Founder decisions**: (1) approve the new track and its place at the end of the roadmap; (2) existing-lesson brand mentions (Fluke citation, Pico channel) are for the main-lane brand pass; (3) supply the logo for the worksheet / cue-card header space; (4) next lessons from the audit (vibration, cooling, warning lamps, exhaust).

## NOW (2026-12-05 23:20 ET): HD-3D-02 blocked, HD-TOOLS-01 done, ROLES.md added
- **ROLES.md** (new): three lanes (Media, Game, Art & Site), all OPEN. New people: claim a role there first, then tasks in TEAM-CHECKLIST.md.
- **HD-3D-02 (blocked, nothing shipped)**: auth works (Space JWT `accessToken` from `https://huggingface.co/api/spaces/<id>/jwt`; scripts `tools/hd-art/trellis_try2.py` / `hunyuan_try.py`, mode `jwta`). Free ZeroGPU limits block it: TRELLIS.2 asks 360 s per task (above the free max, so it never works on a free account); Hunyuan3D-2.1 asks 270 s, and today's free quota had 178 s left (reset about 22:45 ET 2026-12-06). Exact errors and fixes: `tools/hd-art/README.md`. No GLB, no three.js, no 3D view.
- **HD-TOOLS-01 (done)**: `public/sim-preview/hd-tools.css` + `hd-tools.js` + `img/hd/tools/` (14 webp, about 145 KB). The art is the material of the multimeter (holster, knob, jacks, probes), the scan tool housing, the power probe and the tray icons; every reading and button stays HTML on top. Same HD toggle / save-data rule as the car; vector fallback. Tests: check-sync OK; engine 2857/2857; validate PASS; weekly 13/13; badges 17/17; nudge 7/7; review 80/80; adaptive 129/129; visual 79/79; gameux 171/171; hd 64/64; hdtools 67/67; game core 27/27, fuse 55/55, visual 102/102, overhaul 85/85; pprobe 43/43; tools 287/290 (FAILS [], 3 informational rows, same as before); frc 65/65. ALL CHECKS PASSED (scripts/test-all.sh --full, 2026-12-05 ~23:40 ET). iPad page weight with all tools open: 2.10 -> 2.26 MB. Shots: `/workspace/work/human-review/hdtools/before|after/`.
- Pick up: nothing in progress. To redo the tool art: regenerate `/workspace/work/hdtools-src/hdt-*.png`, run `python3 tools/hd-art/build_tools.py`, then `python3 tests/test_hdtools.py`.

## Coordination (shared files: sim.js, sim-preview/index.html, the engine)
- Hark (CONTENT-01/02, branch `role/content`, worktree `../fbdeploy-content`), 2026-12-06: `public/index.html` (small hooks only: lesson renderer calls into new `gdp-watch.js` / `gdp-forms.js`, one new track in TRACKS, library link). Done on the branch; merged into `role/integration` 2026-12-06 (not main yet); remove this line when merged to main.
- Add a line here before you edit a shared file: who, file, why, until when. Remove it when done.

## What I've been doing: HD-3D-01 (HD car + engine bay with free tools)
Done:
1. Claimed in TEAM-CHECKLIST.md. Before shots in `/workspace/work/human-review/hd3d/before/` (capture script `human-review/hd3d/shoot.py`).
2. HD reference art generated with Hark's built-in image generator (unbranded, labelled illustrative); sources and scripts in `/workspace/work/hd3d-src/`.
3. 3D path tried and **blocked**: Microsoft TRELLIS.2 HF Space (2 tries) and Hunyuan3D-2.1 (1 try) both refused with "exceeded your ZeroGPU runs limit" (no HF token). So no GLB, no three.js.
4. Fallback built: **HD art mode** in the car stage. New `public/sim-preview/img/hd/` (car-plan, bay-plan, engine-i4/v6/v8, car-3q webp; about 0.6 MB total), new `public/sim-preview/hd.css` (linked after gameux.css), small additions in `car-stage.js` (hdLayer, hdInit / hdSet / hdEngine, `.cs-b` wrapper groups, `.cs-drv` group, `.cs-tcm` class, `GDPCarStage.hd(on)`), "HD" toggle button in the stage bar (pref in localStorage `gdp-car-hd`). Art was traced from the vector plan view, so hotspots / zoom / picks are unchanged; lamps, corrosion, fans, driveline, shifter, TCM, labels and dots stay vector on top.

5. Tests: new `tests/test_hd.py` 64/64; full suite `scripts/test-all.sh --full` ALL CHECKS PASSED (counts in CHANGELOG). Page weight 1.69 -> 2.01 MB. After shots in `/workspace/work/human-review/hd3d/after/`. Docs updated; how-to in `tools/hd-art/README.md`.

## In progress / exactly where I stopped
- Nothing in progress. HD-TOOLS-01 done and tested; HD-3D-02 blocked (free GPU quota). GitHub push pending a github-pat credential (see Open founder decisions).

## Next steps
1. Founder reviews the preview (Shop Bay job screen, HD toggle). If approved for main: lift the freeze, `scripts/test-all.sh --full`, deploy `public/` to CF main (never Netlify unless told).
2. Optional 3D view: get a free Hugging Face token, run `tools/hd-art/trellis_try.py <img> <out.glb>` with `HF_TOKEN` set, optimise the GLB (< 3 MB, draco/meshopt), vendor three.js locally, add "3D" next to the HD toggle (vector stays default fallback).
3. Optional: tighter cabin trace (regenerate car-plan with `tools/hd-art/render_ref.py` + the generator, then `build_assets.py`), HD thumbnail on the ticket.
4. Next checklist tasks: see TEAM-CHECKLIST.md (ANI-01 etc.).

## Rules
- REMOVE NOTHING (enhance / move / collapse only; ask the founder before removing).
- Preview deploys only until the founder says go; deploys are scarce (one per task, at the end, never broken).
- Save after each meaningful step: tests, commit, tag `save-<task>-<step>-<date>`, zip to `/workspace/work/saves/`, refresh this file.
- Gold is only for the scan tool. Go Mango `#E85920` sparingly.
- Engine copies identical (`scripts/check-sync.sh`); don't touch engine / car data. No TTS / voice / YouTube changes.
- Phone <= 600, tablet 601-1199, desktop >= 1200; tap targets >= 44 px (46 where tests require); 0 console errors.

## Open founder decisions
- GitHub: CAR-CLARITY-01 + OWNER-LINK-01 pushed to branch `role/visual` (not main); founder / Art & Site lead opens and merges the PR. Older note: GitHub push (Automedic-sites/gidipea): not done. This session had no `github-pat` credential bound (the shell reported "Credential not found: github-pat"), and GitHub is not connected. Once it is bound, run from the repo: `git remote add origin https://github.com/Automedic-sites/gidipea.git && git push -u origin main && git push origin --tags` (secret scan already clean: only the Firebase web config; largest file 14.7 MB).
- Approve preview f937e1bb (car clarity + owner link) and 8f063658 (tool art) for main.
- Owner portal: set the real `OWNER_PORTAL_URL` and the future owner email in `public/owner-config.js` (see OWNER-PORTAL.md); add the portal domain to Firebase Authorized domains.
- HD-3D-02: wait for tomorrow's free quota and allow one Hunyuan3D-2.1 run (licence excludes EU / UK / South Korea), or buy HF PRO (paid) so TRELLIS.2 (MIT) can run, or drop 3D.
- HD-TOOLS-01: approve the tool art (preview), or keep the vector tools as default.
- ROLES.md: assign people to the three OPEN lanes.
- Approve the UX-GAME-01 preview (b871bc35) and the HD-3D-01 preview for main.
- Keep HD art as the default view (current) or default to the line drawing.
- 3D view: needs a free Hugging Face token (ZeroGPU quota) or a local GPU to generate a GLB; the HD toggle can grow a "3D" option later.
- Deploy freeze on main / Netlify still on.

## Known issues
- HD art is generated and illustrative, and raster: zoomed past its resolution the stage shows the vector drawing (CAR-CLARITY-01) instead of the painted look. Real 2x art needs a new generation at >= 2816 px wide.
- (fixed in CAR-CLARITY-01) dash dots off the painted parts; under-floor x-ray through the HD cabin; I4 block lettering.
- Owner portal link is visibility only; the portal does not exist yet (`/portal/` placeholder 404s).
