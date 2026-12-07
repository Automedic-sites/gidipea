# PWM-01 + SCOPE-01 foundation (2026-12-06): Signal Bay browser tests.
# Usage: python3 tests/test_signal_bay.py [--shots DIR]   (own static server on a free port; prints COUNT; exits 1 on any FAIL)
# Checks at 390x844 (phone), 1024x1366 (iPad), 1280x900 (desktop): entry card on the bay screen, lobby, every job kind loads,
# meter Hz / % / V / ohms readings, scope screen labelled with units, wiring labels, tap targets >= 46 px, no horizontal
# overflow, 0 console errors, reduced motion, the full loop (scan, measure, wrong repair = comeback, fix, verify, XP + event),
# and that the main Shop Bay still boots.
import subprocess, sys, time, os, re, json, socket
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')
_s = socket.socket(); _s.bind(('', 0)); PORT = _s.getsockname()[1]; _s.close()
SHOTS = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/sim-preview/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, info)
BRANDS = re.compile(r'\b(fluke|snap-?on|picoscope|pico technology|autel|topdon|thinkcar|launch x431|matco|mac tools|otc)\b', re.I)
JOBS = [('purge', 'SIG-PURGE-COIL-OPEN', 'GDP-I4P-FWD-AT', 'PURGE_V/2', 'KOER'),
        ('purge-short', 'SIG-PURGE-CTRL-SHORT-GND', 'GDP-V6D-RWD-AT', 'PURGE_V/2', 'KOER'),
        ('purge-stuck', 'SIG-PURGE-STUCK-OPEN', 'GDP-V8G-AWD-AT', 'PURGE_V/2', 'KOER'),
        ('gen', 'SIG-GEN-L-OPEN', 'GDP-V6D-AWD-AT', 'GEN/1', 'KOER'),
        ('gen-dead', 'SIG-GEN-NO-RESPONSE', 'GDP-I4P-AWD-MT', 'GEN/1', 'KOER'),
        ('inj', 'SIG-INJ-CTRL-OPEN:INJ2', 'GDP-I4P-FWD-AT', 'INJ2/2', 'KOER'),
        ('inj-turns', 'SIG-INJ-SHORTED-TURNS:INJ5', 'GDP-V6D-4WD-AT', 'INJ5/2', 'KOER'),
        ('map', 'SIG-MAP-GND-HR', 'GDP-V8G-RWD-MT', 'MAP/2', 'KOEO'),
        ('ckp', 'SIG-CKP-NO-SIGNAL', 'GDP-I4P-FWD-CVT', 'CKP/1', 'cranking'),
        ('cmp2', 'SIG-CMP2-SIG-OPEN', 'GDP-V8G-4WD-AT', 'CMP2/1', 'KOER'),
        ('can', 'SIG-CAN-TERM-OPEN', 'GDP-V6D-FWD-AT', 'DLC/6~14', 'batt_off')]
