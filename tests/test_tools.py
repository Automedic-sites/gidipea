"""Shop Bay tool tests for the 2026-12-05 tools pass: DMM-01 (rotary-dial multimeter), SCN-01 (pro scan tool),
FUS-01 (fuse boxes), CAR-01 (car stage), UI-READ (floating readout window). Each part runs on iPad (touch), desktop and phone 375.
Run: python3 tests/test_tools.py [dmm|scan|fuse|car|read|all]   (writes tests/out/last-tools-<part>.json, screenshots in tests/out/tools/)
Every number checked here comes from the fault engine; these tests also check that no number is invented where the engine has none."""
import os, sys, json, time, subprocess
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); OUT = os.path.join(ROOT, 'tests', 'out') + '/'; SHOTS = OUT + 'tools/'
os.makedirs(SHOTS, exist_ok=True)
PORT = int(os.environ.get('GDP_PORT', '8793'))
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
    pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc: pg.click('#gp-bok'))  # GAM-02: a player dismisses the badge pop-up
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
        check(f'{L} continuity good fuse beeps', 'BEEP' in txt(pg, '#ann-mode') and float(txt(pg, '#lcd-v')) < 20 and 'beeper' in txt(pg, '#dmm-note') and 'Fluke' not in txt(pg, '#dmm-note'), (txt(pg, '#ann-mode'), txt(pg, '#lcd-v'), txt(pg, '#dmm-note')))  # TOOL-NAMES-01: the threshold note stays, the brand name is gone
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

