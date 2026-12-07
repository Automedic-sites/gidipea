"""Gidipea: HD-TOOLS-01 checks (2026-12-05). Runs its own static server on port 8817. Usage: python3 tests/test_hdtools.py
HD tool art (hd-tools.css + hd-tools.js + img/hd/tools/): on with the car's HD art (html[data-hdt="1"]); the meter housing, knob,
jacks and probes, the scan tool housing, the power probe and the tray icons use the art; every reading stays HTML text on top
(meter LCD, scan tool codes); dial buttons, leads, scan keys and tray buttons stay >= 44 px; the HD toggle off (or save-data, or
failed images) gives the vector tools back; each tool says "Illustrative"; no gold outside the scan tool; sprite budget.
At 375x812, 820x1180, 1180x820, 1440x900: the tool panel fits the viewport width, the illustrative tag covers no button,
0 console errors."""
import subprocess, sys, time, os, glob
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8817; B = f'http://localhost:{PORT}/'
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []; errs = []
def ck(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('PASS ' if ok else 'FAIL ') + name + (('  ' + str(info)) if info and not ok else ''))
def bg(pg, sel, pseudo=None):
    ps = repr(pseudo) if pseudo else 'null'
    return pg.evaluate(f"(()=>{{const e=document.querySelector({sel!r}); if(!e) return 'missing'; const c=getComputedStyle(e,{ps}); return c.backgroundImage + ' | ' + c.borderImageSource;}})()")
def tap(pg, sel, touch):
    l = pg.locator(sel).first; l.scroll_into_view_if_needed(); (l.tap() if touch else l.click())
MIN_TAP = "(sel)=>[...document.querySelectorAll(sel)].filter(b=>b.offsetParent).every(b=>{const r=b.getBoundingClientRect(); return r.width>=44 && r.height>=44;})"
NO_COVER = """()=>{const out=[]; document.querySelectorAll('.hdt-ill').forEach(t=>{ if(!t.offsetParent) return; const r=t.getBoundingClientRect();
  document.querySelectorAll('button').forEach(b=>{ if(!b.offsetParent) return; const q=b.getBoundingClientRect();
    if(r.left<q.right-1 && r.right>q.left+1 && r.top<q.bottom-1 && r.bottom>q.top+1) {
      // THEMES-01 (2026-12-06): only a tag that is really on top counts (a tag scrolled under the sticky HUD is covered BY the HUD)
      const x=(Math.max(r.left,q.left)+Math.min(r.right,q.right))/2, y=(Math.max(r.top,q.top)+Math.min(r.bottom,q.bottom))/2, e=document.elementFromPoint(x,y);
      if(!e || t.contains(e) || !b.contains(e)) out.push(b.id||b.className); } }); }); return out;}"""
