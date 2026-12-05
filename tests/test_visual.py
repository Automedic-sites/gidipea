"""Gidipea: VIS-01 / VIS-02 checks (2026-12-05). Runs its own static server on port 8802. Usage: python3 tests/test_visual.py
VIS-02: the car stage shows the job's build and the symptoms the fault engine reports.
  - headlight-out job (T-LAMP-FEED-OPEN on LGT001, the left low beam): that lamp is drawn dark, the right one lit; after the
    repair (through the Repair tool, as a player does it) the left lamp is lit again;
  - a wrong repair leaves it dark (symptoms clear only when the engine says the fault is gone);
  - corroded B+ cable job (F-STR-BPLUS-HR-01): corrosion on the + post only, gone after the fix;
  - build variants follow the config: V6 (AWD) and V8 (RWD, manual) draw their own coil count and shifter;
  - dash lamps: the MIL follows Scenario.mil(); GWM offline lights "several warnings".
VIS-01: the car fills its stage snugly (side margins only where the stage is wider than the car's shape, no vertical gap),
  no horizontal overflow, car-stage tap targets >= 44 px, reduced motion stops the lamp / fan / idle animations, 0 console errors."""
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8802; B = f'http://localhost:{PORT}/'
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []; errs = []
def ck(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('PASS ' if ok else 'FAIL ') + name + (('  ' + str(info)) if info and not ok else ''))
def start(pg, cfg, fid):
    pg.evaluate(f"window.__sim.startJob('{cfg}','{fid}',7,'apprentice')")
    pg.wait_for_selector('#scr-job:not(.hidden)'); pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(350)
def tap(pg, sel, touch):
    loc = pg.locator(sel).first; loc.scroll_into_view_if_needed(); (loc.tap() if touch else loc.click())
def repair(pg, action, target, cat, touch):
    tap(pg, '#t-repair', touch); tap(pg, f'.cat[data-cat="{cat}"]', touch); pg.fill('#r-search', target)
    tap(pg, f'#r-list .ck[data-id="{target}"]', touch); tap(pg, f'#r-acts .chip[data-act="{action}"]', touch); tap(pg, '#b-repair', touch)
    pg.wait_for_timeout(400)
