# WIRING-TRACE-01 tests (2026-12-07). Own static server on port 8861. Usage: python3 tests/test_wiring.py (prints COUNT; exits 1 on FAIL)
# Founder bug: "in wiring diagrams when I tap a wire it doesn't light the whole circuit." These checks:
#  1. nets: an independent union-find over the car data (Python, straight from public/sim-preview/data/gidipea-car.json) agrees with
#     the nets wiring-trace.js builds from the engine model, for every circuit of every build;
#  2. EVERY wire on EVERY sheet of all 3 builds (incl. the fault-variant sheets): a tap lights exactly the elements of its computed
#     net (same set as from the car data) and nothing else; the tapped wire is marked; every drawn junction riser / ground symbol /
#     inline chevron next to a lit wire is lit; end pins in the net are lit; nothing outside the net is lit;
#  3. quick view: same rule; 4. zoom 0.5 / fit / 2 / 3 and panned: a real tap (mouse and touch) at the wire's spot on screen lights it;
#  5. second tap = full path (dashed extras through relays / fuses / loads, never a module), third tap = off; Full path button;
#     tap empty space clears; Clear button >= 46 px; 6. keyboard: tab stop per circuit, Enter traces, Escape clears;
#  7. themes 1/2/3: lit stroke is thicker and glows (not colour only), others dim; reduced motion = no transition; 0 console errors.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8861
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1
    else: F += 1; print('FAIL', name, str(info)[:600])

CAR = json.load(open(os.path.join(PUB, 'sim-preview', 'data', 'gidipea-car.json')))
IDX = json.load(open(os.path.join(PUB, 'sim-preview', 'svg', 'index.json')))
FUSES = {f['id'] for f in CAR['fuses']}
def py_nets(present):
    """Independent net build from the raw car data: union-find over segment nodes (CAN splice packs per circuit, fuse load / line side)."""
    p = {}
    def find(x):
        p.setdefault(x, x)
        while p[x] != x: p[x] = p[p[x]]; x = p[x]
        return x
    def key(n, cid, frm):
        if n.startswith('SP') and n[2:3].isdigit(): return n + '#' + cid
        if n in FUSES: return n + (':out' if frm else ':in')
        return n
    for c in CAR['circuits']:
        if c['id'] not in present: continue
        for s in c['segments']:
            if (s['seg']) not in present[c['id']]: continue
            a, b = key(s['from'], c['id'], True), key(s['to'], c['id'], False)
            ra, rb, rc = find(a), find(b), find('c:' + c['id'])
            p[ra] = rb; p[find(rc)] = find(b)
    out = {}
    for cid in present:
        out.setdefault(find('c:' + cid), set()).add(cid)
    return {cid: frozenset(out[find('c:' + cid)]) for cid in present}