# ---------------------------------------------------------------- SCN-01
def run_scan(b):
    for lab, w, h, touch in VIEWS:
        L = 'scan ' + lab
        ctx, pg = new_page(b, w, h, touch, L)
        start(pg, 'T-INJ-WINDING-OPEN:INJ2')
        tap(pg, '#t-scan', touch); pg.wait_for_timeout(150)
        check(f'{L} boot screen shows', pg.locator('#st-body .st-boot').count() == 1)
        pg.wait_for_selector('#st-body .st-veh', timeout=4000)
        vt = txt(pg, '#st-body')
        check(f'{L} vehicle ID: build words, no made-up VIN', 'Gidipea Reference Vehicle' in vt and 'none' in vt and 'GDP-I4P-FWD-AT' in vt, vt[:200])
        sb = txt(pg, '#st-sb')
        check(f'{L} status bar: VCI + DLC volts from the engine + clock', 'VCI' in sb and ' V' in sb and ':' in sb, sb)
        if lab == 'ipad': shot(pg, '#scantool', 'scanner-vehicle-ipad.png')
        h0 = pg.evaluate("window.__sim.job.hours")
        tap(pg, '#st-body [data-go="scan"]', touch); pg.wait_for_timeout(100)
        check(f'{L} auto scan billed 0.2 h', abs(pg.evaluate("window.__sim.job.hours") - h0 - 0.2) < 0.01)
        codes = pg.evaluate("window.__sim.scenario.scanCodes().modules.flatMap(m => (m.dtcs||[]).map(d => d.code))")
        body = txt(pg, '#st-body')
        check(f'{L} codes from the engine', len(codes) > 0 and all(c in body for c in codes), (codes, body[:200]))
        check(f'{L} breadcrumb', 'Auto scan' in txt(pg, '#st-crumb') and 'Codes' in txt(pg, '#st-crumb'), txt(pg, '#st-crumb'))
        if lab == 'ipad': pg.wait_for_timeout(700); shot(pg, '#scantool', 'scanner-codes-ipad.png')
        if lab == 'phone': pg.wait_for_timeout(700); shot(pg, '#scantool', 'scanner-codes-phone.png')
        # freeze frame button on the code that stored it
        ffc = pg.evaluate("(window.__sim.scenario.freezeFrame()||{}).dtc")
        if ffc:
            tap(pg, f'#st-body [data-ff="{ffc}"]', touch)
            check(f'{L} freeze frame from the DTC row', 'Snapshot when' in txt(pg, '#st-body') and ffc in txt(pg, '#st-body'), txt(pg, '#st-body')[:200])
        tap(pg, '.st-tab[data-st="mods"]', touch)
        n = pg.evaluate("window.__sim.scenario.scanCodes().modules.length")
        check(f'{L} system list: every module with a status', pg.locator('#st-body .st-mod').count() == n, (pg.locator('#st-body .st-mod').count(), n))
        # live data + graph (engine samples, PIDs read once at this key)
        key(pg, 'KOER'); tap(pg, '.st-tab[data-st="live"]', touch)
        pids = pg.evaluate("[...document.querySelectorAll('#st-body .st-pid')].map(b => b.dataset.tp)")
        check(f'{L} live PIDs listed', len(pids) >= 3, pids)
        for tp in pids[:2]: tap(pg, f'#st-body [data-sel="{tp}"]', touch)
        t0 = pg.evaluate("window.__sim.job.tests")
        tap(pg, '#st-graph-btn', touch); pg.wait_for_timeout(200)
        check(f'{L} graph draws one chart per picked PID', pg.locator('#st-body .st-graph svg').count() == 2, pg.locator('#st-body .st-graph').count())
        check(f'{L} graph reads each picked PID once (billed)', pg.evaluate("window.__sim.job.tests") == t0 + 2, pg.evaluate("window.__sim.job.tests") - t0)
        # samples come from the engine's seeded noise streams (S.reading(..., stream)); each new draw advances the stream, so
        # check the shape instead of one value: 24 samples, a numeric last value with the engine's unit
        lab_ = pg.get_attribute('#st-body .st-graph svg', 'aria-label') or ''
        gv = txt(pg, '#st-body .st-graph .gv')
        check(f'{L} graph: 24 engine samples with unit', 'over 24 samples' in lab_ and gv.split()[0].replace('-', '').replace('.', '').isdigit(), (lab_, gv))
        if lab == 'ipad': shot(pg, '#scantool', 'scanner-graph-ipad.png')
        if lab == 'desktop': shot(pg, '#scantool', 'scanner-graph-desktop.png')
        tap(pg, '#st-graph-btn', touch)
        check(f'{L} back to the PID list', pg.locator('#st-body .st-pid').count() == len(pids))
        # clear codes needs a confirm
        tap(pg, '#b-clear', touch)
        check(f'{L} clear asks first', pg.locator('#st-clear-ok').count() == 1)
        tap(pg, '#st-clear-no', touch)
        check(f'{L} cancel keeps codes', 'cancelled' in txt(pg, '#st-msg'))
        tap(pg, '#b-clear', touch); tap(pg, '#st-clear-ok', touch)
        check(f'{L} clear confirmed', 'Codes cleared' in txt(pg, '#st-msg'), txt(pg, '#st-msg'))
        tap(pg, '#b-drive', touch)
        check(f'{L} drive still works', 'Test drive done' in txt(pg, '#st-msg'), txt(pg, '#st-msg'))
        check(f'{L} scan tool tap targets', not small_targets(pg, '#scantool'), small_targets(pg, '#scantool'))
        check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w, pg.evaluate('document.documentElement.scrollWidth'))
        ctx.close()
    ctx, pg = new_page(b, 820, 1180, True, 'scan rm', rm=True)
    start(pg, 'T-INJ-WINDING-OPEN:INJ2'); tap(pg, '#t-scan', True); pg.wait_for_timeout(100)
    check('scan reduced motion: no boot wait, vehicle ID at once', pg.locator('#st-body .st-veh').count() == 1)
    ctx.close()

