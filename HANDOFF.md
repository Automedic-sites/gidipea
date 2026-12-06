# HANDOFF (read first, then AGENTS.md)

Updated: 2026-12-05 22:52 ET by Hark. Founder rule: refresh this file at every checkpoint and ship it in every source zip.

## Current state
- **Live (production)**: Netlify `6b13eb216179bde2d5fd3027` (PP-02). Cloudflare Pages main: `cb9f8c1a` (UI-IPAD). Nothing newer is on main.
- **Preview only** (Cloudflare Pages project `gidipea`, branch `preview`): `a4d07bc9` = HD-3D-01 (includes UX-GAME-01); older `b871bc35` = UX-GAME-01, https://b871bc35.gidipea.pages.dev/sim-preview/ (alias https://preview.gidipea.pages.dev/). Founder review pending.
- **Repo**: `main` branch. Latest tag: `save-hd3d-2026-12-05` (HD-3D-01 done, full suite pass). Earlier saves: `save-hd3d-checkpoint-now-2026-12-05`, `save-hd3d-step2-tests-2026-12-05`.
- **HD-3D-01 preview deploy**: `a4d07bc9-d932-4f35-ac15-e5c47889ee29`, https://a4d07bc9.gidipea.pages.dev/sim-preview/ (alias https://preview.gidipea.pages.dev/sim-preview/, which now shows HD-3D-01, not UX-GAME-01). Not main, not Netlify.

## NOW (2026-12-05 22:52 ET): HD-3D-02 (blocked) then HD-TOOLS-01 (in progress)
- HD-3D-02: auth works (Space JWT `accessToken` from `huggingface.co/api/spaces/<id>/jwt`, `tools/hd-art/trellis_try2.py` / `hunyuan_try.py` mode `jwta`), but free ZeroGPU limits block it: TRELLIS.2 needs 360 s/task (> free max, never works free); Hunyuan3D-2.1 needs 270 s, quota resets about 22:45 ET 2026-12-06. No GLB, no 3D view shipped. Exact errors and fixes: `tools/hd-art/README.md`. Founder: wait for the reset (one free Hunyuan run, licence excludes EU/UK/KR) or decide on HF PRO.
- HD-TOOLS-01 (founder add-on): HD studio art for the in-sim tools (scanner, power probe, multimeter, other tool-bar tools) under the live vector readouts; vector stays fallback. Status: see TEAM-CHECKLIST.md.
- One preview deploy at the end of this pass only if tests pass and the tool art shipped.

## What I've been doing: HD-3D-01 (HD car + engine bay with free tools)
Done:
1. Claimed in TEAM-CHECKLIST.md. Before shots in `/workspace/work/human-review/hd3d/before/` (capture script `human-review/hd3d/shoot.py`).
2. HD reference art generated with Hark's built-in image generator (unbranded, labelled illustrative); sources and scripts in `/workspace/work/hd3d-src/`.
3. 3D path tried and **blocked**: Microsoft TRELLIS.2 HF Space (2 tries) and Hunyuan3D-2.1 (1 try) both refused with "exceeded your ZeroGPU runs limit" (no HF token). So no GLB, no three.js.
4. Fallback built: **HD art mode** in the car stage. New `public/sim-preview/img/hd/` (car-plan, bay-plan, engine-i4/v6/v8, car-3q webp; about 0.6 MB total), new `public/sim-preview/hd.css` (linked after gameux.css), small additions in `car-stage.js` (hdLayer, hdInit / hdSet / hdEngine, `.cs-b` wrapper groups, `.cs-drv` group, `.cs-tcm` class, `GDPCarStage.hd(on)`), "HD" toggle button in the stage bar (pref in localStorage `gdp-car-hd`). Art was traced from the vector plan view, so hotspots / zoom / picks are unchanged; lamps, corrosion, fans, driveline, shifter, TCM, labels and dots stay vector on top.

5. Tests: new `tests/test_hd.py` 64/64; full suite `scripts/test-all.sh --full` ALL CHECKS PASSED (counts in CHANGELOG). Page weight 1.69 -> 2.01 MB. After shots in `/workspace/work/human-review/hd3d/after/`. Docs updated; how-to in `tools/hd-art/README.md`.

## In progress / exactly where I stopped
- Nothing in progress. HD-3D-01 is done, tested, committed, tagged, zipped and on preview `a4d07bc9`. Waiting for founder review.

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
- Approve the UX-GAME-01 preview (b871bc35) and the HD-3D-01 preview for main.
- Keep HD art as the default view (current) or default to the line drawing.
- 3D view: needs a free Hugging Face token (ZeroGPU quota) or a local GPU to generate a GLB; the HD toggle can grow a "3D" option later.
- Deploy freeze on main / Netlify still on.

## Known issues
- HD art is generated and illustrative: the cabin interior in the art does not match the vector dash modules exactly (dash dots sit near, not on, the painted parts). Labels already say "illustrative location".
- Under-floor parts (exhaust, driveline, tank) draw semi-transparent over the HD cabin (x-ray), whereas the vector view tucks them under the cabin.
