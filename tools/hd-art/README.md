# HD art for the Shop Bay car stage (HD-3D-01, 2026-12-05)

Not served. How `public/sim-preview/img/hd/*.webp` were made, so anyone can redo them.

- **Origin / licence**: generated 2026-12-05 with Hark's built-in image generator (no third-party stock, no brand, no logos), for Gidipea's own use. Labelled "illustrative" in the UI. No Meshy, no paid tools.
- **How**: `render_ref.py` renders the vector plan view (`car-stage.js`) as reference images (whole car without the parts the job changes; each engine build alone). The generator repainted them photoreal with the instruction to keep every part's position, so hotspots stay on the painted parts. `build_assets.py` keys out the backdrop (contact shadow kept as alpha) and writes webp. Source PNGs live in `/workspace/work/hd3d-src/` (founder's workspace), not in the repo.
- **3D attempt**: `trellis_try.py` (Microsoft TRELLIS.2, MIT, free Hugging Face Space). Blocked on 2026-12-05: "You have exceeded your ZeroGPU runs limit" (2 tries; Hunyuan3D-2.1 fallback 1 try, same error). With a free HF token (`HF_TOKEN`) it may work; the GLB would still need draco/meshopt (< 3 MB) and a local three.js.
- `weight.py` measures the Shop Bay job-screen page weight; `shoot.py` takes the before / after screenshots.
