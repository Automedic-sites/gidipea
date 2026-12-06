"""2026-12-05 human-review checks: learn-it -> prove-it loop, shared rank, daily work orders, deep links, quiz review, jump bar, terms, leads, search, overflow and tap targets."""
import os as _os
ROOT=_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
PUB=_os.path.join(ROOT,'public')
OUT=_os.path.join(ROOT,'tests','out')+'/'
_os.makedirs(OUT,exist_ok=True)
import subprocess, sys, time, json
from playwright.sync_api import sync_playwright
PORT=8773
srv=subprocess.Popen([sys.executable,'-m','http.server',str(PORT),'--directory',PUB],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
B='http://localhost:%d/'%PORT; R={}; F=[]; E=[]
def ck(n,c,i=''):
    R[n]='PASS' if c else 'FAIL '+str(i)
    if not c: F.append(n)
def att(p,l):
    p.add_locator_handler(p.locator('#gp-bdlg'), lambda loc: p.click('#gp-bok'))  # GAM-02: a player dismisses the badge pop-up
    p.on('console',lambda m: E.append(l+': '+m.text) if m.type=='error' and '407' not in m.text else None)
    p.on('pageerror',lambda e: E.append(l+' pageerror: '+str(e)))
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


SMALL="""() => { const out=[]; document.querySelectorAll('a[href], button, select, input, [role=button]').forEach(b=>{ const r=b.getBoundingClientRect(); if(!r.width||!r.height) return; const cs=getComputedStyle(b); if(cs.visibility==='hidden'||b.closest('[hidden],.hidden,dialog:not([open])')) return;
  if(b.matches('.x-term, .x-lr-sec a, .x-co a, p a, dd a, li a, .x-crumb a, .w-learn a, .qh .hint a')) return; if(r.height<44||r.width<44) out.push((b.id||b.className||b.tagName)+' '+(b.textContent||'').trim().slice(0,20)+' '+Math.round(r.width)+'x'+Math.round(r.height)); }); return out.slice(0,12); }"""
with sync_playwright() as pw:
    br=pw.chromium.launch()
    for (w,h,lab) in [(375,812,'phone'),(820,1180,'ipad'),(1280,900,'desktop')]:
        c=br.new_context(viewport={'width':w,'height':h},has_touch=w<1000,is_mobile=w<1000); p=c.new_page(); att(p,lab)
        for v in ['home','learn','library','profile','lesson/GDP-ELEC-104']:
            p.goto(B+'#'+v); p.wait_for_timeout(700)
            p.evaluate("document.querySelectorAll('.x-reveal').forEach(e=>e.classList.add('is-in'))")
            sw=p.evaluate('document.documentElement.scrollWidth')
            ck(f'{lab} {v} no overflow',sw<=w,sw)
            sm=p.evaluate(SMALL); ck(f'{lab} {v} tap targets',not sm,sm)
        p.goto(B+'sim-preview/'); p.wait_for_function("!document.getElementById('b-next').disabled"); p.wait_for_timeout(300)
        sw=p.evaluate('document.documentElement.scrollWidth'); ck(f'{lab} shop bay no overflow',sw<=w,sw)
        sm=p.evaluate(SMALL); ck(f'{lab} shop bay tap targets',not sm,sm)
        c.close()
    # ---- the loop on iPad
    c=br.new_context(viewport={'width':820,'height':1180},has_touch=True,is_mobile=True); p=c.new_page(); att(p,'loop')
    p.goto(B); p.evaluate('localStorage.clear()'); p.reload(); p.wait_for_timeout(800)
    ck('nav has Shop Bay link', p.locator('a[href="sim-preview/"]').count()>=3)
    ck('hero CTA names lesson 1', 'Shop Safety' in p.inner_text('#hero-go'), p.inner_text('#hero-go'))
    ck('home daily work orders', p.locator('#hub-daily .gp-ch').count()==3)
    ck('home section letters sequential', [t for t in p.eval_on_selector_all('[data-view=home] [data-seclbl]','els=>els.filter(e=>getComputedStyle(e.closest(".x-sec")).display!=="none").map(e=>e.textContent[0])')]==['A','B','C'], p.eval_on_selector_all('[data-seclbl]','e=>e.map(x=>x.textContent)'))
    ck('hud shows level', p.inner_text('#x-hud').strip().startswith('1'))
    p.click('#hero-go'); p.wait_for_timeout(600)
    ck('hero opens FND-101 deep link', p.evaluate('location.hash')=='#lesson/GDP-FND-101', p.evaluate('location.hash'))
    # 2026-12-05 (UX-GAME-01 run): the FND-101 video premiered at 10:00 AM EST today, so by design the lesson now opens on Watch
    # (index.html: setMode(... Date.now() >= releaseMs ? "watch" : "read")). Same intent: Reading before the premiere, Watch after.
    rel=p.evaluate("(window.GDP_VIDEOS['GDP-FND-101']||{}).releaseMs||0"); live=p.evaluate('Date.now()')>=rel
    ck('premiere -> opens on Reading before release, Watch after', p.get_attribute('#tab-watch' if live else '#tab-read','aria-selected')=='true')
    if live: p.click('#tab-read'); p.wait_for_timeout(300)
    ck('jump bar present', p.locator('#ls-read .x-jump button[data-jump]').count()>=7)
    ck('terms wrapped', p.locator('#ls-read .x-term').count()>=5, p.locator('#ls-read .x-term').count())
    ck('TWA/IDLH explained', 'IDLH' in p.inner_text('#ls-gloss') or 'TWA' in p.inner_text('#ls-gloss'))
    t=p.locator('#ls-read .x-term').first; t.scroll_into_view_if_needed(); t.click(); p.wait_for_timeout(150)
    ck('term tooltip opens', p.locator('.x-tip').count()==1)
    p.mouse.click(5,300); p.wait_for_timeout(100)
    p.click('#tab-slides')
    for i in range(8): p.click('#ls-next') if p.is_enabled('#ls-next') else None; p.wait_for_timeout(60)
    p.wait_for_timeout(400)
    ck('study logged', p.evaluate("GDPPlayer.tally().study")>=1)
    ck('quest step 1 done', p.evaluate("GDPPlayer.quest('GDP-FND-101').steps[0].done"))
    p.click('#tab-quiz')
    for i in range(5):
        ans=p.evaluate("i=>GDP_LESSONS['GDP-FND-101'].quiz[i].answer",i)
        p.locator('#ls-quiz .x-opt').nth((ans+1)%4 if i==0 else ans).click(); p.locator('#ls-quiz [data-q=next]').click(); p.wait_for_timeout(80)
    txt=p.inner_text('#ls-quiz')
    ck('quiz pass mark shown', 'passed' in txt.lower(), txt[:200]); ck('quiz review misses', 'Review what you missed (1)' in txt.replace('REVIEW WHAT YOU MISSED','Review what you missed'), txt[:300])
    ck('prove-it link', p.locator('#ls-quiz a[href^="sim-preview/?level=apprentice"]').count()==1)
    # deep link reload
    p.goto(B+'#lesson/GDP-ELEC-104'); p.wait_for_timeout(700)
    ck('deep link reload opens lesson', 'Starting' in p.inner_text('#h-lesson-t'), p.inner_text('#h-lesson-t'))
    href=p.get_attribute('#ls-quest a','href'); ck('lesson quest practice link', href and 'sys=STR' in href, href)
    # Shop Bay prove-it
    p.goto(B+'sim-preview/?level=apprentice&sys=STR&from=GDP-ELEC-104'); p.wait_for_function("!document.getElementById('b-next').disabled")
    ck('prove-it banner', p.is_visible('#bay-want') and 'Starting Systems' in p.inner_text('#bay-want'), p.inner_text('#bay-want'))
    ck('bay daily', p.locator('#bay-daily .gp-ch').count()==3)
    xp_before=p.inner_text('#xp-txt'); ck('shared rank includes lesson XP', xp_before.split(' ')[0]!='0', xp_before)
    p.click('#b-next'); p.wait_for_selector('#ov-tut:not(.hidden)'); p.click('#tut-skip'); p.wait_for_timeout(300)
    rv=p.evaluate("window.__sim.scenario.reveal()")
    sysj=p.evaluate("(()=>{const f=__sim.scenario.reveal().fault,t=f.target||{},cm=__sim.scenario.E.cm(__sim.scenario.cm.id);return t.circuit&&cm.circuits[t.circuit]?cm.circuits[t.circuit].system:t.component&&cm.components[t.component]?cm.components[t.component].system:'?'})()")

    # leads: Chassis ground takes the BLACK lead
    p.click('#t-meter'); p.wait_for_timeout(200)
    p.locator('#pb .fx[data-pt="CHASSIS"]').click(); p.wait_for_timeout(100)
    ck('ground goes to BLACK', p.evaluate("__sim.state.pb.black")=='CHASSIS' and not p.evaluate("__sim.state.pb.red"), p.evaluate("JSON.stringify(__sim.state.pb)"))
    # search ignores the system chip
    p.locator('#m-sys .chip').nth(2).click(); p.fill('#m-search','battery'); p.wait_for_timeout(100)
    ck('search covers all systems', p.locator('#m-list .ck').count()>0 and 'Searching every system' in p.inner_text('#m-sys'))
    p.fill('#m-search','')
    p.click('#b-ask'); ck('hint 1 says how', 'proof comes from' in p.inner_text('#bubble') or 'scan' in p.inner_text('#bubble').lower(), p.inner_text('#bubble'))
    ck('ask label advances', 'Hint 2' in p.inner_text('#ask-what'), p.inner_text('#ask-what'))
    for st in rv['solution_path']: do_step(p, st, True)
    fx=rv['fix'][0]; repair(p, fx['action'], fx['target'], True)
    p.wait_for_selector('#ov-win:not(.hidden)'); p.wait_for_timeout(600)
    ck('win: learn-it link', '#lesson/GDP-ELEC-104' in (p.get_attribute('#w-learn a','href') or ''), p.inner_html('#w-learn')[:200])
    ck('win: daily shown', p.locator('#w-daily .gp-ch').count()==3)
    ev=p.evaluate("GDPPlayer.events().filter(e=>e.k==='job')[0]"); ck('job is a starting fault', ev and ev['sys']=='STR', (ev, rv['fault']['id']))
    ck('quest proved', p.evaluate("GDPPlayer.quest('GDP-ELEC-104').steps[2].done"))
    ck('daily fix challenge counted', p.evaluate("GDPPlayer.tally().fix")==1)
    ck('toast shown', p.locator('.gp-toast').count()>=1, p.locator('.gp-toast').count())
    p.screenshot(path=OUT+'6-win-ipad.png')
    # level-up pops 1.7 s after the win (sim.js finish); wait for it instead of racing it (2026-12-06: the race made this flaky)
    try: p.wait_for_selector('#ov-lvlup:not(.hidden)', timeout=2500)
    except Exception: pass
    if p.is_visible('#ov-lvlup'): p.click('#lu-ok')
    p.click('#w-lvlpick button[data-lvl=tech]')
    ck('next-job level switch', 'Tech' in p.inner_text('#w-next'), p.inner_text('#w-next'))
    p.click('#w-next'); p.wait_for_selector('#scr-job:not(.hidden)'); p.wait_for_timeout(300)
    ck('next job is Tech', p.inner_text('#tk-lvl')=='Tech', p.inner_text('#tk-lvl'))
    rv2=p.evaluate("__sim.scenario.reveal()")
    wrong='HORN' if rv2['fix'][0]['target']!='HORN' else 'WIPER'
    if repair(p,'replace',wrong,True):
        p.wait_for_selector('#ov-comeback:not(.hidden)'); ck('wrong repair -> comeback', True); p.click('#cb-ok')
    for st in rv2['solution_path']: do_step(p, st, True)
    fx=rv2['fix'][0]; repair(p, fx['action'], fx['target'], True); p.wait_for_selector('#ov-win:not(.hidden)')
    ck('tech job closed after comeback', 'Fixed' in p.inner_text('#win-title') or 'fix' in p.inner_text('#win-title').lower(), p.inner_text('#win-title'))
    # back on the site
    p.goto(B+'#profile'); p.wait_for_timeout(800)
    ck('garage: rank path + quest board', p.locator('#garage-x .gp-ranks li').count()==7 and p.locator('#garage-x .x-plist li').count()==p.evaluate('Object.keys(window.GDP_LESSONS).length'))  # CONTENT-02: 20 -> 26 lessons, counted from the data
    ck('garage: weekly challenges card (GAM-01)', p.locator('#garage-weekly .gp-ch').count()==3 and p.locator('#garage-weekly [role=progressbar]').count()==3 and 'resets monday' in p.inner_text('#garage-weekly').lower())
    ck('garage: badges grid (GAM-02)', p.locator('#garage-badges .gp-b').count()>=18 and p.locator('#garage-badges .gp-b.is-on').count()>=1)
    p.screenshot(path=OUT+'7-garage-ipad.png', full_page=True)
    p.goto(B+'#learn'); p.wait_for_timeout(700)
    ck('roadmap quest marks', p.locator('.x-mod__q').count()>=1)
    ck('learn next box', p.is_visible('#road-next'))
    p.goto(B+'#library'); p.wait_for_timeout(500)
    ck('library status badges', p.locator('#lib-grid .x-libst').count()==p.evaluate('Object.keys(window.GDP_LESSONS).length'))  # CONTENT-02: counted from the data
    # GAM-02: unlock pop-up for an existing player (no auto-dismiss here): one summary dialog, focus on its button, Escape closes
    c=br.new_context(viewport={'width':375,'height':812},has_touch=True,is_mobile=True); p=c.new_page()
    p.on('console',lambda m: E.append('badge: '+m.text) if m.type=='error' and '407' not in m.text else None)
    p.goto(B); p.evaluate("localStorage.clear(); localStorage.setItem('gdp-sim-xp', JSON.stringify({xp:900,jobs:7,fixed:6,streak:5,best:5,stars:15}))"); p.reload(); p.wait_for_timeout(1500)
    ck('badge pop-up: one dialog for several unlocks', p.locator('#gp-bdlg [role=dialog]').count()==1 and 'badges' in p.inner_text('#gp-bt'))
    ck('badge pop-up: focus on its button, >= 46 px', p.evaluate("document.activeElement && document.activeElement.id")=='gp-bok' and p.locator('#gp-bok').bounding_box()['height']>=46)
    p.screenshot(path=OUT+'8-badge-popup-phone.png')
    p.keyboard.press('Escape'); p.wait_for_timeout(200)
    ck('badge pop-up: Escape closes, not shown again', p.locator('#gp-bdlg').count()==0 and (p.reload() or p.wait_for_timeout(1200) or p.locator('#gp-bdlg').count()==0))
    c.close()
    br.close()
srv.terminate()
print(json.dumps(R,indent=0)); print('COUNT',sum(v=='PASS' for v in R.values()),'of',len(R)); print('FAILS',F); print('ERRORS',E)
json.dump({'results':R,'fails':F,'errors':E},open(OUT+'review-results.json','w'),indent=1)
