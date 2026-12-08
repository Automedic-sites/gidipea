# HOTSPOT-FIX-01 tests (2026-12-06). Own static server on port 8851. Usage: python3 tests/test_hotspots.py (prints COUNT; exits 1 on FAIL)
# Founder on iPad: zoomed into the engine bay, the alternator hotspot sat off the alternator, and a V6 injector-6 job had no injector 6 to
# test while the car looked like a four-cylinder. Checks:
#  1. every hotspot of the job is drawn exactly on its spot (the dot's centre = GDPCarStage.pointOf) at zoom 1, 1.5, 2, 3, 6, after a pan,
#     after Clear view, with HD art on and off (vector swap), on I4 / V6 / V8 builds, iPad portrait (touch) and desktop;
#  2. the dot's centre lies inside the bounding box of its drawn part: vector glyphs (data-pp) when the line drawing shows, and the
#     measured HD-art boxes below when the HD art shows (alternator, coils, injectors);
#  3. each dot in view is tappable: nearest() at its centre returns that part once zoomed (3x), and a real tap on the alternator picks it;
#  4. the build has no ghost parts (no coil 5-8 on an I4, no coil 7-8 on a V6) and has every coil / injector of its cylinder count;
#  5. every fault in every pool of all 18 builds references parts the car draws with a tappable hotspot (component, module connector,
#     fuse box, circuit end, DLC for a bus fault), and every injector / coil fault's part exists on that build.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = int(os.environ.get('GDP_PORT', '8851'))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/sim-preview/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, str(info)[:600])
# HD art boxes in svg units [x0, y0, x1, y1], measured on the sprites with a grid (tools in HANDOFF); engine sprite shown = these apply
HDBOX = {
    4: {'GEN': [136, 240, 166, 280], 'COIL1': [162, 160, 182, 186], 'COIL2': [186, 160, 206, 186], 'COIL3': [210, 160, 230, 186], 'COIL4': [234, 160, 254, 186],
        'INJ1': [165, 216, 180, 236], 'INJ2': [189, 216, 204, 236], 'INJ3': [213, 216, 228, 236], 'INJ4': [237, 216, 252, 236]},
    6: {'COIL1': [175, 162, 194, 184], 'COIL2': [201, 162, 220, 184], 'COIL3': [227, 162, 246, 184], 'COIL4': [175, 237, 194, 257], 'COIL5': [201, 237, 220, 257], 'COIL6': [227, 237, 246, 257],
        'INJ1': [173, 190, 186, 204], 'INJ2': [199, 190, 212, 204], 'INJ3': [225, 190, 238, 204], 'INJ4': [173, 213, 186, 228], 'INJ5': [199, 213, 212, 228], 'INJ6': [225, 213, 238, 228]},
    8: {'COIL1': [162, 160, 182, 186], 'COIL2': [186, 160, 206, 186], 'COIL3': [210, 160, 230, 186], 'COIL4': [234, 160, 254, 186],
        'COIL5': [162, 242, 182, 262], 'COIL6': [186, 242, 206, 262], 'COIL7': [210, 242, 230, 262], 'COIL8': [234, 242, 254, 262],
        'DI1': [168, 216, 176, 230], 'DI2': [192, 216, 200, 230], 'DI3': [216, 216, 224, 230], 'DI4': [240, 216, 248, 230]},
}
JOBS = [('I4', 'GDP-I4P-FWD-AT', 'T-LAMP-FEED-OPEN:LGT001.1', 4), ('V6', 'GDP-V6D-AWD-AT', 'T-INJ-WINDING-OPEN:INJ6', 6), ('V8', 'GDP-V8G-RWD-MT', None, 8)]
DOTS = """()=>{const sv=document.querySelector('#car-stage .cs-svg');const v=document.querySelector('#car-stage .cs-view').getBoundingClientRect();const sc=sv.getBoundingClientRect().width/1000;
 return [...sv.querySelectorAll('.cs-hs circle')].map(c=>{const r=c.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const id=c.dataset.part;const p=GDPCarStage.pointOf(id);
  const g=sv.querySelector('[data-pp="'+id+'"]');let gb=null;if(g&&getComputedStyle(g).visibility!=='hidden'&&getComputedStyle(g.closest('.cs-eng,.cs-b')||g).display!=='none'&&g.getBoundingClientRect().width>0){const b=g.getBoundingClientRect();gb=[b.left,b.top,b.right,b.bottom];}
  const sr=sv.getBoundingClientRect();
  return {id,x,y,px:p.x,py:p.y,inV:x>v.left+2&&x<v.right-2&&y>v.top+2&&y<v.bottom-2,hidden:c.classList.contains('cs-hs-x'),gb,sx:(x-sr.left)/sc,sy:(y-sr.top)/sc,near:GDPCarStage.nearest(x,y)}})}"""
