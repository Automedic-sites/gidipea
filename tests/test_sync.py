# SIGNIN-SYNC-01 tests (2026-12-06): Sign in in the lesson-site header on tablets, the Shop Bay account chip, and account
# progress sync (public/gdp-sync.js) end to end in the browser.
# Firebase cannot sign in inside the test sandbox (gstatic answers 407 here), so the sign-in and Firestore parts run against a
# small in-page fake of the Firebase compat API (FAKE below: auth state, Google popup, users/{uid} get / set). The fake only
# stands in for Google's servers; the page code under test is the real index.html / signin.js / gdp-sync.js.
# Merge rules themselves are unit-tested in node: tests/test_sync_merge.js.
# Own static server on port 8841. Usage: python3 tests/test_sync.py   (prints COUNT; exits 1 on any FAIL)
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public'); PORT = 8841
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); B = f'http://localhost:{PORT}/'
P = F = 0; errs = []
def ck(name, ok, info=''):
    global P, F
    if ok: P += 1; print('PASS', name)
    else: F += 1; print('FAIL', name, info)

FAKE = r"""
(() => {
  const listeners = []; let cur = null;
  window.__fs = { docs: {}, writes: [], gets: 0, fail: false };
  const remote = localStorage.getItem('__test_remote'); if (remote) window.__fs.docs['users/u-test'] = JSON.parse(remote);
  if (localStorage.getItem('__test_fail')) window.__fs.fail = true;
  function Auth() {}
  Auth.prototype.onAuthStateChanged = function (cb) { listeners.push(cb); setTimeout(() => cb(cur), 0); return () => {}; };
  Auth.prototype.getRedirectResult = function () { return Promise.resolve(null); };
  Auth.prototype.signInWithPopup = function () { window.__fbSignIn(); return Promise.resolve({ user: cur }); };
  Auth.prototype.signInWithRedirect = function () { return Promise.resolve(); };
  Auth.prototype.signOut = function () { cur = null; listeners.forEach(f => f(null)); return Promise.resolve(); };
  const auth = new Auth();
  const fb = {
    apps: [], initializeApp(c) { const a = { name: '[DEFAULT]', options: c }; fb.apps.push(a); return a; }, app() { return fb.apps[0]; },
    auth: Object.assign(function () { return auth; }, { GoogleAuthProvider: function () {} }),
    firestore: Object.assign(function () {
      return { collection: (c) => ({ doc: (id) => ({
        get() { window.__fs.gets++; if (window.__fs.fail) return Promise.reject(Object.assign(new Error('unavailable'), { code: 'unavailable' }));
          const d = window.__fs.docs[c + '/' + id]; return Promise.resolve({ exists: !!d, data: () => d }); },
        set(v) { if (window.__fs.fail) return Promise.reject(new Error('unavailable')); window.__fs.docs[c + '/' + id] = v; window.__fs.writes.push(v); return Promise.resolve(); }
      }) }) };
    }, { setLogLevel() {}, FieldValue: { serverTimestamp() { return 'SERVER_TS'; } } })
  };
  window.__fbSignIn = function () { cur = { uid: 'u-test', email: 'tester@example.com', displayName: 'Tess Tech', photoURL: null }; listeners.forEach(f => f(cur)); };
  Object.defineProperty(window, 'firebase', { configurable: true, get() { return fb; }, set() { /* gstatic copy (407 here) never replaces the fake */ } });
})();
"""
REMOTE = {'v': 1, 'tut': True, 'updatedAt': 1,
          'lessons': json.dumps({'v': 1, 'lessons': {'GDP-ELEC-101': {'quiz': True, 'best': 5, 'total': 5, 't': 50}}, 'days': ['2026-12-01']}),
          'player': json.dumps({'v': 1, 'ev': [{'d': '2026-12-01', 'k': 'quiz', 'id': 'GDP-ELEC-101', 's': 5, 'n': 5, 't': 50}], 'claimed': {}, 'bonus': 0}),
          'sim': json.dumps({'xp': 500, 'jobs': 11, 'fixed': 9, 'streak': 1, 'best': 3, 'stars': 20})}
