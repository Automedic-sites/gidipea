# MECH-TESTS-01 (2026-12-07): Mech Bay browser tests. Own static server on port 8867.
# Usage: python3 tests/test_mech_bay.py [part ...] [--shots DIR]   (prints COUNT; exits 1 on any FAIL)
#   parts: t1 t2 t3 (one theme at all four sizes), loop (or loop390 / loop1280), rm; none = all (about 4 min). One part at a time (one port).
# Checks at 390x844 (phone), 768x1024 + 1024x1366 (iPad), 1280x900 (desktop), each in themes 1, 2 and 3:
#   entry card on the bay screen, lobby (one labelled diagram per tool), a job of every family on the way round;
#   every drawing: labels inside the drawing, no two labels overlapping, no leader line through another label, text >= 12 px;
#   tap targets >= 46 px, no horizontal overflow, text contrast >= 4.5:1 (3:1 large), no real tool brand names on screen;
# then (theme 1, phone + desktop) every job kind, keyboard (Enter / Space / arrows), the full loop (scan, smoke, pinpoint,
# wrong repair = comeback, right repair, verify, XP + GDPPlayer job event), GDPMechBay.shake(dx, dy) for the gamepad layer,
# reduced motion (static smoke, drips, wobble and fluid), 0 console errors, and that the main Shop Bay still boots.
import subprocess, sys, time, os, re
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8867
SHOTS = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
PARTS = [a for i, a in enumerate(sys.argv[1:]) if not a.startswith('--') and (i == 0 or sys.argv[i] != '--shots')] or ['t1', 't2', 't3', 'loop', 'rm']
if SHOTS: os.makedirs(SHOTS, exist_ok=True)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/sim-preview/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, info)
BRANDS = re.compile(r'\b(fluke|snap-?on|matco|mac tools|autel|topdon|thinkcar|launch x431|lisle|otc|power ?probe|mityvac|bosch|klein|milwaukee|stant|uview|craftsman)\b', re.I)
SMALL = """()=>{const out=[]; document.querySelectorAll('#mkb button, #mkb a.btn, #mkb-entry button').forEach(e=>{const r=e.getBoundingClientRect(); if(r.width===0&&r.height===0) return; if(r.width<46||r.height<46) out.push((e.id||e.className||e.tagName)+' '+Math.round(r.width)+'x'+Math.round(r.height));}); return out;}"""
OVERFLOW = """()=>{const b=document.getElementById('mkb-body'); const d=document.documentElement; return {page: d.scrollWidth-d.clientWidth, body: b? b.scrollWidth-b.clientWidth:0};}"""
# every drawing: labels inside the viewBox, no overlaps, leaders clear of other labels, rendered text >= 12 px
LABELS = """()=>{const out=[];
 function hit(a,b,p){return a.x+p<b.x+b.w&&b.x+p<a.x+a.w&&a.y+p<b.y+b.h&&b.y+p<a.y+a.h;}
 function segHits(x1,y1,x2,y2,r){ // segment vs rectangle (shrunk), sampled
   for(let i=0;i<=40;i++){const x=x1+(x2-x1)*i/40,y=y1+(y2-y1)*i/40; if(x>r.x+1.5&&x<r.x+r.w-1.5&&y>r.y+1.5&&y<r.y+r.h-1.5) return true;} return false;}
 document.querySelectorAll('#mkb svg.mkb-svg').forEach((svg,si)=>{
  const R=svg.getBoundingClientRect(); if(!R.width) return; const vb=svg.viewBox.baseVal; const sc=R.width/vb.width;
  const name=(svg.querySelector('title')||{}).textContent||('svg'+si);
  const T=[...svg.querySelectorAll('text')].filter(t=>t.textContent.trim()&&t.getBBox().width);
  T.forEach(t=>{const fs=parseFloat(getComputedStyle(t).fontSize); if(fs*sc<11.9) out.push(name+': tiny text "'+t.textContent+'" '+(fs*sc).toFixed(1)+'px');});
  const L=[...svg.querySelectorAll('text.lb')].filter(t=>t.textContent.trim()).map(t=>{const b=t.getBBox(); return {t:t.textContent,x:b.x,y:b.y,w:b.width,h:b.height,el:t};});
  L.forEach(b=>{ if(b.x<vb.x-0.5||b.y<vb.y-0.5||b.x+b.w>vb.x+vb.width+0.5||b.y+b.h>vb.y+vb.height+0.5) out.push(name+': label clipped "'+b.t+'"'); });
  for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++) if(hit(L[i],L[j],1)) out.push(name+': labels overlap "'+L[i].t+'" / "'+L[j].t+'"');
  svg.querySelectorAll('g.lbl').forEach(g=>{const ln=g.querySelector('line'), own=g.querySelector('text'); if(!ln) return;
    const x1=+ln.getAttribute('x1'),y1=+ln.getAttribute('y1'),x2=+ln.getAttribute('x2'),y2=+ln.getAttribute('y2');
    L.forEach(b=>{ if(b.el===own) { if(segHits(x1,y1,x2,y2,b)) out.push(name+': leader runs through its own label "'+b.t+'"'); return; }
      if(segHits(x1,y1,x2,y2,b)) out.push(name+': leader of "'+own.textContent+'" crosses label "'+b.t+'"'); });
    if(Math.hypot(x2-x1,y2-y1)<4) out.push(name+': leader too short for "'+own.textContent+'"'); });
 }); return out;}"""
