"""Gidipea: GAMEPAD-01 checks (2026-12-07). Runs its own static server on port 8865. Usage: python3 tests/test_gamepad.py [quick]
Controller + keyboard play in the Shop Bay (gdp-input.js, gdp-input-shopbay.js, gdp-input.css). Chromium only, with a mocked
navigator.getGamepads() (a 'standard' mapping pad whose buttons / axes the test sets frame by frame); a real check on iPad
Safari with a controller is still needed by a person.
  1. pad only (1280x900 and 768x1024): an Apprentice job from the bay screen to the payout card and the next customer, with
     nothing but pad input (D-pad moves the focus ring with spatial navigation, A selects, B skips the tour, Y = scan tool + SCAN,
     X = tray, LB / RB = tools, the repair needs a HOLD of A; an early release does not repair). The test only READS the page
     to decide where to go (the solution path); every action is a pad press;
  2. keyboard only (1024x768): the same job with arrows / Enter / Escape / T / I / Q / E and a held Enter for the repair;
  3. focus is never lost (a focused element after every press in nav mode) and never trapped (every target was reachable;
     dialogs keep the focus inside and B / Esc gets out to a control outside);
  4. the controls card (Select / H) renders inside the viewport with glyphs for 4 pad families, no logos (original SVG only),
     Start opens the menu (rumble switch, Quick help, Back to Shop Bay), B closes both;
  5. matrix 390x844 / 768x1024 / 1024x768 / 1280x900 x themes 1-3: ring drawn on the focused control with the theme's colours,
     LT / RT zoom the car, right stick pans it, R3 recenters, LB / RB cycle scan-tool tabs, no horizontal overflow,
     contrast of the ring label and card text >= 4.5:1, touch-only hints hidden in nav mode, a tap returns to touch mode;
  6. reduced motion: no ring transition, rumble off; rumble fires on a comeback when allowed;
  7. 0 console errors everywhere."""
import subprocess, sys, time, os, re, random
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8865; B = f'http://localhost:{PORT}/'
QUICK = len(sys.argv) > 1 and sys.argv[1] == 'quick'
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []; errs = []
def ck(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('PASS ' if ok else 'FAIL ') + name + (('  ' + str(info)) if info and not ok else ''), flush=True)

# a standard-mapping pad the page reads through navigator.getGamepads(); seeded Math.random so the bay picks the same jobs each run
INIT = """(() => {
  let s = 20261207; Math.random = function () { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const mk = () => ({ pressed: false, touched: false, value: 0 });
  const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
    buttons: Array.from({ length: 17 }, mk), axes: [0, 0, 0, 0],
    vibrationActuator: { type: 'dual-rumble', playEffect() { window.__rumbleCalls = (window.__rumbleCalls || 0) + 1; return Promise.resolve('complete'); } } };
  window.__pad = pad; window.__padOn = false;
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: function () { return window.__padOn ? [pad, null, null, null] : [null, null, null, null]; } });
  window.__lost = 0; window.__gpEv = 0; window.addEventListener('gdp-input', function () { window.__gpEv++; });
})();"""
BTN = {'A': 0, 'B': 1, 'X': 2, 'Y': 3, 'LB': 4, 'RB': 5, 'LT': 6, 'RT': 7, 'SELECT': 8, 'START': 9, 'L3': 10, 'R3': 11, 'up': 12, 'down': 13, 'left': 14, 'right': 15}
KEY = {'A': 'Enter', 'B': 'Escape', 'X': 't', 'Y': 'i', 'LB': 'q', 'RB': 'e', 'START': 'm', 'SELECT': 'h', 'R3': 'r', 'up': 'ArrowUp', 'down': 'ArrowDown', 'left': 'ArrowLeft', 'right': 'ArrowRight'}

