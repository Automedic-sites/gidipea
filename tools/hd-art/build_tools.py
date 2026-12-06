# HD-TOOLS-01: turn the generated tool art (/workspace/work/hdtools-src/hdt-*.png) into small webp sprites in
# public/sim-preview/img/hd/tools/. Usage: python3 build_tools.py [src_dir] [out_dir]
import sys, os, numpy as np
from PIL import Image, ImageFilter
SRC = sys.argv[1] if len(sys.argv) > 1 else '/workspace/work/hdtools-src'
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '../../public/sim-preview/img/hd/tools')
os.makedirs(OUT, exist_ok=True)
def load(n): return np.array(Image.open(os.path.join(SRC, n)).convert('RGBA')).astype(np.float32)
def despill(a):
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    m = np.maximum(r, b); ex = np.clip(g - m, 0, 255)
    a[..., 1] = np.where(g > m, m, g)
    # strongly green pixels left by the keyer are the chroma-tinted contact shadow: make them a soft, dark, see-through shadow
    sh = ex > 40
    a[..., 0] = np.where(sh, 20, a[..., 0]); a[..., 1] = np.where(sh, 20, a[..., 1]); a[..., 2] = np.where(sh, 22, a[..., 2])
    a[..., 3] = np.where(sh, np.minimum(al, 70), al)
    return a
def bbox(al, thr=40, pad=2):
    ys, xs = np.where(al > thr); return max(xs.min() - pad, 0), max(ys.min() - pad, 0), xs.max() + pad + 1, ys.max() + pad + 1
def runs(al, thr=40, gap=12):
    col = (al > thr).sum(0) > 2; out = []; s = None; blank = 0
    for x, v in enumerate(col):
        if v:
            if s is None: s = x
            blank = 0
        elif s is not None:
            blank += 1
            if blank > gap: out.append((s, x - blank + 1)); s = None; blank = 0
    if s is not None: out.append((s, len(col)))
    return out
def save(a, name, fit=None, q=82, square=False):
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
    if fit: im.thumbnail(fit, Image.LANCZOS)
    if square:
        s = max(im.size); c = Image.new('RGBA', (s, s), (0, 0, 0, 0)); c.alpha_composite(im, ((s - im.size[0]) // 2, (s - im.size[1]) // 2)); im = c
    p = os.path.join(OUT, name); im.save(p, 'WEBP', quality=q, method=6); print(name, im.size, os.path.getsize(p))
def frame(n, name, thr):
    # the housing is dark rubber on a light studio sweep: key by brightness (the soft floor shadow stays out)
    # (flood-filled from the image border, so light parts inside the frame such as the gold trim stay)
    a = load(n); lum = a[..., :3] @ np.array([0.299, 0.587, 0.114], np.float32)
    light = lum >= thr; bg = np.zeros_like(light)
    bg[0, :] = light[0, :]; bg[-1, :] = light[-1, :]; bg[:, 0] = light[:, 0]; bg[:, -1] = light[:, -1]
    while True:  # grow the border-connected light region (numpy flood fill)
        g = bg.copy(); g[1:] |= bg[:-1]; g[:-1] |= bg[1:]; g[:, 1:] |= bg[:, :-1]; g[:, :-1] |= bg[:, 1:]; g &= light
        if (g == bg).all(): break
        bg = g
    m = (~bg).astype(np.uint8) * 255
    mi = Image.fromarray(m).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.2)); a[..., 3] = np.array(mi)
    x0, y0, x1, y1 = bbox(a[..., 3], 128, 0); save(a[y0:y1, x0:x1], name, fit=(640, 640), q=84)
# housings (9-slice frames)
frame('hdt-meter-frame.png', 'meter-frame.webp', 150)
frame('hdt-scan-frame.png', 'scan-frame.webp', 150)
# knob, jacks, probes, power probe, tray icons (chroma keyed already)
a = despill(load('hdt-knob.png')); x0, y0, x1, y1 = bbox(a[..., 3]); s = max(x1 - x0, y1 - y0); cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
save(a[cy - s // 2:cy + s // 2, cx - s // 2:cx + s // 2], 'knob.webp', fit=(220, 220), q=84)
a = despill(load('hdt-jacks.png'))
for (s0, s1), nm in zip(runs(a[..., 3]), ['jack-a', 'jack-com', 'jack-v']):
    b = a[:, s0:s1]; x0, y0, x1, y1 = bbox(b[..., 3]); save(b[y0:y1, x0:x1], nm + '.webp', fit=(96, 96), square=True)
a = despill(load('hdt-probes.png'))
for (s0, s1), nm in zip(runs(a[..., 3]), ['probe-red', 'probe-black']):
    b = a[:, s0:s1]; x0, y0, x1, y1 = bbox(b[..., 3]); save(b[y0:y1, x0:x1], nm + '.webp', fit=(64, 300))
a = despill(load('hdt-pprobe.png')); x0, y0, x1, y1 = bbox(a[..., 3]); save(a[y0:y1, x0:x1], 'pprobe.webp', fit=(560, 200))
a = despill(load('hdt-tray.png'))
for (s0, s1), nm in zip(runs(a[..., 3], thr=230, gap=20), ['tray-meter', 'tray-scan', 'tray-pprobe', 'tray-diagram', 'tray-repair']):
    b = a[:, s0:s1]; x0, y0, x1, y1 = bbox(b[..., 3], 100); b = b[y0:y1, x0:x1]
    if nm in ('tray-pprobe', 'tray-repair'):  # thin tools: lay them diagonally so they fill the tile
        im = Image.fromarray(np.clip(b, 0, 255).astype(np.uint8), 'RGBA').rotate(-40, Image.BICUBIC, expand=True); b = np.array(im).astype(np.float32)
        x0, y0, x1, y1 = bbox(b[..., 3], 100); b = b[y0:y1, x0:x1]
    save(b, nm + '.webp', fit=(112, 112), square=True)