# ---------------------------------------------------------------- FUS-01
def run_fuse(b):
    for lab, w, h, touch in VIEWS:
        L = 'fuse ' + lab
        ctx, pg = new_page(b, w, h, touch, L)
        start(pg, 'T-FUSE-OPEN:F10', 7, 'apprentice')
        tap(pg, '#t-meter', touch); tap(pg, '#pb [data-act="fusebox"]', touch); pg.wait_for_selector('#fbx:not(.hidden)')
        want = pg.evaluate("(() => { const cm = window.__sim.scenario.E.cm(window.__sim.scenario.cm.id); const o = {}; Object.values(cm.fuseById).forEach(f => o[f.id] = f.box); Object.values(cm.relayById).forEach(r => o[r.id] = r.box); return o; })()")
        seen = {}
        for bx in ['PDC-U', 'PDC-I']:
            tap(pg, f'#fbx-tabs [data-box="{bx}"]', touch)
            for i in pg.evaluate("[...document.querySelectorAll('#fbx-box [data-fuse], #fbx-box [data-relay]')].map(e => e.dataset.fuse || e.dataset.relay)"): seen[i] = bx
        check(f'{L} every fuse and relay in its box', seen == want, (len(seen), len(want), [k for k in want if seen.get(k) != want[k]][:5]))
        check(f'{L} fuse box tap targets', not small_targets(pg, '#fbx'), small_targets(pg, '#fbx')[:6])
        # F10 is in PDC-U; key on; test both top points with the meter
        tap(pg, '#fbx-tabs [data-box="PDC-U"]', touch)
        key(pg, 'KOEO'); pg.wait_for_timeout(50)
        t0 = pg.evaluate("window.__sim.job.tests")
        tap(pg, '#fbx .fb-tp[data-pt="F10:in"]', touch); pg.wait_for_timeout(100)
        rin = txt(pg, '#fbx-read'); vin = txt(pg, '#lcd-v')
        tap(pg, '#fbx .fb-tp[data-pt="F10:out"]', touch); pg.wait_for_timeout(100)
        rout = txt(pg, '#fbx-read'); vout = txt(pg, '#lcd-v')
        check(f'{L} F10 input live (engine)', float(vin) > 11 and 'input side' in rin, (vin, rin))
        check(f'{L} F10 load side dead (engine)', float(vout) < 1 and 'load side' in rout, (vout, rout))
        check(f'{L} test points billed + logged', pg.evaluate("window.__sim.job.tests") == t0 + 2 and pg.evaluate("window.__sim.scenario.log.some(l => l.tp === 'FUSE:F10/in')"))
        check(f'{L} test points marked live / dead', pg.locator('#fbx .fb-tp.live[data-pt="F10:in"]').count() == 1 and pg.locator('#fbx .fb-tp.dead[data-pt="F10:out"]').count() == 1)
        # test light
        tap(pg, '#fbx-modes [data-mode="light"]', touch); tap(pg, '#fbx .fb-tp[data-pt="F10:in"]', touch)
        check(f'{L} test light lights on a live point', 'on' in pg.get_attribute('#fbx-lamp', 'class') and 'test light ON' in txt(pg, '#fbx-read'), txt(pg, '#fbx-read'))
        tap(pg, '#fbx .fb-tp[data-pt="F10:out"]', touch)
        check(f'{L} test light off on the dead side', 'on' not in pg.get_attribute('#fbx-lamp', 'class').split())
        if lab == 'ipad': shot(pg, '#fbx .fbx-panel', 'fusebox-test-ipad.png')
        # pull + inspect: blown link from the engine (ohms check across the fuse)
        tap(pg, '#fbx [data-pull="F10"]', touch); pg.wait_for_selector('#fbx-insp:not(.hidden)', timeout=3000)
        check(f'{L} pulled F10: broken link drawn', pg.locator('#fbx-insp .fb-big .lk.br').count() == 2 and 'blown' in txt(pg, '#fbx-insp'), txt(pg, '#fbx-insp')[:120])
        check(f'{L} pull logged as the ohms check', pg.evaluate("window.__sim.scenario.log.some(l => l.tp === 'FUSE:F10')") and 'Pulled and inspected fuse F10' in pg.text_content('#notes'))
        if lab == 'ipad': pg.wait_for_timeout(300); pg.screenshot(path=SHOTS + 'fusebox-pulled-ipad.png')
        if lab == 'phone': pg.wait_for_timeout(300); pg.screenshot(path=SHOTS + 'fusebox-pulled-phone.png')
        tap(pg, '#fbx-reinstall', touch)
        tap(pg, '#fbx [data-pull="F11"]', touch); pg.wait_for_selector('#fbx-insp:not(.hidden)', timeout=3000)
        check(f'{L} good fuse F11: link intact', pg.locator('#fbx-insp .fb-big .lk.br').count() == 0 and 'intact' in txt(pg, '#fbx-insp'))
        tap(pg, '#fbx-reinstall', touch)
        tap(pg, '#fbx [data-pull="F10"]', touch); pg.wait_for_selector('#fbx-insp:not(.hidden)', timeout=3000)
        tap(pg, '#fbx-replace', touch); pg.wait_for_timeout(150)
        check(f'{L} replace routes to the repair flow with F10 picked', pg.is_visible('#p-repair') and pg.evaluate("window.__sim.state.rTarget") == 'F10' and pg.evaluate("window.__sim.state.rAction") == 'replace')
        tap(pg, '#b-repair', touch); pg.wait_for_selector('#ov-win:not(.hidden)', timeout=5000)
        check(f'{L} blown-fuse job solved from the fuse box', pg.is_visible('#ov-win'))
        if lab == 'desktop':
            # a short to ground: the new fuse blows again (comeback flow unchanged)
            start(pg, 'T-FEED-SHORT-GND:IGN100.1', 7, 'tech')
            tap(pg, '#t-meter', touch); tap(pg, '#pb [data-act="fusebox"]', touch); pg.wait_for_selector('#fbx:not(.hidden)')
            tap(pg, '#fbx [data-pull="F10"]', touch); pg.wait_for_selector('#fbx-insp:not(.hidden)', timeout=3000)
            check(f'{L} short job: fuse blown', 'blown' in txt(pg, '#fbx-insp'))
            tap(pg, '#fbx-replace', touch); tap(pg, '#b-repair', touch); pg.wait_for_selector('#ov-comeback:not(.hidden)', timeout=5000)
            check(f'{L} short job: new fuse blows again', 'BLEW AGAIN' in txt(pg, '#cb-title'))
            shot(pg, '#scr-job', 'fusebox-desktop-after.png')
        check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w)
        ctx.close()
    ctx, pg = new_page(b, 375, 812, True, 'fuse rm', rm=True)
    start(pg, 'T-FUSE-OPEN:F10', 7, 'apprentice'); tap(pg, '#t-pprobe', True); tap(pg, '#pp [data-act="fusebox"]', True)
    tap(pg, '#fbx [data-pull="F10"]', True); pg.wait_for_timeout(50)
    check('fuse reduced motion: inspect shows at once', pg.is_visible('#fbx-insp') and pg.locator('#fbx .fb-cell.pulling').count() == 0)
    key(pg, 'KOEO'); tap(pg, '#fbx-reinstall', True); tap(pg, '#fbx .fb-tp[data-pt="F10:in"]', True)
    check('fuse from the Power Probe: tip reads the fuse test point', float(txt(pg, '#pp-volts').split()[0]) > 11, txt(pg, '#pp-volts'))
    ctx.close()

