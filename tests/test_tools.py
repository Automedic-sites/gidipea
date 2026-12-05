"""Shop Bay tool tests for the 2026-12-05 tools pass: DMM-01 (rotary-dial multimeter), SCN-01 (pro scan tool),
FUS-01 (fuse boxes), CAR-01 (car stage). Each part runs on iPad (touch), desktop and phone 375.
Run: python3 tests/test_tools.py [dmm|scan|fuse|car|all]   (writes tests/out/last-tools-<part>.json, screenshots in tests/out/tools/)
Every number checked here comes from the fault engine; these tests also check that no number is invented where the engine has none."""
import os, sys, json, time, subprocess
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); OUT = os.path.join(ROOT, 'tests', 'out') + '/'; SHOTS = OUT + 'tools/'
os.makedirs(SHOTS, exist_ok=True)
PORT = 8793
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
results, fails, errors = {}, [], []
IGNORE = ('fonts.googleapis', 'fonts.gstatic', 'firebase')
VIEWS = [('ipad', 820, 1180, True), ('desktop', 1280, 900, False), ('phone', 375, 812, True)]
CFG = 'GDP-I4P-FWD-AT'

def check(name, cond, info=''):
    results[name] = 'PASS' if cond else 'FAIL ' + str(info)[:300]
    if not cond: fails.append(name)

def new_page(b, w, h, touch, label, rm=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=touch, has_touch=touch, device_scale_factor=2, reduced_motion='reduce' if rm else 'no-preference')
    pg = ctx.new_page(); pg.set_default_timeout(8000)
    pg.add_locator_handler(pg.locator('#ov-lvlup:not(.hidden)'), lambda loc: pg.click('#lu-ok'))
    pg.on('console', lambda m: errors.append(f'{label} console.{m.type}: {m.text}') if m.type == 'error' and not any(i in m.text for i in IGNORE) else None)
    pg.on('pageerror', lambda e: errors.append(f'{label} pageerror: {e}'))
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.clear(); localStorage.setItem('gdp-sim-tut','1')"); pg.reload(); pg.wait_for_function("!document.getElementById('b-next').disabled")
    return ctx, pg

def tap(pg, sel, touch):
    loc = pg.locator(sel).first; loc.scroll_into_view_if_needed(); (loc.tap() if touch else loc.click())

def start(pg, fault, seed=7, lvl='tech'):
    ok = pg.evaluate("a => window.__sim.startJob(a[0], a[1], a[2], a[3])", [CFG, fault, seed, lvl])
    pg.wait_for_selector('#scr-job:not(.hidden)'); pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))")
    return ok

def key(pg, c):
    pg.evaluate("c => document.querySelector('#keyseg button[data-c=\"' + c + '\"]').click()", c)

def part(pg, board, q, pid, touch):
    tap(pg, f'#{board} [data-act="change"]', touch); pg.locator(f'#{board} [data-role="search"]').fill(q); tap(pg, f'#{board} [data-part="{pid}"]', touch)

def txt(pg, sel): return pg.inner_text(sel)

def small_targets(pg, scope):
    return pg.evaluate("""s => { const out = []; document.querySelectorAll(s + ' button, ' + s + ' [role=button], ' + s + ' [role=radio]').forEach(b => { const r = b.getBoundingClientRect(); const cs = getComputedStyle(b);
        if (!r.width || !r.height || cs.visibility === 'hidden' || b.closest('.hidden')) return; if (r.height < 44 || r.width < 44) out.push((b.id || b.className.baseVal || b.className || b.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); }); return out; }""", scope)

def shot(pg, sel, name):
    pg.evaluate("s => { const e = document.querySelector(s); if (e) { e.scrollIntoView({block:'start'}); window.scrollBy(0, -70); } }", sel); pg.wait_for_timeout(450)
    pg.screenshot(path=SHOTS + name)

