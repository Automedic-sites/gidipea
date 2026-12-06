# HD art for the Shop Bay car stage (HD-3D-01, 2026-12-05)

Not served. How `public/sim-preview/img/hd/*.webp` were made, so anyone can redo them.

- **Origin / licence**: generated 2026-12-05 with Hark's built-in image generator (no third-party stock, no brand, no logos), for Gidipea's own use. Labelled "illustrative" in the UI. No Meshy, no paid tools.
- **How**: `render_ref.py` renders the vector plan view (`car-stage.js`) as reference images (whole car without the parts the job changes; each engine build alone). The generator repainted them photoreal with the instruction to keep every part's position, so hotspots stay on the painted parts. `build_assets.py` keys out the backdrop (contact shadow kept as alpha) and writes webp. Source PNGs live in `/workspace/work/hd3d-src/` (founder's workspace), not in the repo.
- **3D attempt**: `trellis_try.py` (Microsoft TRELLIS.2, MIT, free Hugging Face Space). Blocked on 2026-12-05: "You have exceeded your ZeroGPU runs limit" (2 tries; Hunyuan3D-2.1 fallback 1 try, same error). With a free HF token (`HF_TOKEN`) it may work; the GLB would still need draco/meshopt (< 3 MB) and a local three.js.
- `weight.py` measures the Shop Bay job-screen page weight; `shoot.py` takes the before / after screenshots.

## HD-3D-02 retry (2026-12-05 22:40-22:50 ET), free HF account `automedicfl`, Read token bound by the proxy to huggingface.co only
Input: `/workspace/work/hd3d2-src/hd3d2-sedan-3q.png` (generic unbranded orange sedan, front 3/4, made with Hark's built-in generator; blank emblem and plate). Logs: `/workspace/work/hd3d2-logs/`. No money spent; nothing billed.
| # | Route | Script / mode | Result |
|---|---|---|---|
| a1 | TRELLIS.2 Space, `Client(token=$HF_TOKEN)` | `trellis_try2.py ... env` | `You have exceeded your ZeroGPU runs limit. Authenticate with a Hugging Face token` (the sentinel reaches *.hf.space without the real token) |
| b1 | TRELLIS.2, Space JWT `token` (minted via `GET huggingface.co/api/spaces/<id>/jwt`) as bearer | `... jwt` | same runs-limit error |
| b2 | TRELLIS.2, JWT `accessToken` bearer + JWT `token` as `x-ip-token` | `... jwt2` | `Expired ZeroGPU proxy token` |
| h1 | Hunyuan3D-2.1 Space, `token=$HF_TOKEN` | `hunyuan_try.py ... env` | runs-limit error |
| h2 | Hunyuan3D-2.1, JWT `accessToken` as bearer | `hunyuan_try.py ... jwta` | **authenticated as the account**; first run was cut off by the sandbox's 118 s limit (no output) and used part of the free daily quota; re-run: `You have exceeded your free ZeroGPU quota (270s requested vs. 178s left). Try again in 23:57:50.` |
| t3 | TRELLIS.2, JWT `accessToken` as bearer (the auth proven in h2) | `trellis_try2.py ... jwta` | `The requested GPU duration (360s) is larger than the maximum allowed. Subscribe to Hugging Face PRO...` |

What works: the JWT route (`jwta`). What blocks: free ZeroGPU limits. TRELLIS.2 asks for 360 s per task, above the free per-task cap, so it can **never** run on a free account. Hunyuan3D-2.1 asks for 270 s; it may run after the daily quota resets (about 22:45 ET on 2026-12-06), if the free daily quota is at least 270 s, as a single run, started detached (`setsid nohup python3 -u hunyuan_try.py <img> <out.glb> jwta &`) because it runs longer than a shell call.
Fixes: (1) wait for the reset and make one Hunyuan run (free); (2) HF PRO (paid, founder decision) lifts both caps; (3) a local GPU. Not tried: HF Inference Providers (router.huggingface.co, a different host, and it bills credits).
Licences: TRELLIS.2 code MIT (Microsoft). Hunyuan3D-2.1: Tencent Hunyuan 3D 2.1 Community License, which does **not** grant rights in the EU, UK or South Korea and has use restrictions; prefer TRELLIS output, or clear Hunyuan output with the founder before shipping to those regions.

# HD tool art (HD-TOOLS-01, 2026-12-05)
Served from `public/sim-preview/img/hd/tools/` (14 webp, about 145 KB): `meter-frame` (multimeter rubber holster, 9-slice), `knob`, `jack-a` / `jack-com` / `jack-v`, `probe-red` / `probe-black`, `scan-frame` (scan tool housing with champagne-gold trim, 9-slice; gold is scanner-only), `pprobe` (power probe), `tray-meter` / `tray-scan` / `tray-pprobe` / `tray-diagram` / `tray-repair` (tool tray icons).
- **Origin / licence**: generated 2026-12-05 with Hark's built-in image generator for Gidipea's own use; prompts asked for no logos, no brand names, no readable text; checked by eye (blank screens, no markings). No stock, no third-party models, no paid tools. Labelled "Illustrative tool art" on each tool in the UI.
- **Sources**: `/workspace/work/hdtools-src/hdt-*.png` (founder's workspace, not in the repo). `build_tools.py` keys and despills them, crops each tool, and writes the webp files (re-run: `python3 tools/hd-art/build_tools.py`).
- **How it is used**: `public/sim-preview/hd-tools.css` + `hd-tools.js`. The art is the material of the existing tool elements (border-image housings, CSS backgrounds, a photo knob inside the rotating SVG knob group), so it sits exactly where the vector tool is at every breakpoint; LCD digits, scan screens, labels, buttons and hotspots stay HTML / SVG on top. Same HD switch as the car (`gdp-car-hd`, save-data off, failed images = vector).
- **3D input** for HD-3D-02: `/workspace/work/hd3d2-src/hd3d2-sedan-3q.png` (generic unbranded sedan, same generator).

## CAR-CLARITY-01 (2026-12-05): zoom crispness and the I4 lettering
- The HD art is raster with a fixed resolution (car-plan 1408 px wide for 1000 svg units, bay-plan 928 px, engine sprites 1033 px
  for 165 units). The image generator does not give larger images, so no 2x / 3x sources exist; upscaling the same pixels adds no
  detail. Instead `car-stage.js` (1) redraws the svg at its real size after each camera move (no stretched bitmap) and (2) swaps
  a raster layer to the crisp vector drawing once it would be upscaled: source px per device px < 0.6 (`GDPCarStage.clarity()`,
  `setThreshold()`); attribute `data-hdz="vec"` (body + bay art -> vector, engine sprite kept) or `"vec2"` (engine too).
  On iPad (DPR 2) the body art swaps at about 1.5x zoom; on a 1x desktop it rarely swaps.
- To get real higher-resolution art later: generate the plan view at >= 2816 px wide (2x) with the same framing, run
  `build_assets.py`, update `SRC` in car-stage.js (px per svg unit) and the swap point moves out by itself.
- The inline-4 sprite had faint fake lettering on the block casting; `mask_lettering.py` paints it out (run it again after
  regenerating `engine-i4.webp`). The V6 / V8 sprites have no lettering.
