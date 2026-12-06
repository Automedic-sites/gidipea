"""CAR-CLARITY-01 (2026-12-05): remove the faint fake lettering the image generator painted on the inline-4 block casting.
Usage: python3 tools/hd-art/mask_lettering.py [src.webp] [out.webp]   (default: public/sim-preview/img/hd/engine-i4.webp in place)
Fills the lettering box row by row with a blend of the clean metal on either side, adds fine grain, feathers the edge.
Run it again after regenerating engine-i4 with build_assets.py (the box below is for the current sprite, 1033 x 1024 px)."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC = sys.argv[1] if len(sys.argv) > 1 else 'public/sim-preview/img/hd/engine-i4.webp'
OUT = sys.argv[2] if len(sys.argv) > 2 else SRC
BOX = (410, 482, 736, 775)  # x0, x1, y0, y1 of the lettering on the block face
im = Image.open(SRC).convert('RGBA'); a = np.asarray(im).astype(float); out = a.copy()
x0, x1, y0, y1 = BOX
for y in range(y0, y1):
    L = a[y, x0 - 5:x0 - 1, :3].mean(0); R = a[y, x1 + 1:x1 + 5, :3].mean(0)
    for x in range(x0, x1):
        t = (x - x0) / (x1 - x0); out[y, x, :3] = L * (1 - t) + R * t
out[y0:y1, x0:x1, :3] += np.random.default_rng(7).normal(0, 5, (y1 - y0, x1 - x0))[..., None]
res = Image.fromarray(np.clip(out, 0, 255).astype('uint8'))
m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rectangle((x0 + 2, y0 + 2, x1 - 2, y1 - 2), fill=255); m = m.filter(ImageFilter.GaussianBlur(2.5))
Image.composite(res, im, m).save(OUT, 'WEBP', quality=82, method=6); print('wrote', OUT)
