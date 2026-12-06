# HD-3D-01: turn the generated art into served assets (webp with alpha). Usage: python3 build_assets.py
import numpy as np
from PIL import Image
from scipy import ndimage
OUT = '/workspace/work/fbdeploy/public/sim-preview/img/hd/'
import os; os.makedirs(OUT, exist_ok=True)
def key_bg(im, tol=60):
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    edge = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]); bg = np.median(edge, axis=0)
    d = np.sqrt(((a - bg) ** 2).sum(-1))
    near = d < tol
    lab, n = ndimage.label(near)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    R = np.isin(lab, list(border))
    lum = a.mean(-1); blum = bg.mean()
    shadow = np.clip((blum - lum) / 70.0, 0, 1) * 0.75     # darker than the backdrop = contact shadow
    alpha = np.where(R, shadow, 1.0)
    rgb = np.where(R[..., None], 0.0, a)                     # shadow pixels become black with alpha
    out = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    print('bg', bg.round(), 'keyed', round(R.mean() * 100, 1), '%')
    return Image.fromarray(out, 'RGBA')
base = key_bg(Image.open('hd-base-1.png'))
base.save(OUT + 'car-plan.webp', 'WEBP', quality=84, method=6)
Image.open('hd-bay-detail.png').convert('RGB').save(OUT + 'bay-plan.webp', 'WEBP', quality=82, method=6)  # clipped to the body shell in the SVG, so no keying
for n in ['i4', 'v6', 'v8']:
    im = Image.open(f'hd-eng-{n}.png').convert('RGBA')
    im.save(OUT + f'engine-{n}.webp', 'WEBP', quality=84, method=6)  # native 1033 x 1024: sharp at the 3.8x zoom
# car-3q (three-quarter render) kept as source art only: /workspace/work/hd3d-src/hd-car-3q.png (not served)
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(OUT + f) // 1024, 'KB', Image.open(OUT + f).size)
