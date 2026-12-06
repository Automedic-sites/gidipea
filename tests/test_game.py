"""Playwright test for the Gidipea Shop Bay game (sim-preview). Full loop on iPad + desktop, win, comeback, give-up."""
import os as _os
ROOT=_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
PUB=_os.path.join(ROOT,'public')
OUT=_os.path.join(ROOT,'tests','out')+'/'
_os.makedirs(OUT,exist_ok=True)
import subprocess, time, sys, json, os
from playwright.sync_api import sync_playwright

PORT = 8766
SHOTS = OUT+'game/'
os.makedirs(SHOTS, exist_ok=True)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
errors, results, fails = [], {}, []

def check(name, cond, info=''):
    results[name] = 'PASS' if cond else 'FAIL ' + str(info)
    if not cond: fails.append(name)

def attach(pg, label, lvlup_auto=True):
    pg.set_default_timeout(8000)
    pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc: pg.click('#gp-bok'))  # GAM-02: a player dismisses the badge pop-up
    # overhaul 2026-12-02: a level-up modal can open over the results card; the older loops just dismiss it like a player would
    if lvlup_auto: pg.add_locator_handler(pg.locator('#ov-lvlup:not(.hidden)'), lambda loc: pg.click('#lu-ok'))
    pg.on('console', lambda m: errors.append(f'{label} console.{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: errors.append(f'{label} pageerror: {e}'))
    pg.on('requestfailed', lambda r: errors.append(f'{label} requestfailed: {r.url}'))

def tap(pg, sel, touch):
    loc = pg.locator(sel).first
    loc.scroll_into_view_if_needed()
    (loc.tap() if touch else loc.click())

def open_tool(pg, tool, touch):
    tap(pg, f'#t-{tool}', touch); pg.wait_for_timeout(120)

def cat_of(pg, target):
    return pg.evaluate("""t => { const S = window.__sim.scenario, cm = S.E.cm(S.cm.id);
        if (cm.fuseById[t] || cm.relayById[t]) return 'fuse'; if (/^G\\d{3}$/.test(t)) return 'ground';
        if (cm.components[t]) return 'part'; if (cm.circuits[t] || cm.buses[t]) return 'wire'; if (cm.modules[t]) return 'module'; if (cm.connOwner[t]) return 'conn'; return null; }""", target)

def do_step(pg, step, touch):
    tp = step['tp']
    if tp == 'SCAN':
        open_tool(pg, 'scan', touch); tap(pg, '#b-scan', touch); return
    kind = pg.evaluate("tp => window.__sim.entry(tp).kind", tp)
    if step.get('condition'):
        tap(pg, f'#keyseg button[data-c="{step["condition"]}"]', touch)
    if kind == 'live':
        open_tool(pg, 'scan', touch); tap(pg, '.st-tab[data-st="live"]', touch); tap(pg, f'.st-pid[data-tp="{tp}"]', touch)
    else:
        open_tool(pg, 'meter', touch)
        pg.fill('#m-search', tp)
        tap(pg, f'#m-list .ck[data-tp="{tp}"]', touch)

def repair(pg, action, target, touch, cat=None):
    open_tool(pg, 'repair', touch)
    cat = cat or cat_of(pg, target)
    tap(pg, f'.cat[data-cat="{cat}"]', touch)
    pg.fill('#r-search', target)
    tap(pg, f'#r-list .ck[data-id="{target}"]', touch)
    if pg.locator(f'#r-acts .chip[data-act="{action}"]').count() == 0:
        return False
    tap(pg, f'#r-acts .chip[data-act="{action}"]', touch)
    tap(pg, '#b-repair', touch)
    return True

def solve(pg, touch, label, shots=None):
    rv = pg.evaluate("window.__sim.scenario.reveal()")
    for i, step in enumerate(rv['solution_path']):
        do_step(pg, step, touch)
        if shots and step['tp'] != 'SCAN' and pg.evaluate("tp => window.__sim.entry(tp).kind", step['tp']) != 'live' and 'meter' in shots:
            pg.evaluate("document.getElementById('dmm').scrollIntoView({block:'start'}); window.scrollBy(0,-150)"); pg.wait_for_timeout(500)
            pg.screenshot(path=SHOTS + shots['meter']); shots.pop('meter')
    fx = rv['fix'][0]
    ok = repair(pg, fx['action'], fx['target'], touch)
    pg.wait_for_selector('#ov-win:not(.hidden)', timeout=5000)
    return rv, ok

def small_targets(pg):
    return pg.evaluate("""() => { const out = []; document.querySelectorAll('button, select, input, .chip, .ck').forEach(b => { const r = b.getBoundingClientRect(); const cs = getComputedStyle(b);
        if (!r.width || !r.height || cs.visibility === 'hidden' || b.closest('.hidden')) return; if (r.height < 44 || r.width < 44) out.push((b.id || b.className || b.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); }); return out; }""")

def run_ipad(b):
    ctx = b.new_context(viewport={'width': 820, 'height': 1180}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); attach(pg, 'ipad')
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.clear()"); pg.reload()
    pg.wait_for_function("!document.getElementById('b-next').disabled")
    check('robots noindex', pg.get_attribute('meta[name=robots]', 'content') == 'noindex,nofollow')
    check('founder tools hidden by default', pg.is_hidden('#founder-box'))
    tap(pg, '.lvl-card[data-lvl="apprentice"]', True)
    pg.wait_for_timeout(400)
    pg.screenshot(path=SHOTS + '01-start-ipad.png')
    check('GAM-03 bay nudge: one line, names a real goal, next to Next customer', pg.is_visible('#bay-nudge') and len(pg.inner_text('#bay-nudge').split('\n')) <= 2 and pg.evaluate("document.getElementById('bay-nudge').nextElementSibling.id") == 'b-next', pg.inner_text('#bay-nudge') if pg.locator('#bay-nudge').count() else 'missing')
    check('start: small tap targets', not small_targets(pg), small_targets(pg))
    # job 1: apprentice, real random pick via UI, full win loop
    tap(pg, '#b-next', True)
    pg.wait_for_selector('#ov-tut:not(.hidden)')
    pg.wait_for_timeout(500)
    pg.screenshot(path=SHOTS + '02-tutorial-ipad.png')
    for i in range(4): tap(pg, '#tut-next', True); pg.wait_for_timeout(380)
    check('tutorial closes after 4 steps', pg.is_hidden('#ov-tut'))
    check('tutorial flag saved', pg.evaluate("localStorage.getItem('gdp-sim-tut')") == '1')
    j = pg.evaluate("({name: window.__sim.job.name, cfg: window.__sim.job.cfg, fault: window.__sim.scenario.reveal().fault.id})")
    results['ipad job1'] = j
    check('job1 is apprentice pool', pg.evaluate("f => window.__sim.levelOfFault(f.fault, f.cfg)", j) == 'apprentice')
    check('ticket shows plain build', ',' in pg.inner_text('#tk-car') and ('automatic' in pg.inner_text('#tk-car') or 'manual' in pg.inner_text('#tk-car')), pg.inner_text('#tk-car'))
    # ask torque (apprentice)
    tap(pg, '#b-ask', True)
    check('ask torque gives hint', 'Hint' in pg.inner_text('#bubble'), pg.inner_text('#bubble'))
    # ticket + tools screenshot after a scan
    open_tool(pg, 'scan', True); tap(pg, '#b-scan', True); pg.wait_for_timeout(600)
    pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(200)
    pg.screenshot(path=SHOTS + '03-ticket-tools-ipad.png')
    check('clock ticks after scan', pg.inner_text('#clk-h') != '0.0 h', pg.inner_text('#clk-h'))
    # diagram: tap a test point chip and an svg hit area
    open_tool(pg, 'diagram', True); pg.wait_for_selector('#sheet svg g.tp')
    tap(pg, '#tp-chips .chip', True)
    results['ipad diagram chip read'] = pg.inner_text('#mini-read')
    check('diagram chip measures', len(pg.inner_text('#mini-read')) > 5 and 'Tap a numbered' not in pg.inner_text('#mini-read'))
    pg.locator('#sheet g.tp circle.tp-hit').first.tap(force=True)
    check('svg test point tappable', pg.locator('#sheet g.tp.last').count() > 0)
    check('no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= 820, pg.evaluate('document.documentElement.scrollWidth'))
    check('job screen: small tap targets', not small_targets(pg), small_targets(pg))
    rv, ok = solve(pg, True, 'ipad', shots={'meter': '04-meter-reading-ipad.png'})
    check('ipad win reached', ok and pg.is_visible('#ov-win'))
    pg.wait_for_timeout(1400)
    pg.screenshot(path=SHOTS + '05-win-ipad.png')
    check('GAM-03 results nudge next to Next customer', pg.is_visible('#w-nudge') and pg.evaluate("document.getElementById('w-nudge').nextElementSibling.id") == 'w-next' and pg.evaluate("(() => { const n = window.GDPPlayer.nudge(); return !!n && document.getElementById('w-nudge').textContent === n.t; })()"), pg.inner_text('#w-nudge') if pg.locator('#w-nudge').count() else 'missing')
    results['ipad win text'] = pg.inner_text('#win-card')[:600]
    check('stars shown', pg.locator('#stars i.on').count() >= 1)
    xp = pg.evaluate("JSON.parse(localStorage.getItem('gdp-sim-xp'))")
    results['ipad xp after win'] = xp
    check('xp saved in gdp-sim-xp', xp and xp['xp'] > 0 and xp['streak'] == 1)
    if pg.is_visible('#w-diagram'):
        tap(pg, '#w-diagram', True); pg.wait_for_timeout(800)
        results['reveal marks'] = pg.evaluate("document.querySelectorAll('#sheet .rv-path, #sheet .rv-fault').length")
        tap(pg, '#b-next2', True)
    else:
        tap(pg, '#w-next', True)
    # job 2: comeback path then win
    pg.wait_for_selector('#scr-job:not(.hidden)')
    rv2 = pg.evaluate("window.__sim.scenario.reveal()")
    wrong = 'HORN' if rv2['fix'][0]['target'] != 'HORN' else 'WIPER'
    repair(pg, 'replace', wrong, True)
    pg.wait_for_selector('#ov-comeback:not(.hidden)')
    pg.wait_for_timeout(700)
    pg.screenshot(path=SHOTS + '06-comeback-ipad.png')
    check('comeback resets streak', pg.evaluate("JSON.parse(localStorage.getItem('gdp-sim-xp')).streak") == 0)
    tap(pg, '#cb-ok', True)
    rvb, ok2 = solve(pg, True, 'ipad2')
    check('win after comeback', ok2 and pg.is_visible('#ov-win'))
    results['comeback win breakdown'] = pg.inner_text('#w-break')
    # job 3: give up path
    tap(pg, '#w-next', True); pg.wait_for_selector('#scr-job:not(.hidden)')
    tap(pg, '#b-giveup', True); tap(pg, '#gu-yes', True)
    pg.wait_for_selector('#ov-win:not(.hidden)')
    check('give up shows reveal', 'Job closed' in pg.inner_text('#win-title') and len(pg.inner_text('#w-what')) > 10)
    tap(pg, '#w-bay', True)
    check('back at shop bay', pg.is_visible('#scr-bay'))
    # master: no hints
    tap(pg, '.lvl-card[data-lvl="master"]', True); tap(pg, '#b-next', True); pg.wait_for_selector('#scr-job:not(.hidden)')
    check('master hides Ask Torque', pg.is_hidden('#b-ask'))
    mj = pg.evaluate("({cfg: window.__sim.job.cfg, fault: window.__sim.scenario.reveal().fault.id})")
    check('master pool is network', pg.evaluate("f => window.__sim.levelOfFault(f.fault, f.cfg)", mj) == 'master', mj)
    rvm, okm = solve(pg, True, 'ipad-master')
    check('master win', okm)
    results['ipad final profile'] = pg.evaluate("JSON.parse(localStorage.getItem('gdp-sim-xp'))")
    results['hud'] = pg.inner_text('#hud-lvl')
    # founder tools
    tap(pg, '#w-bay', True); tap(pg, '#b-founder', True)
    check('founder tools open', pg.is_visible('#founder-box'))
    pg.screenshot(path=SHOTS + '07-founder-tools-ipad.png')
    ctx.close()


def start(pg, cfg, fault, seed=7, lvl='tech'):
    ok = pg.evaluate("a => window.__sim.startJob(a[0], a[1], a[2], a[3])", [cfg, fault, seed, lvl])
    pg.wait_for_selector('#scr-job:not(.hidden)')
    pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))")
    return ok

def close_win(pg, touch):
    tap(pg, '#w-bay', touch); pg.wait_for_selector('#scr-bay:not(.hidden)')

def run_fuse(b, label, touch):
    """Fuse / relay / ground / battery repairs through the real UI."""
    if touch:
        ctx = b.new_context(viewport={'width': 820, 'height': 1180}, device_scale_factor=2, is_mobile=True, has_touch=True)
    else:
        ctx = b.new_context(viewport={'width': 1440, 'height': 1000})
    pg = ctx.new_page(); attach(pg, label + '-fuse')
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.clear(); localStorage.setItem('gdp-sim-tut','1')"); pg.reload(); pg.wait_for_function("!document.getElementById('b-next').disabled")
    cfg = 'GDP-I4P-FWD-AT'
    # --- repair panel lists every fuse (rating + what it feeds) and relay of the build
    check(f'{label} fuse job starts', start(pg, cfg, 'T-FUSE-OPEN:F10', 7, 'apprentice'))
    check(f'{label} T-FUSE-OPEN is apprentice pool', pg.evaluate("window.__sim.levelOfFault('T-FUSE-OPEN:F10', 'GDP-I4P-FWD-AT')") == 'apprentice')
    open_tool(pg, 'repair', touch); tap(pg, '.cat[data-cat="fuse"]', touch)
    n_listed = pg.locator('#r-list .ck').count()
    want = pg.evaluate("(() => { const cm = window.__sim.scenario.E.cm(window.__sim.scenario.cm.id); return Object.keys(cm.fuseById).length + Object.keys(cm.relayById).length; })()")
    check(f'{label} repair list has every fuse + relay', n_listed == want and want > 30, (n_listed, want))
    txt = pg.inner_text('#r-list')
    check(f'{label} fuse rows show rating and load', 'Fuse F10 · 20 A' in txt and 'Ignition coils' in txt and 'Relay K02' in txt, txt[:300])
    tap(pg, '#r-list .ck[data-id="F10"]', touch)
    acts = pg.locator('#r-acts .chip').all_inner_texts()
    check(f'{label} fuse action', acts == ['Replace the fuse'], acts)
    pg.fill('#r-search', 'K02'); tap(pg, '#r-list .ck[data-id="K02"]', touch)
    acts = pg.locator('#r-acts .chip').all_inner_texts()
    check(f'{label} relay action', acts == ['Replace the relay'], acts)
    pg.fill('#r-search', 'F1'); tap(pg, '#r-list .ck[data-id="F10"]', touch)
    check(f'{label} fuse summary', 'Replace the fuse: fuse F10 (20 A, ignition coils)' in pg.inner_text('#r-summary'), pg.inner_text('#r-summary'))
    if touch:
        # panel shot: the fixed tool tray is hidden for the capture only, so the whole Repair panel (categories, fuse list, action) is visible
        pg.evaluate("document.getElementById('tray').style.visibility='hidden'"); pg.set_viewport_size({'width': 820, 'height': 1366}); pg.wait_for_timeout(300)
        pg.locator('#p-repair').screenshot(path=SHOTS + '12-repair-fuse-ipad.png')
        pg.evaluate("document.getElementById('tray').style.visibility=''"); pg.set_viewport_size({'width': 820, 'height': 1180})
    # --- multimeter: both sides of the fuse + fuse ohms
    open_tool(pg, 'meter', touch)
    for tp in ['FUSE:F10/in', 'FUSE:F10/out', 'FUSE:F10']:
        pg.fill('#m-search', tp)
        check(f'{label} meter lists {tp}', pg.locator(f'#m-list .ck[data-tp="{tp}"]').count() == 1)
    # --- fuse fix win: prove it (in, out, ohms) then replace it
    rv, ok = solve(pg, touch, label + '-fuse')
    check(f'{label} fuse fix win', ok and pg.is_visible('#ov-win') and 'fix' in pg.inner_text('#win-title').lower(), pg.inner_text('#win-title'))
    notes = pg.text_content('#notes')
    check(f'{label} fuse readings: volts in, none out, OL', 'OL' in notes and 'in spec' in notes.lower() and 'out of spec' in notes.lower(), notes[:400])
    check(f'{label} win explains the fuse', 'F10' in pg.inner_text('#w-what'), pg.inner_text('#w-what'))
    close_win(pg, touch)
    # --- blows again: shorted feed, replace the fuse first
    start(pg, cfg, 'T-FEED-SHORT-GND:IGN100.1', 7, 'tech')
    t0 = pg.evaluate("window.__sim.job.hours")
    repair(pg, 'replace', 'F10', touch)
    pg.wait_for_selector('#ov-comeback:not(.hidden)')
    check(f'{label} blew again stamp', pg.inner_text('#cb-title') == 'BLEW AGAIN!', pg.inner_text('#cb-title'))
    check(f'{label} Torque says find the short', 'short' in pg.inner_text('#bubble').lower(), pg.inner_text('#bubble'))
    check(f'{label} blew again adds time', pg.evaluate("window.__sim.job.hours") >= t0 + 1.0)
    check(f'{label} blew again counted wrong', pg.evaluate("window.__sim.scenario.score().wrong_repairs") == 1)
    if touch:
        pg.wait_for_timeout(600); pg.screenshot(path=SHOTS + '13-blew-again-ipad.png')
    tap(pg, '#cb-ok', touch)
    rv, ok = solve(pg, touch, label + '-short')
    check(f'{label} win after finding the short', ok and pg.is_visible('#ov-win'))
    check(f'{label} breakdown shows -10', '−10' in pg.inner_text('#w-break'), pg.inner_text('#w-break'))
    close_win(pg, touch)
    # --- wasted part: fuse F52 is good on a DLC feed open
    start(pg, cfg, 'T-DLC-POWER-OPEN:NET010.1', 7, 'master')
    repair(pg, 'replace', 'F52', touch)
    pg.wait_for_selector('#ov-comeback:not(.hidden)')
    check(f'{label} good fuse = wasted part', pg.inner_text('#cb-title') == 'WASTED PART', pg.inner_text('#cb-title'))
    tap(pg, '#cb-ok', touch)
    rv, ok = solve(pg, touch, label + '-dlc'); check(f'{label} DLC win (F52 rule-out on path)', ok and any(s['tp'] == 'FUSE:F52' for s in rv['solution_path']))
    close_win(pg, touch)
    # --- relay coil open: replace the relay
    start(pg, cfg, 'T-RELAY-COIL-OPEN:K02', 7, 'tech')
    rv, ok = solve(pg, touch, label + '-relay'); check(f'{label} relay fix win', ok)
    close_win(pg, touch)
    # --- ground: clean and tighten G104 for an open fan ground
    start(pg, cfg, 'T-LOAD-GROUND-OPEN:COL012.1', 7, 'apprentice')
    for st in pg.evaluate("window.__sim.scenario.reveal().solution_path"): do_step(pg, st, touch)
    repair(pg, 'clean_terminal', 'G104', touch, 'ground')
    pg.wait_for_selector('#ov-win:not(.hidden)'); check(f'{label} ground clean win', 'fix' in pg.inner_text('#win-title').lower())
    close_win(pg, touch)
    # --- battery: charge and re-test (no comeback), then replace
    start(pg, cfg, 'T-BAT-WEAK:BAT', 7, 'apprentice')
    for st in pg.evaluate("window.__sim.scenario.reveal().solution_path"): do_step(pg, st, touch)
    repair(pg, 'charge', 'BAT', touch, 'battery')
    pg.wait_for_timeout(300)
    check(f'{label} charge is not a comeback', pg.is_hidden('#ov-comeback') and pg.evaluate("window.__sim.job.comebacks") == 0)
    check(f'{label} charge says replace', 'Replace it' in pg.inner_text('#bubble'), pg.inner_text('#bubble'))
    repair(pg, 'replace', 'BAT', touch, 'battery')
    pg.wait_for_selector('#ov-win:not(.hidden)'); check(f'{label} battery replace win', 'fix' in pg.inner_text('#win-title').lower())
    close_win(pg, touch)
    # --- battery cable terminal: clean and tighten the B+ terminal (library fault)
    start(pg, cfg, 'F-STR-BPLUS-HR-01', 7, 'apprentice')
    for st in pg.evaluate("window.__sim.scenario.reveal().solution_path"): do_step(pg, st, touch)
    repair(pg, 'clean_terminal', 'STR002', touch, 'battery')
    pg.wait_for_selector('#ov-win:not(.hidden)'); check(f'{label} B+ terminal clean win', 'fix' in pg.inner_text('#win-title').lower())
    close_win(pg, touch)
    if touch: check(f'{label} repair panel tap targets', not small_targets(pg), small_targets(pg))
    ctx.close()

def new_ctx(b, touch):
    if touch:
        return b.new_context(viewport={'width': 820, 'height': 1180}, device_scale_factor=2, is_mobile=True, has_touch=True)
    return b.new_context(viewport={'width': 1440, 'height': 1000})

def lum(rgb):
    import re
    v = [int(x) for x in re.findall(r'\d+', rgb)[:3]]
    return (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) / 255

def run_visual(b, label, touch):
    """FIXLIST 2026-12-02 items 1-10, visual lead probing, Power Probe, diagram quick view, key auto-assist."""
    ctx = new_ctx(b, touch); pg = ctx.new_page(); attach(pg, label + '-visual')
    L = label
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_function("!document.getElementById('b-next').disabled")
    # 9: Torque's feet clear the "Pick your level" card
    gap = pg.evaluate("document.querySelector('.bay-card').getBoundingClientRect().top - document.querySelector('.bay-torque').getBoundingClientRect().bottom")
    check(f'{L} 9 Torque feet clear the level card', gap >= 0, gap)
    # 10: a Netlify-style badge (fixed, bottom corners) never covers the Founder tools button once scrolled to the end
    pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); pg.wait_for_timeout(150)
    fb = pg.evaluate("(() => { const r = document.getElementById('b-founder').getBoundingClientRect(); return {bottom: r.bottom, h: innerHeight}; })()")
    check(f'{L} 10 founder tools clear of the badge lane', fb['bottom'] <= fb['h'] - 56, fb)
    # 6: header ? opens Quick help (bay)
    tap(pg, '#b-help', touch); check(f'{L} 6 quick help opens', pg.is_visible('#qh')); tap(pg, '#qh-close', touch); check(f'{L} 6 quick help closes', pg.is_hidden('#qh'))
    # 7: tutorial on the first job: fixed card position, spotlight on the target box, step 3 = clock
    tap(pg, '.lvl-card[data-lvl="apprentice"]', touch); tap(pg, '#b-next', touch)
    pg.wait_for_selector('#ov-tut:not(.hidden)'); pg.wait_for_selector('#ov-tut:not(.busy)')
    tops, spots = [], []
    for i in range(4):
        pg.wait_for_selector('#ov-tut:not(.busy)'); pg.wait_for_timeout(80)
        tops.append(round(pg.evaluate("document.getElementById('tut-card').getBoundingClientRect().top")))
        sel = ['#ticket', '#tray', '#clock', '#t-repair'][i]
        fit = pg.evaluate("""sel => { const s = document.getElementById('tut-spot').getBoundingClientRect(), t = document.querySelector(sel).getBoundingClientRect();
            return {dl: Math.abs(s.left - Math.max(2, t.left - 6)), dt: Math.abs(s.top - Math.max(2, t.top - 6)), op: getComputedStyle(document.getElementById('tut-spot')).opacity}; }""", sel)
        spots.append(fit)
        if i == 2:
            check(f'{L} 7 step 3 spotlight is on the clock', fit['dl'] < 3 and fit['dt'] < 3 and fit['op'] == '1', fit)
        tap(pg, '#tut-next', touch)
    check(f'{L} 7 tutorial card stays in one place', len(set(tops)) == 1, tops)
    check(f'{L} 7 spotlight snaps to each target', all(x['dl'] < 3 and x['dt'] < 3 for x in spots), spots)
    check(f'{L} 7 tutorial closed', pg.is_hidden('#ov-tut'))
    # 6: in a job, ? pulses Torque's bubble and shows quick help
    tap(pg, '#b-help', touch)
    check(f'{L} 6 in-job help: popover + bubble pulse', pg.is_visible('#qh') and 'pulse' in pg.get_attribute('#bubble', 'class'))
    tap(pg, '#qh-close', touch)
    # 10: tool tray buttons sit above the badge lane
    lane = pg.evaluate("(() => { const t = document.getElementById('tray'), r = document.getElementById('t-repair').getBoundingClientRect(); return {gap: innerHeight - r.bottom}; })()")
    check(f'{L} 10 Repair button clear of the badge lane', lane['gap'] >= 46, lane)

    # ---- key auto-assist (5) + unified spec (2): Tech level, key left On, injector ohms
    start(pg, 'GDP-I4P-FWD-AT', 'T-COIL-PRI-OPEN:COIL3', 5, 'tech')
    tap(pg, '#keyseg button[data-c="KOEO"]', touch)
    open_tool(pg, 'meter', touch)
    check(f'{L} 5 no contradictory key warning', 'Mind the key' not in pg.inner_text('#bubble'), pg.inner_text('#bubble'))
    pg.fill('#m-search', 'R:INJ2')
    check(f'{L} 5 key tag shown at Tech level', 'Key: Off' in pg.inner_text('#m-list'))
    tap(pg, '#m-list .ck[data-tp="R:INJ2"]', touch)
    check(f'{L} 5 auto-assist message', 'Switched the key to Off for you. Resistance tests need zero power.' in pg.inner_text('#bubble'), pg.inner_text('#bubble'))
    check(f'{L} 5 key really switched', pg.get_attribute('#keyseg button[data-c="key_off"]', 'aria-checked') == 'true')
    badge, spec = pg.inner_text('#dmm-j'), pg.inner_text('#dmm-spec')
    check(f'{L} 2 badge and footer agree', badge == 'In spec' and 'Expected: 12 to 16' in spec, (badge, spec))
    notes = pg.text_content('#notes')
    check(f'{L} 2 work notes carry the same band + verdict', 'In spec' in notes and 'expected 12 to 16' in notes, notes[-200:])
    check(f'{L} 2 board shows the injector face with both leads', pg.evaluate("window.__sim.state.part") == 'INJ2' and pg.locator('#pb g.cav.r').count() == 1 and pg.locator('#pb g.cav.b').count() == 1)

    # ---- B: red/black lead placement on a 3-pin sensor connector, chosen through Change part
    tap(pg, '#pb [data-act="change"]', touch)
    pg.locator('#pb [data-role="search"]').fill('MAP')
    tap(pg, '#pb [data-part="MAP"]', touch)
    cav = pg.locator('#pb g.cav[data-pt]')
    check(f'{L} B 3-pin sensor face shows 3 numbered cavities', cav.count() == 3 and pg.evaluate("[...document.querySelectorAll('#pb g.cav[data-pt] .num')].map(t => t.textContent)") == ['1', '2', '3'], pg.evaluate("[...document.querySelectorAll('#pb g.cav .num')].map(t => t.textContent)"))
    face_txt = pg.locator('#pb .face').text_content()
    check(f'{L} B cavities labelled by circuit', all(c in face_txt for c in ['AIR010', 'AIR090', 'AIR091']), face_txt)
    sizes = pg.evaluate("[...document.querySelectorAll('#pb g.cav[data-pt] .slot')].map(r => { const b = r.getBoundingClientRect(); return Math.min(b.width, b.height); })")
    check(f'{L} B cavity targets >= 44 px', min(sizes) >= 44, sizes)
    tap(pg, '#keyseg button[data-c="KOEO"]', touch)
    tap(pg, '#pb .pb-mode button[data-m="V"]', touch)
    pg.locator('#pb g.cav[data-pt="MAP/2"]').first.tap() if touch else pg.locator('#pb g.cav[data-pt="MAP/2"]').first.click()
    check(f'{L} B red lead placed', pg.evaluate("window.__sim.state.pb.red") == 'MAP/2' and pg.locator('#pb g.cav.r[data-pt="MAP/2"]').count() == 1)
    tap(pg, '#pb .fx[data-pt="CHASSIS"]', touch)
    v = pg.inner_text('#lcd-v')
    check(f'{L} B 5 V reference reads ~5 V red on pin 2, black on chassis', v.replace('.', '').isdigit() and 4.6 < float(v) < 5.4, v)
    check(f'{L} B probe logged as PIN:MAP/2', pg.evaluate("window.__sim.scenario.log.some(l => l.tp === 'PIN:MAP/2')"))
    # move BLACK onto the return pin (pin 3): volts between two pins of the same connector
    tap(pg, '#pb .lead.black', touch)
    pg.locator('#pb g.cav[data-pt="MAP/3"]').first.tap() if touch else pg.locator('#pb g.cav[data-pt="MAP/3"]').first.click()
    v2 = pg.inner_text('#lcd-v')
    check(f'{L} B pin-to-pin volts (5V ref to return)', 4.6 < float(v2) < 5.4 and pg.evaluate("window.__sim.scenario.log.some(l => l.tp === 'PIN:MAP/2~MAP/3')"), v2)
    if touch:
        pg.evaluate("document.getElementById('dmm').scrollIntoView({block:'start'}); window.scrollBy(0,-70)"); pg.wait_for_timeout(400)
        pg.screenshot(path=SHOTS + '14-connector-probe-ipad.png')
    # same point twice: refused, no time billed
    h0 = pg.evaluate("window.__sim.job.hours")
    tap(pg, '#pb .lead.black', touch)
    pg.locator('#pb g.cav[data-pt="MAP/2"]').first.tap() if touch else pg.locator('#pb g.cav[data-pt="MAP/2"]').first.click()
    check(f'{L} B lead move keeps one lead per point', pg.evaluate("window.__sim.state.pb.red") != pg.evaluate("window.__sim.state.pb.black"))
    # battery posts with reversed leads read negative
    tap(pg, '#pb [data-act="change"]', touch); pg.locator('#pb [data-role="search"]').fill('Battery'); tap(pg, '#pb [data-part="BAT"]', touch)
    tap(pg, '#pb .lead.red', touch); tap(pg, '#pb g.cav[data-pt="BAT/NEG"]', touch); tap(pg, '#pb g.cav[data-pt="BAT/POS"]', touch)
    check(f'{L} B reversed leads read negative', pg.inner_text('#lcd-v').startswith('-'), pg.inner_text('#lcd-v'))

    # ---- B: a whole job solved by lead placement on the connector face (no list), then repaired
    start(pg, 'GDP-I4P-FWD-AT', 'T-INJ-WINDING-OPEN:INJ2', 3, 'apprentice')
    open_tool(pg, 'scan', touch); tap(pg, '#b-scan', touch)
    open_tool(pg, 'meter', touch)
    tap(pg, '#pb [data-act="change"]', touch); pg.locator('#pb [data-role="search"]').fill('injector, cylinder 2'); tap(pg, '#pb [data-part="INJ2"]', touch)
    tap(pg, '#pb .pb-mode button[data-m="R"]', touch)
    tap(pg, '#pb g.cav[data-pt="INJ2/1"]', touch); tap(pg, '#pb g.cav[data-pt="INJ2/2"]', touch)
    check(f'{L} B open injector reads OL on the face', pg.inner_text('#lcd-v') == 'OL' and pg.inner_text('#dmm-j') == 'Out of spec', (pg.inner_text('#lcd-v'), pg.inner_text('#dmm-j')))
    check(f'{L} B ohms auto-unplugged the injector', 'Unplugged: INJ2' in pg.inner_text('#dmm-note'), pg.inner_text('#dmm-note'))
    # 4: inline result pill on the diagram next to that pin (quick view opens on the injector sheet)
    tap(pg, '#b-qv', touch); pg.wait_for_selector('#qv-sheet svg')
    pg.wait_for_timeout(300)
    pill = pg.locator('#qv-sheet .rpill[data-anchor="pin:INJ2/1"]')
    check(f'{L} 4 inline pill next to the probed pin', pill.count() == 1 and 'OL' in pill.text_content() and 'Out of spec' in pill.text_content(), pill.count())
    check(f'{L} C quick view opened on the injector sheet', 'FUE-01' in pg.inner_text('#qv-title'), pg.inner_text('#qv-title'))
    tap(pg, '#qv-close', touch)
    repair(pg, 'replace', 'INJ2', touch)
    pg.wait_for_selector('#ov-win:not(.hidden)')
    sc = pg.evaluate("window.__sim.scenario.score()")
    check(f'{L} B lead-placement job wins with full path credit', sc['coverage'] == 1 and sc['repaired'], sc)
    close_win(pg, touch)

    # ---- C: diagram quick view jump (tap a pin on the diagram -> probing it)
    start(pg, 'GDP-I4P-FWD-AT', 'T-LOAD-GROUND-OPEN:COL012.1', 7, 'apprentice')
    open_tool(pg, 'scan', touch)
    tap(pg, '#b-qv', touch); pg.wait_for_selector('#qv-sheet svg')
    tap(pg, '#qv-tabs .chip[data-sheet="COL-01"]', touch); pg.wait_for_selector('#qv-sheet svg[data-sheet="COL-01"]')
    hit = pg.locator('#qv-sheet circle.pin-hit[data-pin="FAN1/1"]')
    hit.scroll_into_view_if_needed(); hit.click(force=True)
    pg.wait_for_timeout(200)
    check(f'{L} C diagram pin tap jumps to probing it', pg.is_hidden('#qv') and pg.is_visible('#p-meter') and pg.evaluate("window.__sim.state.part") == 'FAN1' and pg.evaluate("window.__sim.state.pb.red") == 'FAN1/1')
    # quick view from the Power Probe: tapping the part opens it in the Power Probe
    open_tool(pg, 'pprobe', touch)
    tap(pg, '#pp [data-act="diagram"]', touch); pg.wait_for_selector('#qv:not(.hidden) #qv-sheet svg')
    check(f'{L} C quick view one tap away from the Power Probe', pg.is_visible('#qv'))
    g = pg.locator('#qv-sheet g[data-connector="FAN1"]'); g.scroll_into_view_if_needed(); g.click(force=True)
    check(f'{L} C diagram part tap opens it in the Power Probe', pg.is_hidden('#qv') and pg.is_visible('#p-pprobe') and pg.evaluate("window.__sim.state.part") == 'FAN1')

    # ---- B: Power Probe: no-run on the open ground, good run, breaker trip, damage warning
    tap(pg, '#pp g.cav[data-pt="FAN1/1"]', touch); tap(pg, '#pp [data-pp="power"]', touch)
    check(f'{L} PP open fan ground: nothing runs', '0.0 A' in pg.inner_text('#pp-amps') and 'Nothing ran' in pg.inner_text('#pp-res'), pg.inner_text('#pp-res'))
    # 4 + C: the Power Probe result shows as a pill next to that pin in the quick view (opened on the fan's sheet)
    tap(pg, '#b-qv', touch); pg.wait_for_selector('#qv-sheet svg'); pg.wait_for_timeout(500)
    pp_pill = pg.locator('#qv-sheet .rpill[data-anchor="pin:FAN1/1"]')
    check(f'{L} 4 Power Probe result pill on the diagram', pp_pill.count() == 1 and '0.0 A' in pp_pill.text_content() and 'COL-01' in pg.inner_text('#qv-title'))
    if touch:
        pg.screenshot(path=SHOTS + '16-diagram-quickview-ipad.png')
    tap(pg, '#qv-close', touch)
    start(pg, 'GDP-I4P-FWD-AT', 'T-COIL-PRI-OPEN:COIL3', 7, 'tech')
    open_tool(pg, 'pprobe', touch)
    tap(pg, '#pp [data-act="change"]', touch); pg.locator('#pp [data-role="search"]').fill('fan 1'); tap(pg, '#pp [data-part="FAN1"]', touch)
    tap(pg, '#pp g.cav[data-pt="FAN1/1"]', touch); tap(pg, '#pp [data-pp="power"]', touch)
    amps = pg.inner_text('#pp-amps')
    check(f'{L} PP good run: fan spins with current shown', 'spins' in pg.inner_text('#pp-res') and amps.endswith(' A') and float(amps.split()[0]) > 1, (amps, pg.inner_text('#pp-res')))
    check(f'{L} PP good run: no penalty', pg.evaluate("window.__sim.scenario.score().unsafe_probes") == 0)
    if touch:
        pg.evaluate("document.getElementById('p-pprobe').scrollIntoView({block:'start'}); window.scrollBy(0,-70)"); pg.wait_for_timeout(400)
        pg.screenshot(path=SHOTS + '15-power-probe-ipad.png')
    tap(pg, '#pp g.cav[data-pt="FAN1/2"]', touch); tap(pg, '#pp [data-pp="power"]', touch)
    check(f'{L} PP power onto a ground wire trips the breaker', pg.inner_text('#pp-amps') == 'TRIP' and 'BREAKER TRIPPED' in pg.inner_text('#pp-state') and 'Breaker tripped' in pg.inner_text('#bubble'), (pg.inner_text('#pp-amps'), pg.inner_text('#bubble')))
    tap(pg, '#pp [data-act="change"]', touch); pg.locator('#pp [data-role="search"]').fill('ECM-A'); tap(pg, '#pp [data-part="ECM-A"]', touch)
    tap(pg, '#pp g.cav[data-pt="ECM-A/8"]', touch); tap(pg, '#pp [data-pp="power"]', touch)
    check(f'{L} PP power on a module pin: Torque flags damage + penalty', 'burn out' in pg.inner_text('#bubble') and '10 points' in pg.inner_text('#bubble') and pg.evaluate("window.__sim.scenario.score().unsafe_probes") == 1, pg.inner_text('#bubble'))
    tap(pg, '#pp [data-act="change"]', touch); pg.locator('#pp [data-role="search"]').fill('MAP'); tap(pg, '#pp [data-part="MAP"]', touch)
    tap(pg, '#pp g.cav[data-pt="MAP/1"]', touch); tap(pg, '#pp [data-pp="power"]', touch)
    check(f'{L} PP power on a sensor signal: damage warning', 'sensor' in pg.inner_text('#bubble') and pg.evaluate("window.__sim.scenario.score().unsafe_probes") == 2, pg.inner_text('#bubble'))
    check(f'{L} PP warning in work notes', 'damage risk' in pg.text_content('#notes'))

    # ---- 1 + 3 + 8: scan codes contrast, freeze frame without placeholders, thin scrollbars
    start(pg, 'GDP-I4P-FWD-AT', 'T-COIL-CTRL-OPEN:IGN102.1', 9, 'tech')
    open_tool(pg, 'scan', touch); tap(pg, '#b-scan', touch); pg.wait_for_timeout(600)
    col = pg.evaluate("getComputedStyle(document.querySelector('.st-code .t')).color"); bg = pg.evaluate("getComputedStyle(document.querySelector('.st-code')).backgroundColor")
    bd = pg.evaluate("getComputedStyle(document.querySelector('.st-code')).borderTopWidth")
    check(f'{L} 1 DTC rows: light text on a tinted card with a border', lum(col) > 0.85 and lum(bg) < 0.15 and bd != '0px', (col, bg, bd))
    if touch:
        bb = pg.locator('#scantool').bounding_box(); pg.screenshot(path=SHOTS + '17-scan-codes-ipad.png', clip={'x': max(0, bb['x'] - 10), 'y': max(0, bb['y'] - 10), 'width': bb['width'] + 20, 'height': bb['height'] + 20})
    check(f'{L} 8 thin scrollbars (scan + meter)', pg.evaluate("getComputedStyle(document.getElementById('st-body')).scrollbarWidth") == 'thin' and pg.evaluate("getComputedStyle(document.getElementById('m-list')).scrollbarWidth") == 'thin')
    tap(pg, '.st-tab[data-st="ff"]', touch)
    ff = pg.inner_text('#st-body')
    check(f'{L} 3 freeze frame: no placeholder text', 'not yet sourced' not in ff and 'TBD' not in ff and 'null' not in ff and len(ff) > 20, ff)
    for fid in ['T-RELAY-OUTPUT-OPEN:FUE501.1', 'T-FEED-OPEN:' + pg.evaluate("window.__sim.scenario.E.faultsFor('GDP-I4P-FWD-AT').filter(f => f.template === 'T-FEED-OPEN')[0].id.split(':')[1]")]:
        start(pg, 'GDP-I4P-FWD-AT', fid, 9, 'tech'); open_tool(pg, 'scan', touch); tap(pg, '#b-scan', touch); tap(pg, '.st-tab[data-st="ff"]', touch)
        t = pg.inner_text('#st-body'); check(f'{L} 3 freeze frame {fid}: no placeholder', 'not yet sourced' not in t and 'TBD' not in t, t)
    # D: Repair it on a weak battery is not offered; wire "clean the terminals" does not mend an open
    start(pg, 'GDP-I4P-FWD-AT', 'T-BAT-WEAK:BAT', 7, 'apprentice')
    open_tool(pg, 'repair', touch); tap(pg, '.cat[data-cat="part"]', touch); pg.fill('#r-search', 'battery'); tap(pg, '#r-list .ck[data-id="BAT"]', touch)
    acts = pg.locator('#r-acts .chip').all_inner_texts()
    check(f'{L} D part list: battery offers replace/charge, not repair', 'Repair it' not in acts and 'Replace the battery' in acts, acts)
    fo = pg.evaluate("window.__sim.scenario.E.faultsFor('GDP-I4P-FWD-AT').filter(f => f.template === 'T-FEED-OPEN')[0].id")
    start(pg, 'GDP-I4P-FWD-AT', fo, 7, 'tech')
    circ = pg.evaluate("window.__sim.scenario.reveal().fault.target.circuit")
    repair(pg, 'clean_terminal', circ, touch, 'wire')
    pg.wait_for_selector('#ov-comeback:not(.hidden)')
    check(f'{L} D cleaning the terminals of an open wire is a comeback', pg.is_visible('#ov-comeback'))
    tap(pg, '#cb-ok', touch)
    if touch:
        open_tool(pg, 'meter', touch)
        check(f'{L} probe board tap targets', not small_targets(pg), small_targets(pg))
        open_tool(pg, 'pprobe', touch)
        check(f'{L} power probe tap targets', not small_targets(pg), small_targets(pg))
    check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= pg.evaluate('innerWidth'), pg.evaluate('document.documentElement.scrollWidth'))
    ctx.close()

