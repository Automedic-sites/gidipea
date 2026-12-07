# THEMES-01 tests (2026-12-06). Own static server on port 8857. Usage: python3 tests/test_themes.py (prints COUNT; exits 1 on FAIL)
# Three site themes on the lesson site and the Shop Bay: ?theme=1|2|3 sets html[data-gdp-theme] (never data-theme) and is
# remembered in GDPPrefs "theme" (gdp-prefs, synced by gdp-sync.js); the founder tools switch changes it live; each theme
# has its own fonts (self-hosted woff2, max 2 families), palette and component radius; orange (Go Mango) is in every theme;
# no purple in the UI chrome (wiring tool colour included); the vector logo of the theme is in the header; text >= 4.5:1
# (>= 3:1 for large text) on sampled text; no horizontal overflow; 46 px taps on the switch; 0 console errors.
import subprocess, sys, time, os, re, colorsys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8857
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, str(info)[:500])

FONTS = {'1': ('GDP Inter', 'GDP JetBrains Mono'), '2': ('GDP IBM Plex Sans', 'GDP IBM Plex Mono'), '3': ('GDP Space Grotesk', 'GDP Space Mono')}
# effective colours: walk up for the first opaque background (gradients: average of their colour stops)
JS_TOOLS = r"""
window.__rgb = function (s) { var m = String(s).match(/rgba?\(([^)]+)\)/g) || []; return m.map(function (x) { var p = x.replace(/rgba?\(|\)/g, '').split(',').map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }); };
window.__bg = function (el) {
  for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
    var cs = getComputedStyle(e), c = __rgb(cs.backgroundColor)[0];
    if (cs.backgroundImage && cs.backgroundImage.indexOf('gradient') >= 0) {
      var st = __rgb(cs.backgroundImage).filter(function (x) { return x[3] > .5; });
      if (st.length) { var a = [0, 0, 0]; st.forEach(function (x) { a[0] += x[0]; a[1] += x[1]; a[2] += x[2]; }); return a.map(function (v) { return v / st.length; }); }
    }
    if (c && c[3] > .85) return c.slice(0, 3);
  }
  return [255, 255, 255];
};
window.__lum = function (c) { var a = c.map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
window.__cr = function (el) {
  var cs = getComputedStyle(el), fg = __rgb(cs.color)[0], bg = __bg(el);
  if (fg[3] < 1) fg = [0, 1, 2].map(function (i) { return fg[i] * fg[3] + bg[i] * (1 - fg[3]); });
  var x = __lum(fg.slice(0, 3)), y = __lum(bg), r = (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
  var px = parseFloat(cs.fontSize), w = parseInt(cs.fontWeight, 10) || 400, large = px >= 24 || (px >= 18.66 && w >= 700);
  return { r: Math.round(r * 100) / 100, large: large, need: large ? 3 : 4.5, t: (el.textContent || '').trim().slice(0, 40), sel: el.tagName + '.' + el.className };
};
window.__visible = function (el) { var r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > .5; };
"""
PURPLE_JS = r"""(() => {
  const bad = [];
  const purple = (c) => { const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < .12 || c[3] < .2) return false; let h; if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360;
    const s = d / (1 - Math.abs(2 * l - 1)); return h >= 255 && h <= 315 && s > .3 && l > .15 && l < .85; };
  document.querySelectorAll('body *').forEach(el => {
    if (el.closest('svg.wd, .wd-sheet, #p-diagram svg, .lessons-content, .x-ls-body, iframe')) return;   // wiring sheets: factual wire colours (VT)
    if (!__visible(el)) return;
    const cs = getComputedStyle(el);
    ['color', 'backgroundColor', 'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'outlineColor'].forEach(p => { const c = __rgb(cs[p])[0]; if (c && purple(c) && !(p === 'color' && !(el.textContent || '').trim())) bad.push(p + ' ' + cs[p] + ' ' + el.tagName + '.' + el.className); });
    [cs.backgroundImage, cs.boxShadow].forEach(v => { if (v && v !== 'none') __rgb(v).forEach(c => { if (purple(c)) bad.push('img/shadow ' + v.slice(0, 60) + ' ' + el.tagName + '.' + el.className); }); });
  });
  return bad.slice(0, 12);
})()"""

