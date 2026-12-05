import subprocess, time, sys, json
import os as _os
ROOT=_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
PUB=_os.path.join(ROOT,'public')
OUT=_os.path.join(ROOT,'tests','out')+'/'
_os.makedirs(OUT,exist_ok=True)
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
errors, results = [], {}
SHOTS=OUT+'sim/'; _os.makedirs(SHOTS,exist_ok=True)
def run(pg, label):
    pg.on('console', lambda m: errors.append(f'{label} console.{m.type}: {m.text}') if m.type in ('error','warning') else None)
    pg.on('pageerror', lambda e: errors.append(f'{label} pageerror: {e}'))
    pg.on('requestfailed', lambda r: errors.append(f'{label} requestfailed: {r.url}'))
    pg.goto('http://localhost:8765/sim-preview/'); pg.wait_for_function("document.querySelectorAll('#fault option').length > 10")
    results[label+' robots'] = pg.get_attribute('meta[name=robots]', 'content')
    return pg
with sync_playwright() as p:
    b = p.chromium.launch()
    # Desktop: faulted, deterministic: V6D GWM fault with seed 3
    pg = run(b.new_page(viewport={'width':1440,'height':1000}), 'desktop')
    pg.select_option('#cfg', 'GDP-I4P-FWD-AT'); pg.select_option('#fault', 'random'); pg.fill('#seed', '42'); pg.click('#start')
    pg.wait_for_selector('#sheet svg g.tp')
    results['complaint'] = pg.inner_text('#complaint')
    # tap a test point on STR-01
    pg.click('#cond button[data-c="KOEO"]')
    pg.locator('#sheet g.tp[data-tp="TP-STR-01"] circle.tp-hit').first.click(force=True)
    results['dmm after tap'] = pg.inner_text('#dmm')
    pg.click('#b-scan'); pg.wait_for_timeout(200)
    results['scan status'] = pg.inner_text('#st-status'); results['scan codes tab'] = pg.inner_text('#st-body')[:400]
    results['mil on'] = 'on' in pg.get_attribute('#st-mil','class')
    pg.click('.st-tab[data-st="mods"]'); results['scan modules'] = pg.inner_text('#st-body')[:300]
    pg.click('.st-tab[data-st="ff"]'); results['ff'] = pg.inner_text('#st-body')[:200]
    # NET-01 sheet, key off, measure TP-NET-02
    pg.click('#sheet-tabs button[data-sheet="NET-01"]'); pg.wait_for_selector('#sheet svg[data-sheet="NET-01"]')
    pg.click('#cond button[data-c="key_off"]')
    pg.locator('#sheet g.tp[data-tp="TP-NET-02"] rect.tp-row').first.click(force=True)
    results['dmm NET-02'] = pg.inner_text('#dmm')
    # continuity via probe field
    pg.click('#mode button[data-m="cont"]'); pg.fill('#probe', 'CONT:SP202#NET003~BCM-A/26'); pg.click('#b-measure')
    results['dmm CONT'] = pg.inner_text('#dmm-v')
    # TBD check: try a GDI injector? just check a tap in res mode
    pg.click('#mode button[data-m="res"]')
    # wrong repair then right repair
    pg.select_option('#r-action', 'replace'); pg.select_option('#r-target', 'BCM'); pg.click('#b-repair')
    results['repair1'] = pg.inner_text('#repair-out')
    pg.select_option('#r-action', 'repair_wire'); pg.select_option('#r-target', 'NET003'); pg.click('#b-repair')
    results['repair2'] = pg.inner_text('#repair-out')
    pg.click('#b-clear'); pg.click('#b-drive'); pg.click('#b-scan')
    results['scan after fix'] = pg.inner_text('#st-status')
    pg.click('#b-score'); results['score'] = pg.inner_text('#score-out')[:300]
    pg.click('#b-reveal'); results['reveal'] = pg.inner_text('#reveal-out')[:500]
    results['reveal marks'] = pg.evaluate("document.querySelectorAll('#sheet .rv-path, #sheet .rv-fault').length")
    results['log'] = pg.inner_text('#log')
    # desktop screenshot: fresh scenario state with a reading shown
    pg.click('#cond button[data-c="KOEO"]'); pg.click('#mode button[data-m="tp"]')
    pg.click('#sheet-tabs button[data-sheet="STR-01"]'); pg.wait_for_selector('#sheet svg[data-sheet="STR-01"]')
    pg.evaluate("document.getElementById('bench').scrollIntoView()"); pg.evaluate("window.scrollBy(0,-20)"); pg.screenshot(path=SHOTS+'desktop.png', full_page=False)
    # V8 MT sanity
    pg.select_option('#cfg', 'GDP-V8G-RWD-MT'); pg.select_option('#fault', 'random'); pg.fill('#seed', '5'); pg.click('#start'); pg.wait_for_selector('#sheet svg[data-config="GDP-V8G-RWD-MT"] g.tp')
    pg.locator('#sheet g.tp[data-tp="TP-STR-01"] rect.tp-row').first.click(force=True); results['v8 complaint/dmm'] = pg.inner_text('#complaint')+' | '+pg.inner_text('#dmm-v')
    # scan tool shot: V6 HS-CAN short
    pg.select_option('#cfg', 'GDP-V6D-AWD-AT'); pg.select_option('#fault', 'F-NET-HSSHORT-01'); pg.fill('#seed', '7'); pg.click('#start'); pg.wait_for_selector('#sheet svg g.tp')
    pg.click('#b-scan'); pg.wait_for_timeout(200); pg.evaluate("(()=>{const r=document.getElementById('scantool').getBoundingClientRect();window.scrollBy(0,r.top-40)})()"); pg.wait_for_timeout(100); bb=pg.locator('#scantool').bounding_box(); pg.screenshot(path=SHOTS+'scan-tool.png', clip={'x':bb['x']-24,'y':bb['y']-20,'width':bb['width']+48,'height':bb['height']+44})
    pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path=SHOTS+'desktop-full.png', full_page=True)
    # healthy sheet check: no fault classes in any healthy sheet loaded
    # iPad
    ip = b.new_context(viewport={'width':820,'height':1180}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg2 = run(ip.new_page(), 'ipad')
    pg2.select_option('#cfg', 'GDP-V6D-AWD-AT'); pg2.select_option('#fault', 'F-NET-HSSHORT-01'); pg2.fill('#seed', '7'); pg2.tap('#start')
    pg2.wait_for_selector('#sheet svg g.tp')
    results['ipad healthy sheet fault-class count'] = pg2.evaluate("document.querySelectorAll('#sheet .fault').length")
    pg2.tap('#b-scan')
    pg2.locator('#sheet g.tp[data-tp="TP-STR-01"] circle.tp-dot').first.tap(force=True)
    results['ipad dmm'] = pg2.inner_text('#dmm-v') + ' ' + pg2.inner_text('#dmm-j')
    pg2.evaluate("window.scrollTo(0,0)"); pg2.screenshot(path=SHOTS+'ipad.png', full_page=False)
    pg2.screenshot(path=SHOTS+'ipad-full.png', full_page=True)
    pg2.tap('#b-reveal'); pg2.tap('#b-faultsheet'); pg2.wait_for_timeout(500)
    results['ipad fault sheet after reveal'] = pg2.evaluate("document.querySelectorAll('#sheet .fault').length")
    b.close()
srv.terminate()
print(json.dumps(results, indent=1)); print('ERRORS:', errors)
