"""PP-01 (2026-12-05): the Power Probe tip reads voltage. Shop Bay on iPad (touch) + desktop.
Checks: Battery + reads ~12.x V with the red LED; chassis ground reads ~0.0 V with the green LED; a floating / open
point shows no LED; a signal pin the engine has not sourced shows ---- and the engine's note (no made-up number);
the reading follows the key position and the connector plug state; the reading is billed like a meter test;
power / ground apply, breaker trip and the -10 damage warning still work; 0 console errors.
Run: python3 tests/test_pprobe.py   (writes tests/out/last-pprobe.json and screenshots in tests/out/game/)"""
import os, sys, json, time, subprocess
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); OUT = os.path.join(ROOT, 'tests', 'out') + '/'; SHOTS = OUT + 'game/'
os.makedirs(SHOTS, exist_ok=True)
PORT = 8791
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
results, fails, errors = {}, [], []
IGNORE = ('fonts.googleapis', 'fonts.gstatic', 'gstatic.com/firebasejs', 'firebase')

def check(name, cond, info=''):
    results[name] = 'PASS' if cond else 'FAIL ' + str(info)
    if not cond: fails.append(name)

def attach(pg, label):
    pg.set_default_timeout(8000)
    pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc: pg.click('#gp-bok'))  # GAM-02: a player dismisses the badge pop-up
    pg.add_locator_handler(pg.locator('#ov-lvlup:not(.hidden)'), lambda loc: pg.click('#lu-ok'))
    pg.on('console', lambda m: errors.append(f'{label} console.{m.type}: {m.text}') if m.type == 'error' and not any(i in m.text for i in IGNORE) else None)
    pg.on('pageerror', lambda e: errors.append(f'{label} pageerror: {e}'))

def tap(pg, sel, touch):
    loc = pg.locator(sel).first; loc.scroll_into_view_if_needed(); (loc.tap() if touch else loc.click())

def start(pg, cfg, fault, seed=7, lvl='tech'):
    ok = pg.evaluate("a => window.__sim.startJob(a[0], a[1], a[2], a[3])", [cfg, fault, seed, lvl])
    pg.wait_for_selector('#scr-job:not(.hidden)'); pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))")
    return ok

def part(pg, q, pid, touch):
    tap(pg, '#pp [data-act="change"]', touch); pg.locator('#pp [data-role="search"]').fill(q); tap(pg, f'#pp [data-part="{pid}"]', touch)

def led(pg):
    return pg.evaluate("[document.getElementById('pp-led-r').classList.contains('on'), document.getElementById('pp-led-g').classList.contains('on')]")

def volts(pg):
    return pg.inner_text('#pp-volts')

