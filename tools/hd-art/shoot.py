# HD-3D-01 capture (Shop Bay car stage). Usage: python3 shoot.py <outdir> [public_dir]
# Per viewport: bay, headlight-out job (whole car), zoomed on the left headlamp, zoomed on the engine (coil 1), meter in hand,
# corroded B+ job; plus the 3D view when the toggle exists. Writes errors to dump.json.
import subprocess, sys, time, json, os
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; PUB = sys.argv[2] if len(sys.argv) > 2 else '/workspace/work/fbdeploy/public'
os.makedirs(OUT, exist_ok=True)
PORT = int(os.environ.get('PORT', '8811'))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/'
VPS = [('phone', 375, 812, True), ('ipad', 820, 1180, True), ('ipadL', 1180, 820, True), ('desktop', 1440, 900, False)]
errs = []
def shot(pg, name, full=False):
    pg.wait_for_timeout(700); pg.screenshot(path=os.path.join(OUT, name + '.png'), full_page=full)
def start(pg, cfg, fid):
    pg.evaluate(f"window.__sim.startJob('{cfg}','{fid}',7,'apprentice')"); pg.wait_for_selector('#scr-job:not(.hidden)')
    pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(600)
with sync_playwright() as pw:
    br = pw.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
    for tag, w, h, touch in VPS:
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if tag != 'desktop' else 1, has_touch=touch, is_mobile=touch)
        pg = ctx.new_page(); pg.set_default_timeout(10000)
        pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and '407' not in m.text and 'ERR_' not in m.text else None)
        pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
        pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))
        pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
        pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
        start(pg, 'GDP-I4P-FWD-AT', 'T-LAMP-FEED-OPEN:LGT001.1')
        pg.evaluate('window.scrollTo(0,0)'); shot(pg, f'{tag}-1-job-headlight-out')
        pg.locator('#car-stage').screenshot(path=os.path.join(OUT, f'{tag}-1b-stage.png'))
        pg.evaluate("GDPCarStage.focus('HL-L')"); pg.wait_for_timeout(800); pg.locator('#car-stage').screenshot(path=os.path.join(OUT, f'{tag}-2-zoom-headlamp.png'))
        pg.evaluate("GDPCarStage.focus('COIL1')"); pg.wait_for_timeout(800); pg.locator('#car-stage').screenshot(path=os.path.join(OUT, f'{tag}-3-zoom-engine.png'))
        pg.evaluate("GDPCarStage.overview()")
        pg.locator('#t-meter').first.click() if not touch else pg.locator('#t-meter').first.tap()
        pg.wait_for_timeout(500); pg.evaluate('window.scrollTo(0,0)'); shot(pg, f'{tag}-4-meter')
        start(pg, 'GDP-I4P-FWD-AT', 'F-STR-BPLUS-HR-01'); pg.evaluate("GDPCarStage.focus('BAT')"); pg.wait_for_timeout(800)
        pg.locator('#car-stage').screenshot(path=os.path.join(OUT, f'{tag}-5-zoom-battery-corrosion.png'))
        if pg.locator('#cs-3d').count() and pg.locator('#cs-3d').is_visible():
            pg.evaluate("GDPCarStage.overview()"); pg.locator('#cs-3d').click(); pg.wait_for_timeout(3500)
            pg.evaluate('window.scrollTo(0,0)'); shot(pg, f'{tag}-6-3d-view')
        ctx.close()
    br.close()
srv.terminate()
json.dump({'errors': errs}, open(os.path.join(OUT, 'dump.json'), 'w'), indent=1); print('errors', errs)
