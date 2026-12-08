/* Gidipea Shop Bay: wiring diagram tools (DIA-01, 2026-12-05).
   What: makes the wiring sheets readable and workable on phone, tablet (with Apple Pencil) and desktop:
     - pinch to zoom (two fingers), one finger pans (the sheet first, then the page), ctrl/trackpad-pinch wheel zooms, double-tap zooms in / back to Fit;
     - when zoomed out, wires draw at a minimum on-screen width and test-point badges grow, so the sheet stays legible;
     - tap a wire: its whole circuit lights up and the info bar shows the circuit id, wire colour code and function,
       read from the car data (gidipea-car.json via the engine); nothing is invented;
     - full-screen mode for the diagram panel;
     - Apple Pencil / pen (Pointer Events, pointerType "pen"): precise taps (small pin hit areas while a pen is in use),
       hover previews the label under the pen tip, and Mark mode draws highlighter strokes on the sheet (Undo / Clear).
       In Mark mode the pen (or a mouse) draws and a finger still pans and pinches, so a resting palm never draws.
   Marks are a study aid kept in memory per sheet for this job; they change nothing in the game or the score.
   Who uses it: sim.js calls GDPDiagram.attach({...}) once, GDPDiagram.decorate(box, sheetKey) after a sheet loads,
   and GDPDiagram.wireTap(box, el) from its tap handler. adaptive.css / sim.css style the classes it sets. */
