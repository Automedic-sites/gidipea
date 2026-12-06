"""Gidipea: HD-3D-01 checks (2026-12-05). Runs its own static server on port 8815. Usage: python3 tests/test_hd.py
HD art mode of the car stage (car-stage.js + hd.css + img/hd/): on by default once its images load; the HD toggle (>= 44 px)
switches to the vector car and back and is remembered; the vector parts the art paints are hidden only in HD mode; the build's
engine sprite (i4 / v6 / v8) swaps in and the coil count stays in the DOM; the job's symptoms stay drawn on top (dark / lit
headlamp, corrosion); hotspot picks unchanged; if the HD images fail to load the stage stays on the vector car with no toggle.
At 375x812, 820x1180, 1180x820, 1440x900: no overflow, 0 console errors."""
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8815; B = f'http://localhost:{PORT}/'
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []; errs = []
def ck(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('PASS ' if ok else 'FAIL ') + name + (('  ' + str(info)) if info and not ok else ''))
def start(pg, cfg, fid):
    pg.evaluate(f"window.__sim.startJob('{cfg}','{fid}',7,'apprentice')")
    pg.wait_for_selector('#scr-job:not(.hidden)'); pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(400)
def disp(pg, sel): return pg.evaluate(f"(()=>{{const e=document.querySelector({sel!r}); if(!e) return 'missing'; const c=getComputedStyle(e); return c.display+'/'+c.visibility;}})()")
def open_bay(pg):
    pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
