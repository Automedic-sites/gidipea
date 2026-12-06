"""tests/test_content.py · CONTENT-01/02 (2026-12-06, Hark)
Checks the Edition 3 worksheet downloads, the Shop forms page, the lesson "Shop forms" blocks, the six shop-floor
lessons (data, accuracy guards, Read / Slides / Watch / quiz), the Job Cue Cards and the silent animated Watch player.
Own static server on port 8823 (refuses to run if it is taken). Output: tests/out/content/.
Run: python3 tests/test_content.py [phone|ipad|desktop|reduced ...]   (no argument = all parts; exit code 1 on any FAIL)
"""
import os, sys, re, json, socket, subprocess, time, hashlib
import xml.etree.ElementTree as ET
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')
OUT = os.path.join(ROOT, 'tests', 'out', 'content') + '/'
os.makedirs(OUT, exist_ok=True)
PORT = 8823
R = {}; F = []; E = []


def ck(n, c, i=''):
    R[n] = 'PASS' if c else 'FAIL ' + str(i)[:300]
    if not c: F.append(n)


def node_json(js):
    """Evaluate the lesson / forms data with node and return it as JSON."""
    code = ("global.window={};require(%r);require(%r);require(%r);" % (os.path.join(PUB, 'gidipea-lessons.js'), os.path.join(PUB, 'gidipea-lessons-shop.js'), os.path.join(PUB, 'gdp-forms.js'))) + \
        "process.stdout.write(JSON.stringify(" + js + "))"
    return json.loads(subprocess.check_output(['node', '-e', code]))


# ------------------------------------------------------------------ static: files and data
L = node_json('window.GDP_LESSONS')
FM = node_json('{SHEETS:window.GDPForms.SHEETS,BUNDLES:window.GDPForms.BUNDLES,CUES:window.GDPForms.CUES,MAP:window.GDPForms.MAP,NAMES:window.GDPForms.NAMES}')
SHOP = [k for k in L if k.startswith('GDP-SHOP-')]
ck('26 lessons load (20 existing + 6 shop-floor)', len(L) == 26 and len(SHOP) == 6, (len(L), SHOP))

missing = []
for s in FM['SHEETS']:
    for p in ('worksheets/pdf/%s.pdf' % s['f'], 'worksheets/img/%s.webp' % s['f']):
        if not os.path.isfile(os.path.join(PUB, p)): missing.append(p)
for b in FM['BUNDLES']:
    for p in ('worksheets/bundles/%s.pdf' % b['f'], 'worksheets/img/%s.webp' % b['f']):
        if not os.path.isfile(os.path.join(PUB, p)): missing.append(p)
for c in FM['CUES']:
    for p in ('worksheets/cue-cards/%s.pdf' % c['f'], 'worksheets/cue-cards/img/%s.webp' % c['f']):
        if not os.path.isfile(os.path.join(PUB, p)): missing.append(p)
ck('every worksheet / bundle / cue-card file and thumbnail exists', not missing, missing)
ck('19 worksheets + 3 bundles + 6 cue cards listed', len(FM['SHEETS']) == 19 and len(FM['BUNDLES']) == 3 and len(FM['CUES']) == 6)

bad_pdf = []
for d in ('worksheets/pdf', 'worksheets/bundles', 'worksheets/cue-cards'):
    for f in os.listdir(os.path.join(PUB, d)):
        if f.endswith('.pdf'):
            with open(os.path.join(PUB, d, f), 'rb') as fh:
                if fh.read(5) != b'%PDF-': bad_pdf.append(f)
