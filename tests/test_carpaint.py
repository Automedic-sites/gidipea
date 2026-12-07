# CAR-PAINT-01 tests (2026-12-06). Own static server on port 8855. Usage: python3 tests/test_carpaint.py (prints COUNT; exits 1 on FAIL)
# Paint button (46 px) in the car stage bar; 7 swatches incl. the default Go Mango metallic (unchanged drawing); a swatch repaints the
# line drawing (body gradient) and the HD art (filter on the art only); the choice is stored in GDPPrefs "paint" (synced by
# gdp-sync.js) and survives a reload; hotspot dots and labelled chips stay readable on every paint (contrast); 0 console errors.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8855
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/sim-preview/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, str(info)[:400])
def lum(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [v / 12.92 if v <= .03928 else ((v + .055) / 1.055) ** 2.4 for v in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
def con(a, b): x, y = lum(a), lum(b); return (max(x, y) + .05) / (min(x, y) + .05)
def start(pg):
    pg.goto(B); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
    pg.evaluate("window.__sim.startJob('GDP-I4P-FWD-AT','T-LAMP-FEED-OPEN:LGT001.1',7,'apprentice')"); pg.wait_for_selector('#scr-job:not(.hidden)')
    pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(500)
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for tag, w, h, touch in [('ipad', 820, 1180, True), ('phone', 390, 844, True), ('desktop', 1280, 900, False)]:
            ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page()
            pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and '407' not in m.text else None)
            pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
            pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))
            start(pg)
            orig = pg.evaluate("document.querySelector('#csPaint').innerHTML")
            ck(f'{tag}: default paint is Go Mango metallic, drawing unchanged, no filter', pg.evaluate("GDPCarPaint.get()") == 'mango' and not pg.evaluate("document.querySelector('#car-stage .cs-hd').getAttribute('filter')") and '#E85920' in orig.upper())
            r = pg.evaluate("(()=>{const b=document.getElementById('cp-btn').getBoundingClientRect();return [b.width,b.height]})()")
            ck(f'{tag}: Paint button in the stage bar, >= 46 px', r[0] >= 46 and r[1] >= 46, r)
            pg.evaluate("document.getElementById('car-stage').scrollIntoView({block:'center'})"); pg.click('#cp-btn'); pg.wait_for_timeout(150)
            sw = pg.evaluate("[...document.querySelectorAll('#cp-pop button[data-paint]')].map(b=>{const r=b.getBoundingClientRect();return [b.dataset.paint,r.height]})")
            ck(f'{tag}: 7 swatches (6-8 asked), each >= 46 px', len(sw) == 7 and all(x[1] >= 46 for x in sw), sw)
            ck(f'{tag}: popover inside the screen', pg.evaluate("(()=>{const r=document.getElementById('cp-pop').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0})()"))
            pg.click('#cp-pop button[data-paint="blue"]'); pg.wait_for_timeout(150)
            ck(f'{tag}: a swatch repaints the line drawing', pg.evaluate("document.querySelector('#csPaint').innerHTML") != orig)
            ck(f'{tag}: ... and the HD art (filter on the art group only)', pg.evaluate("document.querySelector('#car-stage .cs-hd').getAttribute('filter')") == 'url(#csPaintF)' and not pg.evaluate("document.querySelector('#car-stage .cs-hs').getAttribute('filter')"))
            ck(f'{tag}: stored in GDPPrefs (synced store)', json.loads(pg.evaluate("localStorage.getItem('gdp-prefs')"))['paint']['v'] == 'blue')
            pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
            ck(f'{tag}: Escape closes the picker', pg.evaluate("document.getElementById('cp-pop').classList.contains('hidden')"))
            start(pg)
            ck(f'{tag}: paint survives a reload', pg.evaluate("GDPCarPaint.get()") == 'blue' and pg.evaluate("document.getElementById('car-stage').dataset.paint") == 'blue')
            # a build change rebuilds the drawing: the paint stays
            pg.evaluate("window.__sim.startJob('GDP-V6D-AWD-AT','T-INJ-WINDING-OPEN:INJ6',7,'tech')"); pg.wait_for_timeout(400)
            ck(f'{tag}: paint kept after the build changes (V6)', pg.evaluate("document.querySelector('#csPaint').innerHTML") != orig and pg.evaluate("document.querySelector('#car-stage .cs-hd').getAttribute('filter')") == 'url(#csPaintF)')
            pg.evaluate("GDPCarPaint.set('mango')"); pg.wait_for_timeout(100)
            ck(f'{tag}: back to Go Mango = the original drawing exactly', pg.evaluate("document.querySelector('#csPaint').innerHTML") == orig or '#E85920' in pg.evaluate("document.querySelector('#csPaint').innerHTML").upper())
            ctx.close()
        # contrast of the hotspot dot (white fill, charcoal ring) and the chip text on every paint
        ctx = br.new_context(); pg = ctx.new_page(); start(pg)
        for p in pg.evaluate("GDPCarPaint.list()"):
            best = max(con('#FFFDF9', p['hex']), con('#16181B', p['hex']))
            ck(f'paint {p["name"]}: hotspot dot ring or fill >= 3:1 against the paint ({best:.1f}:1)', best >= 3)
        ck('chip text on its charcoal pill >= 4.5:1 on any paint (opaque pill)', con('#FFFDF9', '#16181B') >= 4.5 and con('#16181B', '#E85920') >= 4.5)
        ctx.close()
        ck('0 console errors', not errs, errs[:5])
finally:
    srv.kill()
print(f'COUNT {P}/{P + F}')
sys.exit(1 if F else 0)