# ---------------------------------------------------------------- CAR-01
def run_car(b):
    for lab, w, h, touch in VIEWS:
        L = 'car ' + lab
        ctx, pg = new_page(b, w, h, touch, L)
        start(pg, 'T-INJ-WINDING-OPEN:INJ2')
        check(f'{L} car stage on the job screen', pg.is_visible('#car-stage .cs-svg'))
        # every part the boards can show maps to a spot on the car
        miss = pg.evaluate("""(() => { const S = window.__sim.scenario, E = S.E, cm = E.cm(S.cm.id), out = [];
            const ids = Object.keys(E.connectors).concat(Object.keys(cm.fuseById));
            ids.forEach(id => { const c = E.connectors[id], f = cm.fuseById[id]; const r = window.GDPCarStage.resolve(id, { zone: c && c.zone, owner: c && (cm.connOwner[id] || c.owner), box: f ? f.box : c && c.kind === 'relay' && cm.relayById[id] ? cm.relayById[id].box : null });
              if (!r || !r.p) out.push(id); }); return out; })()""")
        check(f'{L} every part has a location', not miss, miss[:8])
        exact = pg.evaluate("""(() => { const S = window.__sim.scenario, E = S.E, cm = E.cm(S.cm.id); let n = 0, a = 0;
            Object.keys(E.connectors).forEach(id => { const c = E.connectors[id]; if (c.zone === 6) return; const r = window.GDPCarStage.resolve(id, { zone: c.zone, owner: cm.connOwner[id] || c.owner, box: c.kind === 'relay' && cm.relayById[id] ? cm.relayById[id].box : null }); n++; if (r.approx) a++; }); return [n, a]; })()""")
        results[f'{L} approximate locations (non-HV)'] = f'{exact[1]} of {exact[0]}'
        tap(pg, '#t-meter', touch)
        pg.evaluate("window.__sim.showPart('BAT')"); pg.wait_for_timeout(700)
        # CAR-CLARITY-01: after the move the camera is redrawn at its real size (wider svg, translate only), so check the zoom itself
        tf = pg.evaluate("(()=>{const c=GDPCarStage.clarity(), v=document.querySelector('#car-stage .cs-view'), cam=document.getElementById('cs-cam'); return [c.z, cam.getBoundingClientRect().width / v.clientWidth];})()")
        check(f'{L} picking the battery zooms the camera', tf[0] > 1.5 and tf[1] > 1.5 and pg.get_attribute('#car-stage', 'data-focus') == 'BAT', tf)
        check(f'{L} label names the spot', 'Battery' in txt(pg, '#cs-lbl'), txt(pg, '#cs-lbl'))
        dur = pg.evaluate("getComputedStyle(document.getElementById('cs-cam')).transitionDuration")
        check(f'{L} camera move <= 600 ms', all(float(d.strip().rstrip('s')) <= 0.6 for d in dur.split(',')), dur)
        if lab == 'ipad': shot(pg, '#car-stage', 'car-zoom-battery-ipad.png')
        # a test from the list moves the camera to that part (injector 2)
        pg.fill('#m-search', 'INJ2'); pg.wait_for_timeout(100)
        first = pg.evaluate("(document.querySelector('#m-list .ck[data-tp]')||{}).dataset?.tp")
        if first:
            tap(pg, f'#m-list .ck[data-tp="{first}"]', touch); pg.wait_for_timeout(700)
            check(f'{L} list test moves the camera to its part', pg.get_attribute('#car-stage', 'data-focus') in ('INJ2', 'ECM-A', 'ECM-B', 'ECM-C', 'C101'), pg.get_attribute('#car-stage', 'data-focus'))
        if lab == 'desktop': shot(pg, '#car-stage', 'car-zoom-injector-desktop.png')
        tap(pg, '#t-scan', touch); pg.wait_for_timeout(700)
        check(f'{L} scan tool zooms to the DLC', pg.get_attribute('#car-stage', 'data-focus') == 'DLC')
        tap(pg, '#cs-all', touch); pg.wait_for_timeout(700)
        check(f'{L} whole-car button', pg.get_attribute('#car-stage', 'data-focus') == '')
        tap(pg, '#t-meter', touch); tap(pg, '#pb [data-act="fusebox"]', touch); pg.wait_for_timeout(200)
        check(f'{L} fuse box zooms to its box', pg.get_attribute('#car-stage', 'data-focus') in ('PDC-U', 'PDC-I'))
        tap(pg, '#fbx-close', touch)
        if lab == 'phone': pg.evaluate("window.__sim.showPart('PDC-I' in {} ? 'F51' : 'F51')"); pg.wait_for_timeout(700); shot(pg, '#car-stage', 'car-zoom-interior-fuse-phone.png')
        check(f'{L} car stage tap targets', not small_targets(pg, '#car-stage'), small_targets(pg, '#car-stage'))
        check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w, pg.evaluate('document.documentElement.scrollWidth'))
        ctx.close()
    ctx, pg = new_page(b, 375, 812, True, 'car rm', rm=True)
    start(pg, 'T-INJ-WINDING-OPEN:INJ2'); pg.evaluate("window.__sim.showPart('BAT')")
    check('car reduced motion: camera jumps (no transition)', pg.evaluate("document.getElementById('cs-cam').classList.contains('instant')") and pg.evaluate("getComputedStyle(document.getElementById('cs-cam')).transitionDuration") in ('0s',))
    ctx.close()

