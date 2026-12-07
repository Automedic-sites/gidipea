# THEMES-01 logo: trace public/gidipea-script-logo.png (unchanged) into a vector path. Needs: pip install potracer pillow numpy
# Usage (from the repo root): python3 tools/logo/trace.py && python3 tools/logo/make_variants.py
import os, numpy as np, potrace
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, '..', '..', 'public')
from PIL import Image, ImageFilter
im=Image.open(os.path.join(PUB, 'gidipea-script-logo.png')).convert('RGB')
S=2
im=im.resize((im.width*S,im.height*S),Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
a=np.asarray(im).astype(float)
# orange-ness: red minus blue
m=(a[:,:,0]-a[:,:,2])>90
bm=potrace.Bitmap(~m)
path=bm.trace(turdsize=40,turnpolicy=potrace.POTRACE_TURNPOLICY_MINORITY,alphamax=1.0,opticurve=True,opttolerance=0.25)
def f(v): return ('%.1f'%(v/S)).rstrip('0').rstrip('.')
d=[]
for c in path:
  sp=c.start_point; d.append('M%s %s'%(f(sp.x),f(sp.y)))
  for s in c.segments:
    if s.is_corner: d.append('L%s %s L%s %s'%(f(s.c.x),f(s.c.y),f(s.end_point.x),f(s.end_point.y)))
    else: d.append('C%s %s %s %s %s %s'%(f(s.c1.x),f(s.c1.y),f(s.c2.x),f(s.c2.y),f(s.end_point.x),f(s.end_point.y)))
  d.append('Z')
D=''.join(d)
# bbox
ys,xs=np.where(m); print('bbox',xs.min()/S,ys.min()/S,xs.max()/S,ys.max()/S,len(D))
open(os.path.join(HERE, 'logo_path.txt'),'w').write(D)
