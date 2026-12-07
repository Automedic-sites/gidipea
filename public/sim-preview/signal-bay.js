/* Gidipea Shop Bay: Signal Bay (PWM-01 + SCOPE-01 foundation, 2026-12-06, branch role/pwm).
   What: a full-screen bay for signal jobs: PWM / duty-cycle actuators (EVAP purge valve, generator L terminal), port-injector
   pulse width, Hall crank / cam sensors, a 5 V sensor return, CAN termination. Tools: the Gidipea Pulse DV-7 meter with
   V DC, Hz, % duty and ohms; the Gidipea WaveLark SV-5 scope (new, invented name: web check, not legal clearance);
   the GildScan GS-9 for codes, live data and the purge output test (gold only there).
   Who uses it: sim-preview/index.html loads it after sim.js. It adds one card to the bay screen ("Signal Bay") and opens
   with ?signal=1, or ?signal=<fault id>&cfg=<config>&seed=<n> to start one job (founder / tests).
   Every reading comes from gdp-signal-engine.js (GDPSignalEngine); this file draws and scores only.
   XP: a won job adds to the Shop Bay profile (localStorage gdp-sim-xp) and logs a job event through gdp-player.js (one player store).
   Design (not sourced): scope colours, grid (10 x 8 divisions), auto timebase / volts-per-division steps, the 280 ms trace reveal. */