CLICK = """(a)=>{const [sel,attr,val]=a; const b=[...document.querySelectorAll(sel)].find(x=>x.getAttribute(attr)===val); if(b){b.click(); return true;} return false;}"""
def click(pg, sel, attr, val): return pg.evaluate(CLICK, [sel, attr, val])
SMALL = """()=>{const out=[]; document.querySelectorAll('#sgb button, #sgb select, #sgb a.btn, #sgb .dg-hit, #sgb-entry button').forEach(e=>{const r=e.getBoundingClientRect(); if(r.width===0&&r.height===0) return; const s=getComputedStyle(e.closest('.sgb-tool')||e); if(r.width<46||r.height<46) out.push((e.id||e.className.baseVal||e.className||e.tagName)+' '+Math.round(r.width)+'x'+Math.round(r.height));}); return out;}"""
TINY_TEXT = """()=>{const out=[]; document.querySelectorAll('#sgb svg text').forEach(t=>{const fs=parseFloat(getComputedStyle(t).fontSize); const svg=t.ownerSVGElement; const vb=svg.viewBox.baseVal; const sc=vb&&vb.width?svg.getBoundingClientRect().width/vb.width:1; if(t.textContent.trim() && fs*sc<11.5) out.push(t.textContent.slice(0,30)+' '+(fs*sc).toFixed(1));}); return out;}"""
OVERFLOW = """()=>{const b=document.getElementById('sgb-body'); const d=document.documentElement; return {page: d.scrollWidth-d.clientWidth, body: b? b.scrollWidth-b.clientWidth:0};}"""
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for tag, w, h, touch in [('390', 390, 844, True), ('1024', 1024, 1366, True), ('1280', 1280, 900, False)]:
            ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
            pg = ctx.new_page(); pg.set_default_timeout(15000)
            pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and 'gstatic' not in m.text and 'googleapis' not in m.text and '407' not in m.text else None)
            pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
            # main Shop Bay still boots, entry card present
            pg.goto(B); pg.wait_for_function("document.getElementById('b-next') && !document.getElementById('b-next').disabled")
            ck(f'{tag} main Shop Bay boots (Next customer enabled)', True)
            ent = pg.query_selector('#sgb-entry')
            ck(f'{tag} Signal Bay card on the bay screen', ent is not None)
            bb = pg.query_selector('#sgb-open').bounding_box()
            ck(f'{tag} entry button >= 46 px', bb['height'] >= 46 and bb['width'] >= 46, bb)
            ck(f'{tag} bay screen: no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 1)
            if SHOTS: ent.scroll_into_view_if_needed(); pg.screenshot(path=f'{SHOTS}/{tag}-entry.png')
            pg.click('#sgb-open'); pg.wait_for_selector('#sgb-next', state='attached')
            ck(f'{tag} lobby opens from the card', pg.is_visible('#sgb .sgb-learn'))
            ck(f'{tag} learn figure labelled (period, on, duty, average, volts)', all(k in pg.inner_text('#sgb-learn-fig') for k in ('Period T', 'on', 'Duty', 'average', '12 V', '0 V')))
            o = pg.evaluate(OVERFLOW); ck(f'{tag} lobby: no horizontal overflow', o['page'] <= 1 and o['body'] <= 1, o)
            sm = pg.evaluate(SMALL); ck(f'{tag} lobby: tap targets >= 46 px', not sm, sm[:6])
            if SHOTS: pg.screenshot(path=f'{SHOTS}/{tag}-lobby.png')
            pg.click('#sgb-close'); ck(f'{tag} back closes the bay', not pg.is_visible('#sgb'))
            # every job kind
            for name, fid, cfg, pt, cond in JOBS:
                pg.goto(B + f'?signal={fid}&cfg={cfg}&seed=5'); pg.wait_for_selector('#sgb-dg svg', state='attached')
                t = pg.inner_text('#sgb')
                ck(f'{tag} {name}: job opens with a complaint and the build', len(pg.inner_text('.sgb-ticket h2')) > 10 and ' · ' in pg.inner_text('.sgb-build'))
                ck(f'{tag} {name}: no tool brand names on screen', not BRANDS.search(t), BRANDS.search(t))
                lanes = pg.evaluate("[...document.querySelectorAll('#sgb-dg .dg-w')].length"); labels = pg.evaluate("[...document.querySelectorAll('#sgb-dg .dg-circ')].map(x=>x.textContent)")
                ck(f'{tag} {name}: every wire labelled with its circuit', lanes > 0 and len(labels) == lanes and all(re.match(r'[A-Z]{3}\d{3}', x) for x in labels), labels)
                click(pg, '#sgb-cond button', 'data-c', cond); click(pg, '.sgb-pt', 'data-pt', pt)
                if name == 'can':
                    pg.wait_for_timeout(150); lcd = pg.inner_text('#sgb-lcd')
                    ck(f'{tag} can: meter reads 120 ohm at the DLC', '120' in lcd and 'Ω' in lcd, lcd)
                else:
                    click(pg, '.sgb-tabs button', 'data-t', 'scope'); pg.wait_for_timeout(350)
                    ax = pg.evaluate("[...document.querySelectorAll('#sgb-scr text')].map(x=>x.textContent).join('|')")
                    strip = pg.inner_text('#sgb-strip')
                    ck(f'{tag} {name}: scope labelled with units (V/div, ms/div, time axis)', 'V/div' in strip and 'ms/div' in strip and 'time (ms)' in ax and '|V|' in ('|' + ax + '|'), strip + ' / ' + ax[:80])
                    ro = pg.inner_text('#sgb-ro')
                    ck(f'{tag} {name}: scope readouts carry units', all(u in ro for u in ('Hz', 'V')), ro)
                    tiny = pg.evaluate(TINY_TEXT); ck(f'{tag} {name}: scope + wiring text >= 12 px', not tiny, tiny[:5])
                    if SHOTS and name in ('purge', 'gen', 'inj-turns', 'ckp', 'cmp2', 'map'): pg.query_selector('.sgb-tools').screenshot(path=f'{SHOTS}/{tag}-{name}-scope.png')
                    click(pg, '.sgb-tabs button', 'data-t', 'meter')
                o = pg.evaluate(OVERFLOW); ck(f'{tag} {name}: no horizontal overflow', o['page'] <= 1 and o['body'] <= 1, o)
                sm = pg.evaluate(SMALL); ck(f'{tag} {name}: tap targets >= 46 px', not sm, sm[:6])
                if SHOTS and name in ('purge', 'can', 'cmp2'): pg.screenshot(path=f'{SHOTS}/{tag}-{name}-job.png')
                if SHOTS and name in ('purge', 'ckp', 'can', 'inj'): pg.query_selector('.sgb-diag').screenshot(path=f'{SHOTS}/{tag}-{name}-wiring.png')
            # full loop on the purge coil job: meter Hz / % / V, ohms, scan, wrong repair, fix, verify, payout
            pg.evaluate("localStorage.setItem('gdp-sim-xp', JSON.stringify({xp:0,jobs:0,fixed:0,streak:0,best:0,stars:0}))")
            pg.goto(B + '?signal=SIG-PURGE-COIL-OPEN&cfg=GDP-I4P-FWD-AT&seed=5&lvl=apprentice'); pg.wait_for_selector('#sgb-dg svg', state='attached')
            click(pg, '.sgb-tabs button', 'data-t', 'scan'); pg.click('#sgb-read-codes'); pg.wait_for_timeout(100)
            ck(f'{tag} loop: scan shows P0444 with its OBDex title', 'P0444' in pg.inner_text('#sgb-codes') and 'Purge Control Valve A Circuit Open' in pg.inner_text('#sgb-codes'))
            ck(f'{tag} loop: scan tool is the only gold panel', pg.evaluate("getComputedStyle(document.querySelector('.sgb-scan')).backgroundImage.includes('gradient')"))
            click(pg, '.sgb-tabs button', 'data-t', 'meter'); click(pg, '#sgb-cond button', 'data-c', 'KOER'); click(pg, '.sgb-pt', 'data-pt', 'PURGE_V/2')
            for fn, want in (('V', '0.00'), ('HZ', '0.00'), ('DUTY', '100.0')):
                click(pg, '.sgb-fn button', 'data-f', fn); pg.wait_for_timeout(80)
                ck(f'{tag} loop: meter {fn} reads {want}', want in pg.inner_text('#sgb-lcd'), pg.inner_text('#sgb-lcd'))
            ck(f'{tag} loop: flat-line duty warns to check volts', 'Check volts' in pg.inner_text('#sgb-read'))
            ck(f'{tag} loop: judgement shown at Apprentice', 'Out of spec' in pg.inner_text('#sgb-read'))
            click(pg, '.sgb-pt', 'data-pt', 'R:PURGE_V'); pg.wait_for_timeout(80)
            ck(f'{tag} loop: picking an ohms test sets key off + ohms, reads OL', 'OL' in pg.inner_text('#sgb-lcd') and pg.evaluate("document.querySelector('#sgb-cond .on').dataset.c") == 'key_off')
            ck(f'{tag} loop: work notes logged the readings', pg.evaluate("document.querySelectorAll('#sgb-notes li').length") >= 4)
            pg.evaluate("[...document.querySelectorAll('.sgb-rep')].find(b=>/EVP002/.test(b.textContent)).click()"); pg.click('#sgb-do')
            ck(f'{tag} loop: wrong repair is a comeback', 'Comeback' in pg.inner_text('#sgb-res'))
            pg.evaluate("[...document.querySelectorAll('.sgb-rep')].find(b=>/Replace the purge valve/.test(b.textContent)).click()"); pg.click('#sgb-do')
            ck(f'{tag} loop: right repair asks to verify', pg.is_visible('#sgb-verify'))
            pg.click('#sgb-verify'); pg.wait_for_selector('.sgb-win', state='attached')
            win = pg.inner_text('.sgb-win')
            ck(f'{tag} loop: payout shows XP, lesson and the test path', '+' in win and 'XP' in win and 'What was wrong' in win and 'How to prove it' in win, win[:120])
            ck(f'{tag} loop: verify reading is healthy (16 Hz PWM after the fix)', '16' in win and 'Hz' in win, win[:200])
            prof = pg.evaluate("JSON.parse(localStorage.getItem('gdp-sim-xp'))")
            ck(f'{tag} loop: XP added to the Shop Bay profile', prof['xp'] > 0 and prof['fixed'] == 1, prof)
            ev = pg.evaluate("(JSON.parse(localStorage.getItem('gdp-player')||'{}').ev||[]).filter(e=>e.k==='job'&&e.sig===1).length")
            ck(f'{tag} loop: job event logged through gdp-player (sig:1)', ev >= 1, ev)
            if SHOTS: pg.query_selector('.sgb-fix').screenshot(path=f'{SHOTS}/{tag}-payout.png')
            ctx.close()
        # reduced motion: no trace draw animation, no LCD roll
        ctx = br.new_context(viewport={'width': 1024, 'height': 900}, reduced_motion='reduce'); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(f'rm pageerror: {e}'))
        pg.goto(B + '?signal=SIG-GEN-NO-RESPONSE&cfg=GDP-I4P-FWD-AT&seed=1'); pg.wait_for_selector('#sgb-dg svg', state='attached')
        click(pg, '#sgb-cond button', 'data-c', 'KOER'); click(pg, '.sgb-pt', 'data-pt', 'GEN/1'); click(pg, '.sgb-tabs button', 'data-t', 'scope'); pg.wait_for_timeout(200)
        ck('reduced motion: scope trace not animated', pg.evaluate("(()=>{const t=document.querySelector('#sgb-scr .sc-tr'); return !!t && !t.classList.contains('draw') && getComputedStyle(t).animationName==='none';})()"))
        ck('reduced motion: 128 Hz drawn with full trace', '128.0 Hz' in pg.inner_text('#sgb-ro'))
        ctx.close()
finally:
    srv.terminate()
ck('0 console errors', not errs, errs[:8])
print(f'COUNT {P}/{P + F}')
sys.exit(1 if F else 0)
