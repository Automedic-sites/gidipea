# TOOL-SHAPE-01 + TOOL-NAMES-01 tests (2026-12-06).
# TOOL-SHAPE-01: every tool has its real silhouette (clip path around the art + shaped shadow on a wrapper), not a rectangle;
# readings / keys / buttons stay live HTML inside the outline and are not clipped (hit-tested at their corners) at 4 sizes;
# the tool bar shows silhouettes (no square tiles), gold only on the scan tool; tap targets >= 44 / 46 px; nothing removed.
# TOOL-NAMES-01: each tool shows its invented Gidipea name + model on its label and in the tool bar tooltip; no trademarked
# brand name appears in user-facing text: (a) static scan of the site's HTML / JS strings and lesson text (comments, the synced
# fault engine and the data files are excluded; the engine / data text is checked at runtime instead), (b) runtime scan of
# everything visible (text + title / aria-label / alt / placeholder) across the Shop Bay's tools, the fuse box, an unsafe probe
# warning, and lesson pages. Own static server on port 8837. Usage: python3 tests/test_toolshape.py  (prints COUNT; exits 1 on FAIL)
import subprocess, sys, time, os, re, json, glob
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8837
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, info)
# brand names that must not reach players ("Launch" only as the scan tool brand forms, it is a common word)
BRAND = re.compile(r'power[\s-]?probe|\bFluke\b|Snap-?on|\bAutel\b|\bMatco\b|Mac Tools|\bKlein\b|\bInnova\b|Blue-?Point|\bMilwaukee\b|\bOTC\b|\bBosch\b|\bTopdon\b|\bThinkcar\b|Launch X-?431|Launch Tech|\bHELLA\b|\bDenso\b|\bDelphi\b|Pico[sS]cope|\bPico\b|\bFoxwell\b|\bMidtronics\b', re.I)
BRAND_CS = re.compile(r'\b[Pp]ower[\s-][Pp]robe|POWER PROBE|Fluke|Snap-?[oO]n|Autel|Matco|Mac Tools|Klein|Innova|Blue-?Point|Milwaukee|\bOTC\b|Bosch|Topdon|TOPDON|Thinkcar|Launch X-?431|Launch Tech|HELLA|Hella\b|Denso|DENSO|Delphi|Pico[sS]cope|\bPico\b|Foxwell|Midtronics')

# ---------------- (a) static scan of user-facing source strings
SKIP = {'gdp-fault-engine.js', 'brand-filter.js', 'chart.js', 'datalabels.js'}
def strip_js(s):
    s = re.sub(r'/\*.*?\*/', '', s, flags=re.S)
    return '\n'.join(l for l in s.split('\n') if not l.lstrip().startswith('//'))
hits = []
for f in sorted(glob.glob(os.path.join(PUB, '**', '*.js'), recursive=True) + glob.glob(os.path.join(PUB, '**', '*.html'), recursive=True)):
    b = os.path.basename(f)
    if b in SKIP or '/data/' in f.replace(os.sep, '/') or b == 'gidipea-lessons.js': continue
    s = open(f, encoding='utf-8', errors='replace').read()
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S) if f.endswith('.html') else s
    s = re.sub(r'<script\b[^>]*>(.*?)</script>', lambda m: strip_js(m.group(1)), s, flags=re.S) if f.endswith('.html') else strip_js(s)
    s = re.sub(r'https?://[^\s"\'<>)]+', '', s)  # source URLs are citations, not text
    for m in BRAND_CS.finditer(s): hits.append(f'{os.path.relpath(f, PUB)}: {s[max(0, m.start() - 40):m.end() + 30]!r}')
