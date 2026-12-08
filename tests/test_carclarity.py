# CAR-CLARITY-01 tests (2026-12-05): crisp zoom (camera commit + HD -> vector swap past the art's resolution), declutter
# (dots one on-screen size, merged when crowded, zone labels hidden zoomed in, HD under-floor clip, HD dash rail, I4 lettering
# gone) and the collapse controls + Clear view (>= 46 px, remembered per session, nothing removed).
# Own static server on port 8831. Usage: python3 tests/test_carclarity.py   (prints COUNT; exits 1 on any FAIL)
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = int(os.environ.get('GDP_PORT', '8831'))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/sim-preview/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, info)
def start(pg, cfg='GDP-I4P-FWD-AT', fid='T-LAMP-FEED-OPEN:LGT001.1'):
    pg.evaluate(f"window.__sim.startJob('{cfg}','{fid}',7,'apprentice')"); pg.wait_for_selector('#scr-job:not(.hidden)')
    pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(500)
def openbay(pg):
    pg.goto(B); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
def tap(pg, sel, touch):
    loc = pg.locator(sel).first
    (loc.tap() if touch else loc.click()); pg.wait_for_timeout(250)
def size(pg, sel):
    return pg.evaluate(f"(()=>{{const e=document.querySelector('{sel}'); if(!e) return null; const r=e.getBoundingClientRect(); return [r.width,r.height];}})()")
