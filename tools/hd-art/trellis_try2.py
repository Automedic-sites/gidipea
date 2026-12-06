# HD-3D-02: image -> GLB with Microsoft TRELLIS.2 (MIT) on its free HF Space, with auth.
# Usage: python3 trellis_try2.py <img> <out.glb> <mode>   mode = env (token=$HF_TOKEN) | jwt (Space JWT 'token' minted on huggingface.co) | jwt2 (JWT 'accessToken' as bearer + 'token' as x-ip-token) | jwta (JWT 'accessToken' as bearer: WORKS, uses the account's free ZeroGPU quota)
# Never prints a token.
import os, sys, shutil, time, traceback, json, urllib.request
from gradio_client import Client, handle_file
img, out, mode = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else 'env')
SPACE = os.environ.get('SPACE', 'microsoft/TRELLIS.2')
def space_jwt():
    # GET https://huggingface.co/api/spaces/<id>/jwt ; the proxy adds the real token on huggingface.co
    req = urllib.request.Request(f'https://huggingface.co/api/spaces/{SPACE}/jwt', headers={'Authorization': 'Bearer ' + os.environ['HF_TOKEN']})
    return json.load(urllib.request.urlopen(req, timeout=30))
t = time.time()
try:
    hdr = {}
    if mode == 'env': tok = os.environ['HF_TOKEN']
    else:
        j = space_jwt()
        if mode == 'jwt': tok = j['token']
        elif mode == 'jwta': tok = j['accessToken']
        else: tok = j['accessToken']; hdr = {'x-ip-token': j['token']}
    print('mode', mode, 'token len', len(tok))
    c = Client(SPACE, token=tok, verbose=False, headers=hdr or None)
    try: c.predict(api_name='/start_session')
    except Exception as e: print('start_session:', repr(e)[:300])
    r = c.predict(image=handle_file(img), seed=1, resolution='512', decimation_target=100000, texture_size=1024, api_name='/generate_glb')
    print('result', r); p = r if isinstance(r, str) else (r.get('value') or r.get('path'))
    if isinstance(r, (list, tuple)): p = next(x for x in r if isinstance(x, str) and x.endswith('.glb'))
    shutil.copy(p, out); print('OK', out, os.path.getsize(out), round(time.time() - t), 's')
except Exception as e:
    traceback.print_exc(); print('FAIL', repr(e)[:800], round(time.time() - t), 's')
