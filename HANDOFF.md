# HANDOFF (read first, then AGENTS.md)

Updated: 2026-12-05 19:50 ET by Hark. Founder rule: refresh this file at every checkpoint and ship it in every source zip.

## Current state
- **Live (production)**: Netlify `6b13eb216179bde2d5fd3027` (PP-02). Cloudflare Pages main: `cb9f8c1a` (UI-IPAD). Nothing newer is on main.
- **Preview only** (Cloudflare Pages project `gidipea`, branch `preview`): `b871bc35` = UX-GAME-01, https://b871bc35.gidipea.pages.dev/sim-preview/ (alias https://preview.gidipea.pages.dev/). Founder review pending.
- **Repo**: `main` branch. Latest checkpoint tag: `save-hd3d-checkpoint-now-2026-12-05` (HD-3D-01 work in progress). Last finished task: UX-GAME-01 (tag `save-gameux-final-code-2026-12-05`).

## What I've been doing: HD-3D-01 (HD car + engine bay with free tools)
Done:
1. Claimed in TEAM-CHECKLIST.md. Before shots in `/workspace/work/human-review/hd3d/before/` (capture script `human-review/hd3d/shoot.py`).
2. HD reference art generated with Hark's built-in image generator (unbranded, labelled illustrative); sources and scripts in `/workspace/work/hd3d-src/`.
3. 3D path tried and **blocked**: Microsoft TRELLIS.2 HF Space (2 tries) and Hunyuan3D-2.1 (1 try) both refused with "exceeded your ZeroGPU runs limit" (no HF token). So no GLB, no three.js.
4. Fallback built: **HD art mode** in the car stage. New `public/sim-preview/img/hd/` (car-plan, bay-plan, engine-i4/v6/v8, car-3q webp; about 0.6 MB total), new `public/sim-preview/hd.css` (linked after gameux.css), small additions in `car-stage.js` (hdLayer, hdInit / hdSet / hdEngine, `.cs-b` wrapper groups, `.cs-drv` group, `.cs-tcm` class, `GDPCarStage.hd(on)`), "HD" toggle button in the stage bar (pref in localStorage `gdp-car-hd`). Art was traced from the vector plan view, so hotspots / zoom / picks are unchanged; lamps, corrosion, fans, driveline, shifter, TCM, labels and dots stay vector on top.

## In progress / exactly where I stopped
- HD mode renders correctly in manual shots (iPad). Running the touched-part suites (test_visual, test_adaptive, test_gameux) for this checkpoint; then the full suite.

## Next steps
1. Add HD checks to `tests/test_visual.py` (HD on by default after load, toggle to vector and back, lamp dark/lit still drawn on top, engine sprite per build, image-fail fallback keeps vector).
2. Check phone (375) bar fits the extra HD button (no overflow); tap targets >= 44/46 px.
3. Optional: use `img/hd/car-3q.webp` on the bay screen (label "illustrative").
4. `scripts/test-all.sh --full`, `node vehicle/engine/test.js`, `python3 vehicle/validate.py`; after shots: `python3 /workspace/work/human-review/hd3d/shoot.py /workspace/work/human-review/hd3d/after`.
5. Docs (CHANGELOG, checklist done), commit, tag `save-hd3d-2026-12-05`, zips in `/workspace/work/saves/*-hd3d-2026-12-05.zip`.
6. ONE preview deploy: copy `public/` to `/workspace/work/cf-hd3d`, then `python3 /workspace/work/wr/cf_pages_deploy.py /workspace/work/cf-hd3d gidipea preview`. Never main, never Netlify.

## Rules
- REMOVE NOTHING (enhance / move / collapse only; ask the founder before removing).
- Preview deploys only until the founder says go; deploys are scarce (one per task, at the end, never broken).
- Save after each meaningful step: tests, commit, tag `save-<task>-<step>-<date>`, zip to `/workspace/work/saves/`, refresh this file.
- Gold is only for the scan tool. Go Mango `#E85920` sparingly.
- Engine copies identical (`scripts/check-sync.sh`); don't touch engine / car data. No TTS / voice / YouTube changes.
- Phone <= 600, tablet 601-1199, desktop >= 1200; tap targets >= 44 px (46 where tests require); 0 console errors.

## Open founder decisions
- Approve the UX-GAME-01 preview (b871bc35) and HD-3D-01 preview for main.
- 3D view: needs a free Hugging Face token (ZeroGPU quota) or a local GPU to generate a GLB; the HD toggle can grow a "3D" option later.
- Deploy freeze on main / Netlify still on.

## Known issues
- HD art is generated and illustrative: the cabin interior in the art does not match the vector dash modules exactly (dash dots sit near, not on, the painted parts). Labels already say "illustrative location".
- Under-floor parts (exhaust, driveline, tank) draw semi-transparent over the HD cabin (x-ray), whereas the vector view tucks them under the cabin.
