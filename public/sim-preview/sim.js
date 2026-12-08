/* Gidipea Shop Bay: diagnostic game on the Gidipea fault engine (founder preview). Educational model.
   This file only calls the engine's public API (gdp-fault-engine.js is a copy of vehicle/engine/). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var CONFIGS = ['GDP-I4P-FWD-AT', 'GDP-V6D-AWD-AT', 'GDP-V8G-RWD-MT']; // configs that have wiring sheets
  var KEY = { key_off: 'Off', KOEO: 'On (engine off)', cranking: 'Crank', KOER: 'Run', load_test: 'Load test' };
  var KEY_LCD = { key_off: 'KEY OFF', KOEO: 'KOEO', cranking: 'CRANK', KOER: 'KOER', load_test: 'LOAD' };
  var LEVELS = {
    apprentice: { name: 'Apprentice', mult: 1, hint: 5, hints: true, judge: true, autoKey: true, noticed: true,
      pool: ['T-BAT-WEAK', 'F-STR-BPLUS-HR-01', 'T-GROUND-STRAP-HR', 'T-GEN-NO-OUTPUT', 'T-INJ-WINDING-OPEN', 'F-FUE-INJ1-OPEN-01', 'T-COIL-PRI-OPEN', 'T-LAMP-FEED-OPEN', 'T-LOAD-GROUND-OPEN', 'T-FEED-OPEN', 'T-FUSE-OPEN'] },
    tech: { name: 'Tech', mult: 1.5, hint: 10, hints: true, judge: true, autoKey: false, noticed: true, pool: null },
    master: { name: 'Master', mult: 2, hint: 0, hints: false, judge: false, autoKey: false, noticed: false,
      pool: ['F-NET-GWM-01', 'F-NET-HSSHORT-01', 'F-NET-EXTRATERM-01', 'T-CAN-HL-SHORT', 'T-CAN-BACKBONE-OPEN', 'T-MODULE-UNPLUGGED', 'T-DLC-POWER-OPEN'] }
  };
  var RANKS = [[1, 'Shop Rookie'], [2, 'Lube Tech'], [4, 'Junior Tech'], [6, 'Line Tech'], [9, 'Senior Tech'], [12, 'Master Tech'], [16, 'Shop Legend']];
  var FIRST = ['Maria', 'James', 'Aisha', 'Tom', 'Priya', 'Luis', 'Grace', 'Darnell', 'Mei', 'Owen', 'Fatima', 'Jake', 'Rosa', 'Ken', 'Nadia', 'Victor', 'Hannah', 'Andre', 'Lena', 'Sam', 'Imani', 'Carlos', 'Beth', 'Yusuf', 'Tara', 'Miguel', 'Joy', 'Ray', 'Sofia', 'Dev'];
  var LAST = ['Alvarez', 'Brooks', 'Chen', 'Dawson', 'Ellis', 'Fischer', 'Garcia', 'Hughes', 'Ibrahim', 'Jensen', 'Kim', 'Lopez', 'Moreau', 'Nguyen', 'Okafor', 'Patel', 'Quinn', 'Reyes', 'Silva', 'Turner', 'Usman', 'Vance', 'Walsh', 'Young', 'Zimmer'];
  var THANKS = ['Runs like new. Thank you!', 'You found it! I owe you one.', 'Finally fixed. You are my mechanic now.', 'Perfect. I will tell my friends.', 'That was fast. Thanks, doc!'];

  var E = null, S = null, idx = null, catCache = {}, sheetCache = {};
  var st = { key: 'key_off', tool: null, sheet: null, zoom: 'fit', scan: null, stTab: 'codes', live: {}, stBoot: false, clearAsk: false, gSel: [], graph: false, ffWant: null, rCat: null, rTarget: null, rAction: null, rSys: 'ALL', mSys: 'ALL', lvl: 'apprentice', tipsShown: {}, part: 'BAT', pb: { red: null, black: null, next: 'red', mode: 'V' }, pp: { tip: null }, unplugged: {}, qvSheet: null };
  var job = null;
  var prof = loadProfile();
  // 2026-12-05 human review: one rank for the whole site (lesson XP + challenge bonus + Shop Bay XP), via ../gdp-player.js
  var GP = window.GDPPlayer || null;
  function extXp() { try { return GP ? GP.state(0).ext : 0; } catch (e) { return 0; } }
  function txp() { return prof.xp + extXp(); }
  // learn it -> prove it: ?level=apprentice&sys=STR,CHG&from=GDP-ELEC-104 (links from the lessons)
  var QS = (function () { var o = {}; try { location.search.replace(/^\?/, '').split('&').forEach(function (kv) { var a = kv.split('='); if (a[0]) o[decodeURIComponent(a[0])] = decodeURIComponent(a[1] || ''); }); } catch (e) { /* ignore */ } return o; })();
  var want = { sys: QS.sys ? QS.sys.split(',').filter(Boolean) : null, from: QS.from || null };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(tag, attrs, html) { var e = document.createElement(tag); if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); if (html != null) e.innerHTML = html; return e; }
  function getJSON(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }); }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function h1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length)]; }
  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // ---------------------------------------------------------------- profile (localStorage gdp-sim-xp)
  function loadProfile() {
    var d = { xp: 0, jobs: 0, fixed: 0, streak: 0, best: 0, stars: 0 };
    try { var raw = localStorage.getItem('gdp-sim-xp'); if (raw) { var p = JSON.parse(raw); Object.keys(d).forEach(function (k) { if (typeof p[k] === 'number') d[k] = p[k]; }); } } catch (e) { /* private mode */ }
    return d;
  }
  function saveProfile() { try { localStorage.setItem('gdp-sim-xp', JSON.stringify(prof)); } catch (e) { /* ignore */ } }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function xpFor(n) { return 100 * (n - 1) * n; }
  function levelOf(xp) { var n = 1; while (xp >= xpFor(n + 1)) n++; return n; }
  function rankOf(n) { var r = RANKS[0][1]; RANKS.forEach(function (x) { if (n >= x[0]) r = x[1]; }); return r; }
  function lvlPct(xp) { var n = levelOf(xp), a = xpFor(n), b = xpFor(n + 1); return Math.round(100 * (xp - a) / (b - a)); }
  function renderHud() {
    var X = txp(), n = levelOf(X);
    $('lvl-num').textContent = n; $('lvl-rank').textContent = rankOf(n);
    $('xp-fill').style.width = lvlPct(X) + '%';
    $('xp-txt').textContent = X + ' / ' + xpFor(n + 1) + ' XP';
    $('streak-n').textContent = prof.streak;
    $('bay-stats').innerHTML = '<span>Level ' + n + ' · ' + esc(rankOf(n)) + '</span><span>' + prof.fixed + ' fixed of ' + prof.jobs + ' jobs</span><span>Fix streak ' + prof.streak + ' · best ' + prof.best + '</span><span>' + prof.stars + ' stars earned</span>' + (GP ? '<span>' + GP.streak() + '-day streak</span>' : '');
    var dl = $('bay-daily'); if (dl && GP) dl.innerHTML = GP.dailyHTML({ title: 'Today\u2019s work orders' });
    renderNudge('bay-nudge');
    renderWant();
  }
  // GAM-03 (2026-12-05): the one-line nudge on the bay screen and the results card (always computed from state)
  function renderNudge(id) {
    var n = $(id); if (!n) return; var nu = null;
    try { nu = GP && GP.nudge ? GP.nudge() : null; } catch (e) { nu = null; }
    n.textContent = nu ? nu.t : ''; n.dataset.k = nu ? nu.k : ''; n.classList.toggle('hidden', !nu);
  }
  function renderWant() {
    var b = $('bay-want'); if (!b) return;
    if (!want.sys && !want.from) { b.classList.add('hidden'); return; }
    var L = window.GDP_LESSON_NAMES || {}, nm = want.from ? (L[want.from] || want.from) : '';
    var sysTxt = want.sys ? want.sys.map(function (x) { return GP ? GP.sysName(x) : x; }).join(' or ') : '';
    b.classList.remove('hidden');
    b.innerHTML = '<p class="eyebrow">Prove it</p><p><b>' + (nm ? 'From the lesson: ' + esc(nm) + '. ' : '') + '</b>' + (sysTxt ? 'Your next customers bring <b>' + esc(sysTxt) + '</b> problems.' : 'Your next customer is ready.') + ' Fix one to complete the lesson\u2019s quest.</p>' +
      '<div class="row wrap">' + (want.from ? '<a class="btn ghost" href="../#lesson/' + encodeURIComponent(want.from) + '">Back to the lesson</a>' : '') + (want.sys ? '<button type="button" class="btn ghost" id="b-anysys">Any problem instead</button>' : '') + '</div>';
  }

  // ---------------------------------------------------------------- boot
  renderHud();
  // SIGNIN-SYNC-01 (2026-12-06): ../gdp-sync.js merged account progress into localStorage: re-read the profile so the next save keeps it
  window.addEventListener('gdp-sync-merged', function () { try { prof = loadProfile(); renderHud(); } catch (e) { /* keep playing */ } });
  st.lvl = LEVELS[QS.level] ? QS.level : LEVELS[lsGet('gdp-sim-level')] ? lsGet('gdp-sim-level') : 'apprentice';
  setLevelPick(st.lvl);
  wireStatic();
  Promise.all([GDPFaultEngine.load('data/'), getJSON('svg/index.json')]).then(function (a) {
    E = a[0]; idx = a[1]; $('ver').textContent = 'v' + GDPFaultEngine.VERSION;
    CONFIGS.forEach(function (c) { $('f-cfg').appendChild(el('option', { value: c }, esc(buildWords(c)))); });
    fillFounderFaults();
    $('b-next').disabled = false; updateBayButton();
  }).catch(function (e) { $('load-msg').textContent = 'Could not load the shop: ' + e.message; console.error(e); });

  function syncNextLvl() { var w = $('w-lvlpick'); if (!w) return; w.querySelectorAll('button').forEach(function (b) { var on = b.dataset.lvl === st.lvl; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); $('w-next').firstChild.textContent = 'Next ' + LEVELS[st.lvl].name + ' customer '; }
  function setLevelPick(l) {
    st.lvl = l; lsSet('gdp-sim-level', l);
    document.querySelectorAll('.lvl-card').forEach(function (b) { var on = b.dataset.lvl === l; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
  }
  function updateBayButton() {
    var b = $('b-next');
    if (!E) return;
    if (job && !job.closed) { b.textContent = 'Back to ' + job.name.split(' ')[0] + "'s car"; $('bay-bubble').textContent = job.name.split(' ')[0] + ' is still waiting in bay 1. Finish the job, or hand the keys back from the ticket.'; }
    else { b.textContent = 'Next customer'; $('bay-bubble').textContent = prof.jobs ? 'Back for more? ' + (prof.streak ? 'You are on a ' + prof.streak + '-fix streak. Keep it going.' : 'Pick your level and grab the next customer.') : 'Cars are lining up. Pick your level, then grab the next customer.'; }
  }

  // ---------------------------------------------------------------- fault pools
  function tplOf(f) { return f.template || f.id; }
  function levelOfFault(f) {
    var t = tplOf(f);
    if (LEVELS.apprentice.pool.indexOf(t) >= 0) return 'apprentice';
    if (LEVELS.master.pool.indexOf(t) >= 0) return 'master';
    return 'tech';
  }
  // which system a fault lives in, from its data (same rules as faultSystem(), without starting a job)
  function sysOfFault(cfg, f) {
    var t = f.target || {}, cm = E.cm(cfg);
    if (t.fuse && cm.fuseCircuits[t.fuse]) return cm.circuits[cm.fuseCircuits[t.fuse][0]].system;
    if (t.component && cm.relayById[t.component]) return 'FUSE';
    if (t.circuit && cm.circuits[t.circuit]) return cm.circuits[t.circuit].system;
    if (t.component && cm.components[t.component]) return cm.components[t.component].system;
    if (t.module || t.bus || /NET|CAN/.test(f.id)) return 'NET';
    return null;
  }
  function poolFor(cfg, lvl) { return E.faultsFor(cfg).filter(function (f) { return levelOfFault(f) === lvl; }); }
  function fillFounderFaults() {
    var sel = $('f-fault'); sel.innerHTML = '';
    var groups = { apprentice: el('optgroup', { label: 'Apprentice pool' }), tech: el('optgroup', { label: 'Tech pool' }), master: el('optgroup', { label: 'Master pool' }) };
    E.faultsFor($('f-cfg').value).forEach(function (f) { groups[levelOfFault(f)].appendChild(el('option', { value: f.id }, esc(f.name + ' · ' + f.id))); });
    sel.appendChild(el('option', { value: 'random' }, 'Random from the picked level'));
    ['apprentice', 'tech', 'master'].forEach(function (k) { sel.appendChild(groups[k]); });
  }

  // ---------------------------------------------------------------- words
  function buildWords(cfg) {
    var c = E.cm(cfg), m = /([\d.]+)\s*L\s*(?:inline-(\d+)|V(\d+))/.exec(c.eng.name || '');
    var eng = m ? m[1] + 'L ' + (m[2] ? m[2] + '-cyl' : 'V' + m[3]) : (c.eng.name || '');
    var tr = { AT: 'automatic', MT: 'manual', DCT: 'dual-clutch', CVT: 'CVT' }[c.cfg.trans] || c.cfg.trans;
    return eng + ', ' + c.cfg.drive + ', ' + tr;
  }
  var XSYS = { MOD: 'Modules & connectors', FUSE: 'Fuses & relays', FUSES: 'Fuses', RELAY: 'Relays', GND: 'Grounds', BAT: 'Battery & cables' };
  function sysName(id) { var s = (E.car.systems || []).filter(function (x) { return x.id === id; })[0]; return XSYS[id] || (s ? s.name : id); }
  function sysOrder() { return (E.car.systems || []).map(function (s) { return s.id; }).concat(['BAT', 'FUSE', 'FUSES', 'RELAY', 'GND', 'MOD']); }
  function fuseWords(cm, id) { var f = cm.fuseById[id]; return f ? f.rating_a + ' A, ' + f.description : ''; }
  function relayWords(cm, id) { var r = cm.relayById[id]; return r ? r.name + ', ' + r.description.replace(/,.*$/, '') : ''; }
  function groundWords(id) { var g = E.grounds[id]; return g ? g.location : ''; }
  function shortName(n) { return String(n || '').replace(/\s*\(.*\)\s*$/, ''); }
  // FRC-06: "Data link connector" must not become "Data link connector connector"
  function connWord(n) { return /connector$/i.test(n) ? n : n + ' connector'; }
  function nodeLabel(cm, n) {
    var b = String(n).split('#')[0];
    if (/^SP\d/.test(b)) return 'splice ' + b;
    if (/^S\d/.test(b)) return 'splice ' + b;
    if (/^G\d/.test(b)) return 'ground ' + b;
    if (/^F\d/.test(b)) return 'fuse ' + b;
    var p = b.split('/');
    if (p.length === 2) return p[0] + ' pin ' + p[1];
    return b;
  }
  function circOfNode(cm, n) { var s = String(n); if (s.indexOf('#') > 0) return s.split('#')[1]; return cm.pinCircuit[s] || (cm.nodeCircuit || {})[s] || null; }
  function circFn(cm, c) { var x = cm.circuits[c]; return x ? x.function : ''; }
  function toolKind(tools) {
    tools = tools || [];
    if (tools.indexOf('scan_tool') >= 0) return 'live';
    if (tools.indexOf('dmm_v') >= 0) return 'V';
    if (tools.indexOf('dmm_ohm') >= 0) return 'R';
    if (tools.indexOf('dmm_a') >= 0) return 'A';
    if (tools.indexOf('load_tester') >= 0) return 'LOAD';
    if (tools.some(function (t) { return /smoke/.test(t); })) return 'SMOKE';
    return 'GAUGE';
  }
  var TOOLNAME = { LOAD: 'battery load tester', SMOKE: 'smoke machine', GAUGE: 'gauge', A: 'ammeter (in series)' };
  var KIND_COST = { V: 0.1, A: 0.2, R: 0.2, C: 0.2, G: 0.2, I: 0.1, LOAD: 0.2, SMOKE: 0.4, GAUGE: 0.3, live: 0.1 };

  // ---------------------------------------------------------------- check catalog: every test the shop can do on this build
  function describe(cm, tp) {
    var e = { tp: tp }, m;
    if (/^TP-/.test(tp)) {
      var t = cm.tps[tp] || {}; e.kind = toolKind(t.tools); e.sys = tp.split('-')[1];
      e.title = cap(t.location || tp); e.sub = tp + (TOOLNAME[e.kind] ? ' · ' + TOOLNAME[e.kind] : e.kind === 'live' ? ' · scan tool data' : e.kind === 'R' ? ' · ohms' : ' · volts');
      if (t.binds && t.binds.length === 2) e.leads = [t.binds[0].pin, t.binds[1].pin];
    } else if ((m = /^R:(.+)$/.exec(tp))) {
      var c = cm.components[m[1]] || cm.modules[m[1]]; e.kind = 'R'; e.sys = c ? (c.system || c.home_system) : 'MOD';
      e.title = 'Resistance of ' + (c ? shortName(c.name) : m[1]); e.sub = tp + ' · part unplugged';
    } else if ((m = /^PIN:(.+)$/.exec(tp))) {
      var ab = m[1].split('~'); e.kind = 'V'; var ci = circOfNode(cm, ab[0]); e.sys = ci && cm.circuits[ci] ? cm.circuits[ci].system : 'MOD';
      e.title = ab.length === 2 ? 'Volts between ' + nodeLabel(cm, ab[0]) + ' and ' + nodeLabel(cm, ab[1]) : 'Volts at ' + nodeLabel(cm, ab[0]);
      e.sub = tp + (ci ? ' · ' + ci + ' ' + circFn(cm, ci) : ''); e.leads = ab.length === 2 ? ab : [ab[0], 'chassis ground'];
    } else if ((m = /^CONT:(.+)$/.exec(tp))) {
      e.kind = 'C'; var p = m[1].split('~');
      if (p.length === 1 && cm.circuits[p[0]]) { e.sys = cm.circuits[p[0]].system; e.title = 'Continuity: ' + circFn(cm, p[0]) + ' wire, end to end'; e.sub = tp + ' · both ends unplugged'; }
      else { var cc = circOfNode(cm, p[0]) || circOfNode(cm, p[1]); e.sys = cc && cm.circuits[cc] ? cm.circuits[cc].system : 'MOD'; e.title = 'Continuity: ' + nodeLabel(cm, p[0]) + ' to ' + nodeLabel(cm, p[1]); e.sub = tp + (cc ? ' · ' + cc + ' ' + circFn(cm, cc) : ''); e.leads = p; }
    } else if ((m = /^GND:(.+)$/.exec(tp))) {
      e.kind = 'G'; e.sys = cm.circuits[m[1]] ? cm.circuits[m[1]].system : 'MOD'; e.title = 'Short to ground? ' + cap(circFn(cm, m[1]) || m[1]) + ' wire'; e.sub = tp + ' · ohms to chassis';
      e.leads = [m[1], 'chassis ground'];
    } else if ((m = /^INSPECT:(.+)$/.exec(tp))) {
      var ow = cm.connOwner[m[1]], o = ow && (cm.modules[ow] || cm.components[ow]); e.kind = 'I'; e.sys = 'MOD';
      e.title = 'Look at connector ' + m[1] + (o ? ' (' + shortName(o.name) + ')' : ''); e.sub = tp + ' · visual check';
    } else if ((m = /^FUSE:([A-Z0-9]+)(?:\/(in|out))?$/.exec(tp))) {
      var fw = fuseWords(cm, m[1]); e.sys = 'FUSE';
      if (!m[2]) { e.kind = 'R'; e.title = 'Fuse ' + m[1] + ': ohms across it (pulled)'; e.sub = tp + ' · ' + fw; e.leads = [m[1] + ' blade', m[1] + ' blade']; }
      else { e.kind = 'V'; e.title = 'Volts at fuse ' + m[1] + ', ' + (m[2] === 'in' ? 'input side' : 'load side'); e.sub = tp + ' · ' + fw; e.leads = [m[1] + ' ' + (m[2] === 'in' ? 'input' : 'load') + ' side', 'chassis ground']; }
    } else if ((m = /^RELAY:(.+)$/.exec(tp))) {
      e.kind = 'I'; e.sys = 'FUSE'; e.title = 'Bench-test relay ' + m[1] + ' (' + relayWords(cm, m[1]).split(',')[0] + ')'; e.sub = tp + ' · pulled, 12 V on 85/86, check 30 to 87';
    } else { e.kind = 'V'; e.sys = 'MOD'; e.title = tp; e.sub = tp; }
    if (!e.sys) e.sys = 'MOD';
    return e;
  }
  function catalog(cfg) {
    if (catCache[cfg]) return catCache[cfg];
    var cm = E.cm(cfg), map = {}, list = [];
    function add(step) {
      if (step.tp === 'SCAN' || map[step.tp]) return;
      var e = describe(cm, step.tp); e.cond = step.condition || null; e.unplug = step.unplug || null; e.command = step.command || null;
      map[step.tp] = e; list.push(e);
    }
    var sc0 = E.newScenario(cfg, null, 1);
    sc0.info().test_points.forEach(function (tp) { var t = cm.tps[tp]; add({ tp: tp, condition: preCond(t && t.precondition) }); });
    Object.keys(cm.fuseById).forEach(function (f) { add({ tp: 'FUSE:' + f + '/in', condition: 'KOEO' }); add({ tp: 'FUSE:' + f + '/out', condition: 'KOEO' }); add({ tp: 'FUSE:' + f, condition: 'key_off' }); });
    Object.keys(cm.relayById).forEach(function (r) { add({ tp: 'RELAY:' + r, condition: 'key_off' }); });
    E.faultsFor(cfg).forEach(function (f) { try { E.newScenario(cfg, f.id, 1).reveal().solution_path.forEach(add); } catch (err) { /* refusal: skip */ } });
    list.forEach(function (e) { if (e.command && !e.tagCmd) e.tagCmd = e.command.join(', '); });
    catCache[cfg] = { map: map, list: list };
    return catCache[cfg];
  }
  function preCond(p) { p = String(p || ''); if (/cranking/.test(p)) return 'cranking'; if (/KOER/.test(p)) return 'KOER'; if (/KOEO/.test(p)) return 'KOEO'; if (/load|>= 70/.test(p)) return 'load_test'; return 'key_off'; }
  function entryFor(tp) { var c = catalog(S.cm.id); return c.map[tp] || (c.map[tp] = describe(E.cm(S.cm.id), tp)); }
  function costOf(e) { return KIND_COST[e.kind] || 0.1; }
  function stepLabel(step) { return step.tp === 'SCAN' ? 'Scan the car for codes' : entryFor(step.tp).title; }

  // ---------------------------------------------------------------- spec: ONE lookup used by the meter badge, the footer, the work notes and the diagram pills
  function bandText(sp, unit) {
    if (!sp) return '';
    if (sp.text) return sp.text;
    var u = unit === 'ohm' ? ' Ω' : unit ? ' ' + unit : '';
    return sp.band ? sp.band[0] + ' to ' + sp.band[1] + u : sp.min != null ? 'at least ' + sp.min + u : sp.max != null ? 'no more than ' + sp.max + u : '';
  }
  function specInfo(r) {
    if (!r || r.available === false) return { cls: 'na', label: 'Not possible now', band: '' };
    var sp = r.spec, band = bandText(sp, r.unit), j = r.judgement;
    if ((!j || j === 'unknown') && sp && sp.band) { if (typeof r.value === 'number') j = r.value >= sp.band[0] && r.value <= sp.band[1] ? 'in_spec' : 'out_of_spec'; else if (r.value === 'OL') j = 'out_of_spec'; }
    if (j === 'in_spec') return { cls: 'in', label: 'In spec', band: band };
    if (j === 'out_of_spec') return { cls: 'out', label: 'Out of spec', band: band };
    if (r.basis === 'TBD-unsourced') return { cls: 'na', label: 'No sourced spec yet', band: '' };
    return { cls: 'na', label: band ? 'Compare with the spec' : 'No spec on file', band: band };
  }
  function specLine(r) { var s = specInfo(r); return s.band ? 'Expected: ' + s.band + (r.spec && r.spec.note ? ' · ' + r.spec.note : '') : ''; }

  // ---------------------------------------------------------------- key auto-assist (all levels): the key follows the test, Torque says why
  var KEY_SHORT = { key_off: 'Off', KOEO: 'On', cranking: 'Crank', KOER: 'Run', load_test: 'Load' };
  var KEY_WHY = { key_off: 'Resistance tests need zero power.', KOEO: 'This check needs power on with the engine off.', cranking: 'This check is read while the starter cranks the engine.', KOER: 'This check needs the engine running.', load_test: 'The load tester needs the key off and the battery under load.' };
  function autoKey(c) {
    if (!c || c === st.key || !job || job.closed) return '';
    setKey(c, true); if (st.stTab === 'live' && S) renderScan();
    return 'Switched the key to ' + KEY_SHORT[c] + ' for you. ' + KEY_WHY[c];
  }

  // ---------------------------------------------------------------- where the leads go for a test, and which part's face shows it
  function isGnd(p) { return p === 'CHASSIS' || p === 'BAT/NEG'; }
  function connOf(p) { return String(p).split('/')[0]; }
  function leadsForTp(tp) {
    var cm = E.cm(S.cm.id), m;
    if (/^TP-/.test(tp)) { var b = ((cm.tps[tp] || {}).binds || []).map(function (x) { return x.pin; }).filter(Boolean); return b.length === 2 ? b : b.length === 1 ? [b[0], 'CHASSIS'] : null; }
    if ((m = /^R:(.+)$/.exec(tp))) { var c = cm.components[m[1]], ex = c && (c.expected || []).filter(function (x) { return /resistance/.test(x.param) && x.between && !/tower/.test(x.between.join()); })[0]; if (ex) return [m[1] + '/' + ex.between[0], m[1] + '/' + ex.between[1]]; var l = cm.loads.filter(function (x) { return x.component === m[1] && /\//.test(x.a) && /\//.test(x.b); })[0]; return l ? [l.a, l.b] : null; }
    if ((m = /^PIN:(.+)$/.exec(tp))) { var ab = m[1].split('~'); return ab.length === 2 ? ab : [ab[0], 'CHASSIS']; }
    if ((m = /^CONT:(.+)$/.exec(tp))) { var p = m[1].split('~'); if (p.length === 2) return p; var en = E.circuitEnds(cm, p[0]); return en ? [en.start, en.leaves[0]] : null; }
    if ((m = /^GND:(.+)$/.exec(tp))) { var e2 = E.circuitEnds(cm, m[1]); if (!e2) return null; var pin = [e2.start].concat(e2.leaves).filter(function (n) { return /\//.test(n); })[0]; return pin ? [pin, 'CHASSIS'] : null; }
    if ((m = /^FUSE:([A-Z0-9]+)(?:\/(in|out))?$/.exec(tp))) return m[2] ? [m[1] + ':' + m[2], 'CHASSIS'] : [m[1] + ':in', m[1] + ':out'];
    if ((m = /^RELAY:(.+)$/.exec(tp))) return [m[1] + '/85', m[1] + '/86'];
    return null;
  }
  function partOfPoint(p) {
    if (!p || p === 'CHASSIS') return null;
    var f = /^([A-Z0-9]+):(in|out)$/.exec(p); if (f) return f[1];
    if (/\//.test(p) && E.connectors[connOf(p)]) return connOf(p);
    return null;
  }
  function partForTp(tp) {
    var m = /^INSPECT:(.+)$/.exec(tp); if (m) return E.connectors[m[1]] ? m[1] : null;
    var l = leadsForTp(tp); if (!l) return null;
    var a = partOfPoint(l[0]), b = partOfPoint(l[1]);
    if (a === 'BAT' && b && b !== 'BAT') return b;
    return a || b;
  }
  function ptLabel(p) {
    if (p === 'BAT/POS') return 'Battery +'; if (p === 'BAT/NEG') return 'Battery −'; if (p === 'CHASSIS') return 'Chassis ground';
    var m = /^([A-Z0-9]+):(in|out)$/.exec(p); if (m) return 'Fuse ' + m[1] + ' ' + (m[2] === 'in' ? 'input side' : 'load side');
    var q = String(p).split('/'); return q.length === 2 ? q[0] + ' pin ' + q[1] : String(p).split('#')[0];
  }

  // ---------------------------------------------------------------- parts: drawn from the car data (no images)
  var WIRE = { BK: '#1E1E1E', WH: '#F4F4F0', RD: '#D3302A', GN: '#2E8B3E', BU: '#2563C9', YE: '#F2C418', BN: '#7A4A24', VT: '#7D3CC0', OG: '#F08A24', GY: '#8B8F96', PK: '#F29AC2', LG: '#9ED46A', TN: '#C9A77A', SR: '#C0C0C0' };
  function wireCols(color) { var c = String(color || '').split(' ').pop().split('/'); return [WIRE[c[0]] || '#9AA0A6', WIRE[c[1]] || null]; }
  var FUSECOL = { 2: '#8E8E8E', 3: '#B98A5E', 5: '#C9A77A', 7.5: '#7A4A24', 10: '#D3302A', 15: '#2563C9', 20: '#F2C418', 25: '#E6E6E6', 30: '#2E8B3E', 40: '#F08A24' };
  function partInfo(id) {
    if (!S || !id) return null;
    var cm = E.cm(S.cm.id);
    if (cm.fuseById[id]) {
      var f = cm.fuseById[id];
      return { kind: 'fuse', id: id, rating: f.rating_a, title: 'Fuse ' + id + ' · ' + f.rating_a + ' A', sub: cap(f.description) + ' · ' + (f.box === 'PDC-I' ? 'interior fuse box' : 'underhood fuse box'),
        pins: [{ n: 'IN', pt: id + ':in', role: 'input side (fuse-box bus)', fn: 'supply', used: true }, { n: 'OUT', pt: id + ':out', role: 'load side (out to the circuit)', fn: (cm.fuseCircuits[id] || []).join(', '), used: true }] };
    }
    var c = E.connectors[id]; if (!c) return null;
    var ow = cm.connOwner[id] || c.owner, o = ow && (cm.components[ow] || cm.modules[ow]);
    var pins = Object.keys(c.pins).map(function (n) {
      var p = c.pins[n], cid = (p.circuits || []).filter(function (x) { return cm.circuits[x]; })[0];
      return { n: n, pt: id + '/' + n, circuit: cid || null, role: p.role || '', color: cid ? cm.circuits[cid].color : '', fn: cid ? cm.circuits[cid].function : '', used: !!cid };
    });
    pins.sort(function (a, b) { var x = parseInt(a.n, 10), y = parseInt(b.n, 10); return isNaN(x) || isNaN(y) ? String(a.n).localeCompare(String(b.n)) : x - y; });
    if (id === 'BAT') pins.sort(function (a) { return a.n === 'POS' ? -1 : 1; });
    var kind = c.kind === 'relay' ? 'relay' : id === 'BAT' ? 'battery' : cm.moduleOfConn[id] ? 'module' : c.kind === 'inline' ? 'inline' : 'device';
    var title = kind === 'relay' ? 'Relay ' + id + ' socket' + (cm.relayById[id] ? ' · ' + cm.relayById[id].name : '') : kind === 'battery' ? 'Battery posts' : kind === 'inline' ? 'Inline connector ' + id : connWord(o ? shortName(o.name) : id);
    var used = pins.filter(function (p) { return p.used; }).length;
    return { kind: kind, id: id, title: title, sub: id + ' · ' + pins.length + ' cavit' + (pins.length === 1 ? 'y' : 'ies') + (used < pins.length ? ', ' + used + ' used' : '') + (kind === 'module' ? ' · module (' + cm.moduleOfConn[id] + ') pins' : ''), pins: pins, owner: ow, module: cm.moduleOfConn[id] || null };
  }
  // HOTSPOT-FIX-01: the car stage's hotspots = this build's parts + a hotspot on each fuse box that holds one of its fuses
  // (a tap on a box opens the fuse box, as before)
  function carParts() {
    var ids = partList().map(function (P) { return P.id; }), cm = E.cm(S.cm.id);
    Object.keys(cm.fuseById).forEach(function (f) { var b = cm.fuseById[f].box; if (b && ids.indexOf(b) < 0) ids.push(b); });
    return ids;
  }
  function partList() {
    var cm = E.cm(S.cm.id), out = [];
    // HOTSPOT-FIX-01: only connectors this build has (no coil 5-8 on an inline-4, no coil 7-8 on a V6)
    Object.keys(E.connectors).forEach(function (id) { if (cm.connPresent && !cm.connPresent(id)) return; var P = partInfo(id); if (P && P.pins.some(function (p) { return p.used; })) out.push(P); });
    Object.keys(cm.fuseById).forEach(function (id) { out.push(partInfo(id)); });
    var ord = { battery: 0, device: 1, relay: 2, fuse: 3, module: 4, inline: 5 };
    return out.sort(function (a, b) { return (ord[a.kind] - ord[b.kind]) || a.title.localeCompare(b.title, undefined, { numeric: true }); });
  }

  // face: housing + numbered cavities, each ringed in its wire colour, labelled by circuit. Cavity hit area >= 44 px.
  function faceSVG(P, mk) {
    var n = P.pins.length, cols = P.kind === 'fuse' || P.kind === 'battery' ? 2 : P.kind === 'relay' ? 2 : n <= 4 ? n : n <= 8 ? 4 : n <= 18 ? 6 : 7;
    var rows = Math.ceil(n / cols), CW = 96, CH = 110, pad = 18, top = P.kind === 'fuse' ? 26 : 30, W = cols * CW + pad * 2, H = rows * CH + pad + top + (P.kind === 'fuse' ? 70 : 6);
    var s = '<svg class="face" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="group" aria-label="' + esc(P.title) + '">';
    if (P.kind === 'fuse') {
      var fc = FUSECOL[P.rating] || '#C9A77A';
      s += '<rect x="' + (pad + 6) + '" y="10" width="' + (W - pad * 2 - 12) + '" height="' + (CH + 6) + '" rx="16" fill="' + fc + '" fill-opacity=".9" stroke="#16181B" stroke-width="3"/>';
      s += '<text x="' + W / 2 + '" y="' + (CH + 2) + '" class="frate">' + esc(P.rating) + 'A</text>';
      s += '<rect x="' + (pad + CW / 2 - 16) + '" y="' + (CH + 16) + '" width="32" height="52" rx="4" class="blade"/><rect x="' + (pad + CW * 1.5 - 16) + '" y="' + (CH + 16) + '" width="32" height="52" rx="4" class="blade"/>';
    } else if (P.kind === 'battery') {
      s += '<rect x="8" y="14" width="' + (W - 16) + '" height="' + (H - 20) + '" rx="14" class="bat"/>';
    } else {
      s += '<rect x="6" y="14" width="' + (W - 12) + '" height="' + (H - 18) + '" rx="18" class="hs' + (P.kind === 'module' ? ' mod' : '') + '"/><rect x="' + (W / 2 - 34) + '" y="3" width="68" height="18" rx="6" class="latch"/>';
    }
    P.pins.forEach(function (p, i) {
      var cx = pad + (i % cols) * CW + CW / 2, cy = top + Math.floor(i / cols) * CH + 38;
      if (!p.used) { s += '<g class="cav off" aria-hidden="true"><rect class="slot" x="' + (cx - 30) + '" y="' + (cy - 30) + '" width="60" height="60" rx="12"/><text class="num dim" x="' + cx + '" y="' + (cy + 6) + '">' + esc(p.n) + '</text></g>'; return; }
      var wc = wireCols(p.color), lab = P.kind === 'fuse' ? (p.n === 'IN' ? 'input' : 'load') : (p.circuit || '');
      var aria = ptLabel(p.pt) + (p.circuit ? ', circuit ' + p.circuit + ' ' + p.fn : '') + (p.role ? ', ' + p.role : '');
      s += '<g class="cav' + (mk.red === p.pt ? ' r' : '') + (mk.black === p.pt ? ' b' : '') + (mk.tip === p.pt ? ' t' : '') + '" data-pt="' + esc(p.pt) + '" tabindex="0" role="button" aria-label="' + esc(aria) + '">';
      s += '<rect class="slot" x="' + (cx - 34) + '" y="' + (cy - 34) + '" width="68" height="68" rx="14"/>';
      if (P.kind === 'fuse') s += '<circle class="ring" cx="' + cx + '" cy="' + cy + '" r="22" fill="#2A2D32"/>';
      else { s += '<circle class="ring" cx="' + cx + '" cy="' + cy + '" r="24" fill="' + wc[0] + '"/>'; if (wc[1]) s += '<circle cx="' + cx + '" cy="' + cy + '" r="21" fill="none" stroke="' + wc[1] + '" stroke-width="6" stroke-dasharray="9 9"/>'; }
      s += '<circle class="term" cx="' + cx + '" cy="' + cy + '" r="14"/><text class="num" x="' + cx + '" y="' + (cy + 5) + '">' + esc(p.n) + '</text>';
      s += '<text class="cl" x="' + cx + '" y="' + (cy + 50) + '">' + esc(lab) + '</text>';
      if (mk.red === p.pt) s += '<g class="mk"><circle cx="' + (cx + 25) + '" cy="' + (cy - 25) + '" r="14" fill="#D3302A" stroke="#fff" stroke-width="2.5"/><text x="' + (cx + 25) + '" y="' + (cy - 20) + '" class="mkt">R</text></g>';
      if (mk.black === p.pt) s += '<g class="mk"><circle cx="' + (cx - 25) + '" cy="' + (cy - 25) + '" r="14" fill="#16181B" stroke="#fff" stroke-width="2.5"/><text x="' + (cx - 25) + '" y="' + (cy - 20) + '" class="mkt">B</text></g>';
      if (mk.tip === p.pt) s += '<g class="mk"><circle cx="' + (cx + 25) + '" cy="' + (cy - 25) + '" r="14" fill="#E85920" stroke="#16181B" stroke-width="2.5"/><text x="' + (cx + 25) + '" y="' + (cy - 20) + '" class="mkt dk">P</text></g>';
      s += '</g>';
    });
    return s + '</svg>';
  }

  // ---------------------------------------------------------------- probe boards (Multimeter: RED + BLACK leads; Circuit Probe: one tip)
  function boardHTML(pp) {
    var FIXED_PTS = [['BAT/POS', 'Battery +', 'pos'], ['BAT/NEG', 'Battery −', 'neg'], ['CHASSIS', 'Chassis ground', 'gnd']];
    var k = pp ? 'pp' : 'pb';
    return '<div class="pb-head"><div class="pb-tt"><b id="' + k + '-title">Pick a part</b><small id="' + k + '-sub"></small></div>' +
      '<div class="pb-btns"><button type="button" class="btn ghost sm" data-act="change">Change part</button><button type="button" class="btn ghost sm" data-act="diagram">Diagram</button></div></div>' +
      '<div class="pb-pick hidden" data-role="pick"><input type="search" class="search" data-role="search" placeholder="Search a part: injector 2, ECM, F10, K02, fan…" autocomplete="off" spellcheck="false"><div class="check-list short" data-role="plist"></div></div>' +
      (pp ? '<p class="pb-how">Probe clipped to the battery. <b>1</b> touch the tip to a point, <b>2</b> press the rocker.</p>' :
        '<div class="pb-leads"><button type="button" class="lead red" data-lead="red"><i></i><span>RED lead</span><b data-role="red-at">tap a point</b></button><button type="button" class="lead black" data-lead="black"><i></i><span>BLACK lead</span><b data-role="black-at">tap a point</b></button></div>' +
        '<div class="seg pb-mode" role="radiogroup" aria-label="Meter mode"><button type="button" data-m="V" role="radio">Volts <small>DC V</small></button><button type="button" data-m="R" role="radio">Ohms <small>Ω, key off</small></button></div>') +
      '<div class="face-wrap" data-role="face"></div>' +
      '<div class="pb-fixed" data-role="fixed">' + FIXED_PTS.map(function (f) { return '<button type="button" class="fx ' + f[2] + '" data-pt="' + f[0] + '"><i></i>' + f[1] + '</button>'; }).join('') + '<button type="button" class="fbx-btn" data-act="fusebox"><i></i>Fuse boxes</button></div>' +
      '<button type="button" class="chip plug" data-act="plug">Connector: plugged in</button>' +
      (pp ? '<div class="pp-rocker"><button type="button" class="pp-btn pwr" data-pp="power">+ Power<small>12 V to the tip</small></button><button type="button" class="pp-btn gnd" data-pp="ground">− Ground<small>ground to the tip</small></button></div>' +
        '<div class="pp-out" id="pp-out"><div class="pp-volt" id="pp-volt"><div class="pp-leds"><span class="pp-led red" id="pp-led-r"><i></i>RED +</span><span class="pp-led green" id="pp-led-g"><i></i>GRN −</span></div><div class="pp-vread"><span id="pp-volts">----</span><small id="pp-vstate">TIP NOT ON A POINT</small></div></div><div class="pp-vnote" id="pp-vnote">Touch the tip to a point: the display reads its voltage to battery negative.</div><div class="pp-lcd"><span id="pp-amps">0.0 A</span><small id="pp-state">READY</small></div><div class="pp-res" id="pp-res">Nothing applied yet.</div></div>' : '') +
      '<details class="pb-pins-wrap"><summary>Pin list (tap a row to place ' + (pp ? 'the tip' : 'a lead') + ')</summary><div class="pb-pins" data-role="pins"></div></details>';
  }
  function boards() { return [{ el: $('pb'), pp: false }, { el: $('pp'), pp: true }]; }
  function q(el, role) { return el.querySelector('[data-role="' + role + '"]'); }
  function renderBoards() {
    if (!S) return;
    var P = partInfo(st.part) || partInfo('BAT'); st.part = P.id;
    boards().forEach(function (b) {
      var el = b.el, mk = b.pp ? { tip: st.pp.tip } : { red: st.pb.red, black: st.pb.black };
      el.querySelector(b.pp ? '#pp-title' : '#pb-title').textContent = P.title;
      el.querySelector(b.pp ? '#pp-sub' : '#pb-sub').textContent = P.sub;
      q(el, 'face').innerHTML = faceSVG(P, mk);
      q(el, 'pins').innerHTML = P.pins.filter(function (p) { return p.used; }).map(function (p) {
        var tag = (mk.red === p.pt ? '<span class="lt r">RED</span>' : '') + (mk.black === p.pt ? '<span class="lt b">BLACK</span>' : '') + (mk.tip === p.pt ? '<span class="lt t">TIP</span>' : '');
        return '<button type="button" class="pin-row" data-pt="' + esc(p.pt) + '"><span class="pn">' + esc(p.n) + '</span><span class="pw"><b>' + esc(p.circuit || ptLabel(p.pt)) + '</b> ' + esc(cap(p.fn || '')) + '<small>' + esc(p.role) + (p.color ? ' · ' + esc(p.color) : '') + '</small></span>' + tag + '</button>';
      }).join('');
      el.querySelectorAll('.fx').forEach(function (x) { var pt = x.dataset.pt; x.classList.toggle('r', mk.red === pt); x.classList.toggle('b', mk.black === pt); x.classList.toggle('t', mk.tip === pt); });
      var plug = el.querySelector('[data-act="plug"]'), pluggable = P.kind !== 'fuse' && P.kind !== 'battery';
      plug.classList.toggle('hidden', !pluggable); plug.classList.toggle('on', !!st.unplugged[P.id]);
      plug.textContent = st.unplugged[P.id] ? 'Connector: unplugged (probing the harness side)' : 'Connector: plugged in (back-probing)';
      if (b.pp && !st.pp.tip) ppShow(null, null);
      if (!b.pp) {
        q(el, 'red-at').textContent = st.pb.red ? ptLabel(st.pb.red) : 'tap a point'; q(el, 'black-at').textContent = st.pb.black ? ptLabel(st.pb.black) : 'tap a point';
        el.querySelectorAll('.lead').forEach(function (x) { x.classList.toggle('on', x.dataset.lead === st.pb.next); });
        el.querySelectorAll('.pb-mode button').forEach(function (x) { var on = x.dataset.m === st.pb.mode; x.classList.toggle('on', on); x.setAttribute('aria-checked', on ? 'true' : 'false'); });
      }
    });
  }
  function renderPartPick(el) {
    var qy = q(el, 'search').value.trim().toLowerCase();
    var rows = partList().filter(function (P) { return !qy || (P.title + ' ' + P.sub + ' ' + P.id).toLowerCase().indexOf(qy) >= 0; }).slice(0, 60);
    q(el, 'plist').innerHTML = rows.length ? rows.map(function (P) { return '<button type="button" class="ck" data-part="' + esc(P.id) + '"><span class="ic">' + ({ fuse: 'F', relay: 'K', module: 'ECU', battery: '+−', inline: 'C' }[P.kind] || P.pins.length) + '</span><span class="tx"><b>' + esc(P.title) + '</b><small>' + esc(P.sub) + '</small></span></button>'; }).join('') : '<div class="empty-list">No part matches.</div>';
  }
  // VIS-02 (2026-12-05): the car stage draws this job's build and the symptoms the engine reports (car-visuals.js)
  function carLook() { if (window.GDPCarStage && window.GDPCarStage.setLook && window.GDPCarVisuals && S) { try { window.GDPCarStage.setLook(window.GDPCarVisuals.look(S)); } catch (e) { /* drawing only: never block the job */ } } }
  // CAR-01 (2026-12-05): the car stage camera follows the part being worked on (car-stage.js; locations are illustrative)
  function carFocus(id) {
    if (!window.GDPCarStage || !S || !id) return;
    var cm = E.cm(S.cm.id), c = E.connectors[id], f = cm.fuseById[id], P = partInfo(id);
    window.GDPCarStage.focus(id, { zone: c && c.zone, owner: c && (cm.connOwner[id] || c.owner), box: f ? f.box : c && c.kind === 'relay' && cm.relayById[id] ? cm.relayById[id].box : null, title: P ? P.title : null });
  }
  // CAR-02 (2026-12-05): a tap on a part of the car opens that part on the meter (or the Circuit Probe if it is in hand) right
  // next to the car, and the page stays where it is: the car stage zooms instead. Fuse boxes open the fuse box overlay.
  function pickFromCar(id) {
    if (!job || !S) return;
    if (id === 'PDC-U' || id === 'PDC-I') { openFuseBox(st.tool === 'pprobe'); return; }
    var hold = holdPlace($('car-stage'));
    if (!showPart(id)) { carFocus(id); hold(); return; }
    if (st.tool !== 'meter' && st.tool !== 'pprobe') setTool('meter', { noScroll: true });
    hold();
    var P = partInfo(id); if (job.lvl !== 'master') tipOnce('carpick', 'Here is ' + (P ? P.title : id) + '. Tap a cavity to place the RED lead.');
  }
  // CAR-02: keep an element at the same spot on screen while the content around it changes (iOS Safari has no scroll anchoring,
  // so a part face or a reading that grows above it would push it down). Returns a function to call after the change; it re-checks
  // on the next frame too, after the ticket / layout observers have run.
  function holdPlace(el) {
    if (!el) return function () {};
    var t0 = el.getBoundingClientRect().top, fix = function () { var d = el.getBoundingClientRect().top - t0; if (Math.abs(d) > 1) window.scrollBy(0, d); };
    return function () { fix(); requestAnimationFrame(fix); setTimeout(fix, 60); };
  }
  // CAR-02: bring an element into view only as far as needed (below the sticky HUD / car stage, above the tool tray).
  // Never jumps to the top of the page; does nothing when the element is already on screen.
  function nearView(el, pad) {
    if (!el) return; pad = pad || 8;
    var r = el.getBoundingClientRect(), top = $('hud').getBoundingClientRect().bottom, cs = $('car-stage');
    if (cs && getComputedStyle(cs).position === 'sticky') { var c = cs.getBoundingClientRect(); if (c.top <= top + 2 && c.right > r.left && c.left < r.right) top = Math.max(top, c.bottom); }
    var tray = $('tray'), bottom = tray && getComputedStyle(tray).display !== 'none' ? tray.getBoundingClientRect().top : window.innerHeight;
    if (r.top >= top + pad - 1 && r.top < bottom - 100) return;
    window.scrollTo({ top: Math.max(0, window.scrollY + r.top - top - pad), behavior: RM.matches ? 'auto' : 'smooth' });
  }
  // UI-READ (2026-12-05): mirror each reading into the floating readout window (readout.js). The tool's own display is unchanged.
  function roShow(o) { if (window.GDPReadout) try { window.GDPReadout.show(o); } catch (err) { console.warn(err); } }
  function roSplit(t) { return window.GDPReadout ? window.GDPReadout.split(t) : [t, '']; }
  function showPart(id, opts) {
    opts = opts || {};
    if (!partInfo(id)) return false;
    carFocus(id);
    if (st.part !== id && !opts.keepLeads) { st.pb.red = null; st.pb.black = null; st.pb.next = 'red'; st.pp.tip = null; }
    st.part = id; boards().forEach(function (b) { q(b.el, 'pick').classList.add('hidden'); });
    renderBoards(); return true;
  }
  // a list / diagram test shows its part with the leads where a tech would put them
  function syncBoardTo(e) {
    var part = partForTp(e.tp), l = leadsForTp(e.tp); if (!part) return;
    carFocus(part);
    st.part = part; if (l) { st.pb.red = l[0]; st.pb.black = l[1]; st.pb.next = 'red'; }
    if (e.kind === 'R' || e.kind === 'C' || e.kind === 'G') st.pb.mode = 'R'; else if (e.kind === 'V') st.pb.mode = 'V';
    if (e.unplug && e.unplug.indexOf(part) >= 0) st.unplugged[part] = true;
    renderBoards();
  }
  function placePoint(pt, pp) {
    if (!S || !job) return;
    if (pp) { st.pp.tip = pt; renderBoards(); clipAnim(pt, true); var pr = ppRead(true); $('pp-res').textContent = 'Tip on ' + ptLabel(pt) + (pr && typeof pr.value === 'number' && pr.available !== false ? ' reads ' + ppVolts(pr) : '') + '. Press + Power or − Ground.'; return; }
    var pb = st.pb;
    if (isGnd(pt) && !pb.armed) pb.next = 'black';
    else if (pb.red && pb.black && !pb.armed) pb.next = 'red';
    pb.armed = false;
    var other = pb.next === 'red' ? 'black' : 'red';
    pb[pb.next] = pt; if (pb[other] === pt) pb[other] = null;
    if (!pb[other]) pb.next = other;
    renderBoards();
    clipAnim(pt, false);
    if (pb.red && pb.black) pbRead();
    else $('dmm-where').textContent = (pb.red ? 'RED on ' + ptLabel(pb.red) + '. ' : '') + (pb.black ? 'BLACK on ' + ptLabel(pb.black) + '. ' : '') + 'Now place the ' + pb.next.toUpperCase() + ' lead.';
  }
  function pbRead() {
    var pb = st.pb; if (!S || !job || !pb.red || !pb.black) return;
    if (st.dmmPos === 'VAC' || st.dmmPos === 'A') { dmmNoModel(st.dmmPos); return; }
    var wasC = st.dmmPos === 'C' && pb.mode === 'R';
    var rs = S.resolveProbe(pb.red, pb.black, pb.mode);
    if (rs.multi) rs = rs.multi.filter(function (c) { return preCond(c.pre) === st.key; })[0] || rs.multi[0];
    if (rs.error) {
      resetDmm(); dial(wasC ? 'C' : pb.mode); $('lcd-v').textContent = '----'; $('dmm-where').textContent = ptLabel(pb.red) + ' to ' + ptLabel(pb.black);
      $('dmm-leads').innerHTML = leadLine([pb.red, pb.black]); $('dmm-j').textContent = 'Not possible'; $('dmm-j').className = 'pill na'; $('dmm-note').textContent = rs.error;
      roShow({ tool: 'Multimeter', label: pb.mode === 'R' ? 'OHMS' : 'DC V', value: '----', unit: '', state: 'Not possible', tone: 'na', where: ptLabel(pb.red) + ' to ' + ptLabel(pb.black) });
      say(rs.error); return;
    }
    var e = Object.assign({}, entryFor(rs.tp)), conn = E.connectors[st.part] ? st.part : null;
    e.cond = pb.mode === 'R' ? 'key_off' : e.cond;
    // ohms on a part: auto-assist unplugs it (a meter never ohms a part that is still wired into a powered circuit)
    if (pb.mode === 'R' && conn && !st.unplugged[conn] && /^(R:|CONT:|GND:)/.test(rs.tp) && E.connectors[conn].kind !== 'relay' && conn !== 'BAT') e.unplug = [conn];
    if (!e.unplug && conn && st.unplugged[conn]) e.unplug = [conn];
    if (e.unplug) e.unplug.forEach(function (c) { st.unplugged[c] = true; });
    e.leads = [pb.red, pb.black];
    var res = measure(e, function (cond, opts) { return S.probe(pb.red, pb.black, pb.mode, cond, opts); });
    if (!res) return;
    showOnDmm(e, res); renderBoards();
    if (wasC && res.r.available !== false) contShow(res.r);
    return res.r;
  }

  // ---------------------------------------------------------------- Circuit Probe
  // PP-01 (2026-12-05): the tip READS like a real Circuit Probe: the voltage of the point to battery negative (the probe's own
  // ground clip), from the engine (S.resolveProbe + S.probe, same check and same log as a meter lead on that point).
  // LED thresholds are GAME DESIGN, not a sourced spec: red when the tip sees >= 1 V, green when the engine says the node is
  // wired to ground (or the tip is on chassis / battery −) and reads under 0.1 V, no LED otherwise (open / floating).
  // Where the engine has no number (signal pins not sourced yet, safety rules) the display shows ---- and the engine's own note.
  var PP_RED_V = 1.0, PP_GND_V = 0.1;
  function ppVolts(r) { return r.display || (h1(r.value) + ' V'); }
  function ppRead(bill) {
    var pt = st.pp.tip; if (!S || !job || !pt) return null;
    var conn = partOfPoint(pt), opts = {}; if (conn && E.connectors[conn] && st.unplugged[conn]) opts.unplug = [conn];
    var r;
    if (pt === 'BAT/NEG') r = { value: 0, unit: 'V', basis: 'physics', display: '0.00 V', note: 'tip on battery negative: the same point as the probe\'s own ground clip' };
    else {
      var rs; try { rs = S.resolveProbe(pt, 'BAT/NEG', 'V'); } catch (err) { rs = { error: err.message }; }
      if (rs && rs.multi) rs = rs.multi.filter(function (c) { return preCond(c.pre) === st.key; })[0] || rs.multi[0];
      if (!rs || rs.error) r = { available: false, value: null, note: (rs && rs.error) || 'The probe cannot read that point.' };
      else if (bill && !job.closed) {
        // billed like a meter reading (KIND_COST), logged in the work notes; the key stays where the tech put it
        var e = Object.assign({}, entryFor(rs.tp)); e.cond = null; e.leads = [pt, 'BAT/NEG']; e.title = 'Circuit Probe read: ' + e.title;
        if (opts.unplug) e.unplug = opts.unplug; else e.unplug = null;
        var res = measure(e, function (cond, o) { return S.probe(pt, 'BAT/NEG', 'V', cond, o); }); r = res ? res.r : null;
      } else { try { r = S.probe(pt, 'BAT/NEG', 'V', st.key, opts); } catch (err) { r = { available: false, value: null, note: err.message }; } }
    }
    ppShow(pt, r); return r;
  }
  function ppShow(pt, r) {
    var vEl = $('pp-volts'); if (!vEl) return;
    var led = 'none', txt = '----', state = 'TIP NOT ON A POINT', nt = 'Touch the tip to a point: the display reads its voltage to battery negative.';
    if (pt && r) {
      var num = typeof r.value === 'number' && r.available !== false;
      if (num) {
        txt = ppVolts(r);
        if (r.value >= PP_RED_V) { led = 'red'; state = 'POSITIVE · RED LED'; }
        else if (Math.abs(r.value) < PP_GND_V && (isGnd(pt) || /wired to ground/.test(r.note || ''))) { led = 'green'; state = 'GROUND · GREEN LED'; }
        else if (/no path to supply/.test(r.note || '')) state = 'OPEN · NO LED';
        else state = 'LOW · NO LED';
      } else state = r.available === false ? 'NO READING' : r.basis === 'TBD-unsourced' ? 'NOT SOURCED YET' : 'NOT PROBED';
      nt = ptLabel(pt) + ' · key ' + KEY[st.key] + (r.text ? ' · ' + r.text : '') + (r.note ? ' · ' + cap(r.note) : '') + (r.basis && num ? ' (' + r.basis + ')' : '');
    }
    vEl.textContent = txt; $('pp-vstate').textContent = state; $('pp-vnote').textContent = nt;
    $('pp-led-r').classList.toggle('on', led === 'red'); $('pp-led-g').classList.toggle('on', led === 'green');
    $('pp-led-r').setAttribute('aria-label', 'red LED ' + (led === 'red' ? 'on' : 'off')); $('pp-led-g').setAttribute('aria-label', 'green LED ' + (led === 'green' ? 'on' : 'off'));
    var pv = $('pp-volt'); pv.dataset.led = led;
    if (pt && r && !RM.matches) { pv.classList.remove('settle'); void pv.offsetWidth; pv.classList.add('settle'); }
    if (pt && r) { var ps = roSplit(txt); roShow({ tool: 'Circuit Probe', label: 'Tip volts', value: ps[0], unit: ps[1], state: state, tone: led === 'red' ? 'pos' : led === 'green' ? 'gnd' : '', where: ptLabel(pt) + ' · key ' + KEY[st.key] }); }
  }
  function ppApply(mode) {
    if (!S || !job || job.closed) return;
    var pt = st.pp.tip; if (!pt) { say('Touch the probe tip to a point on the part first.'); return; }
    var conn = partOfPoint(pt), opts = {}; if (conn && E.connectors[conn] && st.unplugged[conn]) opts.unplug = [conn];
    var r; try { r = S.powerProbe(pt, mode, st.key, opts); } catch (err) { console.warn(err); say('The probe cannot reach that point.'); return; }
    addHours(0.1); job.tests++;
    var out = $('pp-out'); out.className = 'pp-out ' + (r.breaker_tripped ? 'trip' : r.result === 'runs' ? 'ok' : r.result === 'refused' ? 'trip' : '') + (r.damage_risk ? ' warn' : '');
    $('pp-amps').textContent = r.breaker_tripped ? 'TRIP' : r.result === 'refused' ? '----' : (r.amps_text || '0.0 A');
    $('pp-state').textContent = r.breaker_tripped ? 'BREAKER TRIPPED · reset' : r.result === 'refused' ? 'NOT APPLIED' : (mode === 'power' ? '+12 V ON TIP' : 'GROUND ON TIP');
    var pa = roSplit($('pp-amps').textContent); roShow({ tool: 'Circuit Probe', label: mode === 'power' ? '+ Power applied · amps' : '− Ground applied · amps', value: pa[0], unit: pa[1], state: $('pp-state').textContent, tone: r.breaker_tripped || r.damage_risk ? 'out' : '', where: ptLabel(pt) });
    var icons = (r.ran || []).map(function (x) { return '<li class="ran ' + esc(x.kind) + '"><i class="ico ' + (/^FAN/.test(x.component) ? 'fan' : x.component === 'FP' ? 'pump' : x.kind === 'lamp' ? 'lamp' : x.kind === 'relay_coil' ? 'relay' : 'coil') + '"></i><b>' + esc(x.label) + '</b> ' + esc(x.verb) + '<small>' + h1(x.amps) + ' A' + (x.basis === 'design' ? ' (typical)' : '') + '</small></li>'; }).join('');
    $('pp-res').innerHTML = (r.warning ? '<p class="pp-warn">' + esc(r.warning) + ' <b>−10 pts</b></p>' : '') + (icons ? '<ul class="pp-ran">' + icons + '</ul>' : '') + '<p>' + esc(r.note || '') + '</p>';
    var resTxt = r.breaker_tripped ? 'breaker tripped' : r.result === 'refused' ? 'not applied' : r.ran.length ? r.ran.map(function (x) { return x.label + ' ' + x.verb; }).join(', ') + ', ' + r.amps_text : 'nothing ran, 0.0 A';
    note('Circuit Probe: ' + (mode === 'power' ? '+12 V' : 'ground') + ' on ' + esc(ptLabel(pt)) + ' <span class="t">' + esc(KEY[st.key]) + '</span> → <b' + (r.breaker_tripped ? ' class="out"' : '') + '>' + esc(resTxt) + '</b>' + (r.damage_risk ? ' <b class="out">damage risk −10 pts</b>' : ''), 0.1);
    var pc = r.breaker_tripped || r.damage_risk ? 'out' : r.result === 'runs' ? 'in' : 'na';
    setPill('pin:' + (/\//.test(pt) ? pt : pt.split(':')[0]), (r.breaker_tripped ? 'TRIP' : r.amps_text || '') + ' · ' + (r.breaker_tripped ? 'short' : r.ran && r.ran.length ? r.ran[0].verb.split(' ')[0] : 'no response'), pc);
    if (r.damage_risk) say(r.warning + ' That costs 10 points.');
    else if (r.breaker_tripped) say(job.lvl === 'master' ? 'Breaker tripped.' : 'Breaker tripped! ' + (mode === 'power' ? 'That point goes straight to ground. On a feed wire that is your short.' : 'You grounded a live feed.') + ' Reset it and think about what is wired there.');
    else if (r.ran && r.ran.length) say(job.lvl === 'master' ? 'It runs.' : 'It runs, so the part and the rest of that circuit are good. ' + r.ran[0].label + ' ' + r.ran[0].verb + '.');
    else say(job.lvl === 'master' ? 'Nothing.' : 'Nothing ran. The circuit is open past this point, or the other side of the load has no ' + (mode === 'power' ? 'ground' : 'power') + '.');
    out.classList.remove('kick'); void out.offsetWidth; out.classList.add('kick');
  }

  // ---------------------------------------------------------------- fuse boxes (FUS-01, 2026-12-05): fusebox.js draws, the engine reads
  // Test points FUSE:<id>/in and /out to chassis (key as set), pull + inspect = the ohms check across the fuse (FUSE:<id>, key off),
  // relays = the bench test (RELAY:<id>). All billed and logged through measure() like any other check.
  // The engine has no "fuse removed" state, so pull + inspect is a read-only inspection and the fuse goes back in automatically.
  // Test light threshold (lights at >= 1 V) is GAME DESIGN, the same as the Circuit Probe red LED (PP_RED_V).
  var fbMarks = {};
  function fbNum(r) { return r && r.available !== false && typeof r.value === 'number'; }
  function fbHtml(pt, r, extra) {
    var t = !r ? 'No reading.' : r.available === false ? (r.note || 'Not possible now.') : fbNum(r) ? (r.display || h1(r.value) + ' V') : (r.text || '----');
    return '<b>' + esc(ptLabel(pt)) + '</b> <span class="v">' + esc(t) + '</span> <span class="k">key ' + esc(KEY[st.key]) + '</span>' + (extra ? ' <span class="x">' + esc(extra) + '</span>' : '') + (r && r.note && fbNum(r) ? '<small>' + esc(cap(r.note)) + '</small>' : '');
  }
  function tipRead(pt, label) {
    var rs; try { rs = S.resolveProbe(pt, 'CHASSIS', 'V'); } catch (err) { rs = { error: err.message }; }
    if (rs && rs.multi) rs = rs.multi.filter(function (c) { return preCond(c.pre) === st.key; })[0] || rs.multi[0];
    if (!rs || rs.error) return { available: false, value: null, note: (rs && rs.error) || 'Cannot read that point.' };
    var e = Object.assign({}, entryFor(rs.tp)); e.cond = null; e.unplug = null; e.leads = [pt, 'CHASSIS']; e.title = label + ': ' + e.title;
    var res = measure(e, function (cond, o) { return S.probe(pt, 'CHASSIS', 'V', cond, o); }); return res ? res.r : null;
  }
  function fbPoint(pt, mode) {
    if (!S || !job || job.closed) return null;
    var fid = pt.split(':')[0], r, lit = false;
    if (mode === 'meter') {
      showPart(fid, { keepLeads: true }); st.pb.red = pt; if (!st.pb.black || !isGnd(st.pb.black)) st.pb.black = 'CHASSIS'; st.pb.next = 'red';
      st.pb.mode = 'V'; dial('V'); renderBoards(); r = pbRead();
    } else if (mode === 'pprobe') {
      showPart(fid, { keepLeads: true }); st.pp.tip = pt; renderBoards(); r = ppRead(true);
    } else {
      r = tipRead(pt, 'Test light'); lit = fbNum(r) && r.value >= PP_RED_V;
      roShow({ tool: 'Test light', label: 'Clipped to chassis ground', value: lit ? 'ON' : 'OFF', unit: '', state: fbNum(r) ? (lit ? 'Lamp lit: power here' : 'Lamp dark: no power here') : 'No reading at this point', tone: lit ? 'pos' : fbNum(r) ? '' : 'na', where: ptLabel(pt) + ' · key ' + KEY[st.key] });
    }
    if (fbNum(r)) fbMarks[pt] = r.value >= PP_RED_V ? 'live' : 'dead';
    return { html: fbHtml(pt, r, mode === 'light' ? (lit ? 'test light ON' : 'test light off') : mode === 'meter' ? 'RED here, BLACK on chassis' : 'Circuit Probe tip'), lit: lit };
  }
  function fbPull(id) {
    if (!S || !job || job.closed) return null;
    var e = Object.assign({}, entryFor('FUSE:' + id)); e.title = 'Pulled and inspected fuse ' + id + ' (ohms across it)';
    var res = measure(e); if (!res) return null; var r = res.r;
    var v = r.value === 'OL' ? 'blown' : fbNum(r) ? 'ok' : 'unknown';
    var fo = roSplit(String(r.display || r.value || '----')); roShow({ tool: 'Fuse check', label: 'Ohms across the blades · key off', value: fo[0], unit: fo[1], state: v === 'blown' ? 'Link broken: fuse blown' : v === 'ok' ? 'Link intact' : 'Hard to tell', tone: v === 'blown' ? 'out' : v === 'ok' ? 'in' : 'na', where: 'Fuse ' + id });
    if (job.lvl !== 'master') say(v === 'blown' ? 'Look at that link: broken. The fuse is blown. Now ask why: a blown fuse is the victim, not the cause.' : v === 'ok' ? 'The link is intact. This fuse is fine, put it back.' : 'Hard to tell from this one.');
    return { verdict: v, txt: 'Ohms across the blades (key off): ' + (r.display || r.value || '----') + (r.note ? ' · ' + r.note : '') };
  }
  function fbRelay(id) {
    if (!S || !job || job.closed) return null;
    var res = measure(entryFor('RELAY:' + id)); if (!res) return null;
    roShow({ tool: 'Relay bench test', label: 'Relay ' + id, value: res.dv[0], unit: res.dv[1] || '', state: LEVELS[job.lvl].judge ? res.jc[1] : 'Reading logged', tone: LEVELS[job.lvl].judge ? res.jc[0] : '', where: 'Relay ' + id });
    return { html: '<b>Relay ' + esc(id) + ' bench test</b> <span class="v">' + esc(res.dv[0] + (res.dv[1] ? ' ' + res.dv[1] : '')) + '</span>' + (res.r.note ? '<small>' + esc(cap(res.r.note)) + '</small>' : '') };
  }
  function fbReplace(id) {
    setTool('repair'); var c = document.querySelector('#r-cats .cat[data-cat="fuse"]'); if (c) c.click();
    var it = $('r-list').querySelector('.ck[data-id="' + cssq(id) + '"]'); if (it) it.click();
    var rb = $('b-repair'); if (rb) try { rb.scrollIntoView({ block: 'center', behavior: RM.matches ? 'auto' : 'smooth' }); } catch (e) { /* old browsers */ }
  }
  function openFuseBox(pp) {
    if (!S || !job || !window.GDPFuseBox) return;
    var cm = E.cm(S.cm.id), f = cm.fuseById[st.part];
    window.GDPFuseBox.open({ cm: cm, colors: FUSECOL, mode: pp ? 'pprobe' : 'meter', box: f ? f.box : null, marks: function () { return fbMarks; },
      onPoint: fbPoint, onPull: fbPull, onRelay: fbRelay, onReplace: fbReplace, onBox: function (b) { if (window.GDPCarStage) window.GDPCarStage.focus(b); }, onClose: function () { if (window.GDPReadout) window.GDPReadout.undock(); } });
    if (window.GDPReadout) window.GDPReadout.dock($('fbx-ro-dock'));
    if (window.GDPCarStage) window.GDPCarStage.focus(f ? f.box : 'PDC-U');
    if (job.lvl !== 'master') tipOnce('fusebox', 'Fuse box: tap the two test points on top of a fuse. Both live means the fuse is good; one live, one dead means it is open. Tap the fuse itself to pull and look at it.');
  }

  // ---------------------------------------------------------------- inline result pills on the wiring diagram (FIXLIST 4)
  function anchorFor(tp) {
    if (/^TP-/.test(tp)) return 'tp:' + tp;
    var f = /^FUSE:([A-Z0-9]+)/.exec(tp); if (f) return 'fuse:' + f[1];
    var l = leadsForTp(tp); if (!l) return null;
    var p = l.filter(function (x) { return /\//.test(x) && !isGnd(x); })[0];
    return p ? 'pin:' + p : null;
  }
  function setPill(anchor, txt, cls) {
    if (!anchor || !job) return;
    Object.keys(job.pills).forEach(function (k) { job.pills[k].last = false; });
    job.pills[anchor] = { txt: txt, cls: cls, last: true };
    ['sheet', 'qv-sheet'].forEach(function (id) { drawPills($(id)); });
  }
  var SVGNS = 'http://www.w3.org/2000/svg';
  function drawPills(box) {
    var svg = box && box.querySelector('svg'); if (!svg || !job) return;
    svg.querySelectorAll('.rpill').forEach(function (x) { x.parentNode.removeChild(x); });
    Object.keys(job.pills).forEach(function (k) {
      var p = job.pills[k], x = null, y = null, el, i = k.indexOf(':'), ty = k.slice(0, i), id = k.slice(i + 1);
      if (ty === 'tp') { el = svg.querySelector('g.tp[data-tp="' + cssq(id) + '"] circle.tp-dot'); if (el) { x = +el.getAttribute('cx') + 22; y = +el.getAttribute('cy') - 50; } }
      else if (ty === 'pin') {
        el = svg.querySelector('rect[data-pin="' + cssq(id) + '"]');
        if (el) { // keep the pill on the wire side of the pin, clear of the part's name
          var px = +el.getAttribute('x'), py = +el.getAttribute('y'), host = el.closest('g[data-component], g[data-connector], g[data-module]'), hb = null;
          try { hb = host && host.getBBox(); } catch (e2) { hb = null; }
          var left = hb ? px < hb.x + hb.width / 2 : false, wv = 24 + p.txt.length * 13;
          x = left ? px - wv - 10 : px + 18; y = py - 44;
        }
      }
      else if (ty === 'fuse') { el = svg.querySelector('g[data-fuse="' + cssq(id) + '"]'); if (el) { var bb = el.getBBox(); x = bb.x + bb.width + 6; y = bb.y - 8; } }
      if (x == null) return;
      var w = 24 + p.txt.length * 13, g = document.createElementNS(SVGNS, 'g');
      g.setAttribute('class', 'rpill ' + p.cls + (p.last ? ' last' : '')); g.setAttribute('data-anchor', k);
      g.innerHTML = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="38" rx="19"/><text x="' + (x + w / 2) + '" y="' + (y + 26) + '">' + esc(p.txt) + '</text>';
      svg.appendChild(g);
    });
  }

  // ---------------------------------------------------------------- wiring diagram quick view (slide-up / side panel)
  var allSheets = null;
  function prefetchSheets() {
    var cfg = S.cm.id;
    allSheets = Promise.all(sheetsFor(cfg).map(function (f) { return fetchSheet(f.file).then(function (t) { return { sheet: f.sheet, file: f.file, txt: t }; }).catch(function () { return null; }); })).then(function (a) { return a.filter(Boolean); });
    return allSheets;
  }
  function sheetForPart(id) {
    return (allSheets || prefetchSheets()).then(function (list) {
      if (!id) return null;
      var needles = ['data-connector="' + id + '"', 'data-pin="' + id + '/', 'data-fuse="' + id + '"'];
      var hit = list.filter(function (x) { return needles.some(function (n) { return x.txt.indexOf(n) >= 0; }); })[0];
      return hit || null;
    });
  }
  function decorateSheet(box) {
    var svg = box.querySelector('svg'); if (!svg) return;
    svg.querySelectorAll('g.tp').forEach(function (g) {
      var tp = g.getAttribute('data-tp');
      g.querySelectorAll('circle.tp-dot').forEach(function (c) { var h = document.createElementNS(SVGNS, 'circle'); h.setAttribute('cx', c.getAttribute('cx')); h.setAttribute('cy', c.getAttribute('cy')); h.setAttribute('r', '30'); h.setAttribute('fill', 'transparent'); h.setAttribute('class', 'tp-hit'); g.insertBefore(h, g.firstChild); });
      if (job && job.done[tp]) g.classList.add('done');
    });
    svg.querySelectorAll('rect[data-pin]').forEach(function (r) {
      var h = document.createElementNS(SVGNS, 'circle'), x = +r.getAttribute('x') + (+r.getAttribute('width') || 7) / 2, y = +r.getAttribute('y') + (+r.getAttribute('height') || 7) / 2;
      h.setAttribute('cx', x); h.setAttribute('cy', y); h.setAttribute('r', '18'); h.setAttribute('fill', 'transparent'); h.setAttribute('class', 'pin-hit'); h.setAttribute('data-pin', r.getAttribute('data-pin'));
      r.parentNode.insertBefore(h, r.nextSibling);
    });
    svg.querySelectorAll('g[data-connector], g[data-fuse]:not([data-fuse=""])').forEach(function (g) { g.classList.add('part-hit'); });
    drawPills(box);
  }
  function fitInto(box) {
    var svg = box.querySelector('svg'); if (!svg) return;
    var w0 = parseFloat(svg.getAttribute('width')), h0 = parseFloat(svg.getAttribute('height')), fit = Math.max(0.3, (box.clientWidth - 2) / w0);
    var s = box.id === 'qv-sheet' && !st.qvFit ? Math.max(fit, 0.78) : fit;
    $('qv-zoom').textContent = st.qvFit ? 'Zoom in' : 'Fit';
    svg.style.width = Math.round(w0 * s) + 'px'; svg.style.height = Math.round(h0 * s) + 'px';
  }
  function qvLoad(x) {
    if (!x) { if (S && !sheetsFor(S.cm.id).length) { $('qv-title').textContent = 'No wiring diagram'; $('qv-sheet').innerHTML = '<p class="hint wd-none" role="status">No wiring diagram for this build yet (' + esc(S && S.cm ? S.cm.id : '') + '). The meter, scan tool, circuit probe and fuse boxes all still work on this car.</p>'; } return Promise.resolve(); } // THEMES-01 guard
    st.qvSheet = x.sheet;
    $('qv-title').textContent = (idx.sheets[x.sheet] || x.sheet) + ' · ' + x.sheet;
    [].forEach.call($('qv-tabs').children, function (b) { b.classList.toggle('on', b.dataset.sheet === x.sheet); });
    $('qv-sheet').innerHTML = x.txt; decorateSheet($('qv-sheet')); if (window.GDPDiagram) window.GDPDiagram.decorate($('qv-sheet'), x.sheet); fitInto($('qv-sheet'));
    var hl = st.part && $('qv-sheet').querySelector('g[data-connector="' + cssq(st.part) + '"], g[data-fuse="' + cssq(st.part) + '"]');
    if (hl) { hl.classList.add('qv-here'); setTimeout(function () { try { hl.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) { /* old browsers */ } }, 60); }
    return Promise.resolve();
  }
  function openQV() {
    if (!S) return;
    $('qv').classList.remove('hidden'); document.body.classList.add('qv-open'); $('b-qv').setAttribute('aria-expanded', 'true');
    var tabs = $('qv-tabs'); tabs.innerHTML = sheetsFor(S.cm.id).map(function (f) { return '<button type="button" class="chip" data-sheet="' + esc(f.sheet) + '">' + esc(idx.sheets[f.sheet] || f.sheet) + '</button>'; }).join('');
    $('qv-read').innerHTML = 'Tap a part or a pin to probe it. Numbered dots measure that test point.';
    return sheetForPart(st.part).then(function (hit) {
      return (allSheets || prefetchSheets()).then(function (list) { return qvLoad(hit || list.filter(function (x) { return x.sheet === (st.qvSheet || st.sheet || 'STR-01'); })[0] || list[0]); });
    });
  }
  function closeQV() { $('qv').classList.add('hidden'); document.body.classList.remove('qv-open'); $('b-qv').setAttribute('aria-expanded', 'false'); }
  // one tap handler for both the Wiring Diagrams panel and the quick view
  function diagramTap(ev, inQV) {
    if (!S) return;
    var t = ev.target, tpg = t.closest('[data-tp]');
    if (tpg) { var tp = tpg.getAttribute('data-tp'); measureFromDiagram(tp); if (inQV) { $('qv-read').innerHTML = $('mini-read').innerHTML; } return; }
    var pin = t.closest('[data-pin]');
    if (pin) { jumpToProbe(connOf(pin.getAttribute('data-pin')), pin.getAttribute('data-pin')); return; }
    if (window.GDPDiagram && window.GDPDiagram.wireTap(inQV ? $('qv-sheet') : $('sheet'), t)) return; // DIA-01: a wire lights its whole circuit
    var g = t.closest('g[data-connector], g[data-fuse]');
    if (g) { var id = g.getAttribute('data-connector') || g.getAttribute('data-fuse'); if (id) jumpToProbe(id); }
    else if (window.GDPWiring) window.GDPWiring.clearSoon(inQV ? $('qv-sheet') : $('sheet')); // WIRING-TRACE-01: tap empty space clears
  }
  function jumpToProbe(part, pt) {
    if (!partInfo(part)) { say('That one has no connector face to probe yet. Use the Multimeter list.'); return; }
    var pp = st.tool === 'pprobe';
    showPart(part); closeQV(); setTool(pp ? 'pprobe' : 'meter');
    if (pt) placePoint(pt, pp);
    var b = pp ? $('pp') : $('pb'); if (b) setTimeout(function () { nearView(b); }, 30); // CAR-02
    if (!pp && job.lvl !== 'master') tipOnce('jump', pt ? 'RED lead is on ' + ptLabel(pt) + '. Now place the BLACK lead, or switch to Ohms first.' : 'Here is the face of ' + part + '. Tap a cavity to place the RED lead.');
  }

  // ---------------------------------------------------------------- quick help (header ?)
  function quickHelp() {
    var qh = $('qh'), open = qh.classList.contains('hidden');
    qh.classList.toggle('hidden', !open); $('b-help').setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open) return;
    var inJob = job && !$('scr-job').classList.contains('hidden');
    $('qh-tut').classList.toggle('hidden', !inJob);
    if (inJob) { var b = $('bubble'); b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); var r = $('torque-row').getBoundingClientRect(); if (r.top < 70 || r.bottom > window.innerHeight - 100) $('torque-row').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }

  // ---------------------------------------------------------------- jobs
  function nextCustomer() {
    if (!E) return;
    if (job && !job.closed) { showJob(); return; }
    var lvl = st.lvl, seed = 1 + Math.floor(Math.random() * 99999);
    var inSys = function (c) { return poolFor(c, lvl).filter(function (f) { return !want.sys || want.sys.indexOf(sysOfFault(c, f)) >= 0; }); };
    var cfgs = CONFIGS.filter(function (c) { return inSys(c).length; });
    if (!cfgs.length) { if (want.sys) say('No ' + LEVELS[lvl].name + ' jobs for that system yet, so here is any job.'); want.sys = null; renderWant(); cfgs = CONFIGS.filter(function (c) { return poolFor(c, lvl).length; }); }
    var cfg = cfgs[Math.floor(Math.random() * cfgs.length)], pool = inSys(cfg);
    // pick the kind of fault first, then one instance of it, so big template families (every fuse, every feed) do not crowd out the rest
    var kinds = []; pool.forEach(function (f) { if (kinds.indexOf(tplOf(f)) < 0) kinds.push(tplOf(f)); });
    var k = kinds[Math.floor(Math.random() * kinds.length)], inst = pool.filter(function (f) { return tplOf(f) === k; });
    startJob(cfg, inst[Math.floor(Math.random() * inst.length)].id, seed, lvl);
  }
  function startJob(cfg, faultId, seed, lvl) {
    try { S = E.newScenario(cfg, faultId, seed); }
    catch (e) { $('f-msg').textContent = (e.code ? e.code + ': ' : '') + e.message; return false; }
    // HOTSPOT-FIX-01 (config follows the job): the founder tools' build picker shows the build of the job on the lift, with this
    // job's fault selected, so a V6 injector-6 job never sits under an "inline-4" picker
    if ($('f-cfg') && $('f-cfg').value !== cfg && [].some.call($('f-cfg').options, function (o) { return o.value === cfg; })) { $('f-cfg').value = cfg; fillFounderFaults(); }
    if ($('f-fault') && [].some.call($('f-fault').options, function (o) { return o.value === faultId; })) $('f-fault').value = faultId;
    var R = rng(seed * 7 + 3), rv = S.reveal();
    job = { cfg: cfg, lvl: lvl, seed: seed, hours: 0, hints: 0, comebacks: 0, closed: false, won: false, initial: rv,
      name: pick(FIRST, R) + ' ' + pick(LAST, R), ro: 1001 + prof.jobs, notes: [], done: {}, pills: {}, good: {}, testXp: 0, tests: 0, xp0: prof.xp };
    // FRC-22 (design choice, with FRC-01): book time always includes the opening scan (0.2 h), so a tech who scans first is not pushed over book by it
    var scanInPath = rv.solution_path.some(function (p) { return p.tp === 'SCAN'; });
    job.book = Math.round((rv.solution_path.reduce(function (s, p) { return s + (p.tp === 'SCAN' ? 0.2 : costOf(entryFor(p.tp))); }, 0) + (scanInPath ? 0 : 0.2) + 0.5) * 10) / 10;
    fbMarks = {}; if (window.GDPFuseBox) window.GDPFuseBox.close(); if (window.GDPCarStage) { window.GDPCarStage.overview(); window.GDPCarStage.setParts(carParts(), pickFromCar); carLook(); } if (window.GDPReadout) window.GDPReadout.clear(); st.scan = null; st.live = {}; st.stTab = 'codes'; st.stBoot = false; st.clearAsk = false; st.gSel = []; st.graph = false; st.tipsShown = {}; st.rCat = null; st.rTarget = null; st.rAction = null; st.mSys = 'ALL'; st.rSys = 'ALL'; st.revealed = null; $('m-search').value = '';
    st.part = 'BAT'; st.pb = { red: null, black: null, next: 'red', mode: 'V' }; st.pp = { tip: null }; st.unplugged = {}; st.qvSheet = null; allSheets = null; closeQV(); $('qh').classList.add('hidden');
    setKey('key_off');
    renderTicket(); renderNotes(); resetDmm(); renderScan(); renderMeterList(); resetRepair(); buildSheets(); renderBoards(); prefetchSheets();
    $('pp-out').className = 'pp-out'; $('pp-amps').textContent = '0.0 A'; $('pp-state').textContent = 'READY'; $('pp-res').textContent = 'Nothing applied yet.';
    $('mini-read').innerHTML = '<span>Tap a numbered test point, or a chip under the diagram, to measure it with the key where it is now.</span>';
    $('tk-closed').classList.add('hidden'); $('b-giveup').classList.remove('hidden');
    job.verified = null; $('b-verify').classList.remove('hidden', 'done'); $('b-verify').disabled = false; $('tk-seen').classList.add('hidden'); $('tk-seen').textContent = '';
    var L = LEVELS[lvl]; $('b-ask').classList.toggle('hidden', !L.hints); askLabel();
    setTool(null); updateClock(false); pose('pointing'); $('t-corner').classList.add('hidden'); $('ov-lvlup').classList.add('hidden');
    showJob();
    var t = $('ticket'); t.classList.remove('enter'); void t.offsetWidth; t.classList.add('enter');
    say(lvl === 'master' ? 'Master level. No hints today. The car is all yours.' : 'Read what ' + job.name.split(' ')[0] + ' says, then grab a tool. Most techs scan first.');
    if (!lsGet('gdp-sim-tut')) setTimeout(function () { tutorial(0); }, 450);
    return true;
  }
  function showBay() { $('scr-job').classList.add('hidden'); $('scr-bay').classList.remove('hidden'); $('clock').classList.add('hidden'); document.body.classList.remove('in-job'); updateBayButton(); renderHud(); window.scrollTo(0, 0); }
  function showJob() { $('scr-bay').classList.add('hidden'); $('scr-job').classList.remove('hidden'); $('clock').classList.remove('hidden'); document.body.classList.add('in-job'); window.scrollTo(0, 0); }

  function renderTicket() {
    var info = S.info(), sy = S.symptoms(), L = LEVELS[job.lvl];
    $('tk-ro').textContent = 'RO ' + job.ro; $('tk-lvl').textContent = L.name; $('ticket').dataset.lvl = job.lvl; $('tk-carico').innerHTML = carIcon(job.cfg);
    $('tk-name').textContent = job.name;
    $('tk-car').textContent = buildWords(job.cfg);
    $('tk-car2').textContent = 'Gidipea Reference Vehicle · ' + info.engine;
    $('tk-quote').textContent = sy.complaint + '. Can you take a look?';
    var noticed = L.noticed ? (sy.symptoms || []).filter(function (x) { return x.text !== sy.complaint && !/DLC|communication|code/i.test(x.text); }) : [];
    $('tk-noticed').innerHTML = noticed.length ? noticed.map(function (x) { return '<li class="sym">' + esc(x.text) + '</li>'; }).join('') : '';
  }
  // FRC-05 (Ferrari critique): verify the complaint before testing. What the tech sees is the engine's own symptoms() (crank / start / run,
  // lamps, fans, MIL); network and code lines are left out because you need the scan tool for those. Free and not a scored test (design choice:
  // a good habit is never penalised). Credited on the results card. Lesson GDP-DIAG-101 step 7: "Verify the complaint first".
  function verifyComplaint() {
    if (!job || job.closed || job.verified) return;
    var sy = S.symptoms(), seen = (sy.symptoms || []).filter(function (x) { return !/DLC|communication|code/i.test(x.text); }).map(function (x) { return x.text; });
    var txt = seen.length ? seen.join(' · ') : sy.complaint;
    job.verified = { first: S.log.length === 0, txt: txt };
    $('tk-seen').textContent = 'You saw: ' + txt + '.'; $('tk-seen').classList.remove('hidden');
    $('b-verify').classList.add('done'); $('b-verify').disabled = true;
    note('<b>Complaint verified</b> ' + esc(txt));
    say(job.lvl === 'master' ? 'Seen it: ' + txt + '.' : (seen.length ? 'Confirmed: ' + txt + '. Now you know exactly what you are chasing.' : 'It works normally right now. Ask when it happens, then test.'));
  }
  // vehicle silhouettes: sedan (I4 FWD), SUV (V6 AWD), pickup (V8 RWD)
  function carIcon(cfg) {
    var body = /V6D|AWD/.test(cfg) ? 'M4 30v-9l6-8h24l7 8h11l4 4v5z' : /V8G|RWD/.test(cfg) ? 'M4 30v-8l5-8h16l4 8h23v8z' : 'M4 30v-6l9-9h20l9 8h10l4 3v4z';
    var win = /V6D|AWD/.test(cfg) ? 'M12 20l4-5h8v5zM27 20v-5h6l5 5z' : /V8G|RWD/.test(cfg) ? 'M11 21l3-5h6v5z' : 'M15 21l5-4h6v4zM29 21v-4h4l4 4z';
    return '<svg viewBox="0 0 60 38" width="60" height="38"><path d="' + body + '" fill="currentColor"/><path d="' + win + '" fill="#FFFDF6" opacity=".9"/><circle cx="15" cy="30" r="5.5" fill="#16181B" stroke="#FFFDF6" stroke-width="2"/><circle cx="45" cy="30" r="5.5" fill="#16181B" stroke="#FFFDF6" stroke-width="2"/></svg>';
  }

  // ---------------------------------------------------------------- clock + notes
  function addHours(h) {
    if (!job || job.closed) return;
    job.hours = Math.round((job.hours + h) * 10) / 10; updateClock(true);
  }
  function updateClock(anim) {
    if (!job) return;
    $('clk-h').textContent = h1(job.hours) + ' h'; $('clk-book').textContent = h1(job.book);
    $('clk-hand').style.transform = 'rotate(' + Math.round(job.hours * 360) + 'deg)';
    var c = $('clock'); c.classList.toggle('over', job.hours > job.book);
    if (anim) { c.classList.remove('tick'); void c.offsetWidth; c.classList.add('tick'); }
  }
  function note(html, h) {
    if (!job || job.closed) return;
    job.notes.push('<li class="new">' + html + (h ? '<span class="t">+' + h1(h) + ' h</span>' : '') + '</li>'); renderNotes();
  }
  function renderNotes() { if (job) job.notes = job.notes.map(function (n, i, a) { return i < a.length - 1 ? n.replace('<li class="new">', '<li>') : n; }); $('notes').innerHTML = job ? job.notes.join('') : ''; var tw = $('tk-notes-wrap'); if (job && job.notes.length) restart(tw.querySelector('summary'), 'bump'); $('tk-count').textContent = '(' + (job ? job.notes.length : 0) + ')'; }

  // ---------------------------------------------------------------- Torque poses, corner reactions, juice (visual overhaul 2026-12-02)
  var POSES = { pointing: 'waiting-pointing', thumbs: 'thumbs-up', facepalm: 'facepalm', thinking: 'thinking-whisper', celebrate: 'celebrate' };
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function restart(node, cls) { if (!node) return; node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }
  function pose(p) {
    var box = $('t-pose'); if (!box || !POSES[p]) return;
    box.dataset.pose = p; $('t-pose-img').src = 'img/torque-' + POSES[p] + '.webp';
    restart(box, 'swap');
  }
  var cornerTimer = null;
  function corner(p, txt) {
    var c = $('t-corner'); if (!c || !POSES[p]) return;
    $('tc-img').src = 'img/torque-' + POSES[p] + '.webp'; $('tc-say').textContent = txt || '';
    c.dataset.pose = p; c.classList.remove('hidden', 'out');
    // FRC-08: while the readout strip floats, Torque's reaction shrinks to its speech chip and sits just above the strip, so it never covers the strip
    // (the reading's strip is shown right after this call, so place again on the next tick)
    function slim() { var ro = document.getElementById('ro'), roOn = ro && !ro.classList.contains('hidden') && !ro.classList.contains('docked');
      c.classList.toggle('slim', !!roOn); c.style.bottom = roOn ? Math.round(window.innerHeight - ro.getBoundingClientRect().top + 8) + 'px' : ''; }
    slim(); setTimeout(slim, 0);
    restart(c, 'in');
    clearTimeout(cornerTimer);
    cornerTimer = setTimeout(function () { c.classList.add('out'); cornerTimer = setTimeout(function () { c.classList.add('hidden'); }, 320); }, 2400);
  }
  function fxTarget() {
    if (!$('qv').classList.contains('hidden')) return $('qv-read');
    return st.tool === 'diagram' ? $('mini-read') : st.tool === 'scan' ? document.querySelector('.st-screen') : st.tool === 'meter' ? $('lcd') : $('panel-host');
  }
  function burst(node, color) {
    if (!node || RM.matches) return;
    var r = node.getBoundingClientRect(), layer = $('fx-layer'), cx = r.left + r.width / 2, cy = clampY(r.top + Math.min(r.height / 2, 120));
    for (var i = 0; i < 16; i++) {
      var a = (i / 16) * Math.PI * 2 + Math.random() * 0.4, d = 50 + Math.random() * 60, sp = document.createElement('i');
      sp.className = 'spark'; sp.style.left = cx + 'px'; sp.style.top = cy + 'px'; sp.style.background = color || '#22C55E';
      sp.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px'); sp.style.setProperty('--dy', Math.round(Math.sin(a) * d) + 'px');
      layer.appendChild(sp); (function (n) { setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 760); })(sp);
    }
  }
  function floatXp(node, txt) {
    if (!node) return;
    var r = node.getBoundingClientRect(), f = document.createElement('b');
    f.className = 'fx-xp'; f.textContent = txt; f.style.left = (r.left + r.width / 2) + 'px'; f.style.top = clampY(r.top + Math.min(r.height / 2, 110)) + 'px';
    $('fx-layer').appendChild(f); setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1500);
    document.body.dataset.fxXp = (+(document.body.dataset.fxXp || 0) + 1);
  }
  function clampY(y) { return Math.max(110, Math.min(window.innerHeight - 220, y)); }
  function flashGood(node) { restart(node, 'good-flash'); }
  var TEST_XP = 5;
  // a test that is on the job's real diagnostic path, done for the first time: green flash, sparks, +XP (banked when the car is fixed)
  function onPath(tp) { return job && job.initial.solution_path.some(function (p) { return p.tp === tp; }); }
  function goodTest(tp, node) {
    if (!job || job.closed || job.lvl === 'master' || job.good[tp] || !onPath(tp)) return false;
    job.good[tp] = 1; job.testXp += TEST_XP;
    node = node || fxTarget(); flashGood(node); burst(node, '#22C55E'); floatXp(node, '+' + TEST_XP + ' XP');
    pose('thumbs'); corner('thumbs', tp === 'SCAN' ? 'Good scan!' : pick(['Good test!', 'Nice reading!', 'That narrows it!'], Math.random));
    return true;
  }

  // ---------------------------------------------------------------- Torque
  function say(t) { var b = $('bubble'); b.textContent = t; restart(b, 'pop'); }
  function tipOnce(k, t) { if (st.tipsShown[k]) return; st.tipsShown[k] = 1; say(t); }
  function askTorque() {
    if (!job || job.closed) return;
    var L = LEVELS[job.lvl]; if (!L.hints) return;
    var path = job.initial.solution_path, done = doneSet(), msg;
    var next = path.filter(function (p) { return !done[p.tp]; })[0];
    if (job.hints === 0) {
      var sys = faultSystem();
      var nx1 = next && next.tp !== 'SCAN' ? entryFor(next.tp) : null, HOW = { V: 'a voltage check', R: 'a resistance check (key off)', C: 'a continuity check, end to end', G: 'a ground check', I: 'a visual inspection', A: 'a current check', LOAD: 'a load test', live: 'live data on the scan tool' };
      msg = 'Hint: this one lives in the ' + sysName(sys) + ' system.' + (path[0] && path[0].tp === 'SCAN' && !done.SCAN ? ' Start with a scan.' : '') + (nx1 && HOW[nx1.kind] ? ' The proof comes from ' + HOW[nx1.kind] + (nx1.cond ? ' with the key at ' + KEY[nx1.cond] : '') + '.' : '');
    } else if (next) {
      msg = 'Hint: ' + (next.tp === 'SCAN' ? 'scan the car for codes.' : 'test "' + entryFor(next.tp).title + '"' + (next.condition ? ' with the key at ' + KEY[next.condition] : '') + '.');
      if (next.tp !== 'SCAN') { st.mSys = 'ALL'; $('m-search').value = next.tp; renderMeterList(); }
    } else {
      msg = 'Hint: you have the proof. ' + repairPlain(job.initial.fix[0]) + '.';
    }
    job.hints++; askLabel(); say(msg); pose('thinking'); restart($('torque-row'), 'hint-pulse'); note('Asked Torque: ' + esc(msg.replace(/^Hint: /, '')) + ' <b class="out">−' + L.hint + ' pts</b>');
  }
  function askLabel() { if (!job) return; var L = LEVELS[job.lvl], n = job.hints; $('ask-what').textContent = n === 0 ? 'Hint 1: where to look' : n === 1 ? 'Hint 2: the next test' : 'Hint: the fix'; $('ask-cost').textContent = '−' + L.hint + ' pts'; }
  function doneSet() { var d = {}; S.log.forEach(function (l) { d[l.tp] = 1; }); return d; }
  function faultSystem() {
    var f = job.initial.fault, t = (f && f.target) || {}, cm = E.cm(job.cfg);
    if (t.fuse && cm.fuseCircuits[t.fuse]) return cm.circuits[cm.fuseCircuits[t.fuse][0]].system;
    if (t.component && cm.relayById[t.component]) return 'FUSE';
    if (t.circuit && cm.circuits[t.circuit]) return cm.circuits[t.circuit].system;
    if (t.component && cm.components[t.component]) return cm.components[t.component].system;
    if (t.module || t.bus || /NET|CAN/.test(f.id)) return 'NET';
    var p = job.initial.solution_path.filter(function (x) { return x.tp !== 'SCAN'; })[0];
    return p ? entryFor(p.tp).sys : 'STR';
  }
  function targetName(id) {
    var cm = E.cm(job.cfg), c = cm.components[id] || cm.modules[id];
    if (c) return shortName(c.name) + ' (' + id + ')';
    if (cm.fuseById[id]) return 'fuse ' + id + ' (' + fuseWords(cm, id) + ')';
    if (cm.relayById[id]) return 'relay ' + id + ' (' + relayWords(cm, id) + ')';
    if (E.grounds[id]) return 'ground ' + id + ' (' + groundWords(id) + ')';
    if (cm.circuits[id]) return 'wire ' + id + ' (' + circFn(cm, id) + ')';
    if (cm.buses[id]) return cm.buses[id].name + ' bus';
    if (cm.connOwner[id]) return 'connector ' + id;
    return id;
  }
  var ACT = { replace: 'Replace', repair: 'Repair', repair_wire: 'Repair', clean_terminal: 'Clean and tighten', reconnect: 'Plug back in', charge: 'Charge and re-test' };
  function repairPlain(fx) { return fx ? ACT[fx.action] + ' ' + targetName(fx.target) : ''; }

  // ---------------------------------------------------------------- key
  function setKey(c, flash) {
    st.key = c;
    document.querySelectorAll('#keyseg button').forEach(function (b) { var on = b.dataset.c === c; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); if (on && flash) { b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); } });
    $('ann-cond').textContent = KEY_LCD[c];
    var ign = $('ign'); if (ign) { ign.dataset.pos = c; if (flash) restart(ign, 'turn'); }
    if (flash && job) {
      // flash-update whatever is open so the new key position is obvious (no re-test is billed)
      if (st.tool === 'meter') { restart($('lcd'), 'key-flash'); }
      var kt = document.querySelector('#mini-read .mk'); if (kt) { kt.textContent = 'key: ' + KEY[c]; restart($('mini-read'), 'key-flash'); }
      var qk = document.querySelector('#qv-read .mk'); if (qk) { qk.textContent = 'key: ' + KEY[c]; restart($('qv-read'), 'key-flash'); }
    }
    fbMarks = {}; if (window.GDPFuseBox && window.GDPFuseBox.isOpen()) window.GDPFuseBox.render();
    if (job && st.pp.tip) ppRead(false); // PP-01: the probe display follows the key (display only, not billed)
  }

  // ---------------------------------------------------------------- tools
  function setTool(t, opts) {
    st.tool = t;
    document.querySelectorAll('.tool').forEach(function (b) { var on = b.dataset.tool === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $('panel-host').dataset.tool = t || 'empty'; document.body.classList.toggle('tool-open', !!t);
    ['empty', 'meter', 'scan', 'diagram', 'pprobe', 'repair'].forEach(function (p) { $('p-' + p).classList.toggle('hidden', (t || 'empty') !== p); });
    if (!job) return;
    if (t === 'meter') tipOnce('meter', job.lvl === 'master' ? 'Meter ready.' : 'Tap a cavity to place the RED lead, then the BLACK lead. Or pick a test from the list. I set the key for each test.');
    if (t === 'pprobe') tipOnce('pprobe', job.lvl === 'master' ? 'Circuit Probe ready.' : 'Circuit Probe: touch a point, then press + Power or − Ground to run a part. Never on module pins or sensor wires: that can burn them out.');
    if (t === 'scan') scanBoot();
    if (t === 'scan' && job) carFocus('DLC');
    if (t === 'scan') tipOnce('scan', job.lvl === 'master' ? 'Scan tool connected.' : 'Press SCAN. Codes point to a circuit, not a part.');
    if (t === 'diagram') { tipOnce('diagram', job.lvl === 'master' ? 'Diagrams open.' : 'Tap a numbered test point, or its chip below, to measure it.'); if (st.zoom === 'fit') setZoom('fit'); }
    if (t === 'repair') tipOnce('repair', job.lvl === 'master' ? 'Repair when ready.' : 'Only repair what you have proved. A wrong guess is a comeback.');
    if (t && !(opts && opts.noScroll)) nearView($('panel-host')); // CAR-02: only as far as needed, never to the top
  }

  // ---------------------------------------------------------------- multimeter
  var DIAL = { off: -70, V: -30, R: 30, C: 70 }; // legacy angles (kept for reference; DMM-01 dial angles live in dmm.js)
  function resetDmm() {
    $('lcd-v').textContent = '----'; $('lcd-u').textContent = ''; $('ann-mode').textContent = 'DC V'; $('lcd').classList.remove('blink');
    document.querySelector('.lcd-digits').classList.remove('small');
    $('dmm-where').textContent = 'Pick a test below.'; $('dmm-leads').innerHTML = ''; $('dmm-j').textContent = ''; $('dmm-j').className = 'pill';
    $('dmm-spec').textContent = ''; $('dmm-note').textContent = ''; dial('off');
  }
  function dial(k) {
    st.dmmPos = k;
    if (window.GDPDmm) window.GDPDmm.set(k);
    var kp = $('knob-ptr'); if (kp) kp.style.transform = 'rotate(' + DIAL[k] + 'deg)';
  }
  // DMM-01 (2026-12-05): the tech turns the dial. V / Ω / continuity map onto the engine's V and R readings; V AC and A have no
  // engine value on this training car yet (ENG-02), so the meter says so instead of showing a made-up number. Not billed.
  var DIAL_ANN = { off: 'OFF', VAC: 'AC V', V: 'DC V', R: 'OHMS', C: 'CONT •)))', A: 'AMPS' };
  function dialPick(k) {
    var was = st.dmmPos; dial(k);
    if (k === 'V' || k === 'R' || k === 'C') {
      st.pb.mode = k === 'V' ? 'V' : 'R'; renderBoards();
      if (job && !job.closed && st.pb.red && st.pb.black) { pbRead(); return; }
      $('lcd-v').textContent = '----'; $('lcd-u').textContent = k === 'V' ? 'V' : 'Ω'; $('ann-mode').textContent = DIAL_ANN[k];
      $('dmm-j').textContent = ''; $('dmm-j').className = 'pill'; $('dmm-spec').textContent = '';
      $('dmm-note').textContent = k === 'C' ? 'Continuity: the meter beeps when the resistance between the leads is under ' + window.GDPDmm.CONT_BEEP_OHM + ' Ω (a common handheld-meter beeper spec). Resistance tests are key off, part unplugged.' : '';
      $('dmm-where').textContent = 'Place the RED and BLACK leads.';
    } else if (k === 'off') {
      $('lcd-v').textContent = ''; $('lcd-u').textContent = ''; $('ann-mode').textContent = 'OFF'; $('dmm-j').textContent = ''; $('dmm-j').className = 'pill'; $('dmm-spec').textContent = ''; $('dmm-note').textContent = '';
      $('dmm-where').textContent = 'Meter off. Turn the dial to V⎓, Ω or •))).';
    } else dmmNoModel(k);
    if (was !== k && job && !RM.matches) restart($('lcd'), 'blink');
  }
  function dmmNoModel(k) {
    $('lcd-v').textContent = '----'; $('lcd-u').textContent = k === 'A' ? 'A' : 'V~'; $('ann-mode').textContent = DIAL_ANN[k];
    $('dmm-j').textContent = 'No value on this car yet'; $('dmm-j').className = 'pill na'; $('dmm-spec').textContent = '';
    $('dmm-where').textContent = k === 'A' ? 'Amps (A)' : 'AC volts (V~)';
    if (st.pb.red && st.pb.black) roShow({ tool: 'Multimeter', label: DIAL_ANN[k], value: '----', unit: k === 'A' ? 'A' : 'V~', state: 'No value on this car yet', tone: 'na', where: k === 'A' ? 'Amps (A)' : 'AC volts (V~)' });
    $('dmm-note').textContent = k === 'A'
      ? 'This training car does not model current through the meter yet, so the display shows ---- instead of a made-up number. Measuring amps puts the meter in series with the circuit (red lead in the A jack). Use V⎓ or Ω for now; the Circuit Probe shows load current when it runs a part.'
      : 'This training car does not model AC volts on this circuit yet, so the display shows ---- instead of a made-up number. Use V⎓ (DC volts) for this car\'s 12 V circuits.';
    if (job && st.pb.red && st.pb.black) say(job.lvl === 'master' ? 'No reading in that dial position.' : 'Wrong dial position for this car: there is no ' + (k === 'A' ? 'amps' : 'AC volts') + ' value to read. Turn the dial to V⎓ or Ω.');
  }
  // continuity: beep when the engine's ohms reading is under the sourced beeper threshold (dmm.js)
  function contShow(r) {
    if (!window.GDPDmm) return;
    var c = window.GDPDmm.continuity(r); dial('C'); $('ann-mode').textContent = DIAL_ANN.C + (c.beep ? ' BEEP' : '');
    $('lcd').classList.toggle('beeping', c.beep);
    if (c.beep) { window.GDPDmm.beep(); if (!RM.matches) restart($('lcd'), 'beep-flash'); }
    $('dmm-note').textContent = (c.text + '. ' + $('dmm-note').textContent).trim();
  }
  // a lead / tip marker that was just placed clips on with a short animation (renderBoards redraws the face)
  function clipAnim(pt, pp) {
    if (RM.matches) return;
    var g = (pp ? $('pp') : $('pb')).querySelector('g.cav[data-pt="' + cssq(pt) + '"] .mk:last-of-type'); if (g) g.classList.add('clip');
    var fx = (pp ? $('pp') : $('pb')).querySelector('.fx[data-pt="' + cssq(pt) + '"]'); if (fx) restart(fx, 'clip');
  }
  function judge(r) { var si = specInfo(r); return [si.cls, si.label]; }
  function splitDisplay(r) {
    if (r.available === false) return ['n/a', ''];
    if (r.basis === 'TBD-unsourced') return ['TBD', r.unit || ''];
    if (r.value == null && r.text) return [r.text, '', true];
    var d = String(r.display || ''), u = r.unit && d.slice(-r.unit.length - 1) === ' ' + r.unit ? r.unit : '';
    var v = u ? d.slice(0, -u.length - 1) : d;
    return [v, u === 'ohm' ? 'Ω' : u];
  }
  // every reading (list, diagram, lead placement, live data) goes through here: key auto-assist, cost, note, pill
  function measure(e, run) {
    if (!S) return null;
    var L = LEVELS[job.lvl], opts = {}, km = autoKey(e.cond);
    if (e.unplug) opts.unplug = e.unplug; if (e.command) opts.command = e.command;
    var r;
    try { r = run ? run(st.key, opts) : S.measure(e.tp, st.key, opts); }
    catch (err) { r = { available: false, note: (err.code ? err.code + ': ' : '') + err.message, condition: st.key }; console.warn(err); }
    var h = costOf(e); addHours(h); if (!job.closed) job.tests++;
    var jc = judge(r), dv = splitDisplay(r), sl = specInfo(r).band;
    note(esc(e.title) + (run ? ' <span class="t">leads: ' + esc(ptLabel(e.leads[0])) + ' / ' + esc(ptLabel(e.leads[1])) + '</span>' : '') + ' <span class="t">' + esc(KEY[st.key]) + '</span> → <b>' + esc(dv[0]) + (dv[1] ? ' ' + esc(dv[1]) : '') + '</b>' + (L.judge && jc[0] !== 'na' ? ' <span class="' + jc[0] + '">' + jc[1] + '</span>' : '') + (sl && r.available !== false ? ' <span class="t">expected ' + esc(sl) + '</span>' : ''), h);
    markDone(e.tp);
    react(r, jc, e, km);
    if (r.available !== false) goodTest(e.tp);
    if (r.available !== false) setPill(anchorFor(e.tp), dv[0] + (dv[1] ? ' ' + dv[1] : '') + (L.judge && jc[0] !== 'na' ? ' · ' + jc[1] : ''), L.judge ? jc[0] : 'na');
    if (!run && e.kind !== 'live') syncBoardTo(e);
    return { r: r, jc: jc, dv: dv };
  }
  function leadLine(l) { return '<span class="rd">Red lead: ' + esc(ptLabel(l[0])) + '</span> · <span class="bk">Black: ' + esc(ptLabel(l[1])) + '</span>'; }
  function showOnDmm(e, res) {
    var r = res.r, jc = res.jc, dv = res.dv, L = LEVELS[job.lvl];
    var mode = e.kind === 'R' || e.kind === 'G' ? 'R' : e.kind === 'C' ? 'C' : e.kind === 'I' || e.kind === 'SMOKE' || e.kind === 'GAUGE' ? 'off' : 'V';
    dial(mode);
    $('ann-mode').textContent = { V: 'DC V', R: 'OHMS', C: 'CONT •)))', off: 'SHOP TOOL' }[mode] + (e.kind === 'LOAD' ? ' · LOAD' : e.kind === 'A' ? ' · AMPS' : '');
    var dg = document.querySelector('.lcd-digits'); dg.classList.toggle('small', !!dv[2] || dv[0].length > 7);
    // DMM-01: ohms auto-range (unit only, engine digits kept) + a short settling roll (instant with reduced motion)
    var ar = window.GDPDmm && !dv[2] ? window.GDPDmm.autoRange(dv[0], dv[1]) : [dv[0], dv[1]], prevV = $('lcd-v').textContent;
    if (window.GDPDmm) window.GDPDmm.settle($('lcd-v'), ar[0], prevV); else $('lcd-v').textContent = ar[0];
    $('lcd-u').textContent = ar[1];
    var lcd = $('lcd'); lcd.classList.remove('blink'); void lcd.offsetWidth; lcd.classList.add('blink');
    $('dmm-where').textContent = e.title;
    var lp = (e.leads && /\/|:|CHASSIS/.test(e.leads.join(' ')) ? e.leads : null) || leadsForTp(e.tp);
    $('dmm-leads').innerHTML = lp ? leadLine(lp) : esc(e.sub);
    $('dmm-j').textContent = L.judge ? jc[1] : (r.available === false ? jc[1] : '');
    $('dmm-j').className = 'pill ' + (L.judge || r.available === false ? jc[0] : '');
    $('dmm-spec').textContent = r.available === false ? '' : specLine(r);
    var extra = (e.unplug ? 'Unplugged: ' + e.unplug.join(', ') + '. ' : '') + (e.command ? 'Commanded on: ' + e.command.join(', ') + '. ' : '');
    $('dmm-note').textContent = extra + cap(r.note || r.reason || '');
    if (mode === 'C' && r.available !== false) contShow(r);
    roShow({ tool: mode === 'off' ? 'Shop check' : 'Multimeter', label: $('ann-mode').textContent, value: ar[0], unit: ar[1], state: L.judge || r.available === false ? jc[1] : 'Reading logged', tone: L.judge || r.available === false ? jc[0] : '', where: e.title });
  }
  function react(r, jc, e, km) {
    var pre = km ? km + ' ' : '';
    if (r.available === false) { say(pre + (job.lvl === 'master' ? 'Not possible like that: ' : 'That test cannot be done right now. ') + (r.note || r.reason || '')); return; }
    if (job.lvl === 'master') { say(pre + (jc[0] === 'out' ? 'Noted.' : 'Reading logged.')); return; }
    if (pre) say(pre + (jc[0] === 'out' ? 'Out of spec: a real clue.' : jc[0] === 'in' ? 'In spec: cross it off.' : 'Reading logged.'));
    else if (jc[0] === 'out') say(pick(['Out of spec. That is a real clue. Where does that circuit go?', 'Out of spec! Now narrow it down: what is between your two leads?', 'Out of spec. Good find. Prove it before you replace anything.'], Math.random));
    else if (jc[0] === 'in') say(pick(['In spec. Rule it out and move on.', 'Good reading. That part of the circuit is fine.', 'In spec. Cross it off.'], Math.random));
    else say('Reading logged. Compare it with what that circuit should do.');
  }
  function markDone(tp) {
    if (!job) return; job.done[tp] = 1;
    document.querySelectorAll('#m-list .ck[data-tp="' + cssq(tp) + '"], #tp-chips .chip[data-tp="' + cssq(tp) + '"]').forEach(function (x) { x.classList.add('done'); });
    document.querySelectorAll('#sheet g.tp[data-tp="' + cssq(tp) + '"]').forEach(function (g) { g.classList.add('done'); });
  }
  function cssq(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  var ICON = { V: 'V', R: 'Ω', C: '•))', G: '⏚', I: 'EYE', A: 'A', LOAD: 'LD', SMOKE: 'SM', GAUGE: 'GA', live: 'PID' };
  function meterEntries() { return catalog(S.cm.id).list.filter(function (e) { return e.kind !== 'live'; }); }
  function renderMeterList() {
    if (!S) return;
    var all = meterEntries(), q = $('m-search').value.trim().toLowerCase(), L = LEVELS[job.lvl];
    var syss = []; all.forEach(function (e) { if (syss.indexOf(e.sys) < 0) syss.push(e.sys); });
    var order = sysOrder(); syss.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    $('m-sys').innerHTML = ['ALL'].concat(syss).map(function (s) { return '<button type="button" class="chip' + (st.mSys === s ? ' on' : '') + '" data-sys="' + s + '">' + esc(s === 'ALL' ? 'All' : sysName(s)) + '</button>'; }).join('');
    var rows = all.filter(function (e) { return (q || st.mSys === 'ALL' || e.sys === st.mSys) && (!q || (e.title + ' ' + e.sub + ' ' + e.tp).toLowerCase().indexOf(q) >= 0); });
    if (q && st.mSys !== 'ALL') $('m-sys').insertAdjacentHTML('beforeend', '<span class="hint" style="align-self:center">Searching every system</span>');
    rows.sort(function (a, b) { var ta = /^TP-/.test(a.tp) ? 0 : 1, tb = /^TP-/.test(b.tp) ? 0 : 1; return ta - tb; });
    $('m-list').innerHTML = rows.length ? rows.map(function (e) {
      var tags = (e.cond ? '<span class="tag k">Key: ' + esc(KEY[e.cond]) + '</span>' : '') + (e.unplug ? '<span class="tag">unplug ' + esc(e.unplug.join(', ')) + '</span>' : e.command ? '<span class="tag">command ' + esc(e.command.join(', ')) + ' on</span>' : '');
      return '<button type="button" class="ck' + (job.done[e.tp] ? ' done' : '') + '" data-tp="' + esc(e.tp) + '"><span class="ic">' + ICON[e.kind] + '</span><span class="tx"><b>' + esc(e.title) + '</b><small>' + esc(e.sub) + ' · ' + h1(costOf(e)) + ' h</small></span>' + tags + '</button>';
    }).join('') : '<div class="empty-list">No test matches. Clear the search or pick another system.</div>';
  }

  // ---------------------------------------------------------------- scan tool
  function hasCodes(m) { return m.dtcs && m.dtcs.length; }
  function codeCount(scan) { return scan.modules.reduce(function (n, m) { return n + (m.dtcs ? m.dtcs.length : 0); }, 0); }
  function liveEntries() { return catalog(S.cm.id).list.filter(function (e) { return e.kind === 'live'; }); }
  // SCN-01 (2026-12-05): status bar + breadcrumb + boot / vehicle ID / clear-confirm screens (scantool.js builds the HTML)
  var ST_CRUMB = { veh: 'Vehicle ID', mods: 'Systems', codes: 'Codes', ff: 'Freeze frame', live: 'Live data' };
  function dlcVolts() {
    if (!S || !E.connectors.DLC) return null;
    // FRC-01: this is the scanner's own status-bar voltmeter, not a test the student made, so it must not enter the scored log
    var n0 = S.log.length;
    try { var r = S.probe('DLC/16', 'DLC/4', 'V', st.key, {}); return typeof r.value === 'number' ? h1(r.value) + ' V' : null; } catch (e) { return null; } finally { S.log.length = n0; }
  }
  function scanChrome() {
    var GS = window.GDPScan; if (!GS || !$('st-sb')) return;
    var dv = dlcVolts(), pw = st.scan ? st.scan.tool_powered : !!(dv && parseFloat(dv) > 0.5);
    $('st-sb').innerHTML = GS.statusBar({ powered: pw, volts: pw ? dv : null });
    $('st-crumb').innerHTML = GS.crumb(['Gidipea Ref. Vehicle', st.scan ? 'Auto scan' : 'Diagnostics', ST_CRUMB[st.stTab] + (st.stTab === 'live' && st.graph ? ' · graph' : '')]);
  }
  function scanBoot() {
    if (!job || job.scanBooted) return; job.scanBooted = true;
    if (RM.matches) { if (!st.scan) st.stTab = 'veh'; renderScan(); return; }
    st.stBoot = true; renderScan(); var j = job;
    setTimeout(function () { if (job !== j || !st.stBoot) return; st.stBoot = false; if (!st.scan && st.stTab === 'codes') st.stTab = 'veh'; renderScan(); }, 1300);
  }
  function renderScan(msg) {
    document.querySelectorAll('.st-tab').forEach(function (b) { b.classList.toggle('on', b.dataset.st === st.stTab); b.setAttribute('aria-selected', b.dataset.st === st.stTab ? 'true' : 'false'); });
    var body = $('st-body'), sc = st.scan, GS = window.GDPScan;
    $('st-msg').textContent = msg || '';
    scanChrome();
    if (st.stBoot && GS) { body.innerHTML = GS.boot(S ? buildWords(S.cm.id) : ''); return; }
    if (st.clearAsk && GS) { body.innerHTML = GS.confirmClear(); var ok = $('st-clear-ok'); if (ok) ok.focus(); return; }
    if (st.stTab === 'veh') {
      $('st-status').innerHTML = '<span>' + esc(S ? buildWords(S.cm.id) : '') + '</span><span>' + (sc ? 'Scanned' : 'Ready') + '</span>';
      var cmv = S ? E.cm(S.cm.id) : null;
      body.innerHTML = GS && cmv ? GS.vehicle({ words: buildWords(S.cm.id), cfg: S.cm.id, buses: Object.keys(cmv.buses || {}).join(' + ') || 'CAN', mods: Object.keys(cmv.modules).length + ' on the network' }) : '<div class="st-empty">Press SCAN to read every module.</div>';
      return;
    }
    if (st.stTab === 'live') {
      $('st-status').innerHTML = '<span>LIVE DATA</span><span>key: ' + esc(KEY[st.key]) + '</span>';
      var le = liveEntries();
      var bar = le.length ? '<div class="st-lbar"><span>' + (st.gSel.length ? st.gSel.length + ' of 4 picked for the graph' : 'Tick up to 4 PIDs to graph them') + '</span><button type="button" class="st-gbtn' + (st.graph ? ' on' : '') + '" id="st-graph-btn"' + (st.gSel.length || st.graph ? '' : ' disabled') + '>' + (st.graph ? 'List' : 'Graph') + '</button></div>' : '';
      if (st.graph && st.gSel.length && GS) { body.innerHTML = bar + liveGraphs(); return; }
      body.innerHTML = bar + (le.map(function (e) {
        var lv = st.live[e.tp], on = st.gSel.indexOf(e.tp) >= 0;
        return '<div class="st-prow"><button type="button" class="st-sel' + (on ? ' on' : '') + '" data-sel="' + esc(e.tp) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="Graph ' + esc(e.title) + '"><i></i></button><button type="button" class="st-pid" data-tp="' + esc(e.tp) + '"><span>' + esc(e.title) + '</span><span class="v' + (lv && lv.out ? ' out' : '') + '">' + (lv ? esc(lv.txt) : 'tap to read') + '</span></button></div>';
      }).join('') || '<div class="st-empty">No live data on this build.</div>');
      return;
    }
    if (!sc) {
      $('st-status').innerHTML = '<span>' + esc(S ? buildWords(S.cm.id) : '') + '</span><span>Ready</span>';
      if (!msg) $('st-mil').classList.remove('on');
      body.innerHTML = '<div class="st-empty">Press SCAN to read every module.</div>';
      return;
    }
    $('st-mil').classList.toggle('on', !!sc.mil.on);
    var nc = sc.modules.filter(function (m) { return !m.responds; }).length;
    $('st-status').innerHTML = '<span>' + sc.modules.length + ' modules</span><span>' + codeCount(sc) + ' code' + (codeCount(sc) === 1 ? '' : 's') + (nc ? ' · ' + nc + ' no comm' : '') + '</span>';
    if (!sc.tool_powered) { body.innerHTML = '<div class="st-empty">No power at the diagnostic connector. The tool will not boot.</div>'; return; }
    if (st.stTab === 'mods') {
      body.innerHTML = sc.modules.map(function (m) {
        var n = m.dtcs ? m.dtcs.length : 0, badge = !m.responds ? '<span class="st-cnt nc">NO COMM</span>' : '<span class="st-cnt' + (n ? ' has' : '') + '">' + (n ? n + ' DTC' : 'PASS') + '</span>';
        return '<div class="st-mod' + (st.sweep ? ' sw' : '') + '" style="--i:' + sc.modules.indexOf(m) + '"><b>' + esc(m.module) + '</b><span class="nm">' + esc(m.name) + ' · ' + esc(m.bus) + '</span>' + badge + '</div>';
      }).join('');
    } else if (st.stTab === 'codes') {
      var rows = [];
      sc.modules.forEach(function (m) { (m.dtcs || []).forEach(function (d) { rows.push('<div class="st-code"><span class="c">' + esc(d.code) + '</span><span class="t">' + esc(d.title || '') + '</span><span class="s ' + esc(d.status) + '">' + esc(d.status) + '</span><div class="m">' + esc(m.module) + ' · ' + esc(m.name) + (d.mil ? ' · turns on the check engine light' : '') + '</div>' + (sc.freeze_frame && sc.freeze_frame.dtc === d.code ? '<button type="button" class="st-ffb" data-ff="' + esc(d.code) + '">Freeze frame</button>' : '') + '</div>'); }); });
      body.innerHTML = rows.join('') || '<div class="st-empty">No trouble codes stored.' + (nc ? ' But ' + nc + ' module(s) did not answer: see Modules.' : '') + '</div>';
    } else {
      var ff = sc.freeze_frame;
      if (!ff) { body.innerHTML = '<div class="st-empty">No freeze frame stored. A freeze frame is a snapshot of sensor data taken when a code set.</div>'; return; }
      var FFN = { RPM: 'Engine speed', ECT_F: 'Coolant temp', MAF_GPS: 'Mass air flow', FUEL_TRIM_TOTAL: 'Total fuel trim', ECM_BATT_V: 'Module supply volts' };
      body.innerHTML = '<div class="st-ffh">Snapshot when <b>' + esc(ff.dtc) + '</b> set · ' + esc(KEY[ff.condition] || ff.condition) + '</div><table class="st-ff">' + Object.keys(ff.values).filter(function (k) { var v = ff.values[k]; return v && v.value != null && v.value !== ''; }).map(function (k) {
        var v = ff.values[k]; return '<tr><td>' + esc(FFN[k] || k) + ' <span class="b">' + esc(k) + '</span></td><td>' + esc(v.value) + ' ' + esc(v.unit || '') + '</td></tr>';
      }).join('') + '</table>';
    }
  }
  function doScan() {
    if (!S) return;
    st.stBoot = false; st.clearAsk = false; st.sweep = !RM.matches;
    st.scan = S.scanCodes(); addHours(0.2); markDone('SCAN'); job.tests++;
    var n = codeCount(st.scan), nc = st.scan.modules.filter(function (m) { return !m.responds; }).length;
    st.stTab = n ? 'codes' : nc ? 'mods' : 'codes';
    var scr = document.querySelector('.st-screen'); scr.classList.remove('boot'); void scr.offsetWidth; scr.classList.add('boot');
    note('Scan: ' + (st.scan.tool_powered ? n + ' code(s)' + (nc ? ', ' + nc + ' module(s) not talking' : '') + ', check engine light ' + (st.scan.mil.on ? 'on' : 'off') : 'tool would not power up'), 0.2);
    renderScan(); st.sweep = false;
    if (job.lvl === 'master') say('Scan done.');
    else if (!st.scan.tool_powered) say('The tool will not even power up. What feeds the diagnostic connector?');
    else if (nc) say('A module is not talking. Check the network before you blame the module.');
    else if (n) say('Codes point you to a circuit, not a part. Now prove it with the meter.');
    else say('No codes. Trust the complaint and test that system.');
    if (!goodTest('SCAN', document.querySelector('.st-screen'))) { pose('pointing'); corner('pointing', st.scan.tool_powered ? (n ? n + ' code' + (n === 1 ? '' : 's') + '. Prove it.' : 'Scan done.') : 'No power to the tool!'); }
  }
  function askClear() { if (!S || !job) return; st.stBoot = false; st.clearAsk = true; renderScan(); }
  function doClear() { if (!S) return; st.clearAsk = false; var r = S.clearCodes(); st.scan = null; addHours(0.1); note('Cleared codes', 0.1); renderScan('Codes cleared: ' + (r.cleared.join(' ') || 'none') + (r.not_reachable && r.not_reachable.length ? ' · could not reach: ' + r.not_reachable.join(', ') : '') + '. Scan again to confirm.'); }
  function doDrive() {
    if (!S) return; var r = S.drive(1); addHours(0.3); job.tests++;
    note('Test drive ' + r.cycles + ': ' + (r.codes.length ? r.codes.map(function (c) { return c.code + ' ' + c.status; }).join(', ') : 'no codes'), 0.3);
    st.scan = null; renderScan('Test drive done · ' + (r.codes.length ? r.codes.length + ' code(s) came back · press SCAN' : 'no codes came back') + (r.mil.on ? ' · check engine light on' : ''));
    $('st-mil').classList.toggle('on', !!r.mil.on);
  }
  // live-data graph: each picked PID is read once at this key (billed like a live read if not read yet), then sampled
  // from the engine's own seeded noise streams (S.reading(..., stream)). A steady engine value draws a flat line.
  var G_SAMPLES = 24;
  function liveGraphs() {
    return st.gSel.map(function (tp) {
      var e = entryFor(tp), opts = {}; if (e.unplug) opts.unplug = e.unplug; if (e.command) opts.command = e.command;
      var pts = [], unit = '', first = null;
      for (var i = 0; i < G_SAMPLES; i++) { var r; try { r = S.reading(tp, st.key, opts, 'graph-' + st.key + '-' + i); } catch (err) { r = null; } if (!first) first = r; pts.push(r && typeof r.value === 'number' ? r.value : null); if (r && r.unit) unit = r.unit; }
      if (pts.every(function (v) { return v == null; })) return '<div class="st-graph"><div class="gh"><b>' + esc(e.title) + '</b><span>----</span></div><p class="gn">' + esc((first && (first.text || first.note)) || 'No number from the engine at this key position.') + '</p></div>';
      return window.GDPScan.graph(e.title, unit === 'degF' ? '°F' : unit, pts.filter(function (v) { return v != null; }), first && first.spec ? 'expected ' + bandText(first.spec, first.unit) : '');
    }).join('');
  }
  function graphOn() {
    if (!st.gSel.length) return;
    st.gSel.forEach(function (tp) { if (!st.live[tp] || st.live[tp].key !== st.key) readLive(tp, true); });
    st.graph = true; renderScan('Graphing ' + st.gSel.length + ' PID' + (st.gSel.length === 1 ? '' : 's') + ' · key ' + KEY[st.key] + ' · ' + G_SAMPLES + ' samples');
  }
  function readLive(tp, quiet) {
    var e = entryFor(tp), res = measure(e); if (!res) return;
    var t = res.dv[0] + (res.dv[1] ? ' ' + res.dv[1] : '');
    st.live[tp] = { txt: t, out: LEVELS[job.lvl].judge && res.jc[0] === 'out', key: st.key };
    if (quiet) return;
    roShow({ tool: 'Scan tool · live data', label: e.title, value: res.dv[0], unit: res.dv[1] || '', state: LEVELS[job.lvl].judge && res.jc[0] !== 'na' ? res.jc[1] : 'Live value · key ' + KEY[st.key], tone: LEVELS[job.lvl].judge ? res.jc[0] : '', where: 'Key ' + KEY[st.key] });
    renderScan(e.title + ': ' + t + (LEVELS[job.lvl].judge && res.jc[0] !== 'na' ? ' · ' + res.jc[1] : '') + (specLine(res.r) ? ' · ' + specLine(res.r) : '') + (res.r.available === false ? ' · ' + (res.r.note || '') : ''));
  }

  // ---------------------------------------------------------------- wiring diagrams
  function sheetsFor(cfg) { return idx.files.filter(function (f) { return f.config === cfg && !f.fault; }); }
  function buildSheets() {
    var tabs = $('sheet-tabs'); tabs.innerHTML = '';
    var sheets = sheetsFor(S.cm.id);
    // THEMES-01 bug fix (2026-12-06): a build with no wiring sheets (e.g. one started from the founder tools / startJob that is not in
    // svg/index.json) used to fetch <build>/STR-01.svg, get a 404 and log a console error. Now: a calm note, no fetch, no error.
    if (!sheets.length) { st.sheet = null; $('sheet-title').textContent = 'No diagram'; $('sheet').innerHTML = '<p class="hint wd-none" role="status">No wiring diagram for this build yet (' + esc(S && S.cm ? S.cm.id : '') + '). The meter, scan tool, circuit probe and fuse boxes all still work on this car.</p>'; $('tp-chips').innerHTML = ''; return; }
    sheets.forEach(function (f) { tabs.appendChild(el('button', { type: 'button', class: 'chip', 'data-sheet': f.sheet }, esc(idx.sheets[f.sheet] || f.sheet))); });
    loadSheet(st.sheet && sheets.some(function (f) { return f.sheet === st.sheet; }) ? st.sheet : 'STR-01');
  }
  function fetchSheet(file) {
    if (sheetCache[file]) return Promise.resolve(sheetCache[file]);
    return fetch('svg/' + file).then(function (r) { if (!r.ok) throw new Error(file + ' ' + r.status); return r.text(); }).then(function (t) { sheetCache[file] = t; return t; });
  }
  function loadSheet(sheet, faultFile) {
    st.sheet = sheet;
    [].forEach.call($('sheet-tabs').children, function (b) { b.classList.toggle('on', b.dataset.sheet === sheet); });
    $('sheet-title').textContent = sheet + (faultFile ? ' · fault shown' : '');
    var file = faultFile || (S.cm.id + '/' + sheet + '.svg');
    if (!idx || !idx.files.some(function (f) { return f.file === file; })) { $('sheet').innerHTML = '<p class="hint wd-none" role="status">No wiring diagram for this build yet (' + esc(S && S.cm ? S.cm.id : '') + '). The meter, scan tool, circuit probe and fuse boxes all still work on this car.</p>'; $('tp-chips').innerHTML = ''; return Promise.resolve(); } // THEMES-01 guard
    return fetchSheet(file).then(function (txt) {
      $('sheet').innerHTML = txt;
      var svg = $('sheet').querySelector('svg'), seen = {}, chips = [];
      decorateSheet($('sheet')); if (window.GDPDiagram) window.GDPDiagram.decorate($('sheet'), file); // DIA-01
      svg.querySelectorAll('g.tp').forEach(function (g) { var tp = g.getAttribute('data-tp'); if (!seen[tp]) { seen[tp] = 1; chips.push(tp); } });
      $('tp-chips').innerHTML = chips.length ? chips.map(function (tp) {
        var e = entryFor(tp), num = (svg.querySelector('g.tp[data-tp="' + cssq(tp) + '"] .tp-num') || {}).textContent || '';
        return '<button type="button" class="chip tp' + (job && job.done[tp] ? ' done' : '') + '" data-tp="' + esc(tp) + '"><span class="n">' + esc(num || tp.replace('TP-', '')) + '</span>' + esc(e.title) + '</button>';
      }).join('') : '<p class="hint">No numbered test points on this sheet. Tap a part or a pin to probe it.</p>';
      setZoom(st.zoom);
      if (st.revealed && !faultFile) markReveal();
    }).catch(function (e) { $('sheet').innerHTML = '<p class="hint">Could not load this sheet (' + esc(file) + ').</p>'; console.error(e); });
  }
  function curScale() { var svg = $('sheet').querySelector('svg'); if (!svg) return null; return svg.getBoundingClientRect().width / parseFloat(svg.getAttribute('width')); }
  function setZoom(z) {
    var svg = $('sheet').querySelector('svg'); st.zoom = z; if (!svg) return;
    var w0 = parseFloat(svg.getAttribute('width')), h0 = parseFloat(svg.getAttribute('height'));
    var wrapW = $('sheet-wrap').clientWidth || 800;
    var s = z === 'fit' ? (wrapW - 2) / w0 : Math.max(0.2, Math.min(3, z)); // DIA-01: up to 3x for pen-precise work (was 2x)
    svg.style.width = Math.round(w0 * s) + 'px'; svg.style.height = Math.round(h0 * s) + 'px';
    if (window.GDPDiagram) window.GDPDiagram.legible();
  }
  function measureFromDiagram(tp) {
    var e = entryFor(tp);
    if (!job) return;
    if (e.kind === 'live') { readLive(tp); }
    var res = e.kind === 'live' ? null : measure(e);
    if (res) showOnDmm(e, res);
    var last = e.kind === 'live' ? st.live[tp] : null;
    var dv = res ? res.dv : [last ? last.txt : '', ''], jc = res ? res.jc : ['na', ''];
    $('mini-read').innerHTML = '<span class="mw">' + esc(e.title) + '</span><span class="mv">' + esc(dv[0]) + (dv[1] ? ' ' + esc(dv[1]) : '') + '</span>' + (LEVELS[job.lvl].judge && jc[1] ? '<span class="pill ' + jc[0] + '">' + jc[1] + '</span>' : '') + '<span class="hint mk">key: ' + esc(KEY[st.key]) + '</span>';
    document.querySelectorAll('#sheet .tp.last').forEach(function (x) { x.classList.remove('last'); });
    document.querySelectorAll('#sheet g.tp[data-tp="' + cssq(tp) + '"]').forEach(function (g) { g.classList.add('last'); });
  }
  function markReveal() {
    var r = st.revealed; if (!r || !r.fault) return 0;
    var sheet = $('sheet'), n = 0;
    r.solution_path.forEach(function (p) { sheet.querySelectorAll('[data-tp="' + cssq(p.tp) + '"]').forEach(function (g) { g.classList.add('rv-path'); n++; }); });
    var t = r.fault.target || {};
    if (t.circuit) sheet.querySelectorAll('[data-circuit]').forEach(function (w) { if (w.getAttribute('data-circuit').split(/\s+/).indexOf(t.circuit) >= 0) { w.classList.add('rv-fault'); n++; } });
    ['component', 'module'].forEach(function (k) { if (t[k]) sheet.querySelectorAll('[data-' + k + '="' + cssq(t[k]) + '"]').forEach(function (g) { g.classList.add('rv-fault'); n++; }); });
    return n;
  }
  function findRevealSheet(r) {
    var cfg = job.cfg, ff = idx.files.filter(function (x) { return x.config === cfg && r.fault && x.fault === r.fault.id; })[0];
    if (ff) return Promise.resolve({ sheet: ff.sheet, file: ff.file });
    var t = (r.fault && r.fault.target) || {}, needles = r.solution_path.map(function (p) { return 'data-tp="' + p.tp + '"'; });
    if (t.component) needles.push('data-component="' + t.component + '"');
    if (t.module) needles.push('data-module="' + t.module + '"');
    var sheets = sheetsFor(cfg), i = 0;
    function next() {
      if (i >= sheets.length) return null; var f = sheets[i++];
      return fetchSheet(f.file).then(function (txt) {
        var hit = needles.some(function (n) { return txt.indexOf(n) >= 0; }) || (t.circuit && new RegExp('data-circuit="[^"]*\\b' + t.circuit + '\\b').test(txt));
        return hit ? { sheet: f.sheet, file: null } : next();
      });
    }
    return Promise.resolve(next());
  }

  // ---------------------------------------------------------------- repair
  // Every action here maps to a real engine repair (or, for "charge", a real re-test): nothing is decorative.
  var CATS = {
    part: { acts: [['replace', 'Replace it'], ['repair', 'Repair it']] },
    wire: { acts: [['repair_wire', 'Repair the wire'], ['clean_terminal', 'Clean the terminals']] },
    fuse: { acts: [['replace', 'Replace it']] },          // per target: fuse or relay
    ground: { acts: [['clean_terminal', 'Clean and tighten the ground']] },
    battery: { acts: [['clean_terminal', 'Clean and tighten the terminal'], ['repair_wire', 'Replace the cable']] },
    module: { acts: [['replace', 'Replace the module']] },
    conn: { acts: [['reconnect', 'Plug it back in'], ['clean_terminal', 'Clean the terminals']] }
  };
  var FUSE_ACTS = [['replace', 'Replace the fuse']], RELAY_ACTS = [['replace', 'Replace the relay']], BAT_ACTS = [['replace', 'Replace the battery'], ['charge', 'Charge and re-test']], GEN_ACTS = [['replace', 'Replace the generator']];
  function groundsOnBuild(cm) { var g = {}; cm.segments.forEach(function (s) { [s.from, s.to].forEach(function (n) { if (/^G\d{3}$/.test(n) && E.grounds[n]) g[n] = 1; }); }); return Object.keys(g); }
  function batteryCables(cm) { var out = []; cm.segments.forEach(function (s) { if ((/^BAT\//.test(s.from) || /^BAT\//.test(s.to) || s.circuit === 'STR011') && out.indexOf(s.circuit) < 0) out.push(s.circuit); }); return out; }
  function targetsFor(cat) {
    var cm = E.cm(S.cm.id), out = [];
    if (cat === 'part') Object.keys(cm.components).forEach(function (id) { var c = cm.components[id]; out.push({ id: id, title: shortName(c.name), sub: id, sys: c.system || 'MOD', acts: id === 'BAT' ? BAT_ACTS : id === 'GEN' ? GEN_ACTS : null }); });
    if (cat === 'wire') {
      Object.keys(cm.circuits).forEach(function (id) { var c = cm.circuits[id]; out.push({ id: id, title: cap(c.function || id), sub: id + (c.color ? ' · ' + c.color : ''), sys: c.system || 'MOD' }); });
      Object.keys(cm.buses).forEach(function (id) { out.push({ id: id, title: cm.buses[id].name + ' bus (H and L pair)', sub: id, sys: 'NET' }); });
    }
    if (cat === 'fuse') {
      Object.keys(cm.fuseById).forEach(function (id) { var f = cm.fuseById[id]; out.push({ id: id, title: 'Fuse ' + id + ' · ' + f.rating_a + ' A', sub: cap(f.description) + ' · ' + (f.box === 'PDC-I' ? 'interior fuse box' : 'underhood fuse box'), sys: 'FUSES', acts: FUSE_ACTS }); });
      Object.keys(cm.relayById).forEach(function (id) { var r = cm.relayById[id]; out.push({ id: id, title: 'Relay ' + id + ' · ' + r.name, sub: cap(r.description), sys: 'RELAY', acts: RELAY_ACTS }); });
    }
    if (cat === 'ground') groundsOnBuild(cm).forEach(function (id) { out.push({ id: id, title: 'Ground ' + id, sub: cap(groundWords(id)), sys: 'GND' }); });
    if (cat === 'battery') {
      if (cm.components.BAT) out.push({ id: 'BAT', title: 'Battery', sub: 'BAT · 12 V battery', sys: 'BAT', acts: BAT_ACTS });
      batteryCables(cm).forEach(function (id) { var c = cm.circuits[id]; out.push({ id: id, title: cap(c.function || id), sub: id + (c.color ? ' · ' + c.color : ''), sys: 'BAT' }); });
    }
    if (cat === 'module') Object.keys(cm.modules).forEach(function (id) { out.push({ id: id, title: cm.modules[id].name, sub: id, sys: 'MOD' }); });
    if (cat === 'conn') Object.keys(cm.connOwner).forEach(function (id) { var ow = cm.connOwner[id], o = cm.components[ow] || cm.modules[ow]; out.push({ id: id, title: 'Connector ' + id + (o ? ' · ' + shortName(o.name) : ''), sub: ow || '', sys: o ? (o.system || 'MOD') : 'MOD' }); });
    if (cat === 'battery') return out;
    return out.sort(function (a, b) { return a.title.localeCompare(b.title, undefined, { numeric: true }); });
  }
  function actsFor(cat, id) { var t = (st.rList || []).filter(function (x) { return x.id === id; })[0]; return (t && t.acts) || CATS[cat].acts; }
  function actLabel() { var a = actsFor(st.rCat, st.rTarget).filter(function (x) { return x[0] === st.rAction; })[0]; return a ? a[1] : ACT[st.rAction]; }
  function resetRepair() {
    st.rCat = null; st.rTarget = null; st.rAction = null; st.rSys = 'ALL'; $('r-search').value = '';
    document.querySelectorAll('.cat').forEach(function (b) { b.classList.remove('on'); });
    $('r-step2').classList.add('hidden'); $('r-step3').classList.add('hidden'); $('b-repair').disabled = true; $('r-summary').textContent = '';
  }
  function renderRepairList() {
    var all = st.rList = targetsFor(st.rCat), q = $('r-search').value.trim().toLowerCase(), syss = [];
    all.forEach(function (t) { if (syss.indexOf(t.sys) < 0) syss.push(t.sys); });
    var order = sysOrder(); syss.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    $('r-sys').innerHTML = syss.length > 1 ? ['ALL'].concat(syss).map(function (s) { return '<button type="button" class="chip' + (st.rSys === s ? ' on' : '') + '" data-sys="' + s + '">' + esc(s === 'ALL' ? 'All' : sysName(s)) + '</button>'; }).join('') : '';
    var rows = all.filter(function (t) { return (st.rSys === 'ALL' || t.sys === st.rSys) && (!q || (t.title + ' ' + t.sub + ' ' + t.id).toLowerCase().indexOf(q) >= 0); });
    $('r-list').innerHTML = rows.length ? rows.map(function (t) { return '<button type="button" class="ck' + (st.rTarget === t.id ? ' sel' : '') + '" data-id="' + esc(t.id) + '"><span class="tx"><b>' + esc(t.title) + '</b><small>' + esc(t.sub) + '</small></span></button>'; }).join('') : '<div class="empty-list">Nothing matches. Clear the search.</div>';
  }
  function renderActs() {
    $('r-acts').innerHTML = actsFor(st.rCat, st.rTarget).map(function (a) { return '<button type="button" class="chip' + (st.rAction === a[0] ? ' on' : '') + '" data-act="' + a[0] + '">' + a[1] + '</button>'; }).join('');
    var ok = st.rTarget && st.rAction; $('b-repair').disabled = !ok || !job || job.closed;
    $('r-summary').textContent = ok ? actLabel() + ': ' + targetName(st.rTarget) + '.' : st.rTarget ? 'Picked: ' + targetName(st.rTarget) + '. Now choose what to do.' : '';
  }
  function doRepair() {
    if (!job || job.closed || !st.rTarget || !st.rAction) return;
    if (st.rAction === 'charge') { doCharge(); return; }
    var a = { action: st.rAction, target: st.rTarget }, lbl = actLabel(), r = S.repair(a); addHours(0.5);
    carLook(); // VIS-02: the car shows the repaired state (lamps back on, dash clear) once the engine says the fault is gone
    if (st.pp.tip) ppRead(false); // PP-01: the probe display shows the repaired circuit
    note('Repair: ' + esc(lbl + ': ' + targetName(a.target)) + ' → <b class="' + (r.fixed ? 'in' : 'out') + '">' + (r.fixed ? 'fixed' : r.blew_again ? 'blew again' : r.wasted_part ? 'wasted part' : 'comeback') + '</b>', 0.5);
    if (r.fixed) { job.verify = r.verification; say('That did it! Let us hand the keys back.'); setTimeout(function () { finish(true); }, 500); }
    else comeback(r);
  }
  // Charge and re-test: a real shop step, not a repair. It costs time and shows the load test after a full charge; no comeback.
  function doCharge() {
    var rd = S.reading('TP-STR-02', 'load_test', {}, 'charge' + job.notes.length), weak = S.active() && S.curMods().battery === 'weak', v = rd.display;
    addHours(0.5);
    note('Charged the battery and load-tested it again → <b class="' + (weak ? 'out' : 'in') + '">' + esc(v) + '</b>' + (weak ? ' <span class="out">still fails</span>' : ' <span class="in">passes</span>'), 0.5);
    var msg = weak ? 'Charged it fully and load-tested it again: ' + v + '. It still fails, so the battery is worn out. Replace it.' : 'Charged it and load-tested it again: ' + v + '. The battery is fine. Your problem is somewhere else.';
    say(job.lvl === 'master' ? 'Charged. Load test: ' + v + '.' : msg);
    resetRepair();
  }
  function comeback(r) {
    job.comebacks++; addHours(0.5); prof.streak = 0; saveProfile(); renderHud();
    var first = job.name.split(' ')[0];
    $('cb-title').textContent = r.blew_again ? 'BLEW AGAIN!' : r.wasted_part ? 'WASTED PART' : 'COMEBACK!';
    $('cb-title').classList.toggle('long', !!(r.blew_again || r.wasted_part));
    $('cb-quote').textContent = r.blew_again ? '“The new fuse popped the second I turned the key!” says ' + first + '.' : '“It is still doing it: ' + S.symptoms().complaint.toLowerCase() + '!” says ' + first + '.';
    $('cb-note').textContent = r.note || '';
    var ov = $('ov-comeback'); ov.classList.remove('hidden'); var c = $('cb-card'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake');
    $('cb-ok').focus();
    pose('facepalm'); $('t-corner').classList.add('hidden');
    restart($('p-repair'), 'shake-bad'); var hs = $('hud-streak'); restart(hs, 'broke');
    if (r.blew_again) say(job.lvl === 'master' ? 'Blew again. Find the short.' : 'Blew again! A blown fuse is the victim, not the cause. Find the short to ground first: pull the fuse and ohm its circuit to chassis, then fit a new one.');
    else if (r.wasted_part) say(job.lvl === 'master' ? 'That fuse was good. Wasted part.' : 'That fuse was good, so a new one changed nothing. Test a fuse on both sides before you pull it.');
    else say(job.lvl === 'master' ? 'Comeback. Back to testing.' : 'Comeback. Do not guess: go back and prove where the fault is.');
    resetRepair();
  }

  // ---------------------------------------------------------------- finish + win screen
  function plainFault(rv) {
    var f = rv.fault; if (!f) return 'Nothing was wrong with this car.';
    var t = f.target || {}, cm = E.cm(job.cfg), where = t.circuit ? 'the ' + circFn(cm, t.circuit) + ' wire (' + t.circuit + (t.segment ? ', section ' + t.segment : '') + ')' : t.component ? targetName(t.component) : t.module ? targetName(t.module) : t.bus ? cm.buses[t.bus] ? cm.buses[t.bus].name : t.bus : '';
    var bnd = (S.fault && S.fault.bindings) || {};
    if (t.fuse) return 'Fuse ' + t.fuse + ' (' + fuseWords(cm, t.fuse) + ') had blown open on its own. Power reached its input side, nothing came out the load side, it read OL when pulled, and nothing behind it was shorted, so a new fuse of the same rating fixed it.';
    if (t.component && cm.relayById[t.component]) return 'The ' + targetName(t.component) + ' coil was open inside, so the relay never clicked. It sets the same code as a broken control wire: the bench test on the pulled relay is what told them apart.';
    switch (f.type) {
      case 'open': return 'A broken wire (an open circuit) in ' + where + '. Current could not get through, so whatever it feeds stopped working.';
      case 'short_to_ground': return 'A wire rubbed through and touched ground (a short to ground) in ' + where + '.' + (bnd.fuse && f.template === 'T-FEED-SHORT-GND' ? ' The short blew fuse ' + bnd.fuse + ' (' + bnd.fuse_rating + ' A), so a new fuse alone blows again: the wire had to be repaired first.' : '');
      case 'short_to_power': return 'A wire was touching a power feed (a short to power) in ' + where + ', so the module could not switch it off.';
      case 'high_resistance': return 'Corrosion made a bad connection (high resistance) in ' + where + '. It looks fine at rest but chokes current under load, which shows up as voltage drop.';
      case 'component_internal': return f.mode === 'weak' ? 'The battery was worn out. It could not hold voltage under load.' : f.mode === 'no_output' ? 'The generator (alternator) was not charging the battery.' : cap(where) + ' failed inside: its winding was broken, so the meter read open (OL) across it.';
      case 'module_offline': return cap(where || 'A module') + ' was unplugged or dead, so it stopped talking on the network and the modules that need it set U-codes.';
      case 'bus_short': return 'The CAN high and CAN low wires were touching each other, which kills communication on that network.';
      case 'extra_terminator': return 'A wrong module with an extra 120 Ω terminating resistor was fitted, so the network measured about 40 Ω instead of about 60 Ω.';
      case 'mechanical': return f.name + '. A mechanical fault: the electrical tests look normal, the scan data and the shop test tell the story.';
      default: return f.name + '.';
    }
  }
  function finish(won) {
    if (!job || job.closed) return;
    job.closed = true; job.won = won;
    var rv = S.reveal(); rv.required_codes = job.initial.required_codes; st.revealed = rv;
    // FRC-01 (design choice): a scan is the standard first step, so it is never counted as an extra check; it still scores when the path asks for it
    var pathTps = S.solutionPath().map(function (p) { return p.tp; }), scanOnPath = pathTps.indexOf('SCAN') >= 0;
    var L = LEVELS[job.lvl], s = S.score(S.log.map(function (l) { return l.tp; }).filter(function (tp) { return scanOnPath || tp !== 'SCAN'; }));
    var hintCost = job.hints * L.hint, over = Math.max(0, Math.round((job.hours - job.book) * 10) / 10), overPen = over > 0 ? Math.min(20, Math.ceil(over / 0.5 - 1e-9) * 5) : 0;
    var pts = won ? Math.max(0, s.score - hintCost - overPen) : 0;
    var stars = won ? (pts >= 85 ? 3 : pts >= 60 ? 2 : 1) : 0;
    var oldXp = txp(), oldLvl = levelOf(oldXp), streak = won ? prof.streak + 1 : 0;
    var testXp = won ? job.testXp : 0, gain = won ? Math.round(pts * L.mult) + Math.min(50, (streak - 1) * 5) + testXp : 0;
    oldXp = Math.min(oldXp, job.xp0 + extXp()); oldLvl = levelOf(oldXp);
    prof.xp += gain; prof.jobs++; if (won) prof.fixed++; prof.streak = streak; prof.best = Math.max(prof.best, streak); prof.stars += stars; saveProfile(); renderHud();
    // ticket state
    $('tk-closed').classList.remove('hidden'); $('tk-closed').classList.toggle('lost', !won); $('tk-closed-txt').textContent = won ? 'Fixed · ' + stars + ' star' + (stars === 1 ? '' : 's') + ' · +' + gain + ' XP' : 'Keys handed back.';
    $('b-giveup').classList.add('hidden'); if (!job.verified) $('b-verify').classList.add('hidden'); $('b-repair').disabled = true;
    // win card
    // FRC-04: "Perfect fix!" only for a clean job (right first time, no extra checks, no unsafe probing, no hints, at or under book); stars and score unchanged
    var clean = won && !job.comebacks && !s.wasted_checks && !s.unsafe_probes && !job.hints && job.hours <= job.book;
    $('win-title').textContent = won ? (stars === 3 && clean ? 'Perfect fix!' : 'Fixed!') : 'Job closed';
    $('win-quote').textContent = won ? '“' + THANKS[job.seed % THANKS.length] + '” · ' + job.name : job.name + ' will get a second opinion. Here is what was wrong.';
    $('w-pts').textContent = pts; $('w-hrs').textContent = h1(job.hours) + ' h'; $('w-book').textContent = (job.hours <= job.book ? 'under book ' : 'book ') + h1(job.book) + ' h';
    var tmax = Math.max(job.hours, job.book) || 1, tb = $('w-tbar');
    tb.parentNode.classList.toggle('over', job.hours > job.book); tb.style.width = '0%'; $('w-tbook').style.left = Math.round(100 * job.book / tmax) + '%';
    setTimeout(function () { tb.style.width = Math.round(100 * job.hours / tmax) + '%'; }, 200);
    var pathN = job.initial.solution_path.length;
    $('w-tests').textContent = job.tests; $('w-tests2').textContent = 'path ' + pathN + ' step' + (pathN === 1 ? '' : 's');
    $('w-streak').textContent = streak; countUp($('w-xp'), gain, '+');
    var TX = txp(); $('w-xpnum').textContent = TX + ' / ' + xpFor(levelOf(TX) + 1) + ' XP';
    $('win-say').textContent = torqueVerdict(won, s, pathN);
    $('win-torque').src = 'img/torque-' + POSES[won ? 'celebrate' : 'thinking'] + '.webp';
    $('win-card').classList.toggle('lost', !won); $('win-say').classList.toggle('meh', won && !!(job.comebacks || s.unsafe_probes || job.hours > job.book));
    var newLvl = levelOf(TX);
    $('w-lvl').textContent = 'Level ' + newLvl; $('w-lvlup').classList.toggle('hidden', newLvl <= oldLvl);
    var fill = $('w-xpfill'); fill.style.transition = 'none'; fill.style.width = (newLvl > oldLvl ? 0 : lvlPct(oldXp)) + '%'; void fill.offsetWidth; fill.style.transition = ''; setTimeout(function () { fill.style.width = lvlPct(TX) + '%'; }, 250);
    var br = '<dt>Diagnosis score (path ' + Math.round(s.coverage * 100) + '%, order ' + Math.round(s.order * 100) + '%)</dt><dd>' + (won ? s.score : '-') + '</dd>';
    if (s.wasted_checks) br += '<dt>Extra checks: ' + s.wasted_checks + ' (already in the score)</dt><dd class="neg">−' + Math.min(30, s.wasted_checks * 3) + '</dd>';
    if (s.unsafe_probes) br += '<dt>Unsafe Circuit Probe use: ' + s.unsafe_probes + ' (already in the score)</dt><dd class="neg">−' + s.unsafe_probes * 10 + '</dd>';
    if (job.comebacks) br += '<dt>Comebacks: ' + job.comebacks + ' (already in the score)</dt><dd class="neg">−' + job.comebacks * 10 + '</dd>';
    if (hintCost) br += '<dt>Hints from Torque (' + job.hints + ')</dt><dd class="neg">−' + hintCost + '</dd>';
    if (overPen) br += '<dt>Over book time by ' + h1(over) + ' h</dt><dd class="neg">−' + overPen + '</dd>';
    if (testXp) br += '<dt>Good tests on the path (' + (testXp / TEST_XP) + ' × ' + TEST_XP + ' XP)</dt><dd>+' + testXp + ' XP</dd>';
    if (won && streak > 1) br += '<dt>Streak bonus XP</dt><dd>+' + Math.min(50, (streak - 1) * 5) + '</dd>';
    if (won && L.mult !== 1) br += '<dt>' + L.name + ' XP multiplier</dt><dd>×' + L.mult + '</dd>';
    $('w-break').innerHTML = br;
    $('w-what').textContent = plainFault(rv);
    $('w-fix').textContent = 'Fix: ' + (rv.repair || repairPlain(rv.fix[0])) + (rv.required_codes && rv.required_codes.length ? ' Codes it set: ' + rv.required_codes.join(', ') + '.' : '');
    var done = doneSet(), did = rv.solution_path.map(function (p) { var ok = !!done[p.tp]; return '<li class="' + (ok ? 'ok' : 'miss') + '">' + (ok ? '' : 'Missed: ') + esc(stepLabel(p)) + (p.condition ? ' <span class="hint">(key ' + esc(KEY[p.condition]) + ')</span>' : '') + '</li>'; });
    if (s.wasted_checks) did.push('<li class="info">' + s.wasted_checks + ' check' + (s.wasted_checks === 1 ? '' : 's') + ' that did not narrow it down. Each one cost shop time.</li>');
    if (s.unsafe_probes) did.push('<li class="miss">Circuit Probe on a module pin or sensor wire ' + s.unsafe_probes + ' time' + (s.unsafe_probes === 1 ? '' : 's') + '. In a real car that can burn out parts.</li>');
    did.unshift(job.verified ? '<li class="' + (job.verified.first ? 'ok' : 'info') + '">' + (job.verified.first ? 'Verified the complaint first.' : 'Verified the complaint (next time, before the first test).') + '</li>' : '<li class="info">Tip: verify the complaint first. Turn the key and see it for yourself.</li>');
    if (job.comebacks) did.push('<li class="miss">' + job.comebacks + ' wrong repair' + (job.comebacks === 1 ? '' : 's') + '. Prove the fault before you fix it.</li>');
    else if (won) did.push('<li class="ok">Right repair, first time.</li>');
    if (won && job.hours <= job.book) did.push('<li class="ok">Beat book time.</li>');
    $('w-did').innerHTML = did.join('');
    var fsys = faultSystem();
    if (GP) {
      GP.log({ k: 'job', won: won, lvl: job.lvl, sys: fsys, hints: job.hints, under: won && job.hours <= job.book, cb: job.comebacks, stars: stars });
      var TX2 = txp(); if (TX2 !== TX) { TX = TX2; newLvl = levelOf(TX); $('w-lvl').textContent = 'Level ' + newLvl; $('w-lvlup').classList.toggle('hidden', newLvl <= oldLvl); $('w-xpnum').textContent = TX + ' / ' + xpFor(newLvl + 1) + ' XP'; }
      var lid = GP.lessonFor(fsys, job.lvl), LN = window.GDP_LESSON_NAMES || {};
      $('w-learn').innerHTML = 'Learn the theory behind this one: <a href="../#lesson/' + encodeURIComponent(lid) + '">' + esc(LN[lid] || lid) + '</a>' + (want.from ? ' · <a href="../#lesson/' + encodeURIComponent(want.from) + '">back to your lesson</a>' : '');
      $('w-daily').innerHTML = GP.dailyHTML({ title: 'Today\u2019s work orders' });
      renderHud();
    }
    syncNextLvl();
    var stEls = document.querySelectorAll('#stars i'); stEls.forEach(function (x) { x.classList.remove('on'); });
    $('w-diagram').classList.add('hidden');
    findRevealSheet(rv).then(function (x) { if (x) { job.revealSheet = x; $('w-diagram').classList.remove('hidden'); } }).catch(function () { /* stays hidden */ });
    renderNudge('w-nudge'); $('ov-win').classList.remove('hidden'); $('win-card').scrollTop = 0;
    for (var i = 0; i < stars; i++) (function (k) { setTimeout(function () { stEls[k].classList.add('on'); }, 350 + k * 280); })(i);
    if (won) confetti();
    say(won ? 'Nice work. Grab the next customer when you are ready.' : 'It happens. Study the fix, then try another.');
    pose(won ? 'celebrate' : 'thinking'); $('t-corner').classList.add('hidden');
    $('w-next').focus();
    if (newLvl > oldLvl) setTimeout(function () { if (!$('ov-win').classList.contains('hidden')) levelUp(newLvl); }, RM.matches ? 300 : 1700);
  }
  function countUp(node, n, pre) {
    if (RM.matches || n <= 0) { node.textContent = pre + n; return; }
    var t0 = performance.now(), dur = 900; node.textContent = pre + '0';
    (function f(t) { var k = Math.min(1, (t - t0) / dur); node.textContent = pre + Math.round(n * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0);
  }
  var NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  function torqueVerdict(won, s, pathN) {
    var n = job.tests, nw = NUMW[n] || String(n);
    if (!won) return 'Keys back is not the end. Read what was wrong, then go get the next one.';
    if (job.comebacks) return 'Fixed, but that comeback stung. Prove it on the meter before you swap parts.';
    if (job.hints && job.lvl !== 'apprentice') return 'Good fix. Try the next one without my whispers.';
    if (s.unsafe_probes) return 'Fixed. Keep that Circuit Probe off module pins and sensor wires.';
    if (n <= pathN + 1 && job.hours <= job.book) return 'Clean diagnosis. Only ' + nw + ' test' + (n === 1 ? '' : 's') + '.';
    if (job.hours > job.book) return 'Got it fixed. Book was ' + h1(job.book) + ' h, so plan your tests a bit tighter.';
    return 'Fixed in ' + nw + ' tests. A tighter plan gets you the third star.';
  }
  function levelUp(n) {
    $('lu-num').textContent = n; $('lu-rank').textContent = rankOf(n);
    var prevRank = rankOf(n - 1);
    $('lu-say').textContent = prevRank !== rankOf(n) ? 'Promoted from ' + prevRank + '. The shop trusts you with tougher cars now.' : 'More XP, more respect. Keep the streak alive.';
    var ov = $('ov-lvlup'); ov.classList.remove('hidden'); restart($('lu-card'), 'pop-in'); $('lu-card').scrollTop = 0; try { $('lu-ok').focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
    if (!RM.matches) confetti();
  }

  // confetti: plain canvas, no libraries
  function confetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var cv = $('confetti'), dpr = window.devicePixelRatio || 1, W = window.innerWidth, H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; var cx = cv.getContext('2d'); cx.scale(dpr, dpr);
    var cols = ['#E85920', '#FF7A3D', '#F6F3EE', '#16181B', '#2F7D4F', '#FFB27F'], P = [];
    for (var i = 0; i < 170; i++) P.push({ x: W / 2 + (Math.random() - 0.5) * 120, y: H * 0.35, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 15 - 4, r: Math.random() * 6 + 4, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, c: cols[i % cols.length] });
    var t0 = performance.now();
    (function frame(t) {
      var el2 = t - t0; cx.clearRect(0, 0, W, H);
      P.forEach(function (p) { p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c; cx.globalAlpha = Math.max(0, 1 - el2 / 3200); cx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); cx.restore(); });
      if (el2 < 3200) requestAnimationFrame(frame); else cx.clearRect(0, 0, W, H);
    })(t0);
  }

  // ---------------------------------------------------------------- tutorial (first run, 4 steps)
  var TUT = [
    ['#ticket', 'Read the ticket', 'This is the repair order: who the customer is, what car it is, and what they say is wrong.'],
    ['#tray', 'Grab a tool', 'Scan Tool reads codes. Multimeter: tap pins to place the red and black leads. Circuit Probe runs a part. Wiring Diagrams show where to probe. Repair fixes what you proved.'],
    ['#clock', 'Watch the clock', 'Every check bills shop time. Finish near the book time and skip guesswork for more stars and XP.'],
    ['#t-repair', 'Fix it once', 'Only repair what your tests proved. A wrong repair is a comeback: points lost, time added and your streak resets.']
  ];
  // card sits in one fixed place (above the tool tray); the spotlight fades out, snaps to the target's box, fades in; taps are locked while it moves
  var tutTimer = null;
  function tutorial(i) {
    var ov = $('ov-tut');
    if (i >= TUT.length) { ov.classList.add('hidden'); ov.classList.remove('busy'); lsSet('gdp-sim-tut', '1'); return; }
    ov.classList.remove('hidden'); ov.dataset.step = i; ov.classList.add('busy');
    var sp = $('tut-spot'); sp.classList.add('moving');
    var s = TUT[i], target = document.querySelector(s[0]);
    if (s[0] === '#ticket') window.scrollTo(0, 0);
    $('tut-step').textContent = (i + 1) + ' of ' + TUT.length; $('tut-title').textContent = s[1]; $('tut-text').textContent = s[2];
    $('tut-next').textContent = i === TUT.length - 1 ? "Let's go" : 'Next';
    clearTimeout(tutTimer);
    tutTimer = setTimeout(function () {
      requestAnimationFrame(function () {
        var r = target.getBoundingClientRect(), pad = 6, top = Math.max(2, r.top - pad), bot = Math.min(window.innerHeight - 2, r.bottom + pad);
        sp.style.left = Math.max(2, r.left - pad) + 'px'; sp.style.top = top + 'px'; sp.style.width = Math.min(window.innerWidth - 4, r.width + pad * 2) + 'px'; sp.style.height = Math.max(20, bot - top) + 'px';
        sp.classList.remove('moving');
        setTimeout(function () { ov.classList.remove('busy'); try { $('tut-next').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 220);
      });
    }, 160);
  }

  // ---------------------------------------------------------------- events
  function wireStatic() {
    $('levels').addEventListener('click', function (e) { var b = e.target.closest('.lvl-card'); if (b) setLevelPick(b.dataset.lvl); });
    $('b-next').addEventListener('click', nextCustomer);
    $('b-next2').addEventListener('click', function () { nextCustomer(); });
    document.addEventListener('click', function (e) { if (e.target.closest('#b-anysys')) { want.sys = null; renderWant(); } if (e.target.closest('#b-howto')) { quickHelp(); } });
    $('w-lvlpick').addEventListener('click', function (e) { var b = e.target.closest('button[data-lvl]'); if (!b) return; setLevelPick(b.dataset.lvl); syncNextLvl(); });
    $('b-home').addEventListener('click', function () { if (!$('scr-bay').classList.contains('hidden')) return; showBay(); });
    $('b-help').addEventListener('click', quickHelp);
    $('qh-close').addEventListener('click', quickHelp);
    $('qh-tut').addEventListener('click', function () { quickHelp(); tutorial(0); });
    $('b-qv').addEventListener('click', function () { if (!$('qv').classList.contains('hidden')) closeQV(); else openQV(); });
    $('qv-close').addEventListener('click', closeQV);
    $('qv-zoom').addEventListener('click', function () { st.qvFit = !st.qvFit; fitInto($('qv-sheet')); var hl = $('qv-sheet').querySelector('.qv-here'); if (hl && !st.qvFit) try { hl.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) { /* ignore */ } });
    $('qv-tabs').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (!b || !allSheets) return; allSheets.then(function (l) { qvLoad(l.filter(function (x) { return x.sheet === b.dataset.sheet; })[0]); }); });
    $('qv-sheet').addEventListener('click', function (e) { diagramTap(e, true); });
    // probe boards
    $('pb').innerHTML = boardHTML(false); $('pp').innerHTML = boardHTML(true);
    if (window.GDPDmm) window.GDPDmm.mount($('dial-host'), function (k) { dialPick(k); });
    if (window.GDPCarStage) window.GDPCarStage.mount($('car-stage'));
    if (window.GDPReadout) window.GDPReadout.mount();
    // DIA-01: diagram zoom / pinch / wire highlight / pen. Circuit facts come from the car data only.
    if (window.GDPDiagram) window.GDPDiagram.attach({ wrap: $('sheet-wrap'), sheet: $('sheet'), getScale: curScale, setScale: function (z) { setZoom(z); }, fit: function () { setZoom('fit'); },
      circuitInfo: function (cid) { if (!S) return null; var c = E.cm(S.cm.id).circuits[cid]; return c ? { color: c.color, fn: c.function } : null; },
      label: function (el) {
        if (!S) return '';
        var tp = el.getAttribute('data-tp'); if (tp) { var e = entryFor(tp); return (e && e.title) || tp; }
        var pin = el.getAttribute('data-pin'); if (pin) return 'Pin ' + pin + ' · tap to probe';
        var cid = (el.getAttribute('data-circuit') || '').split(/\s+/)[0]; if (cid) { var c = E.cm(S.cm.id).circuits[cid]; return cid + (c ? ' · ' + c.color + ' · ' + c.function : ''); }
        var t = el.querySelector && el.querySelector('title'); return t ? t.textContent : (el.getAttribute('data-connector') || el.getAttribute('data-fuse') || '');
      } });
    boards().forEach(function (b) {
      b.el.addEventListener('click', function (e) {
        var t = e.target, x;
        if ((x = t.closest('[data-pt]'))) { placePoint(x.getAttribute('data-pt'), b.pp); return; }
        if ((x = t.closest('[data-part]'))) { showPart(x.dataset.part); return; }
        if ((x = t.closest('.lead'))) { if (st.pb.next === x.dataset.lead && st.pb[x.dataset.lead]) { st.pb[x.dataset.lead] = null; } st.pb.next = x.dataset.lead; st.pb.armed = true; renderBoards(); return; }
        if ((x = t.closest('.pb-mode button'))) { st.pb.mode = x.dataset.m; dial(st.pb.mode); renderBoards(); if (st.pb.red && st.pb.black) pbRead(); return; }
        if ((x = t.closest('[data-pp]'))) { ppApply(x.dataset.pp); return; }
        if ((x = t.closest('[data-act]'))) {
          var a = x.dataset.act;
          if (a === 'change') { var pk = q(b.el, 'pick'); pk.classList.toggle('hidden'); if (!pk.classList.contains('hidden')) { q(b.el, 'search').value = ''; renderPartPick(b.el); } }
          if (a === 'diagram') openQV();
          if (a === 'fusebox') openFuseBox(b.pp);
          if (a === 'plug' && st.part) { st.unplugged[st.part] = !st.unplugged[st.part]; renderBoards(); if (st.pp.tip) ppRead(false); say(st.unplugged[st.part] ? 'Unplugged ' + st.part + '. You are probing the harness side now.' : 'Plugged ' + st.part + ' back in. You are back-probing.'); }
        }
      });
      b.el.addEventListener('keydown', function (e) { var x = e.target.closest('g[data-pt]'); if (x && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); placePoint(x.getAttribute('data-pt'), b.pp); } });
      b.el.addEventListener('input', function (e) { if (e.target.matches('[data-role="search"]')) renderPartPick(b.el); });
    });
    $('b-founder').addEventListener('click', function () { var box = $('founder-box'), open = box.classList.toggle('hidden'); this.setAttribute('aria-expanded', open ? 'false' : 'true'); });
    $('f-cfg').addEventListener('change', fillFounderFaults);
    $('f-start').addEventListener('click', function () {
      if (!E) return; var cfg = $('f-cfg').value, f = $('f-fault').value, seed = parseInt($('f-seed').value, 10) || 1;
      // HOTSPOT-FIX-01: a fault picked for another build never starts on this one (the list is refilled for the picked build)
      if (f !== 'random' && !E.faultsFor(cfg).some(function (x) { return x.id === f; })) { fillFounderFaults(); $('f-msg').textContent = 'That fault is not on this build. Pick one from the refreshed list.'; return; }
      if (f === 'random') { var pool = poolFor(cfg, st.lvl); if (!pool.length) { $('f-msg').textContent = 'No ' + LEVELS[st.lvl].name + ' faults on this build.'; return; } f = pool[Math.floor(Math.random() * pool.length)].id; }
      if (job && !job.closed) { job.closed = true; }
      startJob(cfg, f, seed, st.lvl);
    });
    $('f-reset').addEventListener('click', function () { prof = { xp: 0, jobs: 0, fixed: 0, streak: 0, best: 0, stars: 0 }; saveProfile(); lsSet('gdp-sim-tut', null); renderHud(); $('f-msg').textContent = 'XP, streak and tutorial reset.'; });
    $('tray').addEventListener('click', function (e) { var b = e.target.closest('.tool'); if (b) setTool(b.dataset.tool); });
    $('keyseg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; setKey(b.dataset.c, true); if (st.stTab === 'live' && S) renderScan(); });
    $('b-keyhelp').addEventListener('click', function () { var h = $('kb-help'), open = h.classList.toggle('hidden'); this.setAttribute('aria-expanded', open ? 'false' : 'true'); });
    $('b-ask').addEventListener('click', askTorque);
    $('b-verify').addEventListener('click', verifyComplaint);
    $('b-giveup').addEventListener('click', function () { if (job && !job.closed) $('ov-giveup').classList.remove('hidden'); });
    $('gu-no').addEventListener('click', function () { $('ov-giveup').classList.add('hidden'); });
    $('gu-yes').addEventListener('click', function () { $('ov-giveup').classList.add('hidden'); finish(false); });
    $('cb-ok').addEventListener('click', function () { $('ov-comeback').classList.add('hidden'); restart($('p-repair'), 'shake-bad'); if (job && !job.closed) corner('facepalm', 'Prove it first.'); });
    $('lu-ok').addEventListener('click', function () { $('ov-lvlup').classList.add('hidden'); $('w-next').focus(); });
    $('w-next').addEventListener('click', function () { $('ov-win').classList.add('hidden'); nextCustomer(); });
    $('w-bay').addEventListener('click', function () { $('ov-win').classList.add('hidden'); $('ov-lvlup').classList.add('hidden'); showBay(); });
    $('w-diagram').addEventListener('click', function () {
      $('ov-win').classList.add('hidden'); setTool('diagram'); var x = job.revealSheet; if (!x) return;
      loadSheet(x.sheet, x.file).then(function () { markReveal(); $('mini-read').innerHTML = '<span>The fault and the test points that prove it are marked in mango.</span>'; });
    });
    $('tut-next').addEventListener('click', function () { tutorial(+$('ov-tut').dataset.step + 1); });
    $('tut-skip').addEventListener('click', function () { tutorial(TUT.length); });
    // meter
    $('m-search').addEventListener('input', renderMeterList);
    $('m-sys').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (!b) return; st.mSys = b.dataset.sys; renderMeterList(); });
    $('m-list').addEventListener('click', function (e) {
      var b = e.target.closest('.ck'); if (!b || !S) return;
      document.querySelectorAll('#m-list .ck.sel').forEach(function (x) { x.classList.remove('sel'); }); b.classList.add('sel');
      var hold = holdPlace(b); // CAR-02: the tapped row stays under the finger
      var en = entryFor(b.dataset.tp), res = measure(en); if (!res) { hold(); return; } showOnDmm(en, res); b.classList.add('done'); hold();
      // CAR-02: no jump back up to the meter. The reading shows in the readout window and on the car stage chip, so the list stays where it is.
    });
    // scan
    $('b-scan').addEventListener('click', doScan);
    $('b-clear').addEventListener('click', askClear);
    $('b-drive').addEventListener('click', doDrive);
    document.querySelectorAll('.st-tab').forEach(function (b) { b.addEventListener('click', function () { st.stTab = b.dataset.st; st.stBoot = false; st.clearAsk = false; if (b.dataset.st !== 'live') st.graph = false; renderScan(); }); });
    $('st-body').addEventListener('click', function (e) {
      var b = e.target.closest('.st-pid'); if (b) { readLive(b.dataset.tp); return; }
      if ((b = e.target.closest('[data-sel]'))) { var tp = b.dataset.sel, i = st.gSel.indexOf(tp); if (i >= 0) st.gSel.splice(i, 1); else if (st.gSel.length < 4) st.gSel.push(tp); else { renderScan('Up to 4 PIDs on the graph. Untick one first.'); return; } renderScan(); return; }
      if (e.target.closest('#st-graph-btn')) { if (st.graph) { st.graph = false; renderScan(); } else graphOn(); return; }
      if ((b = e.target.closest('[data-ff]'))) { st.stTab = 'ff'; renderScan(); return; }
      if ((b = e.target.closest('[data-go="scan"]'))) { doScan(); return; }
      if ((b = e.target.closest('[data-st-go]'))) { st.stTab = b.dataset.stGo; renderScan(); return; }
      if (e.target.closest('#st-clear-ok')) { doClear(); return; }
      if (e.target.closest('#st-clear-no')) { st.clearAsk = false; renderScan('Clear cancelled. Codes are still stored.'); return; }
    });
    // diagrams
    $('sheet-tabs').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (b) loadSheet(b.dataset.sheet); });
    $('tp-chips').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (b && S) { measureFromDiagram(b.dataset.tp); b.classList.add('done'); } });
    $('sheet').addEventListener('click', function (e) { diagramTap(e, false); });
    $('z-in').addEventListener('click', function () { setZoom((curScale() || 0.5) * 1.35); });
    $('z-out').addEventListener('click', function () { setZoom((curScale() || 0.5) / 1.35); });
    $('z-fit').addEventListener('click', function () { setZoom('fit'); });
    window.addEventListener('resize', function () { if (st.zoom === 'fit') setZoom('fit'); if (!$('qv').classList.contains('hidden')) fitInto($('qv-sheet')); if (!$('ov-tut').classList.contains('hidden')) tutorial(+$('ov-tut').dataset.step); });
    // repair
    $('r-cats').addEventListener('click', function (e) {
      var b = e.target.closest('.cat'); if (!b || !S) return;
      st.rCat = b.dataset.cat; st.rTarget = null; st.rAction = CATS[st.rCat].acts.length === 1 ? CATS[st.rCat].acts[0][0] : null; st.rSys = 'ALL'; $('r-search').value = '';
      document.querySelectorAll('.cat').forEach(function (x) { x.classList.toggle('on', x === b); });
      $('r-step2').classList.remove('hidden'); $('r-step3').classList.add('hidden'); renderRepairList();
      if (st.rCat === 'module' && job.lvl !== 'master') say('Module just unplugged? Pick "A connector" and plug it back in instead.');
      if (st.rCat === 'fuse' && job.lvl !== 'master') say('Fuses blow for a reason. If its circuit is shorted to ground, a new fuse just blows again.');
    });
    $('r-search').addEventListener('input', renderRepairList);
    $('r-sys').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (!b) return; st.rSys = b.dataset.sys; renderRepairList(); });
    $('r-list').addEventListener('click', function (e) {
      var b = e.target.closest('.ck'); if (!b) return; st.rTarget = b.dataset.id; renderRepairList();
      var acts = actsFor(st.rCat, st.rTarget); if (acts.length === 1) st.rAction = acts[0][0]; else if (!acts.some(function (a) { return a[0] === st.rAction; })) st.rAction = null;
      $('r-step3').classList.remove('hidden'); renderActs();
    });
    $('r-acts').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (!b) return; st.rAction = b.dataset.act; renderActs(); });
    $('b-repair').addEventListener('click', doRepair);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeQV(); if (window.GDPFuseBox && window.GDPFuseBox.isOpen()) window.GDPFuseBox.close(); $('qh').classList.add('hidden'); ['ov-giveup', 'ov-comeback', 'ov-lvlup'].forEach(function (id) { $(id).classList.add('hidden'); }); if (!$('ov-tut').classList.contains('hidden')) tutorial(TUT.length); } });
  }

  // test hook (founder preview only)
  // UX-INSPECT-02: the inspection sheet (ux-inspect.js) reads the same meter tests the list shows and runs them through the same
  // measure() + showOnDmm() path as a tap on the list (same cost, scoring, work notes, readout); nothing new is computed here.
  var UXAPI = {
    info: function (id) { var P = S && partInfo(id); return P ? { id: id, title: P.title, sub: P.sub, kind: P.kind } : null; },
    tests: function (id) {
      if (!S || !job) return [];
      return meterEntries().filter(function (e) { return partForTp(e.tp) === id; }).map(function (e) {
        return { tp: e.tp, title: e.title, sub: e.sub, kind: e.kind, sys: e.sys, sysName: sysName(e.sys), icon: ICON[e.kind] || '', cond: e.cond || '', key: e.cond ? KEY[e.cond] : '', unplug: e.unplug || null, command: e.command || null, cost: costOf(e), done: !!job.done[e.tp] };
      });
    },
    run: function (tp) {
      if (!S || !job) return null; var en = entryFor(tp), res = measure(en); if (!res) return null; showOnDmm(en, res);
      document.querySelectorAll('#m-list .ck[data-tp="' + cssq(tp) + '"]').forEach(function (x) { x.classList.add('done'); });
      return { available: res.available !== false };
    },
    pins: function (id) { var P = S && partInfo(id); return P ? P.pins.filter(function (p) { return p.used; }).map(function (p) { return { n: p.n, pt: p.pt, circuit: p.circuit || '', fn: p.fn || '', role: p.role || '', label: ptLabel(p.pt) }; }) : []; },
    // RED lead on the pin, BLACK on chassis ground, meter on DC volts: the same placePoint() a tap on the part face does
    probe: function (id, pt) {
      if (!S || !job || !showPart(id, {})) return false; if (st.tool !== 'meter') setTool('meter', { noScroll: true });
      if (st.pb.mode !== 'V' || st.dmmPos !== 'V') { st.pb.mode = 'V'; dial('V'); }
      st.pb.red = null; st.pb.black = null; st.pb.next = 'red'; placePoint(pt); placePoint('CHASSIS'); return true;
    },
    pick: function (id) { pickFromCar(id); },
    tool: function (t) { setTool(t, { noScroll: true }); },
    job: function () { return job ? { hours: job.hours, book: job.book, tests: job.tests, lvl: job.lvl, closed: job.closed, judge: !!LEVELS[job.lvl].judge } : null; }
  };
  window.__sim = { ux: UXAPI, carLook: function () { carLook(); }, engine: function () { return E; }, partIds: function () { return S ? partList().map(function (P) { return P.id; }) : []; }, get scenario() { return S; }, get job() { return job; }, get profile() { return prof; }, get state() { return st; }, showPart: function (id) { return showPart(id); }, levelUp: function (n) { levelUp(n); }, startJob: function (c, f, s, l) { return startJob(c, f, s, l || st.lvl); }, entry: function (tp) { return entryFor(tp); }, levelOfFault: function (id, cfg) { var f = E.faultsFor(cfg).filter(function (x) { return x.id === id; })[0]; return f && levelOfFault(f); } };
})();
