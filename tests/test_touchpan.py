# TOUCH-PAN-01 + SECTION-FOCUS-01 tests (2026-12-06).
# TOUCH-PAN-01: the car view owns its gestures on iPad / phone (real touch events through Chrome DevTools Protocol): a one-finger
# drag pans the car and NOT the page, a pinch zooms around the pinch centre, a tap on a hotspot still picks it after a pan, the
# alternator (GEN) and every other hotspot can be reached at max zoom, double-tap zooms, the 46 px recenter button fits the car,
# the pan is clamped, the page still scrolls outside the car, crisp commit after a gesture; desktop: mouse drag + wheel zoom.
# SECTION-FOCUS-01: the Car | Wiring | Tools | Both switch (46 px), each mode shows only its section at full width, the choice is
# remembered for the session, a tool pick never leaves its panel hidden, and the wiring sheet pans / pinches / fits and stays a
# resized (crisp) vector. Own static server on port 8835. Usage: python3 tests/test_touchpan.py  (prints COUNT; exits 1 on FAIL)
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = int(os.environ.get('GDP_PORT', '8835'))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/sim-preview/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, info)
def openbay(pg):
    # ?ux=off: these are gesture checks on the bare car view; the UX-INSPECT-02 sheet that a part tap opens in version A / B
    # (and that then sits over the stage's bottom controls until closed) is covered by tests/test_uxinspect.py
    pg.goto(B + '?ux=off'); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
def start(pg, fid='T-LAMP-FEED-OPEN:LGT001.1'):
    pg.evaluate(f"window.__sim.startJob('GDP-I4P-FWD-AT','{fid}',7,'apprentice')"); pg.wait_for_selector('#scr-job:not(.hidden)')
    pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(500)
def vrect(pg):
    return pg.evaluate("(()=>{const r=document.querySelector('#car-stage .cs-view').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height,r:r.right,b:r.bottom}})()")
def cam(pg): return pg.evaluate("GDPCarStage.view()")
class Touch:
    def __init__(s, ctx, pg): s.c = ctx.new_cdp_session(pg); s.pg = pg
    def ev(s, t, pts): s.c.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    def drag(s, x0, y0, dx, dy, steps=12):
        s.ev('touchStart', [(x0, y0)])
        for k in range(1, steps + 1): s.ev('touchMove', [(x0 + dx * k / steps, y0 + dy * k / steps)])
        s.ev('touchEnd', []); s.pg.wait_for_timeout(120)
    def pinch(s, cx, cy, d0, d1, steps=12):
        s.ev('touchStart', [(cx - d0 / 2, cy), (cx + d0 / 2, cy)])
        for k in range(1, steps + 1): d = d0 + (d1 - d0) * k / steps; s.ev('touchMove', [(cx - d / 2, cy), (cx + d / 2, cy)])
        s.ev('touchEnd', []); s.pg.wait_for_timeout(150)
    def tap(s, x, y): s.ev('touchStart', [(x, y)]); s.ev('touchEnd', []); s.pg.wait_for_timeout(80)
def inside(p, r, m=1): return p and r['l'] + m <= p['x'] <= r['r'] - m and r['t'] + m <= p['y'] <= r['b'] - m
def bring(pg, T, pid, tries=16):
    """real finger drags until the part's spot sits near the middle of the car view"""
    for _ in range(tries):
        r = vrect(pg); p = pg.evaluate(f"GDPCarStage.pointOf('{pid}')"); cx, cy = r['l'] + r['w'] / 2, r['t'] + r['h'] / 2
        if abs(p['x'] - cx) < 30 and abs(p['y'] - cy) < 30: break
        dx = max(-r['w'] * .8, min(r['w'] * .8, cx - p['x'])); dy = max(-r['h'] * .7, min(r['h'] * .7, cy - p['y']))
        T.drag(cx - dx / 2, cy - dy / 2, dx, dy)
    return pg.evaluate(f"GDPCarStage.pointOf('{pid}')")