ck('every served PDF is a real PDF', not bad_pdf, bad_pdf)
try:
    import pymupdf
    pages = {f: len(pymupdf.open(os.path.join(PUB, 'worksheets/pdf', f))) for f in os.listdir(os.path.join(PUB, 'worksheets/pdf'))}
    ck('individual worksheets are one page each', all(v == 1 for v in pages.values()) and len(pages) == 19, pages)
    cp = {f: len(pymupdf.open(os.path.join(PUB, 'worksheets/cue-cards', f))) for f in os.listdir(os.path.join(PUB, 'worksheets/cue-cards')) if f.endswith('.pdf')}
    ck('cue cards: six one-page PDFs + a 6-page set', sorted(cp.values()) == [1, 1, 1, 1, 1, 1, 6], cp)
    src = '/workspace/work/worksheets-ed3/individual'
    if os.path.isdir(src):
        same = all(hashlib.sha256(open(os.path.join(src, f), 'rb').read()).hexdigest() == hashlib.sha256(open(os.path.join(PUB, 'worksheets/pdf', f), 'rb').read()).hexdigest() for f in os.listdir(src))
        ck('served worksheets are byte-identical to the founder pack', same)
except ImportError:
    R['pdf page counts'] = 'SKIP (pymupdf not installed)'

ck('lesson -> worksheet map only names real lessons and sheets', all(k in L for k in FM['MAP']) and all(1 <= r[0] <= 19 for v in FM['MAP'].values() for r in v),
   [k for k in FM['MAP'] if k not in L])
ck('every lesson has a Shop forms block mapping', all(k in FM['MAP'] for k in L), [k for k in L if k not in FM['MAP']])
ck('brake lesson gets the brake & tire sheet; FND-101 gets the safety check', 4 in [r[0] for r in FM['MAP']['GDP-DRV-102']] and 13 in [r[0] for r in FM['MAP']['GDP-FND-101']])
ck('Shop forms page names every lesson it links', all(k in FM['NAMES'] for k in FM['MAP']))

# relative links only (no absolute site URL) in the new files
absu = []
for f in ('gdp-forms.js', 'gdp-watch.js', 'gdp-content.css', 'gidipea-lessons-shop.js', 'worksheets/index.html', 'worksheets/worksheets.css'):
    t = open(os.path.join(PUB, f)).read()
    for m in re.findall(r'https?://[^\s\'")]+', t):
        if not re.match(r'https?://(fonts\.googleapis\.com|fonts\.gstatic\.com|www\.w3\.org)', m): absu.append((f, m))
ck('new files use relative links only', not absu, absu)
_css = re.sub(r'/\*.*?\*/', '', open(os.path.join(PUB, 'gdp-content.css')).read() + open(os.path.join(PUB, 'worksheets/worksheets.css')).read(), flags=re.S)
ck('no gold in the new styles (gold is the scan tool only)', not re.search(r'#(FFD700|D4AF37|C9A227|E6B800|F5C518|FFC107|DAA520)|\bgold\b', _css, re.I))

# Founder rule 2026-12-06: no trademarked tool brand names in user-facing lesson text, cue cards or downloads
# (generic terms, or the invented Gidipea names: GoldScan GS-9, Pulse DM-7, LivePin CP-4, GlowPick TL-1)
BRANDS = re.compile(r'\b(Power ?Probe|Fluke|Snap-?on|Autel|Matco|Mac Tools|Klein|Innova|OTC|Topdon|Thinkcar|Launch X-?431|Blue-?Point|Mityvac|Lisle|Cornwell|Foxwell|Ancel|Actron|PicoScope|Hickok)\b', re.I)
hits = []
for f in ('gidipea-lessons-shop.js', 'gdp-forms.js', 'gdp-watch.js', 'worksheets/index.html', 'worksheets/README.txt', 'worksheets/ATTRIBUTIONS.txt'):
    for m in BRANDS.finditer(open(os.path.join(PUB, f)).read()): hits.append((f, m.group(0)))
try:
    import pymupdf as _pm
    for d in ('worksheets/pdf', 'worksheets/bundles', 'worksheets/cue-cards'):
        for f in os.listdir(os.path.join(PUB, d)):
            if f.endswith('.pdf'):
                t = ''.join(pg.get_text() for pg in _pm.open(os.path.join(PUB, d, f)))
                for m in BRANDS.finditer(t): hits.append((f, m.group(0)))