def run(b, label, touch):
    ctx = b.new_context(viewport={'width': 820, 'height': 1180}, is_mobile=True, has_touch=True, device_scale_factor=2) if touch else b.new_context(viewport={'width': 1280, 'height': 900})
    pg = ctx.new_page(); attach(pg, label); L = label
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.clear(); localStorage.setItem('gdp-sim-tut','1')"); pg.reload(); pg.wait_for_function("!document.getElementById('b-next').disabled")
    cfg = 'GDP-I4P-FWD-AT'
    start(pg, cfg, 'T-COIL-PRI-OPEN:COIL3', 7, 'tech')
    tap(pg, '#t-pprobe', touch); pg.wait_for_timeout(150)
    check(f'{L} display idle before a point', volts(pg) == '----' and led(pg) == [False, False], (volts(pg), led(pg)))
    t0 = pg.evaluate("window.__sim.job.tests"); h0 = pg.evaluate("window.__sim.job.hours")
    # Battery +
    tap(pg, '#pp .fx.pos', touch); pg.wait_for_timeout(150)
    v = volts(pg)
    check(f'{L} tip on Battery + reads ~12 V', v.endswith(' V') and 11.5 < float(v.split()[0]) < 13.5, v)
    check(f'{L} Battery + lights the red LED only', led(pg) == [True, False], led(pg))
    check(f'{L} tip read is billed like a meter test', pg.evaluate("window.__sim.job.tests") == t0 + 1 and pg.evaluate("window.__sim.job.hours") > h0, (t0, h0))
    check(f'{L} tip read logged in work notes', 'Circuit Probe read' in pg.text_content('#notes'), pg.text_content('#notes')[-200:])  # TOOL-NAMES-01: tool renamed (was Power Probe)
    check(f'{L} pp-res names the reading', 'reads' in pg.inner_text('#pp-res'), pg.inner_text('#pp-res'))
    if touch:
        pg.evaluate("document.getElementById('pp-out').scrollIntoView({block:'center'})"); pg.wait_for_timeout(400)
        pg.screenshot(path=SHOTS + '30-pprobe-battery-ipad.png')
    # chassis ground
    tap(pg, '#pp .fx.gnd', touch); pg.wait_for_timeout(150)
    v = volts(pg)
    check(f'{L} tip on chassis reads ~0.0 V', v.endswith(' V') and abs(float(v.split()[0])) < 0.1, v)
    check(f'{L} chassis lights the green LED only', led(pg) == [False, True], led(pg))
    # battery negative (the probe's own clip)
    tap(pg, '#pp .fx.neg', touch); pg.wait_for_timeout(100)
    check(f'{L} tip on Battery − reads 0 V green', volts(pg).startswith('0.0') and led(pg) == [False, True], (volts(pg), led(pg)))
    # key follows: fuse F10 input side is IGN-RUN
    part(pg, 'F10', 'F10', touch)
    check(f'{L} new part clears the tip display', volts(pg) == '----', volts(pg))
    pg.evaluate("document.querySelector('#keyseg button[data-c=\"key_off\"]').click()")
    tap(pg, '#pp [data-pt="F10:in"]', touch); pg.wait_for_timeout(150)
    off = volts(pg); led_off = led(pg)
    pg.evaluate("document.querySelector('#keyseg button[data-c=\"KOEO\"]').click()"); pg.wait_for_timeout(150)
    on = volts(pg)
    check(f'{L} F10 input dead with key off (no LED)', off.endswith(' V') and float(off.split()[0]) < 1 and led_off == [False, False], (off, led_off))
    check(f'{L} F10 input follows key on (red LED)', on.endswith(' V') and float(on.split()[0]) > 11 and led(pg) == [True, False], (on, led(pg)))
    # connector state: coil 1 driver pin pulled up through the coil, unplugged = open
    part(pg, 'COIL1', 'COIL1', touch)
    tap(pg, '#pp g.cav[data-pt="COIL1/2"]', touch); pg.wait_for_timeout(150)
    plugged = volts(pg)
    tap(pg, '#pp [data-act="plug"]', touch); pg.wait_for_timeout(150)
    unpl = volts(pg)
    check(f'{L} coil driver pin pulled up when plugged', plugged.endswith(' V') and float(plugged.split()[0]) > 11, plugged)
    check(f'{L} unplugged connector: open, no LED', unpl.endswith(' V') and float(unpl.split()[0]) < 0.1 and led(pg) == [False, False] and 'OPEN' in pg.inner_text('#pp-vstate'), (unpl, pg.inner_text('#pp-vstate')))
    tap(pg, '#pp [data-act="plug"]', touch)
    # a signal pin the engine has not sourced: ---- and the engine's note, never a number
    part(pg, 'C101', 'C101', touch)
    tap(pg, '#pp [data-pt="C101/6"]', touch); pg.wait_for_timeout(150)
    check(f'{L} unsourced pin shows ---- + not sourced note', volts(pg) == '----' and 'NOT SOURCED' in pg.inner_text('#pp-vstate') and 'not sourced' in pg.inner_text('#pp-vnote').lower(), (volts(pg), pg.inner_text('#pp-vnote')))
    check(f'{L} unsourced pin: no LED', led(pg) == [False, False])
    # apply still works: fan runs, breaker trip
    part(pg, 'fan 1', 'FAN1', touch)
    tap(pg, '#pp g.cav[data-pt="FAN1/1"]', touch); tap(pg, '#pp [data-pp="power"]', touch)
    amps = pg.inner_text('#pp-amps')
    check(f'{L} + Power still runs the fan', 'spins' in pg.inner_text('#pp-res') and amps.endswith(' A') and float(amps.split()[0]) > 1, (amps, pg.inner_text('#pp-res')))
    if touch:
        pg.evaluate("document.getElementById('pp-out').scrollIntoView({block:'center'})"); pg.wait_for_timeout(400)
        pg.screenshot(path=SHOTS + '31-pprobe-apply-ipad.png')
    tap(pg, '#pp g.cav[data-pt="FAN1/2"]', touch); pg.wait_for_timeout(100)
    check(f'{L} fan ground pin reads ground (green)', led(pg) == [False, True], (volts(pg), led(pg)))
    tap(pg, '#pp [data-pp="power"]', touch)
    check(f'{L} breaker trip unchanged', pg.inner_text('#pp-amps') == 'TRIP' and 'BREAKER TRIPPED' in pg.inner_text('#pp-state'), pg.inner_text('#pp-amps'))
    part(pg, 'ECM-A', 'ECM-A', touch)
    tap(pg, '#pp g.cav[data-pt="ECM-A/8"]', touch); tap(pg, '#pp [data-pp="power"]', touch)
    check(f'{L} module pin damage warning -10 unchanged', '−10 pts' in pg.inner_text('#pp-res') and pg.evaluate("window.__sim.scenario.score().unsafe_probes") >= 1, pg.inner_text('#pp-res'))
    check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= pg.evaluate('innerWidth'))
    ctx.close()

def run_phone(b):
    ctx = b.new_context(viewport={'width': 375, 'height': 812}, is_mobile=True, has_touch=True, device_scale_factor=2)
    pg = ctx.new_page(); attach(pg, 'phone')
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
    start(pg, 'GDP-I4P-FWD-AT', 'T-COIL-PRI-OPEN:COIL3', 7, 'tech')
    tap(pg, '#t-pprobe', True); tap(pg, '#pp .fx.pos', True); pg.wait_for_timeout(300)
    check('phone no horizontal overflow with the probe display', pg.evaluate('document.documentElement.scrollWidth') <= 375, pg.evaluate('document.documentElement.scrollWidth'))
    pg.evaluate("document.getElementById('pp-out').scrollIntoView({block:'center'})"); pg.wait_for_timeout(400)
    pg.screenshot(path=SHOTS + '32-pprobe-phone.png')
    ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    run(b, 'ipad', True); run(b, 'desktop', False); run_phone(b)
    b.close()
srv.terminate()
print(json.dumps(results, indent=1))
print('COUNT:', sum(1 for v in results.values() if v == 'PASS'), 'pass of', len(results))
print('FAILS:', fails); print('ERRORS:', errors)
json.dump({'results': results, 'fails': fails, 'errors': errors}, open(OUT + 'last-pprobe.json', 'w'), indent=1)
sys.exit(1 if fails or errors else 0)