class Pad:
    def __init__(self, pg, kind='pad'): self.pg = pg; self.kind = kind; self.n = 0; self.lost = []
    def connect(self):
        self.pg.evaluate("window.__padOn = true; window.dispatchEvent(new Event('gamepadconnected'))"); self.pg.wait_for_timeout(500)
    def press(self, b, ms=70, after=90):
        if self.kind == 'pad':
            n0 = self.pg.evaluate(f"(()=>{{const x=window.__pad.buttons[{BTN[b]}]; x.pressed=true; x.value=1; window.__pad.timestamp++; return window.__gpEv;}})()")
            # keep it down until the page has read it (a loaded machine can skip animation frames), then let go
            try: self.pg.wait_for_function(f"window.__gpEv > {n0}", timeout=2000, polling=10)
            except Exception: pass
            self.pg.wait_for_timeout(min(ms, 30))
            self.pg.evaluate(f"(()=>{{const x=window.__pad.buttons[{BTN[b]}]; x.pressed=false; x.value=0; window.__pad.timestamp++;}})()")
        else:
            self.pg.keyboard.press(KEY[b])
        self.pg.wait_for_timeout(after); self.n += 1; self.check_focus(b)
    def hold(self, b, ms):
        if self.kind == 'pad':
            self.pg.evaluate(f"(()=>{{const x=window.__pad.buttons[{BTN[b]}]; x.pressed=true; x.value=1;}})()"); self.pg.wait_for_timeout(ms)
            self.pg.evaluate(f"(()=>{{const x=window.__pad.buttons[{BTN[b]}]; x.pressed=false; x.value=0;}})()")
        else:
            self.pg.keyboard.down(KEY[b]); self.pg.wait_for_timeout(ms); self.pg.keyboard.up(KEY[b])
        self.pg.wait_for_timeout(120)
    def axis(self, i, v, ms):
        self.pg.evaluate(f"window.__pad.axes[{i}]={v}"); self.pg.wait_for_timeout(ms); self.pg.evaluate(f"window.__pad.axes[{i}]=0"); self.pg.wait_for_timeout(120)
    def trigger(self, b, ms):
        self.pg.evaluate(f"(()=>{{const x=window.__pad.buttons[{BTN[b]}]; x.pressed=true; x.value=0.9;}})()"); self.pg.wait_for_timeout(ms)
        self.pg.evaluate(f"(()=>{{const x=window.__pad.buttons[{BTN[b]}]; x.pressed=false; x.value=0;}})()"); self.pg.wait_for_timeout(150)
    def check_focus(self, b):
        st = self.pg.evaluate("(()=>{const m=GDPInput.mode(); if(m==='touch') return 'touch'; const f=GDPInput.focused(); return f ? 'ok' : 'lost';})()")
        if st == 'lost':
            self.pg.wait_for_timeout(500)  # a dialog that is closing / a screen that is swapping gets one frame budget
            st = self.pg.evaluate("GDPInput.mode()==='touch' || !!GDPInput.focused() ? 'ok' : 'lost'")
            if st == 'lost': self.lost.append((self.n, b, self.pg.evaluate("document.activeElement && (document.activeElement.id || document.activeElement.className)")))

GOTO = """(sel) => { const t = document.querySelector(sel); if (!t) return {err: 'no target'};
  const f = GDPInput.focused(); if (f === t) return {done: true}; if (!f) return {dir: 'down', nof: true};
  const a = f.getBoundingClientRect(), b = t.getBoundingClientRect();
  const dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2);
  const vOver = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top), hOver = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  let dir; if (vOver > Math.min(a.height, b.height) * 0.4) dir = dx > 0 ? 'right' : 'left'; else dir = dy > 0 ? 'down' : 'up';
  const alt = (dir === 'up' || dir === 'down') ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  return {dir: dir, alt: alt, key: (f.id || f.tagName) + '|' + ['data-tp', 'data-id', 'data-sys', 'data-gdp-mi', 'data-part', 'data-pt', 'data-lvl', 'data-sheet', 'data-cat', 'data-act', 'data-c'].map(k => f.getAttribute(k) || '').join('|') + ':' + Math.round(a.left + scrollX) + ',' + Math.round(a.top + scrollY)}; }"""