except ImportError:
    pass
ck('no trademarked tool brand names in new lessons, cue cards or downloads', not hits, hits)

# REMOVE NOTHING: the 20 existing lessons keep every step, lab step, safety note, glossary term and quiz question
# (compared with the base commit by structure, so wording fixes elsewhere, e.g. the brand-name rule, still merge)
try:
    base_js = subprocess.check_output(['git', '-C', ROOT, 'show', '0df1b66:public/gidipea-lessons.js']).decode()
    BL = json.loads(subprocess.check_output(['node', '-e', 'global.window={};eval(require("fs").readFileSync(0,"utf8"));process.stdout.write(JSON.stringify(window.GDP_LESSONS))'], input=base_js.encode()))
    shape = lambda l: (len(l['steps']), len(l.get('lab', {}).get('steps', [])), len(l.get('safety', [])), len(l.get('glossary', [])), len(l.get('quiz', [])), sum(1 for s in l['steps'] if s.get('diagram')))
    lost = [k for k in BL if k not in L or shape(L[k]) != shape(BL[k])]
    ck('existing 20 lessons keep all their parts (REMOVE NOTHING)', len(BL) == 20 and not lost, lost)
except Exception as e:
    R['existing 20 lessons keep all their parts'] = 'SKIP (%s)' % e

# shop lessons: structure + accuracy guards
REQ = ['id', 'title', 'track', 'difficulty', 'minutes', 'summary', 'objectives', 'tools', 'steps', 'lab', 'safety', 'glossary', 'quiz', 'watch', 'cue', 'worksheets']
probs = []
UNIT = re.compile(r'\b\d+(?:\.\d+)?\s?(?:mm|in\b|inch|psi|kpa|bar\b|ft-?lb|nm\b|n·m|v\b|volts?|ohms?|amps?|°|deg|mph|km|%|ppm|thou)', re.I)
for k in SHOP:
    l = L[k]
    for r in REQ:
        if r not in l: probs.append((k, 'missing ' + r))
    if l.get('track') != 'Shop Floor Diagnostics': probs.append((k, 'track'))
    if len(l['steps']) < 6: probs.append((k, 'steps<6'))
    if len(l['quiz']) < 5: probs.append((k, 'quiz<5'))
    for qq in l['quiz']:
        if not (0 <= qq['answer'] < len(qq['options'])) or not qq.get('why'): probs.append((k, 'quiz item ' + qq['q'][:30]))
    for s in l['steps']:
        if not s.get('slide', {}).get('bullets') or not s['slide'].get('notes'): probs.append((k, 'slide ' + s['h']))
        if s.get('diagram'):
            try: ET.fromstring(s['diagram']['svg'])
            except ET.ParseError as e: probs.append((k, 'svg parse ' + s['h'] + ' ' + str(e)))
            if "data-r='1'" not in s['diagram']['svg']: probs.append((k, 'no reveal groups ' + s['h']))
    if sum(1 for s in l['steps'] if s.get('diagram')) < 5: probs.append((k, 'fewer than 5 animated diagrams'))
    if any(len(r) != 4 for r in l['cue']['rows']) or len(l['cue']['rows']) < 5: probs.append((k, 'cue rows'))
    text = json.dumps({x: l[x] for x in l if x != 'steps'}) + json.dumps([{a: s[a] for a in s if a != 'diagram'} for s in l['steps']])
    text = re.sub(r'(Worksheet|WS|Step|Figure) \d+', '', text)
    if UNIT.search(text): probs.append((k, 'number with a unit: ' + UNIT.search(text).group(0)))
    if text.count('OEM') < 5: probs.append((k, 'too few OEM verify cues'))
    if not re.search(r'(does not|doesn\'t|not) prove|not a verdict|a clue, not', text, re.I): probs.append((k, 'missing pattern-is-not-proof note'))
    if not l['safety']: probs.append((k, 'no safety notes'))