# static: sprite budget, no gold in the meter / probe / tray rules, every sprite referenced exists
spr = glob.glob(os.path.join(PUB, 'sim-preview/img/hd/tools/*.webp')); tot = sum(os.path.getsize(f) for f in spr)
ck('tool sprites present (14) and total < 250 KB', len(spr) == 14 and tot < 250_000, (len(spr), tot))
css = open(os.path.join(PUB, 'sim-preview/hd-tools.css')).read()
gold_lines = [l for l in css.splitlines() if ('#F0DA98' in l or '#C9A45C' in l or '#E3C77A' in l or 'gold' in l.lower()) and 'scan' not in l.lower() and not l.startswith('/*') and 'Gold stays' not in l]
ck('gold only in scan tool rules', not gold_lines, gold_lines)
import re
refs = set(re.findall(r'img/hd/tools/([\w-]+\.webp)', css + open(os.path.join(PUB, 'sim-preview/hd-tools.js')).read()))
ck('every referenced sprite exists', all(os.path.exists(os.path.join(PUB, 'sim-preview/img/hd/tools', r)) for r in refs) and len(refs) >= 13, sorted(refs))
idx = open(os.path.join(PUB, 'sim-preview/index.html')).read()
ck('index.html links hd-tools.css after hd.css and hd-tools.js after gameux.js', idx.find('hd-tools.css') > idx.find('hd.css') > 0 and idx.find('hd-tools.js') > idx.find('gameux.js') > 0)
VPS = [('phone', 375, 812, True), ('tabletP', 820, 1180, True), ('tabletL', 1180, 820, True), ('desk', 1440, 900, False)]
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
        pg.evaluate("window.__sim.startJob('GDP-I4P-FWD-AT','F-STR-BPLUS-HR-01',7,'apprentice')"); pg.wait_for_selector('#scr-job:not(.hidden)')
        pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))")
        pg.wait_for_function("document.documentElement.dataset.hdt==='1'", timeout=8000)
        ck(f'{tag} HD tool art on with the car HD art', pg.evaluate("GDPHdTools.on() && GDPCarStage.hd()"))
        # TOOL-SHAPE-01 (2026-12-06, founder): the tray shows each tool's silhouette (vector, reads at 36-42 px even for thin tools) instead of a
        # square photo tile; the photo rules stay in hd-tools.css and the old svg stays in the DOM
        ck(f'{tag} tray icons are the tool silhouettes (old svg kept in the DOM)', pg.evaluate("[...document.querySelectorAll('#tray .tool')].every(t => !!t.querySelector('.tic .ts-ico') && getComputedStyle(t.querySelector('.tic')).backgroundImage === 'none')") and pg.evaluate("document.querySelectorAll('#tray .tic svg:not(.ts-ico)').length") >= 5)
        ck(f'{tag} tray buttons >= 44 px', pg.evaluate(MIN_TAP, '#tray .tool'))
        tap(pg, '#t-meter', touch); pg.wait_for_timeout(300); tap(pg, '#m-list button', touch); pg.wait_for_timeout(900)
        ck(f'{tag} meter housing + jacks + probes use the art', 'meter-frame' in bg(pg, '#dmm') and 'jack-v' in bg(pg, '.jack.red', '::before') and 'probe-red' in bg(pg, '.lead.red i'))
        ck(f'{tag} photo knob sits inside the rotating knob group (vector knob hidden)', pg.evaluate("!!document.querySelector('#knob-rot > image.k-hd') && getComputedStyle(document.querySelector('#knob-rot .k-cap')).visibility==='hidden'"))
        lcd = pg.evaluate("document.getElementById('lcd-v').textContent.trim()+' '+document.getElementById('lcd-u').textContent.trim()")
        ck(f'{tag} LCD reading is live HTML text on top ({lcd})', lcd.startswith('12.') and pg.evaluate("getComputedStyle(document.getElementById('lcd')).visibility==='visible'"))
        ck(f'{tag} dial / leads / mute >= 44 px', pg.evaluate(MIN_TAP, '#dial-host button, .pb-leads .lead, #dmm-mute'))
        ck(f'{tag} meter fits the viewport width', pg.evaluate("document.getElementById('dmm').getBoundingClientRect().right <= innerWidth + 1"))
        ck(f'{tag} meter says illustrative, covers no button', pg.evaluate("(document.querySelector('#dmm > .hdt-ill')||{}).textContent||''").lower().startswith('illustrative') and not pg.evaluate(NO_COVER))
        tap(pg, '#t-scan', touch); pg.wait_for_timeout(300); tap(pg, '#b-scan', touch); pg.wait_for_timeout(3200)
        ck(f'{tag} scan tool housing uses the art; codes are HTML text', 'scan-frame' in bg(pg, '#scantool') and 'P0562' in (pg.text_content('#st-body') or ''))
        ck(f'{tag} scan keys and tabs >= 44 px; fits width; no tag over a button', pg.evaluate(MIN_TAP, '#scantool .st-key, #scantool .st-tab') and pg.evaluate("document.getElementById('scantool').getBoundingClientRect().right <= innerWidth + 1") and not pg.evaluate(NO_COVER))
        tap(pg, '#t-pprobe', touch); pg.wait_for_timeout(400)
        ck(f'{tag} power probe photo shown; Power / Ground buttons >= 44 px', 'pprobe.webp' in bg(pg, '.pp-tool') and pg.evaluate(MIN_TAP, '#pp button') and not pg.evaluate(NO_COVER))
        # HD toggle off -> vector tools back (and the car), on again -> art back
        pg.evaluate('window.scrollTo(0,0)'); tap(pg, '#cs-hdt', touch); pg.wait_for_timeout(300)
        ck(f'{tag} HD off: vector tools back', pg.evaluate("!GDPHdTools.on() && !GDPCarStage.hd()") and 'pprobe.webp' not in bg(pg, '.pp-tool') and 'tray-' not in bg(pg, '#tray .tool[data-tool="meter"] .tic'))
        tap(pg, '#cs-hdt', touch); pg.wait_for_timeout(300)
        ck(f'{tag} HD on again: art back', pg.evaluate("GDPHdTools.on()"))
        ck(f'{tag} no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
        ctx.close()
    # save-data: vector tools; failed images: vector tools
    ctx = br.new_context(viewport={'width': 820, 'height': 1180}, has_touch=True, is_mobile=True); pg = ctx.new_page()
    pg.add_init_script("Object.defineProperty(navigator,'connection',{get:()=>({saveData:true})})")
    pg.goto(B + 'sim-preview/'); pg.wait_for_timeout(2000)
    ck('save-data: tool art stays off (vector tools)', pg.evaluate("document.documentElement.dataset.hdt||''") == '')
    ctx.close()
    ctx = br.new_context(viewport={'width': 820, 'height': 1180}, has_touch=True, is_mobile=True); pg = ctx.new_page()
    pg.route('**/img/hd/tools/**', lambda r: r.abort())
    pg.goto(B + 'sim-preview/'); pg.wait_for_timeout(2000)
    ck('tool images fail: vector tools', pg.evaluate("document.documentElement.dataset.hdt||''") == '')
    ctx.close(); br.close()
srv.terminate()
ck('0 console errors', not errs, errs[:5])
n = sum(1 for r in res if r[1]); print(f'\n{n}/{len(res)} passed'); sys.exit(0 if n == len(res) else 1)