def goto(P, sel, limit=160):
    """Move the focus ring to `sel` with direction presses only (D-pad / arrows). Returns True when reached.
    Each step presses the target's main direction; only when that press does not move the ring, the other axis."""
    for i in range(limit):
        g = P.pg.evaluate(GOTO, sel)
        if g.get('err'): return False
        if g.get('done'): return True
        P.press(g['dir'], ms=50, after=70)
        g2 = P.pg.evaluate(GOTO, sel)
        if g2.get('done'): return True
        if g2.get('key') == g.get('key'):
            P.press(g['alt'], ms=50, after=70)
            g3 = P.pg.evaluate(GOTO, sel)
            if g3.get('key') == g.get('key'): return False  # boxed in: neither direction moves
    return False
def foc(pg): return pg.evaluate("(()=>{const f=GDPInput.focused(); return f ? (f.id || f.getAttribute('data-tp') || f.getAttribute('data-sys') || f.className.baseVal || f.className) : null;})()")
def vis(pg, sel): return pg.evaluate(f"(()=>{{const e=document.querySelector({sel!r}); if(!e) return false; if(e.hidden||e.classList.contains('hidden')) return false; const r=e.getBoundingClientRect(); return r.width>0&&r.height>0;}})()")
def S(pg, expr): return pg.evaluate(f"(()=>{{const s=window.__sim; return {expr};}})()")
def handle_popups(P):
    # level-up card and the badge card come up on their own after a payout: dismiss them with A (their first button)
    for _ in range(6):
        if vis(P.pg, '#gp-bdlg'): P.press('A'); P.pg.wait_for_timeout(300); continue
        if vis(P.pg, '#ov-lvlup'): P.press('A'); P.pg.wait_for_timeout(300); continue
        break