def run_desktop(b):
    # ======================= Desktop =======================
    pg = b.new_page(viewport={'width': 1440, 'height': 1000}); attach(pg, 'desktop')
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1')"); pg.reload()
    pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.screenshot(path=SHOTS + '08-start-desktop.png')
    # sweep: 4 random jobs per level through the UI, all must reach the win screen
    sweep = []
    for lvl in ['apprentice', 'tech', 'master']:
        pg.click(f'.lvl-card[data-lvl="{lvl}"]')
        for k in range(4):
            if pg.is_visible('#scr-bay'): pg.click('#b-next')
            else: pg.click('#w-next')
            pg.wait_for_selector('#scr-job:not(.hidden)')
            f = pg.evaluate("window.__sim.scenario.reveal().fault.id")
            try:
                rvd, okd = solve(pg, False, 'desk'); sweep.append((lvl, f, 'win' if okd else 'no-action'))
            except Exception as ex:
                sweep.append((lvl, f, 'ERROR ' + str(ex)[:120]))
                pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.click('#b-home')
            if k == 0 and lvl == 'tech':
                pg.wait_for_timeout(1300); pg.screenshot(path=SHOTS + '09-win-desktop.png')
        if pg.is_visible('#ov-win'): pg.click('#w-bay')
    results['desktop sweep'] = sweep
    check('desktop sweep all wins', all(s[2] == 'win' for s in sweep), [s for s in sweep if s[2] != 'win'])
    # desktop ticket+tools with meter reading
    pg.click('.lvl-card[data-lvl="apprentice"]'); pg.click('#b-next'); pg.wait_for_selector('#scr-job:not(.hidden)')
    pg.click('#t-meter'); pg.click('#m-list .ck >> nth=0'); pg.wait_for_timeout(500); pg.evaluate("window.scrollTo(0,0)")
    pg.screenshot(path=SHOTS + '10-job-desktop.png')
    pg.click('#t-scan'); pg.click('#b-scan'); pg.wait_for_timeout(500)
    bb = pg.locator('#scantool').bounding_box(); pg.screenshot(path=SHOTS + '11-scan-tool-desktop.png', clip={'x': bb['x'] - 20, 'y': max(0, bb['y'] - 20), 'width': bb['width'] + 40, 'height': bb['height'] + 40})

