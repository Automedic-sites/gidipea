"""Gidipea Shop Bay: checks for the Ferrari-critique fixes (FRC-xx, 2026-12-05, see TEAM-CHECKLIST.md).
Usage: python3 tests/test_frc.py [part,part]   parts: score (FRC-01) ... ; default = every shipped part.
Runs its own static server on port 8781 so it can run next to the other browser tests."""
import os, sys, json, time, subprocess
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); OUT = os.path.join(ROOT, 'tests', 'out') + '/'
os.makedirs(OUT, exist_ok=True)
PORT = int(os.environ.get('FRC_PORT', '8781'))
VIEWS = [('ipad', 820, 1180, True), ('desktop', 1280, 900, False), ('phone', 375, 812, True)]
results, fails, errors = {}, [], []

def check(name, cond, info=''):
    results[name] = 'PASS' if cond else 'FAIL ' + str(info)[:400]
    if not cond: fails.append(name)

def new_page(b, w, h, touch, label):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
    pg = ctx.new_page(); pg.set_default_timeout(8000)
    pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc: pg.click('#gp-bok'))
    pg.add_locator_handler(pg.locator('#ov-lvlup:not(.hidden)'), lambda loc: pg.click('#lu-ok'))
    pg.on('console', lambda m: errors.append(f'{label} console: {m.text}') if m.type == 'error' and '407' not in m.text else None)
    pg.on('pageerror', lambda e: errors.append(f'{label} pageerror: {e}'))
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.clear(); localStorage.setItem('gdp-sim-tut','1')"); pg.reload(); pg.wait_for_function("!document.getElementById('b-next').disabled")
    return ctx, pg

def tap(pg, sel, touch):
    loc = pg.locator(sel).first; loc.scroll_into_view_if_needed(); (loc.tap() if touch else loc.click())

def start(pg, fault, seed=7, lvl='apprentice', cfg='GDP-I4P-FWD-AT'):
    pg.evaluate("a => window.__sim.startJob(a[0], a[1], a[2], a[3])", [cfg, fault, seed, lvl])
    pg.wait_for_selector('#scr-job:not(.hidden)')
    pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))")

def solve_path(pg, touch, skip_scan=False):
    rv = pg.evaluate("window.__sim.scenario.reveal()")
    for st in rv['solution_path']:
        if st['tp'] == 'SCAN':
            if not skip_scan: tap(pg, '#t-scan', touch); tap(pg, '#b-scan', touch)
            continue
        kind = pg.evaluate("tp => window.__sim.entry(tp).kind", st['tp'])
        if st.get('condition'): tap(pg, f'#keyseg button[data-c="{st["condition"]}"]', touch)
        if kind == 'live':
            tap(pg, '#t-scan', touch); tap(pg, '.st-tab[data-st="live"]', touch); tap(pg, f'.st-pid[data-tp="{st["tp"]}"]', touch)
        else:
            tap(pg, '#t-meter', touch); pg.fill('#m-search', st['tp']); tap(pg, f'#m-list .ck[data-tp="{st["tp"]}"]', touch)
    return rv

def repair(pg, rv, touch):
    fx = rv['fix'][0]
    cat = pg.evaluate("""t => { const S = window.__sim.scenario, cm = S.E.cm(S.cm.id);
        if (cm.fuseById[t] || cm.relayById[t]) return 'fuse'; if (/^G\\d{3}$/.test(t)) return 'ground';
        if (cm.components[t]) return 'part'; if (cm.circuits[t] || cm.buses[t]) return 'wire'; if (cm.modules[t]) return 'module'; if (cm.connOwner[t]) return 'conn'; return null; }""", fx['target'])
    tap(pg, '#t-repair', touch); tap(pg, f'.cat[data-cat="{cat}"]', touch); pg.fill('#r-search', fx['target'])
    tap(pg, f'#r-list .ck[data-id="{fx["target"]}"]', touch); tap(pg, f'#r-acts .chip[data-act="{fx["action"]}"]', touch); tap(pg, '#b-repair', touch)
    pg.wait_for_selector('#ov-win:not(.hidden)')