# contrast of visible HTML text in the bay (WCAG relative luminance), against the nearest solid background
CONTRAST = """()=>{const out=[];
 function rgb(s){const m=s.match(/rgba?\\(([^)]+)\\)/); if(!m) return null; const a=m[1].split(',').map(x=>parseFloat(x)); return a;}
 function lum(c){const f=v=>{v/=255; return v<=0.03928? v/12.92: Math.pow((v+0.055)/1.055,2.4)}; return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2]);}
 function bg(e){ while(e){ const cs=getComputedStyle(e); if(cs.backgroundImage&&cs.backgroundImage!=='none') return 'img'; const c=rgb(cs.backgroundColor); if(c&&(c.length<4||c[3]>0.5)) return c; e=e.parentElement;} return [255,255,255]; }
 document.querySelectorAll('#mkb *').forEach(e=>{
  if(e.closest('svg')) return; if(e.closest('button:disabled')) return;
  const own=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()); if(!own) return;
  const r=e.getBoundingClientRect(); if(!r.width||!r.height) return; const cs=getComputedStyle(e); if(cs.visibility==='hidden'||parseFloat(cs.opacity)<0.9) return;
  const b=bg(e); if(b==='img') return; const c=rgb(cs.color); if(!c) return;
  const L1=lum(c),L2=lum(b), ratio=(Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);
  const big=parseFloat(cs.fontSize)>=24||(parseFloat(cs.fontSize)>=18.66&&+cs.fontWeight>=700);
  if(ratio<(big?3:4.5)) out.push((e.className||e.tagName)+' "'+e.textContent.trim().slice(0,30)+'" '+ratio.toFixed(2));
 }); return out.slice(0,12);}"""
