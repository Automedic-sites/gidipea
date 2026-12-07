/* Gidipea Shop Bay: car paint picker (CAR-PAINT-01, 2026-12-06). Loaded after car-stage.js (styles in car-paint.css).
   Founder: the player can change the car's paint. Seven swatches; Go Mango metallic is the default and stays exactly as drawn.
   - Line drawing: the body gradient (#csPaint) gets the swatch's shades (same stop offsets and light / dark profile as the
     original Go Mango metallic paint).
   - HD art: an SVG filter recolours only the painted body pixels of the generated art (mask = red minus blue, so the seats,
     glass, tyres and engine bay keep their colours): the new paint keeps the art's own light and shade (paint = the art's
     luminance x the swatch colour). Mango = no filter.
   The choice is kept in GDPPrefs "paint" (localStorage, synced to a signed-in player's account by gdp-sync.js).
   Hotspot dots (white with a charcoal ring) and the labelled chips (charcoal pills) read on every swatch (test_carpaint.py
   checks the contrast). Purely visual: no job, reading or score changes. */
(function () {
  'use strict';
  var CS = window.GDPCarStage; if (!CS) return;
  var PAINTS = [
    { id: 'mango', name: 'Go Mango metallic', hex: '#E85920' },
    { id: 'graphite', name: 'Graphite', hex: '#3B4047' },
    { id: 'arctic', name: 'Arctic white', hex: '#F7F8F9' },
    { id: 'silver', name: 'Steel silver', hex: '#A3A9B0' },
    { id: 'red', name: 'Signal red', hex: '#B0241C' },
    { id: 'blue', name: 'Deep blue', hex: '#1F4E8C' },
    { id: 'green', name: 'Forest green', hex: '#2E5C45' }
  ];
  // the original paint's stops: offset and shade (-1 = black, 0 = base colour, +1 = white)
  var PROFILE = [[0, -.6], [.05, -.36], [.16, -.1], [.3, 0], [.43, .16], [.5, .48], [.57, .16], [.7, 0], [.84, -.12], [.95, -.4], [1, -.64]];
  var ORIG = null, cur = 'mango';
  function rgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function hex(c) { return '#' + c.map(function (x) { x = Math.max(0, Math.min(255, Math.round(x))); return (x < 16 ? '0' : '') + x.toString(16); }).join(''); }
  function shade(c, s) { return c.map(function (x) { return s < 0 ? x * (1 + s) : x + (255 - x) * s; }); }
  function byId(id) { for (var i = 0; i < PAINTS.length; i++) if (PAINTS[i].id === id) return PAINTS[i]; return PAINTS[0]; }
  function lum(c) { var a = c.map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; }
  function contrast(a, b) { var x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
  function apply() {
    var host = document.getElementById('car-stage'), svg = host && host.querySelector('.cs-svg'); if (!svg) return;
    var p = byId(cur), gr = svg.querySelector('#csPaint'); host.setAttribute('data-paint', p.id);
    if (gr) {
      if (!ORIG) ORIG = gr.innerHTML;
      if (p.id === 'mango') gr.innerHTML = ORIG;
      else { var c = rgb(p.hex); gr.innerHTML = PROFILE.map(function (q) { return '<stop offset="' + q[0] + '" stop-color="' + hex(shade(c, q[1])) + '"/>'; }).join(''); }
    }
    // HD: recolour the painted body pixels of the art (filter on the art group only; lamps, hotspots, labels stay on top)
    var defs = svg.querySelector('defs'), f = svg.querySelector('#csPaintF'), hd = svg.querySelector('.cs-hd');
    if (p.id === 'mango') { if (hd) hd.removeAttribute('filter'); return; }
    var c2 = rgb(p.hex).map(function (v) { return v / 255; }), L0 = .42, k = c2.map(function (v) { return v / L0; });
    var row = function (x) { return [.2126 * x, .7152 * x, .0722 * x, 0, 0].map(function (n) { return n.toFixed(4); }).join(' '); };
    var m = row(k[0]) + ' ' + row(k[1]) + ' ' + row(k[2]) + ' 0 0 0 1 0';
    if (!f && defs) {
      f = document.createElementNS('http://www.w3.org/2000/svg', 'filter'); f.id = 'csPaintF'; f.setAttribute('color-interpolation-filters', 'sRGB');
      f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', '1'); f.setAttribute('height', '1');
      f.innerHTML = '<feColorMatrix in="SourceGraphic" type="matrix" result="tint" values=""/>' +
        '<feColorMatrix in="SourceGraphic" type="matrix" result="m0" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  5 0 -5 0 -0.8"/>' +
        '<feComposite in="m0" in2="SourceAlpha" operator="in" result="mask"/>' +
        '<feComposite in="tint" in2="mask" operator="in" result="painted"/>' +
        '<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="painted"/></feMerge>';
      defs.appendChild(f);
    }
    if (f) f.querySelector('feColorMatrix').setAttribute('values', m);
    if (hd) hd.setAttribute('filter', 'url(#csPaintF)');
  }
  function set(id) { cur = byId(id).id; if (window.GDPPrefs) window.GDPPrefs.set('paint', cur); apply(); ui(); }
  // ---------------------------------------------------------------- the picker (stage bar button + swatch popover)
  var btn = null, pop = null;
  function ui() {
    var host = document.getElementById('car-stage'), bar = host && host.querySelector('.cs-bar'); if (!bar) return;
    if (!btn || !btn.isConnected) {
      btn = document.createElement('button'); btn.type = 'button'; btn.className = 'cs-btn cp-btn'; btn.id = 'cp-btn';
      btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false'); btn.title = 'Car paint';
      var all = bar.querySelector('#cs-all'); bar.insertBefore(btn, all || null);
      btn.addEventListener('click', function (e) { e.stopPropagation(); toggle(); });
    }
    var p = byId(cur);
    btn.innerHTML = '<i class="cp-dot" style="background:' + p.hex + '" aria-hidden="true"></i><span>Paint</span>';
    btn.setAttribute('aria-label', 'Car paint: ' + p.name + '. Change the paint');
    if (pop) pop.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-checked', b.dataset.paint === cur ? 'true' : 'false'); b.tabIndex = b.dataset.paint === cur ? 0 : -1; });
  }
  function toggle(open) {
    var host = document.getElementById('car-stage'); if (!host) return;
    if (!pop || !pop.isConnected) {
      pop = document.createElement('div'); pop.className = 'cp-pop hidden'; pop.id = 'cp-pop'; pop.setAttribute('role', 'radiogroup'); pop.setAttribute('aria-label', 'Car paint');
      pop.innerHTML = '<b class="cp-h">Car paint</b>' + PAINTS.map(function (p) { return '<button type="button" role="radio" data-paint="' + p.id + '"><i style="background:' + p.hex + '"></i><span>' + p.name + '</span></button>'; }).join('') + '<small>Look only: the job is the same.</small>';
      host.appendChild(pop);
      pop.addEventListener('click', function (e) { var b = e.target.closest('button[data-paint]'); if (b) { set(b.dataset.paint); } e.stopPropagation(); });
      pop.addEventListener('keydown', function (e) {
        var bs = [].slice.call(pop.querySelectorAll('button')), i = bs.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); set(bs[(i + 1) % bs.length].dataset.paint); }
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); set(bs[(i - 1 + bs.length) % bs.length].dataset.paint); }
        if (e.key === 'Escape') { toggle(false); btn.focus(); }
      });
      ['pointerdown', 'pointerup'].forEach(function (t) { pop.addEventListener(t, function (e) { e.stopPropagation(); }); });
      ui();
    }
    var show = open == null ? pop.classList.contains('hidden') : open;
    pop.classList.toggle('hidden', !show); btn.setAttribute('aria-expanded', show ? 'true' : 'false');
    if (show) { var on = pop.querySelector('[aria-checked="true"]'); if (on) on.focus({ preventScroll: true }); }
  }
  document.addEventListener('click', function (e) { if (pop && !pop.classList.contains('hidden') && !e.target.closest('#cp-pop,#cp-btn')) toggle(false); });
  // the drawing is rebuilt when the build changes (setLook) and on mount: paint it again
  var setLook0 = CS.setLook, mount0 = CS.mount;
  CS.setLook = function () { var r = setLook0.apply(CS, arguments); ORIG = null; apply(); ui(); return r; };
  CS.mount = function () { var r = mount0.apply(CS, arguments); ORIG = null; apply(); ui(); return r; };
  window.addEventListener('gdp-prefs', function (e) { var v = window.GDPPrefs && window.GDPPrefs.get('paint', 'mango'); if (v && v !== cur) { cur = byId(v).id; apply(); ui(); } });
  cur = byId(window.GDPPrefs ? window.GDPPrefs.get('paint', 'mango') : 'mango').id;
  function boot() { apply(); ui(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.GDPCarPaint = { list: function () { return PAINTS.slice(); }, set: set, get: function () { return cur; }, contrast: contrast, open: function () { toggle(true); }, close: function () { toggle(false); } };
})();
