/* Gidipea Shop Bay: the car view owns its gestures (TOUCH-PAN-01, 2026-12-06).
   Why: founder on iPad Safari could not drag the car to reach a part (e.g. the alternator): a one-finger drag scrolled the whole
   page instead, even in Clear view. Now, inside the car view only:
     - one finger (or a mouse) drags the car; two fingers pinch-zoom around the pinch centre (and pan while pinching);
     - double-tap / double-click on an empty spot zooms in 2.5x there, or back to the whole car when already zoomed in;
     - a tap that moved less than 8 px is still a tap, so hotspot picks (car-stage.js) work exactly as before, at any zoom;
     - ctrl + wheel or a trackpad pinch zooms; a plain wheel zooms too, except a wheel-down on the whole car, which scrolls the page;
     - the pan is clamped (car-stage.js live()), so the car can never be lost; a 46 px "recenter / fit" button sits on the stage;
     - iOS Safari: touch-action none on the stage, touchmove preventDefault (passive: false) and gesturestart blocked, so the page
       neither scrolls, bounces nor zooms while a finger is on the car. Everywhere else the page scrolls as normal, and on touch
       screens the stage leaves room above / below (max height) plus a grip strip under the car that always scrolls the page.
   The camera is moved live (transform) during the gesture and committed crisp when it ends, so CAR-CLARITY-01's sharp redraw and
   HD <-> vector swap still happen. No momentum (kept simple on purpose).
   Wiring diagram: diagram-tools.js already pans / pinches the sheet; this file adds the same mouse drag-to-pan, blocks iOS
   gesturestart / page bounce on the sheet, and keeps the sheet's Fit (recenter) button at 46 px (CSS).
   ZOOM-FIX-01 (2026-12-08): a finger on the car halts a running camera move first (no tap-to-focus vs pinch fight), double-tap is
   timed from input timestamps, a pen double-tap zooms once (not in then out), and the Shop Bay page has no Safari double-tap zoom.
   Who uses it: loaded by sim-preview/index.html after car-clarity.js. window.GDPTouchPan for tests. Styles: touch-pan.css. */
