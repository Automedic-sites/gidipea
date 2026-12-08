"""Gidipea: UX-GAME-01 checks (2026-12-05). Runs its own static server on port 8807. Usage: python3 tests/test_gameux.py
Game-designer navigation pass on the Shop Bay, at 375x812 (phone), 820x1180 (iPad portrait), 1180x820 (iPad landscape),
1280x900 and 1440x900 (desktop):
  - objective tracker in the HUD with the loop Job card -> Verify -> Diagnose -> Repair -> Verify fix -> Payout; hidden on the bay screen;
  - one highlighted next action (#gx-next), its target glowing in place (.gx-target), that walks the whole loop by only pressing it plus the player's own choices:
    Verify the complaint -> Scan for codes -> Press SCAN -> Prove it with the meter -> (tests) -> Proved it? Repair ->
    wrong repair = comeback -> Back to testing -> right repair -> Verify fix done -> Payout -> Next customer;
  - the next action never names a part or the fault (gives nothing away);
  - next action >= 46 px tall, inside the viewport, in thumb reach (bottom of the screen; right half on tablet landscape / desktop);
  - Torque's corner reaction sits inside the tracker strip (part of the sticky HUD): never over the visible part of the ticket,
    Torque's idle pose, the tool or the reading;
  - iPad portrait / phone: the sticky car stage never covers the meter LCD after the LCD is scrolled into view;
  - de-bubbled controls: buttons / chips / panels / tools / Torque's bubble have radius <= 6 px;
  - hotbar keys 1-5 switch tools (desktop), Escape closes quick help;
  - tap targets >= 44 px in the HUD, tray and job screen; no horizontal overflow; 0 console errors."""
import subprocess, sys, time, os, re
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = int(os.environ.get('GDP_PORT', '8807')); B = f'http://localhost:{PORT}/'
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []; errs = []
def ck(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('PASS ' if ok else 'FAIL ') + name + (('  ' + str(info)) if info and not ok else ''))
def tap(pg, sel, touch):
    loc = pg.locator(sel).first; loc.scroll_into_view_if_needed(); (loc.tap() if touch else loc.click())
def nxt(pg, touch):
    tap(pg, '#gx-next', touch); pg.wait_for_timeout(750)
def label(pg): pg.wait_for_timeout(120); return pg.inner_text('#gx-next-l').strip()
def steps(pg): return pg.evaluate("Object.fromEntries([...document.querySelectorAll('#gx-trk .gx-step')].map(l=>[l.dataset.step, l.className.replace('gx-step','').trim()]))")
def now(pg): return pg.evaluate("(document.querySelector('#gx-trk .gx-step[aria-current=step]')||{}).dataset?.step || null")
def hide_ovs(pg): pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))")
OVER = "(a,b)=>!(a.right<=b.left+0.5||a.left>=b.right-0.5||a.bottom<=b.top+0.5||a.top>=b.bottom-0.5)"
SMALL = """() => { const out=[]; document.querySelectorAll('#scr-job button, #scr-job summary, #hud button, #tray button').forEach(b=>{
  const r=b.getBoundingClientRect(); const cs=getComputedStyle(b); if(!r.width||!r.height||cs.visibility==='hidden') return;
  if(b.closest('.hidden')||b.closest('details:not([open])')&&b.tagName!=='SUMMARY') return; if(b.matches('.link-btn')) return;
  if(r.height<44||r.width<44) out.push((b.id||b.className||b.tagName)+' '+Math.round(r.width)+'x'+Math.round(r.height)); }); return out.slice(0,10); }"""