VPS = [('phone', 375, 812, True), ('tabletP', 820, 1180, True), ('tabletL', 1180, 820, True), ('desk', 1440, 900, False)]
with sync_playwright() as pw:
    br = pw.chromium.launch()
    for lay, w, h, touch in VPS:
        tag = f'{w}x{h}'
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
        pg = ctx.new_page(); pg.set_default_timeout(8000)
        pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and '407' not in m.text and 'ERR_TUNNEL' not in m.text and 'ERR_NAME' not in m.text else None)
        pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
        pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))
        open_bay(pg)
        start(pg, 'GDP-I4P-FWD-AT', 'T-LAMP-FEED-OPEN:LGT001.1')
        pg.wait_for_function("document.querySelector('#car-stage').dataset.hd==='1'", timeout=8000)
        ck(f'{tag} HD art on by default once loaded', pg.evaluate("GDPCarStage.hd()") is True)
        ck(f'{tag} HD layer shown, painted vector parts hidden', disp(pg, '#car-stage .cs-hd').startswith('inline') and disp(pg, '#car-stage .cs-b').startswith('none'))
        tb = pg.evaluate("(()=>{const r=document.querySelector('#cs-hdt').getBoundingClientRect(); return [r.width, r.height, document.querySelector('#cs-hdt').getAttribute('aria-pressed')];})()")
        ck(f'{tag} HD toggle visible, pressed, >= 44 px', tb[0] >= 44 and tb[1] >= 44 and tb[2] == 'true', tb)
        pg.wait_for_function("document.querySelector('#car-stage .cs-eng').dataset.hd==='ok'")
        ck(f'{tag} I4 build: engine-i4 sprite shown, 4 coils still in the DOM', 'engine-i4' in pg.evaluate("document.querySelector('#car-stage .cs-hd-eng').getAttribute('href')") and disp(pg, '#car-stage .cs-hd-eng').startswith('inline') and pg.evaluate("document.querySelectorAll('#car-stage .cs-eng circle[r=\"9\"]').length") == 4)
        ck(f'{tag} dark left low beam drawn on top of the art (lens visible, no glow)', pg.evaluate("GDPCarStage.lampState('HL-L-lo')") == 'dark' and disp(pg, '.cs-lp[data-lamp="HL-L-lo"] .cs-lens').endswith('visible') and pg.evaluate("getComputedStyle(document.querySelector('.cs-lp[data-lamp=\"HL-L-lo\"] .cs-glow')).opacity") == '0' and pg.evaluate("!!(document.querySelector('#car-stage .cs-hd').compareDocumentPosition(document.querySelector('.cs-lp[data-lamp=\"HL-L-lo\"]')) & Node.DOCUMENT_POSITION_FOLLOWING)"))
        ck(f'{tag} lit right low beam glows over the art', pg.evaluate("GDPCarStage.lampState('HL-R-lo')") == 'lit' and float(pg.evaluate("getComputedStyle(document.querySelector('.cs-lp[data-lamp=\"HL-R-lo\"] .cs-glow')).opacity")) > 0)
        ck(f'{tag} hotspot dots visible on the art and a pick still finds the part', disp(pg, '#car-stage .cs-hs').endswith('visible') and pg.evaluate("(()=>{GDPCarStage.overview(); const p=GDPCarStage.pointOf('BAT'); return p && GDPCarStage.nearest(p.x,p.y);})()") == 'BAT')
        ck(f'{tag} label still says illustrative', 'illustrative' in (pg.text_content('#cs-lbl') or ''))
        # toggle off -> vector car exactly as before; remembered across a reload
        pg.locator('#cs-hdt').click()
        ck(f'{tag} toggle off: vector car back, HD layer hidden', pg.evaluate("GDPCarStage.hd()") is False and disp(pg, '#car-stage .cs-hd').startswith('none') and not disp(pg, '#car-stage .cs-b').startswith('none') and pg.get_attribute('#cs-hdt', 'aria-pressed') == 'false')
        open_bay(pg); start(pg, 'GDP-V6D-AWD-AT', 'F-STR-BPLUS-HR-01'); pg.wait_for_timeout(600)
        ck(f'{tag} choice remembered after reload (still vector)', pg.evaluate("GDPCarStage.hd()") is False)
        pg.locator('#cs-hdt').click(); pg.wait_for_function("document.querySelector('#car-stage .cs-eng').dataset.hd==='ok'")
        ck(f'{tag} V6 build in HD: engine-v6 sprite, 6 coils in the DOM', pg.evaluate("GDPCarStage.hd()") is True and 'engine-v6' in pg.evaluate("document.querySelector('#car-stage .cs-hd-eng').getAttribute('href')") and pg.evaluate("document.querySelectorAll('#car-stage .cs-eng circle[r=\"9\"]').length") == 6)
        ck(f'{tag} corrosion drawn on the + post over the art', pg.evaluate("(()=>{const e=document.querySelector('#car-stage .cs-crust[data-post=\"pos\"]'); const c=getComputedStyle(e); return e.classList.contains('show') && c.display!=='none' && c.visibility==='visible';})()"))
        start(pg, 'GDP-V8G-RWD-MT', 'T-COIL-PRI-OPEN:COIL3'); pg.wait_for_function("document.querySelector('#car-stage .cs-eng').dataset.hd==='ok'")
        ck(f'{tag} V8 manual in HD: engine-v8 sprite, 8 coils, H-gate shifter shown', 'engine-v8' in pg.evaluate("document.querySelector('#car-stage .cs-hd-eng').getAttribute('href')") and pg.evaluate("document.querySelectorAll('#car-stage .cs-eng circle[r=\"9\"]').length") == 8 and disp(pg, '#car-stage .cs-shift').endswith('visible') and 'P R N D' not in pg.inner_html('#car-stage .cs-shift'))
        ck(f'{tag} car stage tap targets >= 44 px', pg.evaluate("[...document.querySelectorAll('#car-stage button')].every(b=>{const r=b.getBoundingClientRect(); return !r.width || (r.width>=44 && r.height>=44);})"))
        ck(f'{tag} no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
        ctx.close()
    # fallback: HD images unavailable -> vector car, no toggle
    ctx = br.new_context(viewport={'width': 820, 'height': 1180}, has_touch=True, is_mobile=True); pg = ctx.new_page()
    pg.route('**/img/hd/**', lambda r: r.abort())
    open_bay(pg); start(pg, 'GDP-I4P-FWD-AT', 'T-LAMP-FEED-OPEN:LGT001.1'); pg.wait_for_timeout(1200)
    ck('fallback: images blocked -> vector car, HD layer hidden, toggle hidden', pg.evaluate("GDPCarStage.hd()") is False and disp(pg, '#car-stage .cs-hd').startswith('none') and not disp(pg, '#car-stage .cs-b').startswith('none') and not pg.is_visible('#cs-hdt'))
    ck('fallback: lamps still drawn from the engine', pg.evaluate("GDPCarStage.lampState('HL-L-lo')") == 'dark')
    ctx.close()
    # save-data browsers default to the vector car
    ctx = br.new_context(viewport={'width': 820, 'height': 1180}); pg = ctx.new_page()
    pg.add_init_script("Object.defineProperty(navigator,'connection',{value:{saveData:true}})")
    open_bay(pg); start(pg, 'GDP-I4P-FWD-AT', 'T-LAMP-FEED-OPEN:LGT001.1'); pg.wait_for_timeout(1200)
    ck('save-data: vector car by default, toggle offered', pg.evaluate("GDPCarStage.hd()") is False and pg.is_visible('#cs-hdt'))
    ctx.close(); br.close()
srv.terminate()
ck('0 console errors', not errs, errs[:5])
n = sum(1 for r in res if r[1]); print(f'COUNT: {n} pass of {len(res)}')
sys.exit(0 if n == len(res) else 1)