(function () {
  'use strict';
  var TAP = 8, DBL = 320, st = null, pts = {}, lastTap = null, bound = false, lastPtr = 'mouse';
  function $(id) { return document.getElementById(id); }
  function CS() { return window.GDPCarStage; }
  function view() { var h = $('car-stage'); return h && h.querySelector('.cs-view'); }
  function n() { return Object.keys(pts).length; }
  // ZOOM-FIX-01: when the finger actually touched / lifted (input time), not when a busy page got round to the handler
  function ts(e) { var t = e && e.timeStamp, now = performance.now(); return t > 0 && t <= now + 50 ? t : now; }
  function mid() { var k = Object.keys(pts), a = pts[k[0]], b = pts[k[1]]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; }
  // the car point under screen point (sx, sy) stays there at zoom z
  function centreFor(P, sx, sy, z) {
    var v = view(), r = v.getBoundingClientRect(), f = CS().view().fit;
    return [P[0] - (sx - r.left - r.width / 2) / (f * z), P[1] - (sy - r.top - r.height / 2) / (f * z)];
  }
  function zoomAt(z, sx, sy) {
    var c = CS(), vw = c && c.view(); if (!vw) return;
    var P = c.toCar(sx, sy); if (!P) return; z = Math.max(1, Math.min(vw.zmax, z));
    var k = centreFor(P, sx, sy, z); c.live(k[0], k[1], z); c.settle(); sync();
  }
  function fit() { var c = CS(); if (c) c.overview(); sync(); }
  function sync() {
    var h = $('car-stage'), b = $('tp-fit'), c = CS(), v = c && c.view(); if (!h || !b || !v) return;
    var off = v.z > 1.02; b.classList.toggle('tp-on', off); b.setAttribute('aria-hidden', off ? 'false' : 'true'); b.tabIndex = off ? 0 : -1;
  }

  // ---- pointer gestures (capture phase on the stage host, so a drag / pinch never reaches car-stage.js's tap-to-pick)
  function down(e) {
    if (!e.target.closest || !e.target.closest('.cs-view') || e.target.closest('#tp-fit')) return;
    lastPtr = e.pointerType;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // ZOOM-FIX-01: a finger on the car stops any camera move where it is on screen, so the gesture starts from what you see
    var c = CS(); if (c && c.halt) c.halt(); var v = c && c.view(); if (!v) return;
    // UX-INSPECT-02: a press on a labelled part chip still pans when it moves, but is not captured, so a tap clicks the chip
    var chip = !!e.target.closest('.uxi-chip');
    pts[e.pointerId] = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.pointerType, chip: chip, d: ts(e) };
    if (!chip) try { view().setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
    if (n() === 1) st = { mode: 'tap', x0: e.clientX, y0: e.clientY, c0: [v.x, v.y], z0: v.z };
    else if (n() === 2) { var m = mid(); st = { mode: 'pinch', z0: v.z, d0: m.d, P: c.toCar(m.x, m.y) }; }
  }
  function move(e) {
    var p = pts[e.pointerId]; if (!p || !st) return; p.x = e.clientX; p.y = e.clientY;
    var c = CS(), v = c.view(); if (!v) return;
    if (st.mode === 'pinch' && n() >= 2) {
      var m = mid(), z = Math.max(1, Math.min(v.zmax, st.z0 * m.d / st.d0)), k = centreFor(st.P, m.x, m.y, z);
      c.live(k[0], k[1], z); e.preventDefault(); return;
    }
    if (n() !== 1) return;
    var dx = e.clientX - st.x0, dy = e.clientY - st.y0;
    if (st.mode === 'tap' && Math.abs(dx) + Math.abs(dy) > TAP) { st.mode = 'drag'; var h = $('car-stage'); if (h) h.classList.add('tp-drag'); }
    if (st.mode === 'drag') { var f = v.fit * st.z0; c.live(st.c0[0] - dx / f, st.c0[1] - dy / f, st.z0); e.preventDefault(); }
  }
  function up(e) {
    var p = pts[e.pointerId]; if (!p) return; delete pts[e.pointerId];
    var mode = st ? st.mode : 'tap';
    if (mode === 'drag' || mode === 'pinch') {
      // a drag / pinch is not a tap: keep it from car-stage.js's pick handler
      e.stopPropagation(); e.preventDefault();
      if (n() === 0) { CS().settle(); st = null; var h = $('car-stage'); if (h) h.classList.remove('tp-drag'); sync(); lastTap = null; }
      else if (n() === 1) { var k = Object.keys(pts)[0], q = pts[k], v = CS().view(); st = { mode: 'drag', x0: q.x, y0: q.y, c0: [v.x, v.y], z0: v.z }; }
      return;
    }
    st = null; if (e.type !== 'pointerup') return;
    if (p.chip) { e.stopPropagation(); lastTap = null; return; } // UX-INSPECT-02: the chip's own click opens its sheet
    // a real tap: car-stage.js picks a part under it; on an empty spot, a second quick tap zooms
    // ZOOM-FIX-01: double-tap = the second touch-down within DBL ms of the first lift (input times), so a busy page never
    // turns a double-tap into two single taps
    var c = CS(), hit = c && c.nearest(e.clientX, e.clientY);
    if (hit) { lastTap = null; setTimeout(sync, 0); return; }
    if (p.t !== 'mouse' && lastTap && p.d - lastTap.t < DBL && p.d >= lastTap.t && Math.abs(e.clientX - lastTap.x) < 30 && Math.abs(e.clientY - lastTap.y) < 30) {
      lastTap = null; e.stopPropagation(); dbl(e.clientX, e.clientY); return;
    }
    lastTap = { t: ts(e), x: e.clientX, y: e.clientY }; setTimeout(sync, 0);
  }
  function dbl(x, y) { if (CS().halt) CS().halt(); var v = CS().view(); if (!v) return; if (v.z < 1.6) zoomAt(Math.max(2.5, v.z * 2), x, y); else fit(); }
  function wheel(e) {
    if (!e.target.closest || !e.target.closest('.cs-view')) return;
    if (CS() && CS().halt) CS().halt(); var v = CS() && CS().view(); if (!v) return;
    if (!e.ctrlKey && e.deltaY > 0 && v.z <= 1.001) return; // whole car + wheel down: let the page scroll
    e.preventDefault();
    var k = Math.exp(-e.deltaY / (e.ctrlKey ? 120 : 400));
    var c = CS(), P = c.toCar(e.clientX, e.clientY), z = Math.max(1, Math.min(v.zmax, v.z * k)), q = centreFor(P, e.clientX, e.clientY, z);
    c.live(q[0], q[1], z); clearTimeout(wheel.t); wheel.t = setTimeout(function () { c.settle(); sync(); }, 140);
  }

  function bind() {
    var h = $('car-stage'), vw = view(); if (!h || !vw || bound) return !!bound;
    bound = true;
    h.addEventListener('pointerdown', down, true);
    h.addEventListener('pointermove', move, { capture: true, passive: false });
    h.addEventListener('pointerup', up, true); h.addEventListener('pointercancel', up, true);
    h.addEventListener('wheel', wheel, { passive: false });
    h.addEventListener('dblclick', function (e) { if (lastPtr !== 'mouse') return; /* a finger / pen double-tap is handled in up() (browsers also fire dblclick for it; ZOOM-FIX-01: a pen used to zoom twice, in then straight back out) */ if (!e.target.closest('.cs-view') || e.target.closest('#tp-fit')) return; if (CS().nearest(e.clientX, e.clientY)) return; e.preventDefault(); dbl(e.clientX, e.clientY); });
    // iOS Safari: no page scroll / bounce / zoom while a finger is on the car
    vw.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
    vw.addEventListener('touchstart', function (e) { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) { vw.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false }); });
    // ZOOM-FIX-01: a pinch with one finger on the car and one beside it is the car's pinch: Safari must not zoom the page too
    ['gesturestart', 'gesturechange'].forEach(function (t) { document.addEventListener(t, function (e) { if (n()) e.preventDefault(); }, { passive: false }); });
    document.addEventListener('touchmove', function (e) { if (n() && e.touches.length > 1) e.preventDefault(); }, { passive: false });
    // recenter / fit (46 px, over the car, shown once the camera is zoomed or panned)
    var b = document.createElement('button'); b.type = 'button'; b.id = 'tp-fit'; b.className = 'tp-fit';
    b.setAttribute('aria-label', 'Recenter: fit the whole car'); b.title = 'Recenter: fit the whole car';
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/></svg>';
    ['pointerdown', 'pointerup'].forEach(function (t) { b.addEventListener(t, function (e) { e.stopPropagation(); }); });
    b.addEventListener('click', function (e) { e.stopPropagation(); fit(); });
    vw.appendChild(b);
    // phones / tablets: a grip strip under the car that always scrolls the page (the car itself keeps the finger)
    var bar = h.querySelector('.cs-bar');
    if (bar && !h.querySelector('.tp-grip')) { var g = document.createElement('div'); g.className = 'tp-grip'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = '<i></i><span>Drag here to scroll the page</span>'; h.insertBefore(g, bar); }
    var all = h.querySelector('#cs-all'); if (all) all.addEventListener('click', function () { setTimeout(sync, 0); });
    sync(); return true;
  }

  // ---- wiring diagram: the same mouse drag-to-pan, and no iOS page zoom / bounce on the sheet
  var dBound = false;
  function bindDiagram() {
    var w = $('sheet-wrap'); if (!w || dBound) return; dBound = true;
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) { w.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false }); });
    w.addEventListener('touchmove', function (e) { if (e.touches.length > 1 || document.body.classList.contains('sf-wiring')) e.preventDefault(); }, { passive: false });
    var md = null;
    w.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || w.classList.contains('trace-on')) return;
      md = { x: e.clientX, y: e.clientY, sl: w.scrollLeft, st: w.scrollTop, on: false };
    });
    window.addEventListener('pointermove', function (e) {
      if (!md || e.pointerType !== 'mouse') return; var dx = e.clientX - md.x, dy = e.clientY - md.y;
      if (!md.on && Math.abs(dx) + Math.abs(dy) > TAP) { md.on = true; w.classList.add('tp-drag'); }
      if (md.on) { w.scrollLeft = md.sl - dx; w.scrollTop = md.st - dy; e.preventDefault(); }
    });
    window.addEventListener('pointerup', function () { if (md && md.on) { w.classList.remove('tp-drag'); var t = Date.now(); w.addEventListener('click', function k(ev) { w.removeEventListener('click', k, true); if (Date.now() - t < 300) { ev.stopPropagation(); ev.preventDefault(); } }, true); } md = null; });
  }

  function init() {
    if (!bind()) { var tries = 0, t = setInterval(function () { if (bind() || ++tries > 40) clearInterval(t); }, 150); }
    bindDiagram();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.GDPTouchPan = { fit: fit, zoomAt: zoomAt, sync: sync, bound: function () { return bound; }, state: function () { return { lastTap: lastTap, mode: st && st.mode, fingers: n() }; } };
})();
