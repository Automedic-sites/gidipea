# UX-INSPECT-02 tests (2026-12-06). Own static server on port 8853. Usage: python3 tests/test_uxinspect.py (prints COUNT; exits 1 on FAIL)
# Version A (default) and B (?ux=b) at 390x844, 768x1024, 1024x1366 (iPad, touch) and 1280x900: labelled part chips appear once zoomed,
# never overlap, are >= 46 px and sit next to their own dot; tapping a chip (and a dot) opens ONE inspection sheet for that part and
# still puts the part on the meter as before; "Do the test" runs the listed check through the same path as the list (marked done,
# shop time billed, result = the readout window's value); a pin "Volts to ground" places RED on the pin and BLACK on chassis ground;
# every sheet control >= 46 px; Escape / close; B: route rail, Next point zooms to the point and opens its sheet; ?ux=off = old
# behaviour (no chips, no sheet); no horizontal overflow; reduced motion = no sheet animation; 0 console errors.
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = int(os.environ.get('GDP_PORT', '8853'))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/sim-preview/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, str(info)[:500])
def start(pg, q):
    pg.goto(B + q); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1');sessionStorage.clear()")
    pg.evaluate("window.__sim.startJob('GDP-I4P-FWD-AT','T-LAMP-FEED-OPEN:LGT001.1',7,'apprentice')"); pg.wait_for_selector('#scr-job:not(.hidden)')
    pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(600)
    pg.evaluate("document.getElementById('car-stage').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
CHIPS = """()=>[...document.querySelectorAll('.uxi-chip')].map(c=>{const r=c.getBoundingClientRect(),p=c.querySelector('.uxi-pill').getBoundingClientRect(),d=GDPCarStage.pointOf(c.dataset.part);
  return {id:c.dataset.part,l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height,pl:p.left,pr:p.right,pt:p.top,pb:p.bottom,dx:d.x,dy:d.y}})"""
SMALL = """(sel)=>[...document.querySelectorAll(sel)].filter(e=>e.offsetParent!==null).map(e=>{const r=e.getBoundingClientRect();return [e.textContent.trim().slice(0,30),Math.round(r.width),Math.round(r.height)]}).filter(x=>x[1]<46||x[2]<46)"""
VPS = [('phone', 390, 844, True), ('ipadP', 768, 1024, True), ('ipad', 1024, 1366, True), ('desktop', 1280, 900, False)]
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for ux in ('a', 'b'):
            for tag, w, h, touch in VPS:
                T = f'{ux.upper()} {tag}'
                ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=touch, is_mobile=touch)
                pg = ctx.new_page(); pg.set_default_timeout(12000)
                pg.on('console', lambda m, t=T: errs.append(f'{t}: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and '407' not in m.text else None)
                pg.on('pageerror', lambda e, t=T: errs.append(f'{t} pageerror: {e}'))
                pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))
                start(pg, f'?ux={ux}')
                ck(f'{T}: mode is {ux}', pg.evaluate("GDPInspect.mode()") == ux and pg.evaluate("document.body.dataset.ux") == ux)
                ck(f'{T}: whole car shows no crowd of labels', len(pg.evaluate("GDPInspect.chips()")) <= 1)
                for i in range(2): pg.evaluate("GDPCarStage.live(GDPCarStage.spot('BAT')[0]+60,GDPCarStage.spot('BAT')[1]+60,2.6);GDPCarStage.settle()")
                pg.wait_for_timeout(400)
                c = pg.evaluate(CHIPS)
                ck(f'{T}: zoomed in, parts in view get labelled chips ({len(c)})', len(c) >= 3, len(c))
                ck(f'{T}: every chip target >= 46 px', all(x['h'] >= 46 and x['w'] >= 46 for x in c), [(x['id'], x['w'], x['h']) for x in c if x['h'] < 46 or x['w'] < 46])
                ov = [(a['id'], b['id']) for i, a in enumerate(c) for b in c[i + 1:] if a['pl'] < b['pr'] - 1 and a['pr'] > b['pl'] + 1 and a['pt'] < b['pb'] - 1 and a['pb'] > b['pt'] + 1]
                ck(f'{T}: chips never overlap', not ov, ov)
                far = [x['id'] for x in c if min(abs(x['dx'] - x['pl']), abs(x['dx'] - x['pr']), abs(x['dx'] - (x['pl'] + x['pr']) / 2)) > 24 or min(abs(x['dy'] - x['pt']), abs(x['dy'] - x['pb']), abs(x['dy'] - (x['pt'] + x['pb']) / 2)) > 40]
                ck(f'{T}: each chip sits next to its own dot', not far, far)
                vr = pg.evaluate("(()=>{const r=document.querySelector('#car-stage .cs-view').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()")
                ck(f'{T}: chips stay inside the car view', all(x['l'] >= vr[0] - 1 and x['r'] <= vr[2] + 1 and x['t'] >= vr[1] - 1 and x['b'] <= vr[3] + 1 for x in c))
                # tap the battery chip (or any)
                tgt = next((x for x in c if x['id'] == 'BAT'), c[0])
                cx, cy = (tgt['pl'] + tgt['pr']) / 2, (tgt['pt'] + tgt['pb']) / 2
                if touch: pg.touchscreen.tap(cx, cy)
                else: pg.mouse.click(cx, cy)
                pg.wait_for_timeout(500)
                pg.wait_for_timeout(300)
                ck(f'{T}: tap on a chip opens ONE inspection sheet for that part', pg.evaluate("GDPInspect.selected()") == tgt['id'] and pg.evaluate("document.querySelectorAll('.uxi-sheet:not(.hidden)').length") == 1, pg.evaluate("GDPInspect.selected()"))
                ck(f'{T}: ... and the part is on the meter as before', pg.evaluate("window.__sim.state.part") == tgt['id'], pg.evaluate("window.__sim.state.part"))
                ck(f'{T}: sheet controls >= 46 px', not pg.evaluate(SMALL, '#uxi-sheet button, #uxi-sheet summary'), pg.evaluate(SMALL, '#uxi-sheet button, #uxi-sheet summary'))
                ck(f'{T}: sheet inside the screen', pg.evaluate("(()=>{const r=document.getElementById('uxi-sheet').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()"))
                if w < 1024:
                    ck(f'{T}: the part stays in sight above the sheet', pg.evaluate("(()=>{const s=document.getElementById('uxi-sheet').getBoundingClientRect(),p=GDPCarStage.pointOf(GDPInspect.selected());return p.y<s.top-4&&p.y>0})()"), pg.evaluate("(()=>{const s=document.getElementById('uxi-sheet').getBoundingClientRect(),p=GDPCarStage.pointOf(GDPInspect.selected());return [p.y,s.top,scrollY]})()"))
                # do the listed test
                t0 = pg.evaluate("__sim.ux.tests(GDPInspect.selected())")
                if t0:
                    h0 = pg.evaluate("__sim.job.hours")
                    pg.click('#uxi-sheet .uxi-btn[data-tp]'); pg.wait_for_timeout(400)
                    ro = pg.evaluate("GDPReadout.last()")
                    ck(f'{T}: "Do the test" runs the check (marked done, shop time billed)', pg.evaluate(f"__sim.job.done['{t0[0]['tp']}']") and pg.evaluate("__sim.job.hours") > h0)
                    ck(f'{T}: result in the sheet = the readout value', ro and pg.evaluate("document.querySelector('#uxi-sheet .uxi-val b').textContent") == str(ro['value'] if ro['value'] not in (None, '') else '----'), [ro, pg.evaluate("document.querySelector('#uxi-sheet .uxi-val b')?.textContent")])
                    ck(f'{T}: progress line counts it', '1 of' in pg.evaluate("document.querySelector('#uxi-sheet .uxi-prog').textContent"))
                # pin volts to ground
                pins = pg.evaluate("__sim.ux.pins(GDPInspect.selected())")
                if pins:
                    pg.evaluate("document.querySelector('#uxi-sheet .uxi-pins').open=true")
                    pg.click('#uxi-sheet .uxi-btn[data-pt]'); pg.wait_for_timeout(300)
                    pb = pg.evaluate("window.__sim.state.pb")
                    ck(f'{T}: pin test = RED on the pin, BLACK on chassis ground, DC volts', pb['red'] == pins[0]['pt'] and pb['black'] == 'CHASSIS' and pb['mode'] == 'V', pb)
                # chip state shows progress
                pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
                ck(f'{T}: Escape closes the sheet', pg.evaluate("document.getElementById('uxi-sheet').classList.contains('hidden')"))
                ck(f'{T}: no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), pg.evaluate("[document.documentElement.scrollWidth, innerWidth]"))
                if ux == 'b':
                    ck(f'{T}: route rail present', pg.evaluate("!!document.getElementById('uxi-rail') && document.querySelectorAll('#uxi-rail .uxi-pts button').length > 10"))
                    ck(f'{T}: rail controls >= 46 px', not pg.evaluate(SMALL, '#uxi-rail button'), pg.evaluate(SMALL, '#uxi-rail button')[:5])
                    pg.click('#uxi-rail [data-step="1"]'); pg.wait_for_timeout(800)
                    sid = pg.evaluate("GDPInspect.selected()"); v = pg.evaluate("GDPCarStage.view()"); sp = pg.evaluate(f"GDPCarStage.spot('{sid}')") if sid else None
                    ck(f'{T}: Next point opens a route point and zooms the car to it', sid in pg.evaluate("GDPInspect.route()") and v['z'] >= 2 and sp and abs(v['x'] - sp[0]) < 160, [sid, v, sp])
                    pg.click('#uxi-sheet [data-act="next"]'); pg.wait_for_timeout(700)
                    ck(f'{T}: Next point in the sheet moves along the route', pg.evaluate("GDPInspect.selected()") not in (None, sid))
                    sys0 = pg.evaluate("[...document.querySelectorAll('#uxi-rail .uxi-sys button')].map(b=>b.dataset.sys)")
                    if len(sys0) > 1:
                        pg.keyboard.press('Escape'); pg.evaluate("document.getElementById('uxi-rail').scrollIntoView({block:'center'})"); pg.wait_for_timeout(150)
                        pg.click(f'#uxi-rail .uxi-sys button[data-sys="{sys0[1]}"]'); pg.wait_for_timeout(200)
                        n1 = pg.evaluate("document.querySelectorAll('#uxi-rail .uxi-pts button').length")
                        ck(f'{T}: system filter narrows the route', 0 < n1 < 50, n1)
                ctx.close()
        # off = the previous behaviour, reduced motion
        ctx = br.new_context(viewport={'width': 820, 'height': 1180}, has_touch=True, is_mobile=True, reduced_motion='reduce'); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(f'off pageerror: {e}'))
        start(pg, '?ux=off')
        for i in range(2): pg.evaluate("GDPCarStage.live(GDPCarStage.spot('BAT')[0],GDPCarStage.spot('BAT')[1],3);GDPCarStage.settle()")
        pg.wait_for_timeout(300); g = pg.evaluate("GDPCarStage.pointOf('BAT')"); pg.touchscreen.tap(g['x'], g['y']); pg.wait_for_timeout(400)
        ck('off: no chips, no sheet; a tap puts the part on the meter as before', not pg.evaluate("GDPInspect.chips()").__len__() and not pg.evaluate("GDPInspect.selected()") and pg.evaluate("window.__sim.state.part") == 'BAT')
        pg.evaluate("GDPInspect.mode('a')"); pg.evaluate("GDPInspect.open('BAT')"); pg.wait_for_timeout(100)
        ck('reduced motion: the sheet does not animate in', pg.evaluate("getComputedStyle(document.getElementById('uxi-sheet')).animationName") in ('none', ''))
        ck('founder switch has A / B / Original (46 px)', pg.evaluate("document.querySelectorAll('#uxi-switch button').length") == 3)
        ctx.close()
        # phone follow-ups (2026-12-07): the HUD fits one row (the "?" never wraps) at 360-430 px in every theme, even with a
        # 2-digit streak and a 12.5 h clock; phone landscape: the sheet is a side card and never covers the Recenter button
        for w in (360, 375, 390, 414):
            for th in ('1', '2', '3'):
                ctx = br.new_context(viewport={'width': w, 'height': 812}, has_touch=True, is_mobile=True); pg = ctx.new_page()
                start(pg, f'?ux=a&theme={th}')
                pg.evaluate("document.getElementById('clk-h').textContent='12.5 h';const s=document.getElementById('hud-streak');[...s.childNodes].filter(n=>n.nodeType==3||n.tagName=='B'||n.tagName=='SPAN').forEach(n=>n.textContent=n.textContent.replace(/\\d+/,'12'))")
                r = pg.evaluate("(()=>{const h=document.getElementById('b-help').getBoundingClientRect(),l=document.getElementById('b-home').getBoundingClientRect();return [Math.round(h.top),Math.round(l.top),h.right<=innerWidth,h.width>=46&&h.height>=46,document.documentElement.scrollWidth<=innerWidth]})()")
                ck(f'{w} theme {th}: HUD on one row, "?" not wrapped, inside the screen, 46 px, no horizontal overflow', r[0] == r[1] and all(r[2:]), r)
                ctx.close()
        for w, h in ((844, 390), (667, 375)):
            ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True); pg = ctx.new_page()
            pg.goto(B + '?ux=a'); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1');sessionStorage.clear()")
            pg.evaluate("window.__sim.startJob('GDP-I4P-FWD-AT','T-LAMP-FEED-OPEN:LGT001.1',7,'apprentice')"); pg.wait_for_selector('#scr-job:not(.hidden)')
            pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(500)
            for i in range(2): pg.evaluate("GDPCarStage.live(GDPCarStage.spot('BAT')[0]+60,GDPCarStage.spot('BAT')[1]+60,2.6);GDPCarStage.settle();GDPTouchPan.sync()")
            pg.evaluate("GDPInspect.open('BAT')"); pg.wait_for_timeout(500)
            r = pg.evaluate("(()=>{const f=document.getElementById('tp-fit').getBoundingClientRect(),s=document.getElementById('uxi-sheet').getBoundingClientRect(),cx=(f.left+f.right)/2,cy=(f.top+f.bottom)/2,e=document.elementFromPoint(cx,cy);return [!!(e&&e.closest('#tp-fit')),!(f.right>s.left&&f.left<s.right&&f.bottom>s.top&&f.top<s.bottom),s.right<=innerWidth&&s.top>=0&&s.bottom<=innerHeight]})()")
            ck(f'phone landscape {w}x{h}: sheet does not cover the Recenter button, which stays tappable; sheet inside the screen', all(r), r)
            ctx.close()
        ck('0 console errors', not errs, errs[:5])
finally:
    srv.kill()
print(f'COUNT {P}/{P + F}')
sys.exit(1 if F else 0)