# ---------------------------------------------------------------- DMM-01
def run_dmm(b):
    for lab, w, h, touch in VIEWS:
        L = 'dmm ' + lab
        ctx, pg = new_page(b, w, h, touch, L)
        start(pg, 'T-INJ-WINDING-OPEN:INJ2')
        tap(pg, '#t-meter', touch); pg.wait_for_timeout(200)
        check(f'{L} six dial positions', pg.locator('#dial-host [data-dial]').count() == 6)
        check(f'{L} dial targets >= 44 px', not small_targets(pg, '#dial-host'), small_targets(pg, '#dial-host'))
        # V DC on the battery: same reading as before the redesign
        pg.evaluate("window.__sim.showPart('BAT')")
        tap(pg, '#pb .fx.pos', touch); tap(pg, '#pb .fx.neg', touch); pg.wait_for_timeout(100)
        v = txt(pg, '#lcd-v')
        check(f'{L} V DC battery reads the engine value', 11.5 < float(v) < 13.5 and txt(pg, '#lcd-u') == 'V', v)
        check(f'{L} dial follows to V DC', pg.evaluate("window.__sim.state.dmmPos") == 'V' and pg.locator('#dial-host [data-dial="V"][aria-checked="true"]').count() == 1)
        # V AC and A: no engine value, so ---- and an explanation, never a number, not billed
        t0 = pg.evaluate("window.__sim.job.tests"); h0 = pg.evaluate("window.__sim.job.hours")
        tap(pg, '#dial-host [data-dial="VAC"]', touch); pg.wait_for_timeout(100)
        check(f'{L} V AC shows ---- + why', txt(pg, '#lcd-v') == '----' and 'does not model AC volts' in txt(pg, '#dmm-note'), (txt(pg, '#lcd-v'), txt(pg, '#dmm-note')))
        tap(pg, '#dial-host [data-dial="A"]', touch); pg.wait_for_timeout(100)
        check(f'{L} A shows ---- + why', txt(pg, '#lcd-v') == '----' and 'current' in txt(pg, '#dmm-note') and txt(pg, '#lcd-u') == 'A', txt(pg, '#dmm-note'))
        check(f'{L} V AC / A not billed', pg.evaluate("window.__sim.job.tests") == t0 and pg.evaluate("window.__sim.job.hours") == h0)
        # keyboard: arrow keys move the dial
        if not touch:
            pg.focus('#dial-host [data-dial="A"]'); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(100)
            check(f'{L} arrow key turns the dial', pg.evaluate("window.__sim.state.dmmPos") == 'C', pg.evaluate("window.__sim.state.dmmPos"))
        # continuity on a good fuse: beep (engine ohms under the cited 20 ohm threshold)
        part(pg, 'pb', 'F10', 'F10', touch)
        tap(pg, '#dial-host [data-dial="C"]', touch)
        tap(pg, '#pb [data-pt="F10:in"]', touch); tap(pg, '#pb [data-pt="F10:out"]', touch); pg.wait_for_timeout(100)
        check(f'{L} continuity good fuse beeps', 'BEEP' in txt(pg, '#ann-mode') and float(txt(pg, '#lcd-v')) < 20 and 'Fluke' in txt(pg, '#dmm-note'), (txt(pg, '#ann-mode'), txt(pg, '#lcd-v')))
        if lab == 'ipad': shot(pg, '#dmm', 'dmm-continuity-ipad.png')
        # ohms on the open injector: OL, no beep in continuity, out of spec (judging unchanged)
        part(pg, 'pb', 'INJ2', 'INJ2', touch)
        pins = pg.evaluate("[...document.querySelectorAll('#pb g.cav[data-pt]')].map(g => g.dataset.pt)")
        tap(pg, '#dial-host [data-dial="R"]', touch)
        tap(pg, f'#pb g.cav[data-pt="{pins[0]}"]', touch); tap(pg, f'#pb g.cav[data-pt="{pins[1]}"]', touch); pg.wait_for_timeout(100)
        check(f'{L} ohms open injector reads OL, out of spec', txt(pg, '#lcd-v') == 'OL' and txt(pg, '#dmm-j') == 'Out of spec', (txt(pg, '#lcd-v'), txt(pg, '#dmm-j')))
        tap(pg, '#dial-host [data-dial="C"]', touch); pg.wait_for_timeout(100)
        check(f'{L} continuity on open: no beep', 'BEEP' not in txt(pg, '#ann-mode') and 'no beep' in txt(pg, '#dmm-note').lower(), (txt(pg, '#ann-mode'), txt(pg, '#dmm-note')))
        # auto-range: a thermistor in the kilo-ohm range shows kΩ with the engine's digits
        r = pg.evaluate("(() => { const S = window.__sim.scenario; const x = S.measure('R:ECT', 'key_off', {unplug:['ECT']}); return [x.value, x.unit]; })()")
        if isinstance(r[0], (int, float)) and r[0] >= 1000:
            pg.evaluate("window.__sim.showPart('ECT')"); pg.wait_for_timeout(100)
            ep = pg.evaluate("[...document.querySelectorAll('#pb g.cav[data-pt]')].map(g => g.dataset.pt)")
            tap(pg, '#dial-host [data-dial="R"]', touch)
            tap(pg, f'#pb g.cav[data-pt="{ep[0]}"]', touch); tap(pg, f'#pb g.cav[data-pt="{ep[1]}"]', touch); pg.wait_for_timeout(150)
            check(f'{L} ohms auto-range to kΩ', txt(pg, '#lcd-u') == 'kΩ' and 3.3 < float(txt(pg, '#lcd-v')) < 3.7 and 'In spec' in txt(pg, '#dmm-j'), (txt(pg, '#lcd-v'), txt(pg, '#lcd-u'), r))
        else:
            check(f'{L} ohms auto-range to kΩ', False, ('R:ECT not in kΩ', r))
        if lab == 'phone': check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w, pg.evaluate('document.documentElement.scrollWidth'))
        if lab == 'phone': shot(pg, '#dmm', 'dmm-phone.png')
        if lab == 'desktop': shot(pg, '#dmm', 'dmm-desktop.png')
        check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w)
        ctx.close()
    # reduced motion: no settling roll, reading still shown at once
    ctx, pg = new_page(b, 820, 1180, True, 'dmm rm', rm=True)
    start(pg, 'T-INJ-WINDING-OPEN:INJ2'); tap(pg, '#t-meter', True)
    pg.evaluate("window.__sim.showPart('BAT')"); tap(pg, '#pb .fx.pos', True); tap(pg, '#pb .fx.neg', True)
    check('dmm reduced motion: no roll, value shown', pg.locator('.lcd-roll').count() == 0 and txt(pg, '#lcd-v').startswith('12'))
    ctx.close()

PARTS = {'dmm': run_dmm}
ARG = sys.argv[1] if len(sys.argv) > 1 else 'all'
names = list(PARTS) if ARG == 'all' else ARG.split(',')
with sync_playwright() as p:
    b = p.chromium.launch()
    for n in names: PARTS[n](b)
    b.close()
srv.terminate()
print(json.dumps(results, indent=1))
print('COUNT:', sum(1 for v in results.values() if v == 'PASS'), 'pass of', len(results))
print('FAILS:', fails); print('ERRORS:', errors)
json.dump({'results': results, 'fails': fails, 'errors': errors}, open(OUT + 'last-tools-' + ARG.replace(',', '_') + '.json', 'w'), indent=1)
sys.exit(1 if fails or errors else 0)