# in-page: tap every wire of the loaded sheet, compare with the expected net from the engine segments (independent of wiring-trace.js)
SWEEP = r"""(box)=>{ box=document.getElementById(box); const svg=box.querySelector('svg'); const cfg=svg.getAttribute('data-config');
  const cm=window.__sim.engine().cm(cfg), E=window.__sim.engine(); const p={}; const find=x=>{ if(!(x in p)) p[x]=x; while(p[x]!==x){p[x]=p[p[x]];x=p[x];} return x; };
  const key=(n,c,f)=>/^SP\d/.test(n)?n+'#'+c:(E.fuses[n]?n+(f?':out':':in'):n);
  cm.segments.forEach(s=>{ const a=key(s.rawFrom,s.circuit,true), b=key(s.rawTo,s.circuit,false); p[find(a)]=find(b); p[find('c:'+s.circuit)]=find(b); });
  const netOf=c=>{ if(!cm.segments.some(s=>s.circuit===c)) return [c]; const r=find('c:'+c), o=[]; cm.segments.forEach(s=>{ if(find('c:'+s.circuit)===r && !o.includes(s.circuit)) o.push(s.circuit); }); return o; };
  const nodesOf=cs=>{ const r=new Set(cs.map(c=>find('c:'+c))), o=new Set(); cm.segments.forEach(s=>{ if(r.has(find('c:'+s.circuit))){ o.add(s.rawFrom); o.add(s.rawTo);} }); return o; };
  const cs=e=>(e.getAttribute('data-circuit')||'').split(/\s+/).filter(Boolean);
  const els=[...svg.querySelectorAll('[data-circuit]:not(.wire-hit)')]; const seen=new Set(); const bad=[]; let taps=0, joins=0, pinsLit=0;
  for(const el of els){ const k=cs(el).join(' '); if(seen.has(k)) continue; seen.add(k);
    window.GDPWiring.clear(box);
    const hit=el.previousElementSibling && el.previousElementSibling.classList.contains('wire-hit') ? el.previousElementSibling : el;
    hit.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})); taps++;
    const want=new Set(); cs(el).forEach(c=>netOf(c).forEach(x=>want.add(x)));
    const nodes=nodesOf([...want]);
    for(const e of els){ const on=e.classList.contains('wire-hl'), sh=cs(e).some(c=>want.has(c)); if(on!==sh){ bad.push([k,'el',cs(e).join(' '),on,sh]); break; } if(on&&e.classList.contains('wt-join')) joins++; }
    if(!el.classList.contains('wt-tap')) bad.push([k,'tapped wire not marked']);
    if(box.dataset.wtMode!=='net') bad.push([k,'mode',box.dataset.wtMode]);
    for(const r of svg.querySelectorAll('rect[data-pin]')){ const on=r.classList.contains('wt-pin'), sh=nodes.has(r.getAttribute('data-pin')); if(on!==sh){ bad.push([k,'pin',r.getAttribute('data-pin'),on,sh]); break; } if(on) pinsLit++; }
    if(svg.querySelector('.wire-hit.wire-hl')) bad.push([k,'hit line lit']);
    if(bad.length>8) break; }
  window.GDPWiring.clear(box);
  // junction pieces: every stroke (outside parts) whose end or corner sits on a wire got tagged; checked by geometry (isPointInStroke), not by wiring-trace.js
  const INSIDE='g[data-relay],g[data-fuse],g[data-component],g[data-module],g.tp,g.pen-layer,g.wt-skip';
  const wiresG=[...svg.querySelectorAll('path[data-circuit]:not(.wire-hit):not(.wt-join), line[data-circuit]:not(.wire-hit):not(.wt-join)')];
  const ptsOf=e=>e.tagName==='line'?[[+e.getAttribute('x1'),+e.getAttribute('y1')],[+e.getAttribute('x2'),+e.getAttribute('y2')]]:(()=>{const o=[];let x=0,y=0;const re=/([MLHV])\s*([-\d.]+)(?:[ ,]+([-\d.]+))?/g;let m;const d=e.getAttribute('d')||'';while((m=re.exec(d))){const c=m[1];if(c==='H')x=+m[2];else if(c==='V')y=+m[2];else{x=+m[2];y=+m[3];}o.push([x,y]);}return o;})();
  const onWire=([x,y])=>wiresG.some(w=>{const sw=w.getAttribute('stroke-width');w.setAttribute('stroke-width','2');const r=w.isPointInStroke(new DOMPoint(x,y));if(sw==null)w.removeAttribute('stroke-width');else w.setAttribute('stroke-width',sw);return r;});
  const missed=[...svg.querySelectorAll('path:not([data-circuit]):not([data-bus]):not([data-wt-feed]), line:not([data-circuit]):not([data-bus]):not([data-wt-feed])')]
    .filter(e=>!e.closest(INSIDE) && e.getAttribute('stroke') && e.getAttribute('stroke')!=='none' && !/transparent/.test(e.getAttribute('stroke')) && ptsOf(e).some(onWire))
    .map(e=>(e.getAttribute('d')||[e.getAttribute('x1'),e.getAttribute('y1')].join(',')).slice(0,40));
  return {taps, bad, joins, pinsLit, n: els.length, tagged: svg.querySelectorAll('.wt-join').length, missed, sheet: svg.getAttribute('data-sheet'), cfg}; }"""