# ---------------------------------------------------------------- UI-READ
RO = SHOTS + 'readouts/'
def ro_box_ok(pg, L, tool, w):
    """the floating readout window is visible, names the tool, big digits, inside the viewport, not over the tool tray"""
    g = pg.evaluate("""() => { const r = document.getElementById('ro'); if (!r || r.classList.contains('hidden')) return null;
        const b = r.getBoundingClientRect(), t = document.getElementById('tray'), tb = t ? t.getBoundingClientRect() : null, d = r.classList.contains('docked');
        return { tool: document.getElementById('ro-tool').textContent, v: document.getElementById('ro-v').textContent, u: document.getElementById('ro-u').textContent,
          fs: parseFloat(getComputedStyle(document.getElementById('ro-v')).fontSize), left: b.left, right: b.right, top: b.top, bottom: b.bottom, docked: d,
          overTray: !d && tb ? b.bottom > tb.top + 1 : false, hideH: document.getElementById('ro-x').getBoundingClientRect().height,
          noteInside: !!r.querySelector('.ro-box small, .ro-box p') }; }""")
    check(f'{L} {tool}: readout window shown', g is not None and tool.lower() in g['tool'].lower(), g)
    if not g: return g
    check(f'{L} {tool}: large digits + unit box', g['fs'] >= 24, g['fs'])
    check(f'{L} {tool}: inside the viewport, not over the tool tray', g['left'] >= 0 and g['right'] <= w + 0.5 and not g['overTray'], g)
    check(f'{L} {tool}: Hide button >= 46 px, no notes inside the box', g['hideH'] >= 46 and not g['noteInside'], g)
    return g

