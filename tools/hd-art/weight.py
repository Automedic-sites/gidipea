# HD-3D-01: page weight of the Shop Bay job screen (bytes of every response, offline CDN loads excluded). Usage: python3 weight.py <public_dir> <port>
import subprocess, sys, time
from playwright.sync_api import sync_playwright
PUB, PORT = sys.argv[1], int(sys.argv[2])
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
tot = {}
with sync_playwright() as pw:
    br = pw.chromium.launch(); pg = br.new_page(viewport={'width': 820, 'height': 1180})
    def on(r):
        if r.url.startswith(f'http://localhost:{PORT}'):
            try: tot[r.url] = len(r.body())
            except Exception: pass
    pg.on('response', on)
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("window.__sim.startJob('GDP-I4P-FWD-AT','T-LAMP-FEED-OPEN:LGT001.1',7,'apprentice')"); pg.wait_for_timeout(3000)
    br.close()
srv.terminate()
s = sum(tot.values()); hd = sum(v for k, v in tot.items() if '/img/hd/' in k or k.endswith('hd.css'))
print(f'total {s/1024/1024:.2f} MB in {len(tot)} files; HD layer {hd/1024:.0f} KB')
for k, v in sorted(tot.items(), key=lambda x: -x[1])[:8]: print(f'  {v//1024:>6} KB {k.split(str(PORT))[1]}')