def start(pg, cfg, theme=1):
    pg.goto(B + f'sim-preview/?theme={theme}'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
    fid = pg.evaluate("(c)=>window.__sim.engine().faultsFor(c)[0].id", cfg)
    pg.evaluate("([c,f])=>window.__sim.startJob(c,f,7,'apprentice')", [cfg, fid])
    pg.wait_for_selector('#scr-job:not(.hidden)'); pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(300)
    pg.click('#t-diagram'); pg.wait_for_timeout(600)
def load_file(pg, file):
    """Load one sheet file (plain or fault variant) into the Wiring tool the way sim.js does, then decorate."""
    pg.evaluate("""async (f)=>{ const t=await (await fetch('svg/'+f)).text(); const s=document.getElementById('sheet'); s.innerHTML=t; GDPDiagram.decorate(s, f); }""", file)
    pg.wait_for_timeout(60)
def load_tab(pg, sheet):
    pg.evaluate("(s)=>document.querySelector('#sheet-tabs [data-sheet=\"'+s+'\"]').click()", sheet)
    pg.wait_for_function("(s)=>{const v=document.querySelector('#sheet svg'); return v && v.getAttribute('data-sheet')===s && v.getAttribute('data-wt')==='1';}", arg=sheet)

try:
  with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 900})
    pg = ctx.new_page(); pg.set_default_timeout(15000)
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '407' not in m.text and 'ERR_' not in m.text else None)
    pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
    files_by_cfg = {}
    for f in IDX['files']: files_by_cfg.setdefault(f['config'], []).append(f['file'])
    ck('index has 3 builds with diagrams', len(files_by_cfg) == 3, list(files_by_cfg))
    total_taps = 0; tagged_cfg = {}
    for cfg, files in files_by_cfg.items():
        start(pg, cfg)
        # 1. nets: Python (raw car data) == wiring-trace.js (engine model)
        present = pg.evaluate("(c)=>{const cm=window.__sim.engine().cm(c), o={}; cm.segments.forEach(s=>{(o[s.circuit]=o[s.circuit]||[]).push(s.seg)}); return o;}", cfg)
        mine = pg.evaluate("(c)=>{const M=GDPWiring.model(c), o={}; Object.keys(M.netOf).forEach(k=>{o[k]=M.nets[M.netOf[k]].circuits}); return o;}", cfg)
        pyn = py_nets({k: set(v) for k, v in present.items()})
        diff = [c for c in pyn if frozenset(mine.get(c, [])) != pyn[c]]
        ck(f'{cfg}: nets from the car data (Python) == wiring-trace nets, {len(pyn)} circuits', not diff and len(pyn) > 50, diff[:5])
        multi = sum(1 for c in pyn if len(pyn[c]) > 1)
        ck(f'{cfg}: some nets join several circuit ids (fuse outputs, splices, grounds, battery post)', multi >= 20, multi)
        # 2. every wire on every sheet
        for f in files:
            load_file(pg, f)
            r = pg.evaluate(SWEEP, 'sheet'); total_taps += r['taps']
            ck(f'{f}: every wire ({r["taps"]} distinct) lights exactly its net', not r['bad'], r['bad'][:4])
            ck(f'{f}: every junction piece touching a wire (fuse risers / ground symbols / inline chevrons) is tagged with its circuits ({r["tagged"]})', not r['missed'], r['missed'][:4])
            tagged_cfg[cfg] = tagged_cfg.get(cfg, 0) + r['tagged']
        ck(f'{cfg}: junction pieces were found and tagged on its sheets', tagged_cfg.get(cfg, 0) > 0, tagged_cfg.get(cfg, 0))
    ck(f'swept {total_taps} wire taps across all sheets', total_taps > 300, total_taps)
    # known case from the founder's bug: COL-01 on the I4: F14's load side feeds COL014 + COL024 + STR009 (+ FUE506)
    start(pg, 'GDP-I4P-FWD-AT'); load_tab(pg, 'COL-01')
    k = pg.evaluate("""()=>{ const h=document.querySelector('#sheet .wire-hit[data-circuit="COL014"]'); h.dispatchEvent(new MouseEvent('click',{bubbles:true}));
        const lit=[...document.querySelectorAll('#sheet .wire-hl')].map(e=>e.getAttribute('data-circuit')); return {lit, n: lit.length, bar: document.getElementById('dz-info').innerText,
        junction: !!document.querySelector('#sheet line.wt-join.wire-hl'), dev: [...document.querySelectorAll('#sheet .wt-dev')].map(g=>g.getAttribute('data-fuse')||g.getAttribute('data-relay')||g.getAttribute('data-component')||g.getAttribute('data-module'))}; }""")
    ck('COL-01 tap COL014: COL014 + COL024 + the fuse junction riser light (was 1 segment)', k['n'] >= 3 and any('COL024' in (x or '') for x in k['lit']) and k['junction'], k)
    ck('COL-01 tap COL014: F14 and the relays it feeds are marked as ends', 'F14' in k['dev'] and 'K03' in k['dev'] and 'K04' in k['dev'], k['dev'])
    bar = k['bar']
    ck('chip: circuit id, wire colour, function, from -> to, connectors / pins (car data)', all(x.lower() in bar.lower() for x in ('COL014', '0.5 PK/BU', 'From', 'F14', 'K03/86', 'Connectors / pins', 'STR009')), bar)
    sz = pg.evaluate("[...document.querySelectorAll('#dz-info button')].map(b=>{const r=b.getBoundingClientRect(); return [b.className, Math.round(r.width), Math.round(r.height)]})")
    ck('chip buttons (Full path, Clear) >= 46 px', len(sz) == 2 and all(w >= 46 and h >= 46 for _, w, h in sz), sz)
    # 5. second tap = full path; extras dashed; never crosses a module; third tap = off
    fp = pg.evaluate("""()=>{ const h=document.querySelector('#sheet .wire-hit[data-circuit="COL011"]'); const c=()=>h.dispatchEvent(new MouseEvent('click',{bubbles:true}));
        c(); const net=document.querySelectorAll('#sheet .wire-hl').length; c(); const mode=document.getElementById('sheet').dataset.wtMode;
        const path=[...document.querySelectorAll('#sheet .wt-path')].map(e=>e.getAttribute('data-circuit')); const dash=path.length? getComputedStyle(document.querySelector('#sheet .wt-path')).strokeDasharray : '';
        const feed=document.querySelectorAll('#sheet .wt-feed').length; const pressed=document.querySelector('#dz-info .wt-full-b').getAttribute('aria-pressed');
        c(); return {net, mode, path, dash, feed, pressed, off: !document.querySelector('#sheet .wire-hl') && document.getElementById('dz-info').classList.contains('hidden')}; }""")
    ck('2nd tap on COL011 (K03/87 -> FAN1): full path adds COL013 (fuse F01 -> K03/30) and COL012 (FAN1 -> G104), dashed', fp['mode'] == 'path' and any('COL013' in (x or '') for x in fp['path']) and any('COL012' in (x or '') for x in fp['path']) and fp['dash'] not in ('', 'none'), fp)
    ck('full path: the fuse feed from the bus lights; button shows pressed', fp['feed'] >= 1 and fp['pressed'] == 'true', fp)
    ck('3rd tap clears everything', fp['off'], fp)
    cyc = pg.evaluate("""()=>{ const M=GDPWiring.model('GDP-I4P-FWD-AT'); const out=[]; Object.keys(M.netOf).forEach(c=>{ const p=GDPWiring.pathFor(M,[c]); p.crossed.forEach(d=>{ if(window.__sim.engine().modules[d]||/^ECM|^BCM|^TCM|^GWM/.test(d)) out.push([c,d]); }); }); return out.slice(0,5); }""")
    ck('full path never walks through a control module', not cyc, cyc)
    # Full path button + empty-space clear
    btn = pg.evaluate("""async ()=>{ const h=document.querySelector('#sheet .wire-hit[data-circuit="COL014"]'); h.dispatchEvent(new MouseEvent('click',{bubbles:true}));
        document.querySelector('#dz-info .wt-full-b').click(); const m1=document.getElementById('sheet').dataset.wtMode; document.querySelector('#dz-info .wt-full-b').click(); const m2=document.getElementById('sheet').dataset.wtMode;
        document.querySelector('#sheet svg > rect').dispatchEvent(new MouseEvent('click',{bubbles:true})); await new Promise(r=>setTimeout(r,450));
        return [m1, m2, document.getElementById('sheet').classList.contains('wt-on')]; }""")
    ck('Full path button toggles path / circuit; tap on empty space clears', btn == ['path', 'net', False], btn)
    # 4. zoom / pan: real taps at the wire's screen spot
    for z in (0.5, 'fit', 2, 3):
        pg.evaluate("(z)=>{ if(z==='fit') document.getElementById('z-fit').click(); else GDPDiagram.zoomAt(z, 0, 0); GDPWiring.clear(document.getElementById('sheet')); }", z)
        pg.wait_for_timeout(120)
        pos = pg.evaluate("""()=>{ const w=document.getElementById('sheet-wrap'), e=document.querySelector('#sheet path[data-circuit="COL024"]:not(.wire-hit)'); const b=e.getBBox(), m=e.getScreenCTM();
            const x=b.x+b.width*0.6, y=b.y+b.height/2; const sx=m.a*x+m.e, sy=m.d*y+m.f, r=w.getBoundingClientRect();
            w.scrollLeft+= sx-(r.left+r.width/2); w.scrollTop+= sy-(r.top+Math.min(r.height,innerHeight)/2); w.scrollIntoView({block:'center'}); return 1; }""")
        pg.wait_for_timeout(120)
        xy = pg.evaluate("""()=>{ const e=document.querySelector('#sheet path[data-circuit="COL024"]:not(.wire-hit)'); const b=e.getBBox(), m=e.getScreenCTM(); return [m.a*(b.x+b.width*0.6)+m.e, m.d*(b.y+b.height/2)+m.f, document.getElementById('sheet-wrap').scrollLeft]; }""")
        pg.mouse.click(xy[0], xy[1]); pg.wait_for_timeout(150)
        lit = pg.evaluate("[document.getElementById('sheet').dataset.hl, document.querySelectorAll('#sheet .wire-hl').length]")
        ck(f'zoom {z}: a real click at the wire on screen lights its circuit (panned scrollLeft={round(xy[2])})', lit[0] == 'COL024' and lit[1] >= 3, (lit, xy))
    pg.evaluate("document.getElementById('z-fit').click(); GDPWiring.clear(document.getElementById('sheet'))")
    # 6. keyboard
    kb = pg.evaluate("""()=>{ const hs=[...document.querySelectorAll('#sheet .wire-hit[tabindex="0"]')]; const keys=new Set(hs.map(h=>h.getAttribute('data-circuit'))); const all=new Set([...document.querySelectorAll('#sheet .wire-hit')].map(h=>h.getAttribute('data-circuit')));
        return {n: hs.length, uniq: keys.size===hs.length, cover: [...all].every(k=>keys.has(k)), label: hs[0] && hs[0].getAttribute('aria-label'), role: hs[0] && hs[0].getAttribute('role')}; }""")
    ck('keyboard: one tab stop per circuit (role button, aria-label with colour + function)', kb['n'] > 3 and kb['uniq'] and kb['cover'] and kb['role'] == 'button' and 'Enter' in (kb['label'] or ''), kb)
    pg.focus('#sheet .wire-hit[data-circuit="COL014"]'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    a = pg.evaluate("document.getElementById('sheet').dataset.hl"); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    b = pg.evaluate("document.getElementById('sheet').dataset.wtMode"); pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    c = pg.evaluate("document.getElementById('sheet').classList.contains('wt-on')")
    ck('keyboard: Enter traces, Enter again = full path, Escape clears', a == 'COL014' and b == 'path' and c is False, (a, b, c))
    # 3. quick view (same rule on #qv-sheet)
    pg.evaluate("document.getElementById('b-qv').click()"); pg.wait_for_function("document.querySelector('#qv-sheet svg') && document.querySelector('#qv-sheet svg').getAttribute('data-wt')==='1'")
    r = pg.evaluate(SWEEP, 'qv-sheet')
    ck(f'quick view {r["sheet"]}: every wire ({r["taps"]}) lights exactly its net', not r['bad'] and r['taps'] > 3, r['bad'][:3])
    qv = pg.evaluate("""()=>{ const h=document.querySelector('#qv-sheet .wire-hit'); h.dispatchEvent(new MouseEvent('click',{bubbles:true})); const b=document.getElementById('qv-dz-info');
        const x=b.querySelector('.dz-x').getBoundingClientRect(); const out={shown: !b.classList.contains('hidden'), x:[Math.round(x.width),Math.round(x.height)]}; b.querySelector('.dz-x').click(); out.cleared=!document.querySelector('#qv-sheet .wire-hl'); return out; }""")
    ck('quick view: chip shows, its Clear is >= 46 px and clears', qv['shown'] and qv['x'][0] >= 46 and qv['x'][1] >= 46 and qv['cleared'], qv)
    pg.evaluate("document.getElementById('qv-close').click()")
    ctx.close()
    # 7. themes + touch + reduced motion, phone and tablet
    for theme, (w, h, touch) in [(1, (390, 844, True)), (2, (768, 1024, True)), (3, (1024, 1366, True)), (1, (1280, 900, False))]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch and w < 600, reduced_motion='reduce' if theme == 3 else 'no-preference')
        pg = ctx.new_page(); pg.set_default_timeout(15000)
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '407' not in m.text and 'ERR_' not in m.text else None)
        pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        start(pg, 'GDP-I4P-FWD-AT', theme); load_tab(pg, 'STR-01')
        e = pg.query_selector('#sheet path.wire-hit[data-circuit="STR005"]'); e.scroll_into_view_if_needed(); pg.wait_for_timeout(150)
        bb = e.bounding_box(); x, y = bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2
        (pg.touchscreen.tap if touch else pg.mouse.click)(x, y); pg.wait_for_timeout(300)
        st = pg.evaluate("""()=>{ const lit=document.querySelector('#sheet .wire-hl.wt-tap'), off=document.querySelector('#sheet svg > path[data-circuit]:not(.wire-hl):not(.wire-hit)'); if(!lit) return null; const a=getComputedStyle(lit), b=getComputedStyle(off);
            return {sw: parseFloat(a.strokeWidth), sw0: parseFloat(b.strokeWidth), glow: a.filter, op: parseFloat(b.opacity), tr: getComputedStyle(off).transitionDuration, overflow: document.documentElement.scrollWidth-innerWidth, hl: document.getElementById('sheet').dataset.hl}; }""")
        tag = f'theme {theme} {w}x{h}'
        ck(f'{tag}: tap STR005 lights it ({"touch" if touch else "mouse"})', st and st['hl'] == 'STR005', st)
        if st:
            ck(f'{tag}: lit stroke thicker + glow (not colour only), the rest dims', st['sw'] >= 2 * st['sw0'] and 'drop-shadow' in st['glow'] and st['op'] < 0.5, st)
            ck(f'{tag}: no horizontal overflow with the chip open', st['overflow'] <= 0, st)
            if theme == 3: ck(f'{tag}: reduced motion = no transition', st['tr'] in ('0s',), st['tr'])
        ctx.close()
    br.close()
finally:
    srv.terminate()
ck('0 console errors', not errs, errs[:5])
print(f'COUNT {P}/{P + F}')
sys.exit(1 if F else 0)
