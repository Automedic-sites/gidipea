"""Gidipea: adaptive layout, car-part tap (CAR-02) and wiring diagram tools (DIA-01) checks. UI-IPAD, 2026-12-05.
Runs its own static server on port 8799. Usage: python3 tests/test_adaptive.py
Viewports: phone 375x812, iPad portrait 820x1180, iPad landscape 1180x820, desktop 1440x900 (and 1280x900 for overflow).
Checks per viewport: layout mode, no horizontal overflow, tap targets >= 44 px on the job screen, tapping a part on the car
keeps window.scrollY (founder bug: "it jumps to the top of the page"), list tests keep scrollY, collapsed text is still in the
page (REMOVE NOTHING), 0 console errors. Diagram: zoom buttons, pinch (two touch pointers), double-tap, wire highlight with
the circuit's colour/function from the car data, full screen, Apple Pencil pointer events (pen marks + undo + clear, pen hover
label, touch does not draw in Mark mode, precise pen pin hits)."""
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8799; B = f'http://localhost:{PORT}/'
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []; errs = []
def ck(name, ok, info=''):
    res.append((name, bool(ok), info)); print(('PASS ' if ok else 'FAIL ') + name + (('  ' + str(info)) if info and not ok else ''))
VPS = [('phone', 375, 812, True), ('tabletP', 820, 1180, True), ('tabletL', 1180, 820, True), ('desk', 1440, 900, False), ('desk', 1280, 900, False)]
SMALL = """() => { const out=[]; document.querySelectorAll('#scr-job button, #scr-job summary, #hud button, #tray button, #car-stage button, #ro button').forEach(b=>{
  const r=b.getBoundingClientRect(); const cs=getComputedStyle(b); if(!r.width||!r.height||cs.visibility==='hidden') return;
  if(b.closest('.hidden')||b.closest('details:not([open])')&&b.tagName!=='SUMMARY') return;
  if(b.matches('.link-btn')) return; /* inline text link (give up), exempt like inline links */
  if(r.height<44||r.width<44) out.push((b.id||b.className||b.tagName)+' '+Math.round(r.width)+'x'+Math.round(r.height)); }); return out.slice(0,10); }"""
def start(pg):
    # ?ux=off: these CAR-02 / UI-IPAD checks are about the original tap-to-pick flow (tap a part -> tool opens it, page stays put).
    # UX-INSPECT-02 version A / B (tap -> inspection sheet that scrolls to keep the part in sight) is covered by tests/test_uxinspect.py.
    pg.goto(B + 'sim-preview/?ux=off'); pg.wait_for_function("!document.getElementById('b-next').disabled")
    pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
    pg.evaluate("window.__sim.startJob('GDP-I4P-FWD-AT','T-FUSE-OPEN:F10',7,'apprentice')")
    pg.wait_for_selector('#scr-job:not(.hidden)'); pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(300)
def tapxy(pg, x, y, touch):
    if touch: pg.touchscreen.tap(x, y)
    else: pg.mouse.click(x, y)
