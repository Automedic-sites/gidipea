> **New here? Read [ROLES.md](ROLES.md) first, pick an open role.**
>
> **Owner portal integration (for the AI / person building it): read [OWNER-PORTAL.md](OWNER-PORTAL.md).**

# Gidipea: guide for AI agents and collaborators

## START HERE

You received this project as a zip. Read these, in order, before you change anything:

0. **HANDOFF.md** (top level): where the last agent stopped, what is live vs preview, next steps. Refreshed at every checkpoint.
1. **This file (AGENTS.md).** What the project is, the rules, and how to test and deploy.
2. **TEAM-CHECKLIST.md.** Every open task, its status and owner. Pick one task only.
3. **HANDOFF-INSTRUCTIONS.md.** Step-by-step notes for the task you picked.
4. **CHANGELOG.md.** What changed recently, so you don't redo it.
5. The files your task touches. Each source file starts with a short header comment.

**How to return your work.** Send back one zip that holds:
- only the files you changed or added, at the same paths relative to the source root (for example `public/sim-preview/sim.js`), plus a `DELETED.txt` listing any removed file (removals need the founder's OK, see the REMOVE NOTHING rule),
- a new entry at the top of `CHANGELOG.md` (date, your name or tool, task ID, what changed, what tests you ran and their results),
- `TEAM-CHECKLIST.md` with your task's status, owner and notes updated,
- a short `RETURN-NOTES.md`: the base version you started from (the newest CHANGELOG entry in the zip you received), anything left unfinished, and known issues.

Do not reformat or rewrite files you did not need to touch. Small, focused diffs merge cleanly; whole-file rewrites overwrite other people's work.

---

## What the project is

**Gidipea** ("Gee-Dee-pee") is a learning site for automotive technicians, from first-day beginners up. It has two parts that share one player profile:

- **The lesson site** (`public/index.html`): tracks of lessons (Foundations, Electrical, Diagnostics, Drivetrain, EV/Hybrid), each with Read / Slides / Watch modes and a quiz. One rank, XP and day streak; daily work orders; each lesson is a quest: Study it, Pass the check (80%), Prove it in the Shop Bay.
- **The Shop Bay** (`public/sim-preview/`): a diagnostic game. A customer brings a broken car; you use a multimeter, scan tool, Power Probe and wiring diagrams on a virtual "Gidipea Reference Vehicle", find the fault and repair it. Scoring is on diagnosis path, book time, hints and comebacks.

The feel we want: a world you step into, gamer mechanics around a real learning core. Not VR.

Live site today: https://gidipea.netlify.app (Shop Bay at `/sim-preview/`). Hosting is moving to **Cloudflare Pages** (project `gidipea`, direct upload); Netlify stays as the backup. See "How to deploy". Static files only, no build step, no backend except Firebase (Google sign-in + Firestore). Progress is stored in the browser (localStorage); signed-in players' progress is also kept in Firestore `users/{uid}` (SIGNIN-SYNC-01, `public/gdp-sync.js`, rules in `docs/firestore.rules`).

## File and folder map (paths relative to the source root)

```
AGENTS.md                 this guide (README.md is a copy)
TEAM-CHECKLIST.md         shared task list: claim tasks here
HANDOFF-INSTRUCTIONS.md   how to do each open task
CHANGELOG.md              newest first
public/                   EVERYTHING the website serves (this folder is what gets deployed)
  index.html              the lesson site: one page, views switched by URL hash (#home, #learn, #library,
                          #profile = "Your garage", #lesson/<id>). Inline scripts, each block has a header comment.
  gidipea-lessons.js      lesson content: window.GDP_LESSONS keyed by lesson id (steps, labs, safety, glossary, quiz)
  gidipea-videos.js       Watch-tab data: window.GDP_VIDEOS keyed by lesson id (YouTube id, release time, chapters)
  gdp-player.js           shared player layer for BOTH apps: rank/XP/streak, daily work orders, lesson quests,
                          practice links, toasts. localStorage key "gdp-player"
  firebase-config.js      PUBLIC Firebase web config (safe to ship; it is not a secret)
  owner-config.js         OWNER-LINK-01: OWNER_PORTAL_URL + OWNER_EMAILS (the one file to edit; see OWNER-PORTAL.md)
  owner-link.js           OWNER-LINK-01: shows the "Owner portal" link to owners only (client-side visibility, not access control)
  gdp-sync.js             SIGNIN-SYNC-01: signed-in players' progress synced to Firestore users/{uid} (merge never loses progress;
                          localStorage stays the offline copy; guests untouched). Used by index.html and sim-preview/signin.js
  gdp-adaptive.css        UI-IPAD: phone / tablet / desktop spacing for the lesson site (loaded after index.html's inline styles)
  hark-*.css / hark-*.js  the UI component kit the site was built on (cards, hero, charts). Keep the names; index.html links them
  chart.js, datalabels.js vendored third-party libraries (Chart.js + datalabels plugin); don't edit
  _headers                response headers (keeps /sim-preview/* out of search engines); same file format on Cloudflare Pages and Netlify
  site.json               site metadata
  *.png                   logos and the Torque mascot avatar
  sim-preview/            the Shop Bay game
    index.html            game markup: header HUD, bay (start) screen, job screen, tool panels, overlays
    sim.js                all game logic and UI (sections marked with "// ----" headers)
    sim.css               game styles (CSS variables at the top)
    adaptive.css / .js    UI-IPAD: device layouts (phone <= 600, tablet 601-1199 portrait / landscape, desktop >= 1200; body[data-lay]),
                          Details toggles (ticket, Torque, meter spec & notes, tool explanations). Loaded after sim.css / sim.js
    car-stage.js          CAR-01/02 + VIS-01/02: the HD plan-view car (snug camera fit, part picker, build variants, lamps, dash)
    car-visuals.js        VIS-02: fault-engine scenario -> what the car shows (build, lamps, dash lamps, corrosion, fans, rough idle)
    visual.css            VIS-01: shaded palette / material layer (after adaptive.css)
    gameux.css / .js      UX-GAME-01: game HUD layer, loaded LAST: crisp radii + one button system, objective tracker in the HUD
                          (Job card > Verify > Diagnose > Repair > Verify fix > Payout), one next action in the tool hotbar (#gx-next)
                          with its target glowing in place, hotbar keys 1-5, Torque's reaction as a notification in the tracker strip
    car-clarity.css / .js CAR-CLARITY-01: minimize controls on every panel around the car, Clear view, session memory (loaded last)
    signin.css / .js      SIGNIN-SYNC-01: Sign in / account chip in the Shop Bay HUD (Firebase loaded lazily; same Google popup)
    touch-pan.css / .js   TOUCH-PAN-01: the car view owns touch (drag pans, pinch zooms, double-tap, 46 px recenter, clamp, iOS no-bounce); mouse drag + wheel
    section-focus.css/.js SECTION-FOCUS-01: Car | Wiring | Tools | Both view switch (46 px), the chosen section full width / height, session memory
    tool-shape.css / .js  TOOL-SHAPE-01 + TOOL-NAMES-01: real tool silhouettes (SVG clip paths + shaped shadows), tray silhouettes, Gidipea tool names
    mech-bay.css / .js    MECH-TESTS-01: Mech Bay (?mech=1): hands-on tests (smoke, cooling pressure + cap, block test, leak-down,
                          charging, wobble + play), lesson diagrams, job screen, XP; GDPMechBay.shake(dx,dy) for the gamepad layer
    gdp-mech-engine.js    SERVED COPY of the Mech engine (must equal vehicle/engine/gdp-mech-engine.js; data/engine/mech-jobs.json too)
    brand-filter.js       TOOL-NAMES-01: rewrites real brand names in engine / data text on screen (loaded first; data files unchanged)
    hd.css                HD-3D-01: HD art mode for the car stage (generated, illustrative art in img/hd/; vector car one tap away via the HD toggle)
    diagram-tools.js      DIA-01: wiring diagram pinch / double-tap zoom, wire highlight (car-data colour + function),
                          full screen, Apple Pencil marks / hover / precise pins
    gdp-fault-engine.js   SERVED COPY of the fault engine (must equal vehicle/engine/gdp-fault-engine.js)
    data/gidipea-car.json minified SERVED COPY of vehicle/gidipea-car.json (must be equal as JSON)
    data/engine/*.json    SERVED COPIES of vehicle/engine/fault-templates.json and gdp-dtc-subset.json
    svg/<config>/*.svg    wiring sheets generated by vehicle/gen_svg.py (+ svg/index.json)
    img/                  Torque mascot poses (webp)
vehicle/                  the Gidipea Reference Vehicle: SOURCE of truth for car data and the engine
  gidipea-car.md          the spec (systems, modules, CAN topology, naming)
  SCHEMA.md               format of gidipea-car.json
  SOURCED-SPECS-*.md      where every real-world number comes from
  gen_car.py              GENERATES gidipea-car.json. Edit this, never the JSON by hand
  gidipea-car.json        the car data model (generated)
  validate.py             checks the car data (python3 vehicle/validate.py)
  gen_svg.py              generates wiring sheets from the car data (needs Inter fonts, see HANDOFF)
  engine/
    gdp-fault-engine.js   the fault engine (plain JS, works in browser and node)
    fault-templates.json  fault templates, monitors, behaviour tables (faults are data)
    gdp-dtc-subset.json   DTC titles used by the engine (built by build-dtc-subset.js)
    gdp-mech-engine.js    MECH-TESTS-01: Mech Bay job engine (31 hands-on fault templates, config-aware; browser + node)
    mech-jobs.json        Mech Bay data: faults, specs, sources MS1-MS10, tools, repairs (numbers: docs/SOURCES-MECH.md)
    gen-scenarios.js      scenario generator + realism checks
    scenario-catalog.json generated catalog
    test.js               engine tests (node vehicle/engine/test.js)
    README.md             engine API and design notes
data/obdex/               generic OBD-II code list (OBDex, CC0). Used by validate.py and build-dtc-subset.js
tests/                    browser tests (Python + Playwright). Output goes to tests/out/ (not shipped)
  test_review.py          site + loop checks: overflow at 375/820/1280, tap targets, quests, quiz, garage (75 checks)
  test_game.py            long Shop Bay game loops: core, fuse, visual, overhaul parts, iPad + desktop
  test_sim.py             older Shop Bay smoke test
  test_frc.py             Ferrari-critique fixes (FRC-xx), own server on port 8781 (runs in --full)
  test_adaptive.py        UI-IPAD / CAR-02 / DIA-01: layouts at 375, 820x1180, 1180x820, 1280, 1440; car tap keeps scroll; diagram + pen (port 8799)
  test_visual.py          VIS-01/02: car fills its stage, headlight-out lamp dark then lit after the fix, corrosion, variants, dash (port 8802)
  test_gameux.py          UX-GAME-01: tracker + next action walk the whole job loop, reaction in the strip, no LCD overlap, radii, keys (port 8807)
  car_visuals_map.js      VIS-02 report: which jobs show a visible symptom on the car (node tests/car_visuals_map.js)
  test_carclarity.py      CAR-CLARITY-01: crisp zoom + HD->vector swap, declutter, collapse controls, Clear view (port 8831)
  test_owner.py           OWNER-LINK-01: owner portal link visibility, relative URL, 46 px (port 8833)
  test_sync.py            SIGNIN-SYNC-01: header Sign in at tablet widths, Shop Bay account chip, sync end to end with a fake Firebase (port 8841)
  test_sync_merge.js      SIGNIN-SYNC-01: node unit test of the progress merge (node tests/test_sync_merge.js)
  test_hd.py              HD-3D-01: HD art on by default, toggle + memory, engine sprite per build, symptoms on top, image-fail fallback (port 8815)
  test_mech_engine.js     MECH-TESTS-01: node, every v1 config x mech fault: solvable, comebacks, diagnosable, sourcing, no brands
  test_mech_bay.py        MECH-TESTS-01: Mech Bay UI at 390/768/1024/1280 x themes 1-3, drawings, keyboard, loop, reduced motion (port 8867;
                          parts t1 t2 t3 loop rm)
  shots.py                screenshot helper (python3 tests/shots.py after)
tools/hd-art/             how the HD car art was made (render, key, weight, shots, 3D attempt); not served
scripts/
  check-sync.sh           verifies the two engine/data copies are identical
  sync-engine.sh          copies vehicle/ engine + data into public/sim-preview/, then checks
  test-all.sh             runs every pre-deploy check (--full adds the long game loops)
  make-zip.sh             builds a clean handoff zip
firebase.json, .firebaserc  Firebase project pointer (hosting is Cloudflare Pages / Netlify, not Firebase)
```

## The two engine copies (important)

The fault engine and its data exist twice: the **source** in `vehicle/` and the **served copy** in `public/sim-preview/`. The browser can only load files inside `public/`, so the copy is required.

- Edit only the `vehicle/` side, then run `scripts/sync-engine.sh` (copies and verifies).
- `scripts/check-sync.sh` must print all OK before any deploy or handoff.
- After any engine or car-data change, run `node vehicle/engine/test.js` (all checks must pass; it takes about 2 minutes) and `python3 vehicle/validate.py` (must say PASS, 0 errors).
- `gidipea-car.json` is generated: change `vehicle/gen_car.py`, run `python3 vehicle/gen_car.py`, then validate and sync.

## How to test

Requirements: Node 18+, Python 3.10+, and for browser tests `pip install playwright` then `python -m playwright install chromium`.

```
scripts/test-all.sh            # sync check + engine tests + car validation + site review (75 checks)
scripts/test-all.sh --full     # also the long Shop Bay loops (tests/test_game.py all parts)
python3 -m http.server 8000 --directory public   # then open http://localhost:8000/ and /sim-preview/
```

Before any deploy, all of these must hold (note: tests/test_pprobe.py and later tool tests run in `--full`):
- every test above passes;
- **0 console errors** on Home, Learn, a lesson, Your garage and the Shop Bay (in a sandbox without internet, failed loads of Google Fonts and the Firebase CDN are expected and may be ignored);
- **no horizontal overflow** at 375 px (phone), 820x1180 (iPad) and 1280 px (desktop);
- **every tap target is at least 44x44 px** (inline text links inside paragraphs are the only exception);
- the full loop still works: open a lesson, pass the quiz, follow "Prove it" into the Shop Bay, fix the car, see the quest complete.

## How to deploy

**DEPLOY FREEZE (founder, 2026-12-05): no deploys anywhere (Cloudflare Pages or Netlify) until the founder says he is ready.** **Update 2026-12-06: the founder lifted the freeze for this release only ("make Shop Bay live", Shop Bay go-live, CF Pages production `ed4aef51`). Future deploys still need the founder's go.** Until then: commit, test, and build zips only (`scripts/make-zip.sh` for the team zip, plus a zip of the contents of `public/` for the founder to upload).

Hosting is **Cloudflare Pages**, project **gidipea**, by **direct upload** (no Git integration, no build step). **Netlify** (site `gidipea`, https://gidipea.netlify.app) is kept as the backup host. When the founder lifts the freeze:
1. Run `scripts/test-all.sh --full` and fix anything red.
2. Build the upload: a zip of the **contents of `public/`** (`index.html` at the zip's top level), for example `cd public && zip -qr ../../gidipea-deploy.zip .`.
3. **Cloudflare Pages (primary):** Workers & Pages, project `gidipea`, Create deployment (direct upload), then drop the zip or the `public/` folder. CLI alternative: `npx wrangler pages deploy public --project-name=gidipea` from the source root. `_headers` works the same way on Pages.
4. **Netlify (backup only):** Sites, gidipea, Deploys, "Deploy manually", then drop the same zip; or `netlify deploy --prod --dir=public`.
5. Check the live home page and `/sim-preview/` load with 0 console errors, and that Google sign-in opens on the live domain. The Cloudflare Pages domain (the project's `*.pages.dev` address and any custom domain) must be in Firebase Authorized domains first (see below).
6. Add the deployment ID and the host to your CHANGELOG entry.

Only the founder (or an agent the founder authorises) deploys to production. Never deploy a half-finished or failing state.

## Firebase sign-in

Google sign-in uses Firebase Authentication (project `gidipea-869ee`, config in `public/firebase-config.js`, which is public by design). Sign-in only works on domains listed in Firebase console, Authentication, Settings, **Authorized domains** (today: gidipea.netlify.app and localhost). Before Cloudflare Pages goes live, the founder must add its domain (the project's `*.pages.dev` address, and any custom domain) there. Per-deployment preview URLs (on Pages or Netlify) and any new custom domain must be added too, or the Google pop-up fails. Do not change the Firebase config or remove the guest-mode fallback.

## Rules (non-negotiable)

1. **REMOVE NOTHING.** Enhance, move, collapse, regroup or rename only. Keep every hint, explanation, safety note and spec citation. If something must go, ask the founder first and record it.
2. **Don't invent specs.** Every real-world number (volts, ohms, amps, pressures, thresholds) must come from a cited source already in the project (`vehicle/SOURCED-SPECS-*.md`, the `sources` in `gidipea-car.json`, lesson citations) or a new source you cite. Simulator design choices must be labelled as design, not fact. Keep SRS and high-voltage safety notes.
3. **Relative paths only.** No hard-coded `gidipea.netlify.app` (or any absolute site URL) in html/js/css. The site is moving to its own domain. Links into lessons use `#lesson/<id>`; from the Shop Bay use `../#lesson/<id>`; into the game use `sim-preview/`.
4. **Mobile-first.** Design at 375 px first, then check 820x1180 and 1280. Tap targets 44 px or more.
5. **No minified-only sources.** Every file you add must be readable source with a short header comment (what it is, who uses it).
6. **One player store.** Rank/XP/streak/challenges go through `public/gdp-player.js`. Don't start a parallel XP system.
7. **Don't touch** narration/TTS voice, video visibility, or anything on YouTube. Those are handled by the founder.
8. Keep Firebase Google sign-in working on the live domain (gidipea.netlify.app today; the Cloudflare Pages domain once it is authorised in Firebase).
9. **No deploys without the founder's go** (freeze lifted for the 2026-12-06 go-live release only; see How to deploy).

## Design rules

- Style: **industrial modernism**, editorial / technical-docs look. Clean grids, mono labels, generous whitespace, technical-illustration quality (no clip art).
- Colours: charcoal `#16181B` (ink) and warm off-white `#F6F3EE` (paper), card `#FFFDF9`, lines `#D3C9B8`. **Go Mango `#E85920`** sparingly, for the one primary action and key accents. Green `#2F7D4F` / `#15803D` for done/pass, red `#DC2626` for out-of-spec.
- **Gold is reserved for the scan tool** (scanner UI and the gold logo used with it). Don't use gold elsewhere. (Known inconsistency: the Power Probe currently uses a yellow accent; see TEAM-CHECKLIST.)
- Fonts: **Inter** (400-800) for text, **JetBrains Mono** for labels, codes, readings and numbers.
- Motion: purposeful and short; always honour `prefers-reduced-motion`.
- The mascot is **Torque**, a black-footed cat in a charcoal mechanic uniform with mango trim. He hosts, hints and reacts.

## Merging work back without overwriting others

Several AIs and the founder work on this at once.
- **Claim first.** In TEAM-CHECKLIST.md set your task to `in progress` with your name as owner before editing. If a task is already claimed, pick another.
- **One task per change.** One task per branch (if using git) or per returned zip. Don't mix unrelated fixes.
- **Start from the latest version** and note its newest CHANGELOG entry in RETURN-NOTES.md as your base.
- **Touch the fewest lines.** Add new code in new, clearly named functions or files (for example `public/sim-preview/fusebox.js`) and hook them in with small edits, rather than rewriting big shared files like `sim.js`, `sim.css` or `index.html`.
- **Whoever merges** compares each returned file with the current version (git diff, or a three-way merge against the base version). If the same lines changed on both sides, merge by hand and keep both intents; never drop the other change silently. Re-run `scripts/test-all.sh` after every merge.
- **Engine changes** are the riskiest: only one person changes `vehicle/engine/` at a time (mark it in the checklist), and always run sync + both engine checks.
- If git is in use: branch name `task/<ID>-short-name`, commit message `<ID>: what changed`, and rebase on main before asking for a merge.

## Current state (2026-12-05)

- Live deploy: Netlify `6b13eb216179bde2d5fd3027` (PP-02, 2026-12-05 5:44 AM ET). GAM-03 and the FRC fixes are committed and tested but NOT deployed (Netlify credits ran out; then the founder froze deploys while hosting moves to Cloudflare Pages). The tested upload zip is work/gidipea-deploy-ferrari.zip. Check CHANGELOG.md for the newest state.
- Shipped: unified rank/XP/streak (gdp-player.js), "Your garage" page with rank path and quest board, daily work orders, lesson quests (Study, Check, Prove) with practice links into the Shop Bay, glossary and tap-to-explain terms, quiz pass mark and review, jump bar, Shop Bay fixes (hints, ground leads, search, level picker, How to play).
- Engine v0.1.3: 2,857 engine checks pass; validate.py PASS (0 errors, 0 warnings); site review 75/75.
- The Drivetrain and EV/Hybrid lesson quests have only 2 steps because the Shop Bay has no jobs for those systems yet.

## Next tasks

See TEAM-CHECKLIST.md for the full list. Founder priority order (2026-12-05):
1. Power Probe can't read voltage (bug).
2. Realistic scan tool, multimeter and Power Probe look and behaviour (Topdon / Thinkcar / Autel style).
3. Interactive, animated fuse box tied into fuse faults.
4. Visible car with zoom-to-test-point and more animation.
5. Then weekly challenges, badges, the one-more-job nudge, and Drivetrain/EV Shop Bay jobs.