JOBS = [  # (name, fault, config, script) script: t=<test> pick a test, c=<css> click, w=<ms> wait
    ('smoke-evap', 'SMK-CAP', 'GDP-I4P-FWD-AT', 't=scan,t=smoke:evap'),
    ('smoke-exh', 'SMK-EXH-B2', 'GDP-V6D-RWD-AT', 't=smoke:exhaust'),
    ('cool-hose', 'COOL-UPPER', 'GDP-V6D-FWD-AT', 't=cool:pressurize,w=2900,t=cool:inspect'),
    ('cool-gauge', 'COOL-INTERNAL:2', 'GDP-I4P-AWD-MT', 't=cool:pressurize,w=2900'),
    ('cool-cap', 'COOL-CAP', 'GDP-V8G-RWD-AT', 't=cool:cap,w=2900'),
    ('block', 'BLK-HG:3', 'GDP-V6D-FWD-AT', 't=block:sniff,w=1900'),
    ('leakdown', 'BLK-HG-PAIR:1-3', 'GDP-V8G-4WD-AT', 't=ld,c=.mkb-cyl[data-cyl="3"],c=#mkb-ld-go'),
    ('charging', 'CHG-BPLUS', 'GDP-I4P-FWD-AT', 't=chg:vd_pos'),
    ('amps', 'CHG-DIODE', 'GDP-I4P-FWD-CVT', 't=chg:amps'),
    ('play-wheel', 'PLY-BJ:LF', 'GDP-I4P-FWD-AT', 't=play:wheel,c=#mkb-watch button[data-v="balljoint"],c=#mkb-shake'),
    ('play-rf', 'PLY-OTR:RF', 'GDP-V6D-AWD-AT', 't=play:wheel,c=#mkb-corner button[data-v="RF"],c=#mkb-grip button[data-v="39"],c=#mkb-watch button[data-v="outer_tr"],c=#mkb-shake'),
    ('play-mount', 'PLY-MOUNT:mt_torque', 'GDP-I4P-FWD-AT', 't=play:mount,c=#mkb-watch button[data-v="mt_torque"],c=#mkb-shake'),
    ('play-mount-long', 'PLY-MOUNT:mt_trans', 'GDP-V8G-RWD-AT', 't=play:mount,c=#mkb-watch button[data-v="mt_trans"],c=#mkb-shake'),
    ('play-belt', 'PLY-TENS', 'GDP-V8G-RWD-AT', 't=play:belt,c=#mkb-watch button[data-v="tensioner"],c=#mkb-shake'),
]
def run_script(pg, script):
    for a in script.split(','):
        k, _, v = a.partition('=')
        if k == 't': pg.click(f'.mkb-test[data-test="{v}"]')
        elif k == 'c': pg.click(v)
        elif k == 'w': pg.wait_for_timeout(int(v)); continue
        pg.wait_for_timeout(120)
def open_job(pg, fid, cfg, lvl='apprentice', extra=''):
    pg.goto(B + f'?mech={fid}&cfg={cfg}&seed=3&lvl={lvl}{extra}'); pg.wait_for_selector('.mkb-test', state='attached')
def shot(pg, path, sel=None):
    if not SHOTS: return
    if sel: pg.query_selector(sel).screenshot(path=os.path.join(SHOTS, path))
    else: pg.screenshot(path=os.path.join(SHOTS, path))