LOCAL_GUEST = json.dumps({'v': 1, 'lessons': {'GDP-FND-101': {'slides': True, 't': 99}}, 'days': ['2026-12-05']})
LOCAL_SIM = json.dumps({'xp': 120, 'jobs': 14, 'fixed': 4, 'streak': 2, 'best': 4, 'stars': 6})

def on_console(tag):
    return lambda m: errs.append(f'{tag}: {m.text}') if m.type == 'error' and '407' not in m.text and 'ERR_' not in m.text else None

try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        # ---------------------------------------------------------------- 1. lesson-site header button by width
        for tag, w, h, touch, want in [('phone 375', 375, 812, True, False), ('iPad portrait 768', 768, 1024, True, True), ('iPad 820', 820, 1180, True, True),
                                       ('iPad landscape 1024', 1024, 768, True, True), ('iPad landscape 1180', 1180, 820, True, True), ('desktop 1280', 1280, 900, False, True)]:
            ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); pg.set_default_timeout(10000)
            pg.on('console', on_console(tag)); pg.on('pageerror', lambda e, t=tag: errs.append(f'{t} pageerror: {e}'))
            pg.goto(B + '#home'); pg.wait_for_timeout(500)
            r = pg.evaluate("(()=>{const b=document.querySelector('.x-head .x-signin-d'); const r=b.getBoundingClientRect(); return {vis: b.offsetParent!==null && r.width>0, w:r.width, h:r.height, right:r.right, txt:b.textContent.trim()};})()")
            if want:
                ck(f'{tag}: header Sign in button visible', r['vis'], r)
                ck(f'{tag}: header Sign in >= 46 px tall and wide', r['h'] >= 46 and r['w'] >= 46, r)
                ck(f'{tag}: header Sign in inside the viewport', r['right'] <= w + 0.5, r)
            else:
                ck(f'{tag}: phone header unchanged (Sign in lives in the drawer)', not r['vis'], r)
            ck(f'{tag}: drawer Sign in kept', pg.evaluate("!!document.querySelector('#drawer [data-signin]')"))
            ck(f'{tag}: no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
            if want:
                pg.click('.x-head .x-signin-d'); pg.wait_for_timeout(200)
                ck(f'{tag}: header button opens the Google sign-in dialog', pg.evaluate("document.getElementById('signin').open && !!document.getElementById('g-signin')"))
                pg.keyboard.press('Escape')
                pg.evaluate("G.setUser(true)")
                ck(f'{tag}: header button hidden once signed in', pg.evaluate("document.querySelector('.x-head .x-signin-d').offsetParent===null"))
                pg.evaluate("G.setUser(false)")
            ctx.close()

        # ---------------------------------------------------------------- 2. Shop Bay chip, guest
        for tag, w, h, touch in [('phone 375', 375, 812, True), ('iPad 820', 820, 1180, True), ('iPad landscape 1180', 1180, 820, True), ('desktop 1280', 1280, 900, False)]:
            ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); pg.set_default_timeout(15000)
            pg.on('console', on_console('bay ' + tag)); pg.on('pageerror', lambda e, t=tag: errs.append(f'bay {t} pageerror: {e}'))
            pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
            c = pg.evaluate("(()=>{const b=document.getElementById('hud-acct'); const r=b.getBoundingClientRect(), hr=document.getElementById('b-help').getBoundingClientRect(); return {vis:b.offsetParent!==null, w:r.width, h:r.height, right:r.right, top:r.top, bottom:r.bottom, helpLeft:hr.left, inHud: !!b.closest('#hud'), txt:b.innerText.trim(), state:b.dataset.state};})()")
            ck(f'bay {tag}: account chip in the HUD and visible', c['vis'] and c['inHud'], c)
            ck(f'bay {tag}: chip >= 46 px', c['w'] >= 46 and c['h'] >= 46, c)
            ck(f'bay {tag}: chip does not overlap the help button and fits the screen', c['right'] <= c['helpLeft'] + 0.5 and c['right'] <= w, c)
            ck(f'bay {tag}: guest chip says Sign in', c['state'] == 'out' and (c['txt'] == 'Sign in' if w > 600 else pg.evaluate("document.getElementById('hud-acct').getAttribute('aria-label').startsWith('Sign in')")), c)
            ck(f'bay {tag}: guest page does not load Firebase (guest mode as before)', pg.evaluate("![...document.scripts].some(s=>/gstatic|firebase-config/.test(s.src)) && typeof firebase==='undefined'"))
            ck(f'bay {tag}: no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
            if tag == 'iPad 820':
                # in a job the HUD holds the clock and diagram too; the chip must still fit
                pg.click('#b-next'); pg.wait_for_timeout(1500)
                ov = pg.evaluate("(()=>{const o=document.querySelector('.overlay:not(.hidden) button'); if(o) o.click(); return 1;})()")
                pg.wait_for_timeout(600)
                c2 = pg.evaluate("(()=>{const b=document.getElementById('hud-acct').getBoundingClientRect(); const hud=document.getElementById('hud'); const kids=[...hud.children].filter(e=>e.offsetParent!==null && e!==document.getElementById('hud-acct') && !e.classList.contains('gx-trk')).map(e=>e.getBoundingClientRect()); const hit=kids.some(r=>!(r.right<=b.left+0.5||r.left>=b.right-0.5||r.bottom<=b.top+0.5||r.top>=b.bottom-0.5)); return {w:b.width,h:b.height,hit:hit,inJob:document.body.classList.contains('in-job')};})()")
                ck('bay iPad 820 in a job: chip still >= 46 px and overlaps no HUD control', c2['w'] >= 46 and c2['h'] >= 46 and not c2['hit'], c2)
                ck('bay iPad 820 in a job: no horizontal overflow', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
                pg.screenshot(path=os.path.join(ROOT, 'tests', 'out', 'sync-bay-ipad-job.png'))
            else:
                pg.screenshot(path=os.path.join(ROOT, 'tests', 'out', f'sync-bay-{w}.png'))
            ctx.close()

        # ---------------------------------------------------------------- 3. Shop Bay sign-in + sync against the fake
        ctx = br.new_context(viewport={'width': 820, 'height': 1180}, has_touch=True, is_mobile=True); pg = ctx.new_page(); pg.set_default_timeout(15000)
        pg.on('console', on_console('bay sync')); pg.on('pageerror', lambda e: errs.append(f'bay sync pageerror: {e}'))
        pg.add_init_script(FAKE)
        pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
        pg.evaluate(f"localStorage.clear(); localStorage.setItem('gdp-progress-guest', {json.dumps(LOCAL_GUEST)}); localStorage.setItem('gdp-sim-xp', {json.dumps(LOCAL_SIM)}); localStorage.setItem('__test_remote', {json.dumps(json.dumps(REMOTE))});")
        pg.reload(); pg.wait_for_function("!document.getElementById('b-next').disabled")
        xp0 = pg.inner_text('#xp-txt')
        pg.click('#hud-acct'); pg.wait_for_timeout(300)
        g = pg.evaluate("(()=>{const b=document.getElementById('ha-google'); if(!b) return null; const r=b.getBoundingClientRect(); return {h:r.height, vis:!document.getElementById('ha-pop').hidden};})()")
        ck('bay: chip opens a card with Continue with Google (>= 46 px)', bool(g) and g['vis'] and g['h'] >= 46, g)
        pg.wait_for_function("typeof firebase==='object' && firebase.apps.length>0")
        pg.click('#ha-google')
        pg.wait_for_function("GDPSync.state()==='synced'")
        ck('bay: signed-in chip shows the avatar initial', pg.evaluate("document.getElementById('hud-acct').dataset.state==='in' && document.querySelector('#hud-acct .ha-av').textContent.trim()==='T'"))
        sim = pg.evaluate("JSON.parse(localStorage.getItem('gdp-sim-xp'))")
        ck('bay: account Shop Bay profile merged into this device (xp 500, jobs 14, fixed 9, stars 20)', sim['xp'] == 500 and sim['jobs'] == 14 and sim['fixed'] == 9 and sim['stars'] == 20, sim)
        ck('bay: HUD re-read the merged profile (XP text changed)', pg.inner_text('#xp-txt') != xp0, [xp0, pg.inner_text('#xp-txt')])
        les = pg.evaluate("JSON.parse(localStorage.getItem('gdp-progress-u-test'))")
        ck('bay: account lessons + this device\'s guest lessons both in the player\'s store', 'GDP-ELEC-101' in les['lessons'] and 'GDP-FND-101' in les['lessons'], les)
        ck('bay: gdp-progress-key points at the signed-in player', pg.evaluate("localStorage.getItem('gdp-progress-key')") == 'gdp-progress-u-test')
        ck('bay: guest store left in place (remove nothing)', pg.evaluate("!!localStorage.getItem('gdp-progress-guest')"))
        wr = pg.evaluate("window.__fs.writes.slice(-1)[0]")
        ck('bay: merged progress written back to users/{uid}', bool(wr) and json.loads(wr['sim'])['jobs'] == 14 and 'GDP-FND-101' in json.loads(wr['lessons'])['lessons'] and wr['tut'] is True, wr and wr.get('sim'))
        n0 = pg.evaluate("window.__fs.writes.length")
        pg.evaluate("(()=>{const p=JSON.parse(localStorage.getItem('gdp-sim-xp')); p.xp+=25; p.jobs+=1; localStorage.setItem('gdp-sim-xp', JSON.stringify(p)); GDPSync.touch();})()")
        pg.wait_for_function(f"window.__fs.writes.length > {n0}", timeout=8000)
        ck('bay: a change is pushed after the debounce', json.loads(pg.evaluate("window.__fs.writes.slice(-1)[0].sim"))['xp'] == 525)
        pg.click('#hud-acct'); pg.wait_for_timeout(200)
        ck('bay: account card says progress is saved to the account', 'saved to your account' in pg.inner_text('#ha-pop'))
        so = pg.evaluate("document.getElementById('ha-out').getBoundingClientRect().height")
        ck('bay: Sign out button >= 46 px', so >= 46, so)
        pg.click('#ha-out'); pg.wait_for_timeout(300)
        ck('bay: signed out: chip back to Sign in, guest progress key, sync off', pg.evaluate("document.getElementById('hud-acct').dataset.state==='out' && localStorage.getItem('gdp-progress-key')==='gdp-progress-guest' && GDPSync.state()==='off'"))
        ck('bay: signed out: local copies kept (remove nothing)', pg.evaluate("JSON.parse(localStorage.getItem('gdp-sim-xp')).xp") == 525)
        ctx.close()

        # ---------------------------------------------------------------- 4. Firestore unavailable: silent local fallback
        ctx = br.new_context(viewport={'width': 1180, 'height': 820}, has_touch=True, is_mobile=True); pg = ctx.new_page(); pg.set_default_timeout(15000)
        pg.on('console', on_console('bay offline')); pg.on('pageerror', lambda e: errs.append(f'bay offline pageerror: {e}'))
        pg.add_init_script(FAKE)
        pg.goto(B + 'sim-preview/'); pg.wait_for_function("!document.getElementById('b-next').disabled")
        pg.evaluate(f"localStorage.clear(); localStorage.setItem('gdp-sim-xp', {json.dumps(LOCAL_SIM)}); localStorage.setItem('__test_fail','1');")
        pg.reload(); pg.wait_for_function("!document.getElementById('b-next').disabled")
        pg.click('#hud-acct'); pg.wait_for_function("typeof firebase==='object' && firebase.apps.length>0"); pg.click('#ha-google')
        pg.wait_for_function("GDPSync.state()==='local'")
        ck('Firestore down: falls back to local, progress untouched', pg.evaluate("JSON.parse(localStorage.getItem('gdp-sim-xp')).xp") == 120)
        ck('Firestore down: still signed in, chip says saved on this device', pg.evaluate("document.getElementById('hud-acct').dataset.state==='in' && /on this device/.test(document.getElementById('hud-acct').title)"))
        ctx.close()

        # ---------------------------------------------------------------- 5. lesson site sign-in + sync against the fake
        ctx = br.new_context(viewport={'width': 1024, 'height': 768}, has_touch=True, is_mobile=True); pg = ctx.new_page(); pg.set_default_timeout(15000)
        pg.on('console', on_console('site sync')); pg.on('pageerror', lambda e: errs.append(f'site sync pageerror: {e}'))
        pg.add_init_script(FAKE)
        pg.goto(B + '#home'); pg.wait_for_timeout(400)
        pg.evaluate(f"localStorage.clear(); localStorage.setItem('gdp-progress-guest', {json.dumps(LOCAL_GUEST)}); localStorage.setItem('__test_remote', {json.dumps(json.dumps(REMOTE))});")
        pg.reload(); pg.wait_for_timeout(500)
        ck('site: guest sees the header Sign in on iPad landscape', pg.evaluate("document.querySelector('.x-head .x-signin-d').offsetParent!==null"))
        pg.evaluate("window.__fbSignIn()")
        pg.wait_for_function("window.GDPSync && GDPSync.state()==='synced'")
        ck('site: signed in: header button hidden, account menu shown', pg.evaluate("document.querySelector('.x-head .x-signin-d').offsetParent===null && !document.getElementById('user').hidden"))
        ck('site: in-memory lesson progress reloaded with the account lessons + guest lessons', pg.evaluate("G.progress.isDone('GDP-ELEC-101') && G.progress.isDone('GDP-FND-101')"))
        ck('site: account menu says progress is saved to the account', pg.evaluate("(document.querySelector('#user-menu .x-menu__sync')||{}).textContent") == 'Progress saved to your account')
        ck('site: merged lessons written to users/{uid}', 'GDP-FND-101' in json.loads(pg.evaluate("window.__fs.docs['users/u-test'].lessons"))['lessons'])
        pg.evaluate("G.progress.mark('GDP-DIAG-101','slides'); GDPSync.touch()")
        pg.wait_for_function("JSON.parse(window.__fs.docs['users/u-test'].lessons).lessons['GDP-DIAG-101']", timeout=8000)
        ck('site: a newly studied lesson reaches the account after the debounce', True)
        pg.evaluate("firebase.auth().signOut()"); pg.wait_for_timeout(300)
        ck('site: signed out: guest again, header Sign in back, sync off', pg.evaluate("document.querySelector('.x-head .x-signin-d').offsetParent!==null && GDPSync.state()==='off' && localStorage.getItem('gdp-progress-key')==='gdp-progress-guest'"))
        ctx.close()
        br.close()
finally:
    srv.terminate()

src = open(os.path.join(PUB, 'sim-preview', 'index.html')).read(); site = open(os.path.join(PUB, 'index.html')).read(); sj = open(os.path.join(PUB, 'sim-preview', 'signin.js')).read()
ck('Shop Bay loads the shared module and the chip with relative paths', '<script src="../gdp-sync.js"></script>' in src and '<script src="signin.js"></script>' in src and "'../firebase-config.js'" in sj)
ck('Shop Bay uses the same Firebase SDK version as the lesson site (compat 10.12.2)', 'firebasejs/10.12.2/' in sj and 'firebasejs/10.12.2/firebase-auth-compat.js' in site)
ck('lesson site loads gdp-sync.js and keeps popup + redirect sign-in', '<script src="gdp-sync.js"></script>' in site and 'signInWithPopup' in site and 'signInWithRedirect' in site)
ck('no secrets in the new files', not any(k in open(os.path.join(PUB, f)).read() for f in ('gdp-sync.js', 'sim-preview/signin.js') for k in ('PRIVATE KEY', 'ghp_', 'AKIA', 'service_account')))
ck('0 console errors', not errs, errs[:6])
print(f'COUNT: {P} pass of {P + F}')
sys.exit(1 if F else 0)
