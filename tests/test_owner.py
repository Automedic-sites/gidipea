# OWNER-LINK-01 tests (2026-12-06): "Owner portal" link, owners only (client-side visibility), on the lesson site's account
# menu and the Shop Bay HUD. Firebase cannot sign in inside the test sandbox, so the test drives the hook the Firebase block
# calls (GDPOwner.set(email) on sign-in, set(null) on sign-out) and checks the wiring is in index.html.
# Own static server on port 8833. Usage: python3 tests/test_owner.py   (prints COUNT; exits 1 on any FAIL)
import subprocess, sys, time, os, re
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8833
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, info)
src = open(os.path.join(PUB, 'index.html')).read(); cfg = open(os.path.join(PUB, 'owner-config.js')).read()
ck('owner-config: OWNER_PORTAL_URL is relative (no host)', re.search(r"OWNER_PORTAL_URL:\s*'(/[^'/][^']*|/)'", cfg) is not None)
ck('owner-config: both owner emails listed + a marked empty slot for the future owner', 'ntginvests@gmail.com' in cfg and 'automedicflorida1@gmail.com' in cfg and "'' // <- FUTURE OWNER EMAIL" in cfg)
ck('owner-config: no secrets (no private keys / tokens)', not re.search(r'(PRIVATE KEY|secret\s*[:=]|token\s*[:=]|ghp_|AKIA)', cfg, re.I))
ck('OWNER-PORTAL.md exists and names the project, the file and portal-side access control', all(k in open(os.path.join(ROOT, 'OWNER-PORTAL.md')).read() for k in ('gidipea-869ee', 'public/owner-config.js', 'verifyIdToken', 'security rules')))
ck('lesson site: Firebase block reports sign-in and sign-out to GDPOwner', src.count('GDPOwner.set(') >= 3 and 'GDPOwner.set(u.email' in src)
ck('lesson site: config + link script load before firebase-config.js', src.index('owner-config.js') < src.index('owner-link.js') < src.index('firebase-config.js'))
ck('Firebase config + sign-in code untouched (popup + redirect fallback still there)', 'signInWithPopup' in src and 'signInWithRedirect' in src and 'firebase-config.js' in src)
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for tag, w, h, touch in [('phone', 375, 812, True), ('ipad', 820, 1180, True), ('desktop', 1280, 900, False)]:
            ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); pg.set_default_timeout(10000)
            pg.on('console', lambda m, t=tag: errs.append(f'{t}: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and '407' not in m.text and 'gstatic' not in m.text else None)
            pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
            pg.goto(B + '#home'); pg.wait_for_timeout(600)
            ck(f'{tag} lesson site: link exists in the account menu, hidden for a guest', pg.evaluate("(()=>{const a=document.querySelector('#user-menu [data-owner-link]'); return !!a && a.hidden;})()"))
            ck(f'{tag} the empty future-owner slot matches nobody', pg.evaluate("GDPOwner.isOwner('') === false && GDPOwner.isOwner('  ') === false"))
            pg.evaluate("GDPOwner.set('someone@example.com')")
            ck(f'{tag} non-owner signed in: link hidden', pg.evaluate("document.querySelector('#user-menu [data-owner-link]').hidden"))
            pg.evaluate("GDPOwner.set('NtgInvests@gmail.com')")
            ck(f'{tag} owner signed in (any case): link shown', not pg.evaluate("document.querySelector('#user-menu [data-owner-link]').hidden"))
            href = pg.evaluate("document.querySelector('#user-menu [data-owner-link]').getAttribute('href')")
            ck(f'{tag} link is relative ({href})', href.startswith('/') and not href.startswith('//'), href)
            # open the account menu the way a player does, then measure the item
            pg.evaluate("document.getElementById('user').hidden=false; document.getElementById('user-menu').classList.add('is-open')")
            r = pg.evaluate("(()=>{const r=document.querySelector('#user-menu [data-owner-link]').getBoundingClientRect(); return [r.width,r.height];})()")
            ck(f'{tag} lesson site: menu item >= 46 px tall', r[1] >= 46 and r[0] >= 46, r)
            ck(f'{tag} label reads Owner portal', 'Owner portal' in pg.inner_text('#user-menu [data-owner-link]'))
            pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
            ck(f'{tag} Shop Bay: owner (same-origin session) sees the HUD link', pg.evaluate("(()=>{const a=document.getElementById('hud-owner'); return !!a && !a.hidden && a.offsetParent!==null;})()"))
            r = pg.evaluate("(()=>{const r=document.getElementById('hud-owner').getBoundingClientRect(); return [r.width,r.height];})()")
            ck(f'{tag} Shop Bay: HUD link >= 46 px', r[0] >= 46 and r[1] >= 46, r)
            ck(f'{tag} Shop Bay: link href relative to the domain', pg.evaluate("document.getElementById('hud-owner').getAttribute('href')") == '/portal/')
            ck(f'{tag} Shop Bay: no horizontal overflow with the link', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
            pg.goto(B + '#home'); pg.wait_for_timeout(300); pg.evaluate("GDPOwner.set(null)")
            ck(f'{tag} sign-out: link hidden and stored email cleared', pg.evaluate("document.querySelector('#user-menu [data-owner-link]').hidden && !localStorage.getItem('gdp-auth-email')"))
            pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
            ck(f'{tag} Shop Bay after sign-out: link hidden', pg.evaluate("document.getElementById('hud-owner').hidden"))
            ctx.close()
        br.close()
finally:
    srv.terminate()
ck('0 console errors', not errs, errs[:6])
print(f'COUNT: {P} pass of {P + F}')
sys.exit(1 if F else 0)