VPS = [('phone', 375, 812, True), ('ipad', 820, 1180, True), ('ipadL', 1180, 820, True), ('desktop', 1440, 900, False)]
if os.environ.get('TP_ONLY'): VPS = [v for v in VPS if v[0] in os.environ['TP_ONLY'].split(',')]  # e.g. TP_ONLY=ipad,ipadL
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for tag, w, h, touch in VPS:
            ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=touch, is_mobile=touch)
            pg = ctx.new_page(); pg.set_default_timeout(10000)
            pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and '407' not in m.text else None)
            pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
            pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))
            openbay(pg); pg.evaluate("sessionStorage.removeItem('gdp-sf');sessionStorage.removeItem('gdp-cc')"); start(pg)
            pg.wait_for_function("GDPTouchPan.bound() && !!GDPCarStage.view()")
            ck(f'{tag} car view owns touch (touch-action none)', pg.evaluate("getComputedStyle(document.querySelector('#car-stage .cs-view')).touchAction") == 'none')
            ck(f'{tag} recenter button present, hidden on the whole car', pg.evaluate("!!document.getElementById('tp-fit') && !document.getElementById('tp-fit').classList.contains('tp-on')"))
            if touch:
                T = Touch(ctx, pg)
                # bring the car stage into view and keep page scroll known
                pg.evaluate("document.getElementById('car-stage').scrollIntoView({block:'center'})"); pg.wait_for_timeout(250)
                r = vrect(pg); cx, cy = r['l'] + r['w'] / 2, r['t'] + r['h'] / 2
                P0 = pg.evaluate(f"GDPCarStage.toCar({cx + 20},{cy})")
                T.pinch(cx + 20, cy, 40, min(r['w'] * .9, 360)); pg.wait_for_timeout(250)
                c1 = cam(pg); P1 = pg.evaluate(f"GDPCarStage.toCar({cx + 20},{cy})")
                ck(f'{tag} pinch zooms in ({c1["z"]:.2f}x)', c1['z'] > 2.5, c1)
                ck(f'{tag} pinch zooms around the pinch centre (point drift {abs(P1[0]-P0[0]):.1f},{abs(P1[1]-P0[1]):.1f} svg units)', abs(P1[0] - P0[0]) < 12 and abs(P1[1] - P0[1]) < 12, [P0, P1])
                cl = pg.evaluate("GDPCarStage.clarity()")
                ck(f'{tag} gesture end commits crisp (drawn at {cl["drawnAt"]:.2f} = zoom)', cl['crisp'] and abs(cl['drawnAt'] - cl['z']) < 1e-3, cl)
                ck(f'{tag} recenter button shown when zoomed, >= 46 px', pg.evaluate("(()=>{const b=document.getElementById('tp-fit');const r=b.getBoundingClientRect();return b.classList.contains('tp-on')&&r.width>=46&&r.height>=46})()"))
                sy = pg.evaluate("scrollY"); c0 = cam(pg); r = vrect(pg); part0 = pg.evaluate("window.__sim.state.part")
                T.drag(r['l'] + r['w'] * .7, r['t'] + r['h'] * .6, -r['w'] * .3, -r['h'] * .25)
                c2 = cam(pg)
                ck(f'{tag} one-finger drag pans the car (centre {c0["x"]:.0f},{c0["y"]:.0f} -> {c2["x"]:.0f},{c2["y"]:.0f})', c2['x'] > c0['x'] + 5 and c2['y'] > c0['y'] + 2 and abs(c2['z'] - c0['z']) < 1e-3, [c0, c2])
                ck(f'{tag} ... and does NOT scroll the page', abs(pg.evaluate("scrollY") - sy) < 1, [sy, pg.evaluate("scrollY")])
                ck(f'{tag} a drag is not a tap: no part picked by the drag', pg.evaluate("window.__sim.state.part") == part0, [part0, pg.evaluate("window.__sim.state.part")])
                # clamp: a huge drag cannot lose the car
                for _ in range(3): T.drag(r['l'] + r['w'] * .9, r['t'] + r['h'] / 2, -r['w'] * .85, 0)
                sv = pg.evaluate("(()=>{const s=document.querySelector('#car-stage .cs-svg').getBoundingClientRect();return {l:s.left,r:s.right,t:s.top,b:s.bottom}})()"); r = vrect(pg)
                ck(f'{tag} pan is clamped: the car still fills the view after huge drags', sv['r'] >= r['r'] - 2 and sv['l'] <= r['l'] + 2, [sv, r])
                # alternator: zoom to max, drag it to the middle with real fingers, then tap it
                for _ in range(3): T.pinch(r['l'] + r['w'] / 2, r['t'] + r['h'] / 2, 30, min(r['w'] * .95, 420))
                cz = cam(pg)
                ck(f'{tag} pinch reaches max zoom ({cz["z"]:.2f} / {cz["zmax"]})', cz['z'] >= cz['zmax'] - .01, cz)
                g = bring(pg, T, 'GEN'); r = vrect(pg)
                ck(f'{tag} alternator (GEN) reachable at max zoom by dragging', inside(g, r, 4), [g, r])
                ck(f'{tag} ... and it is the part under the finger', pg.evaluate(f"GDPCarStage.nearest({g['x']},{g['y']})") == 'GEN')
                T.tap(g['x'], g['y']); pg.wait_for_timeout(500)
                ck(f'{tag} tap on the alternator after the pan picks it', pg.evaluate("window.__sim.state.part") == 'GEN', pg.evaluate("window.__sim.state.part"))
                # double-tap on an empty spot zooms out to the whole car when zoomed in, then in again
                pg.evaluate("GDPCarStage.overview()"); pg.wait_for_timeout(700); r = vrect(pg)
                spot = pg.evaluate(f"""(()=>{{const r={{l:{r['l']},t:{r['t']},w:{r['w']},h:{r['h']}}};for(let i=1;i<40;i++)for(let j=1;j<12;j++){{const x=r.l+r.w*i/40,y=r.t+r.h*j/12;if(!GDPCarStage.nearest(x,y)&&!GDPCarStage.within(x,y,50).length&&x<r.l+r.w-60)return [x,y];}}return null}})()""")
                if spot:
                    T.tap(*spot); pg.wait_for_timeout(60); T.tap(*spot); pg.wait_for_timeout(500)
                    zd = cam(pg)['z']; ck(f'{tag} double-tap on an empty spot zooms in ({zd:.2f}x)', zd >= 2.4, zd)
                    pg.tap('#tp-fit'); pg.wait_for_timeout(700)
                    ck(f'{tag} recenter button fits the whole car', abs(cam(pg)['z'] - 1) < 1e-3)
                else: ck(f'{tag} empty spot for double-tap found', False)
                if tag == 'ipad':
                    # ZOOM-FIX-01 (2026-12-08): zoom timing must not depend on load, and a finger stops a camera move where it is
                    T.c.send('Emulation.setCPUThrottlingRate', {'rate': 6})
                    pg.evaluate("GDPCarStage.focus('BAT')"); pg.wait_for_timeout(700)
                    zb = pg.evaluate("(()=>{const c=GDPCarStage.clarity(),v=document.querySelector('#car-stage .cs-view'),m=document.getElementById('cs-cam');return [c.z,m.getBoundingClientRect().width/v.clientWidth,c.crisp,c.drawnAt]})()")
                    ck(f'{tag} 6x CPU load: tap-to-focus zoom lands on time, crisp ({zb[0]:.2f}x, drawn {zb[3]:.2f})', zb[0] > 1.5 and zb[1] > 1.5 and zb[2] and abs(zb[3] - zb[0]) < 1e-3, zb)
                    pg.evaluate("GDPCarStage.overview()"); pg.wait_for_timeout(700); r = vrect(pg)
                    if spot:
                        T.tap(*spot); pg.wait_for_timeout(60); T.tap(*spot); pg.wait_for_timeout(500)
                        zd = cam(pg)['z']; ck(f'{tag} 6x CPU load: double-tap still zooms in ({zd:.2f}x)', zd >= 2.4, zd)
                        pg.evaluate("GDPCarStage.overview()"); pg.wait_for_timeout(700)
                    T.c.send('Emulation.setCPUThrottlingRate', {'rate': 1})
                    # a finger landing mid-move freezes the camera where it is on screen (no jump to the target, no move fighting the finger)
                    pg.evaluate("GDPCarStage.focus('GEN')"); pg.wait_for_timeout(200)
                    w0 = pg.evaluate("document.getElementById('cs-cam').getBoundingClientRect().width"); r = vrect(pg)
                    T.ev('touchStart', [(r['l'] + r['w'] * .92, r['t'] + r['h'] * .9)])
                    h1 = pg.evaluate("(()=>({w:document.getElementById('cs-cam').getBoundingClientRect().width,m:GDPCarStage.moving()}))()"); pg.wait_for_timeout(450)
                    w2 = pg.evaluate("document.getElementById('cs-cam').getBoundingClientRect().width"); T.ev('touchEnd', []); pg.wait_for_timeout(120)
                    ck(f'{tag} finger mid-zoom halts the camera where it is ({w0:.0f} -> {h1["w"]:.0f} -> {w2:.0f} px)', not h1['m'] and abs(h1['w'] - w0) < w0 * .25 and abs(w2 - h1['w']) < 2, [w0, h1, w2])
                    pg.evaluate("GDPCarStage.overview()"); pg.wait_for_timeout(700)
                # page still scrolls outside the car (finger on the job card / grip strip)
                pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(200)
                tk = pg.evaluate("(()=>{const e=document.getElementById('p-empty');const t=e&&e.offsetParent!==null?e:document.getElementById('keybar');const r=t.getBoundingClientRect();return [r.left+r.width/2,Math.max(r.top+20,Math.min(r.top+r.height/2,innerHeight-170))]})()")
                can = pg.evaluate("document.documentElement.scrollHeight > innerHeight + 30")
                sy = pg.evaluate("scrollY"); T.drag(tk[0], tk[1], 0, -220); pg.wait_for_timeout(400)
                ck(f'{tag} page still scrolls with a finger outside the car (scrollable {can})', pg.evaluate("scrollY") > sy + 20 or not can, [sy, pg.evaluate("scrollY"), tk])
                grip = pg.evaluate("(()=>{const g=document.querySelector('#car-stage .tp-grip');return g?getComputedStyle(g).touchAction:''})()")
                ck(f'{tag} scroll grip under the car keeps page scrolling (touch-action {grip or "n/a"})', grip in ('pan-y', '') )
                # Clear view still works, and the car can still be pinched inside it
                pg.evaluate("window.scrollTo(0,0)"); pg.tap('#cc-clear'); pg.wait_for_timeout(500)
                pg.evaluate("document.getElementById('car-stage').scrollIntoView({block:'center'})"); pg.wait_for_timeout(250); r = vrect(pg)
                T.pinch(r['l'] + r['w'] / 2, r['t'] + r['h'] / 2, 40, min(r['w'] * .8, 320))
                ck(f'{tag} Clear view kept; pinch works inside it', pg.evaluate("document.body.classList.contains('cc-clear')") and cam(pg)['z'] > 1.5)
                pg.tap('#cc-clear'); pg.wait_for_timeout(300); pg.evaluate("GDPCarStage.overview()"); pg.wait_for_timeout(600)
            else:
                pg.evaluate("document.getElementById('car-stage').scrollIntoView({block:'center'})"); pg.wait_for_timeout(250); r = vrect(pg); cx, cy = r['l'] + r['w'] / 2, r['t'] + r['h'] / 2
                pg.mouse.move(cx, cy); pg.mouse.wheel(0, -500); pg.wait_for_timeout(450)
                ck(f'{tag} mouse wheel zooms the car in ({cam(pg)["z"]:.2f}x)', cam(pg)['z'] > 1.5)
                c0 = cam(pg); sy = pg.evaluate("scrollY"); part0 = pg.evaluate("window.__sim.state.part")
                pg.mouse.move(cx + 100, cy); pg.mouse.down(); pg.mouse.move(cx, cy - 30, steps=10); pg.mouse.up(); pg.wait_for_timeout(250)
                c2 = cam(pg)
                ck(f'{tag} mouse drag pans the car', c2['x'] > c0['x'] + 5, [c0, c2])
                ck(f'{tag} mouse drag picked nothing and did not scroll', pg.evaluate("window.__sim.state.part") == part0 and abs(pg.evaluate("scrollY") - sy) < 1)
                pg.keyboard.down('Control'); pg.mouse.wheel(0, -300); pg.keyboard.up('Control'); pg.wait_for_timeout(400)
                ck(f'{tag} ctrl + wheel (trackpad pinch) zooms', cam(pg)['z'] > c2['z'] + .2, [c2, cam(pg)])
                pg.click('#tp-fit'); pg.wait_for_timeout(700)
                ck(f'{tag} recenter fits the whole car', abs(cam(pg)['z'] - 1) < 1e-3)
                sy = pg.evaluate("scrollY"); pg.mouse.move(cx, cy); pg.mouse.wheel(0, 400); pg.wait_for_timeout(400)
                ck(f'{tag} wheel down on the whole car scrolls the page (not trapped)', pg.evaluate("scrollY") > sy + 20 or pg.evaluate("scrollY + innerHeight >= document.documentElement.scrollHeight - 2"), [sy, pg.evaluate("scrollY"), pg.evaluate("[innerHeight, document.documentElement.scrollHeight]")])
                pg.evaluate("document.getElementById('car-stage').scrollIntoView({block:'center'})"); pg.wait_for_timeout(250)
                pg.evaluate("for(let i=0;i<2;i++){GDPCarStage.live(GDPCarStage.spot('GEN')[0],GDPCarStage.spot('GEN')[1],6);GDPCarStage.settle()}"); pg.wait_for_timeout(300); g = pg.evaluate("GDPCarStage.pointOf('GEN')")
                pg.mouse.click(g['x'], g['y']); pg.wait_for_timeout(500)
                ck(f'{tag} click on the alternator at max zoom picks it', pg.evaluate("window.__sim.state.part") == 'GEN', pg.evaluate("window.__sim.state.part"))
                pg.evaluate("GDPCarStage.overview()"); pg.wait_for_timeout(600)
            # every hotspot reachable at max zoom (camera centred on it; the clamp keeps edge spots in view)
            pg.evaluate("document.getElementById('car-stage').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
            bad = pg.evaluate("""(()=>{const ids=[...document.querySelectorAll('#car-stage .cs-hs circle')].map(c=>c.dataset.part), out=[];
                const v=document.querySelector('#car-stage .cs-view').getBoundingClientRect(), zm=GDPCarStage.view().zmax;
                ids.forEach(id=>{const p=GDPCarStage.spot(id); GDPCarStage.live(p[0],p[1],zm); const q=GDPCarStage.pointOf(id);
                  if(!(q.x>=v.left+2&&q.x<=v.right-2&&q.y>=v.top+2&&q.y<=v.bottom-2)||GDPCarStage.nearest(q.x,q.y)===null) out.push(id);});
                GDPCarStage.settle(); return [ids.length, out];})()""")
            ck(f'{tag} every hotspot ({bad[0]}) reachable at max zoom', bad[0] > 20 and not bad[1], bad)
            pg.evaluate("GDPCarStage.overview()"); pg.wait_for_timeout(600)

            # ======================= SECTION-FOCUS-01 =======================
            pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(200)
            sw = pg.evaluate("[...document.querySelectorAll('#sf-switch button[data-sf]')].map(b=>{const r=b.getBoundingClientRect();return [b.dataset.sf,Math.round(r.width),Math.round(r.height),b.getAttribute('role')]})")
            ck(f'{tag} section switch: Car | Wiring | Tools | Both, each >= 46 px, radios', [x[0] for x in sw] == ['car', 'wiring', 'tools', 'both'] and all(x[1] >= 46 and x[2] >= 46 and x[3] == 'radio' for x in sw), sw)
            both = pg.evaluate("({car:document.getElementById('car-stage').getBoundingClientRect().width,view:document.querySelector('#car-stage .cs-view').getBoundingClientRect().height})")
            def pick(m): (pg.tap if touch else pg.click)(f'#sf-switch [data-sf="{m}"]'); pg.wait_for_timeout(700)
            def vis(sel): return pg.evaluate(f"(()=>{{const e=document.querySelector('{sel}');return !!e&&e.offsetParent!==null&&e.getBoundingClientRect().height>0}})()")
            pick('car')
            cm = pg.evaluate("({car:document.getElementById('car-stage').getBoundingClientRect().width,view:document.querySelector('#car-stage .cs-view').getBoundingClientRect().height,vw:innerWidth})")
            ck(f'{tag} Car only: car shown, tool panel + job card tucked away', vis('#car-stage') and not vis('#panel-host') and not vis('#ticket') and vis('#keybar'))
            ck(f'{tag} Car only: the car takes the full width and more height ({both["car"]:.0f}x{both["view"]:.0f} -> {cm["car"]:.0f}x{cm["view"]:.0f})', cm['car'] >= cm['vw'] - 60 and cm['view'] >= both['view'] - 1 and (cm['car'] > both['car'] + 20 or cm['view'] > both['view'] + 20), [both, cm])
            ck(f'{tag} Car only: Clear view + minimize controls still there', vis('#cc-clear') and pg.evaluate("document.querySelectorAll('.cc-min').length") >= 4)
            ck(f'{tag} choice remembered for the session', pg.evaluate("sessionStorage.getItem('gdp-sf')") == 'car')
            openbay(pg); start(pg); pg.wait_for_timeout(400)
            ck(f'{tag} after a reload Car only is still on', pg.evaluate("GDPSection.mode()") == 'car' and not vis('#panel-host'))
            (pg.tap if touch else pg.click)('#t-meter'); pg.wait_for_timeout(500)
            ck(f'{tag} picking a tool while on Car only shows it (back to Both)', pg.evaluate("GDPSection.mode()") == 'both' and vis('#p-meter'))
            pick('wiring'); pg.wait_for_timeout(400)
            ck(f'{tag} Wiring only: diagram shown, car + job card tucked away', vis('#p-diagram') and not vis('#car-stage') and not vis('#ticket') and pg.evaluate("window.__sim.state.tool") == 'diagram')
            sh = pg.evaluate("(()=>{const r=document.getElementById('sheet-wrap').getBoundingClientRect();return {w:r.width,h:r.height,vw:innerWidth}})()")
            ck(f'{tag} Wiring only: the sheet takes the width ({sh["w"]:.0f} of {sh["vw"]})', sh['w'] >= sh['vw'] - 90 and sh['h'] >= 250, sh)
            # crisp: zoom in = the svg is resized (vector redraw), never a CSS scale
            s0 = pg.evaluate("(()=>{const s=document.querySelector('#sheet svg');return s.getBoundingClientRect().width})()")
            (pg.tap if touch else pg.click)('#z-in'); pg.wait_for_timeout(200); (pg.tap if touch else pg.click)('#z-in'); pg.wait_for_timeout(300)
            cr = pg.evaluate("(()=>{const s=document.querySelector('#sheet svg');return {w:s.getBoundingClientRect().width,sw:parseFloat(s.style.width),tf:getComputedStyle(s).transform}})()")
            ck(f'{tag} wiring zoom stays crisp: svg resized ({s0:.0f} -> {cr["w"]:.0f} px), no CSS scale', cr['w'] > s0 * 1.2 and abs(cr['w'] - cr['sw']) < 2 and cr['tf'] == 'none', cr)
            fitb = pg.evaluate("(()=>{const r=document.getElementById('z-fit').getBoundingClientRect();return [r.width,r.height]})()")
            ck(f'{tag} wiring Fit (recenter) button >= 46 px', fitb[0] >= 46 and fitb[1] >= 46, fitb)
            pg.evaluate("document.getElementById('sheet-wrap').scrollIntoView({block:'center'})"); pg.wait_for_timeout(250)
            wr = pg.evaluate("(()=>{const r=document.getElementById('sheet-wrap').getBoundingClientRect();return {l:r.left,t:Math.max(r.top,0),w:r.width,h:Math.min(r.bottom,innerHeight-150)-Math.max(r.top,0)}})()")
            mx, my = wr['l'] + wr['w'] / 2, wr['t'] + wr['h'] / 2
            if touch:
                sl0 = pg.evaluate("[document.getElementById('sheet-wrap').scrollLeft,document.getElementById('sheet-wrap').scrollTop,scrollY]")
                T.drag(mx + 60, my + 40, -120, -60); pg.wait_for_timeout(200)
                sl1 = pg.evaluate("[document.getElementById('sheet-wrap').scrollLeft,document.getElementById('sheet-wrap').scrollTop,scrollY]")
                ck(f'{tag} one finger pans the wiring sheet, not the page', sl1[0] > sl0[0] + 20 and abs(sl1[2] - sl0[2]) < 1, [sl0, sl1])
                sc0 = pg.evaluate("parseFloat(document.getElementById('sheet').dataset.scale||'0')||document.querySelector('#sheet svg').getBoundingClientRect().width")
                w0 = pg.evaluate("document.querySelector('#sheet svg').getBoundingClientRect().width")
                T.pinch(mx, my, 60, 220); pg.wait_for_timeout(250)
                w1 = pg.evaluate("document.querySelector('#sheet svg').getBoundingClientRect().width")
                ck(f'{tag} pinch zooms the wiring sheet ({w0:.0f} -> {w1:.0f} px)', w1 > w0 * 1.3 or w1 >= w0 and pg.evaluate("parseFloat(document.querySelector('#sheet svg').style.width)") >= w0, [w0, w1])
            else:
                sl0 = pg.evaluate("document.getElementById('sheet-wrap').scrollLeft")
                pg.mouse.move(mx + 80, my); pg.mouse.down(); pg.mouse.move(mx - 40, my, steps=8); pg.mouse.up(); pg.wait_for_timeout(200)
                ck(f'{tag} mouse drag pans the wiring sheet', pg.evaluate("document.getElementById('sheet-wrap').scrollLeft") > sl0 + 20)
            (pg.tap if touch else pg.click)('#z-fit'); pg.wait_for_timeout(300)
            ck(f'{tag} Fit brings the whole sheet width back', pg.evaluate("(()=>{const s=document.querySelector('#sheet svg').getBoundingClientRect(),w=document.getElementById('sheet-wrap').getBoundingClientRect();return s.width<=w.width+2})()"))
            (pg.tap if touch else pg.click)('#t-scan'); pg.wait_for_timeout(500)
            ck(f'{tag} another tool while on Wiring only -> Tools (the scan tool shows)', pg.evaluate("GDPSection.mode()") == 'tools' and vis('#p-scan') and not vis('#car-stage'))
            pick('both')
            ck(f'{tag} Both: car, tool and job card back', vis('#car-stage') and vis('#panel-host') and vis('#ticket') and not pg.evaluate("document.body.classList.contains('sf-on')"))
            ck(f'{tag} no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
            pg.evaluate("sessionStorage.removeItem('gdp-sf')")
            ctx.close()
        br.close()
finally:
    srv.terminate()
ck('0 console errors', not errs, errs[:6])
print(f'COUNT {P}/{P + F}')
sys.exit(1 if F else 0)