ck(f'static: no brand names in the site\'s HTML / JS strings ({len(hits)} found)', not hits, hits[:8])
# lessons: every text field except the third-party YouTube video titles (kept verbatim, as published by their channel)
lt = open(os.path.join(PUB, 'gidipea-lessons.js'), encoding='utf-8').read(); lhits = []
for m in re.finditer(r'window\.GDP_LESSONS\["([^"]+)"\]\s*=\s*(\{.*?\});\s*$', lt, flags=re.M):
    d = json.loads(m.group(2)); d['videos'] = [{k: v for k, v in x.items() if k != 'title'} for x in d.get('videos', [])]  # titles verbatim
    def walk(o, p):
        if isinstance(o, str):
            o2 = re.sub(r'https?://\S+', '', o)
            if BRAND_CS.search(o2): lhits.append(f'{m.group(1)}{p}: {o2[:90]}')
        elif isinstance(o, dict): [walk(v, p + '.' + k) for k, v in o.items()]
        elif isinstance(o, list): [walk(v, p + f'[{i}]') for i, v in enumerate(o)]
    walk(d, '')
ck(f'static: no brand names in lesson text ({len(lhits)} found)', not lhits, lhits[:6])

srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/'
VIDEO_TITLES = ['Picoscope Basics Part 1 (scale, time base and trigger settings)']  # third-party video title, verbatim (no YouTube changes rule)
SCAN_JS = """(() => { const out = []; const re = new RegExp(%s, 'i'); const ok = %s;
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) { const p = n.parentElement; if (!p || /SCRIPT|STYLE/.test(p.tagName)) continue; if (re.test(n.nodeValue) && !ok.includes(n.nodeValue.trim())) out.push(n.nodeValue.trim().slice(0, 90)); }
  document.querySelectorAll('[title],[aria-label],[alt],[placeholder]').forEach(e => ['title','aria-label','alt','placeholder'].forEach(a => { const v = e.getAttribute(a); if (v && re.test(v) && !ok.includes(v.trim())) out.push(a + ': ' + v.slice(0, 90)); }));
  return out; })()""" % (json.dumps(BRAND.pattern), json.dumps(VIDEO_TITLES))
def hit_ok(pg, sel):
    """every matching element is really there at its corners (not clipped away by the tool outline, not covered)"""
    return pg.evaluate("""(sel) => { const bad = []; document.querySelectorAll(sel).forEach(e => { if (e.offsetParent === null) return; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
        const ins = Math.min(r.width, r.height) * .3; const pts = [[r.left + ins, r.top + ins], [r.right - ins, r.top + ins], [r.left + ins, r.bottom - ins], [r.right - ins, r.bottom - ins], [r.left + r.width / 2, r.top + r.height / 2]];
        for (const [x, y] of pts) { if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue; const hs = document.elementsFromPoint(x, y); if (!hs.some(h => h === e || e.contains(h))) { bad.push((e.id || e.className || e.tagName) + '@' + Math.round(x) + ',' + Math.round(y) + '->' + (hs[0] ? (hs[0].id || hs[0].className || hs[0].tagName) : 'none')); break; } } }); return bad; }""", sel)