def play_job(pg, P, tag, kb=False):
    """Bay screen -> payout -> next customer, input only through P (pad or keyboard)."""
    pg.wait_for_function("!document.getElementById('b-next').disabled")
    P.connect() if not kb else None
    if not kb:
        ck(f'{tag} connect toast names the pad family, no logo', vis(pg, '#gdp-in-toast.on') and 'Xbox-style controller connected' in pg.inner_text('#gdp-in-toast') and pg.locator('#gdp-in-toast img').count() == 0)
    P.press('down')
    ck(f'{tag} first press enters nav mode with a focused control', pg.evaluate("GDPInput.mode()") == ('key' if kb else 'pad') and foc(pg) is not None, foc(pg))
    ok = goto(P, '#levels .lvl-card[data-lvl="apprentice"]'); P.press('A')
    ck(f'{tag} picked Apprentice with the ring + A', ok and pg.evaluate("document.querySelector('.lvl-card[data-lvl=apprentice]').getAttribute('aria-checked')") == 'true')
    ok = goto(P, '#b-next'); P.press('A'); pg.wait_for_timeout(900)
    ck(f'{tag} Next customer pressed: job screen, Apprentice job', ok and vis(pg, '#scr-job') and S(pg, "s.job && s.job.lvl") == 'apprentice', S(pg, "s.job && s.job.lvl"))
    if vis(pg, '#ov-tut'):
        ck(f'{tag} tour opens with the focus on Next (kept inside the tour)', foc(pg) == 'tut-next', foc(pg))
        P.press('down'); P.press('right'); P.press('right')
        ck(f'{tag} tour: focus never leaves the tour card', pg.evaluate("document.getElementById('ov-tut').contains(GDPInput.focused())"))
        P.press('B'); pg.wait_for_timeout(400)
        ck(f'{tag} B skips the tour; focus lands on the job screen', not vis(pg, '#ov-tut') and pg.evaluate("!!GDPInput.focused() && !!GDPInput.focused().closest('#scr-job, #gx-next, #hud')"), foc(pg))
    pg.wait_for_timeout(300)
    ok = goto(P, '#b-verify'); P.press('A'); pg.wait_for_timeout(500)
    ck(f'{tag} verified the complaint (ring + A)', ok and S(pg, "!!s.job.verified"))
    P.press('Y'); pg.wait_for_timeout(2800)
    ck(f'{tag} Y = scan tool + SCAN', S(pg, "s.state.tool") == 'scan' and S(pg, "!!s.state.scan") and foc(pg) == 'b-scan', (S(pg, "s.state.tool"), foc(pg)))
    t0 = pg.evaluate("document.querySelector('#p-scan .st-tab.on').dataset.st")
    P.press('RB'); pg.wait_for_timeout(250)
    t1 = pg.evaluate("document.querySelector('#p-scan .st-tab.on').dataset.st")
    ck(f'{tag} RB in the scan tool = next scan tab', t1 != t0 and foc(pg) and 'st-tab' in str(foc(pg)), (t0, t1, foc(pg)))
    P.press('LB'); pg.wait_for_timeout(250)
    ck(f'{tag} LB = previous scan tab', pg.evaluate("document.querySelector('#p-scan .st-tab.on').dataset.st") == t0)
    P.press('X'); pg.wait_for_timeout(200)
    ck(f'{tag} X puts the focus on the tool tray (the open tool)', foc(pg) == 't-scan', foc(pg))
    for _ in range(5):
        if S(pg, "s.state.tool") == 'meter': break
        P.press('LB'); pg.wait_for_timeout(300)
    ck(f'{tag} LB / RB in the tray cycle tools (meter reached)', S(pg, "s.state.tool") == 'meter', S(pg, "s.state.tool"))
    rv = pg.evaluate("window.__sim.scenario.reveal()")
    for stp in rv['solution_path']:
        if stp['tp'] == 'SCAN': continue
        sysid = pg.evaluate("(t)=>(window.__sim.entry(t)||{}).sys", stp['tp'])
        if sysid and not pg.evaluate("(s)=>!!document.querySelector('#m-sys .chip.on[data-sys=\"'+s+'\"]')", sysid):
            ok1 = goto(P, f'#m-sys .chip[data-sys="{sysid}"]'); P.press('A'); pg.wait_for_timeout(250)
        else: ok1 = True
        ok2 = goto(P, f'#m-list .ck[data-tp="{stp["tp"]}"]', limit=220); P.press('A'); pg.wait_for_timeout(450)
        ck(f'{tag} test {stp["tp"]} run from the list with the ring + A', ok1 and ok2 and pg.evaluate("(t)=>!!window.__sim.job.done[t]", stp['tp']), (ok1, ok2, foc(pg)))
    fx = rv['fix'][0]
    for _ in range(5):
        if S(pg, "s.state.tool") == 'repair': break
        P.press('X'); P.press('RB'); pg.wait_for_timeout(300)
    ck(f'{tag} repair tool opened from the tray', S(pg, "s.state.tool") == 'repair')
    found = False
    for cat in ['part', 'fuse', 'wire', 'ground', 'battery', 'module', 'conn']:
        goto(P, f'#r-cats .cat[data-cat="{cat}"]'); P.press('A'); pg.wait_for_timeout(250)
        if pg.evaluate("(t)=>!!document.querySelector('#r-list .ck[data-id=\"'+t+'\"]')", fx['target']): found = True; break
    # the system chips filter the list (what a player does without a keyboard to search)
    rsys = pg.evaluate("(t)=>((window.__sim.state.rList||[]).filter(x=>x.id===t)[0]||{}).sys", fx['target'])
    if found and rsys and pg.locator(f'#r-sys .chip[data-sys="{rsys}"]').count():
        goto(P, f'#r-sys .chip[data-sys="{rsys}"]'); P.press('A'); pg.wait_for_timeout(250)
    ok = found and goto(P, f'#r-list .ck[data-id="{fx["target"]}"]', limit=220); P.press('A'); pg.wait_for_timeout(250)
    ok = ok and goto(P, f'#r-acts .chip[data-act="{fx["action"]}"]'); P.press('A'); pg.wait_for_timeout(250)
    ok = ok and goto(P, '#b-repair')
    ck(f'{tag} repair chosen and the ring is on the repair button (toast says hold, ring has the hold dial)', ok and foc(pg) == 'b-repair' and 'Hold to repair' in pg.inner_text('#gdp-in-toast') and pg.evaluate("document.getElementById('gdp-ring').classList.contains('gdp-ring-hold')"), (ok, foc(pg)))
    ro0 = S(pg, "s.job.ro")
    P.hold('A', 250); pg.wait_for_timeout(200)
    ck(f'{tag} a short press does NOT repair (keep holding toast)', not vis(pg, '#ov-win') and S(pg, "!s.job.closed") and 'Keep holding' in pg.inner_text('#gdp-in-toast'), pg.inner_text('#gdp-in-toast'))
    P.hold('A', 1100); pg.wait_for_timeout(900)
    pg.wait_for_selector('#ov-win:not(.hidden)', timeout=8000)
    handle_popups(P)
    ck(f'{tag} held A repaired the car: payout card, focus on Next customer', vis(pg, '#ov-win') and foc(pg) == 'w-next', foc(pg))
    P.press('down'); P.press('down'); P.press('right')
    handle_popups(P)
    ck(f'{tag} payout card keeps the focus inside', pg.evaluate("document.getElementById('ov-win').contains(GDPInput.focused())"), foc(pg))
    if foc(pg) != 'w-next': goto(P, '#w-next')
    P.press('A'); pg.wait_for_timeout(900); handle_popups(P)
    ck(f'{tag} A on Next customer: a new job', S(pg, "s.job.ro") != ro0 and not vis(pg, '#ov-win'), S(pg, "s.job.ro"))
    ck(f'{tag} focus never lost after any of {P.n} presses', not P.lost, P.lost[:4])

