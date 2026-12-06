# ROLES: who works on what (read this first)
> **Owner portal integration (for the AI / person building it): read [OWNER-PORTAL.md](OWNER-PORTAL.md).**

Added 2026-12-05 by the founder's request. Each person who joins works from their own tools (any editor, any AI assistant, any OS). Nothing here depends on a particular tool.

## Rules (everyone, every time)
**Source of truth: GitHub [Automedic-sites/gidipea](https://github.com/Automedic-sites/gidipea) (private).** Clone, create a branch named `role/<your-name>`, open a PR; the founder or the Art & Site lead merges; never push directly to `main`.

1. **Read ROLES.md, then HANDOFF.md, then AGENTS.md** before you change anything.
2. **Pick only a role whose Owner says `OPEN`.** Never take a role someone has already claimed. If no role is open, ask the founder.
3. **Claim it first:** replace `OPEN` with your name and the ISO date (for example `Owner: Jane Doe, 2026-12-06`), commit only that change (`ROLES: claim <role> (<name>)`), then start work.
4. **Claim each task too:** in TEAM-CHECKLIST.md set the task's Owner and `Status: in progress` and commit that before editing the task's files. One task per person at a time.
5. **Stay in your lane's files** (listed below). Files marked **shared** (`public/sim-preview/sim.js`, `public/sim-preview/index.html`, the fault engine in `vehicle/engine/` and its copies under `public/sim-preview/`, `sim.css`, `adaptive.*`, `gameux.*`) need coordination: write a line under "Coordination" in HANDOFF.md (who, which file, why, until when) before editing, keep the change small, and remove the line when you are done.
6. **Run the full test suite before every commit:** `scripts/test-all.sh --full` must end with `ALL CHECKS PASSED` (needs node 18+, python 3.10+, Playwright + Chromium). Add tests for what you build.
7. **Deploys:** only the founder approves anything going to main (Cloudflare Pages main) or Netlify. Deploys are scarce: at most one preview deploy per pass, at the end, and only when tests pass. Never deploy a broken build.
8. **Save as you go:** after each meaningful step: tests, commit, tag `save-<task>-<step>-<YYYY-MM-DD>`, and refresh HANDOFF.md (what was done, what is next, how the next person picks up, what the founder must decide).
9. **House rules** (from AGENTS.md): REMOVE NOTHING (enhance / move / collapse; ask the founder before removing anything); gold only for the scan tool; Go Mango `#E85920` sparingly; tap targets at least 44 px (46 where tests require); phone <= 600, tablet 601-1199, desktop >= 1200; 0 console errors; relative links; keep Firebase sign-in working; engine copies identical (`scripts/check-sync.sh`).

## Lane 1 · Media (lesson videos and slideshows)
- **Owner:** OPEN
- **Scope:** lesson videos, slideshows and the Watch-tab data that points at them.
- **Owns:** `public/gidipea-videos.js`, `public/gdp-player.js` (player only), lesson media assets and their sources outside the sim.
- **Founder rules:** lesson videos stay **private on YouTube until 20 lessons are done**; do not change video visibility or anything on YouTube without the founder (VID-01 is founder-only). **No TTS / narration / voice work** unless the founder approves it (TTS-01 is deferred).
- **Tasks:** VID-01 (prepare only; the founder publishes), LES-01 (lesson depth: slides / media side), TTS-01 (only if the founder reopens it).
- **Done when:** each lesson's video and slideshow plays in the Watch tab from relative links, captions / chapters match the lesson, nothing public on YouTube changed without the founder, full suite passes.

## Lane 2 · Game (Shop Bay features and jobs)
- **Owner:** OPEN
- **Scope:** game rules, scoring, jobs and tool behaviour in the Shop Bay sim.
- **Owns:** `public/sim-preview/` logic files: `car-stage.js`, `car-visuals.js`, `dmm.js`, `scantool.js`, `fusebox.js`, `diagram-tools.js`, `readout.js`; job / scenario data under `public/sim-preview/data/` and `vehicle/` (car data); game tests (`tests/test_game.py`, `test_tools.py`, `test_pprobe.py`, `test_frc.py`, `test_gameux.py`). **Shared:** `sim.js`, `index.html`, the fault engine.
- **Tasks:** FRC-09 to FRC-20; JOB-01 (drivetrain: ABS wheel-speed sensor codes C0030-C003B); JOB-02 (EV / hybrid jobs); further drivetrain jobs (with SVG-03 / SVG-06 wiring sheets); ANI-01 (animation pass); ENG-01 / ENG-02 when the founder assigns them.
- **Done when:** the task's acceptance in TEAM-CHECKLIST.md is met, every number still comes from the fault engine (none made up), engine copies identical, full suite passes, before / after shots for visible changes.

## Lane 3 · Art & Site (HD art, tool art, lesson site, launch)
- **Owner:** OPEN
- **Scope:** HD car / engine art, HD tool art, the lesson site restyle, launch and domain prep.
- **Owns:** `public/sim-preview/img/`, `hd.css`, `hd-tools.css`, `hd-tools.js`, `visual.css`, `tools/hd-art/` (art scripts, licences, provenance); lesson site styling (`public/index.html` look, `public/hark*.css`, `public/gdp-adaptive.css`); `public/_headers`, `public/site.json`. Firebase sign-in files (`public/firebase-config.js`) only with the founder's OK.
- **Tasks:** HD-3D-02 (real 3D car, blocked on free GPU quota: see tools/hd-art/README.md), HD-TOOLS-01 follow-ups, ILL-01 (illustration overhaul), UI-01 (gold only for the scan tool), DOM-01 (domain move prep), LEG-01 (legal pages), lesson-site restyle.
- **Done when:** art is unbranded, labelled illustrative where it is generated, licence + provenance written in tools/hd-art/README.md, vector fallback kept, page weight reported (iPad), hotspots and readings still on top, full suite passes.

## Coordination
Shared-file locks and hand-offs go in HANDOFF.md ("Coordination" section), not here. This file only changes when a role is claimed, released or redefined by the founder.
