# HD-3D-01: render reference views of the SVG car (for aligned HD repaint). Usage: python3 render_ref.py
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
PUB = '/workspace/work/fbdeploy/public'; OUT = '/workspace/work/hd3d-src/ref'; PORT = 8813
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
HIDE = {'base': '.cs-hs,.cs-labels,.cs-lp,.cs-eng,.cs-drv,.cs-tcm,.cs-shaft,.cs-under,.cs-exh,.cs-shift,.cs-tank,.cs-crust{display:none}',
        'full': '.cs-hs,.cs-labels{display:none}', 'eng': '.cs-svg > :not(defs):not(.cs-eng){display:none}.cs-hs{display:none}'}
with sync_playwright() as pw:
    br = pw.chromium.launch(); pg = br.new_page(viewport={'width': 1408, 'height': 900})
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    for cfg, mode, name in [('GDP-I4P-FWD-AT', 'full', 'full-i4'), ('GDP-I4P-FWD-AT', 'base', 'base'), ('GDP-I4P-FWD-AT', 'eng', 'eng-i4'), ('GDP-V6D-AWD-AT', 'eng', 'eng-v6'), ('GDP-V8G-RWD-MT', 'eng', 'eng-v8')]:
        pg.reload(); pg.wait_for_function("!document.getElementById('b-next').disabled")
        pg.evaluate(f"window.__sim.startJob('{cfg}','T-COIL-PRI-OPEN:COIL3',7,'apprentice')"); pg.wait_for_selector('#scr-job:not(.hidden)')
        pg.wait_for_function("window.GDPCarStage && window.__sim"); pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.evaluate("GDPCarStage.overview()")
        svg = pg.evaluate("document.querySelector('#car-stage .cs-svg').outerHTML")
        p2 = br.new_page(viewport={'width': 1408, 'height': 768})
        css = ''.join(f'<link rel="stylesheet" href="http://localhost:{PORT}/sim-preview/{c}">' for c in ['sim.css', 'adaptive.css', 'visual.css', 'gameux.css'])
        bg = '#00FF00' if mode == 'eng' else '#EEE8DD'
        p2.set_content(f'<html><head>{css}<style>html,body{{margin:0;background:{bg}}}#w{{position:absolute;left:0;top:88px;width:1408px;height:592px}}#w svg{{width:1408px;height:592px;display:block}}{HIDE[mode]}*{{animation:none!important}}</style></head><body><div id="w" class="cs-cam">{svg}</div></body></html>')
        p2.wait_for_timeout(500); p2.screenshot(path=f'{OUT}/{name}.png'); p2.close(); print(name)
    br.close()
srv.terminate()