def onerr(tag):
    return lambda m: errs.append(f'{tag}: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and 'gstatic' not in m.text and 'googleapis' not in m.text and '407' not in m.text else None
SIZES = [('390', 390, 844, True), ('768', 768, 1024, True), ('1024', 1024, 1366, True), ('1280', 1280, 900, False)]
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        ji = 0
        for theme in [t[1] for t in PARTS if t in ('t1', 't2', 't3')]:
            ji = {'1': 0, '2': 8, '3': 16}[theme]
            for tag, w, h, touch in SIZES:
                T = f'{tag} t{theme}'
                ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
                pg = ctx.new_page(); pg.set_default_timeout(20000)
                pg.on('console', onerr(T)); pg.on('pageerror', lambda e, t=T: errs.append(f'{t} pageerror: {e}'))
                pg.goto(B + f'?theme={theme}'); pg.wait_for_function("document.getElementById('b-next') && !document.getElementById('b-next').disabled")
                ck(f'{T} main Shop Bay boots (Next customer enabled)', True)
                ck(f'{T} theme applied (html[data-gdp-theme])', pg.evaluate("document.documentElement.getAttribute('data-gdp-theme')") == theme)
                ent = pg.query_selector('#mkb-entry'); ck(f'{T} Mech Bay card on the bay screen', ent is not None)
                bb = pg.query_selector('#mkb-open').bounding_box(); ck(f'{T} entry button >= 46 px', bb['height'] >= 46 and bb['width'] >= 46, bb)
                ck(f'{T} bay screen: no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 1)
                if theme == '1': ent.scroll_into_view_if_needed(); shot(pg, f'{tag}-t{theme}-entry.png')
                pg.click('#mkb-open'); pg.wait_for_selector('#mkb-next', state='attached')
                ck(f'{T} lobby opens from the card', pg.is_visible('#mkb .mkb-learn'))
                bad = []
                for tool in ('smoke', 'cool', 'block', 'leakdown', 'meter', 'clamp', 'play'):
                    pg.click(f'#mkb-lt-{tool}'); pg.wait_for_timeout(60)
                    if pg.get_attribute(f'#mkb-lt-{tool}', 'aria-selected') != 'true': bad.append(tool + ' not selected')
                    if not pg.query_selector('#mkb-lpanel svg.mkb-svg title'): bad.append(tool + ' has no titled diagram')
                    if len(pg.query_selector_all('#mkb-lpanel .mkb-steps li')) < 3: bad.append(tool + ' fewer than 3 steps')
                    lab = pg.evaluate(LABELS)
                    if lab: bad += lab[:3]
                    if theme in ('1', '2') and tag in ('390', '1280'): shot(pg, f'{tag}-t{theme}-lesson-{tool}.png', '#mkb-lpanel')
                ck(f'{T} lesson: 7 tools, each a titled, labelled diagram + steps (labels clear, leaders clear, >= 12 px)', not bad, bad[:6])
                pg.click('#mkb-lt-meter'); mt = pg.inner_text('#mkb-lpanel')
                ck(f'{T} meter lesson: units shown (V, V AC) + legend for the colours', '12.6 V' in mt and 'V AC' in mt and 'Thick red' in mt, mt[:80])
                pg.click('#mkb-lt-leakdown'); ck(f'{T} leak-down lesson: % bands + where-you-hear table', '5–10 %' in pg.inner_text('#mkb-lpanel') and 'Tailpipe' in pg.inner_text('#mkb-lpanel'))
                pg.click('#mkb-lt-cool'); ck(f'{T} pressure lesson: never above the cap rating, per service info', 'service info' in pg.inner_text('#mkb-lpanel') and 'psi' in pg.inner_text('#mkb-lpanel'))
                pg.click('#mkb-lt-block'); ck(f'{T} block lesson: colour legend in words', 'Blue: no combustion gas' in pg.inner_text('#mkb-lpanel') and 'Yellow: combustion gas' in pg.inner_text('#mkb-lpanel'))
                t = pg.inner_text('#mkb'); ck(f'{T} lobby: no real tool brand names', not BRANDS.search(t), BRANDS.search(t))
                o = pg.evaluate(OVERFLOW); ck(f'{T} lobby: no horizontal overflow', o['page'] <= 1 and o['body'] <= 1, o)
                sm = pg.evaluate(SMALL); ck(f'{T} lobby: tap targets >= 46 px', not sm, sm[:6])
                cr = pg.evaluate(CONTRAST); ck(f'{T} lobby: text contrast >= 4.5:1', not cr, cr)
                if tag in ('390', '1280'): pg.evaluate("document.getElementById('mkb-body').scrollTop=0"); shot(pg, f'{tag}-t{theme}-lobby.png')
                # keyboard on the lobby: arrows move + select the lesson tab and the level
                pg.focus('#mkb-lt-smoke'); pg.click('#mkb-lt-smoke'); pg.keyboard.press('ArrowRight')
                ck(f'{T} keyboard: ArrowRight moves to the next lesson tab', pg.evaluate("document.activeElement.id") == 'mkb-lt-cool' and pg.get_attribute('#mkb-lt-cool', 'aria-selected') == 'true')
                pg.click('.mkb-lvl[data-lvl="apprentice"]'); pg.focus('.mkb-lvl[data-lvl="apprentice"]'); pg.keyboard.press('ArrowRight')
                ck(f'{T} keyboard: ArrowRight picks the next level', pg.get_attribute('.mkb-lvl[data-lvl="tech"]', 'aria-checked') == 'true')
                pg.click('.mkb-lvl[data-lvl="apprentice"]')
                pg.click('#mkb-close'); ck(f'{T} back closes the bay', not pg.is_visible('#mkb'))
                # two jobs per size / theme, rotating through every kind
                for k in range(2):
                    name, fid, cfg, script = JOBS[ji % len(JOBS)]; ji += 1
                    open_job(pg, fid, cfg); run_script(pg, script); pg.wait_for_timeout(250)
                    t = pg.inner_text('#mkb')
                    ck(f'{T} {name}: job opens with complaint + build', len(pg.inner_text('.mkb-ticket h2')) > 10 and ' · ' in pg.inner_text('.mkb-build'))
                    ck(f'{T} {name}: a result is shown', len(pg.inner_text('#mkb-read')) > 10)
                    ck(f'{T} {name}: no real tool brand names', not BRANDS.search(t), BRANDS.search(t))
                    lab = pg.evaluate(LABELS); ck(f'{T} {name}: drawing labels clear, leaders clear, >= 12 px', not lab, lab[:5])
                    o = pg.evaluate(OVERFLOW); ck(f'{T} {name}: no horizontal overflow', o['page'] <= 1 and o['body'] <= 1, o)
                    sm = pg.evaluate(SMALL); ck(f'{T} {name}: tap targets >= 46 px', not sm, sm[:6])
                    cr = pg.evaluate(CONTRAST); ck(f'{T} {name}: text contrast >= 4.5:1', not cr, cr)
                    if SHOTS: shot(pg, f'{tag}-t{theme}-{name}-view.png', '.mkb-viewc'); shot(pg, f'{tag}-t{theme}-{name}-job.png')
                ctx.close()
        # ---------------- theme 1, phone + desktop: every job kind, keyboard, full loop, shake API
        for tag, w, h, touch in [z for z in (SIZES[0], SIZES[3]) if 'loop' in PARTS or 'loop' + z[0] in PARTS]:
            T = f'{tag} loop'
            ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
            pg = ctx.new_page(); pg.set_default_timeout(20000)
            pg.on('console', onerr(T)); pg.on('pageerror', lambda e, t=T: errs.append(f'{t} pageerror: {e}'))
            pg.goto(B + '?theme=1'); pg.wait_for_function("document.getElementById('b-next') && !document.getElementById('b-next').disabled")
            for name, fid, cfg, script in JOBS:
                open_job(pg, fid, cfg); run_script(pg, script); pg.wait_for_timeout(200)
                lab = pg.evaluate(LABELS); ck(f'{T} {name}: drawing labels clear', not lab, lab[:5])
                if name.startswith('smoke'): ck(f'{T} {name}: smoke shows at one spot + numbered spot buttons', pg.evaluate("document.querySelectorAll('#mkb-view .puffs').length") == 1 and len(pg.query_selector_all('.mkb-spot')) >= 4)
                if name == 'cool-hose': ck(f'{T} cool-hose: coolant drip shows after pressurising', pg.evaluate("document.querySelectorAll('#mkb-view .drips').length") == 1)
                if name.startswith('cool-') and name != 'cool-hose': ck(f'{T} {name}: gauge drawn with its scale words', 'rated' in pg.inner_text('#mkb-view') and 'cap rating' in pg.inner_text('#mkb-view'))
                if name == 'block': ck(f'{T} block: fluid turns yellow (class + words)', pg.evaluate("document.getElementById('mkb-fluid').classList.contains('to-y')") and 'Fluid: yellow' in pg.inner_text('#mkb-view'))
                if name == 'leakdown': ck(f'{T} leakdown: cylinder 3 reading in % on the gauge', '%' in pg.inner_text('#mkb-read') and 'Cylinder 3' in pg.inner_text('#mkb-read'))
                if name == 'charging': ck(f'{T} charging: B+ drop over 0.5 V, shown with unit and spec', ' V' in pg.inner_text('.mkb-meter__lcd') and 'Spec: under 0.5 V' in pg.inner_text('#mkb-read') and 'Not right' in pg.inner_text('#mkb-read'))
                if name == 'amps': ck(f'{T} amps: no invented amp rating (label / service info)', 'service info' in pg.inner_text('#mkb-view'))
                if name.startswith('play'):
                    ck(f'{T} {name}: the part moves (orange outline + moves tag/words) with a CLUNK cue', pg.evaluate("document.querySelectorAll('#mkb-view .pt.mv').length") >= 1 and ('moves' in pg.inner_text('#mkb-view').lower()) and ('CLUNK' in pg.inner_text('#mkb-view') or name == 'play-belt'))
                    ck(f'{T} {name}: wobble animates', pg.evaluate("getComputedStyle(document.querySelector('#mkb-view .pt.mv')).animationName") == 'mkbWob')
                if tag == '1280' and SHOTS: shot(pg, f'loop-{tag}-{name}-view.png', '#mkb-view')
            # keyboard: Enter on a test, Space on another, arrows through cylinders
            open_job(pg, 'BLK-VALVE:2', 'GDP-I4P-FWD-AT')
            pg.focus('.mkb-test[data-test="block:sniff"]'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
            ck(f'{T} keyboard: Enter runs a test', 'Combustion leak test' in pg.inner_text('#mkb-read'))
            pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(50)
            ck(f'{T} keyboard: ArrowDown moves to the next test button', pg.evaluate("document.activeElement.dataset.test") == 'ld')
            pg.keyboard.press(' '); pg.wait_for_timeout(100)
            ck(f'{T} keyboard: Space opens the leak-down test', pg.query_selector('.mkb-cyl') is not None)
            pg.focus('.mkb-cyl[data-cyl="1"]'); pg.keyboard.press('ArrowRight')
            ck(f'{T} keyboard: arrows pick the next cylinder', pg.get_attribute('.mkb-cyl[data-cyl="2"]', 'aria-checked') == 'true' and pg.inner_text('#mkb-ld-n') == '2')
            pg.focus('#mkb-ld-go'); pg.keyboard.press('Enter'); pg.wait_for_timeout(80)
            ck(f'{T} keyboard: Enter feeds air to cylinder 2 (over 20 %)', 'Cylinder 2' in pg.inner_text('#mkb-read') and 'Too much' in pg.inner_text('#mkb-read'))
            pg.focus('.mkb-lis[data-w="exhaust"]'); pg.keyboard.press('Enter'); pg.wait_for_timeout(80)
            ck(f'{T} keyboard: listen at the tailpipe hears the hiss', 'hiss at the tailpipe' in pg.inner_text('#mkb-read'))
            ck(f'{T} keyboard focus ring visible (3 px outline)', pg.evaluate("(()=>{const cs=getComputedStyle(document.activeElement); return cs.outlineStyle==='solid' && parseFloat(cs.outlineWidth)>=3;})()"))
            # gamepad hook: GDPMechBay.shake(dx, dy)
            open_job(pg, 'PLY-OTR:LF', 'GDP-I4P-FWD-AT'); pg.click('.mkb-test[data-test="play:wheel"]'); pg.click('#mkb-watch button[data-v="outer_tr"]')
            r = pg.evaluate("(()=>{const r=GDPMechBay.shake(1,0); return r && {grip:r.grip, moves:r.moves, clunk:r.clunk};})()")
            ck(f'{T} GDPMechBay.shake(1,0) = hands at 3 and 9, outer tie rod moves', r == {'grip': '39', 'moves': 'outer_tr', 'clunk': True}, r)
            r = pg.evaluate("(()=>{const r=GDPMechBay.shake(0,-1); return r && {grip:r.grip, moves:r.moves};})()")
            ck(f'{T} GDPMechBay.shake(0,-1) = hands at 12 and 6, no play there', r == {'grip': '126', 'moves': None}, r)
            open_job(pg, 'COOL-CAP', 'GDP-I4P-FWD-AT'); pg.click('.mkb-test[data-test="cool:cap"]')
            ck(f'{T} shake() outside a play check does nothing (null)', pg.evaluate("GDPMechBay.shake(1,0)") is None)
            # full loop: scan, smoke, pinpoint, wrong repair, right repair, verify, XP + event
            pg.evaluate("localStorage.setItem('gdp-sim-xp', JSON.stringify({xp:0,jobs:0,fixed:0,streak:0,best:0,stars:0}))")
            open_job(pg, 'SMK-CAP', 'GDP-I4P-FWD-AT')
            pg.click('.mkb-test[data-test="scan"]'); ck(f'{T} loop: scan shows P0456 with its title (gold scan chip)', 'P0456' in pg.inner_text('#mkb-codes') and 'EVAP' in pg.inner_text('#mkb-codes') and pg.evaluate("getComputedStyle(document.querySelector('#mkb-codes .mkb-tool.gold')).backgroundImage.includes('gradient')"))
            pg.click('.mkb-test[data-test="smoke:evap"]')
            ck(f'{T} loop: EVAP smoke at 0.5 psi, sourced', '0.5 psi' in pg.inner_text('#mkb-read') and 'Sourced value' in pg.inner_text('#mkb-read'))
            pg.click('.mkb-spot[data-spot="canister"]'); ck(f'{T} loop: a dry spot says no smoke here', 'No smoke here' in pg.inner_text('#mkb-read'))
            pg.click('.mkb-spot[data-spot="cap"]'); ck(f'{T} loop: the cap pours smoke', 'Smoke pours out here' in pg.inner_text('#mkb-read'))
            ck(f'{T} loop: work notes logged', len(pg.query_selector_all('#mkb-notes li')) >= 3)
            pg.click('.mkb-rep[data-rid="vent_hose"]'); pg.click('#mkb-do'); ck(f'{T} loop: wrong repair is a comeback', 'Comeback' in pg.inner_text('#mkb-res'))
            pg.click('.mkb-rep[data-rid="fuel_cap"]'); pg.click('#mkb-do'); ck(f'{T} loop: right repair asks to verify', pg.is_visible('#mkb-verify'))
            pg.click('#mkb-verify'); pg.wait_for_selector('.mkb-win', state='attached')
            win = pg.inner_text('.mkb-win')
            ck(f'{T} loop: payout shows XP, verify, lesson and the test path', 'XP' in win and 'Verify' in win and 'What was wrong' in win and 'How to prove it' in win and '1 comeback' in win, win[:160])
            ck(f'{T} loop: verify is clean (no smoke, no codes)', 'No codes stored' in win and 'fills and holds' in win, win[:300])
            prof = pg.evaluate("JSON.parse(localStorage.getItem('gdp-sim-xp'))")
            ck(f'{T} loop: XP added to the Shop Bay profile (gdp-sim-xp)', prof['xp'] > 0 and prof['fixed'] == 1, prof)
            ev = pg.evaluate("(JSON.parse(localStorage.getItem('gdp-player')||'{}').ev||[]).filter(e=>e.k==='job'&&e.mech===1&&e.sys==='EVP').length")
            ck(f'{T} loop: job event logged through GDPPlayer.log (mech:1)', ev >= 1, ev)
            if SHOTS: shot(pg, f'loop-{tag}-payout.png', '.mkb-fix')
            ctx.close()
        # ---------------- reduced motion: static smoke, drips, wobble, fluid; needle at its end value
        if 'rm' in PARTS:
            ctx = br.new_context(viewport={'width': 1024, 'height': 1000}, reduced_motion='reduce'); pg = ctx.new_page(); pg.set_default_timeout(20000)
            pg.on('pageerror', lambda e: errs.append(f'rm pageerror: {e}'))
            open_job(pg, 'SMK-PCV', 'GDP-I4P-FWD-AT'); pg.click('.mkb-test[data-test="smoke:intake"]')
            ck('reduced motion: smoke drawn static', pg.evaluate("(()=>{const g=document.querySelector('#mkb-view .puffs'); return !!g && g.classList.contains('static') && getComputedStyle(g.querySelector('circle')).animationName==='none';})()"))
            open_job(pg, 'PLY-LINK:LF', 'GDP-I4P-FWD-AT'); pg.click('.mkb-test[data-test="play:link"]'); pg.click('#mkb-shake')
            ck('reduced motion: wobble replaced by a static double image + tag', pg.evaluate("(()=>{const p=document.querySelector('#mkb-view .pt.mv'); return !!p && p.classList.contains('still') && getComputedStyle(p).animationName==='none';})()") and 'moves' in pg.inner_text('#mkb-view').lower())
            if SHOTS: shot(pg, 'rm-1024-play-link-view.png', '#mkb-view')
            open_job(pg, 'COOL-LOWER', 'GDP-I4P-FWD-AT'); pg.click('.mkb-test[data-test="cool:pressurize"]'); pg.wait_for_timeout(150)
            ck('reduced motion: gauge needle at its end value at once', pg.evaluate("document.getElementById('mkb-needle').style.transform") == f'rotate({240*0.23}deg)' or '55.2' in pg.evaluate("document.getElementById('mkb-needle').style.transform"))
            pg.click('.mkb-test[data-test="cool:inspect"]')
            ck('reduced motion: drip drawn static', pg.evaluate("(()=>{const g=document.querySelector('#mkb-view .drips'); return !!g && g.classList.contains('static');})()"))
            open_job(pg, 'BLK-HG:1', 'GDP-I4P-FWD-AT'); pg.click('.mkb-test[data-test="block:sniff"]')
            ck('reduced motion: fluid yellow at once, no transition', pg.evaluate("(()=>{const f=document.getElementById('mkb-fluid'); return f.classList.contains('to-y') && getComputedStyle(f).transitionDuration==='0s';})()"))
            ctx.close()
finally:
    srv.terminate()
ck('0 console errors', not errs, errs[:8])
print(f'COUNT {P}/{P + F}')
sys.exit(1 if F else 0)