# ---------------------------------------------------------------- FRC-01 scoring: scan first is never an extra check
def run_score(b):
    lab, w, h, touch = VIEWS[0]
    L = 'score ' + lab
    ctx, pg = new_page(b, w, h, touch, L)
    start(pg, 'T-FUSE-OPEN:F10')
    check(f'{L} job start logs no check', pg.evaluate("window.__sim.scenario.log.length") == 0, pg.evaluate("window.__sim.scenario.log.map(l=>l.tp)"))
    tap(pg, '#t-scan', touch); pg.wait_for_timeout(1700)
    check(f'{L} opening the scanner (status bar volts) logs no check', pg.evaluate("window.__sim.scenario.log.length") == 0, pg.evaluate("window.__sim.scenario.log.map(l=>l.tp)"))
    check(f'{L} status bar still shows DLC volts from the engine', 'V' in pg.inner_text('#st-sb'), pg.inner_text('#st-sb'))
    tap(pg, '#b-scan', touch); pg.wait_for_timeout(400)
    check(f'{L} SCAN press is logged once', pg.evaluate("window.__sim.scenario.log.map(l=>l.tp)") == ['SCAN'], pg.evaluate("window.__sim.scenario.log.map(l=>l.tp)"))
    rv = solve_path(pg, touch, skip_scan=True); repair(pg, rv, touch)
    br = pg.inner_text('#w-break'); did = pg.inner_text('#w-did')
    check(f'{L} scan + exact path = no extra checks on the results card', 'Extra checks' not in br and 'did not narrow' not in did, (br, did))
    check(f'{L} FRC-22: scan + exact path is not over book (book includes the opening scan)', pg.evaluate("window.__sim.job.hours <= window.__sim.job.book") and 'Over book' not in br, (pg.evaluate("[window.__sim.job.hours, window.__sim.job.book]"), br))
    check(f'{L} diagnosis score 100 for scan + exact path', 'path 100%, order 100%' in br and pg.evaluate("document.querySelector('#w-break dd').textContent") == '100', br)
    pg.click('#w-bay') if not touch else pg.tap('#w-bay'); pg.wait_for_selector('#scr-bay:not(.hidden)')
    # a real extra check still counts
    start(pg, 'T-FUSE-OPEN:F10')
    tap(pg, '#t-meter', touch); pg.fill('#m-search', 'FUSE:F11/in'); tap(pg, '#m-list .ck[data-tp="FUSE:F11/in"]', touch)
    rv = solve_path(pg, touch); repair(pg, rv, touch)
    check(f'{L} an off-path test is still an extra check', 'Extra checks: 1' in pg.inner_text('#w-break'), pg.inner_text('#w-break'))
    ctx.close()

# ---------------------------------------------------------------- FRC-02 the floating readout is a slim strip
def run_strip(b):
    for lab, w, h, touch in VIEWS:
        L = 'strip ' + lab
        ctx, pg = new_page(b, w, h, touch, L)
        start(pg, 'T-FUSE-OPEN:F10')
        tap(pg, '#t-meter', touch); pg.fill('#m-search', 'FUSE:F10/in'); tap(pg, '#m-list .ck[data-tp="FUSE:F10/in"]', touch); pg.wait_for_timeout(400)
        g = pg.evaluate("""() => { const r = document.getElementById('ro').getBoundingClientRect(), t = document.getElementById('tray').getBoundingClientRect();
            return { h: r.height, l: r.left, r: r.right, b: r.bottom, tt: t.top, fs: parseFloat(getComputedStyle(document.getElementById('ro-v')).fontSize),
              v: document.getElementById('ro-v').textContent, lcd: document.getElementById('lcd-v').textContent, where: document.getElementById('ro-where').textContent,
              hide: document.getElementById('ro-x').getBoundingClientRect().height }; }""")
        check(f'{L} strip <= 80 px tall', g['h'] <= 80, g)
        check(f'{L} strip inside the viewport, above the tray', g['l'] >= 0 and g['r'] <= w and g['b'] <= g['tt'] + 1, g)
        check(f'{L} digits >= 24 px, mirror = LCD, Hide >= 46 px', g['fs'] >= 24 and g['v'] == g['lcd'] and g['hide'] >= 46, g)
        check(f'{L} where line kept', len(g['where']) > 3, g)
        check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w)
        ctx.close()

# ---------------------------------------------------------------- FRC-03 phone HUD: one-line clock, no streak / level collision
def run_hud(b):
    for lab, w, h, touch in VIEWS:
        L = 'hud ' + lab
        ctx, pg = new_page(b, w, h, touch, L)
        start(pg, 'T-FUSE-OPEN:F10')
        g = pg.evaluate("""() => { const R = i => document.getElementById(i).getBoundingClientRect(), n = R('lvl-num'), s = R('hud-streak'), c = R('clk-h'), k = R('clock'), q = R('b-qv'), hp = R('b-help');
            return { overlap: s.left < n.right - 0.5, clkH: c.height, clkFs: parseFloat(getComputedStyle(document.getElementById('clk-h')).fontSize), clkOver: k.right > q.left + 0.5, helpR: hp.right }; }""")
        check(f'{L} streak does not overlap the level badge', not g['overlap'], g)
        check(f'{L} clock "0.0 h" on one line', g['clkH'] < g['clkFs'] * 1.6, g)
        check(f'{L} HUD fits the width', not g['clkOver'] and g['helpR'] <= w, g)
        check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w)
        ctx.close()