VPS = [('phone', 375, 812, True), ('tabletP', 820, 1180, True), ('tabletL', 1180, 820, True), ('desk', 1440, 900, False), ('desk', 1280, 900, False)]
with sync_playwright() as pw:
    br = pw.chromium.launch()
    for lay, w, h, touch in VPS:
        tag = f'{w}x{h}'
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
        pg = ctx.new_page(); pg.set_default_timeout(8000)
        pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and '407' not in m.text and 'ERR_TUNNEL' not in m.text and 'ERR_NAME' not in m.text else None)
        pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
        pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))
        pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
        ck(f'{tag} bay screen: no tracker, no next action', not pg.is_visible('#gx-trk') and not pg.is_visible('#gx-next'))
        pg.evaluate("window.__sim.startJob('GDP-I4P-FWD-AT','T-FUSE-OPEN:F10',7,'apprentice')")
        pg.wait_for_selector('#scr-job:not(.hidden)'); hide_ovs(pg); pg.wait_for_timeout(400)
        ck(f'{tag} layout {lay}', pg.evaluate('document.body.dataset.lay') == lay)
        ck(f'{tag} tracker shows the six-step loop', pg.is_visible('#gx-trk') and pg.locator('#gx-trk .gx-step').count() == 6 and [x for x in pg.evaluate("[...document.querySelectorAll('#gx-trk .gx-step')].map(l=>l.dataset.step)")] == ['job', 'verify', 'diagnose', 'repair', 'fix', 'payout'])
        s = steps(pg); ck(f'{tag} start: job card done, Verify is the current step', s['job'] == 'done' and s['verify'] == 'now' and now(pg) == 'verify', s)
        ck(f'{tag} start: one next action "Verify the complaint"', label(pg) == 'Verify the complaint' and pg.locator('#gx-next').count() == 1)
        ck(f'{tag} start: the Verify button glows in place (only one target)', pg.evaluate("[...document.querySelectorAll('.gx-target')].map(e=>e.id).join()") == 'b-verify')
        g = pg.evaluate("(()=>{const r=document.getElementById('gx-next').getBoundingClientRect(); return {t:r.top,b:r.bottom,l:r.left,r:r.right,h:r.height,w:r.width,cx:(r.left+r.right)/2};})()")
        thumb = g['b'] <= h and g['t'] >= h * 0.7 and (g['cx'] >= w * 0.55 if lay in ('tabletL', 'desk') else g['w'] >= w * 0.6 or lay == 'tabletP' and g['w'] >= 600)
        ck(f'{tag} next action >= 46 px, inside the viewport, thumb reach', g['h'] >= 46 and g['w'] >= 44 and g['l'] >= 0 and g['r'] <= w + 0.5 and thumb, g)
        ck(f'{tag} sticky offsets: tracker inside the HUD, --hud-h = HUD height', pg.evaluate("(()=>{const h=document.getElementById('hud').getBoundingClientRect(), t=document.getElementById('gx-trk').getBoundingClientRect(); return t.top>=h.top && t.bottom<=h.bottom+0.5 && Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hud-h'))-h.height)<=2;})()"))
        # verify
        nxt(pg, touch)
        s = steps(pg); ck(f'{tag} next action verified the complaint; Diagnose is now current', pg.evaluate("!!window.__sim.job.verified") and s['verify'] == 'done' and s['diagnose'] == 'now', s)
        ck(f'{tag} next: "Scan for codes"', label(pg) == 'Scan for codes', label(pg))
        ck(f'{tag} the Scan Tool slot glows in the hotbar', pg.evaluate("[...document.querySelectorAll('.gx-target')].map(e=>e.id).join()") == 't-scan')
        nxt(pg, touch); pg.wait_for_timeout(1400)
        ck(f'{tag} next opened the scan tool; then "Press SCAN"', pg.evaluate("window.__sim.state.tool") == 'scan' and label(pg) == 'Press SCAN', (pg.evaluate("window.__sim.state.tool"), label(pg)))
        nxt(pg, touch); pg.wait_for_timeout(300)
        ck(f'{tag} next pressed SCAN (scan done)', pg.evaluate("!!window.__sim.state.scan"))
        # Torque's reaction: a notification inside the tracker strip, over nothing else
        c = pg.evaluate("(()=>{const o=" + OVER + ", c=document.getElementById('t-corner'); if(c.classList.contains('hidden')) return {shown:false}; const a=c.getBoundingClientRect(), t=document.getElementById('gx-trk').getBoundingClientRect();"
                        " const hb=document.getElementById('hud').getBoundingClientRect().bottom, vis=r=>({left:r.left,right:r.right,bottom:r.bottom,top:Math.max(r.top,hb)});"
                        " const over=['ticket','panel-host','torque-row','car-stage'].filter(id=>{const e=document.getElementById(id); if(!e) return false; const r=vis(e.getBoundingClientRect()); return r.bottom>r.top && o(a,r);});"
                        " return {shown:true, inTrk: a.top>=t.top-1 && a.bottom<=t.bottom+1 && a.left>=t.left-1 && a.right<=t.right+1, over:over, h:a.height};})()")
        ck(f'{tag} Torque reaction sits in the tracker strip, over no content', c.get('shown') and c['inTrk'] and not c['over'], c)
        ck(f'{tag} Torque is drawn once on the job screen (reaction not over the idle pose)', pg.evaluate("(()=>{const o=" + OVER + ", a=document.getElementById('tc-img').getBoundingClientRect(), b=document.getElementById('t-pose').getBoundingClientRect(); return !o(a,b);})()"))
        ck(f'{tag} next: "Prove it with the meter" (names no part)', label(pg) == 'Prove it with the meter', label(pg))
        nxt(pg, touch)
        ck(f'{tag} next opened the meter; then "Pick a test"', pg.evaluate("window.__sim.state.tool") == 'meter' and label(pg) == 'Pick a test', label(pg))
        rv = pg.evaluate("window.__sim.scenario.reveal()")
        for stp in rv['solution_path']:
            if stp['tp'] == 'SCAN': continue
            if stp.get('condition'): tap(pg, f'#keyseg button[data-c="{stp["condition"]}"]', touch)
            pg.fill('#m-search', stp['tp']); tap(pg, f'#m-list .ck[data-tp="{stp["tp"]}"]', touch); pg.wait_for_timeout(300)
        pg.wait_for_timeout(500)
        ro = pg.evaluate("(()=>{const o=" + OVER + ", c=document.getElementById('t-corner'), r=document.getElementById('ro'); if(c.classList.contains('hidden')||!r||r.classList.contains('hidden')) return 'n/a'; return o(c.getBoundingClientRect(), r.getBoundingClientRect());})()")
        ck(f'{tag} reaction never over the reading window', ro in (False, 'n/a'), ro)
        if lay in ('phone', 'tabletP'):
            pg.evaluate("document.getElementById('lcd').scrollIntoView({block:'start'})"); pg.wait_for_timeout(400)
            o = pg.evaluate("(()=>{const c=document.getElementById('car-stage').getBoundingClientRect(), l=document.getElementById('lcd').getBoundingClientRect(), hd=document.getElementById('hud').getBoundingClientRect(); return {cb:c.bottom, lt:l.top, hb:hd.bottom};})()")
            ck(f'{tag} sticky car stage does not cover the meter LCD', o['lt'] >= o['cb'] - 1 and o['lt'] >= o['hb'] - 1, o)
        names = [rv['fix'][0]['target'], 'F10']
        ck(f'{tag} next: "Proved it? Repair" (names no part)', label(pg) == 'Proved it? Repair' and not any(n in label(pg) for n in names), label(pg))
        nxt(pg, touch)
        s = steps(pg); ck(f'{tag} next opened Repair; Repair is now current, Diagnose done', pg.evaluate("window.__sim.state.tool") == 'repair' and s['repair'] == 'now' and s['diagnose'] == 'done', s)
        ck(f'{tag} repair: "Pick what to fix"', label(pg) == 'Pick what to fix', label(pg))
        # wrong repair -> comeback -> Back to testing
        tap(pg, '.cat[data-cat="part"]', touch); pg.fill('#r-search', 'HORN'); tap(pg, '#r-list .ck[data-id="HORN"]', touch); tap(pg, '#r-acts .chip[data-act="replace"]', touch)
        ck(f'{tag} repair chosen: next = the repair button', label(pg).startswith('Do the repair'), label(pg))
        nxt(pg, touch); pg.wait_for_selector('#ov-comeback:not(.hidden)'); pg.wait_for_timeout(300)
        ck(f'{tag} comeback: next = "Back to testing"', label(pg) == 'Back to testing', label(pg))
        tap(pg, '#cb-ok', touch); pg.wait_for_timeout(300)
        ck(f'{tag} after closing the comeback card, still "Back to testing" (no dead end)', label(pg) == 'Back to testing', label(pg))
        nxt(pg, touch)
        ck(f'{tag} Back to testing opens the meter, Diagnose current', pg.evaluate("window.__sim.state.tool") == 'meter' and now(pg) == 'diagnose', now(pg))
        # right repair
        fx = rv['fix'][0]
        tap(pg, '#t-repair', touch); tap(pg, '.cat[data-cat="fuse"]', touch); pg.fill('#r-search', fx['target']); tap(pg, f'#r-list .ck[data-id="{fx["target"]}"]', touch); tap(pg, f'#r-acts .chip[data-act="{fx["action"]}"]', touch)
        nxt(pg, touch)
        s = steps(pg); ck(f'{tag} right repair: Repair + Verify fix done', s['repair'] == 'done' and s['fix'] in ('done', 'now'), s)
        pg.wait_for_selector('#ov-win:not(.hidden)'); pg.wait_for_timeout(500)
        s = steps(pg); ck(f'{tag} payout: Payout is current, next = "Next customer"', s['payout'] == 'now' and s['fix'] == 'done' and label(pg) == 'Next customer', (s, label(pg)))
        ro0 = pg.evaluate("window.__sim.job.ro")
        tap(pg, '#w-next', touch); pg.wait_for_timeout(600); hide_ovs(pg)
        ck(f'{tag} next customer: new job, tracker back to Verify', pg.evaluate("window.__sim.job.ro") != ro0 and now(pg) == 'verify', now(pg))
        # de-bubble: crisp radii
        rad = pg.evaluate("""(()=>{const m={}; ['.btn','#b-ask','.panel:not(.hidden)','#ticket','.keybar','#tray .tool','#bubble','#gx-next','#b-verify','.hud-help'].forEach(s=>{const e=document.querySelector(s); if(e){const v=getComputedStyle(e).borderTopRightRadius; m[s]=parseFloat(v);} }); return m;})()""")
        ck(f'{tag} de-bubbled: control radii <= 6 px', all(v <= 6 for v in rad.values()), rad)
        tap(pg, '#t-meter', touch); pg.wait_for_timeout(300)
        chip = pg.evaluate("(()=>{const e=document.querySelector('#m-sys .chip, .chip'); return e?parseFloat(getComputedStyle(e).borderTopRightRadius):0;})()")
        ck(f'{tag} chips are square-ish (<= 4 px)', chip <= 4, chip)
        ck(f'{tag} tap targets >= 44 px', not pg.evaluate(SMALL), pg.evaluate(SMALL))
        ck(f'{tag} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= w)
        if not touch:
            pg.keyboard.press('3'); pg.wait_for_timeout(250)
            ck(f'{tag} hotbar key 3 = Power Probe, key 1 = Multimeter', pg.evaluate("window.__sim.state.tool") == 'pprobe' and (pg.keyboard.press('1') or True) and pg.evaluate("window.__sim.state.tool") == 'meter')
            ck(f'{tag} hotbar shows key numbers', pg.is_visible('#t-meter .gx-key') and pg.inner_text('#t-repair .gx-key') == '5')
            pg.fill('#m-search', '2'); pg.wait_for_timeout(150)
            ck(f'{tag} typing a digit in search does not switch tools', pg.evaluate("window.__sim.state.tool") == 'meter')
            pg.click('#b-help'); pg.wait_for_timeout(200); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
            ck(f'{tag} Escape closes quick help', not pg.is_visible('#qh'))
        ctx.close()
    br.close()
srv.terminate()
ck('0 console errors', not errs, errs[:5])
n = sum(1 for r in res if r[1]); print(f'COUNT: {n} pass of {len(res)}')
sys.exit(0 if n == len(res) else 1)