(function () {
  'use strict';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var cfg = null, wrap = null, sheetBox = null, sheetKey = '', marks = {}, pens = {}, pinch = null, lastTap = null, drawing = null, justDrew = 0, tip = null;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function svgOf(box) { return box && box.querySelector('svg'); }
  function scale() { return cfg.getScale() || 1; }
  function fitScale() { var s = svgOf(sheetBox); if (!s) return 1; return Math.max(0.2, (wrap.clientWidth - 2) / parseFloat(s.getAttribute('width'))); }

  // ---- zoom around a screen point (keeps the point under the fingers / cursor)
  function zoomAt(ns, cx, cy) {
    var s0 = scale(), r = wrap.getBoundingClientRect(), mx = cx - r.left, my = cy - r.top;
    var px = (wrap.scrollLeft + mx) / s0, py = (wrap.scrollTop + my) / s0;
    ns = Math.max(0.2, Math.min(3, ns)); cfg.setScale(ns);
    wrap.scrollLeft = px * ns - mx; wrap.scrollTop = py * ns - my; legible();
  }
  function legible() { if (!sheetBox) return; var s = scale(); sheetBox.classList.toggle('dz-out', s < 0.75); sheetBox.dataset.scale = s.toFixed(2); }

  // ---- wires: tap to light the whole circuit
  function circuitsOf(el) { return (el.getAttribute('data-circuit') || '').split(/\s+/).filter(Boolean); }
  function highlight(box, cid) {
    box = box || sheetBox; if (!box) return 0;
    if (window.GDPWiring) return window.GDPWiring.show(box, cid ? String(cid).split(/\s+/) : [], 'net', cfg && cfg.circuitInfo); // WIRING-TRACE-01: the whole net
    var n = 0; box.querySelectorAll('.wire-hl').forEach(function (x) { x.classList.remove('wire-hl'); });
    if (cid) box.querySelectorAll('path[data-circuit]:not(.wire-hit), line[data-circuit]').forEach(function (p) { if (circuitsOf(p).indexOf(cid) >= 0) { p.classList.add('wire-hl'); n++; } });
    box.classList.toggle('has-hl', !!cid && n > 0); box.dataset.hl = cid || '';
    var bar = box === sheetBox ? $('dz-info') : box.parentNode && box.parentNode.querySelector('.dz-info');
    if (bar) {
      if (!cid) { bar.classList.add('hidden'); bar.innerHTML = ''; }
      else {
        var c = cfg.circuitInfo ? cfg.circuitInfo(cid) : null;
        bar.innerHTML = '<span class="dz-c">' + esc(cid) + '</span>' + (c && c.color ? '<span class="dz-col">' + esc(c.color) + '</span>' : '') +
          '<span class="dz-fn">' + esc(c && c.fn ? c.fn : 'Circuit on this sheet') + '</span><span class="dz-n">' + n + ' segment' + (n === 1 ? '' : 's') + ' lit</span>' +
          '<button type="button" class="dz-x" aria-label="Clear the highlighted circuit">Clear</button>';
        bar.classList.remove('hidden');
        bar.querySelector('.dz-x').addEventListener('click', function () { highlight(box, null); });
      }
    }
    return n;
  }
  function wireTap(box, el) {
    var w = el && el.closest && el.closest('[data-circuit]'); if (!w) return false;
    var cid = circuitsOf(w)[0]; if (!cid) return false;
    if (window.GDPWiring) { window.GDPWiring.tap(box, circuitsOf(w), cfg && cfg.circuitInfo); return true; } // WIRING-TRACE-01: net -> full path -> off
    highlight(box, box.dataset.hl === cid ? null : cid); return true;
  }

  // ---- after a sheet loads: fat invisible hit lines under every wire, pen marks for this sheet, legibility class
  function decorate(box, key) {
    var svg = svgOf(box); if (!svg) return;
    if (window.GDPWiring) window.GDPWiring.annotate(box); // WIRING-TRACE-01: tag junction risers / ground symbols / inline chevrons first
    svg.querySelectorAll('path[data-circuit], line[data-circuit]').forEach(function (p) {
      if (p.classList.contains('wire-hit')) return;
      var h = p.cloneNode(false); h.setAttribute('class', 'wire-hit'); h.setAttribute('stroke', 'transparent'); h.setAttribute('stroke-width', '14'); h.setAttribute('fill', 'none'); h.removeAttribute('stroke-dasharray');
      p.parentNode.insertBefore(h, p);
    });
    if (box === sheetBox) { sheetKey = key || ''; redrawMarks(); legible(); highlight(box, null); }
    else highlight(box, null);
    if (window.GDPWiring) window.GDPWiring.keys(box, cfg && cfg.circuitInfo); // WIRING-TRACE-01: one tab stop per circuit
  }

  // ---- pen marks
  function layer() { var svg = svgOf(sheetBox); if (!svg) return null; var g = svg.querySelector('g.pen-layer'); if (!g) { g = document.createElementNS(SVGNS, 'g'); g.setAttribute('class', 'pen-layer'); svg.appendChild(g); } return g; }
  function toSvg(e) { var svg = svgOf(sheetBox), m = svg && svg.getScreenCTM(); if (!m) return null; var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; p = p.matrixTransform(m.inverse()); return [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]; }
  function redrawMarks() {
    var g = layer(); if (!g) return; g.innerHTML = '';
    (marks[sheetKey] || []).forEach(function (pts) { var pl = document.createElementNS(SVGNS, 'polyline'); pl.setAttribute('points', pts.map(function (p) { return p.join(','); }).join(' ')); pl.setAttribute('class', 'pen-mark'); g.appendChild(pl); });
    syncPenUi();
  }
  function syncPenUi() {
    var n = (marks[sheetKey] || []).length, u = $('z-undo'), c = $('z-clear'), on = wrap && wrap.classList.contains('trace-on');
    if (u) { u.classList.toggle('hidden', !on && !n); u.disabled = !n; }
    if (c) { c.classList.toggle('hidden', !on && !n); c.disabled = !n; }
  }
  function setTrace(on) {
    if (!wrap) return; wrap.classList.toggle('trace-on', !!on);
    var b = $('z-pen'); if (b) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('on', !!on); }
    syncPenUi();
  }

  // ---- pointer handling on the sheet
  function onDown(e) {
    if (e.pointerType === 'pen') document.body.classList.add('pen-input'); else if (e.pointerType === 'touch' || e.pointerType === 'mouse') document.body.classList.remove('pen-input');
    if (e.pointerType === 'touch') {
      pens[e.pointerId] = { x: e.clientX, y: e.clientY, sx: wrap.scrollLeft, sy: wrap.scrollTop, x0: e.clientX, y0: e.clientY };
      var ids = Object.keys(pens);
      if (ids.length === 2) { var a = pens[ids[0]], b = pens[ids[1]]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: scale() }; }
      return;
    }
    if (wrap.classList.contains('trace-on') && (e.pointerType === 'pen' || e.pointerType === 'mouse') && e.button === 0) {
      var p = toSvg(e); if (!p) return; e.preventDefault();
      var g = layer(), pl = document.createElementNS(SVGNS, 'polyline'); pl.setAttribute('class', 'pen-mark live'); pl.setAttribute('points', p.join(',')); g.appendChild(pl);
      drawing = { id: e.pointerId, pts: [p], el: pl };
      try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
    }
  }
  function onMove(e) {
    if (e.pointerType === 'touch' && pens[e.pointerId]) {
      var t = pens[e.pointerId]; t.x = e.clientX; t.y = e.clientY;
      var ids = Object.keys(pens);
      if (ids.length === 2 && pinch) { var a = pens[ids[0]], b = pens[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y); zoomAt(pinch.s * d / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2); e.preventDefault(); }
      else if (ids.length === 1 && !pinch) {
        // one finger pans the sheet (the sheet sets touch-action:none so pinch is ours); what the sheet cannot take scrolls the page
        var dx = (t.px == null ? t.x0 : t.px) - t.x, dy = (t.py == null ? t.y0 : t.py) - t.y; t.px = t.x; t.py = t.y;
        var l0 = wrap.scrollLeft, t0 = wrap.scrollTop; wrap.scrollLeft += dx; wrap.scrollTop += dy;
        var ry = dy - (wrap.scrollTop - t0); if (Math.abs(ry) > 0.5 && !document.body.classList.contains('dia-full-open') && !document.body.classList.contains('sf-wiring')) window.scrollBy(0, ry); // SECTION-FOCUS-01: no page chaining when the sheet is the whole view
        e.preventDefault();
      }
      return;
    }
    if (drawing && e.pointerId === drawing.id) {
      var p = toSvg(e); if (!p) return; var l = drawing.pts[drawing.pts.length - 1];
      if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) < 2) return;
      drawing.pts.push(p); drawing.el.setAttribute('points', drawing.pts.map(function (q) { return q.join(','); }).join(' ')); e.preventDefault(); return;
    }
    if (e.pointerType === 'pen' || e.pointerType === 'mouse') hover(e);
  }
  function onUp(e) {
    if (e.pointerType === 'touch') {
      var t = pens[e.pointerId]; delete pens[e.pointerId]; if (Object.keys(pens).length < 2) pinch = null;
      if (t && e.type === 'pointerup' && Math.abs(t.x - t.x0) < 12 && Math.abs(t.y - t.y0) < 12) dbl(e);
      return;
    }
    if (drawing && e.pointerId === drawing.id) {
      drawing.el.classList.remove('live');
      if (drawing.pts.length > 1) { (marks[sheetKey] = marks[sheetKey] || []).push(drawing.pts); justDrew = Date.now(); }
      else drawing.el.remove();
      drawing = null; syncPenUi(); return;
    }
    if (e.pointerType === 'pen' && e.type === 'pointerup') dbl(e);
  }
  // double-tap (finger or pen) zooms in 2x at the spot, or back to Fit when already zoomed in. Not on a test point / pin / part (those measure).
  function dbl(e) {
    var now = Date.now(), hit = e.target && e.target.closest && e.target.closest('[data-tp],[data-pin],.part-hit,.wire-hit'); // WIRING-TRACE-01: a 2nd tap on a wire = full path, not zoom
    if (hit) { lastTap = null; return; }
    if (lastTap && now - lastTap.t < 320 && Math.abs(e.clientX - lastTap.x) < 28 && Math.abs(e.clientY - lastTap.y) < 28) { lastTap = null; toggleZoom(e.clientX, e.clientY); return; }
    lastTap = { t: now, x: e.clientX, y: e.clientY };
  }
  function toggleZoom(x, y) { if (window.GDPWiring) window.GDPWiring.cancelClear(); var f = fitScale(), s = scale(); if (s < f * 1.6) zoomAt(Math.min(3, Math.max(f * 2.2, 0.9)), x, y); else { cfg.fit(); legible(); } }
  function hover(e) {
    if (!tip) return;
    var el = e.target && e.target.closest && e.target.closest('[data-tp],[data-pin],g[data-connector],g[data-fuse],[data-circuit]');
    var txt = el && cfg.label ? cfg.label(el) : '';
    if (!txt) { tip.classList.add('hidden'); return; }
    var r = wrap.getBoundingClientRect(); tip.textContent = txt; tip.classList.remove('hidden');
    tip.style.left = Math.min(r.width - 12, Math.max(12, e.clientX - r.left)) + 'px'; tip.style.top = Math.max(4, e.clientY - r.top + wrap.offsetTop - 40) + 'px';
  }

  function full(on) {
    var p = $('p-diagram'); if (!p) return; on = on == null ? !p.classList.contains('dia-full') : on;
    p.classList.toggle('dia-full', on); document.body.classList.toggle('dia-full-open', on);
    var b = $('z-full'); if (b) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.textContent = on ? 'Exit full screen' : 'Full screen'; }
    setTimeout(function () { cfg.fit(); legible(); }, 30);
  }

  function attach(o) {
    cfg = o; wrap = o.wrap; sheetBox = o.sheet; if (!wrap || !sheetBox) return;
    tip = document.createElement('span'); tip.className = 'dz-tip hidden'; tip.id = 'dz-tip'; tip.setAttribute('aria-hidden', 'true'); wrap.parentNode.insertBefore(tip, wrap);
    wrap.addEventListener('pointerdown', onDown);
    wrap.addEventListener('pointermove', onMove, { passive: false });
    wrap.addEventListener('pointerup', onUp); wrap.addEventListener('pointercancel', onUp);
    wrap.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch' && tip) tip.classList.add('hidden'); });
    wrap.addEventListener('click', function (e) { if (Date.now() - justDrew < 400) { e.stopPropagation(); e.preventDefault(); } }, true); // a pen stroke is not a tap
    wrap.addEventListener('dblclick', function (e) { if (e.target.closest('[data-tp],[data-pin],.part-hit')) return; e.preventDefault(); if (e.target.closest('.wire-hit')) return; toggleZoom(e.clientX, e.clientY); });
    wrap.addEventListener('wheel', function (e) { if (!e.ctrlKey) return; e.preventDefault(); zoomAt(scale() * Math.exp(-e.deltaY / 300), e.clientX, e.clientY); }, { passive: false });
    // iPadOS Safari: Apple Pencil arrives as touches with touchType "stylus"; in Mark mode keep them from scrolling the sheet
    wrap.addEventListener('touchstart', function (e) { if (!wrap.classList.contains('trace-on')) return; for (var i = 0; i < e.touches.length; i++) if (e.touches[i].touchType === 'stylus') { e.preventDefault(); return; } }, { passive: false });
    var on = function (id, fn) { var b = $(id); if (b) b.addEventListener('click', fn); };
    on('z-full', function () { full(); });
    on('z-pen', function () { setTrace(!wrap.classList.contains('trace-on')); });
    on('z-undo', function () { var m = marks[sheetKey]; if (m && m.length) { m.pop(); redrawMarks(); } });
    on('z-clear', function () { marks[sheetKey] = []; redrawMarks(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('p-diagram') && $('p-diagram').classList.contains('dia-full')) full(false); });
    syncPenUi();
  }
  window.GDPDiagram = { attach: attach, decorate: decorate, highlight: highlight, wireTap: wireTap, zoomAt: zoomAt, legible: legible, full: full, setTrace: setTrace,
    marks: function () { return (marks[sheetKey] || []).length; }, toggleZoom: toggleZoom };
})();