def lamp(pg, id): return pg.evaluate(f"GDPCarStage.lampState('{id}')")
def hide_ovs(pg): pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))")
VPS = [('phone', 375, 812, True), ('tabletP', 820, 1180, True), ('tabletL', 1180, 820, True), ('desk', 1440, 900, False)]
with sync_playwright() as pw:
    br = pw.chromium.launch()
    for lay, w, h, touch in VPS:
        tag = f'{w}x{h}'
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
        pg = ctx.new_page(); pg.set_default_timeout(8000)
        pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and '407' not in m.text and 'ERR_TUNNEL' not in m.text and 'ERR_NAME' not in m.text else None)
        pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
        pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))  # badge pop-ups from earning XP
        pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
        pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
        # --- headlight out
        start(pg, 'GDP-I4P-FWD-AT', 'T-LAMP-FEED-OPEN:LGT001.1')
        ck(f'{tag} headlight-out job: left low beam drawn dark', lamp(pg, 'HL-L-lo') == 'dark', lamp(pg, 'HL-L-lo'))
        ck(f'{tag} headlight-out job: right low beam lit', lamp(pg, 'HL-R-lo') == 'lit', lamp(pg, 'HL-R-lo'))
        ck(f'{tag} headlight-out job: every other lamp lit', pg.evaluate("[...document.querySelectorAll('#car-stage .cs-lp')].filter(e=>e.dataset.lamp!=='HL-L-lo').every(e=>e.dataset.state==='lit')"))
        ck(f'{tag} dark lamp has no glow', pg.evaluate("getComputedStyle(document.querySelector('.cs-lp[data-lamp=\"HL-L-lo\"] .cs-glow')).opacity") == '0')
        ck(f'{tag} engine agrees: complaint names the left low beam', 'Left low beam' in pg.evaluate("window.__sim.scenario.symptoms().complaint"))
        if lay == 'phone':
            # a wrong repair (the right low beam wire) keeps the left lamp dark
            repair(pg, 'repair_wire', 'LGT002', 'wire', touch); hide_ovs(pg)
            ck(f'{tag} wrong repair: lamp stays dark', lamp(pg, 'HL-L-lo') == 'dark', lamp(pg, 'HL-L-lo'))
        repair(pg, 'repair_wire', 'LGT001', 'wire', touch)
        ck(f'{tag} after the fix the left low beam is lit', lamp(pg, 'HL-L-lo') == 'lit' and pg.evaluate("window.__sim.scenario.repaired") is True, lamp(pg, 'HL-L-lo'))
        pg.wait_for_selector('#ov-win:not(.hidden)'); hide_ovs(pg)
        # --- snug fit (whole car)
        pg.evaluate("GDPCarStage.overview()"); pg.wait_for_timeout(700)
        fit = pg.evaluate("""() => { const v=document.querySelector('#car-stage .cs-view').getBoundingClientRect(), s=document.querySelector('#car-stage .cs-svg').getBoundingClientRect(), k=s.width/1000;
          const car={l:s.left+26*k, r:s.left+990*k, t:s.top, b:s.top+420*k}; return {gl:car.l-v.left, gr:v.right-car.r, gt:car.t-v.top, gb:v.bottom-car.b, vw:v.width, vh:v.height}; }""")
        snug = (abs(fit['gt']) <= 2 and abs(fit['gb']) <= 2) or (abs(fit['gl']) <= 2 and abs(fit['gr']) <= 2)
        ck(f'{tag} the whole car fills the stage on one axis, centred on the other', snug and abs(fit['gl'] - fit['gr']) <= 2 and abs(fit['gt'] - fit['gb']) <= 2, fit)
        ck(f'{tag} car stage tap targets >= 44 px', pg.evaluate("[...document.querySelectorAll('#car-stage button')].every(b=>{const r=b.getBoundingClientRect(); return !r.width || (r.width>=44 && r.height>=44);})"))
        ck(f'{tag} no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
        # --- corroded B+ post (V6 AWD build)
        start(pg, 'GDP-V6D-AWD-AT', 'F-STR-BPLUS-HR-01')
        cr = pg.evaluate("[...document.querySelectorAll('#car-stage .cs-crust')].map(e=>e.dataset.post+':'+e.classList.contains('show')).join(',')")
        ck(f'{tag} corroded B+ cable job: corrosion on the + post only', cr == 'pos:true,neg:false', cr)
        ck(f'{tag} V6 build: six coils drawn, plate says V6D', pg.evaluate("document.querySelectorAll('#car-stage .cs-eng circle[r=\"9\"]').length") == 6 and ('V6D' in pg.inner_text('#cs-plate') or lay == 'phone'), pg.evaluate("document.querySelectorAll('#car-stage .cs-eng circle[r=\"9\"]').length"))
        ck(f'{tag} AWD build: AWD dash lamp present (unlit)', pg.evaluate("!!document.querySelector('#cs-dash .cs-wl[data-wl=\"awd\"]:not(.lit)')"))
        ck(f'{tag} label says the body is generic and illustrative', 'illustrative' in (pg.text_content('#cs-lbl') or ''))
        repair(pg, 'clean_terminal', 'STR002', 'wire', touch)
        if pg.evaluate("window.__sim.scenario.repaired") is not True:  # the fix list allows repair_wire too
            hide_ovs(pg); repair(pg, 'repair_wire', 'STR002', 'wire', touch)
        ck(f'{tag} corrosion gone after the fix', pg.evaluate("![...document.querySelectorAll('#car-stage .cs-crust')].some(e=>e.classList.contains('show'))"))
        pg.wait_for_timeout(600); hide_ovs(pg)
        # --- V8 manual build + dash lamps
        start(pg, 'GDP-V8G-RWD-MT', 'T-COIL-PRI-OPEN:COIL3')
        ck(f'{tag} V8 manual build: eight coils, H-gate shifter, no TCM', pg.evaluate("document.querySelectorAll('#car-stage .cs-eng circle[r=\"9\"]').length") == 8 and 'P R N D' not in pg.inner_html('#car-stage .cs-shift'))
        mil = pg.evaluate("window.__sim.scenario.mil().on")
        ck(f'{tag} MIL lamp follows the engine ({mil})', pg.evaluate("document.querySelector('#cs-dash [data-wl=\"mil\"]').classList.contains('lit')") == mil)
        ck(f'{tag} misfire job: rough idle shake only when the engine reports rough idle', pg.evaluate("document.querySelector('#car-stage .cs-eng').classList.contains('rough')") == any('Rough idle' in s['text'] for s in pg.evaluate("window.__sim.scenario.symptoms().symptoms")))
        start(pg, 'GDP-I4P-FWD-AT', 'F-NET-GWM-01')
        ck(f'{tag} GWM offline: "several warnings" lamp lit', pg.evaluate("document.querySelector('#cs-dash [data-wl=\"multi\"]').classList.contains('lit')"))
        ck(f'{tag} every lamp drawn exactly as the engine reports it', pg.evaluate("(()=>{const L=GDPCarVisuals.look(window.__sim.scenario).lamps; return [...document.querySelectorAll('#car-stage .cs-lp')].every(e=>!(e.dataset.lamp in L) || (L[e.dataset.lamp]?'lit':'dark')===e.dataset.state);})()"))
        ctx.close()
    # reduced motion
    ctx = br.new_context(viewport={'width': 820, 'height': 1180}, reduced_motion='reduce'); pg = ctx.new_page()
    pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
    start(pg, 'GDP-I4P-FWD-AT', 'T-COIL-PRI-OPEN:COIL3')
    ck('reduced motion: no blink / spin / shake animations on the car', pg.evaluate("[...document.querySelectorAll('#car-stage .cs-blink, #car-stage .cs-blades, #car-stage .cs-eng')].every(e=>getComputedStyle(e).animationName==='none')"))
    ctx.close(); br.close()
srv.terminate()
ck('0 console errors', not errs, errs[:5])
n = sum(1 for r in res if r[1]); print(f'COUNT: {n} pass of {len(res)}')
sys.exit(0 if n == len(res) else 1)
