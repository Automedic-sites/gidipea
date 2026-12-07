/* Gidipea Shop Bay: inspection UX (UX-INSPECT-02, 2026-12-06). Loaded LAST (after signin.js), styles in ux-inspect.css.
   Founder on iPad: "make the inspections more user-friendly, less clunky, give us another version too."
   Two versions on one code base, switched by ?ux=a | b | off (remembered in localStorage "gdp-ux") or the founder tools switch:
   - A (default, refined current layout): once zoomed in, the parts in view get LABELLED hotspot chips (46 px targets, never
     overlapping; the rest stay dots and still zoom / pick). Tapping a part (chip or dot) opens ONE compact inspection sheet:
     1 What to check (the meter tests the list already has for that part), 2 Tool + key it needs, 3 Do the test (one tap runs it
     through the same measure() path as the list: same shop time, scoring, work notes, readout), 4 Result (mirrored from the
     readout window). A progress line shows checks done on the part and shop time against book; the next untested check is
     highlighted. "Probe it yourself" opens the part on the multimeter / Circuit Probe exactly as before (nothing removed).
   - B (alternate concept, guided route): a checklist rail beside / under the car lists every inspection point of this car in a
     walk-around order (engine bay -> dash -> cabin -> rear), filterable by system; Next / Previous auto-zoom the car to each point
     and open its sheet; points tick off as they are tested.
   - off: the previous behaviour exactly (tap = part on the meter).
   Data: window.__sim.ux (sim.js) gives the part's name and its meter tests; GDPCarStage gives spots / zoom; GDPReadout.last()
   gives the reading. This file computes no reading and invents no spec. Reduced motion: no slide-in, instant camera. */
