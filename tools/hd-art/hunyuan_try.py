# HD-3D-02 fallback: image -> GLB with Tencent Hunyuan3D-2.1 free HF Space (Tencent Hunyuan Community License: NOT licensed in the EU, UK or South Korea).
# Usage: python3 hunyuan_try.py <img> <out.glb> <mode>  mode = env (token=$HF_TOKEN) | jwta (Space JWT 'accessToken' minted on huggingface.co as bearer). Never prints a token.
import os, sys, shutil, time, traceback, json, urllib.request
from gradio_client import Client, handle_file
img, out, mode = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else 'env')
SPACE = 'tencent/Hunyuan3D-2.1'
t = time.time()
try:
    if mode == 'env': tok = os.environ['HF_TOKEN']
    else:
        req = urllib.request.Request(f'https://huggingface.co/api/spaces/{SPACE}/jwt', headers={'Authorization': 'Bearer ' + os.environ['HF_TOKEN']})
        tok = json.load(urllib.request.urlopen(req, timeout=30))['accessToken']
    print('mode', mode, 'token len', len(tok))
    c = Client(SPACE, token=tok, verbose=False)
    r = c.predict(image=handle_file(img), mv_image_front=None, mv_image_back=None, mv_image_left=None, mv_image_right=None,
                  steps=30, guidance_scale=5, seed=1234, octree_resolution=256, check_box_rembg=True, num_chunks=8000, randomize_seed=False, api_name='/generation_all')
    print('result', str(r)[:400])
    files = [x for x in r if isinstance(x, (str, dict))][:2]
    p = files[1] if len(files) > 1 else files[0]
    p = p if isinstance(p, str) else (p.get('value') or p.get('path'))
    shutil.copy(p, out); print('OK', out, os.path.getsize(out), round(time.time() - t), 's')
except Exception as e:
    traceback.print_exc(); print('FAIL', repr(e)[:800], round(time.time() - t), 's')