def new_page(br, w, h, theme=1, rm=None, touch=False):
    ctx = br.new_context(viewport={'width': w, 'height': h}, reduced_motion=rm or 'no-preference', has_touch=touch)
    ctx.add_init_script(INIT)
    pg = ctx.new_page(); pg.set_default_timeout(9000); tag = f'{w}x{h} t{theme}'
    pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and '407' not in m.text and 'ERR_TUNNEL' not in m.text and 'ERR_NAME' not in m.text and 'ERR_INTERNET' not in m.text and 'ERR_CONNECTION' not in m.text and 'ERR_PROXY' not in m.text else None)
    pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
    pg.goto(B + f'sim-preview/?theme={theme}'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    return ctx, pg

LUM = """(c)=>{const m=c.match(/[\\d.]+/g).map(Number); const f=v=>{v/=255; return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)}; return 0.2126*f(m[0])+0.7152*f(m[1])+0.0722*f(m[2]);}"""
CONTRAST = "([fg,bg])=>{const L=" + LUM + "; const a=L(fg), b=L(bg); return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);}"

with sync_playwright() as pw:
    br = pw.chromium.launch()
    # ---------------------------------------------------------------- 1 + 2: whole job, pad only and keyboard only
    runs = [('pad', 1280, 900), ('pad', 768, 1024), ('key', 1024, 768)] if not QUICK else [('pad', 1280, 900), ('key', 1024, 768)]
    for kind, w, h in runs:
        ctx, pg = new_page(br, w, h)
        P = Pad(pg, kind); tag = f'{kind}-only {w}x{h}'
        try: play_job(pg, P, tag, kb=(kind == 'key'))
        except Exception as e: ck(f'{tag} job loop ran to the end', False, repr(e)[:300]); pg.screenshot(path=os.path.join(ROOT, 'tests', 'out', f'gamepad-fail-{kind}-{w}.png')) if os.path.isdir(os.path.join(ROOT, 'tests', 'out')) else None
        ctx.close()

    # ---------------------------------------------------------------- 3-5: matrix
    for (w, h) in [(390, 844), (768, 1024), (1024, 768), (1280, 900)]:
        for theme in (1, 2, 3):
            if QUICK and theme != 1 and w != 390: continue
            tag = f'{w}x{h} t{theme}'
            ctx, pg = new_page(br, w, h, theme, touch=(w <= 1024))
            P = Pad(pg); P.connect(); P.press('down'); pg.wait_for_timeout(250)
            ck(f'{tag} theme {theme} applied', pg.evaluate("document.documentElement.getAttribute('data-gdp-theme')") == str(theme))
            r = pg.evaluate("(()=>{const g=document.getElementById('gdp-ring'), f=GDPInput.focused(); if(!g||!f) return null; const a=g.getBoundingClientRect(), b=f.getBoundingClientRect(); return {on:g.classList.contains('on'), wraps: a.left<=Math.max(b.left,9)+1 && a.top<=Math.max(b.top,9)+1 && a.right>=Math.min(b.right,innerWidth-9)-1 && a.bottom>=Math.min(b.bottom,innerHeight-9)-1, sh:getComputedStyle(g).boxShadow, corners: g.querySelectorAll('.gdp-ring-c').length};})()")
            ck(f'{tag} ring drawn around the focused control, with corner brackets (not colour-only)', r and r['on'] and r['wraps'] and r['corners'] == 4, r)
            mango = pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--mango').trim() || '#E85920'")
            ck(f'{tag} ring band = the theme mango, halo = the theme ink', r and 'rgb(232, 89, 32)' in r['sh'] and pg.evaluate("(()=>{const d=document.createElement('i'); d.style.color='var(--ink)'; document.body.appendChild(d); const c=getComputedStyle(d).color; d.remove(); return c;})()") in r['sh'], (r and r['sh'], mango))
            cb = pg.evaluate("(()=>{const b=document.getElementById('gdp-in-toast'); const cs=getComputedStyle(b); return [cs.color, cs.backgroundColor];})()")
            cr = pg.evaluate(CONTRAST, cb); ck(f'{tag} toast text contrast >= 4.5:1', cr >= 4.5, round(cr, 2))
            ck(f'{tag} touch-only hints hidden in nav mode', pg.evaluate("document.documentElement.classList.contains('gdp-in-nav') && [...document.querySelectorAll('.tp-grip, #cs-tip')].every(e=>getComputedStyle(e).display==='none')"))
            # controls card
            P.press('SELECT'); pg.wait_for_timeout(250)
            hc = pg.evaluate("(()=>{const o=document.getElementById('gdp-help'); if(!o||o.hidden) return null; const c=o.querySelector('.gdp-card').getBoundingClientRect(); return {in: c.left>=0 && c.right<=innerWidth+0.5 && c.top>=0 && c.bottom<=innerHeight+0.5, rows:o.querySelectorAll('.gdp-map tbody tr:not(.gdp-hg)').length, svgs:o.querySelectorAll('.gdp-map svg.gdp-g').length, imgs:o.querySelectorAll('img').length, focus: o.contains(GDPInput.focused()), sw: o.querySelector('.gdp-card').scrollWidth <= o.querySelector('.gdp-card').clientWidth+1};})()")
            ck(f'{tag} Select opens the controls card inside the viewport (rows, glyphs, no images, no sideways scroll), focus inside', hc and hc['in'] and hc['rows'] >= 12 and hc['svgs'] >= 14 and hc['imgs'] == 0 and hc['focus'] and hc['sw'], hc)
            cc = pg.evaluate(CONTRAST, pg.evaluate("(()=>{const c=document.querySelector('#gdp-help .gdp-sub'); const cs=getComputedStyle(c); return [cs.color, getComputedStyle(c.closest('.gdp-card')).backgroundColor];})()"))
            ck(f'{tag} controls card secondary text contrast >= 4.5:1', cc >= 4.5, round(cc, 2))
            k0 = pg.evaluate("document.querySelector('#gdp-help [aria-checked=true]').dataset.gdpKind")
            P.press('RB'); pg.wait_for_timeout(200)
            k1 = pg.evaluate("document.querySelector('#gdp-help [aria-checked=true]').dataset.gdpKind")
            ck(f'{tag} RB on the card shows the next pad family', k0 == 'xbox' and k1 == 'ps' and pg.locator('#gdp-help .gdp-map svg path').count() > 0, (k0, k1))
            for _ in range(8): P.press('down', after=40)
            ck(f'{tag} focus trapped inside the card while open', pg.evaluate("document.getElementById('gdp-help').contains(GDPInput.focused())"))
            P.press('B'); pg.wait_for_timeout(200)
            ck(f'{tag} B closes the card; focus back on the page', pg.evaluate("document.getElementById('gdp-help').hidden && !!GDPInput.focused()"))
            P.press('START'); pg.wait_for_timeout(200)
            mi = pg.evaluate("[...document.querySelectorAll('#gdp-menu [data-gdp-mi]')].map(b=>b.dataset.gdpMi)")
            ck(f'{tag} Start opens the menu (resume, controls, quick help, rumble; no Back to Shop Bay on the bay screen)', mi[:2] == ['resume', 'controls'] and 'quickhelp' in mi and 'rumble' in mi and 'bay' not in mi, mi)
            P.press('B'); pg.wait_for_timeout(150)
            ck(f'{tag} B closes the menu', pg.evaluate("document.getElementById('gdp-menu').hidden"))
            P.press('Y'); pg.wait_for_timeout(300)
            ck(f'{tag} Y on the bay screen = How to play (quick help, focus on Got it)', vis(pg, '#qh') and foc(pg) == 'qh-close', foc(pg))
            P.press('B'); pg.wait_for_timeout(200)
            ck(f'{tag} B closes quick help', not vis(pg, '#qh'))
            # job screen (started directly; the pad-only loop above covers the start)
            pg.evaluate("localStorage.setItem('gdp-sim-tut','1'); window.__sim.startJob('GDP-I4P-FWD-AT','T-FUSE-OPEN:F10',7,'apprentice')")
            pg.wait_for_selector('#scr-job:not(.hidden)'); pg.wait_for_timeout(500)
            if vis(pg, '#ov-tut'): P.press('B')
            P.press('down'); pg.wait_for_timeout(150)
            P.press('START'); pg.wait_for_timeout(150)
            ck(f'{tag} job: menu has Back to Shop Bay', pg.evaluate("!!document.querySelector('#gdp-menu [data-gdp-mi=bay]')")); P.press('B')
            v0 = pg.evaluate("GDPCarStage.view()")
            ck(f'{tag} view target = the car on the job screen', pg.evaluate("GDPInputShopBay.viewTarget()") == 'car', pg.evaluate("GDPInputShopBay.viewTarget()"))
            P.trigger('RT', 600); v1 = pg.evaluate("GDPCarStage.view()")
            ck(f'{tag} RT zooms the car in', v1['z'] > v0['z'] * 1.2, (v0['z'], v1['z']))
            P.axis(2, 0.9, 400); v2 = pg.evaluate("GDPCarStage.view()")
            ck(f'{tag} right stick pans the car', abs(v2['x'] - v1['x']) > 2, (v1['x'], v2['x']))
            P.trigger('LT', 300); v3 = pg.evaluate("GDPCarStage.view()")
            ck(f'{tag} LT zooms out', v3['z'] < v2['z'], (v2['z'], v3['z']))
            P.press('R3'); pg.wait_for_timeout(200)
            ck(f'{tag} R3 = whole car', abs(pg.evaluate("GDPCarStage.view().z") - 1) < 0.01)
            # dialog trap: give-up card
            ok = goto(P, '#b-giveup'); P.press('A'); pg.wait_for_timeout(300)
            ck(f'{tag} give-up card opens on the safe answer (Keep working)', ok and vis(pg, '#ov-giveup') and foc(pg) == 'gu-no', foc(pg))
            for d in ('up', 'left', 'down', 'right', 'down', 'down'): P.press(d, after=40)
            ck(f'{tag} focus stays inside the give-up card', pg.evaluate("document.getElementById('ov-giveup').contains(GDPInput.focused())"), foc(pg))
            P.press('B'); pg.wait_for_timeout(300)
            ck(f'{tag} B = Keep working; focus back on the job screen', not vis(pg, '#ov-giveup') and pg.evaluate("!!GDPInput.focused() && !document.getElementById('ov-giveup').contains(GDPInput.focused())") and S(pg, "!s.job.closed"), foc(pg))
            # diagram: LB / RB sheets, zoom via the panel buttons
            P.press('X'); goto(P, '#t-diagram'); P.press('A'); pg.wait_for_timeout(700)
            n_sheets = pg.locator('#sheet-tabs .chip').count()
            if n_sheets > 1:
                goto(P, '#z-fit'); s0 = pg.evaluate("document.querySelector('#sheet-tabs .chip.on') && document.querySelector('#sheet-tabs .chip.on').dataset.sheet")
                P.press('RB'); pg.wait_for_timeout(600)
                ck(f'{tag} RB in the wiring tool = next sheet', pg.evaluate("document.querySelector('#sheet-tabs .chip.on').dataset.sheet") != s0)
            goto(P, '#z-fit'); sc0 = pg.evaluate("document.querySelector('#sheet svg').getBoundingClientRect().width")
            ck(f'{tag} view target = the diagram when the focus is in the wiring panel', pg.evaluate("GDPInputShopBay.viewTarget()") == 'diagram')
            P.trigger('RT', 120); pg.wait_for_timeout(300); sc1 = pg.evaluate("document.querySelector('#sheet svg').getBoundingClientRect().width")
            ck(f'{tag} RT zooms the diagram (#z-in)', sc1 > sc0 * 1.1, (sc0, sc1))
            ck(f'{tag} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w + 1, pg.evaluate('document.documentElement.scrollWidth'))
            # a tap returns to touch mode (ring hidden)
            pg.mouse.click(5, h - 5) if w > 1024 else pg.touchscreen.tap(5, h // 2)
            pg.wait_for_timeout(200)
            ck(f'{tag} a tap / click returns to touch mode (ring hidden)', pg.evaluate("GDPInput.mode()") == 'touch' and not pg.evaluate("document.getElementById('gdp-ring').classList.contains('on')"))
            ck(f'{tag} focus never lost ({P.n} presses)', not P.lost, P.lost[:4])
            ctx.close()

    # ---------------------------------------------------------------- 6: reduced motion + rumble
    ctx, pg = new_page(br, 1280, 900, 1, rm='reduce'); P = Pad(pg); P.connect(); P.press('down')
    ck('reduced motion: ring has no transition', pg.evaluate("getComputedStyle(document.getElementById('gdp-ring')).transitionDuration").replace('0s', '').replace(',', '').strip() == '')
    ck('reduced motion: rumble off and the menu says why', not pg.evaluate("GDPInput.rumbleOn()") and (P.press('START') or True) and 'reduced motion' in pg.inner_text('#gdp-menu'))
    ctx.close()
    ctx, pg = new_page(br, 1280, 900, 1); P = Pad(pg); P.connect(); P.press('down')
    pg.evaluate("localStorage.setItem('gdp-sim-tut','1'); window.__sim.startJob('GDP-I4P-FWD-AT','T-FUSE-OPEN:F10',7,'apprentice')"); pg.wait_for_timeout(700)
    r0 = pg.evaluate("window.__rumbleCalls||0")
    pg.evaluate("document.getElementById('ov-comeback').classList.remove('hidden')"); pg.wait_for_timeout(200)
    ck('rumble plays when the comeback card opens (rumble on)', pg.evaluate("window.__rumbleCalls||0") > r0)
    P.press('B'); pg.wait_for_timeout(200)
    ck('B on the comeback card = Back to the car', not vis(pg, '#ov-comeback'))
    P.press('START'); goto(P, '#gdp-menu [data-gdp-mi="rumble"]'); P.press('A'); pg.wait_for_timeout(200)
    ck('menu rumble switch turns rumble off (pref saved, aria-checked + On/Off text)', not pg.evaluate("GDPInput.rumbleOn()") and pg.evaluate("document.querySelector('#gdp-menu [data-gdp-mi=rumble]').getAttribute('aria-checked')") == 'false' and 'Off' in pg.inner_text('#gdp-menu [data-gdp-mi=rumble]'))
    P.press('B'); r1 = pg.evaluate("window.__rumbleCalls||0")
    pg.evaluate("document.getElementById('ov-comeback').classList.add('hidden')"); pg.evaluate("document.getElementById('ov-comeback').classList.remove('hidden')"); pg.wait_for_timeout(200)
    ck('no rumble once the player turned it off', pg.evaluate("window.__rumbleCalls||0") == r1)
    ck('pad family detection (Xbox / PlayStation / Switch / generic)', pg.evaluate("[GDPInput.detect('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), GDPInput.detect('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), GDPInput.detect('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), GDPInput.detect('USB Gamepad (Vendor: 0079)')].join()") == 'xbox,ps,switch,generic')
    ctx.close()
    br.close()
srv.terminate()
ck('0 console errors', not errs, errs[:5])
n = sum(1 for r in res if r[1]); print(f'COUNT: {n} pass of {len(res)}')
sys.exit(0 if n == len(res) else 1)