(function () {
  'use strict';
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var CS = window.GDPCarStage; if (!CS) return;
  var KEYC = { key_off: 'Off', KOEO: 'On', cranking: 'Crank', KOER: 'Run', load_test: 'Load' };
  var mode = 'a', origPick = null, sel = null, layer = null, chips = {}, sheet = null, rail = null, sig = '', railSys = 'ALL', railIdx = -1;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api() { return window.__sim && window.__sim.ux; }
  function $(id) { return document.getElementById(id); }
  // ---------------------------------------------------------------- mode (A / B / off)
  function readMode() {
    var m = null; try { m = new URLSearchParams(location.search).get('ux'); } catch (e) {}
    if (m && /^(a|b|off)$/i.test(m)) { m = m.toLowerCase(); try { localStorage.setItem('gdp-ux', m); } catch (e) {} return m; }
    try { m = localStorage.getItem('gdp-ux'); } catch (e) {}
    return m === 'b' || m === 'off' ? m : 'a';
  }
  function setMode(m) {
    mode = m; try { localStorage.setItem('gdp-ux', m); } catch (e) {}
    document.body.setAttribute('data-ux', m); sig = '';
    if (m === 'off') { closeSheet(); clearChips(); }
    buildRail(); syncSwitch();
  }
  function syncSwitch() { document.querySelectorAll('#uxi-switch button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.m === mode ? 'true' : 'false'); }); }
  function founderSwitch() {
    var box = $('founder-box'); if (!box || $('uxi-switch')) return;
    var d = document.createElement('div'); d.className = 'uxi-switch'; d.id = 'uxi-switch'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Inspection layout');
    d.innerHTML = '<span>Inspection layout</span>' + [['a', 'A · Sheet'], ['b', 'B · Guided route'], ['off', 'Original']].map(function (x) { return '<button type="button" data-m="' + x[0] + '">' + x[1] + '</button>'; }).join('');
    box.appendChild(d); d.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setMode(b.dataset.m); }); syncSwitch();
  }
  // ---------------------------------------------------------------- part names
  function nameOf(id) { var p = CS.spot(id), i = api() && api().info(id); return p ? p[3] : i ? i.title : id; }
  function shortName(id) {
    var n = nameOf(id);
    if (id === 'GEN') return 'Alternator';
    n = n.replace(/^Inline (C\d+) \(.*\)$/, 'Inline $1').replace(/ connector$/, '');
    return n.length > 28 ? n.slice(0, 26) + '…' : n;
  }
  // ---------------------------------------------------------------- labelled chips over the car (A + B)
  var cv = null;
  function textW(t) { cv = cv || document.createElement('canvas').getContext('2d'); cv.font = '600 13px Inter, system-ui, sans-serif'; return cv.measureText(t).width; }
  function stage() { return document.querySelector('#car-stage .cs-view'); }
  function clearChips() { if (layer) layer.innerHTML = ''; chips = {}; }
  function ensureLayer() {
    var v = stage(); if (!v) return null;
    if (!layer || !layer.isConnected) {
      layer = document.createElement('div'); layer.className = 'uxi-layer'; layer.setAttribute('aria-label', 'Labelled parts in view'); v.appendChild(layer); chips = {};
      layer.addEventListener('click', function (e) { var b = e.target.closest('.uxi-chip'); if (!b) return; e.stopPropagation(); open(b.dataset.part, true); });
      ['pointerdown', 'pointerup'].forEach(function (t) { layer.addEventListener(t, function (e) { if (e.target.closest('.uxi-chip')) e.stopPropagation(); }); });
    }
    return layer;
  }
  function doneOn(id) { var t = api() ? api().tests(id) : []; return { n: t.length, d: t.filter(function (x) { return x.done; }).length }; }
  function frame() {
    requestAnimationFrame(frame);
    if (mode === 'off') return;
    var scr = $('scr-job'); if (!scr || scr.classList.contains('hidden') || document.hidden) return;
    var v = stage(), svg = v && v.querySelector('.cs-svg'); if (!svg) return;
    var vr = v.getBoundingClientRect(), sr = svg.getBoundingClientRect(), view = CS.view() || { z: 1 };
    var s = [Math.round(sr.left), Math.round(sr.top), Math.round(sr.width), Math.round(vr.width), Math.round(vr.height), sel, mode, railIdx, (document.querySelector('#car-stage') || {}).dataset ? document.getElementById('car-stage').getAttribute('data-hdz') + document.getElementById('car-stage').dataset.hd : ''].join('|');
    if (s === sig) return; sig = s; place(v, vr, view.z);
  }
  function place(v, vr, z) {
    var L = ensureLayer(); if (!L) return;
    var picks = CS.picks(), cx = vr.left + vr.width / 2, cy = vr.top + vr.height / 2, cand = [];
    picks.forEach(function (id) {
      var p = CS.pointOf(id); if (!p) return;
      if (p.x < vr.left + 6 || p.x > vr.right - 6 || p.y < vr.top + 6 || p.y > vr.bottom - 6) return;
      var dot = v.querySelector('.cs-hs circle[data-part="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
      if (dot && dot.classList.contains('cs-hs-x') && id !== sel) return; // merged into a group dot: zoom in to part it
      cand.push({ id: id, x: p.x - vr.left, y: p.y - vr.top, d: (p.x - cx) * (p.x - cx) + (p.y - cy) * (p.y - cy) });
    });
    // THEMES-01 QA fix (2026-12-06): a label never sits on another part's hotspot dot (phone, zoomed in: the "Under-hood fuse box"
    // pill covered the battery dot, so a tap on the battery opened the fuse box). Every dot in view keeps an 8 px clear ring.
    var dots = cand.slice();
    // whole car: chips only for the selected part (too many parts to label); zoomed in: the parts in view
    var many = z < 1.7 && cand.length > 10;
    cand = cand.filter(function (c) { return !many || c.id === sel; });
    cand.sort(function (a, b) { return (b.id === sel) - (a.id === sel) || a.d - b.d; });
    var boxes = [], keep = {}, H = 46, W0 = vr.width, H0 = vr.height;
    cand.slice(0, 40).forEach(function (c) {
      var label = shortName(c.id), dn0 = doneOn(c.id), w = Math.min(230, Math.ceil(textW(label) + 24 + (dn0.d ? 30 : 0))), pos = null;
      [[10, -H / 2], [-w - 10, -H / 2], [-w / 2, 8], [-w / 2, -H - 8]].some(function (o) {
        var b = { l: c.x + o[0], t: c.y + o[1], r: c.x + o[0] + w, b: c.y + o[1] + H };
        if (b.l < 2 || b.t < 2 || b.r > W0 - 2 || b.b > H0 - 2) return false;
        if (boxes.some(function (q) { return b.l < q.r + 2 && b.r > q.l - 2 && b.t < q.b && b.b > q.t; })) return false;
        if (dots.some(function (d) { return d.id !== c.id && d.x > b.l - 8 && d.x < b.r + 8 && d.y > b.t - 8 && d.y < b.b + 8; })) return false;
        pos = b; return true;
      });
      if (!pos) return; boxes.push(pos); keep[c.id] = 1;
      var el = chips[c.id];
      if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'uxi-chip'; el.dataset.part = c.id; chips[c.id] = el; L.appendChild(el); }
      var dn = doneOn(c.id), st = dn.n && dn.d >= dn.n ? 'done' : dn.d ? 'some' : '';
      var html = '<span class="uxi-pill">' + (st === 'done' ? '<i class="uxi-ok" aria-hidden="true">✓</i>' : st === 'some' ? '<i class="uxi-part" aria-hidden="true">' + dn.d + '/' + dn.n + '</i>' : '') + '<b>' + esc(label) + '</b></span>';
      if (el._h !== html) { el.innerHTML = html; el._h = html; }
      el.setAttribute('aria-label', nameOf(c.id) + (st === 'done' ? ', all checks done' : dn.n ? ', ' + dn.d + ' of ' + dn.n + ' checks done' : '') + '. Open its inspection sheet');
      el.classList.toggle('sel', c.id === sel); el.classList.toggle('done', st === 'done');
      el.style.left = pos.l + 'px'; el.style.top = pos.t + 'px'; el.style.width = w + 'px';
      el.dataset.side = pos.l >= c.x ? 'r' : pos.r <= c.x ? 'l' : pos.t >= c.y ? 'b' : 't';
    });
    Object.keys(chips).forEach(function (id) { if (!keep[id]) { chips[id].remove(); delete chips[id]; } });
    if (layer) layer.dataset.hint = many ? '1' : '';
  }
  // ---------------------------------------------------------------- the inspection sheet
  function trayTop() {
    var top = window.innerHeight;
    ['tray', 'gx-next', 'ro'].forEach(function (id) {
      var e = $(id); if (!e || e.classList.contains('hidden')) return;
      var a = e; while (a && a !== document.body && getComputedStyle(a).position !== 'fixed') a = a.parentElement;
      if (!a || a === document.body) return; var r = a.getBoundingClientRect(); if (r.height && r.top < top && r.top > window.innerHeight * .35) top = r.top;
    });
    return top;
  }
  function mountSheet() {
    if (sheet) return sheet;
    sheet = document.createElement('aside'); sheet.id = 'uxi-sheet'; sheet.className = 'uxi-sheet hidden'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-labelledby', 'uxi-title');
    document.body.appendChild(sheet);
    sheet.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var A = api(); if (!A) return;
      if (b.dataset.act === 'close') { closeSheet(); return; }
      if (b.dataset.act === 'min') { sheet.classList.toggle('min'); b.setAttribute('aria-expanded', sheet.classList.contains('min') ? 'false' : 'true'); placeSheet(); return; }
      if (b.dataset.key) { var k = document.querySelector('#keyseg button[data-c="' + b.dataset.key + '"]'); if (k) k.click(); render(); return; }
      if (b.dataset.tp) { runTest(b.dataset.tp); return; }
      if (b.dataset.pt) { A.probe(sel, b.dataset.pt); lastRun = { pt: b.dataset.pt, ro: window.GDPReadout && window.GDPReadout.last ? window.GDPReadout.last() : null }; sig = ''; render(); var r0 = sheet.querySelector('.uxi-res'); if (r0) r0.focus({ preventScroll: true }); return; }
      if (b.dataset.act === 'meter' || b.dataset.act === 'probe') { var id = sel; closeSheet(); A.tool(b.dataset.act === 'probe' ? 'pprobe' : 'meter'); if (origPick) origPick(id); var p = $('panel-host'); if (p && p.scrollIntoView) p.scrollIntoView({ block: 'nearest', behavior: RM.matches ? 'auto' : 'smooth' }); return; }
      if (b.dataset.act === 'next') { routeStep(1); return; }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheet && !sheet.classList.contains('hidden')) closeSheet(); });
    window.addEventListener('resize', placeSheet);
    return sheet;
  }
  // the bottom of the fixed / sticky bars at the top of the screen (HUD + objective strip)
  function topInset() {
    var y = 1, k;
    for (k = 0; k < 3; k++) {
      var el = document.elementFromPoint(Math.round(window.innerWidth / 2), y), a = el, hit = null;
      while (a && a !== document.body && a !== document.documentElement) { var p = getComputedStyle(a).position; if (p === 'fixed' || p === 'sticky') hit = a; a = a.parentElement; }
      if (!hit) break; var r = hit.getBoundingClientRect(); if (r.bottom <= y || r.height > window.innerHeight * .3) break; y = Math.ceil(r.bottom) + 1;
    }
    return y - 1;
  }
  function wide() { return window.innerWidth >= 1024; }
  // narrow screens: the car stage sits right under the top bars and the sheet takes the room between the car and the tool tray,
  // so the part stays in sight while it is tested; wide screens: a side card (CSS) next to the car
  function placeSheet(scroll) {
    if (!sheet) return; var bottom = trayTop();
    sheet.style.setProperty('--uxi-bottom', Math.max(8, window.innerHeight - bottom + 8) + 'px');
    // wide screens and phone landscape (side card, CSS): no page scroll, the car stays where it is
    if (wide() || (window.matchMedia && matchMedia('(max-width:1023px) and (max-height:500px) and (orientation:landscape)').matches)) { sheet.style.removeProperty('max-height'); return; }
    var st = document.getElementById('car-stage'), v = st && st.querySelector('.cs-view'); if (!v) return;
    if (scroll) { var top = topInset(), r0 = v.getBoundingClientRect(), d = r0.top - top - 6; if (Math.abs(d) > 2) window.scrollBy(0, d); }
    var r = v.getBoundingClientRect(), room = bottom - 8 - Math.max(r.bottom + 6, topInset() + 120);
    sheet.style.maxHeight = Math.max(240, Math.min(room, window.innerHeight * .62)) + 'px';
    if (scroll) keepInSight();
  }
  // if the sheet still covers part of the car (short page or small phone), pan the camera so the part sits in the strip of car
  // that stays visible above the sheet
  function keepInSight() {
    if (!sel || !sheet || sheet.classList.contains('hidden') || wide()) return;
    var v = document.querySelector('#car-stage .cs-view'), cam = CS.view(), p = CS.pointOf(sel); if (!v || !cam || !p) return;
    var r = v.getBoundingClientRect(), top = Math.max(r.top, topInset()), bot = Math.min(r.bottom, sheet.getBoundingClientRect().top - 4);
    if (bot - top < 40 || (p.y > top + 18 && p.y < bot - 18)) return;
    var k = cam.fit * cam.z, dy = p.y - (top + bot) / 2, dx = p.x - (r.left + r.right) / 2;
    CS.live(cam.x + dx / k * 0, cam.y + dy / k, cam.z); CS.settle(); sig = '';
  }
  var lastRun = null;
  function runTest(tp) {
    var A = api(); if (!A) return; var r = A.run(tp); lastRun = { tp: tp, ok: !!r, ro: window.GDPReadout && window.GDPReadout.last ? window.GDPReadout.last() : null };
    sig = ''; render(); buildRail();
    var res = sheet && sheet.querySelector('.uxi-res'); if (res && res.focus) res.focus({ preventScroll: true });
  }
  function curKey() { var b = document.querySelector('#keyseg button.on'); return b ? b.dataset.c : ''; }
  function render() {
    if (!sheet || !sel) return; var A = api(); if (!A) return;
    var info = A.info(sel), tests = A.tests(sel), J = A.job() || {}, done = tests.filter(function (t) { return t.done; }).length, key = curKey();
    var next = tests.filter(function (t) { return !t.done; })[0], pct = tests.length ? Math.round(done / tests.length * 100) : 0;
    var h = '<div class="uxi-h"><div class="uxi-ttl"><small>Inspect</small><b id="uxi-title">' + esc(nameOf(sel)) + '</b><span>' + esc(info ? info.sub : '') + ' · illustrative location</span></div>' +
      '<button type="button" class="uxi-ib" data-act="min" aria-expanded="true" aria-label="Minimize the inspection sheet" title="Minimize"><i class="uxi-minus" aria-hidden="true"></i></button><button type="button" class="uxi-ib" data-act="close" aria-label="Close the inspection sheet" title="Close">✕</button></div>';
    h += '<div class="uxi-prog" role="group" aria-label="Progress"><div class="uxi-bar"><i style="width:' + pct + '%"></i></div><span>' + (tests.length ? done + ' of ' + tests.length + ' checks on this part' : 'No listed checks for this part') + ' · shop ' + (J.hours != null ? (+J.hours).toFixed(1) : '0.0') + ' h of ' + (J.book != null ? (+J.book).toFixed(1) : '?') + ' h book</span></div>';
    h += '<ol class="uxi-steps" aria-label="Steps"><li class="on"><b>1</b>What to check</li><li class="on"><b>2</b>Tool + key</li><li class="on"><b>3</b>Do the test</li><li class="' + (lastRun ? 'on' : '') + '"><b>4</b>Result</li></ol>';
    if (lastRun && (lastRun.pt || tests.some(function (t) { return t.tp === lastRun.tp; }))) {
      var ro = lastRun.ro || {}, t0 = lastRun.pt ? { title: 'Volts to ground' } : tests.filter(function (t) { return t.tp === lastRun.tp; })[0];
      h += '<div class="uxi-res tone-' + esc(ro.tone || 'na') + '" tabindex="-1" role="status" aria-live="polite"><small>4 · Result · ' + esc(t0.title) + '</small><span class="uxi-val"><b>' + esc(ro.value == null || ro.value === '' ? '----' : ro.value) + '</b><i>' + esc(ro.unit || '') + '</i></span>' + (ro.state ? '<em>' + esc(ro.state) + '</em>' : '') + (ro.where ? '<span class="uxi-where">' + esc(ro.where) + '</span>' : '') + '</div>';
    }
    if (tests.length) {
      h += '<div class="uxi-tests">' + tests.map(function (t) {
        var needKey = t.cond && t.cond !== key && !(J.lvl === 'apprentice');
        var tool = /^(V|R|C|G)$/.test(t.kind) ? 'Multimeter · Pulse DV-7' : t.kind === 'I' ? 'Your eyes (inspect)' : t.kind === 'LOAD' ? 'Battery load tester' : t.kind === 'SMOKE' ? 'Smoke machine' : t.kind === 'GAUGE' ? 'Gauge' : t.kind === 'A' ? 'Ammeter' : 'Multimeter';
        var mode = { V: 'DC volts', R: 'Ohms', C: 'Continuity', G: 'Short to ground (ohms)', I: 'Look', A: 'Amps' }[t.kind] || '';
        return '<div class="uxi-t' + (t.done ? ' done' : '') + (next && t.tp === next.tp ? ' next' : '') + '">' +
          '<div class="uxi-tx"><span class="uxi-ic" aria-hidden="true">' + esc(t.icon) + '</span><div><b>' + esc(t.title) + '</b><small>' + esc(t.sub) + '</small>' +
          '<span class="uxi-tags"><span class="uxi-tag">' + esc(tool) + (mode ? ' · ' + esc(mode) : '') + '</span>' + (t.key ? '<span class="uxi-tag k">Key: ' + esc(t.key) + '</span>' : '') + (t.unplug ? '<span class="uxi-tag">unplug ' + esc(t.unplug.join(', ')) + '</span>' : '') + '<span class="uxi-tag">' + (+t.cost).toFixed(1) + ' h</span></span></div></div>' +
          (needKey ? '<button type="button" class="uxi-btn sec" data-key="' + esc(t.cond) + '">Set key: ' + esc(KEYC[t.cond] || t.key) + '</button>' : '') +
          '<button type="button" class="uxi-btn' + (next && t.tp === next.tp ? '' : ' sec') + '" data-tp="' + esc(t.tp) + '">' + (t.done ? 'Test again' : 'Do the test') + '</button></div>';
      }).join('') + '</div>';
    } else {
      h += '<p class="uxi-empty">No listed checks for this part on this build. Check its pins below: each one is a voltage-to-ground test with the multimeter (RED on the pin, BLACK on chassis ground), at the key position you set.</p>';
    }
    var pins = A.pins(sel);
    if (pins.length) {
      h += '<details class="uxi-pins"' + (tests.length ? '' : ' open') + '><summary>Pins · volts to ground (' + pins.length + ')</summary><div class="uxi-pl">' + pins.map(function (p) {
        var hit = lastRun && lastRun.pt === p.pt;
        return '<div class="uxi-pin' + (hit ? ' hit' : '') + '"><span class="uxi-pn">' + esc(p.n) + '</span><div><b>' + esc(p.circuit || p.label) + (p.fn ? ' · ' + esc(p.fn) : '') + '</b><small>' + esc(p.role || p.label) + '</small></div><button type="button" class="uxi-btn sec" data-pt="' + esc(p.pt) + '">Volts to ground</button></div>';
      }).join('') + '</div></details>';
    }
    h += '<div class="uxi-foot"><span>Probe it yourself</span><button type="button" class="uxi-btn sec" data-act="meter">Multimeter</button><button type="button" class="uxi-btn sec" data-act="probe">Circuit Probe</button>' +
      (mode === 'b' ? '<button type="button" class="uxi-btn" data-act="next">Next point →</button>' : '') + '</div>';
    sheet.innerHTML = h; placeSheet();
  }
  function open(id, fromChip) {
    if (mode === 'off' || !id) return;
    if ((id === 'PDC-U' || id === 'PDC-I') && origPick) { origPick(id); return; }
    var A = api(); if (!A || !A.info(id)) { if (origPick) origPick(id); return; }
    // the part is also put on the multimeter as before (CAR-02 pick: part face shown, meter in hand, page kept in place), so the
    // sheet's tests, the part face and "Probe it yourself" all point at the same part; nothing that worked before changes
    if (origPick) try { origPick(id); } catch (e) { /* pick is best effort */ }
    sel = id; lastRun = null; mountSheet(); sheet.classList.remove('hidden', 'min'); document.body.classList.add('uxi-open');
    if (!RM.matches) { sheet.classList.remove('in'); void sheet.offsetWidth; sheet.classList.add('in'); }
    var v = CS.view(); if (!v || v.z < 2.2 || fromChip === 'route') CS.focus(id);
    // after the pick's own hold-in-place (sim.js holdPlace re-checks on the next frame and at 60 ms)
    render(); placeSheet(false); clearTimeout(open.t); open.t = setTimeout(function () { placeSheet(true); }, 110); sig = ''; var t = sheet.querySelector('.uxi-t.next .uxi-btn[data-tp], .uxi-btn[data-tp]'); if (t && fromChip) t.focus({ preventScroll: true });
    if (rail) { var pts = routePts(); railIdx = pts.indexOf(id); buildRail(); }
  }
  function closeSheet() { if (sheet) sheet.classList.add('hidden'); document.body.classList.remove('uxi-open'); sel = null; sig = ''; }
  // ---------------------------------------------------------------- version B: guided route rail
  function zoneOf(id) { var p = CS.spot(id); if (!p) return 9; return p[0] < 352 ? 0 : p[0] < 450 ? 1 : p[0] < 720 ? 2 : 3; }
  var ZN = ['Engine bay', 'Dash', 'Cabin + doors', 'Rear'];
  function routePts() {
    var A = api(); if (!A) return [];
    var ids = CS.picks().filter(function (id) { var t = A.tests(id); return t.length && (railSys === 'ALL' || t.some(function (x) { return x.sys === railSys; })); });
    return ids.sort(function (a, b) { var za = zoneOf(a), zb = zoneOf(b), pa = CS.spot(a), pb = CS.spot(b); return za - zb || pa[1] - pb[1] || pa[0] - pb[0]; });
  }
  function routeStep(d) {
    var pts = routePts(); if (!pts.length) return; var A = api();
    var i = railIdx; for (var k = 0; k < pts.length; k++) { i = (i + d + pts.length) % pts.length; var dn = doneOn(pts[i]); if (dn.d < dn.n || k === pts.length - 1) break; }
    railIdx = i; open(pts[i], 'route');
  }
  function buildRail() {
    var host = $('car-stage'); if (!host) return;
    if (mode !== 'b') { if (rail) { rail.remove(); rail = null; } return; }
    if (!rail || !rail.isConnected) { rail = document.createElement('section'); rail.className = 'uxi-rail'; rail.id = 'uxi-rail'; rail.setAttribute('aria-label', 'Inspection route'); host.parentNode.insertBefore(rail, host.nextSibling);
      rail.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.sys) { railSys = b.dataset.sys; railIdx = -1; buildRail(); return; } if (b.dataset.step) { routeStep(+b.dataset.step); return; } if (b.dataset.part) { var pts = routePts(); railIdx = pts.indexOf(b.dataset.part); open(b.dataset.part, 'route'); } }); }
    var A = api(); if (!A || !A.job()) { rail.innerHTML = ''; return; }
    var pts = routePts(), all = CS.picks().filter(function (id) { return A.tests(id).length; }), sys = {};
    all.forEach(function (id) { A.tests(id).forEach(function (t) { sys[t.sys] = t.sysName; }); });
    var checked = pts.filter(function (id) { return doneOn(id).d > 0; }).length, lastZ = -1;
    var h = '<div class="uxi-rh"><b>Inspection route</b><span>' + checked + ' of ' + pts.length + ' points checked</span><div class="uxi-bar"><i style="width:' + (pts.length ? Math.round(checked / pts.length * 100) : 0) + '%"></i></div>' +
      '<div class="uxi-rnav"><button type="button" class="uxi-btn sec" data-step="-1" aria-label="Previous point">← Prev</button><button type="button" class="uxi-btn" data-step="1">' + (railIdx < 0 ? 'Start the route' : 'Next point') + ' →</button></div></div>';
    h += '<div class="uxi-sys" role="group" aria-label="Filter the route by system">' + ['ALL'].concat(Object.keys(sys)).map(function (s) { return '<button type="button" data-sys="' + esc(s) + '" aria-pressed="' + (s === railSys) + '">' + esc(s === 'ALL' ? 'All systems' : sys[s]) + '</button>'; }).join('') + '</div><ol class="uxi-pts">';
    pts.forEach(function (id, i) {
      var z = zoneOf(id), dn = doneOn(id);
      if (z !== lastZ) { h += '<li class="uxi-zn" aria-hidden="true">' + ZN[z] + '</li>'; lastZ = z; }
      h += '<li><button type="button" data-part="' + esc(id) + '" class="' + (i === railIdx ? 'cur ' : '') + (dn.n && dn.d >= dn.n ? 'done' : dn.d ? 'some' : '') + '" aria-current="' + (i === railIdx ? 'step' : 'false') + '"><i>' + (dn.n && dn.d >= dn.n ? '✓' : i + 1) + '</i><span>' + esc(shortName(id)) + '</span><small>' + dn.d + '/' + dn.n + '</small></button></li>';
    });
    rail.innerHTML = h + '</ol>';
    var cur = rail.querySelector('.uxi-pts .cur'); if (cur && cur.scrollIntoView) { var ol = rail.querySelector('.uxi-pts'); var r1 = ol.getBoundingClientRect(), r2 = cur.getBoundingClientRect(); if (r2.left < r1.left || r2.right > r1.right || r2.top < r1.top || r2.bottom > r1.bottom) { ol.scrollLeft += r2.left - r1.left - 20; ol.scrollTop += r2.top - r1.top - 20; } }
  }
  // ---------------------------------------------------------------- hooks
  var setParts0 = CS.setParts;
  CS.setParts = function (ids, fn) {
    if (fn) origPick = fn;
    var n = setParts0.call(CS, ids, function (id) { if (mode === 'off') { if (origPick) origPick(id); return; } open(id, false); });
    closeSheet(); railIdx = -1; lastRun = null; sig = ''; setTimeout(buildRail, 0); return n;
  };
  window.addEventListener('resize', function () { sig = ''; });
  mode = readMode(); document.body.setAttribute('data-ux', mode);
  founderSwitch(); requestAnimationFrame(frame);
  window.GDPInspect = { mode: function (m) { if (m) setMode(m); return mode; }, open: function (id) { open(id, true); }, close: closeSheet, selected: function () { return sel; }, route: routePts, step: routeStep, chips: function () { return Object.keys(chips); } };
})();