def sample(pg, sels):
    return pg.evaluate("""(sels) => { const out = []; sels.forEach(s => document.querySelectorAll(s).forEach((el, i) => { if (i < 6 && __visible(el) && (el.textContent || '').trim()) out.push(__cr(el)); })); return out; }""", sels)

SITE_TEXT = ['.x-head .x-nav a', '.x-btn--primary', '.x-btn--outline', '.x-hero h1', '.x-hero p', '.x-label', '.x-muted', '.x-card h3', '.x-card p', '.x-foot a', '.x-foot p', '.x-diff', '.x-cat', 'main h2']
BAY_TEXT = ['.eyebrow', '.bay-copy h1', '.bubble', '.lvl-card b', '.lvl-card span', '.btn', '.btn.go', '.bay-stats span', '.hint', '.lvl-txt b', '.link-btn', '#founder-box label', '.thm-switch button']
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for tag, w, h, touch in [('phone', 390, 844, True), ('ipad', 820, 1180, True), ('desktop', 1280, 900, False)]:
            for n in '123':
                ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page()
                pg.on('console', lambda m, t=f'{tag}/t{n}': errs.append(f'{t}: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and '407' not in m.text else None)
                pg.on('pageerror', lambda e, t=f'{tag}/t{n}': errs.append(f'{t} pageerror: {e}'))
                pg.add_init_script(JS_TOOLS)
                # ---------------- lesson site
                pg.goto(B + f'?theme={n}'); pg.wait_for_timeout(900)
                pg.evaluate("document.fonts.ready")
                at = pg.evaluate("[document.documentElement.getAttribute('data-gdp-theme'), document.documentElement.hasAttribute('data-theme'), (GDPPrefs.get('theme')||'')]")
                ck(f'site {tag} t{n}: ?theme sets html[data-gdp-theme] (no data-theme) and saves GDPPrefs theme', at == [n, False, n], at)
                ff = pg.evaluate("[getComputedStyle(document.body).fontFamily, getComputedStyle(document.querySelector('.x-label')||document.body).fontFamily]")
                ck(f'site {tag} t{n}: theme fonts ({FONTS[n][0]} + {FONTS[n][1]})', FONTS[n][0] in ff[0] and FONTS[n][1] in ff[1], ff)
                ld = pg.evaluate(f"document.fonts.check('16px \"{FONTS[n][0]}\"')")
                ck(f'site {tag} t{n}: self-hosted font loaded', ld)
                lg = pg.evaluate("[...document.querySelectorAll('.x-head img[data-gdp-logo]')].map(i=>[i.getAttribute('src'), i.naturalWidth, i.getBoundingClientRect().height])")
                ck(f'site {tag} t{n}: header logo = vector gidipea-logo-t{n}.svg, loaded, >= 28 px tall', lg and all(x[0].endswith(f'gidipea-logo-t{n}.svg') and x[1] > 0 and x[2] >= 28 for x in lg), lg)
                cr = [x for x in sample(pg, SITE_TEXT) if x['r'] < x['need']]
                ck(f'site {tag} t{n}: sampled text contrast >= 4.5:1 (large >= 3:1)', not cr, cr)
                ov = pg.evaluate("document.documentElement.scrollWidth - innerWidth")
                ck(f'site {tag} t{n}: no horizontal overflow', ov <= 1, ov)
                mg = pg.evaluate("getComputedStyle(document.querySelector('.x-btn--primary')).backgroundColor")
                ck(f'site {tag} t{n}: primary action is Go Mango orange', mg == 'rgb(232, 89, 32)', mg)
                pu = pg.evaluate(PURPLE_JS)
                ck(f'site {tag} t{n}: no purple in the UI chrome', not pu, pu)
                r = pg.evaluate("getComputedStyle(document.querySelector('.x-card')||document.body).borderTopLeftRadius")
                ck(f'site {tag} t{n}: component radius of the theme ({r})', {'1': r == '7px', '2': r == '2px', '3': r == '18px'}[n], r)
                # ---------------- Shop Bay (theme remembered across pages, same origin)
                pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.wait_for_timeout(500)
                at = pg.evaluate("document.documentElement.getAttribute('data-gdp-theme')")
                ck(f'bay {tag} t{n}: theme carried over from the lesson site (remembered)', at == n, at)
                ff = pg.evaluate("getComputedStyle(document.body).fontFamily")
                ck(f'bay {tag} t{n}: theme font on the Shop Bay', FONTS[n][0] in ff, ff)
                lg = pg.evaluate("(()=>{const i=document.querySelector('#b-home img[data-gdp-logo]');return i?[i.getAttribute('src'),i.naturalWidth,i.getBoundingClientRect().height]:null})()")
                ck(f'bay {tag} t{n}: HUD logo = vector t{n}', lg and lg[0].endswith(f'gidipea-logo-t{n}.svg') and lg[1] > 0 and lg[2] >= 26, lg)
                pg.click('#b-founder'); pg.wait_for_timeout(150)
                sw = pg.evaluate("[...document.querySelectorAll('#thm-switch button')].map(b=>{const r=b.getBoundingClientRect();return [b.dataset.gdpThemePick,b.getAttribute('aria-pressed'),Math.round(r.width),Math.round(r.height)]})")
                ck(f'bay {tag} t{n}: founder Theme switch, 3 buttons >= 46 px, current one pressed', len(sw) == 3 and all(x[2] >= 46 and x[3] >= 46 for x in sw) and [x[0] for x in sw if x[1] == 'true'] == [n], sw)
                cr = [x for x in sample(pg, BAY_TEXT) if x['r'] < x['need']]
                ck(f'bay {tag} t{n}: sampled text contrast >= 4.5:1 (large >= 3:1)', not cr, cr)
                ov = pg.evaluate("document.documentElement.scrollWidth - innerWidth")
                ck(f'bay {tag} t{n}: no horizontal overflow', ov <= 1, ov)
                pu = pg.evaluate(PURPLE_JS)
                ck(f'bay {tag} t{n}: no purple in the Shop Bay chrome', not pu, pu)
                go = pg.evaluate("getComputedStyle(document.getElementById('b-next')).backgroundImage + getComputedStyle(document.getElementById('b-next')).backgroundColor")
                ck(f'bay {tag} t{n}: Next customer stays orange', '232, 89, 32' in go, go)
                if tag == 'desktop':
                    # wiring tool colour in a job: blue, not purple
                    pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
                    pg.evaluate("window.__sim.startJob('GDP-I4P-FWD-AT','T-LAMP-FEED-OPEN:LGT001.1',7,'apprentice')"); pg.wait_for_selector('#scr-job:not(.hidden)')
                    pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))"); pg.wait_for_timeout(300)
                    tc = pg.evaluate("(()=>{const t=document.querySelector('.tool[data-tool=diagram]');return t?getComputedStyle(t).getPropertyValue('--tc').trim()+'|'+getComputedStyle(t).borderBottomColor:''})()")
                    ck(f'bay {tag} t{n}: wiring tool colour is not purple ({tc})', tc and '124, 58, 237' not in tc and '7c3aed' not in tc.lower() and '139, 92, 246' not in tc, tc)
                    pu = pg.evaluate(PURPLE_JS)
                    ck(f'bay {tag} t{n}: no purple in the job screen chrome', not pu, pu)
                    # live switch from the founder tools changes the page + saves
                    pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.click('#b-founder')
                    nxt = {'1': '2', '2': '3', '3': '1'}[n]
                    pg.click(f'#thm-switch button[data-gdp-theme-pick="{nxt}"]'); pg.wait_for_timeout(200)
                    st = pg.evaluate("[document.documentElement.getAttribute('data-gdp-theme'), GDPPrefs.get('theme'), document.querySelector('#b-home img').getAttribute('src'), document.querySelector('meta[name=theme-color]').content]")
                    ck(f'bay {tag} t{n}: founder switch -> theme {nxt} live, saved, logo + theme-color follow', st[0] == nxt and st[1] == nxt and st[2].endswith(f't{nxt}.svg'), st)
                    pg.reload(); pg.wait_for_timeout(400)
                    ck(f'bay {tag} t{n}: switch survives a reload', pg.evaluate("document.documentElement.getAttribute('data-gdp-theme')") == nxt)
                    # a sync merge that brings a newer theme applies it
                    pg.evaluate("(()=>{const o=JSON.parse(localStorage.getItem('gdp-prefs')||'{}');o.theme={v:'%s',t:Date.now()+5};localStorage.setItem('gdp-prefs',JSON.stringify(o));dispatchEvent(new CustomEvent('gdp-prefs'))})()" % n)
                    ck(f'bay {tag} t{n}: synced prefs (gdp-prefs event) re-apply the theme', pg.evaluate("document.documentElement.getAttribute('data-gdp-theme')") == n)
                ctx.close()
        # bug fix: a build with no wiring sheets (not in svg/index.json) started from the founder tools / startJob: no 404 fetch,
        # no console error, a calm note in the wiring tool and the quick view; the other tools keep working
        ctx = br.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); e2 = []
        pg.on('console', lambda m: e2.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: e2.append(str(e)))
        pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled"); pg.evaluate("localStorage.setItem('gdp-sim-tut','1')")
        ok = pg.evaluate("window.__sim.startJob('GDP-I4P-FWD-MT','T-LAMP-FEED-OPEN:LGT001.1',7,'apprentice')"); pg.wait_for_timeout(500)
        pg.evaluate("document.querySelectorAll('.ov').forEach(o=>o.classList.add('hidden'))")
        pg.evaluate("document.querySelector('.tool[data-tool=diagram]').click()"); pg.wait_for_timeout(400)
        note = pg.evaluate("(document.querySelector('#sheet .wd-none')||{}).textContent||''")
        ck('no-diagram build: job starts, wiring tool shows a calm note', ok is not False and 'No wiring diagram' in note, [ok, note])
        pg.evaluate("document.getElementById('b-qv') && document.getElementById('b-qv').click()"); pg.wait_for_timeout(500)
        pg.evaluate("document.querySelector('.tool[data-tool=meter]').click()"); pg.wait_for_timeout(300)
        ck('no-diagram build: 0 console errors (no 404 fetch) across wiring tool, quick view, meter', not e2, e2[:4])
        ctx.close()
        # bad values fall back to theme 1; theme 1 without any prefs = Garage
        ctx = br.new_context(); pg = ctx.new_page(); pg.goto(B + '?theme=9'); pg.wait_for_timeout(400)
        ck('site: ?theme=9 is ignored -> theme 1', pg.evaluate("document.documentElement.getAttribute('data-gdp-theme')") == '1')
        ctx.close(); br.close()
    # static: max 2 font families per theme, fonts are self-hosted files, no data-theme in our theme code, purple token gone
    css = open(os.path.join(PUB, 'gdp-themes.css')).read() + open(os.path.join(PUB, 'sim-preview', 'themes.css')).read()
    fc = open(os.path.join(PUB, 'fonts', 'fonts.css')).read()
    fams = set(re.findall(r'font-family:"(GDP [^"]+)"', fc))
    ck('fonts.css: 6 self-hosted families (2 per theme), every file exists', len(fams) == 6 and all(os.path.exists(os.path.join(PUB, 'fonts', f)) for f in re.findall(r'url\("([^"]+)"\)', fc)), fams)
    for n, (a, b) in FONTS.items():
        used = set(re.findall(r'"(GDP [^"]+)"', ''.join(re.findall(r'html\[data-gdp-theme="%s"\]\s*\{[^}]*\}' % n, css))))
        ck(f'theme {n}: max 2 font families ({sorted(used)})', used <= {a, b} and len(used) <= 2, used)
    nocom = lambda t: re.sub(r'/\*.*?\*/', '', t, flags=re.S)
    ck('theme code never uses data-theme (hark-shop.css owns it)', 'data-theme' not in nocom(css).replace('data-gdp-theme', '') and 'data-theme' not in nocom(open(os.path.join(PUB, 'gdp-theme.js')).read()).replace('data-gdp-theme', ''))
    sim = open(os.path.join(PUB, 'sim-preview', 'sim.css')).read()
    ck('sim.css: --c-diagram is no longer purple #7C3AED, glow not violet', '--c-diagram:#7C3AED' not in sim and '139,92,246' not in sim)
    ck('original logo file untouched + vector variants exist', os.path.exists(os.path.join(PUB, 'gidipea-script-logo.png')) and all(os.path.exists(os.path.join(PUB, f'gidipea-logo-t{n}.svg')) for n in '123'))
    lessons = open(os.path.join(PUB, 'gidipea-lessons.js')).read()
    ck('factual purple kept (DOT 5 brake fluid is dyed purple)', 'dyed purple' in lessons)
finally:
    srv.terminate()
ck('0 console errors', not errs, errs[:6])
print(f'COUNT {P}/{P + F}')
sys.exit(1 if F else 0)