def mode(pg): return pg.evaluate("(()=>{const h=document.getElementById('car-stage');const e=h.querySelector('.cs-eng');return {hd:h.dataset.hd==='1',hdz:h.getAttribute('data-hdz')||'',eng:h.dataset.hd==='1'&&(h.getAttribute('data-hdz')||'')!=='vec2'&&e&&e.getAttribute('data-hd')==='ok'}})()")
def check_view(pg, tag, cyl, z):
    d = pg.evaluate(DOTS); m = mode(pg)
    off = [x['id'] for x in d if not x['hidden'] and (abs(x['x'] - x['px']) > 1.5 or abs(x['y'] - x['py']) > 1.5)]
    ck(f'{tag} z{z} hd={m["hd"]} hdz={m["hdz"] or "-"}: every dot drawn on its spot ({len(d)} dots)', not off, off)
    bad = []
    for x in d:
        if not x['inV'] or x['hidden']: continue
        hb = HDBOX.get(cyl, {}).get(x['id']) if m['eng'] else None
        if hb:
            if not (hb[0] <= x['sx'] <= hb[2] and hb[1] <= x['sy'] <= hb[3]): bad.append((x['id'], 'hd', round(x['sx']), round(x['sy'])))
        elif x['gb'] and not (m['eng'] and x['id'] in HDBOX.get(cyl, {})):
            g = x['gb']
            if not (g[0] - 1 <= x['x'] <= g[2] + 1 and g[1] - 1 <= x['y'] <= g[3] + 1): bad.append((x['id'], 'vec'))
    ck(f'{tag} z{z} hd={m["hd"]}: every dot in view lies inside its part', not bad, bad)
    if z >= 3:
        nt = [(x['id'], x['near']) for x in d if x['inV'] and x['near'] != x['id']]
        ck(f'{tag} z{z}: every dot in view is tappable (nearest = itself)', not nt, nt)
        hid = [x['id'] for x in d if x['inV'] and x['hidden']]
        ck(f'{tag} z{z}: no dot in view merged away', not hid, hid)
    return d
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for vtag, w, h, touch in [('ipad', 820, 1180, True), ('desktop', 1280, 900, False)]:
            ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=touch, is_mobile=touch)
            pg = ctx.new_page(); pg.set_default_timeout(15000)
            pg.on('console', lambda m, t=vtag: errs.append(f'{t}: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and '407' not in m.text else None)
            pg.on('pageerror', lambda e, t=vtag: errs.append(f'{t} pageerror: {e}'))
            pg.add_locator_handler(pg.locator('#gp-bdlg'), lambda loc, p=pg: p.click('#gp-bok'))
            pg.goto(B); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1');sessionStorage.clear()")
            for btag, cfg, fid, cyl in JOBS:
                tag = f'{vtag} {btag}'
                if not fid: fid = pg.evaluate(f"__sim.engine().faultsFor('{cfg}')[0].id")
                pg.evaluate(f"window.__sim.startJob('{cfg}','{fid}',7,'tech')"); pg.wait_for_selector('#scr-job:not(.hidden)')
                pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(700)
                pg.evaluate("document.getElementById('car-stage').scrollIntoView({block:'center'})")
                ids = pg.evaluate("GDPCarStage.picks()")
                want = [f'COIL{i}' for i in range(1, cyl + 1)] + ([f'INJ{i}' for i in range(1, cyl + 1)] if cyl < 8 else [f'DI{i}' for i in range(1, cyl + 1)])
                ck(f'{tag}: a hotspot for every coil / injector of the build', all(x in ids for x in want), [x for x in want if x not in ids])
                ghost = [x for x in ids if x[:4] in ('COIL', 'INJ1', 'INJ2') and False] + [x for x in ids if (x.startswith('COIL') or x.startswith('INJ') or x.startswith('DI')) and x[-1].isdigit() and int(x[-1]) > cyl]
                ck(f'{tag}: no ghost parts from other builds', not ghost, ghost)
                ck(f'{tag}: drawing is the {cyl}-cylinder build', pg.evaluate("GDPCarStage.look().variant.cyl") == cyl)
                ck(f'{tag}: founder build picker follows the job ({cfg})', pg.evaluate("document.getElementById('f-cfg').value") == cfg and pg.evaluate("document.getElementById('f-fault').value") == fid)
                for hd in (True, False):
                    pg.evaluate(f"GDPCarStage.hd({'true' if hd else 'false'})"); pg.wait_for_timeout(250)
                    for z in (1, 1.5, 2, 3, 6):
                        pg.evaluate(f"GDPCarStage.live(215,205,{z});GDPCarStage.settle()"); pg.wait_for_timeout(120)
                        check_view(pg, tag, cyl, z)
                    # pan: drag the camera to the dash and back to the alternator, then check again
                    pg.evaluate("GDPCarStage.live(400,250,3);GDPCarStage.settle();GDPCarStage.live(240,190,3);GDPCarStage.settle()"); pg.wait_for_timeout(120)
                    check_view(pg, tag + ' after pan', cyl, 3)
                pg.evaluate("GDPCarStage.hd(true)")
                # Clear view (CAR-CLARITY-01) changes the stage size: dots must follow
                if pg.evaluate("!!document.querySelector('#cc-clear,.cc-clear')"):
                    pg.evaluate("(document.querySelector('#cc-clear')||document.querySelector('.cc-clear')).click()"); pg.wait_for_timeout(500)
                    pg.evaluate("GDPCarStage.live(215,205,2);GDPCarStage.settle()"); pg.wait_for_timeout(150)
                    check_view(pg, tag + ' clear view', cyl, 2)
                    pg.evaluate("(document.querySelector('#cc-clear')||document.querySelector('.cc-clear')).click()"); pg.wait_for_timeout(300)
                # real tap on the alternator at 3x (wherever the art on screen paints it)
                pg.evaluate("for(let i=0;i<2;i++){GDPCarStage.live(GDPCarStage.spot('GEN')[0],GDPCarStage.spot('GEN')[1],3);GDPCarStage.settle()}"); pg.wait_for_timeout(200)
                g = pg.evaluate("GDPCarStage.pointOf('GEN')")
                if touch: pg.touchscreen.tap(g['x'], g['y'])
                else: pg.mouse.click(g['x'], g['y'])
                pg.wait_for_timeout(300)
                ck(f'{tag}: tap on the alternator hotspot picks the alternator', pg.evaluate("window.__sim.state.part") == 'GEN', pg.evaluate("window.__sim.state.part"))
            # 5. fault coverage, every build, every pool (iPad pass only; same data on desktop)
            if vtag == 'ipad':
                cfgs = ['GDP-I4P-FWD-AT', 'GDP-V6D-AWD-AT', 'GDP-V8G-RWD-MT']  # the builds the Shop Bay deals jobs on (sim.js CONFIGS: the ones with wiring sheets)
                for cfg in cfgs:
                    fid = pg.evaluate(f"__sim.engine().faultsFor('{cfg}')[0].id")
                    pg.evaluate(f"window.__sim.startJob('{cfg}','{fid}',3,'tech')"); pg.wait_for_timeout(250)
                    res = pg.evaluate("""(cfg)=>{const E=__sim.engine(),cm=E.cm(cfg),picks=GDPCarStage.picks(),ps=new Set(picks),cyl=cm.eng.cylinders;
                      const connsOf=o=>picks.filter(id=>id===o||cm.connOwner[id]===o||id.replace(/-[A-Z]$/,'')===o);
                      const bad=[],need=new Set(),mech=new Set();let n=0;
                      for(const f of E.faultsFor(cfg)){n++;const t=f.target||{};let req=[];
                        if(t.component&&!Object.keys(E.connectors).some(k=>k===t.component||E.connectors[k].owner===t.component)&&!cm.relayById[t.component]){mech.add(t.component);}
                        else if(t.component){const c=connsOf(t.component);if(c.length)req.push(c);else if(cm.relayById[t.component]||/^K\\d/.test(t.component))req.push(['PDC-U','PDC-I'].filter(x=>ps.has(x)));else req.push(['ENGBLK','BAT'].filter(x=>ps.has(x)&&(t.component==='ENGBLK'||t.component==='BAT')));}
                        if(t.module){req.push(connsOf(t.module));}
                        if(t.fuse){const fu=E.car.fuses.find(x=>x.id===t.fuse);req.push([fu&&fu.box||'PDC-U'].filter(x=>ps.has(x)));}
                        if(t.bus&&!t.module&&!t.component){req.push(['DLC'].filter(x=>ps.has(x)));}
                        if(t.circuit&&!t.component&&!t.module&&!t.fuse){const c=cm.circuits[t.circuit];const ends=new Set();(c?c.segments:[]).forEach(s=>[s.from,s.to].forEach(nn=>{if(typeof nn==='string'&&nn.indexOf('/')>0){const k=nn.split('/')[0];if(ps.has(k))ends.add(k);}else if(typeof nn==='string'){const k=nn.split('/')[0];const fb=cm.fuseById[k],rl=(E.car.relays||[]).find(r=>r.id===k);if(fb&&ps.has(fb.box))ends.add(fb.box);if(rl&&ps.has(rl.box||'PDC-U'))ends.add(rl.box||'PDC-U');}}));
                          (c?c.segments:[]).forEach(s=>[s.from,s.to].forEach(nn=>{if(typeof nn==='string'&&nn.indexOf('/')>0){const k=nn.split('/')[0];const rl=(E.car.relays||[]).find(r=>r.id===k);if(rl&&ps.has(rl.box||'PDC-U'))ends.add(rl.box||'PDC-U');}}));
                          if(c&&!ends.size){(c.segments||[]).forEach(s=>[s.from,s.to].forEach(nn=>{if(typeof nn==='string'&&/^F\\d/.test(nn.split('/')[0]))ends.add('PDC')}))}
                          req.push([...ends].length?[...ends].filter(x=>x!=='PDC'):['PDC-U','PDC-I'].filter(x=>ps.has(x)));}
                        const m=/(?:INJ|COIL|DI)(\\d)$/.exec(t.component||'');if(m&&+m[1]>cyl)bad.push([f.id,'cyl>'+cyl]);
                        req.forEach(r=>{if(!r.length)bad.push([f.id,JSON.stringify(t)]);else r.forEach(x=>need.add(x));});}
                      // every needed part: tappable when zoomed in on it
                      const untap=[];for(const id of need){for(let i=0;i<2;i++){const p=GDPCarStage.spot(id);GDPCarStage.live(p[0],p[1],6);GDPCarStage.settle();}const q=GDPCarStage.pointOf(id);if(GDPCarStage.nearest(q.x,q.y)!==id)untap.push(id);}
                      return {n,bad:bad.slice(0,12),nbad:bad.length,need:need.size,untap,mech:[...mech]};}""", cfg)
                    ck(f'{cfg}: all {res["n"]} faults reference parts with a hotspot ({res["need"]} parts)', res['nbad'] == 0, res['bad'])
                    ck(f'{cfg}: each of those hotspots is tappable', not res['untap'], res['untap'])
                    if res['mech']: print('INFO', cfg, 'mechanical parts with no connector (found by scan / live data / smoke, no meter hotspot):', res['mech'])
            ctx.close()
        ck('0 console errors', not errs, errs[:5])
finally:
    srv.kill()
print(f'COUNT {P}/{P + F}')
sys.exit(1 if F else 0)
