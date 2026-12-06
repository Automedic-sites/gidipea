# HD-3D-01: image -> GLB with Microsoft TRELLIS.2 (MIT) on its free Hugging Face Space. Usage: python3 trellis_try.py <img> <out.glb>
import sys, shutil, time, traceback
from gradio_client import Client, handle_file
img, out = sys.argv[1], sys.argv[2]
t = time.time()
try:
    c = Client('microsoft/TRELLIS.2', verbose=False)
    try: c.predict(api_name='/start_session')
    except Exception as e: print('start_session:', e)
    r = c.predict(image=handle_file(img), seed=1, resolution='512', decimation_target=100000, texture_size=1024, api_name='/generate_glb')
    print('result', r); p = r if isinstance(r, str) else (r.get('value') or r.get('path'))
    shutil.copy(p, out); print('OK', out, round(time.time() - t), 's')
except Exception as e:
    traceback.print_exc(); print('FAIL', repr(e)[:800], round(time.time() - t), 's')