# ---------------------------------------------------------------- FRC-04 the results title tells the truth
def run_title(b):
    lab, w, h, touch = VIEWS[1]
    L = 'title ' + lab
    ctx, pg = new_page(b, w, h, touch, L)
    start(pg, 'T-FUSE-OPEN:F10')
    rv = solve_path(pg, touch); repair(pg, rv, touch)
    clean = pg.evaluate("window.__sim.job.hours <= window.__sim.job.book")
    pg.wait_for_timeout(1600); t = pg.inner_text('#win-title'); stars = pg.locator('#stars i.on').count()
    check(f'{L} exact path at or under book = Perfect fix! with 3 stars', (t == 'Perfect fix!' and stars == 3) if clean else t == 'Fixed!', (t, stars, clean))
    pg.click('#w-bay'); pg.wait_for_selector('#scr-bay:not(.hidden)')
    start(pg, 'T-FUSE-OPEN:F10')
    for tp in ['FUSE:F11/in', 'FUSE:F12/in']:
        tap(pg, '#t-meter', touch); pg.fill('#m-search', tp); tap(pg, f'#m-list .ck[data-tp="{tp}"]', touch)
    rv = solve_path(pg, touch); repair(pg, rv, touch)
    pg.wait_for_timeout(1600); t = pg.inner_text('#win-title'); stars = pg.locator('#stars i.on').count()
    check(f'{L} extra checks = "Fixed!" even with 3 stars', t == 'Fixed!', (t, stars, pg.inner_text('#w-break')))
    check(f'{L} stars and score still shown', stars >= 1 and pg.inner_text('#w-pts').isdigit())
    ctx.close()

# ---------------------------------------------------------------- FRC-05 verify the complaint
def run_verify(b):
    for lab, w, h, touch in VIEWS:
        L = 'verify ' + lab
        ctx, pg = new_page(b, w, h, touch, L)
        start(pg, 'T-FUSE-OPEN:F10')
        bb = pg.locator('#b-verify').bounding_box()
        check(f'{L} Verify the complaint button on the ticket, >= 46 px', pg.is_visible('#b-verify') and bb['height'] >= 46 and bb['width'] >= 46, bb)
        h0 = pg.evaluate("window.__sim.job.hours")
        tap(pg, '#b-verify', touch); pg.wait_for_timeout(200)
        sy = pg.evaluate("window.__sim.scenario.symptoms().symptoms.map(x => x.text)")
        seen = pg.inner_text('#tk-seen')
        check(f'{L} observation comes from the engine symptoms()', 'Cranks but does not start' in seen and all(t in sy for t in seen.replace('You saw: ', '').rstrip('.').split(' · ')), (seen, sy))
        check(f'{L} logged in work notes, free, not a scored test', 'Complaint verified' in pg.text_content('#notes') and pg.evaluate("window.__sim.job.hours") == h0 and pg.evaluate("window.__sim.scenario.log.length") == 0)
        check(f'{L} button marked done', pg.evaluate("document.getElementById('b-verify').disabled") and 'done' in pg.get_attribute('#b-verify', 'class'))
        rv = solve_path(pg, touch); repair(pg, rv, touch)
        check(f'{L} results credit "Verified the complaint first"', 'Verified the complaint first' in pg.inner_text('#w-did'), pg.inner_text('#w-did'))
        check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w)
        if lab == 'ipad':
            pg.click('#w-bay') if not touch else pg.tap('#w-bay'); pg.wait_for_selector('#scr-bay:not(.hidden)')
            start(pg, 'T-FUSE-OPEN:F10'); rv = solve_path(pg, touch); repair(pg, rv, touch)
            check(f'{L} skipping it gives the tip', 'verify the complaint first' in pg.inner_text('#w-did'), pg.inner_text('#w-did'))
        ctx.close()

# ---------------------------------------------------------------- FRC-06 no doubled "connector connector"
def run_label(b):
    lab, w, h, touch = VIEWS[0]
    L = 'label ' + lab
    ctx, pg = new_page(b, w, h, touch, L)
    start(pg, 'T-FUSE-OPEN:F10')
    tap(pg, '#t-scan', touch); pg.wait_for_timeout(1700)
    t = pg.inner_text('#car-stage')
    check(f'{L} scan tool: car stage names the DLC once', 'Data link connector' in t and 'connector connector' not in t.lower(), t)
    bad = pg.evaluate("""() => { const out = []; const S = window.__sim.scenario, cm = S.E.cm(S.cm.id);
        Object.keys(cm.connOwner).filter(id => !/^HV-/.test(id)).forEach(id => { try { window.__sim.showPart(id); const x = document.getElementById('car-stage').innerText + ' ' + document.getElementById('p-meter').innerText; if (/connector connector/i.test(x)) out.push(id); } catch (e) {} }); return out; }""")
    check(f'{L} no part title says "connector connector"', not bad, bad[:10])
    ctx.close()