(function () {
  'use strict';
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var SVGNS = 'http://www.w3.org/2000/svg';
  var LV = { apprentice: { name: 'Apprentice', mult: 1, judge: true, tip: 'First signal jobs. In-spec labels on every reading.' }, tech: { name: 'Tech', mult: 1.5, judge: true, tip: 'Harder faults, 1.5x XP. In-spec labels on.' }, master: { name: 'Master', mult: 2, judge: false, tip: 'Trickiest faults, 2x XP. No in-spec labels.' } };
  var COND_SHORT = { key_off: 'Key off', KOEO: 'Key on', cranking: 'Cranking', KOER: 'Running', batt_off: 'Battery off' };
  var TOOLNAME = { meter: 'Gidipea Pulse DV-7', scope: 'Gidipea WaveLark SV-5', scan: 'Gidipea GildScan GS-9' };
  var DCSYM = '<svg class="sgb-dcs" viewBox="0 0 16 10" width="16" height="10" aria-hidden="true"><path d="M1 2 H15" stroke="currentColor" stroke-width="1.8"/><path d="M1 8 H4 M6.5 8 H9.5 M12 8 H15" stroke="currentColor" stroke-width="1.8"/></svg>';
  var FN = [{ k: 'V', lab: 'V' + DCSYM, name: 'DC volts' }, { k: 'HZ', lab: 'Hz', name: 'Frequency' }, { k: 'DUTY', lab: '%', name: 'Duty cycle' }, { k: 'R', lab: 'Ω', name: 'Ohms' }];
  var VDIV = [0.5, 1, 2, 5, 10, 20], TDIV = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200];
  var SYSNAME = { EVP: 'EVAP', CHG: 'Charging', FUE: 'Fuel injection', AIR: 'Air / sensors', IGN: 'Crank / cam', NET: 'Network (CAN)' };
  var E = null, loading = null, ov = null, st = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function qs() { var o = {}; try { location.search.replace(/^\?/, '').split('&').forEach(function (kv) { var a = kv.split('='); if (a[0]) o[decodeURIComponent(a[0])] = decodeURIComponent(a[1] || ''); }); } catch (e) { /* ignore */ } return o; }
  function buildWords(cfg) { var p = cfg.split('-'); var eng = { I4P: '2.0 L inline-4 (port injection)', V6D: '3.5 L V6 (port + direct injection)', V8G: '5.0 L V8 (direct injection)' }[p[1]] || p[1]; return eng + ' · ' + p[2] + ' · ' + p[3]; }
  function engineOf(cfg) { return cfg.split('-')[1]; }
  function fmt(n, d) { return typeof n === 'number' ? n.toFixed(d) : n; }

  function ensureEngine() {
    if (E) return Promise.resolve(E);
    if (!loading) loading = window.GDPSignalEngine.load('data/').then(function (x) { E = x; return x; });
    return loading;
  }

  // ---------------------------------------------------------------- entry card on the bay screen
  function addEntry() {
    var bay = document.getElementById('scr-bay'); if (!bay || document.getElementById('sgb-entry')) return;
    var card = document.createElement('section');
    card.className = 'bay-card sgb-entry'; card.id = 'sgb-entry';
    card.innerHTML = '<div class="sgb-entry__ic" aria-hidden="true">' + miniWave() + '</div>' +
      '<div class="sgb-entry__tx"><p class="eyebrow">New · Signal Bay</p><h2>PWM &amp; sensor signal jobs</h2>' +
      '<p>Purge valves, generator command, injector pulse, crank and cam sensors, CAN termination. Use the meter’s Hz and % duty, and the new WaveLark scope.</p></div>' +
      '<button type="button" class="btn dark sgb-entry__go" id="sgb-open">Open Signal Bay</button>';
    var daily = document.getElementById('bay-daily');
    if (daily && daily.parentNode === bay) bay.insertBefore(card, daily); else bay.appendChild(card);
    document.getElementById('sgb-open').addEventListener('click', function () { open(); });
  }
  function miniWave() { return '<svg viewBox="0 0 64 32" width="64" height="32"><path d="M2 24 H12 V8 H22 V24 H32 V8 H42 V24 H52 V8 H62" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>'; }

  // ---------------------------------------------------------------- overlay shell
  function shell() {
    if (ov) return ov;
    ov = document.createElement('div');
    ov.className = 'sgb'; ov.id = 'sgb'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'sgb-title');
    ov.innerHTML = '<header class="sgb-bar"><button type="button" class="sgb-back" id="sgb-close" aria-label="Back to the Shop Bay"><span aria-hidden="true">‹</span> Shop Bay</button>' +
      '<h1 id="sgb-title">Signal Bay</h1><span class="sgb-bar__sp"></span><span class="sgb-bar__tag" id="sgb-tag"></span></header>' +
      '<div class="sgb-body" id="sgb-body"></div>';
    document.body.appendChild(ov);
    $('#sgb-close', ov).addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov && !ov.classList.contains('hidden')) close(); });
    window.addEventListener('resize', function () { if (st && st.job && !ov.classList.contains('hidden')) { drawDiagram(); drawScope(); } });
    return ov;
  }
  function open(start) {
    shell(); ov.classList.remove('hidden'); document.body.classList.add('sgb-open');
    $('#sgb-body', ov).innerHTML = '<p class="sgb-loading">Loading the Signal Bay…</p>';
    return ensureEngine().then(function () { if (start) startJob(start.cfg, start.fault, start.seed, start.level); else lobby(); })
      .catch(function (e) { $('#sgb-body', ov).innerHTML = '<p class="sgb-loading">Could not load the Signal Bay: ' + esc(e.message) + '</p>'; console.error(e); });
  }
  function close() { if (!ov) return; ov.classList.add('hidden'); document.body.classList.remove('sgb-open'); var b = document.getElementById('sgb-open'); if (b) b.focus(); }

  // ---------------------------------------------------------------- lobby
  function lobby() {
    st = { lvl: lsGet('gdp-sgb-lvl') || 'apprentice' };
    $('#sgb-tag', ov).textContent = '';
    var body = $('#sgb-body', ov);
    body.innerHTML = '<div class="sgb-lobby">' +
      '<section class="sgb-card sgb-learn"><p class="eyebrow">Learn first · 1 minute</p><h2>What a PWM signal is</h2>' +
      '<p>Many actuators are not simply on or off. The computer switches them on and off many times a second. <b>Frequency</b> is how many on-off cycles happen each second (Hz). <b>Duty cycle</b> is the share of each cycle the part is switched on, in percent. More on-time means more average power: a purge valve opens further, a generator charges harder.</p>' +
      '<div class="sgb-learn__fig" id="sgb-learn-fig"></div>' +
      '<ul class="sgb-facts"><li><b>Period</b> (T) = time for one cycle, in ms. <b>Frequency</b> = 1 ÷ T.</li><li><b>Duty %</b> = on-time ÷ T × 100.</li><li>A <b>DC volt</b> meter shows only the average of a switching wire. Use <b>Hz</b>, <b>%</b> or the <b>scope</b>.</li><li>A flat line reads 0 % or 100 % duty. Always back duty with volts.</li></ul>' +
      '<p class="sgb-src">Duty-cycle definition: <a href="https://en.wikipedia.org/wiki/Duty_cycle" target="_blank" rel="noopener">Wikipedia, Duty cycle</a>. All other numbers in this bay are cited in each reading.</p></section>' +
      '<section class="sgb-card"><h2>Pick your level</h2><div class="sgb-levels" role="radiogroup" aria-label="Signal job level">' +
      Object.keys(LV).map(function (k) { return '<button type="button" role="radio" class="sgb-lvl" data-lvl="' + k + '"><b>' + LV[k].name + '</b><span>' + LV[k].tip + '</span></button>'; }).join('') +
      '</div><button type="button" class="btn go huge" id="sgb-next">Next signal job</button>' +
      '<p class="sgb-hint">Jobs fit the car: injector pulse jobs only on port-injected engines, the bank 2 cam job only on V engines.</p></section>' +
      '<section class="sgb-card"><h2>Jobs in this bay</h2><ul class="sgb-jobs">' +
      '<li><b>EVAP purge valve</b> · PWM, 16 Hz on this car · coil open, control shorted to ground, valve stuck open</li>' +
      '<li><b>Generator L terminal</b> · 5 V PWM at 128 Hz · wire open, generator ignores a good command</li>' +
      '<li><b>Port injector</b> · pulse width and turn-off spike · control wire open, shorted turns (I4 and V6)</li>' +
      '<li><b>MAP sensor</b> · 5 V reference and return drop · high-resistance return</li>' +
      '<li><b>Crank and cam (Hall)</b> · 60-2 crank, 4x cam square waves · crank sensor dead, bank 2 cam wire open (V6 and V8)</li>' +
      '<li><b>High-speed CAN</b> · 60 Ω termination · terminator open in the gateway</li></ul></section></div>';
    learnFigure($('#sgb-learn-fig', body));
    function syncLv() { $$('.sgb-lvl', body).forEach(function (b) { var on = b.dataset.lvl === st.lvl; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); }
    $$('.sgb-lvl', body).forEach(function (b) { b.addEventListener('click', function () { st.lvl = b.dataset.lvl; lsSet('gdp-sgb-lvl', st.lvl); syncLv(); }); });
    syncLv();
    $('#sgb-next', body).addEventListener('click', function () { nextJob(st.lvl); });
    body.scrollTop = 0;
  }
  function nextJob(lvl) {
    var cfgs = E.configs().filter(function (c) { return E.faultsFor(c).some(function (f) { return f.level === lvl; }); });
    var cfg = cfgs[Math.floor(Math.random() * cfgs.length)];
    var pool = E.faultsFor(cfg).filter(function (f) { return f.level === lvl; });
    var kinds = []; pool.forEach(function (f) { if (kinds.indexOf(f.template) < 0) kinds.push(f.template); });
    var k = kinds[Math.floor(Math.random() * kinds.length)], inst = pool.filter(function (f) { return f.template === k; });
    startJob(cfg, inst[Math.floor(Math.random() * inst.length)].id, 1 + Math.floor(Math.random() * 1e6), lvl);
  }

  // the "what is PWM" figure: one labelled square wave (period, on-time, duty, average)
  function learnFigure(box) {
    var W = 680, H = 230, x0 = 58, x1 = 520, yHi = 58, yLo = 148;
    var T = (x1 - x0 - 24) / 3, on = 0.3 * T, s = '';
    s += '<svg viewBox="0 0 ' + W + ' ' + H + '" class="sgb-fig" role="img" aria-labelledby="sgb-fig-t sgb-fig-d"><title id="sgb-fig-t">PWM square wave, labelled</title><desc id="sgb-fig-d">A ground-side driver pulls the wire from 12 V to 0 V for the on-time of each period. Duty is on-time divided by the period. A DC meter shows the average.</desc>';
    s += '<defs><marker id="sgbA" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>';
    s += '<text x="6" y="' + (yHi + 5) + '" class="f-ax">12 V</text><text x="14" y="' + (yLo + 5) + '" class="f-ax">0 V</text>';
    s += '<line x1="' + x0 + '" y1="' + (yLo + 26) + '" x2="' + x1 + '" y2="' + (yLo + 26) + '" class="f-axis"/><text x="' + x1 + '" y="' + (yLo + 46) + '" class="f-ax" text-anchor="end">time →</text>';
    var d = 'M' + x0 + ' ' + yHi, x = x0 + 24;
    d += ' H' + x; for (var i = 0; i < 3; i++) { d += ' V' + yLo + ' H' + (x + on) + ' V' + yHi + ' H' + (x + T); x += T; }
    s += '<path d="' + d + '" class="f-wave"/>';
    var a = x0 + 24, b = a + T;
    s += '<line x1="' + a + '" y1="30" x2="' + b + '" y2="30" class="f-dim" marker-start="url(#sgbA)" marker-end="url(#sgbA)"/><text x="' + ((a + b) / 2) + '" y="20" class="f-lab" text-anchor="middle">Period T (one cycle)</text>';
    s += '<line x1="' + a + '" y1="' + (yLo + 14) + '" x2="' + (a + on) + '" y2="' + (yLo + 14) + '" class="f-dim f-on" marker-start="url(#sgbA)" marker-end="url(#sgbA)"/><text x="' + (a + on / 2) + '" y="' + (yLo - 10) + '" class="f-lab f-onl" text-anchor="middle">on</text>';
    s += '<text x="' + (a + on + (T - on) / 2) + '" y="' + (yHi - 10) + '" class="f-lab" text-anchor="middle">off</text>';
    var avgY = yHi + (yLo - yHi) * 0.3;
    s += '<line x1="' + x0 + '" y1="' + avgY + '" x2="' + (x1 + 22) + '" y2="' + avgY + '" class="f-avg"/><text x="' + (x1 + 30) + '" y="' + (avgY - 4) + '" class="f-lab f-avgl">DC meter</text><text x="' + (x1 + 30) + '" y="' + (avgY + 16) + '" class="f-lab f-avgl">average 8.4 V</text>';
    s += '<text x="' + x0 + '" y="' + (yLo + 50) + '" class="f-lab">Duty = on ÷ T = 30 %   ·   Frequency = 1 ÷ T</text>';
    s += '</svg>';
    s += '<p class="sgb-figcap">Example ground-side driver: 12 V when off, pulled to 0 V when on. At 30 % duty the wire is low 30 % of each cycle, so a DC meter reads about 70 % of 12 V. The 12 V and 30 % are example values for the drawing.</p>';
    box.innerHTML = s;
  }

  // ---------------------------------------------------------------- job
  function startJob(cfg, faultId, seed, lvl) {
    var J;
    try { J = E.newJob(cfg, faultId, seed || 1); } catch (e) { $('#sgb-body', ov).innerHTML = '<p class="sgb-loading">That job does not fit this car: ' + esc(e.message) + '</p>'; return; }
    var info = J.info();
    lvl = lvl || info.level;
    st = { job: J, info: info, cfg: cfg, lvl: lvl, cond: 'KOER', tool: 'meter', fn: 'V', pt: null, notes: [], scan: null, repaired: false, done: false, scopeCfg: { vdiv: 'auto', tdiv: 'auto' }, last: null, started: Date.now() };
    var firstPin = info.points.filter(function (p) { return !p.unplug && p.tools.indexOf('V') >= 0; })[0] || info.points[0];
    st.pt = firstPin.id;
    $('#sgb-tag', ov).textContent = LV[lvl].name + ' · ' + (SYSNAME[info.system] || info.system);
    renderJob();
  }
  function renderJob() {
    var I = st.info, body = $('#sgb-body', ov);
    body.innerHTML = '<div class="sgb-job">' +
      '<div class="sgb-col sgb-col--a">' +
        '<section class="sgb-card sgb-ticket"><p class="eyebrow">Work order · ' + esc(LV[st.lvl].name) + '</p><h2>' + esc(I.complaint) + '</h2>' +
        '<p class="sgb-build">' + esc(buildWords(st.cfg)) + '</p><div class="sgb-codes" id="sgb-codes"><span class="sgb-muted">No scan yet. Start with the GildScan: read codes.</span></div></section>' +
        '<section class="sgb-card sgb-diag"><div class="sgb-card__h"><h2>Wiring</h2><span class="sgb-muted" id="sgb-dg-t"></span></div><div class="sgb-dg" id="sgb-dg"></div>' +
        '<p class="sgb-legend"><span class="lg lg-feed">feed</span><span class="lg lg-ctrl">control / signal</span><span class="lg lg-ref">5 V reference</span><span class="lg lg-rtn">return</span><span class="lg lg-dot">test point (tap)</span></p></section>' +
        '<section class="sgb-card"><div class="sgb-card__h"><h2>Test points</h2></div><div class="sgb-pts" id="sgb-pts"></div></section>' +
      '</div>' +
      '<div class="sgb-col sgb-col--b">' +
        '<section class="sgb-card sgb-key"><h2 class="sgb-h3">Car condition</h2><div class="sgb-seg" role="radiogroup" aria-label="Car condition" id="sgb-cond">' +
          I.conds.map(function (c) { return '<button type="button" role="radio" data-c="' + c + '">' + COND_SHORT[c] + '</button>'; }).join('') + '</div></section>' +
        '<section class="sgb-card sgb-tools"><div class="sgb-tabs" role="tablist" aria-label="Tools">' +
          '<button type="button" role="tab" data-t="meter">Meter</button><button type="button" role="tab" data-t="scope">Scope</button><button type="button" role="tab" data-t="scan" class="gold">Scan</button>' +
          (I.points.some(function (p) { return p.tools.indexOf('LOOK') >= 0; }) ? '<button type="button" role="tab" data-t="look">Inspect</button>' : '') +
        '</div><div class="sgb-tool" id="sgb-tool"></div></section>' +
        '<section class="sgb-card"><div class="sgb-card__h"><h2>Work notes</h2><span class="sgb-muted" id="sgb-nn"></span></div><ol class="sgb-notes" id="sgb-notes"><li class="sgb-muted">Readings you take land here.</li></ol></section>' +
        '<section class="sgb-card sgb-fix"><h2>Repair</h2><p class="sgb-muted">Pick one repair when you are sure. A wrong repair is a comeback.</p><div class="sgb-reps" id="sgb-reps" role="radiogroup" aria-label="Repair"></div>' +
        '<button type="button" class="btn go" id="sgb-do" disabled>Do this repair</button><div id="sgb-res" aria-live="polite"></div></section>' +
      '</div></div>';
    $$('#sgb-cond button', body).forEach(function (b) { b.addEventListener('click', function () { st.cond = b.dataset.c; syncCond(); autoMeasure(); }); });
    $$('.sgb-tabs button', body).forEach(function (b) { b.addEventListener('click', function () { st.tool = b.dataset.t; renderTool(); }); });
    $('#sgb-reps', body).innerHTML = I.repairs.map(function (r, i) { return '<button type="button" role="radio" aria-checked="false" class="sgb-rep" data-i="' + i + '">' + esc(r.label) + '</button>'; }).join('');
    $$('.sgb-rep', body).forEach(function (b) { b.addEventListener('click', function () { $$('.sgb-rep', body).forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); st.rep = I.repairs[+b.dataset.i]; $('#sgb-do', body).disabled = st.done; }); });
    $('#sgb-do', body).addEventListener('click', doRepair);
    renderPoints(); syncCond(); drawDiagram(); renderTool();
    body.scrollTop = 0;
  }
  function syncCond() { $$('#sgb-cond button', ov).forEach(function (b) { var on = b.dataset.c === st.cond; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); }
  function point(id) { return st.info.points.filter(function (p) { return p.id === id; })[0]; }
  function renderPoints() {
    var box = $('#sgb-pts', ov);
    box.innerHTML = st.info.points.map(function (p) {
      var kind = p.tools.indexOf('LOOK') >= 0 ? 'Look' : p.unplug || p.tools.join() === 'R' ? 'Ω' : 'Pin';
      return '<button type="button" class="sgb-pt' + (p.id === st.pt ? ' on' : '') + '" data-pt="' + esc(p.id) + '" aria-pressed="' + (p.id === st.pt) + '"><span class="sgb-pt__k">' + kind + '</span><span class="sgb-pt__t"><b>' + esc(p.label) + '</b><small>' + esc(p.sub) + '</small></span></button>';
    }).join('');
    $$('.sgb-pt', box).forEach(function (b) { b.addEventListener('click', function () { pickPoint(b.dataset.pt); }); });
  }
  function pickPoint(id) {
    var p = point(id); if (!p) return;
    st.pt = id;
    // follow the test: ohms tests want the key off, the inspect check wants the engine running, the tool follows the point
    if (p.tools.indexOf('LOOK') >= 0) { st.tool = 'look'; if (st.cond !== 'KOER') st.cond = 'KOER'; }
    else if (p.tools.join() === 'R') { if (st.tool !== 'meter') st.tool = 'meter'; st.fn = 'R'; if (st.cond !== 'key_off' && st.cond !== 'batt_off') st.cond = /^DLC|TERM/.test(id) ? 'batt_off' : 'key_off'; }
    else { if (st.tool === 'look') st.tool = 'meter'; if (st.fn === 'R') st.fn = 'V'; }
    $$('.sgb-pt', ov).forEach(function (b) { var on = b.dataset.pt === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    syncCond(); drawDiagram(); renderTool();
  }

  // ---------------------------------------------------------------- wiring diagram (drawn at the box's real width: crisp, labels >= 12 px)
  function drawDiagram() {
    var box = $('#sgb-dg', ov); if (!box) return;
    var D = st.info.diagram, W = Math.max(300, Math.round(box.clientWidth || 340)), narrow = W < 470;
    $('#sgb-dg-t', ov).textContent = D.title;
    var lanes = D.lanes.slice().sort(function (a, b) { return (/^ECM-/.test(a.from) ? 1 : 0) - (/^ECM-/.test(b.from) ? 1 : 0); });
    var rowH = narrow ? 76 : 70, top = 30, ys = [];
    function cOf(l) { return l.to.split('/')[0].replace(/-[A-Z]$/, ''); }
    lanes.forEach(function (l, i) { ys[i] = i === 0 ? top : ys[i - 1] + rowH + (cOf(l) !== cOf(lanes[i - 1]) || /^ECM-/.test(l.from) !== /^ECM-/.test(lanes[i - 1].from) ? 26 : 0); });
    var H = ys[ys.length - 1] + rowH + 8;
    var lx = narrow ? 76 : 104, rx = W - (narrow ? 82 : 112), sel = st.pt;
    var s = '<svg class="sgb-dg__svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(D.title) + ': wiring diagram with test points">';
    // ECM box spans the ECM lanes; components span their lanes
    var ecmRows = lanes.map(function (l, i) { return /^ECM-/.test(l.from) ? i : -1; }).filter(function (i) { return i >= 0; });
    if (ecmRows.length) { var y0 = ys[ecmRows[0]] - 6, y1 = ys[ecmRows[ecmRows.length - 1]] + rowH - 22; s += '<rect x="8" y="' + y0 + '" width="' + (lx - 18) + '" height="' + (y1 - y0) + '" rx="8" class="dg-box"/><text x="' + ((lx - 10) / 2 + 4) + '" y="' + (y0 - 8) + '" class="dg-boxl" text-anchor="middle">ECM</text>'; }
    var comps = {}; lanes.forEach(function (l, i) { var c = l.to.split('/')[0].replace(/-[A-Z]$/, ''); (comps[c] = comps[c] || []).push(i); });
    Object.keys(comps).forEach(function (c) { var r = comps[c], y0 = ys[r[0]] - 6, y1 = ys[r[r.length - 1]] + rowH - 22; s += '<rect x="' + (rx + 10) + '" y="' + y0 + '" width="' + (W - rx - 18) + '" height="' + (y1 - y0) + '" rx="8" class="dg-box dg-comp"/><text x="' + (W - 8) + '" y="' + (y0 - 8) + '" class="dg-boxl" text-anchor="end">' + esc(compName(c)) + '</text>'; });
    lanes.forEach(function (l, i) {
      var y = ys[i] + 18, kind = l.kind, x0 = lx, x1 = rx;
      if (!/^ECM-/.test(l.from)) { s += '<rect x="6" y="' + (y - 13) + '" width="' + (lx - 12) + '" height="26" rx="13" class="dg-src"/><text x="' + (lx / 2) + '" y="' + (y + 4) + '" class="dg-srct" text-anchor="middle">' + esc(srcShort(l.from)) + '</text>'; }
      else { s += '<text x="' + (lx - 14) + '" y="' + (y + 4) + '" class="dg-pin" text-anchor="end">' + esc(l.from.replace('ECM-', '')) + '</text>'; }
      s += '<line x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '" class="dg-w dg-' + kind + '"/>';
      var sw = wireSwatch(l.circ.color);
      var cx = l.mid ? x0 + (x1 - x0) * 0.62 : (x0 + x1) / 2;
      s += '<text x="' + cx + '" y="' + (y - 9) + '" class="dg-circ" text-anchor="middle">' + esc(l.circ.id) + (narrow ? '' : ' · ' + esc(l.circ.color)) + '</text>';
      s += '<rect x="' + (cx - 22) + '" y="' + (y + 6) + '" width="44" height="6" rx="3" fill="' + sw[0] + '" class="dg-sw"/>' + (sw[1] ? '<rect x="' + (cx - 22) + '" y="' + (y + 8) + '" width="44" height="2" fill="' + sw[1] + '"/>' : '');
      s += '<text x="' + ((x0 + x1) / 2) + '" y="' + (y + 30) + '" class="dg-fn" text-anchor="middle">' + esc(kindWord(kind, narrow)) + '</text>';
      if (l.mid) { var mx = x0 + (x1 - x0) * (narrow ? 0.2 : 0.24), mw = Math.max(46, l.mid.length * 7.6 + 10); s += '<rect x="' + (mx - mw / 2) + '" y="' + (y - 9) + '" width="' + mw + '" height="18" rx="3" class="dg-mid"/><text x="' + mx + '" y="' + (y + 4) + '" class="dg-midt" text-anchor="middle">' + esc(l.mid) + '</text>'; }
      s += '<text x="' + (rx + 18) + '" y="' + (y + 4) + '" class="dg-pin">' + esc('pin ' + l.to.split('/')[1]) + '</text>';
      // tappable test points at the pins that are on the point list
      [[l.from, x0], [l.to, x1]].forEach(function (pp) {
        var id = pp[0]; if (!point(id)) return;
        var on = id === sel;
        s += '<g class="dg-tp' + (on ? ' on' : '') + '" data-pt="' + esc(id) + '" tabindex="0" role="button" aria-label="Test point ' + esc(point(id).label) + '"><circle cx="' + pp[1] + '" cy="' + y + '" r="23" class="dg-hit"/><circle cx="' + pp[1] + '" cy="' + y + '" r="' + (on ? 8 : 6) + '" class="dg-dot"/></g>';
      });
    });
    s += '</svg>';
    box.innerHTML = s;
    $$('.dg-tp', box).forEach(function (g) {
      g.addEventListener('click', function () { pickPoint(g.getAttribute('data-pt')); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickPoint(g.getAttribute('data-pt')); } });
    });
  }
  function compName(c) { return { PURGE_V: 'Purge valve', GEN: 'Generator', MAP: 'MAP sensor', CKP: 'Crank sensor', CMP1: 'Cam sensor 1', CMP2: 'Cam sensor 2', GWM: 'Gateway (GWM)' }[c] || (/^INJ/.test(c) ? 'Injector ' + c.replace('INJ', '') : c); }
  function srcShort(t) { return String(t).replace(' · ', ' ').replace('battery +', 'B+').replace('IGN-RUN', 'RUN'); }
  function kindWord(k, narrow) { return (narrow ? { feed: 'switched feed', ctrl: 'ECM ground-side control', ref: '5 V reference', sig: 'signal to the ECM', rtn: 'sensor return', out: 'charging output', can: 'CAN pair' } : { feed: 'feed (switched power)', ctrl: 'control (ECM switches to ground)', ref: '5 V reference', sig: 'signal to the ECM', rtn: 'sensor return (ground)', out: 'charging output', can: 'CAN pair' })[k] || k; }
  function wireSwatch(color) { var MAP = { BK: '#16181B', RD: '#C62828', GN: '#2E7D32', BU: '#1565C0', YE: '#F2C200', WH: '#F5F5F5', BN: '#6D4C41', GY: '#8C9096', VT: '#7B3FA0', PK: '#E88AB0', OG: '#EF6C00', LG: '#9CCC65' }; var c = String(color || '').split(' ').pop().split('/'); return [MAP[c[0]] || '#9AA0A6', MAP[c[1]] || null]; }
  function leadText() {
    var p = point(st.pt); if (!p) return '';
    if (p.tools.indexOf('LOOK') >= 0) return 'Inspect: ' + p.label;
    if (p.tools.join() === 'R') return 'Ohms test: ' + p.sub;
    if (/~BAT\/NEG$/.test(p.id)) return 'Red lead: ' + p.id.split('~')[0] + ' · Black lead: battery −';
    return 'Red lead / scope probe: ' + p.id + ' · Black lead: battery −';
  }

  // ---------------------------------------------------------------- tools
  function renderTool() {
    $$('.sgb-tabs button', ov).forEach(function (b) { var on = b.dataset.t === st.tool; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    var box = $('#sgb-tool', ov), p = point(st.pt);
    if (st.tool === 'meter') {
      box.innerHTML = '<div class="sgb-meter"><div class="sgb-meter__name"><b>' + TOOLNAME.meter + '</b><span>multimeter</span></div>' +
        '<div class="sgb-lcd" id="sgb-lcd" aria-live="polite"><span class="sgb-lcd__v">----</span><span class="sgb-lcd__u"></span></div>' +
        '<div class="sgb-fn" role="radiogroup" aria-label="Meter function">' + FN.map(function (f) { return '<button type="button" role="radio" data-f="' + f.k + '" aria-label="' + f.name + '"><b>' + f.lab + '</b><small>' + f.name + '</small></button>'; }).join('') + '</div>' +
        '<p class="sgb-where" id="sgb-where"></p><div class="sgb-read" id="sgb-read"></div></div>';
      $$('.sgb-fn button', box).forEach(function (b) { b.addEventListener('click', function () { st.fn = b.dataset.f; syncFn(); autoMeasure(); }); });
      syncFn(); autoMeasure();
    } else if (st.tool === 'scope') {
      box.innerHTML = '<div class="sgb-scope"><div class="sgb-scope__name"><b>' + TOOLNAME.scope + '</b><span>scope</span></div>' +
        '<div class="sgb-scope__bezel"><p class="sgb-scope__strip" id="sgb-strip"></p><div class="sgb-scope__scr" id="sgb-scr"></div></div>' +
        '<div class="sgb-scope__ctl"><label>Volts / div<select id="sgb-vdiv"><option value="auto">Auto</option>' + VDIV.map(function (v) { return '<option value="' + v + '">' + v + ' V</option>'; }).join('') + '</select></label>' +
        '<label>Time / div<select id="sgb-tdiv"><option value="auto">Auto</option>' + TDIV.map(function (v) { return '<option value="' + v + '">' + v + ' ms</option>'; }).join('') + '</select></label>' +
        '<button type="button" class="sgb-auto" id="sgb-auto">Auto set</button></div>' +
        '<div class="sgb-ro" id="sgb-ro"></div><p class="sgb-where" id="sgb-where"></p><div class="sgb-read" id="sgb-read"></div></div>';
      $('#sgb-vdiv', box).value = String(st.scopeCfg.vdiv); $('#sgb-tdiv', box).value = String(st.scopeCfg.tdiv);
      $('#sgb-vdiv', box).addEventListener('change', function (e) { st.scopeCfg.vdiv = e.target.value === 'auto' ? 'auto' : +e.target.value; drawScope(); });
      $('#sgb-tdiv', box).addEventListener('change', function (e) { st.scopeCfg.tdiv = e.target.value === 'auto' ? 'auto' : +e.target.value; drawScope(); });
      $('#sgb-auto', box).addEventListener('click', function () { st.scopeCfg = { vdiv: 'auto', tdiv: 'auto' }; $('#sgb-vdiv', box).value = 'auto'; $('#sgb-tdiv', box).value = 'auto'; drawScope(true); });
      autoMeasure();
    } else if (st.tool === 'scan') {
      var cc = st.info.canCommand;
      box.innerHTML = '<div class="sgb-scan"><div class="sgb-scan__name"><b>' + TOOLNAME.scan + '</b><span>scan tool</span></div>' +
        '<div class="sgb-scan__scr"><div class="row wrap"><button type="button" class="btn sgb-gold" id="sgb-read-codes">Read codes &amp; data</button><button type="button" class="btn ghost" id="sgb-clear">Clear codes</button></div>' +
        '<div id="sgb-scan-out" aria-live="polite"><p class="sgb-muted">Codes and live data for the condition picked above (' + esc(COND_SHORT[st.cond]) + ').</p></div>' +
        (cc ? '<div class="sgb-cmd"><p><b>Output test:</b> ' + esc(cc.label) + ' (engine running)</p><div class="sgb-seg" role="radiogroup" aria-label="Purge command">' + cc.values.map(function (v) { return '<button type="button" role="radio" data-v="' + v + '">' + v + ' %</button>'; }).join('') + '</div><p class="sgb-muted" id="sgb-cmd-msg"></p></div>' : '') +
        '</div></div>';
      $('#sgb-read-codes', box).addEventListener('click', doScan);
      $('#sgb-clear', box).addEventListener('click', function () { var r = st.job.clearCodes(); $('#sgb-scan-out', box).innerHTML = '<p class="sgb-muted">Codes cleared. ' + (r.remaining.length ? 'Read again: a fault that is still there sets its code again.' : 'Read again to confirm.') + '</p>'; if (st.repaired) verify(); });
      if (cc) { syncCmd(); $$('.sgb-cmd button', box).forEach(function (b) { b.addEventListener('click', function () { st.job.command(+b.dataset.v); st.cmd = +b.dataset.v; syncCmd(); $('#sgb-cmd-msg', box).textContent = 'Purge valve commanded to ' + b.dataset.v + ' %. Now measure or inspect.'; }); }); }
      if (st.scan) showScan(st.scan);
    } else if (st.tool === 'look') {
      var looks = st.info.points.filter(function (q) { return q.tools.indexOf('LOOK') >= 0; });
      if (!p || p.tools.indexOf('LOOK') < 0) st.pt = looks[0].id;
      box.innerHTML = '<div class="sgb-look"><p><b>' + esc(point(st.pt).label) + '</b><br><span class="sgb-muted">' + esc(point(st.pt).sub) + '. Set the purge command on the Scan tab first.</span></p><button type="button" class="btn dark" id="sgb-look-go">Check it</button><div class="sgb-read" id="sgb-read"></div></div>';
      $('#sgb-look-go', box).addEventListener('click', function () { var r = st.job.measure(st.pt, 'LOOK', st.cond); showRead(r, true); });
    }
  }
  function syncFn() { $$('.sgb-fn button', ov).forEach(function (b) { var on = b.dataset.f === st.fn; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); }
  function syncCmd() { var v = st.cmd == null ? st.info.canCommand.def : st.cmd; $$('.sgb-cmd button', ov).forEach(function (b) { var on = +b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); }

  function autoMeasure() {
    if (!st.job || (st.tool !== 'meter' && st.tool !== 'scope')) { if (st.tool === 'scan' && st.scan) doScan(); return; }
    var tool = st.tool === 'scope' ? 'SCOPE' : st.fn, p = point(st.pt);
    var w = $('#sgb-where', ov); if (w) w.textContent = leadText() + ' · ' + COND_SHORT[st.cond];
    if (st.tool === 'scope' && st.info.noScope) { st.last = null; drawScope(); showRead({ available: false, reason: st.info.noScope }); return; }
    var r = st.job.measure(st.pt, tool, st.cond);
    st.last = r;
    if (st.tool === 'meter') lcd(r); else drawScope(true);
    showRead(r, r.available);
  }
  function lcd(r) {
    var box = $('#sgb-lcd', ov); if (!box) return;
    var v = '----', u = '';
    if (r.available) { if (r.value === 'OL') { v = 'OL'; u = 'Ω'; } else if (r.value == null) { v = '— —'; u = r.unit || ''; } else { var n = +r.value; v = st.fn === 'HZ' ? (n >= 100 ? n.toFixed(1) : n.toFixed(2)) : st.fn === 'DUTY' ? n.toFixed(1) : st.fn === 'R' ? (n >= 100 ? String(Math.round(n)) : n.toFixed(1)) : n.toFixed(2); u = r.unit; } }
    box.innerHTML = '<span class="sgb-lcd__v">' + esc(v) + '</span><span class="sgb-lcd__u">' + esc(u) + '</span>' + (r.available && r.pw_ms ? '<span class="sgb-lcd__sub">pulse width ' + r.pw_ms.toFixed(1) + ' ms</span>' : '');
    if (!RM.matches) { box.classList.remove('roll'); void box.offsetWidth; box.classList.add('roll'); }
  }
  function judgeTag(r) {
    if (!LV[st.lvl].judge || !r.judge) return '';
    return r.judge === 'out' ? '<span class="sgb-j bad">Out of spec</span>' : '<span class="sgb-j ok">In spec</span>';
  }
  function basisTag(r) {
    if (!r.basis) return '';
    var w = { sourced: 'Sourced', derived: 'Derived from a source', design: 'Simulator design value', generated: 'Scenario value, judged against a source', physics: 'Physics', qualitative: 'Qualitative', 'TBD-unsourced': 'Not sourced: per service info' }[r.basis] || r.basis;
    var link = r.source_urls && r.source_urls[0] ? ' <a href="' + esc(r.source_urls[0]) + '" target="_blank" rel="noopener">source' + (r.ref ? ' ' + esc(r.ref) : '') + '</a>' : (r.ref ? ' · ' + esc(r.ref) : '');
    return '<span class="sgb-basis">' + esc(w) + link + '</span>';
  }
  function showRead(r, log) {
    var box = $('#sgb-read', ov); if (!box) return;
    if (!r || !r.available) { box.innerHTML = '<p class="sgb-na">' + esc(r ? r.reason : '') + '</p>'; return; }
    var spec = r.spec ? '<p class="sgb-spec">Expected: ' + esc(r.spec.text) + '</p>' : r.band ? '<p class="sgb-spec">Expected: ' + esc(r.band[0] + '–' + r.band[1] + ' ' + (r.unit || '')) + '</p>' : '';
    box.innerHTML = '<p class="sgb-val"><b>' + esc(r.display) + '</b> ' + judgeTag(r) + '</p>' + spec + (r.note ? '<p class="sgb-note">' + esc(r.note) + '</p>' : '') + basisTag(r);
    if (log !== false) addNote(r);
  }
  function addNote(r) {
    var key = r.pt + '|' + r.tool + '|' + r.cond + '|' + r.display;
    if (st.notes.some(function (n) { return n.key === key; })) return;
    st.notes.unshift({ key: key, r: r });
    var ol = $('#sgb-notes', ov); if (!ol) return;
    ol.innerHTML = st.notes.slice(0, 40).map(function (n) { var x = n.r; return '<li><span class="sgb-n-t">' + esc(COND_SHORT[x.cond]) + ' · ' + esc(x.tool === 'SCOPE' ? 'scope' : x.tool === 'LOOK' ? 'look' : x.unit || x.tool) + '</span><b>' + esc(x.label) + '</b><span class="sgb-n-v">' + esc(x.display) + '</span>' + (LV[st.lvl].judge && x.judge ? (x.judge === 'out' ? '<em class="bad">out</em>' : '<em class="ok">in</em>') : '') + '</li>'; }).join('');
    $('#sgb-nn', ov).textContent = st.notes.length + ' reading' + (st.notes.length === 1 ? '' : 's');
  }
  function doScan() {
    st.scan = st.job.scan(st.cond); showScan(st.scan);
    var c = $('#sgb-codes', ov);
    c.innerHTML = st.scan.codes.length ? st.scan.codes.map(function (k) { return '<span class="sgb-code"><b>' + esc(k.code) + '</b> ' + esc(k.title) + '</span>'; }).join('') : '<span class="sgb-muted">No codes stored.</span>';
  }
  function showScan(sc) {
    var out = $('#sgb-scan-out', ov); if (!out) return;
    out.innerHTML = '<h3 class="sgb-h3">Codes</h3>' + (sc.codes.length ? '<ul class="sgb-dtc">' + sc.codes.map(function (k) { return '<li><b>' + esc(k.code) + '</b> ' + esc(k.title) + ' <small>' + esc(k.status) + '</small></li>'; }).join('') + '</ul>' : '<p class="sgb-muted">No codes.</p>') +
      '<h3 class="sgb-h3">Live data · ' + esc(COND_SHORT[st.cond]) + '</h3>' + (sc.pids.length ? '<ul class="sgb-pid">' + sc.pids.map(function (p) { return '<li><span>' + esc(p.name) + '</span><b>' + (p.value == null ? '— (per service info)' : esc(p.value) + ' ' + esc(p.unit)) + '</b>' + (p.band && LV[st.lvl].judge ? '<small>expected ' + p.band[0] + '–' + p.band[1] + ' ' + esc(p.unit) + '</small>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="sgb-muted">No live data for this condition. Try Running.</p>');
  }

  // ---------------------------------------------------------------- scope screen (SVG at the screen's real pixel size)
  function niceDiv(list, need) { for (var i = 0; i < list.length; i++) if (list[i] >= need) return list[i]; return list[list.length - 1]; }
  function drawScope(animate) {
    var scr = $('#sgb-scr', ov), ro = $('#sgb-ro', ov); if (!scr) return;
    var W = Math.max(280, Math.round(scr.clientWidth || 320)), H = Math.round(Math.max(210, Math.min(360, W * 0.6)));
    var padL = 46, padB = 34, padT = 12, padR = 10, gw = W - padL - padR, gh = H - padT - padB, nx = 10, ny = 8;
    var r = st.last, wv = r && r.available && r.wave ? r.wave : null;
    var vmax = wv ? Math.max(wv.hi || 0, wv.v || 0, wv.spike ? wv.spike.v : 0) : 5;
    var vdiv = st.scopeCfg.vdiv === 'auto' ? niceDiv(VDIV, Math.max(vmax, 0.5) / (ny - 2)) : st.scopeCfg.vdiv;
    var periodMs = wv && wv.hz ? 1000 / wv.hz : 10, tdiv;
    if (st.scopeCfg.tdiv !== 'auto') tdiv = st.scopeCfg.tdiv;
    else if (wv && wv.type === 'inj') tdiv = 2;
    else if (wv && wv.type === '60-2') tdiv = niceDiv(TDIV, (1000 / (wv.hz * 60 / 58)) * 22 / nx);
    else tdiv = niceDiv(TDIV, (periodMs * 3) / nx);
    var span = tdiv * nx, zeroY = padT + gh - gh / ny; // 0 V sits one division above the bottom
    LB = [padL, padL + gw];
    function X(ms) { return padL + (ms / span) * gw; }
    function Y(v) { return zeroY - (v / vdiv) * (gh / ny); }
    var s = '<svg class="sgb-scope__svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Scope screen: ' + esc(r && r.available ? r.display : 'no signal') + '">';
    s += '<rect x="' + padL + '" y="' + padT + '" width="' + gw + '" height="' + gh + '" class="sc-bg"/>';
    for (var i = 0; i <= nx; i++) s += '<line x1="' + (padL + i * gw / nx) + '" y1="' + padT + '" x2="' + (padL + i * gw / nx) + '" y2="' + (padT + gh) + '" class="sc-g' + (i === 5 ? ' c' : '') + '"/>';
    for (var j = 0; j <= ny; j++) s += '<line x1="' + padL + '" y1="' + (padT + j * gh / ny) + '" x2="' + (padL + gw) + '" y2="' + (padT + j * gh / ny) + '" class="sc-g"/>';
    for (var k = 0; k <= ny; k++) { if ((ny - 1 - k) % 2) continue; var vv = (ny - 1 - k) * vdiv; s += '<text x="' + (padL - 6) + '" y="' + (padT + k * gh / ny + 4) + '" class="sc-ax" text-anchor="end">' + fmtV(vv) + '</text>'; }
    for (var t = 0; t <= nx; t += 2) s += '<text x="' + (padL + t * gw / nx) + '" y="' + (H - padB + 16) + '" class="sc-ax" text-anchor="middle">' + fmtT(t * tdiv) + '</text>';
    s += '<text x="' + (padL + gw) + '" y="' + (H - 3) + '" class="sc-axl" text-anchor="end">time (ms) · ' + tdiv + ' ms/div</text>';
    s += '<text x="4" y="' + (padT + 10) + '" class="sc-axl">V</text>';
    var strip = $('#sgb-strip', ov); if (strip) strip.textContent = 'CH A · DC · ' + vdiv + ' V/div · ' + tdiv + ' ms/div · trigger ↓ falling edge';
    s += '<path d="M' + padL + ' ' + (zeroY - 5) + ' l7 5 l-7 5 z" class="sc-zero"/>';
    var ann = '';
    if (!wv) { s += '<text x="' + (padL + gw / 2) + '" y="' + (padT + gh / 2) + '" class="sc-msg" text-anchor="middle">' + esc(r && !r.available ? 'No reading' : st.info.noScope ? 'Ohms-only job' : 'Pick a pin') + '</text>'; }
    else {
      var path = '', clip = function (v) { return Math.max(padT, Math.min(padT + gh, Y(v))); };
      if (wv.type === 'flat') { path = 'M' + padL + ' ' + clip(wv.v) + ' H' + (padL + gw); ann += label(padL + gw - 8, clip(wv.v) - 8, wv.unknown ? 'level per service info' : 'flat ' + fmt(wv.v, 2) + ' V: no switching', 'end'); }
      else if (wv.type === 'inj') {
        var t0 = 2 * tdiv, pw = wv.pw_ms, sp = wv.spike ? wv.spike.v : wv.hi;
        path = 'M' + padL + ' ' + clip(wv.hi) + ' H' + X(t0) + ' V' + clip(wv.lo) + ' H' + X(t0 + pw) + ' V' + clip(sp);
        var steps = 14; for (var q = 1; q <= steps; q++) { var tt = t0 + pw + q * 0.06, vv2 = wv.hi + (sp - wv.hi) * Math.exp(-q / 3.2) + (q === 9 ? 0.6 : 0); path += ' L' + X(tt) + ' ' + clip(vv2); }
        path += ' H' + (padL + gw);
        ann += dim(X(t0), X(t0 + pw), clip(wv.lo) - 14, '') + label(X(t0 + pw) + 10, clip(wv.lo) - 6, '← pulse width ' + pw.toFixed(1) + ' ms', 'start');
        ann += label(X(t0 + pw) + 8, Math.max(padT + 14, clip(sp) + 4), 'turn-off spike ' + (wv.spike ? (wv.spike.basis === 'design' ? '(drawn ' + sp + ' V; check > 30 V)' : sp + ' V') : ''), 'start');
        ann += label(padL + gw - 6, clip(wv.hi) + 18, 'battery voltage ' + fmt(wv.hi, 1) + ' V', 'end');
      } else {
        var Tm = 1000 / wv.hz, tx = 0, hiY = clip(wv.hi), loY = clip(wv.lo), first = true;
        if (wv.type === '60-2') {
          // window around the missing-tooth gap: the gap sits about a third of the way in
          var pitch = 1000 / (wv.hz * 60 / 58), n = 58 - Math.floor(0.3 * span / pitch); while (n < 0) n += 60;
          path = 'M' + padL + ' ' + loY; tx = 0;
          while (tx < span) { var idx = n % 60; if (idx < 58) { path += ' H' + X(tx) + ' V' + hiY + ' H' + X(Math.min(span, tx + pitch / 2)) + ' V' + loY; } else if (idx === 58) { ann += dim(X(tx), X(Math.min(span, tx + 2 * pitch)), Math.max(padT + 30, hiY - 12), '') + label(X(tx + pitch), Math.max(padT + 22, hiY - 20), 'missing-tooth gap (sync)', 'middle'); } tx += pitch; n++; }
          path += ' H' + (padL + gw);
        } else {
          // ground-side driver / Hall output: falling edge at the trigger, low for 'on', then high
          path = 'M' + padL + ' ' + hiY; tx = tdiv;
          while (tx < span) { path += ' H' + X(tx) + ' V' + loY + ' H' + X(Math.min(span, tx + wv.on * Tm)) + ' V' + hiY; if (first) { ann += dim(X(tx), X(Math.min(span, tx + Tm)), hiY - 12, 'period ' + fmtT(Tm) + ' ms'); ann += label(X(tx + wv.on * Tm / 2), loY + 16 > padT + gh - 2 ? loY - 8 : loY + 16, 'on ' + Math.round(wv.on * 100) + ' %', 'middle'); first = false; } tx += Tm; }
          path += ' H' + (padL + gw);
        }
      }
      s += '<path d="' + path + '" class="sc-tr' + (animate && !RM.matches ? ' draw' : '') + '"/>' + ann;
      s += '<path d="M' + X(wv.type === 'inj' ? 2 * tdiv : tdiv) + ' ' + padT + ' l-6 -0 l6 9 l6 -9 z" class="sc-trig"/>';
    }
    s += '</svg>';
    scr.innerHTML = s;
    var tr = scr.querySelector('.sc-tr.draw');
    if (tr && tr.getTotalLength) { var L = Math.ceil(tr.getTotalLength()) + 2; tr.style.strokeDasharray = L; tr.style.strokeDashoffset = L; }
    if (ro) {
      if (!wv) { ro.innerHTML = ''; return; }
      var cells = wv.type === 'flat' ? [['Freq', '0.00 Hz'], ['Duty', '—'], ['V max', fmt(wv.v, 2) + ' V'], ['V min', fmt(wv.v, 2) + ' V']] :
        [['Freq', (wv.hz >= 100 ? wv.hz.toFixed(1) : wv.hz.toFixed(2)) + ' Hz'], ['Duty (low)', (wv.on * 100).toFixed(1) + ' %'], ['V max', (wv.spike ? wv.spike.v : wv.hi).toFixed(1) + ' V'], ['V min', wv.lo.toFixed(1) + ' V']];
      if (wv.pw_ms) cells.push(['Pulse width', wv.pw_ms.toFixed(1) + ' ms']);
      ro.innerHTML = cells.map(function (c) { return '<div><small>' + c[0] + '</small><b>' + c[1] + '</b></div>'; }).join('') + (wv.simplified ? '<p class="sgb-muted sgb-ro__n">' + esc(wv.simplified) + '</p>' : '') + (wv.type === '60-2' || wv.type === '4x' ? '<p class="sgb-muted sgb-ro__n">Pattern from the cited example (60-2 crank, 4x cam). High level = this car’s 5 V pull-up (design).</p>' : '');
    }
  }
  function fmtV(v) { return (Math.abs(v) < 10 && v % 1 ? v.toFixed(1) : String(Math.round(v * 10) / 10)); }
  function fmtT(ms) { return ms >= 10 ? String(Math.round(ms)) : ms >= 1 ? (Math.round(ms * 10) / 10).toString() : (Math.round(ms * 100) / 100).toString(); }
  var LB = null; // the scope grid's left / right edge while drawing: labels are kept inside it
  function label(x, y, t, anchor) {
    if (LB) { var w = String(t).length * 6.9; if (anchor === 'middle') x = Math.max(LB[0] + w / 2 + 4, Math.min(LB[1] - w / 2 - 4, x)); else if (anchor === 'start') { if (x + w > LB[1] - 4) { x = LB[1] - 4; anchor = 'end'; } } else if (anchor === 'end') x = Math.max(LB[0] + w + 4, x); }
    return '<text x="' + x + '" y="' + y + '" class="sc-ann" text-anchor="' + anchor + '">' + esc(t) + '</text>'; }
  function dim(a, b, y, t) { return '<line x1="' + a + '" y1="' + y + '" x2="' + b + '" y2="' + y + '" class="sc-dim"/><line x1="' + a + '" y1="' + (y - 4) + '" x2="' + a + '" y2="' + (y + 4) + '" class="sc-dim"/><line x1="' + b + '" y1="' + (y - 4) + '" x2="' + b + '" y2="' + (y + 4) + '" class="sc-dim"/><text x="' + ((a + b) / 2) + '" y="' + (y - 5) + '" class="sc-ann" text-anchor="middle">' + esc(t) + '</text>'; }

  // ---------------------------------------------------------------- repair, verify, payout
  function doRepair() {
    if (!st.rep || st.done) return;
    var res = st.job.repair(st.rep.action, st.rep.target), out = $('#sgb-res', ov);
    if (!res.correct) {
      out.innerHTML = '<div class="sgb-out bad"><b>Comeback.</b> ' + esc(res.message) + ' Keep testing.</div>';
      return;
    }
    st.repaired = true;
    out.innerHTML = '<div class="sgb-out ok"><b>Repair done.</b> Clear the codes and re-test to prove the fix.</div><button type="button" class="btn go" id="sgb-verify">Clear codes &amp; verify</button>';
    $('#sgb-verify', ov).addEventListener('click', verify);
  }
  function verify() {
    if (st.done) return;
    st.job.clearCodes(); var sc = st.job.scan('KOER'); st.scan = sc; doScan();
    var key = st.job.reveal().solution.filter(function (x) { return x.pt !== 'SCAN'; })[0];
    var r = st.job.measure(key.pt, (key.tools || ['V'])[0], key.cond);
    finish(sc, r);
  }
  function finish(sc, r) {
    st.done = true;
    var s = st.job.score(), rv = st.job.reveal(), mult = LV[st.lvl].mult, gain = Math.round(s.points * mult), stars = s.points >= 90 ? 3 : s.points >= 70 ? 2 : 1;
    award(gain, s, stars);
    var out = $('#sgb-res', ov);
    out.innerHTML = '<div class="sgb-win"><p class="eyebrow">Job closed</p><h3>' + esc(rv.name) + '</h3>' +
      '<p class="sgb-stars" aria-label="' + stars + ' of 3 stars">' + '★★★'.slice(0, stars) + '<span>' + '★★★'.slice(stars) + '</span></p>' +
      '<p><b>+' + gain + ' XP</b> · score ' + s.points + ' / 100 · ' + (s.wrongRepairs ? s.wrongRepairs + ' comeback' + (s.wrongRepairs > 1 ? 's' : '') : 'no comebacks') + '</p>' +
      '<p class="sgb-verify">Verify: ' + esc(r.available ? r.label + ' now reads ' + r.display : 'fixed') + ' · codes: ' + (sc.codes.length ? sc.codes.length : 'none') + '</p>' +
      '<h4>What was wrong</h4><p>' + esc(rv.lesson) + '</p>' +
      '<h4>How to prove it</h4><ol class="sgb-path">' + s.steps.map(function (x) { var p = point(x.pt); return '<li class="' + (x.done ? 'done' : '') + '">' + esc(x.pt === 'SCAN' ? 'Scan for codes' : (p ? p.label : x.pt) + (x.cond ? ' · ' + COND_SHORT[x.cond] : '')) + (x.done ? ' <em>✓ you did</em>' : '') + '</li>'; }).join('') + '</ol>' +
      '<p class="sgb-muted">' + esc(s.design) + '</p>' +
      '<div class="row wrap"><button type="button" class="btn go" id="sgb-again">Next signal job</button><button type="button" class="btn ghost" id="sgb-lobby">Signal Bay home</button></div></div>';
    $('#sgb-do', ov).disabled = true;
    $('#sgb-again', ov).addEventListener('click', function () { nextJob(st.lvl); });
    $('#sgb-lobby', ov).addEventListener('click', lobby);
    try { out.scrollIntoView({ block: 'nearest', behavior: RM.matches ? 'auto' : 'smooth' }); } catch (e) { /* old browsers */ }
  }
  function award(gain, s, stars) {
    try {
      var raw = lsGet('gdp-sim-xp'), p = raw ? JSON.parse(raw) : {};
      ['xp', 'jobs', 'fixed', 'streak', 'best', 'stars'].forEach(function (k) { if (typeof p[k] !== 'number') p[k] = 0; });
      p.xp += gain; p.jobs++; p.fixed++; p.streak = s.wrongRepairs ? 0 : p.streak + 1; p.best = Math.max(p.best, p.streak); p.stars += stars;
      lsSet('gdp-sim-xp', JSON.stringify(p));
      window.dispatchEvent(new Event('gdp-sync-merged')); // sim.js reloads its profile and HUD on this event
    } catch (e) { /* keep playing */ }
    try { if (window.GDPPlayer) { window.GDPPlayer.log({ k: 'job', won: true, lvl: st.lvl, sys: st.info.system, hints: 0, under: true, cb: s.wrongRepairs, stars: stars, sig: 1 }); if (window.GDPPlayer.toast) window.GDPPlayer.toast('Signal job fixed', '+' + gain + ' XP'); } } catch (e) { /* player layer optional */ }
  }

  // ---------------------------------------------------------------- boot
  function boot() {
    addEntry();
    var q = qs();
    if (q.signal) {
      if (q.signal === '1') open();
      else open({ cfg: q.cfg || 'GDP-I4P-FWD-AT', fault: q.signal, seed: +(q.seed || 1), level: q.lvl || null });
    }
  }
  window.GDPSignalBay = { open: open, close: close, start: function (cfg, fault, seed, lvl) { return open({ cfg: cfg, fault: fault, seed: seed, level: lvl }); }, state: function () { return st; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