with sync_playwright() as pw:
    br = pw.chromium.launch()
    for lay, w, h, touch in VPS:
        tag = f'{w}x{h}'
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
        pg = ctx.new_page(); pg.set_default_timeout(8000)
        pg.on('console', lambda m: errs.append(f'{tag}: {m.text}') if m.type == 'error' and '407' not in m.text and 'ERR_TUNNEL' not in m.text and 'ERR_NAME' not in m.text else None)
        pg.on('pageerror', lambda e: errs.append(f'{tag} pageerror: {e}'))
        start(pg)
        ck(f'{tag} layout mode is {lay}', pg.evaluate("document.body.dataset.lay") == lay, pg.evaluate("document.body.dataset.lay"))
        # open the meter, take one list reading
        pg.click('#t-meter'); pg.wait_for_timeout(500)
        pg.fill('#m-search', 'F10'); pg.wait_for_timeout(150)
        # list reading: scrollY must not jump (CAR-02)
        pg.evaluate("document.querySelector('#m-list .ck').scrollIntoView({block:'center'})"); pg.wait_for_timeout(250)
        # the tapped row must stay where it is on screen (the browser may adjust scrollY to hold it there when content above changes)
        y0 = pg.evaluate("document.querySelector('#m-list .ck').getBoundingClientRect().top"); pg.locator('#m-list .ck').first.click(); pg.wait_for_timeout(700)
        y1 = pg.evaluate("document.querySelector('#m-list .ck').getBoundingClientRect().top")
        ck(f'{tag} a list test keeps the row where it was on screen (no jump)', abs(y1 - y0) <= 4, (y0, y1))
        ck(f'{tag} no horizontal overflow (job, meter)', pg.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0)
        small = pg.evaluate(SMALL); ck(f'{tag} tap targets >= 44 px (job, meter)', not small, small)
        # CAR-02: tap a part on the car stage from wherever the user is
        for part in ('BAT', 'STARTER'):
            pg.evaluate("window.__sim.state.tool && 0")
            vis = pg.evaluate("""(id)=>{ GDPCarStage.overview(); const cs=document.getElementById('car-stage').getBoundingClientRect(); return cs.top>=0 && cs.bottom<=innerHeight; }""", part)
            if not vis: pg.evaluate("document.getElementById('car-stage').scrollIntoView({block:'nearest'})")
            pg.wait_for_timeout(1000)
            y0 = pg.evaluate('scrollY'); c0 = pg.evaluate("document.getElementById('car-stage').getBoundingClientRect().top")
            taps = 0
            for _ in range(3):   # a crowded spot zooms first (up to twice), then a tap picks
                pt = pg.evaluate("(id)=>GDPCarStage.pointOf(id)", part); near = pg.evaluate("([x,y])=>GDPCarStage.nearest(x,y)", [pt['x'], pt['y']])
                tapxy(pg, pt['x'], pt['y'], touch); taps += 1; pg.wait_for_timeout(1100)
                if pg.evaluate("document.getElementById('car-stage').dataset.focus"): break
            y1 = pg.evaluate('scrollY'); c1 = pg.evaluate("document.getElementById('car-stage').getBoundingClientRect().top")
            st = pg.evaluate("({part: window.__sim.state.part, tool: window.__sim.state.tool, focus: document.getElementById('car-stage').dataset.focus})")
            ck(f'{tag} tap {part} on the car: page stays put (scrollY {y0}->{y1}, car top {round(c0)}->{round(c1)})', abs(y1 - y0) <= 2 or abs(c1 - c0) <= 2, (y0, y1, c0, c1))
            ck(f'{tag} tap {part} on the car opens it ({taps} tap(s))', st['part'] == part and st['focus'] == part and st['tool'] in ('meter', 'pprobe'), st)
            cs = pg.evaluate("(()=>{const r=document.getElementById('car-stage').getBoundingClientRect(); return [r.top, r.bottom, innerHeight];})()")
            ck(f'{tag} car stage still on screen after the tap', cs[0] < cs[2] and cs[1] > 0, cs)
        # page scrolled down first (phone / tablet portrait: car is sticky) and a car tap still keeps the place
        pg.evaluate("window.scrollTo(0, Math.min(document.documentElement.scrollHeight - innerHeight, 420))"); pg.wait_for_timeout(300)
        cs_on = pg.evaluate("(()=>{const r=document.getElementById('car-stage').getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight;})()")
        if cs_on:
            pg.evaluate("GDPCarStage.overview()"); pg.wait_for_timeout(650)
            y0 = pg.evaluate('scrollY')
            for _ in range(3):
                pt = pg.evaluate("GDPCarStage.pointOf('BAT')"); tapxy(pg, pt['x'], pt['y'], touch); pg.wait_for_timeout(1100)
                if pg.evaluate("document.getElementById('car-stage').dataset.focus"): break
            ck(f'{tag} scrolled down, taps on the car keep scrollY', abs(pg.evaluate('scrollY') - y0) <= 2, (y0, pg.evaluate('scrollY')))
        else:
            ck(f'{tag} car stage reachable while scrolled (sticky or side column)', lay in ('desk', 'tabletL') or cs_on, lay)
        # REMOVE NOTHING: collapsed text is still in the page
        d = pg.evaluate("""(()=>({spec:(document.getElementById('dmm-spec').textContent+document.getElementById('dmm-note').textContent).trim().length,
            pp: document.querySelector('#p-pprobe details.ad-more .explain') ? document.querySelector('#p-pprobe .explain').textContent.indexOf('Never use it on module pins')>=0 : false,
            scan: !!document.querySelector('#p-scan details.ad-more .explain'), tk: !!document.getElementById('tk-name').textContent}))()""")
        ck(f'{tag} collapsed notes kept (spec/notes, Power Probe safety, scan explain, ticket)', d['spec'] > 0 and d['pp'] and d['scan'] and d['tk'], d)
        if pg.locator('#dmm-more:not(.hidden)').count():
            pg.locator('#dmm-more').scroll_into_view_if_needed(); pg.locator('#dmm-more').click(); pg.wait_for_timeout(150)
            ck(f'{tag} Spec & notes opens the spec line', pg.evaluate("getComputedStyle(document.getElementById('dmm-spec')).display!=='none' || getComputedStyle(document.getElementById('dmm-note')).display!=='none'"))
        if pg.evaluate("document.getElementById('ticket').classList.contains('tk-min')"):
            pg.locator('#tk-more').scroll_into_view_if_needed(); pg.locator('#tk-more').click(); pg.wait_for_timeout(150)
            ck(f'{tag} ticket Details shows the customer and car again', pg.is_visible('#tk-name'))
        # ---- DIA-01 diagram tools
        pg.click('#t-diagram'); pg.wait_for_timeout(900)
        pg.evaluate("document.getElementById('sheet-wrap').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
        ck(f'{tag} no horizontal overflow (diagram)', pg.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0)
        small = pg.evaluate(SMALL); ck(f'{tag} tap targets >= 44 px (diagram)', not small, small)
        if lay in ('tabletP', 'desk') and w == 1440 or lay == 'tabletP':
            s0 = pg.evaluate("parseFloat(document.querySelector('#sheet svg').style.width)")
            pg.click('#z-in'); pg.wait_for_timeout(100); s1 = pg.evaluate("parseFloat(document.querySelector('#sheet svg').style.width)")
            ck(f'{tag} + zooms in', s1 > s0, (s0, s1))
            pg.click('#z-fit'); pg.wait_for_timeout(100)
            ck(f'{tag} zoomed out to Fit: legibility class on', pg.evaluate("document.getElementById('sheet').classList.contains('dz-out')"))
            # pinch: two touch pointers moving apart
            pinch = pg.evaluate("""(()=>{const w=document.getElementById('sheet-wrap'), r=w.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+Math.min(r.height,300)/2;
              const s0=parseFloat(document.querySelector('#sheet svg').style.width);
              const ev=(t,id,x,y)=>w.dispatchEvent(new PointerEvent(t,{pointerId:id,pointerType:'touch',isPrimary:id===11,clientX:x,clientY:y,bubbles:true,cancelable:true}));
              ev('pointerdown',11,cx-30,cy); ev('pointerdown',12,cx+30,cy);
              for(let i=1;i<=6;i++){ ev('pointermove',11,cx-30-i*10,cy); ev('pointermove',12,cx+30+i*10,cy); }
              ev('pointerup',11,cx-90,cy); ev('pointerup',12,cx+90,cy);
              return [s0, parseFloat(document.querySelector('#sheet svg').style.width)]; })()""")
            ck(f'{tag} pinch with two fingers zooms the sheet', pinch[1] > pinch[0] * 1.5, pinch)
            pg.click('#z-fit'); pg.wait_for_timeout(100)
            dbl = pg.evaluate("""(()=>{const w=document.getElementById('sheet-wrap'), r=w.getBoundingClientRect(), x=r.left+r.width*0.5, y=r.top+40;
              const s0=parseFloat(document.querySelector('#sheet svg').style.width), t=document.elementFromPoint(x,y)||w;
              const ev=(tp,id)=>t.dispatchEvent(new PointerEvent(tp,{pointerId:id,pointerType:'touch',isPrimary:true,clientX:x,clientY:y,bubbles:true}));
              ev('pointerdown',21); ev('pointerup',21); ev('pointerdown',22); ev('pointerup',22);
              return [s0, parseFloat(document.querySelector('#sheet svg').style.width), t.tagName]; })()""")
            ck(f'{tag} double-tap zooms in', dbl[1] > dbl[0] * 1.5, dbl)
            pg.click('#z-fit'); pg.wait_for_timeout(100)
        # wire highlight: tap a wire, its whole circuit lights up (WIRING-TRACE-01: the whole electrical net it belongs to, i.e. every circuit id
        # joined to it through fuses / splices / grounds per the car data), the bar shows id + colour + function from the car data
        wire = pg.evaluate("""(()=>{const h=document.querySelector('#sheet path.wire-hit'); if(!h) return null; const cids=h.getAttribute('data-circuit').split(/\\s+/), cid=cids[0];
              const M=window.GDPWiring&&GDPWiring.model(document.querySelector('#sheet svg').getAttribute('data-config')); const net=new Set();
              cids.forEach(c=>{ if(M&&M.netOf[c]) M.nets[M.netOf[c]].circuits.forEach(x=>net.add(x)); else net.add(c); });
              h.dispatchEvent(new MouseEvent('click',{bubbles:true})); const lit=document.querySelectorAll('#sheet path.wire-hl').length;
              const same=[...document.querySelectorAll('#sheet path[data-circuit]:not(.wire-hit)')].filter(p=>p.getAttribute('data-circuit').split(/\\s+/).some(c=>net.has(c))).length;
              return {cid, net: net.size, lit, same, bar: document.getElementById('dz-info').textContent, hidden: document.getElementById('dz-info').classList.contains('hidden')}; })()""")
        car = json.load(open(os.path.join(PUB, 'sim-preview', 'data', 'gidipea-car.json')))
        cc = {c['id']: c for c in car['circuits']}
        ok = wire and wire['lit'] == wire['same'] and wire['lit'] > 0 and not wire['hidden'] and wire['cid'] in wire['bar'] and cc[wire['cid']]['color'] in wire['bar'] and cc[wire['cid']]['function'] in wire['bar']
        ck(f'{tag} tap a wire lights its whole circuit (whole net), bar = car-data colour + function', ok, wire)
        pg.evaluate("document.querySelector('#dz-info .dz-x').click()")
        ck(f'{tag} Clear removes the highlight', pg.evaluate("!document.querySelector('#sheet .wire-hl') && document.getElementById('dz-info').classList.contains('hidden')"))
        if lay == 'tabletP' or (lay == 'desk' and w == 1440):
            # Apple Pencil / pen
            pg.click('#z-pen'); pg.wait_for_timeout(100)
            pen = pg.evaluate("""(()=>{const w=document.getElementById('sheet-wrap'), svg=w.querySelector('svg'), r=svg.getBoundingClientRect(), x=r.left+r.width*0.3, y=r.top+Math.min(r.height,400)*0.5;
              const ev=(t,id,type,dx)=>w.dispatchEvent(new PointerEvent(t,{pointerId:id,pointerType:type,isPrimary:true,button:0,buttons:t==='pointerup'?0:1,clientX:x+dx,clientY:y+dx/3,bubbles:true,cancelable:true}));
              ev('pointerdown',31,'pen',0); for(let i=1;i<8;i++) ev('pointermove',31,'pen',i*12); ev('pointerup',31,'pen',96);
              const afterPen=GDPDiagram.marks(), penClass=document.body.classList.contains('pen-input');
              const ph=document.querySelector('#sheet .pin-hit'), penR= ph ? parseFloat(getComputedStyle(ph).r) : 0;
              ev('pointerdown',32,'touch',0); for(let i=1;i<8;i++) ev('pointermove',32,'touch',i*12); ev('pointerup',32,'touch',96);
              const afterTouch=GDPDiagram.marks();
              return {afterPen, afterTouch, penClass, penR, lines: document.querySelectorAll('#sheet .pen-layer .pen-mark').length,
                undo: !document.getElementById('z-undo').classList.contains('hidden')}; })()""")
            ck(f'{tag} pen draws one mark in Mark mode; a finger does not draw', pen['afterPen'] == 1 and pen['afterTouch'] == 1 and pen['lines'] == 1, pen)
            ck(f'{tag} pen input switches to precise pin hits (pin hit radius {pen["penR"]})', pen['penClass'] and 0 < pen['penR'] <= 8, pen)
            pg.click('#z-undo'); pg.wait_for_timeout(50)
            ck(f'{tag} Undo removes the last mark', pg.evaluate("GDPDiagram.marks()") == 0 and pg.evaluate("document.querySelectorAll('#sheet .pen-mark').length") == 0)
            pg.click('#z-pen'); pg.wait_for_timeout(50)
            pg.evaluate("document.querySelector('#sheet g.tp .tp-dot').scrollIntoView({block:'center',inline:'center'})"); pg.wait_for_timeout(150)
            hov = pg.evaluate("""(()=>{const g=document.querySelector('#sheet g.tp .tp-dot'); const r=g.getBoundingClientRect(); const x=r.left+r.width/2, y=r.top+r.height/2;
              (document.elementFromPoint(x,y)||g).dispatchEvent(new PointerEvent('pointermove',{pointerId:41,pointerType:'pen',clientX:x,clientY:y,bubbles:true}));
              const t=document.getElementById('dz-tip'); return {txt:t.textContent, hidden:t.classList.contains('hidden')}; })()""")
            ck(f'{tag} pen hover previews the test point label', not hov['hidden'] and len(hov['txt']) > 3, hov)
            pg.click('#z-full'); pg.wait_for_timeout(200)
            fs = pg.evaluate("(()=>{const r=document.getElementById('p-diagram').getBoundingClientRect(); return [r.left,r.top,Math.round(r.width),Math.round(r.height),innerWidth,innerHeight];})()")
            ck(f'{tag} full screen diagram fills the viewport', fs[0] <= 0 and fs[1] <= 0 and fs[2] >= fs[4] - 1 and fs[3] >= fs[5] - 1, fs)
            pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
            ck(f'{tag} Escape leaves full screen', not pg.evaluate("document.getElementById('p-diagram').classList.contains('dia-full')"))
        # tapping a test point on the diagram still measures (unchanged behaviour)
        pg.evaluate("document.querySelector('#sheet g.tp').dispatchEvent(new MouseEvent('click',{bubbles:true}))"); pg.wait_for_timeout(200)
        ck(f'{tag} test point on the diagram still measures', pg.evaluate("document.querySelector('#mini-read .mw') !== null"))
        ctx.close()
    # lesson site: overflow + layout at the same viewports
    for lay, w, h, touch in VPS:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(f'site pageerror: {e}'))
        for v in ('home', 'learn', 'profile'):
            pg.goto(B + '#' + v); pg.wait_for_timeout(500)
            ck(f'site {w}x{h} #{v} no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0)
        ctx.close()
    br.close()
srv.terminate()
ck('0 console errors', not errs, errs[:5])
n = sum(1 for r in res if r[1]); print(f'\nadaptive {n}/{len(res)}')
sys.exit(0 if n == len(res) else 1)