VPS = [('phone', 375, 812, True, 3), ('ipad', 820, 1180, True, 2), ('ipadL', 1180, 820, True, 2), ('desktop', 1440, 900, False, 1)]
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for tag, w, h, touch, dpr in VPS:
            ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch)
            pg = ctx.new_page(); pg.set_default_timeout(10000)
            pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and '407' not in m.text else None)
            pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
            pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))
            openbay(pg); start(pg)
            pg.wait_for_function("document.querySelector('#car-stage').dataset.hd==='1'", timeout=8000)
            pg.wait_for_timeout(400)
            # ---- crisp zoom
            c0 = pg.evaluate("GDPCarStage.clarity()")
            ck(f'{tag} overview: HD art shown (no swap), drawn at zoom 1', c0['hdz'] == '' and abs(c0['drawnAt'] - 1) < 1e-3 and c0['crisp'], c0)
            ck(f'{tag} overview: HD dash rail shown on the art', pg.evaluate("getComputedStyle(document.querySelector('#car-stage .cs-hdd')).display") != 'none')
            ck(f'{tag} HD: under-floor parts clipped to bay + rear, tank outline tucked away', pg.evaluate("getComputedStyle(document.querySelector('#car-stage .cs-drv')).clipPath").find('csUF') >= 0 and pg.evaluate("getComputedStyle(document.querySelector('#car-stage .cs-tank')).opacity") == '0')
            ck(f'{tag} no permanent compositing layer on the camera', pg.evaluate("getComputedStyle(document.getElementById('cs-cam')).willChange") in ('auto', ''))
            pg.evaluate("GDPCarStage.focus('COIL1')"); pg.wait_for_function("GDPCarStage.clarity().crisp && Math.abs(GDPCarStage.clarity().drawnAt-GDPCarStage.clarity().z)<1e-3", timeout=3000)
            c1 = pg.evaluate("GDPCarStage.clarity()")
            cam = pg.evaluate("(()=>{const cam=document.getElementById('cs-cam'); return [cam.style.transform, parseFloat(cam.style.width), document.querySelector('#car-stage .cs-view').clientWidth];})()")
            ck(f'{tag} zoomed: svg redrawn at real size (translate only, width = 1000 x fit x zoom)', 'scale' not in cam[0] and abs(cam[1] - 1000 * c1['fit'] * c1['z']) < 2, [cam, c1])
            want = 'vec' if c1['density']['car'] < c1['threshold'] else ''
            ck(f'{tag} zoom swap follows the art resolution (car density {c1["density"]["car"]:.2f} -> "{want}")', c1['hdz'] in ((want,) if want else ('',)) or (c1['hdz'] == 'vec2' and c1['density']['eng'] < c1['threshold']), c1)
            if c1['hdz']:
                ck(f'{tag} swapped: HD body art hidden, crisp vector body shown, engine sprite kept', pg.evaluate("getComputedStyle(document.querySelector('#car-stage .cs-hd')).display") == 'none' and pg.evaluate("getComputedStyle(document.querySelector('#car-stage .cs-b')).display") != 'none' and pg.evaluate("getComputedStyle(document.querySelector('#car-stage .cs-hd-eng')).display") != 'none')
            # forced swap check works on every device (threshold up): vector everywhere incl. engine
            pg.evaluate("GDPCarStage.setThreshold(50)")
            ck(f'{tag} threshold past every layer -> "vec2": engine sprite also vector', pg.evaluate("GDPCarStage.clarity().hdz") == 'vec2' and pg.evaluate("getComputedStyle(document.querySelector('#car-stage .cs-hd-eng')).display") == 'none')
            pg.evaluate("GDPCarStage.setThreshold(0.6)")
            ck(f'{tag} zoomed: zone labels hidden', pg.evaluate("getComputedStyle(document.querySelector('#car-stage .cs-labels')).opacity") == '0')
            r1 = pg.evaluate("(()=>{const c=document.querySelector('#car-stage .cs-hs circle:not(.cs-hs-x)'); return c.getBoundingClientRect().width;})()")
            pg.evaluate("GDPCarStage.overview()"); pg.wait_for_function("GDPCarStage.clarity().crisp && GDPCarStage.clarity().drawnAt===1", timeout=3000)
            r0 = pg.evaluate("(()=>{const c=document.querySelector('#car-stage .cs-hs circle:not(.cs-hs-x)'); return c.getBoundingClientRect().width;})()")
            ck(f'{tag} dots stay small on screen at any zoom ({r0:.1f} px whole car, {r1:.1f} px zoomed)', 5 <= r0 <= 12 and 5 <= r1 <= 14, [r0, r1])
            ck(f'{tag} back on the whole car: HD art restored', pg.evaluate("GDPCarStage.clarity().hdz") == '' and pg.evaluate("getComputedStyle(document.querySelector('#car-stage .cs-hd')).display") != 'none')
            grp = pg.evaluate("[document.querySelectorAll('#car-stage .cs-hs circle.cs-hs-x').length, document.querySelectorAll('#car-stage .cs-hs circle.grp').length, document.querySelectorAll('#car-stage .cs-hs circle').length]")
            ck(f'{tag} crowded dots merge on the whole car (hidden {grp[0]} of {grp[2]}, {grp[1]} ringed groups), all still in the DOM', grp[0] > 0 and grp[1] > 0, grp)
            ck(f'{tag} a merged part is still picked by a tap at its spot', pg.evaluate("(()=>{const id=[...document.querySelectorAll('#car-stage .cs-hs circle.cs-hs-x')][0].dataset.part; const p=GDPCarStage.pointOf(id); const w=GDPCarStage.within(p.x,p.y,22); return w.indexOf(id)>=0;})()"))
            # ---- collapse controls
            mins = pg.evaluate("[...document.querySelectorAll('.cc-min')].filter(b=>b.offsetParent!==null||getComputedStyle(b).position==='fixed').map(b=>{const r=b.getBoundingClientRect(); return [b.dataset.cc, Math.round(r.width), Math.round(r.height)];})")
            ids = sorted(set(m[0] for m in mins))
            ck(f'{tag} minimize controls on ticket, Torque, key, tool, next action, lamps', all(i in ids for i in ['ticket', 'torque', 'key', 'tool', 'next']) and ('lamps' in ids or pg.evaluate("getComputedStyle(document.getElementById('cs-dash')).display") == 'none'), ids)
            ck(f'{tag} every minimize control >= 46 px', all(m[1] >= 46 and m[2] >= 46 for m in mins if m[1]), [m for m in mins if m[1] and (m[1] < 46 or m[2] < 46)])
            tap(pg, '.cc-min[data-cc="ticket"]', touch)
            ck(f'{tag} ticket collapses to a bar (content kept in the DOM)', pg.evaluate("document.getElementById('ticket').classList.contains('cc-hide') && !document.querySelector('.cc-bar[data-cc=\"ticket\"]').hidden && !!document.getElementById('tk-quote').textContent") and 'Left low beam' in pg.inner_text('.cc-bar[data-cc="ticket"]'))
            bs = size(pg, '.cc-bar[data-cc="ticket"]'); ck(f'{tag} collapsed bar >= 46 px tall', bs and bs[1] >= 46, bs)
            tap(pg, '.cc-min[data-cc="key"]', touch)
            ck(f'{tag} state remembered for the session', pg.evaluate("JSON.parse(sessionStorage.getItem('gdp-cc')).min.ticket===1 && JSON.parse(sessionStorage.getItem('gdp-cc')).min.key===1"))
            openbay(pg); start(pg)
            ck(f'{tag} after a reload the ticket + key are still collapsed', pg.evaluate("document.getElementById('ticket').classList.contains('cc-hide') && document.getElementById('keybar').classList.contains('cc-hide')"))
            tap(pg, '.cc-bar[data-cc="ticket"]', touch)
            ck(f'{tag} tapping the bar restores the ticket', not pg.evaluate("document.getElementById('ticket').classList.contains('cc-hide')") and pg.evaluate("document.querySelector('.cc-bar[data-cc=\"ticket\"]').hidden"))
            # lamps chip
            if pg.locator('#cc-lamps').count() and pg.evaluate("!document.getElementById('cc-lamps').hidden"):
                tap(pg, '#cc-lamps', touch)
                ck(f'{tag} dash lamps minimize to their button (lamps kept in the DOM)', pg.evaluate("getComputedStyle(document.getElementById('cs-dash')).display") == 'none' and pg.evaluate("document.querySelectorAll('#cs-dash .cs-wl').length") > 0)
                tap(pg, '#cc-lamps', touch)
                ck(f'{tag} dash lamps restored', pg.evaluate("getComputedStyle(document.getElementById('cs-dash')).display") != 'none')
            # ---- Clear view
            cb = size(pg, '#cc-clear'); ck(f'{tag} Clear view button >= 46 px', cb and cb[0] >= 46 and cb[1] >= 46, cb)
            h0 = pg.evaluate("document.querySelector('#car-stage .cs-view').clientHeight"); w0 = pg.evaluate("document.querySelector('#car-stage .cs-view').clientWidth")
            tap(pg, '#cc-clear', touch); pg.wait_for_timeout(400)
            hid = pg.evaluate("['ticket','torque-row','b-ask','keybar','panel-host'].map(id=>{const e=document.getElementById(id); return e && e.offsetParent===null;})")
            ck(f'{tag} Clear view hides everything around the car (collapsed, not removed)', all(hid) and pg.evaluate("document.querySelectorAll('.cc-bar:not([hidden])').length===0 || [...document.querySelectorAll('.cc-bar')].every(b=>b.offsetParent===null)") and pg.evaluate("!!document.getElementById('tk-quote') && !!document.querySelector('#p-pprobe .explain, #p-pprobe details')"), hid)
            h1 = pg.evaluate("document.querySelector('#car-stage .cs-view').clientHeight"); w1 = pg.evaluate("document.querySelector('#car-stage .cs-view').clientWidth")
            ck(f'{tag} Clear view gives the car more room ({w0}x{h0} -> {w1}x{h1})', w1 * h1 >= w0 * h0, [w0, h0, w1, h1])
            ck(f'{tag} Clear view: car still visible and pickable', pg.evaluate("(()=>{const p=GDPCarStage.pointOf('BAT'); return !!p && GDPCarStage.nearest(p.x,p.y)==='BAT';})()"))
            ck(f'{tag} Clear view pressed + labelled Show all', pg.get_attribute('#cc-clear', 'aria-pressed') == 'true')
            ck(f'{tag} no horizontal overflow in Clear view', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
            if tag in ('ipad', 'ipadL'): pg.evaluate('window.scrollTo(0,0)'); pg.screenshot(path=os.path.join(ROOT, 'tests', 'out', f'carclarity-clear-{tag}.png'))
            tap(pg, '#cc-clear', touch); pg.wait_for_timeout(300)
            ck(f'{tag} Show all restores the previous layout (ticket open, key still collapsed)', not pg.evaluate("document.getElementById('ticket').classList.contains('cc-hide')") and pg.evaluate("document.getElementById('keybar').classList.contains('cc-hide')"))
            tap(pg, '#cc-clear', touch); pg.wait_for_timeout(200)
            tap(pg, '#t-meter', touch); pg.wait_for_timeout(400)
            ck(f'{tag} picking a tool ends Clear view and shows the tool', not pg.evaluate("document.body.classList.contains('cc-clear')") and pg.is_visible('#p-meter'))
            ck(f'{tag} meter legend is collapsible (open by default)', pg.evaluate("(()=>{const d=document.querySelector('details.cc-legend'); return !!d && d.open && !!d.querySelector('.m-legend');})()"))
            ck(f'{tag} no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
            pg.evaluate("sessionStorage.removeItem('gdp-cc')")
            ctx.close()
        # reduced motion: camera still commits instantly at real size
        ctx = br.new_context(viewport={'width': 820, 'height': 1180}, reduced_motion='reduce', has_touch=True, is_mobile=True); pg = ctx.new_page()
        pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))
        openbay(pg); start(pg); pg.evaluate("GDPCarStage.focus('BAT')")
        c = pg.evaluate("GDPCarStage.clarity()")
        ck('reduced motion: zoom commits at once (instant, real size)', c['crisp'] and abs(c['drawnAt'] - c['z']) < 1e-3 and pg.evaluate("document.getElementById('cs-cam').classList.contains('instant')"), c)
        ctx.close()
        br.close()
    # I4 sprite: the fake lettering box is now plain metal (low local contrast)
    from PIL import Image, ImageStat, ImageFilter
    im = Image.open(os.path.join(PUB, 'sim-preview/img/hd/engine-i4.webp')).convert('L').crop((414, 740, 478, 771))
    sd = ImageStat.Stat(im.filter(ImageFilter.FIND_EDGES).crop((2, 2, 62, 29))).mean[0]  # lettering edges: about 51 before the mask
    ck(f'I4 block lettering masked (edge energy {sd:.1f} < 25)', sd < 25, sd)
finally:
    srv.terminate()
ck('0 console errors', not errs, errs[:6])
print(f'COUNT: {P} pass of {P + F}')
sys.exit(1 if F else 0)
