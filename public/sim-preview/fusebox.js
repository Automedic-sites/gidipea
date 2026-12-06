/* Gidipea Shop Bay: interactive fuse boxes (FUS-01, 2026-12-05).
   What: the under-hood box (PDC-U) and the interior panel (PDC-I), drawn from the car data (fuses[].box, rating_a,
   description, supply; relays[].box). Lid legend, mini fuses coloured by rating with two top test points each, relays,
   pull-and-inspect with a visible intact / broken link, and a test light.
   Who uses it: sim.js opens it (GDPFuseBox.open) from the Multimeter and Circuit Probe boards and passes callbacks.
   Every reading and every intact / blown verdict comes from the fault engine through those callbacks; this file only draws.
   Layout is deterministic (fuses sorted by id) so screenshots are stable. Motion honours prefers-reduced-motion. */
(function () {
  'use strict';
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var BOXES = [{ id: 'PDC-U', name: 'Under hood', sub: 'Power distribution centre, engine bay' }, { id: 'PDC-I', name: 'Interior', sub: 'Fuse panel under the dash' }];
  var cfg = null, state = { box: 'PDC-U', mode: 'meter' };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function byId(a, b) { var na = a.id.replace(/\D/g, ''), nb = b.id.replace(/\D/g, ''); return a.id.replace(/\d/g, '') === b.id.replace(/\d/g, '') ? (+na) - (+nb) : a.id < b.id ? -1 : 1; }
  function fuses(box) { return Object.keys(cfg.cm.fuseById).map(function (k) { return cfg.cm.fuseById[k]; }).filter(function (f) { return f.box === box; }).sort(byId); }
  function relays(box) { return Object.keys(cfg.cm.relayById).map(function (k) { return cfg.cm.relayById[k]; }).filter(function (r) { return r.box === box; }).sort(byId); }
  function col(a) { return cfg.colors[a] || '#C9A77A'; }
  function dark(a) { return [20, 25, 5, 3, 2].indexOf(a) >= 0; }
  // a blade fuse drawn big for the inspect view: element intact, broken, or unknown
  function bigFuse(f, verdict) {
    var c = col(f.rating_a), link = verdict === 'blown'
      ? '<path d="M44 60 Q50 50 56 55" class="lk br"/><path d="M68 57 Q74 64 80 60" class="lk br"/><circle cx="62" cy="56" r="8" class="scorch"/>'
      : verdict === 'ok' ? '<path d="M44 60 Q52 46 62 56 T80 60" class="lk"/>' : '<text x="62" y="62" class="unk">?</text>';
    return '<svg class="fb-big" viewBox="0 0 124 150" role="img" aria-label="Fuse ' + esc(f.id) + ' ' + f.rating_a + ' A, element ' + (verdict === 'blown' ? 'broken (blown)' : verdict === 'ok' ? 'intact' : 'not known') + '">' +
      '<rect x="18" y="20" width="88" height="70" rx="12" fill="' + c + '" opacity=".55" stroke="#16181B" stroke-width="3"/>' +
      '<rect x="30" y="34" width="64" height="40" rx="6" fill="#FFFDF9" opacity=".6"/>' + link +
      '<text x="62" y="34" class="amp' + (dark(f.rating_a) ? ' dk' : '') + '">' + f.rating_a + '</text>' +
      '<rect x="30" y="90" width="20" height="48" rx="3" class="blade"/><rect x="74" y="90" width="20" height="48" rx="3" class="blade"/></svg>';
  }
  function fuseCell(f) {
    var c = col(f.rating_a);
    return '<div class="fb-cell" data-fuse="' + esc(f.id) + '" style="--fc:' + c + '">' +
      '<div class="fb-tps"><button type="button" class="fb-tp" data-pt="' + esc(f.id) + ':in" aria-label="Fuse ' + esc(f.id) + ' input side test point"><i></i></button>' +
      '<button type="button" class="fb-tp" data-pt="' + esc(f.id) + ':out" aria-label="Fuse ' + esc(f.id) + ' load side test point"><i></i></button></div>' +
      '<button type="button" class="fb-body' + (dark(f.rating_a) ? ' dk' : '') + '" data-pull="' + esc(f.id) + '" aria-label="Fuse ' + esc(f.id) + ', ' + f.rating_a + ' A, ' + esc(f.description) + '. Pull and inspect">' +
      '<b>' + f.rating_a + '</b><span class="win"><i></i></span></button>' +
      '<span class="fb-id">' + esc(f.id) + '</span></div>';
  }
  function relayCell(r) {
    return '<div class="fb-cell relay" data-relay="' + esc(r.id) + '"><button type="button" class="fb-relay" data-bench="' + esc(r.id) + '" aria-label="Relay ' + esc(r.id) + ' ' + esc(r.name || '') + ', ' + esc(r.description) + '. Bench test"><b>' + esc(r.id) + '</b><small>' + esc(r.name || '') + '</small><span class="pins">30 87 85 86</span></button></div>';
  }
  function legend(box) {
    var rows = fuses(box).map(function (f) { return '<tr><td><span class="sw" style="background:' + col(f.rating_a) + '"></span>' + esc(f.id) + '</td><td>' + f.rating_a + ' A</td><td>' + esc(f.supply) + '</td><td>' + esc(f.description) + '</td></tr>'; })
      .concat(relays(box).map(function (r) { return '<tr><td><span class="sw rl"></span>' + esc(r.id) + '</td><td>relay</td><td></td><td>' + esc(r.description) + '</td></tr>'; }));
    return '<details class="fb-lid"><summary>Lid diagram: what each fuse feeds (' + rows.length + ')</summary><table><thead><tr><th>Slot</th><th>Rating</th><th>Supply</th><th>Feeds</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>' +
      '<p class="fb-small">BATT fuses are live all the time; IGN-RUN fuses are live only with the key on. Fuse ratings on this training car are design choices sized to the load (car data note), not a maker\'s chart. Colours follow the usual blade-fuse colour code by rating.</p></details>';
  }
  function render() {
    var b = state.box, box = BOXES.filter(function (x) { return x.id === b; })[0];
    $('fbx-tabs').innerHTML = BOXES.map(function (x) { return '<button type="button" class="chip' + (x.id === b ? ' on' : '') + '" data-box="' + x.id + '" aria-pressed="' + (x.id === b) + '">' + x.name + ' · ' + x.id + '</button>'; }).join('');
    $('fbx-modes').innerHTML = [['meter', 'Meter (RED lead)'], ['light', 'Test light'], ['pprobe', 'Circuit Probe tip']].map(function (m) { return '<button type="button" data-mode="' + m[0] + '" role="radio" aria-checked="' + (state.mode === m[0]) + '" class="' + (state.mode === m[0] ? 'on' : '') + '">' + m[1] + '</button>'; }).join('');
    var fs = fuses(b), rs = relays(b);
    $('fbx-box').innerHTML = '<div class="fb-boxhead"><b>' + esc(box.name) + ' fuse box · ' + esc(box.id) + '</b><small>' + esc(box.sub) + ' · ' + fs.length + ' fuses' + (rs.length ? ', ' + rs.length + ' relays' : '') + '</small></div>' +
      '<div class="fb-grid">' + fs.map(fuseCell).join('') + rs.map(relayCell).join('') + '</div>' + legend(b);
    $('fbx-help').textContent = state.mode === 'meter' ? 'Tap a test point on top of a fuse: RED lead there, BLACK on chassis ground. Both sides live = fuse good. One side live, one dead = fuse open.' :
      state.mode === 'light' ? 'Test light clipped to chassis ground: tap a test point. It lights where the engine reads at least 1 V (game design threshold).' :
        'Circuit Probe tip on a fuse test point: the display reads the voltage, red LED = live.';
    if (cfg.marks) markPoints();
  }
  function markPoints() {
    document.querySelectorAll('#fbx .fb-tp').forEach(function (b) { var m = cfg.marks()[b.dataset.pt]; b.classList.toggle('live', m === 'live'); b.classList.toggle('dead', m === 'dead'); });
  }
  function read(html, lit) {
    $('fbx-read').innerHTML = html; var l = $('fbx-lamp'); l.classList.toggle('on', !!lit); l.classList.toggle('hidden', state.mode !== 'light');
    if (!RM.matches) { var r = $('fbx-read'); r.classList.remove('flash'); void r.offsetWidth; r.classList.add('flash'); }
  }
  function inspect(id) {
    var f = cfg.cm.fuseById[id]; if (!f) return;
    var cell = document.querySelector('#fbx [data-fuse="' + id + '"]'), done = function () {
      var res = cfg.onPull(id); if (!res) return;
      $('fbx-insp').innerHTML = '<div class="fb-insp-card" role="group" aria-label="Fuse ' + esc(id) + ' pulled">' + bigFuse(f, res.verdict) +
        '<div class="fb-insp-tx"><b>Fuse ' + esc(id) + ' · ' + f.rating_a + ' A</b><span class="v ' + res.verdict + '">' + (res.verdict === 'blown' ? 'Element broken: this fuse is blown' : res.verdict === 'ok' ? 'Element intact' : 'Could not tell') + '</span>' +
        '<small>' + esc(res.txt) + '</small><small>' + esc(f.description) + ' · ' + esc(f.supply) + '</small>' +
        '<div class="fb-insp-btns"><button type="button" class="btn ghost" id="fbx-reinstall">Put it back</button><button type="button" class="btn primary" id="fbx-replace" data-fuse="' + esc(id) + '">Replace fuse…</button></div>' +
        '<small class="fb-small">' + (res.verdict === 'blown' ? 'A blown fuse is the victim, not the cause. If its circuit is shorted to ground, a new one blows again.' : 'Pulling a fuse to look is a read-only check here: it goes back in when you close this.') + '</small></div></div>';
      $('fbx-insp').classList.remove('hidden'); var rb = $('fbx-reinstall'); if (rb) rb.focus();
      if (cell) cell.classList.remove('pulling');
    };
    if (cell && !RM.matches) { cell.classList.add('pulling'); setTimeout(done, 400); } else done();
  }
  function open(o) {
    cfg = o; state.mode = o.mode || state.mode;
    if (o.box) state.box = o.box;
    var ov = $('fbx'); ov.classList.remove('hidden'); $('fbx-insp').classList.add('hidden');
    render(); read('No reading yet.', false); $('fbx-close').focus();
  }
  function close() { $('fbx').classList.add('hidden'); $('fbx-insp').classList.add('hidden'); if (cfg && cfg.onClose) cfg.onClose(); }
  function wire() {
    var ov = $('fbx'); if (!ov || ov.dataset.wired) return; ov.dataset.wired = '1';
    ov.addEventListener('click', function (e) {
      var t = e.target, x;
      if (t.closest('#fbx-close') || t === ov) { close(); return; }
      if ((x = t.closest('[data-box]'))) { state.box = x.dataset.box; render(); if (cfg.onBox) cfg.onBox(state.box); return; }
      if ((x = t.closest('[data-mode]'))) { state.mode = x.dataset.mode; render(); read('Mode: ' + esc(x.textContent) + '.', false); return; }
      if ((x = t.closest('.fb-tp'))) { var res = cfg.onPoint(x.dataset.pt, state.mode); if (res) read(res.html, res.lit); markPoints(); return; }
      if ((x = t.closest('[data-pull]'))) { inspect(x.dataset.pull); return; }
      if ((x = t.closest('[data-bench]'))) { var rr = cfg.onRelay(x.dataset.bench); if (rr) read(rr.html, false); return; }
      if (t.closest('#fbx-reinstall')) { $('fbx-insp').classList.add('hidden'); read('Fuse put back in its slot.', false); return; }
      if ((x = t.closest('#fbx-replace'))) { close(); cfg.onReplace(x.dataset.fuse); return; }
    });
  }
  window.GDPFuseBox = { open: function (o) { wire(); open(o); }, close: close, isOpen: function () { var o = $('fbx'); return !!o && !o.classList.contains('hidden'); }, render: function () { if (cfg) render(); }, bigFuse: bigFuse };
})();
