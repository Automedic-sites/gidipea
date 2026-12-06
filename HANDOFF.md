> **New here? Read [ROLES.md](ROLES.md) first, pick an open role.**

# HANDOFF (read first, then AGENTS.md)

Updated: 2026-12-06 ~01:30 ET by Hark (branch `role/content`; the main checkout's own HANDOFF is newer for CAR-CLARITY work). Founder rule: refresh this file at every checkpoint and ship it in every source zip.

## Current state
- **Source of truth: GitHub [Automedic-sites/gidipea](https://github.com/Automedic-sites/gidipea) (private).** Clone, create a branch named `role/<your-name>`, open a PR; the founder or the Art & Site lead merges; never push directly to `main`.

- **Live (production)**: Netlify `6b13eb216179bde2d5fd3027` (PP-02). Cloudflare Pages main: `cb9f8c1a` (UI-IPAD). Nothing newer is on main.
- **Newest preview**: `8f063658-1dce-420d-b062-d22e4c2947e0`, https://8f063658.gidipea.pages.dev/sim-preview/ = HD-TOOLS-01 (+ HD-3D-01, UX-GAME-01). Not main, not Netlify.
- **Older previews** (Cloudflare Pages project `gidipea`, branch `preview`): `a4d07bc9` = HD-3D-01 (includes UX-GAME-01); older `b871bc35` = UX-GAME-01, https://b871bc35.gidipea.pages.dev/sim-preview/ (alias https://preview.gidipea.pages.dev/). Founder review pending.
- **Repo**: `main` branch. Latest tag: `save-hdtools-final-2026-12-05` (HD-TOOLS-01 done, HD-3D-02 blocked, ROLES.md; full suite pass). Before that: `save-hd3d2-blocked-2026-12-05`, `save-hd3d-2026-12-05`. Earlier saves: `save-hd3d-checkpoint-now-2026-12-05`, `save-hd3d-step2-tests-2026-12-05`.
- **HD-3D-01 preview deploy**: `a4d07bc9-d932-4f35-ac15-e5c47889ee29`, https://a4d07bc9.gidipea.pages.dev/sim-preview/ (alias https://preview.gidipea.pages.dev/sim-preview/, which now shows HD-3D-01, not UX-GAME-01). Not main, not Netlify.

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
- Hark (CAR-CLARITY-01), 2026-12-05/06: `public/sim-preview/index.html` (2 links: car-clarity.css / car-clarity.js), `car-stage.js` (crisp camera + zoom swap + declutter hooks), `hd.css`. Until CAR-CLARITY-01 is done.
- Hark (CONTENT-01/02, branch `role/content`, worktree `../fbdeploy-content`), 2026-12-06: `public/index.html` (small hooks only: lesson renderer calls into new `gdp-watch.js` / `gdp-forms.js`, one new track in TRACKS, library link). Done on the branch; remove this line when role/content is merged.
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
- GitHub push (Automedic-sites/gidipea): not done. This session had no `github-pat` credential bound (the shell reported "Credential not found: github-pat"), and GitHub is not connected. Once it is bound, run from the repo: `git remote add origin https://github.com/Automedic-sites/gidipea.git && git push -u origin main && git push origin --tags` (secret scan already clean: only the Firebase web config; largest file 14.7 MB).
- Approve preview 8f063658 (tool art) for main.
- HD-3D-02: wait for tomorrow's free quota and allow one Hunyuan3D-2.1 run (licence excludes EU / UK / South Korea), or buy HF PRO (paid) so TRELLIS.2 (MIT) can run, or drop 3D.
- HD-TOOLS-01: approve the tool art (preview), or keep the vector tools as default.
- ROLES.md: assign people to the three OPEN lanes.
- Approve the UX-GAME-01 preview (b871bc35) and the HD-3D-01 preview for main.
- Keep HD art as the default view (current) or default to the line drawing.
- 3D view: needs a free Hugging Face token (ZeroGPU quota) or a local GPU to generate a GLB; the HD toggle can grow a "3D" option later.
- Deploy freeze on main / Netlify still on.

## Known issues
- HD art is generated and illustrative: the cabin interior in the art does not match the vector dash modules exactly (dash dots sit near, not on, the painted parts). Labels already say "illustrative location".
- Under-floor parts (exhaust, driveline, tank) draw semi-transparent over the HD cabin (x-ray), whereas the vector view tucks them under the cabin.