def run_read(b):
    os.makedirs(RO, exist_ok=True)
    for lab, w, h, touch in VIEWS:
        L = 'read ' + lab
        ctx, pg = new_page(b, w, h, touch, L)
        start(pg, 'T-FUSE-OPEN:F10', 7, 'apprentice')
        check(f'{L} no readout before any reading', pg.locator('#ro:not(.hidden)').count() == 0)
        # multimeter: battery volts, mirrored exactly; the LCD keeps its own reading
        tap(pg, '#t-meter', touch); pg.evaluate("window.__sim.showPart('BAT')")
        tap(pg, '#pb .fx.pos', touch); tap(pg, '#pb .fx.neg', touch); pg.wait_for_timeout(200)
        g = ro_box_ok(pg, L, 'Multimeter', w)
        check(f'{L} multimeter: mirror equals the LCD (LCD kept)', g and g['v'] == txt(pg, '#lcd-v') and g['u'] == txt(pg, '#lcd-u') and pg.is_visible('#lcd-v'), (g, txt(pg, '#lcd-v')))
        check(f'{L} multimeter: value chip on the car stage', g and g['v'] in txt(pg, '#cs-read'), txt(pg, '#cs-read'))
        pg.evaluate("window.scrollTo(0, document.getElementById('lcd').getBoundingClientRect().top + scrollY - 80)"); pg.wait_for_timeout(350)
        pg.screenshot(path=RO + f'multimeter-{lab}.png')
        # Power Probe tip on battery +
        tap(pg, '#t-pprobe', touch); pg.evaluate("window.__sim.showPart('BAT')"); pg.wait_for_timeout(100)
        tap(pg, '#pp .fx.pos', touch); pg.wait_for_timeout(200)
        g = ro_box_ok(pg, L, 'Circuit Probe', w)  # TOOL-NAMES-01: renamed (was Power Probe)
        on_tool = txt(pg, '#pp-volts')
        check(f'{L} power probe: mirror equals the probe display (display kept)', g and (g['v'] + (' ' + g['u'] if g['u'] else '')) == on_tool.strip(), (g, on_tool))
        pg.evaluate("window.scrollTo(0, document.getElementById('pp-volt').getBoundingClientRect().top + scrollY - 80)"); pg.wait_for_timeout(350)
        pg.screenshot(path=RO + f'power-probe-{lab}.png')
        # scan tool live value
        tap(pg, '#t-scan', touch); pg.wait_for_timeout(200)
        key(pg, 'KOER'); tap(pg, '.st-tab[data-st="live"]', touch); pg.wait_for_timeout(200)
        tp = pg.evaluate("(() => { const b = document.querySelector('#p-scan .st-pid'); return b ? b.dataset.tp : null; })()")
        if tp:
            pg.evaluate("tp => document.querySelector('#p-scan .st-pid[data-tp=\"' + tp + '\"]').click()", tp); pg.wait_for_timeout(250)
            g = ro_box_ok(pg, L, 'Scan tool', w)
            check(f'{L} scan tool: live value mirrored from the engine read', g and (pg.evaluate("tp => (window.__sim.state.live[tp] || {}).txt", tp) or '').startswith(g['v']), (g, tp))
            pg.evaluate("window.scrollTo(0, document.getElementById('p-scan').getBoundingClientRect().top + scrollY - 80)"); pg.wait_for_timeout(350)
            pg.screenshot(path=RO + f'scan-live-{lab}.png')
        else:
            check(f'{L} scan tool: live PID button found', False, 'no .st-pid')
        key(pg, 'KOEO')
        # fuse box: meter + test light + pull, window docks inside the overlay (never covers the fuses)
        tap(pg, '#t-meter', touch); tap(pg, '#pb [data-act="fusebox"]', touch); pg.wait_for_selector('#fbx:not(.hidden)')
        tap(pg, '#fbx-tabs [data-box="PDC-U"]', touch); key(pg, 'KOEO'); pg.wait_for_timeout(50)
        tap(pg, '#fbx .fb-tp[data-pt="F10:in"]', touch); pg.wait_for_timeout(200)
        g = ro_box_ok(pg, L, 'Multimeter', w)
        check(f'{L} fuse box: window docked in the overlay, result line kept below it', g and g['docked'] and pg.evaluate("!!(document.getElementById('fbx-ro-dock').compareDocumentPosition(document.getElementById('fbx-read')) & Node.DOCUMENT_POSITION_FOLLOWING) && document.getElementById('ro').parentNode.id === 'fbx-ro-dock'") and len(txt(pg, '#fbx-read')) > 0, g)
        check(f'{L} fuse box: docked window stays in view while the grid scrolls', pg.evaluate("(() => { const p = document.querySelector('#fbx .fbx-panel'); p.scrollTop = p.scrollHeight; const r = document.getElementById('ro').getBoundingClientRect(), pr = p.getBoundingClientRect(); return r.top >= pr.top - 16 && r.bottom <= pr.bottom && r.height > 60; })()"))
        pg.evaluate("document.querySelector('#fbx [data-pull=\"F10\"]').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
        pg.screenshot(path=RO + f'fusebox-meter-{lab}.png')
        tap(pg, '#fbx-modes [data-mode="light"]', touch); tap(pg, '#fbx .fb-tp[data-pt="F10:in"]', touch); pg.wait_for_timeout(200)
        g = ro_box_ok(pg, L, 'Test light', w)
        check(f'{L} test light: ON mirrored, lamp on the tool kept', g and g['v'] == 'ON' and 'on' in pg.get_attribute('#fbx-lamp', 'class').split(), g)
        pg.screenshot(path=RO + f'test-light-{lab}.png')
        tap(pg, '#fbx [data-pull="F10"]', touch); pg.wait_for_selector('#fbx-insp:not(.hidden)', timeout=3000); pg.wait_for_timeout(300)
        g = ro_box_ok(pg, L, 'Fuse check', w)
        check(f'{L} fuse check: blown F10 reads OL from the engine', g and g['v'] == 'OL', g)
        pg.screenshot(path=RO + f'fuse-pull-{lab}.png')
        tap(pg, '#fbx-close', touch); pg.wait_for_timeout(200)
        # UI-IPAD (2026-12-05): on two / three-column layouts (tablet landscape, desktop) the window docks under the car stage instead of floating
        check(f'{L} after closing the fuse box the window floats again (or docks under the car on 2/3-column layouts)', pg.evaluate("(() => { const r = document.getElementById('ro'), lay = document.body.dataset.lay; return (lay === 'desk' || lay === 'tabletL') ? r.parentNode.id === 'ro-dock' : (r.parentNode === document.body && !r.classList.contains('docked')); })()"))
        tap(pg, '#ro-x', touch)
        check(f'{L} Hide tucks the window away', pg.locator('#ro.hidden').count() == 1)
        check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w, pg.evaluate('document.documentElement.scrollWidth'))
        ctx.close()