def run_overhaul(b, label, touch):
    """Visual overhaul 2026-12-02: tool tray, Torque poses, juice, key selector, results card, level-up."""
    L = label + ' OV'
    ctx = new_ctx(b, touch); pg = ctx.new_page(); attach(pg, label + '-overhaul', False)
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.clear(); localStorage.setItem('gdp-sim-tut','1'); localStorage.setItem('gdp-sim-xp', JSON.stringify({xp: 190, jobs: 3, fixed: 3, streak: 0, best: 2, stars: 6}))")
    pg.reload(); pg.wait_for_function("!document.getElementById('b-next').disabled")
    cfg, fault = 'GDP-I4P-FWD-AT', 'T-INJ-WINDING-OPEN:INJ2'
    start(pg, cfg, fault, 3, 'apprentice')
    pg.wait_for_timeout(500)
    # ticket + idle Torque
    check(f'{L} ticket bar is apprentice green', pg.evaluate("getComputedStyle(document.getElementById('ticket')).borderTopColor") == 'rgb(22, 163, 74)', pg.evaluate("getComputedStyle(document.getElementById('ticket')).borderTopColor"))
    check(f'{L} vehicle silhouette shown', pg.locator('#tk-carico svg').count() == 1)
    check(f'{L} symptoms render as chips', pg.locator('#tk-noticed li.sym').count() >= 1 and pg.evaluate("getComputedStyle(document.querySelector('#tk-noticed li.sym')).borderRadius") != '0px')
    check(f'{L} idle: Torque pointing in the work area', pg.is_visible('#p-empty .es-torque') and pg.get_attribute('#t-pose', 'data-pose') == 'pointing')
    big = pg.evaluate("document.querySelector('#p-empty .es-torque').getBoundingClientRect().height")
    # UI-IPAD (2026-12-05, founder: "everything is kind of big"): idle Torque is smaller but still the panel's clear host (was >= 190 px)
    check(f'{L} idle Torque is large (>=100 px)', big >= 100, big)
    if touch:
        pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(300); pg.screenshot(path=SHOTS + '20-job-ipad.png')
    # contrast: body text dark, hints not pale, tool labels bright
    check(f'{L} secondary text darker than before (#6B6F76)', lum(pg.evaluate("getComputedStyle(document.querySelector('.tk-car small')).color")) < lum('rgb(107, 111, 118)') - 0.05)
    # tool tray (FRC-07, 2026-12-05): product palette. Off-white tiles with charcoal icons, the scan tile carries the scanner's gold,
    # the selected tool gets a Go Mango ring + glow and scales; panels take ink (gold for the scanner). Replaces the old 5-colour check.
    # TOOL-SHAPE-01 (2026-12-06): the tiles became the tools' own silhouettes (off-white bodies); gold stays on the scan tool only
    got = pg.evaluate("Object.fromEntries([...document.querySelectorAll('#tray .tool')].map(t => { const b = t.querySelector('.ts-ico .ts-b'); return [t.dataset.tool, b ? getComputedStyle(b).fill : 'none']; }))")
    check(f'{L} tray: off-white silhouettes, gold only on the scan tool (FRC-07 + TOOL-SHAPE-01)', all(got[k] == 'rgb(246, 243, 238)' for k in ['meter', 'pprobe', 'diagram', 'repair']) and got['scan'] == 'rgb(227, 199, 122)', got)
    open_tool(pg, 'meter', touch); pg.wait_for_timeout(350)
    tf = pg.evaluate("getComputedStyle(document.getElementById('t-meter')).transform"); sh = pg.evaluate("getComputedStyle(document.getElementById('t-meter')).boxShadow")
    check(f'{L} selected tool glows Go Mango and scales', tf.startswith('matrix(1.05') and 'rgba(232, 89, 32' in sh, (tf, sh))
    check(f'{L} selected tool aria-pressed', pg.get_attribute('#t-meter', 'aria-pressed') == 'true' and pg.get_attribute('#t-scan', 'aria-pressed') == 'false')
    check(f'{L} panel takes the ink accent (FRC-07)', pg.evaluate("getComputedStyle(document.getElementById('p-meter')).borderTopColor") == 'rgb(22, 24, 27)')
    check(f'{L} rest of UI dims while a tool is open', pg.evaluate("getComputedStyle(document.getElementById('ticket')).filter") != 'none')
    # key selector: click updates switch, LCD annunciator, flash
    tap(pg, '#keyseg button[data-c="KOER"]', touch)
    k = pg.evaluate("({aria: document.querySelector('#keyseg button[data-c=KOER]').getAttribute('aria-checked'), pos: document.getElementById('ign').dataset.pos, ann: document.getElementById('ann-cond').textContent, fl: document.getElementById('lcd').classList.contains('key-flash'), rot: getComputedStyle(document.querySelector('.ign-key')).transform})")
    check(f'{L} key click updates selector, switch and meter', k['aria'] == 'true' and k['pos'] == 'KOER' and k['ann'] == 'KOER' and k['fl'], k)
    check(f'{L} key has icons', pg.locator('#keyseg button .kic svg').count() == 5)
    tap(pg, '#keyseg button[data-c="key_off"]', touch)
    check(f'{L} key back to Off', pg.get_attribute('#keyseg button[data-c="key_off"]', 'aria-checked') == 'true' and pg.evaluate("document.getElementById('ign').dataset.pos") == 'key_off')
    # hint: thinking pose + orange pulse
    tap(pg, '#b-ask', touch)
    check(f'{L} hint: Torque thinking/whisper pose', pg.get_attribute('#t-pose', 'data-pose') == 'thinking' and 'thinking-whisper' in pg.get_attribute('#t-pose-img', 'src'))
    check(f'{L} hint: orange pulse on Torque', 'hint-pulse' in pg.get_attribute('#torque-row', 'class'))
    # good reading: scan (on the path) -> thumbs-up, floating +XP, sparks, corner reaction
    path = pg.evaluate("window.__sim.scenario.reveal().solution_path.map(p => p.tp)")
    n0 = int(pg.evaluate("document.body.dataset.fxXp || 0"))
    open_tool(pg, 'scan', touch); tap(pg, '#b-scan', touch)
    if 'SCAN' in path:
        pg.wait_for_selector('#fx-layer .fx-xp', timeout=1200)
        check(f'{L} good scan: floating +XP', '+5 XP' in pg.inner_text('#fx-layer'))
        check(f'{L} good scan: thumbs-up pose', pg.get_attribute('#t-pose', 'data-pose') == 'thumbs')
    check(f'{L} corner reaction after scan', pg.is_visible('#t-corner'))
    # wrong repair -> facepalm, shake, streak break
    repair(pg, 'replace', 'HORN', touch, 'part')
    pg.wait_for_selector('#ov-comeback:not(.hidden)'); pg.wait_for_timeout(650)
    check(f'{L} wrong repair: facepalm pose', pg.get_attribute('#t-pose', 'data-pose') == 'facepalm' and 'facepalm' in pg.get_attribute('#t-pose-img', 'src'))
    check(f'{L} wrong repair: streak break + red shake', 'broke' in pg.get_attribute('#hud-streak', 'class') and 'shake-bad' in pg.get_attribute('#p-repair', 'class'))
    check(f'{L} comeback card shows Torque facepalm', pg.is_visible('#ov-comeback .cb-torque'))
    if touch: pg.screenshot(path=SHOTS + '24-wrong-repair-ipad.png')
    tap(pg, '#cb-ok', touch); pg.wait_for_timeout(200)
    check(f'{L} back at the car: facepalm corner', pg.is_visible('#t-corner') and pg.get_attribute('#t-corner', 'data-pose') == 'facepalm')
    # a correct meter reading on the path: green flash + +XP + thumbs
    mtp = [t for t in path if t != 'SCAN' and pg.evaluate("tp => window.__sim.entry(tp).kind", t) != 'live'][0]
    open_tool(pg, 'meter', touch); pg.fill('#m-search', mtp)
    n1 = int(pg.evaluate("document.body.dataset.fxXp || 0"))
    tap(pg, f'#m-list .ck[data-tp="{mtp}"]', touch)
    pg.wait_for_selector('#fx-layer .fx-xp', timeout=1200)
    check(f'{L} correct reading: floating +XP + green flash', int(pg.evaluate("document.body.dataset.fxXp")) == n1 + 1 and 'good-flash' in pg.get_attribute('#lcd', 'class'))
    check(f'{L} correct reading: sparks', pg.locator('#fx-layer .spark').count() > 0)
    check(f'{L} correct reading: thumbs-up pose', pg.get_attribute('#t-pose', 'data-pose') == 'thumbs' and 'thumbs-up' in pg.get_attribute('#t-pose-img', 'src'))
    # same test again: no second +XP
    tap(pg, f'#m-list .ck[data-tp="{mtp}"]', touch); pg.wait_for_timeout(200)
    check(f'{L} repeat test earns no extra XP', int(pg.evaluate("document.body.dataset.fxXp")) == n1 + 1)
    if touch:
        pg.wait_for_timeout(250); pg.evaluate("document.getElementById('dmm').scrollIntoView({block:'start'}); window.scrollBy(0,-110)"); pg.wait_for_timeout(450)
        pg.screenshot(path=SHOTS + '21-tooltray-ipad.png')
    else:
        pg.wait_for_timeout(500); pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(200); pg.screenshot(path=SHOTS + '25-desktop-job.png')
    for t in path:
        if t in ('SCAN', mtp): continue
        do_step(pg, {'tp': t}, touch)
    tests = pg.evaluate("window.__sim.job.tests"); txp = pg.evaluate("window.__sim.job.testXp")
    fx = pg.evaluate("window.__sim.scenario.reveal().fix[0]")
    repair(pg, fx['action'], fx['target'], touch)
    pg.wait_for_selector('#ov-win:not(.hidden)')
    check(f'{L} job close: celebrate pose', pg.get_attribute('#t-pose', 'data-pose') == 'celebrate' and 'celebrate' in pg.get_attribute('#win-torque', 'src'))
    pg.wait_for_timeout(1350)
    # results card
    nstars = pg.locator('#stars i.on').count()
    check(f'{L} results: animated stars 1-3', 1 <= nstars <= 3, nstars)
    check(f'{L} results: time vs book', pg.inner_text('#w-hrs').endswith(' h') and 'book' in pg.inner_text('#w-book') and pg.evaluate("parseFloat(document.getElementById('w-tbar').style.width)") > 0, (pg.inner_text('#w-hrs'), pg.inner_text('#w-book')))
    check(f'{L} results: tests used', pg.inner_text('#w-tests') == str(tests) and tests >= 2, (pg.inner_text('#w-tests'), tests))
    xp_txt = pg.inner_text('#w-xp')
    check(f'{L} results: XP earned + XP bar', xp_txt.startswith('+') and int(xp_txt[1:]) > 0 and pg.evaluate("parseFloat(document.getElementById('w-xpfill').style.width)") >= 0 and 'XP' in pg.inner_text('#w-xpnum'), xp_txt)
    check(f'{L} results: good-test XP in breakdown', ('Good tests' in pg.inner_text('#w-break')) == (txp > 0), (txp, pg.inner_text('#w-break')))
    check(f'{L} results: Torque comment', len(pg.inner_text('#win-say')) > 10, pg.inner_text('#win-say'))
    nb = pg.locator('#w-next').bounding_box()
    # UI-IPAD (2026-12-05): primary buttons are visually tighter; still the biggest button on the card (was >= 64 px)
    check(f'{L} results: big Next Customer', 'customer' in pg.inner_text('#w-next') and nb['height'] >= 52, nb)
    check(f'{L} results: Review Job offered', pg.locator('#w-diagram').count() == 1 and 'Review job' in pg.inner_text('#w-diagram'))
    results[f'{L} torque comment'] = pg.inner_text('#win-say')
    # level up modal (profile started at 190 XP, so this fix crosses level 2)
    pg.wait_for_selector('#ov-lvlup:not(.hidden)', timeout=3000); pg.wait_for_timeout(700)
    check(f'{L} level-up modal with Torque + new rank', pg.inner_text('#lu-num') == '2' and pg.inner_text('#lu-rank') == 'Lube Tech' and pg.is_visible('#ov-lvlup .lu-torque'), (pg.inner_text('#lu-num'), pg.inner_text('#lu-rank')))
    if touch: pg.screenshot(path=SHOTS + '23-levelup-ipad.png')
    tap(pg, '#lu-ok', touch)
    check(f'{L} level-up closes', pg.is_hidden('#ov-lvlup') and pg.is_visible('#ov-win'))
    if touch:
        pg.evaluate("document.getElementById('win-card').scrollTop = 0"); pg.wait_for_timeout(400); pg.screenshot(path=SHOTS + '22-results-ipad.png')
    if touch: check(f'{L} results tap targets', not small_targets(pg), small_targets(pg))
    tap(pg, '#w-next', touch); pg.wait_for_selector('#scr-job:not(.hidden)')
    check(f'{L} next job resets Torque to pointing', pg.get_attribute('#t-pose', 'data-pose') == 'pointing' and pg.is_hidden('#ov-lvlup'))
    check(f'{L} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= pg.evaluate('innerWidth'))
    ctx.close()
    # reduced motion: no sparks, no tool scale, game still works
    ctx = b.new_context(viewport={'width': 820, 'height': 1180}, reduced_motion='reduce', has_touch=touch, is_mobile=touch) if touch else b.new_context(viewport={'width': 1440, 'height': 1000}, reduced_motion='reduce')
    pg = ctx.new_page(); attach(pg, label + '-reduced')
    pg.goto(f'http://localhost:{PORT}/sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
    start(pg, cfg, fault, 3, 'apprentice')
    open_tool(pg, 'scan', touch); tap(pg, '#b-scan', touch); pg.wait_for_timeout(100)
    check(f'{L} reduced motion: no sparks, no tool scale', pg.locator('#fx-layer .spark').count() == 0 and pg.evaluate("getComputedStyle(document.getElementById('t-scan')).transform") == 'none')
    check(f'{L} reduced motion: animations off', pg.evaluate("getComputedStyle(document.querySelector('#t-pose img')).animationName") == 'none')
    ctx.close()


ARG = sys.argv[1] if len(sys.argv) > 1 else 'all'
ALIAS = {'all': ['core-ipad', 'core-desktop', 'fuse-ipad', 'fuse-desktop', 'visual-ipad', 'visual-desktop', 'overhaul-ipad', 'overhaul-desktop'],
         'ipad': ['core-ipad', 'fuse-ipad', 'visual-ipad', 'overhaul-ipad'], 'desktop': ['core-desktop', 'fuse-desktop', 'visual-desktop', 'overhaul-desktop'], 'overhaul': ['overhaul-ipad', 'overhaul-desktop'],
         'fuse': ['fuse-ipad', 'fuse-desktop'], 'visual': ['visual-ipad', 'visual-desktop'], 'core': ['core-ipad', 'core-desktop']}  # 'core' alias: scripts/test-all.sh --full calls it
PARTS = []
for a in ARG.split(','): PARTS += ALIAS.get(a, [a])
with sync_playwright() as p:
    b = p.chromium.launch()
    if 'core-ipad' in PARTS: run_ipad(b)
    if 'core-desktop' in PARTS: run_desktop(b)
    if 'fuse-ipad' in PARTS: run_fuse(b, 'ipad', True)
    if 'fuse-desktop' in PARTS: run_fuse(b, 'desktop', False)
    if 'visual-ipad' in PARTS: run_visual(b, 'ipad', True)
    if 'visual-desktop' in PARTS: run_visual(b, 'desktop', False)
    if 'overhaul-ipad' in PARTS: run_overhaul(b, 'ipad', True)
    if 'overhaul-desktop' in PARTS: run_overhaul(b, 'desktop', False)
    b.close()
srv.terminate()
print(json.dumps(results, indent=1, default=str))
print('COUNT:', sum(1 for v in results.values() if v == 'PASS'), 'pass of', sum(1 for v in results.values() if isinstance(v, str) and (v == 'PASS' or v.startswith('FAIL'))))
print('FAILS:', fails)
json.dump({'parts': PARTS, 'results': {k: v for k, v in results.items() if isinstance(v, str)}, 'fails': fails, 'errors': errors}, open(OUT+'last-' + ARG.replace(',', '_') + '.json', 'w'), indent=1)
print('ERRORS:', errors)