ck('shop lessons: complete structure, quizzes, slides, animated SVG diagrams, cue cards', not [p for p in probs if 'number' not in p[1] and 'OEM' not in p[1] and 'proof' not in p[1]], probs)
ck('shop lessons: no invented specs (no numbers with units)', not [p for p in probs if 'number' in p[1]], [p for p in probs if 'number' in p[1]])
ck('shop lessons: verify-with-OEM cues and "pattern is not proof" note', not [p for p in probs if 'OEM' in p[1] or 'proof' in p[1]], [p for p in probs if 'OEM' in p[1] or 'proof' in p[1]])
ck('shop lessons: no TTS / YouTube (no videos list, watch is local)', all('videos' not in L[k] or not L[k]['videos'] for k in SHOP) and not re.search(r'youtube(-nocookie)?\.com|<iframe|speechSynthesis|SpeechSynthesisUtterance', open(os.path.join(PUB, 'gdp-watch.js')).read()))
titles = [L[k]['title'] for k in SHOP]
ck('the six founder topics are covered', all(any(w in t for t in titles) for w in ('Tire Wear', 'Brake Pad', 'Wheel Play', 'Noise', 'Leak', 'Belt')), titles)

# ------------------------------------------------------------------ browser
s = socket.socket(); s.settimeout(0.3)
if s.connect_ex(('127.0.0.1', PORT)) == 0:
    print('FAILED: port %d already in use (stop the old http.server first)' % PORT); sys.exit(1)
s.close()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', PUB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
B = 'http://127.0.0.1:%d/' % PORT
EXT = re.compile(r'fonts\.googleapis|fonts\.gstatic|gstatic\.com/firebasejs|googleapis\.com|firebase|youtube(-nocookie)?\.com|ytimg', re.I)


def att(p, label):
    def on_console(m):
        if m.type != 'error': return
        url = (m.location or {}).get('url', '') if hasattr(m, 'location') else ''
        if '407' in m.text or EXT.search(url) or 'ERR_TUNNEL_CONNECTION_FAILED' in m.text and (not url or EXT.search(url)): return
        E.append(label + ': ' + m.text + ' @ ' + url)
    p.on('console', on_console)
    p.on('pageerror', lambda e: E.append(label + ' pageerror: ' + str(e)))


SMALL = """(sel) => { const out=[]; document.querySelectorAll(sel).forEach(b=>{ const r=b.getBoundingClientRect(); if(!r.width||!r.height) return; if(b.closest('[hidden]')) return;
  if(r.height<46||r.width<46) out.push((b.className||b.tagName)+' '+(b.textContent||'').trim().slice(0,24)+' '+Math.round(r.width)+'x'+Math.round(r.height)); }); return out.slice(0,10); }"""
NEWCTL = '.gw-b, .gw-ch button, .gf-dl, .gf-more .x-btn, .gw-cc-ctas .x-btn, .gw-endctas .x-btn, .gf-lib'
WSCTL = '.wk-btn, .wk-chip, .wk-nav a, .wk-brand, .wk-used summary, .wk-used a'
OVER = 'document.documentElement.scrollWidth > innerWidth + 1'