# ---------------------------------------------------------------- PP-02
def is_yellow(c):
    import re, colorsys
    m = re.findall(r'[\d.]+', c or '')
    if len(m) < 3: return False
    r, g, b = [float(x) / 255 for x in m[:3]]
    if len(m) >= 4 and float(m[3]) == 0: return False
    h, l, sat = colorsys.rgb_to_hls(r, g, b)
    return 38 / 360 <= h <= 62 / 360 and sat > 0.5 and 0.3 < l < 0.85

def run_pp(b):
    for lab, w, h, touch in VIEWS:
        L = 'pp02 ' + lab
        ctx, pg = new_page(b, w, h, touch, L)
        start(pg, 'T-INJ-WINDING-OPEN:INJ2')
        tap(pg, '#t-pprobe', touch); pg.evaluate("window.__sim.showPart('BAT')"); tap(pg, '#pp .fx.pos', touch); pg.wait_for_timeout(200)
        cols = pg.evaluate("""() => { const g = (sel, p) => { const e = document.querySelector(sel); return e ? getComputedStyle(e)[p] : null; };
            const mk = document.querySelector('#pp g.mk circle'); return { body: g('.pp-body', 'backgroundImage') + ' ' + g('.pp-body', 'backgroundColor'), tile: g('.tool[data-tool="pprobe"] .tic', 'backgroundColor'),
              under: g('.tool[data-tool="pprobe"]', 'borderBottomColor'), panel: getComputedStyle(document.getElementById('panel-host')).getPropertyValue('--tc'), tip: mk ? mk.getAttribute('fill') : null }; }""")
        import re
        allc = re.findall(r'rgba?\([^)]*\)', cols['body']) + [cols['tile'], cols['under']]
        check(f'{L} no yellow / gold on the Power Probe (body, tray tile, accent)', not any(is_yellow(c) for c in allc), cols)
        check(f'{L} tip marker is Go Mango, not gold', (cols['tip'] or '').upper() in ('#E85920', ''), cols['tip'])
        check(f'{L} behaviour unchanged: tip reads battery volts', 11 < float(txt(pg, '#pp-volts').split()[0]) < 14, txt(pg, '#pp-volts'))
        check(f'{L} tap targets', not small_targets(pg, '#p-pprobe'), small_targets(pg, '#p-pprobe')[:6])
        check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w)
        shot(pg, '#p-pprobe', f'pp02-power-probe-{lab}.png')
        ctx.close()

PARTS = {'dmm': run_dmm, 'scan': run_scan, 'fuse': run_fuse, 'car': run_car, 'read': run_read, 'pp': run_pp}
ARG = sys.argv[1] if len(sys.argv) > 1 else 'all'
ALL = ['dmm', 'scan', 'fuse', 'car', 'read', 'pp']  # parts that are shipped; add each new tool's part when its task is committed
names = ALL if ARG == 'all' else ARG.split(',')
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
