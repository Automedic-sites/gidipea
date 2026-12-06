> **New here? Read [ROLES.md](ROLES.md) first, pick an open role.**
>
> **Owner portal integration (for the AI / person building it): read [OWNER-PORTAL.md](OWNER-PORTAL.md).**

# HANDOFF (read first, then AGENTS.md)

Updated: 2026-12-06 ET by Hark (CAR-CLARITY-01 + OWNER-LINK-01). Founder rule: refresh this file at every checkpoint and ship it in every source zip.

## Current state
- **Source of truth: GitHub [Automedic-sites/gidipea](https://github.com/Automedic-sites/gidipea) (private).** Clone, create a branch named `role/<your-name>`, open a PR; the founder or the Art & Site lead merges; never push directly to `main`.

- **Live (production)**: Netlify `6b13eb216179bde2d5fd3027` (PP-02). Cloudflare Pages main: `cb9f8c1a` (UI-IPAD). Nothing newer is on main.
- **Newest preview**: `f937e1bb-f731-41a1-92dc-cb9674a216d7`, https://f937e1bb.gidipea.pages.dev/sim-preview/ = CAR-CLARITY-01 + OWNER-LINK-01 (+ HD-TOOLS-01, HD-3D-01, UX-GAME-01). Not main, not Netlify.
- Previous preview: `8f063658` = HD-TOOLS-01.
- **Older previews** (Cloudflare Pages project `gidipea`, branch `preview`): `a4d07bc9` = HD-3D-01 (includes UX-GAME-01); older `b871bc35` = UX-GAME-01, https://b871bc35.gidipea.pages.dev/sim-preview/ (alias https://preview.gidipea.pages.dev/). Founder review pending.
- **Repo**: `main` branch. Latest tag: `save-carclarity-final-2026-12-06` (CAR-CLARITY-01 + OWNER-LINK-01; full suite pass). GitHub branch `role/visual` holds this work (PR to main pending founder). Before that: `save-hdtools-final-2026-12-05` (HD-TOOLS-01 done, HD-3D-02 blocked, ROLES.md; full suite pass). Before that: `save-hd3d2-blocked-2026-12-05`, `save-hd3d-2026-12-05`. Earlier saves: `save-hd3d-checkpoint-now-2026-12-05`, `save-hd3d-step2-tests-2026-12-05`.
- **HD-3D-01 preview deploy**: `a4d07bc9-d932-4f35-ac15-e5c47889ee29`, https://a4d07bc9.gidipea.pages.dev/sim-preview/ (alias https://preview.gidipea.pages.dev/sim-preview/, which now shows HD-3D-01, not UX-GAME-01). Not main, not Netlify.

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

## NOW (2026-12-05 23:20 ET): HD-3D-02 blocked, HD-TOOLS-01 done, ROLES.md added
- **ROLES.md** (new): three lanes (Media, Game, Art & Site), all OPEN. New people: claim a role there first, then tasks in TEAM-CHECKLIST.md.
- **HD-3D-02 (blocked, nothing shipped)**: auth works (Space JWT `accessToken` from `https://huggingface.co/api/spaces/<id>/jwt`; scripts `tools/hd-art/trellis_try2.py` / `hunyuan_try.py`, mode `jwta`). Free ZeroGPU limits block it: TRELLIS.2 asks 360 s per task (above the free max, so it never works on a free account); Hunyuan3D-2.1 asks 270 s, and today's free quota had 178 s left (reset about 22:45 ET 2026-12-06). Exact errors and fixes: `tools/hd-art/README.md`. No GLB, no three.js, no 3D view.
- **HD-TOOLS-01 (done)**: `public/sim-preview/hd-tools.css` + `hd-tools.js` + `img/hd/tools/` (14 webp, about 145 KB). The art is the material of the multimeter (holster, knob, jacks, probes), the scan tool housing, the power probe and the tray icons; every reading and button stays HTML on top. Same HD toggle / save-data rule as the car; vector fallback. Tests: check-sync OK; engine 2857/2857; validate PASS; weekly 13/13; badges 17/17; nudge 7/7; review 80/80; adaptive 129/129; visual 79/79; gameux 171/171; hd 64/64; hdtools 67/67; game core 27/27, fuse 55/55, visual 102/102, overhaul 85/85; pprobe 43/43; tools 287/290 (FAILS [], 3 informational rows, same as before); frc 65/65. ALL CHECKS PASSED (scripts/test-all.sh --full, 2026-12-05 ~23:40 ET). iPad page weight with all tools open: 2.10 -> 2.26 MB. Shots: `/workspace/work/human-review/hdtools/before|after/`.
- Pick up: nothing in progress. To redo the tool art: regenerate `/workspace/work/hdtools-src/hdt-*.png`, run `python3 tools/hd-art/build_tools.py`, then `python3 tests/test_hdtools.py`.

## Coordination (shared files: sim.js, sim-preview/index.html, the engine)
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