VPS = [('phone', 375, 812, True), ('ipad', 820, 1180, True), ('ipadL', 1180, 820, True), ('desktop', 1440, 900, False)]
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for tag, w, h, touch in VPS:
            ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=touch, is_mobile=touch)
            pg = ctx.new_page(); pg.set_default_timeout(10000)
            pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and '407' not in m.text else None)
            pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
            pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))
            tap = (lambda sel: (pg.locator(sel).first.tap(), pg.wait_for_timeout(300))) if touch else (lambda sel: (pg.locator(sel).first.click(), pg.wait_for_timeout(300)))
            pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1');sessionStorage.removeItem('gdp-sf');sessionStorage.removeItem('gdp-cc')")
            pg.evaluate("window.__sim.startJob('GDP-I4P-FWD-AT','F-STR-BPLUS-HR-01',7,'apprentice')"); pg.wait_for_selector('#scr-job:not(.hidden)')
            pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(500)
            pg.wait_for_function("document.documentElement.dataset.hdt==='1'", timeout=8000)
            # ---- tool bar
            tb = pg.evaluate("[...document.querySelectorAll('#tray .tool')].map(t=>{const r=t.getBoundingClientRect(),c=t.querySelector('.tic');return {k:t.dataset.tool,ico:!!c.querySelector('.ts-ico'),bg:getComputedStyle(c).backgroundImage+' '+getComputedStyle(c).backgroundColor,w:r.width,h:r.height,title:t.title,old:!!c.querySelector('svg:not(.ts-ico)')}})")
            ck(f'{tag} tool bar: a silhouette per tool, no square tile, old icon kept in the DOM', all(t['ico'] and t['bg'].startswith('none') and 'rgba(0, 0, 0, 0)' in t['bg'] and t['old'] for t in tb), tb)
            ck(f'{tag} tool bar buttons >= 44 px tall', all(t['h'] >= 44 and t['w'] >= 44 for t in tb), [(t['k'], t['w'], t['h']) for t in tb])
            want = {'meter': 'Gidipea Pulse DV-7', 'scan': 'Gidipea GildScan GS-9', 'pprobe': 'Gidipea TipRunner CP-4', 'diagram': 'Gidipea LoomMap WD-3', 'repair': 'Gidipea WrenchHive RK-2'}
            ck(f'{tag} tool bar tooltips carry the Gidipea names', all(want[t['k']] in t['title'] for t in tb), [t['title'] for t in tb])
            ck(f'{tag} the probe is called "Circuit Probe" in the tool bar', 'Circuit Probe' in pg.inner_text('#t-pprobe'))
            fills = pg.evaluate("Object.fromEntries([...document.querySelectorAll('#tray .tool')].map(t=>[t.dataset.tool,getComputedStyle(t.querySelector('.ts-ico .ts-b')).fill]))")
            ck(f'{tag} gold only on the scan tool silhouette', fills['scan'] == 'rgb(227, 199, 122)' and all(fills[k] != fills['scan'] for k in fills if k != 'scan'), fills)
            ck(f'{tag} clip paths defined (meter holster, scan handheld)', pg.evaluate("!!document.querySelector('#ts-defs clipPath#ts-clip-meter') && !!document.querySelector('#ts-defs clipPath#ts-clip-scan')"))
            # ---- multimeter
            tap('#t-meter'); tap('#m-list button'); pg.wait_for_timeout(800)
            m = pg.evaluate("""(()=>{const d=document.getElementById('dmm'),s=d.parentElement,cs=getComputedStyle(d),ss=getComputedStyle(s),r=d.getBoundingClientRect(),l=document.getElementById('lcd').getBoundingClientRect();
                return {shell:s.classList.contains('ts-shell')&&s.dataset.shape,clip:cs.clipPath,sh:ss.filter,leads:!!s.querySelector('.ts-leads path.ts-lead-r'),brand:document.querySelector('#dmm .dmm-brand').textContent,
                  lcdIn:l.left>=r.left&&l.right<=r.right&&l.top>=r.top&&l.bottom<=r.bottom,lcdC:Math.abs((l.left+l.right)/2-(r.left+r.right)/2)/r.width,v:document.getElementById('lcd-v').textContent.trim()}})()""")
            ck(f'{tag} meter: holster outline (clip) + shaped shadow on the wrapper + probe leads', m['shell'] == 'meter' and 'ts-clip-meter' in m['clip'] and 'drop-shadow' in m['sh'] and m['leads'], m)
            ck(f'{tag} meter label: Gidipea Pulse DV-7', 'PULSE DV-7' in m['brand'] and 'GIDIPEA' in m['brand'], m['brand'])
            ck(f'{tag} meter LCD reading live, inside the outline and centred ({m["v"]}, off-centre {m["lcdC"]:.2f})', m['lcdIn'] and m['lcdC'] < .08 and m['v'].startswith('12.'), m)
            pg.evaluate("document.getElementById('dmm').scrollIntoView({block:'center'})"); pg.wait_for_timeout(250); pg.evaluate("document.querySelectorAll('.ro').forEach(r=>r.style.visibility='hidden')")
            bad = hit_ok(pg, '#dmm .lcd, #dial-host button, #dmm-mute, #dmm .jack')
            ck(f'{tag} meter LCD, dial buttons, mute and jacks not clipped by the outline', not bad, bad[:4])
            pg.evaluate("document.querySelectorAll('.ro').forEach(r=>r.style.visibility='')")
            # ---- scan tool
            tap('#t-scan'); tap('#b-scan'); pg.wait_for_timeout(3200)
            s = pg.evaluate("""(()=>{const d=document.getElementById('scantool'),s=d.parentElement,r=d.getBoundingClientRect(),sc=document.querySelector('#scantool .st-screen')||document.getElementById('st-body'),q=sc.getBoundingClientRect(),gl=s.querySelector('.ts-grip.l').getBoundingClientRect(),gr=s.querySelector('.ts-grip.r').getBoundingClientRect(),pt=s.querySelector('.ts-port').getBoundingClientRect();
                return {shell:s.dataset.shape,clip:getComputedStyle(d).clipPath,sh:getComputedStyle(s).filter,gripL:gl.right>r.left&&gl.left<r.left,gripR:gr.left<r.right&&gr.right>r.right,port:pt.bottom<=r.top+4&&pt.width>=30,
                  model:document.querySelector('#scantool .st-model').textContent,scrC:Math.abs((q.left+q.right)/2-(r.left+r.right)/2)/r.width,scrTop:(q.top-r.top)/r.height,code:document.getElementById('st-body').textContent}})()""")
            ck(f'{tag} scan tool: handheld outline + molded side grips + cable port on top + shaped shadow', s['shell'] == 'scan' and 'ts-clip-scan' in s['clip'] and s['gripL'] and s['gripR'] and s['port'] and 'drop-shadow' in s['sh'], s)
            ck(f'{tag} scan label: Gidipea GildScan GS-9 (gold trim kept)', 'GILDSCAN GS-9' in s['model'] and 'GIDIPEA' in s['model'], s['model'])
            ck(f'{tag} scan screen up top, centred, codes live ({s["scrC"]:.2f} off-centre)', s['scrC'] < .08 and s['scrTop'] < .5 and 'P0562' in s['code'], s)
            pg.evaluate("document.getElementById('scantool').scrollIntoView({block:'center'})"); pg.wait_for_timeout(250); pg.evaluate("document.querySelectorAll('.ro').forEach(r=>r.style.visibility='hidden')")
            bad = hit_ok(pg, '#scantool .st-key, #scantool .st-tab')
            ck(f'{tag} scan keys and tabs not clipped by the outline', not bad, bad[:4])
            pg.evaluate("document.querySelectorAll('.ro').forEach(r=>r.style.visibility='')")
            ks = pg.evaluate("[...document.querySelectorAll('#scantool .st-key')].map(b=>{const r=b.getBoundingClientRect();return Math.min(r.width,r.height)})")
            ck(f'{tag} scan keys >= 44 px', ks and min(ks) >= 44, ks)
            # ---- circuit probe
            tap('#t-pprobe'); pg.wait_for_timeout(400)
            pp = pg.evaluate("(()=>{const t=document.querySelector('.pp-tool');return {name:(t.querySelector('.ts-name')||{}).textContent||'',bg:getComputedStyle(t).backgroundImage,body:getComputedStyle(t.querySelector('.pp-body')).clipPath,vis:getComputedStyle(t.querySelector('.ts-name')).visibility}})()")
            ck(f'{tag} circuit probe: wand (photo / tapered body), name plate Gidipea TipRunner CP-4', 'pprobe.webp' in pp['bg'] and 'polygon' in pp['body'] and 'TipRunner CP-4' in pp['name'] and pp['vis'] == 'visible', pp)
            ck(f'{tag} circuit probe panel named "Circuit Probe"', pg.get_attribute('#p-pprobe', 'aria-label') == 'Circuit Probe')
            # unsafe use: the engine's warning text reaches the screen without a brand name
            pg.evaluate("window.__sim.showPart('BAT')"); pg.wait_for_timeout(200)
            # ---- fuse box: test light (GlowPick) mode
            fb = pg.locator('#pp .fx, #pp button').filter(has_text='Fuse boxes')
            if fb.count(): fb.first.tap() if touch else fb.first.click(); pg.wait_for_timeout(500)
            if pg.evaluate("!!document.querySelector('#fbx-modes button[data-mode=\"light\"]')"):
                lt_ = pg.evaluate("(()=>{const b=document.querySelector('#fbx-modes button[data-mode=\"light\"]');const r=b.getBoundingClientRect();return {t:b.title,ico:!!b.querySelector('.ts-mini [data-ts],svg.ts-mini'),h:r.height,txt:b.textContent}})()")
                ck(f'{tag} fuse box test light: pick-style silhouette + Gidipea GlowPick TL-1', 'GlowPick TL-1' in lt_['t'] and lt_['ico'] and lt_['h'] >= 46, lt_)
                runtime = pg.evaluate(SCAN_JS); ck(f'{tag} fuse box open: no brand names on screen', not runtime, runtime[:5])
                pg.keyboard.press('Escape'); pg.evaluate("window.GDPFuseBox && window.GDPFuseBox.close()"); pg.wait_for_timeout(300)
            else: ck(f'{tag} fuse box opened from the circuit probe', False)
            # ---- wiring + repair name plates
            tap('#t-diagram'); pg.wait_for_timeout(400)
            ck(f'{tag} wiring manual plate: Gidipea LoomMap WD-3', 'LoomMap WD-3' in pg.text_content('#p-diagram .ts-plate'))
            tap('#t-repair'); pg.wait_for_timeout(300)
            ck(f'{tag} repair kit plate: Gidipea WrenchHive RK-2', 'WrenchHive RK-2' in pg.text_content('#p-repair .ts-plate'))
            runtime = pg.evaluate(SCAN_JS); ck(f'{tag} job screen (all tools visited): no brand names on screen', not runtime, runtime[:5])
            ck(f'{tag} display filter covers Pico mentions but keeps the allow-listed YouTube title verbatim', pg.evaluate("GDPBrand.clean('Pico Automotive Diagnostics')") == "a scope maker's channel" and pg.evaluate("GDPBrand.clean('Picoscope Basics Part 1 (scale, time base and trigger settings)')") == 'Picoscope Basics Part 1 (scale, time base and trigger settings)')
            ck(f'{tag} display filter rewrites engine / data text (unit check)', pg.evaluate("GDPBrand.clean('Never touch the high-voltage system with a Power Probe.')") == 'Never touch the high-voltage system with a Circuit Probe.' and not pg.evaluate("GDPBrand.test(GDPBrand.clean('healthy band = Fluke (S1); a Bosch-based GM ECM'))"))
            ck(f'{tag} "Illustrative tool art" note kept', pg.evaluate("[...document.querySelectorAll('.hdt-ill')].filter(e=>/illustrative/i.test(e.textContent)).length") >= 2)
            ck(f'{tag} no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
            # ---- lesson pages (brand-free text after TOOL-NAMES-01)
            if tag == 'ipad':
                for lid in ['GDP-ELEC-103', 'GDP-ELEC-104', 'GDP-ELEC-105', 'GDP-DIAG-103']:
                    pg.goto(B + '#lesson/' + lid); pg.wait_for_timeout(1200)
                    runtime = pg.evaluate(SCAN_JS); ck(f'{tag} lesson {lid}: no brand names on screen', not runtime, runtime[:4])
            ctx.close()
        br.close()
finally:
    srv.terminate()
ck('0 console errors', not errs, errs[:6])
print(f'COUNT {P}/{P + F}')
sys.exit(1 if F else 0)