# ---------------------------------------------------------------- FRC-08 Torque's corner reaction does not cover the strip / manual
def run_corner(b):
    for lab, w, h, touch in VIEWS:
        L = 'corner ' + lab
        ctx, pg = new_page(b, w, h, touch, L)
        start(pg, 'T-FUSE-OPEN:F10')
        tap(pg, '#t-meter', touch); pg.fill('#m-search', 'FUSE:F10/in'); tap(pg, '#m-list .ck[data-tp="FUSE:F10/in"]', touch); pg.wait_for_timeout(800)  # after the 0.5 s pop-in
        g = pg.evaluate("""() => { const c = document.getElementById('t-corner'), r = document.getElementById('ro'); if (c.classList.contains('hidden')) return { shown: false };
            const a = c.getBoundingClientRect(), b = r.getBoundingClientRect(); return { shown: true, slim: c.classList.contains('slim'), h: a.height, overlap: !(a.bottom <= b.top + 0.5 || a.top >= b.bottom || a.right <= b.left || a.left >= b.right) }; }""")
        # UI-IPAD (2026-12-05): on two / three-column layouts the reading docks under the car stage and the reaction pops over the left
        # column (small pose + chip); same intent: it never covers the reading or the tool panel
        lay = pg.evaluate("document.body.dataset.lay")
        if lay in ('desk', 'tabletL'):
            # UX-GAME-01 (2026-12-05): the reaction is now a notification inside the HUD's objective strip; the HUD (sticky, on top) already covers
            # whatever part of the tool has scrolled under it, so only the tool's visible part (below the HUD) counts. Same intent: never over the tool.
            p2 = pg.evaluate("(() => { const a = document.getElementById('t-corner').getBoundingClientRect(), b = document.getElementById('panel-host').getBoundingClientRect(), top = Math.max(b.top, document.getElementById('hud').getBoundingClientRect().bottom); return !(a.right <= b.left || a.left >= b.right || a.bottom <= top || a.top >= b.bottom); })()")
            check(f'{L} reaction after a reading pops over the left column, not over the docked reading or the tool', g.get('shown') and g['h'] <= 100 and not g['overlap'] and not p2, dict(g, overTool=p2))
        else:
            check(f'{L} reaction after a reading is the speech chip only, above the strip', g.get('shown') and g['slim'] and g['h'] <= 60 and not g['overlap'], g)
        pg.wait_for_timeout(3000); tap(pg, '#ro-x', touch)
        tap(pg, '#t-scan', touch); pg.wait_for_timeout(1700); tap(pg, '#b-scan', touch); pg.wait_for_timeout(300)
        g = pg.evaluate("""() => { const c = document.getElementById('t-corner'); if (c.classList.contains('hidden')) return { shown: false }; const i = document.getElementById('tc-img').getBoundingClientRect(); return { shown: true, slim: c.classList.contains('slim'), ih: i.height }; }""")
        check(f'{L} no strip: full reaction, pose <= 100 px on tablet / phone', g.get('shown') and not g['slim'] and (g['ih'] <= 100 if w <= 900 else g['ih'] <= 140), g)
        ctx.close()

PARTS = {'score': run_score, 'strip': run_strip, 'hud': run_hud, 'title': run_title, 'verify': run_verify, 'label': run_label, 'corner': run_corner}
ALL = ['score', 'strip', 'hud', 'title', 'verify', 'label', 'corner']  # add each FRC part when its task is committed
if __name__ == '__main__':
    arg = sys.argv[1] if len(sys.argv) > 1 else 'all'
    want = ALL if arg == 'all' else arg.split(',')
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            for part in want: PARTS[part](b)
            b.close()
    finally:
        srv.terminate()
    for k, v in results.items(): print(('  ' if v == 'PASS' else '! ') + k + ('' if v == 'PASS' else ' -> ' + v))
    print('COUNT:', sum(1 for v in results.values() if v == 'PASS'), 'pass of', len(results))
    print('FAILS:', fails); print('ERRORS:', errors)
    json.dump({'results': results, 'fails': fails, 'errors': errors}, open(OUT + 'last-frc.json', 'w'), indent=1)
    sys.exit(1 if fails or errors else 0)