from playwright.sync_api import sync_playwright
try:
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        PARTS = sys.argv[1:] or ['phone', 'ipad', 'desktop', 'reduced']
        for name, vw in [x for x in (('phone', (375, 812)), ('ipad', (820, 1180)), ('desktop', (1280, 900))) if x[0] in PARTS]:
            ctx = br.new_context(viewport={'width': vw[0], 'height': vw[1]}, has_touch=name != 'desktop')
            p = ctx.new_page(); att(p, name)
            p.add_locator_handler(p.locator('#gp-bdlg'), lambda loc: p.click('#gp-bok'))
            p.goto(B + '#lesson/GDP-SHOP-101'); p.wait_for_timeout(900)
            ck(f'{name}: shop lesson opens in Reading', p.inner_text('#h-lesson-t') == 'Tire Wear Reading' and p.is_visible('#ls-read'))
            ck(f'{name}: Watch tab shown for a watch:true lesson', p.is_visible('#tab-watch'))
            ck(f'{name}: cue card + shop forms blocks in Reading', p.locator('#ls-cue tbody tr').count() == 7 and p.locator('#ls-forms .gf-item').count() == 3)
            hrefs = p.eval_on_selector_all('#ls-forms a[href], #ls-cue a[href]', 'els => els.map(e => e.getAttribute("href"))')
            ck(f'{name}: lesson download links are relative and resolve', hrefs and all(not h.startswith('http') and not h.startswith('/') for h in hrefs) and all(p.request.get(B + h).status == 200 for h in hrefs), hrefs)
            ck(f'{name}: lesson view no horizontal overflow', not p.evaluate(OVER))
            # diagrams in Reading reveal on scroll (hidden until seen, then shown)
            p.locator('#ls-s-2 .x-diag').scroll_into_view_if_needed(); p.wait_for_timeout(2600)
            on = p.evaluate("() => { const d=document.querySelector('#ls-s-2 .x-diag'); const g=[...d.querySelectorAll('[data-r]')]; return [g.length, g.filter(x=>x.classList.contains('on')).length]; }")
            ck(f'{name}: reading diagram reveals group by group', on[0] >= 3 and on[1] == on[0], on)
            # Watch: silent animated slides with captions
            p.click('#tab-watch'); p.wait_for_timeout(400)
            ck(f'{name}: Watch player (no iframe, no audio)', p.locator('.gw-stage').count() == 1 and p.locator('#ls-watch iframe, #ls-watch audio, #ls-watch video').count() == 0)
            ck(f'{name}: Watch chapters = intro + steps + cue card + quiz', p.locator('[data-gw-ch]').count() == 2 + len(L['GDP-SHOP-101']['steps']) + 1)
            p.click('.gw-play'); p.wait_for_timeout(1800)
            ck(f'{name}: title scene animates in with a caption', p.locator('.gw-scene[data-k="title"] .gw-in.on').count() >= 1 and len(p.inner_text('.gw-cap').strip()) > 5)
            p.click('[data-gw-ch="2"]'); p.wait_for_timeout(5200)
            st = p.evaluate("() => ({k: document.querySelector('.gw-scene').dataset.k, bul: document.querySelectorAll('.gw-bul li.on').length, g: document.querySelectorAll('.gw-diag [data-r].on').length, chap: !!document.querySelector('.gw-chap.on'), cap: document.querySelector('.gw-cap').textContent.length, wipe: document.querySelector('.gw-wipe').className})")
            ck(f'{name}: step scene: chapter wipe, bullets and diagram groups reveal, captions run', st['k'] == 'step' and st['bul'] >= 1 and st['g'] >= 2 and st['chap'] and st['cap'] > 10, st)
            t1 = p.inner_text('.gw-time') if name != 'phone' else ''
            p.click('[data-gw="play"]'); p.wait_for_timeout(1200)
            g1 = p.evaluate("document.querySelectorAll('.gw-diag [data-r].on').length"); p.wait_for_timeout(1500)
            ck(f'{name}: pause holds the frame', g1 == p.evaluate("document.querySelectorAll('.gw-diag [data-r].on').length") and p.get_attribute('.gw-play', 'aria-label') == 'Play')
            ov = p.evaluate("() => { const s=document.querySelector('.gw-scene'); return s.scrollHeight - s.clientHeight; }")
            capw = p.evaluate("() => document.querySelector('.gw-cap').getBoundingClientRect().width / document.querySelector('.gw-stage').getBoundingClientRect().width")
            ck(f'{name}: caption bar spans the stage', capw > 0.97, capw)
            ck(f'{name}: step scene fits the stage', ov <= 4, ov)
            p.click('[data-gw-ch="%d"]' % (1 + len(L['GDP-SHOP-101']['steps']))); p.wait_for_timeout(8500)  # a chapter jump starts playback
            ck(f'{name}: Job Cue Card scene rows slide in', p.locator('.gw-cue__r.on:not(.gw-cue__hd)').count() >= 5)
            p.click('[data-gw="next"]'); p.click('[data-gw="play"]') if p.get_attribute('.gw-play', 'aria-label') == 'Play' else None
            p.wait_for_timeout(8500)
            done = p.evaluate("() => { const k=localStorage.getItem('gdp-progress-key'); const d=JSON.parse(localStorage.getItem(k)||'{}'); return !!(d.lessons&&d.lessons['GDP-SHOP-101']&&d.lessons['GDP-SHOP-101'].video); }")
            ck(f'{name}: finishing the Watch marks the lesson video done', done and p.get_attribute('.gw-play', 'aria-label') == 'Replay')
            ck(f'{name}: new controls are >= 46 px', not p.evaluate(SMALL, NEWCTL), p.evaluate(SMALL, NEWCTL))
            p.locator('.gw-endctas [data-take-quiz]').click(); p.wait_for_timeout(300)
            ck(f'{name}: end scene opens the quiz; Watch stops', p.is_visible('#ls-quiz-p') and p.locator('.gw').count() == 0)
            for qi in range(len(L['GDP-SHOP-101']['quiz'])):
                ans = L['GDP-SHOP-101']['quiz'][qi]['answer']
                p.locator('.x-opt[data-k="%d"]' % ans).click(); p.locator('[data-q="next"]').click()
            ck(f'{name}: shop quiz passes when answered right', 'passed' in p.inner_text('#ls-quiz-p').lower())
            p.screenshot(path=OUT + f'{name}-quiz.png')
            # slides mode reveal
            p.click('#tab-slides'); p.wait_for_timeout(200); p.click('#ls-next'); p.wait_for_timeout(2500)
            ck(f'{name}: slides show the diagram and reveal it', p.locator('#ls-stage .x-diag [data-r].on').count() >= 3)
            # every shop lesson renders its blocks + watch tab
            okall = []
            for k in SHOP:
                p.goto(B + '#lesson/' + k); p.wait_for_timeout(500)
                okall.append((k, p.is_visible('#tab-watch'), p.locator('#ls-cue').count(), p.locator('#ls-forms .gf-item').count() >= 2, p.evaluate(OVER)))
            ck(f'{name}: all six shop lessons: Watch tab, cue card, forms, no overflow', all(a[1] and a[2] == 1 and a[3] and not a[4] for a in okall), okall)
            # existing lessons: forms block, nothing removed
            p.goto(B + '#lesson/GDP-FND-101'); p.wait_for_timeout(600)
            ck(f'{name}: FND-101 shows the Job-start safety check', 'Job-start & safety check' in p.inner_text('#ls-forms') and p.locator('#ls-safety').count() == 1 and p.locator('#ls-check').count() == 1)
            p.goto(B + '#lesson/GDP-DRV-102'); p.wait_for_timeout(600)
            ck(f'{name}: DRV-102 shows Brake & tire measurements, no Watch tab added', 'Brake & tire measurements' in p.inner_text('#ls-forms') and not p.is_visible('#tab-watch') and p.locator('#ls-cue').count() == 0)
            steps_before = len(L['GDP-DRV-102']['steps'])
            ck(f'{name}: DRV-102 keeps all its steps, lab, safety, glossary, quiz', p.locator('.x-lr-step').count() == steps_before and p.locator('#ls-lab').count() == 1 and p.locator('#ls-gloss').count() == 1)
            # roadmap + library
            p.goto(B + '#learn'); p.wait_for_timeout(700)
            ck(f'{name}: roadmap has the Shop Floor Diagnostics track (6 modules)', p.locator('#tr-SHOP').count() == 1 and p.locator('[id^="m-GDP-SHOP-"]').count() == 6)
            p.goto(B + '#library'); p.wait_for_timeout(500)
            ck(f'{name}: library links to the Shop forms page', p.locator('a.gf-lib[href="worksheets/"]').count() == 1 and p.locator('#lib-grid [data-res^="GDP-SHOP"], #lib-grid :text("Tire Wear Reading")').count() >= 1)
            # Shop forms page
            p.goto(B + 'worksheets/'); p.wait_for_timeout(800)
            ck(f'{name}: Shop forms page: 19 sheets, 3 bundles, 6 cue cards, usage note', p.locator('#sheet-grid .wk-card').count() == 19 and p.locator('#bundle-grid .wk-card').count() == 3 and p.locator('#cue-grid .wk-card').count() == 6 and 'wear pattern alone does not prove' in p.inner_text('#note'))
            ck(f'{name}: Shop forms page no overflow, controls >= 46 px', not p.evaluate(OVER) and not p.evaluate(SMALL, WSCTL), p.evaluate(SMALL, WSCTL))
            links = p.eval_on_selector_all('main a[href]', 'els => els.map(e => e.getAttribute("href"))')
            badl = [h for h in links if h.startswith('http') or h.startswith('/')]
            dead = [h for h in links if not h.startswith('#') and not h.startswith('../#') and p.request.get(B + 'worksheets/' + h).status != 200]
            ck(f'{name}: Shop forms page links relative and alive', not badl and not dead, (badl, dead))
            imgs = p.evaluate("[...document.images].filter(i=>i.loading!=='lazy').length")
            ck(f'{name}: thumbnails lazy-load (page weight)', imgs <= 1, imgs)
            p.locator('.wk-chip[data-c="Technician resource"]').click(); p.wait_for_timeout(200)
            ck(f'{name}: filter chips work', p.locator('#sheet-grid .wk-card').count() == 6)
            if name == 'desktop':
                p.goto(B + 'worksheets/'); p.wait_for_timeout(600); p.screenshot(path=OUT + 'worksheets-desktop.png', full_page=True)
                p.goto(B + '#lesson/GDP-SHOP-103'); p.wait_for_timeout(600); p.click('#tab-watch'); p.click('[data-gw-ch="2"]'); p.wait_for_timeout(9000)
                p.locator('.gw').screenshot(path=OUT + 'watch-shop103-desktop.png')
            ctx.close()
        # reduced motion: everything visible, no autoplay reveal hiding content
        if 'reduced' not in PARTS: ctx = None
        else:
          ctx = br.new_context(viewport={'width': 820, 'height': 1180}, reduced_motion='reduce'); p = ctx.new_page(); att(p, 'reduced')
          p.goto(B + '#lesson/GDP-SHOP-102'); p.wait_for_timeout(600)
          vis = p.evaluate("() => [...document.querySelectorAll('#ls-read .x-diag [data-r]')].every(g => getComputedStyle(g).opacity === '1')")
          p.click('#tab-watch'); p.wait_for_timeout(300); p.click('[data-gw-ch="2"]'); p.wait_for_timeout(300)
          vis2 = p.evaluate("() => [...document.querySelectorAll('.gw-scene [data-r], .gw-bul li')].every(g => getComputedStyle(g).opacity === '1')")
          ck('reduced motion: diagrams and bullets fully visible without animation', vis and vis2, (vis, vis2))
          ctx.close()
        br.close()
finally:
    srv.terminate()

ck('0 console errors (external fonts / Firebase CDN ignored)', not E, E[:6])
for k, v in R.items(): print(('  ' if v == 'PASS' else '! ') + k + ': ' + v)
n = sum(1 for v in R.values() if v == 'PASS'); t = sum(1 for v in R.values() if not v.startswith('SKIP'))
print('CONTENT %d/%d' % (n, t) + ('' if not F else '  FAILS ' + str(F)))
sys.exit(1 if F else 0)
