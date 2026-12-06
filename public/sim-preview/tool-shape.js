/* Gidipea Shop Bay: real tool silhouettes + Gidipea tool names (TOOL-SHAPE-01 + TOOL-NAMES-01, 2026-12-06).
   Why: founder: the tools looked square and unnatural, and real brand names must not show. Each tool now has its real-world
   outline instead of a rectangle, made with SVG clip paths (objectBoundingBox, so they scale with the tool) around the existing
   HD art / vector housing, plus shaped drop shadows on a wrapper (a shadow on a clipped element would be clipped away):
     Multimeter      rounded rubber holster, tapered lower corners, grip waist; dial, jacks at the bottom, probe leads out of the jacks
     Scan tool       handheld with molded side grips, rounded bumpers, screen up top, keys below, cable port + cable on top (gold
                     trim stays on the scan tool only)
     Circuit probe   long wand body with tip, LED and a coiled clip lead (the probe drawing / photo; its stand-in box is gone)
     Test light      pick-style handle, needle tip, wire and clip (fuse-box mode button and its tray-style icon)
     Wiring / Repair a folded wiring manual sheet / a combination wrench
   The tool bar icons use the same silhouettes (no square tiles), drawn as vector so thin tools still read at 36-42 px.
   Every reading, display and button stays live HTML in the same place (only decoration is added; nothing is removed: the old
   tray svg and photos stay in the DOM / CSS, hidden). Each tool carries its invented Gidipea name + model on its label and in
   the tool bar tooltip (GDPToolNames). Names were web-checked on 2026-12-06 (see CHANGELOG); they are not legal clearance.
   Who uses it: loaded by sim-preview/index.html after section-focus.js. Styles: tool-shape.css. window.GDPToolShape for tests. */
(function () {
  'use strict';
  var NAMES = {
    meter: { brand: 'Gidipea Pulse DV-7', kind: 'multimeter' },
    scan: { brand: 'Gidipea GildScan GS-9', kind: 'scan tool' },
    pprobe: { brand: 'Gidipea TipRunner CP-4', kind: 'circuit probe' },
    light: { brand: 'Gidipea GlowPick TL-1', kind: 'test light' },
    diagram: { brand: 'Gidipea LoomMap WD-3', kind: 'wiring manual' },
    repair: { brand: 'Gidipea WrenchHive RK-2', kind: 'repair kit' }
  };
  var NS = 'http://www.w3.org/2000/svg';
  function $(id) { return document.getElementById(id); }
  // clip paths in object-bounding-box units (0..1 of the tool's own box)
  var CLIPS = {
    'ts-clip-meter': 'M.07,0H.93C.975,0,1,.03,1,.07V.40C.992,.46,.992,.54,1,.60V.80C1,.86,.985,.89,.955,.93L.92,.975C.905,.993,.885,1,.86,1H.14C.115,1,.095,.993,.08,.975L.045,.93C.015,.89,0,.86,0,.80V.60C.008,.54,.008,.46,0,.40V.07C0,.03,.025,0,.07,0Z',
    'ts-clip-scan': 'M.09,0H.91C.955,0,.985,.02,.99,.05L1,.12V.90C1,.955,.965,1,.91,1H.09C.035,1,0,.955,0,.90V.12L.01,.05C.015,.02,.045,0,.09,0Z'
  };
  // tool bar / mode button silhouettes (32 x 32)
  var ICO = {
    meter: '<path class="ts-b" d="M8 2.5h16c1.7 0 3 1.3 3 3v14.2c0 .5.4 1 .4 1.6V24c0 1-.4 2-1 2.8l-1.4 1.8c-.6.8-1.5 1.2-2.5 1.2H9.5c-1 0-1.9-.4-2.5-1.2l-1.4-1.8c-.6-.8-1-1.8-1-2.8v-2.7c0-.6.4-1.1.4-1.6V5.5c0-1.7 1.3-3 3-3z"/><rect class="ts-s" x="9" y="6" width="14" height="7" rx="1.4"/><circle class="ts-k" cx="16" cy="19" r="3.6"/><path class="ts-kp" d="M16 19l2.2-2.2"/><circle class="ts-j" cx="11.5" cy="26" r="1.4"/><circle class="ts-j r" cx="20.5" cy="26" r="1.4"/>',
    scan: '<path class="ts-c" d="M16 3.2V1"/><rect class="ts-pt" x="13" y="2.4" width="6" height="2.6" rx=".8"/><path class="ts-g" d="M6.2 13.5c-1.5.4-2.4 1.6-2.4 3.2v8.4c0 2 1.5 3.6 3.4 3.8l1.3.1M25.8 13.5c1.5.4 2.4 1.6 2.4 3.2v8.4c0 2-1.5 3.6-3.4 3.8l-1.3.1"/><path class="ts-b gold" d="M9.5 4.6h13c1.9 0 3.4 1.5 3.4 3.4v19.4c0 1.9-1.5 3.4-3.4 3.4h-13c-1.9 0-3.4-1.5-3.4-3.4V8c0-1.9 1.5-3.4 3.4-3.4z"/><rect class="ts-s" x="9" y="7.4" width="14" height="10" rx="1.4"/><rect class="ts-kb" x="9.4" y="20.4" width="3.6" height="2.8" rx=".8"/><rect class="ts-kb" x="14.2" y="20.4" width="3.6" height="2.8" rx=".8"/><rect class="ts-kb" x="19" y="20.4" width="3.6" height="2.8" rx=".8"/>',
    pprobe: '<path class="ts-tip" d="M2.2 29.8l5.4-5.4"/><path class="ts-b" d="M7 22.6l2.2-2.2 1.2.3 9.4-9.4c1-1 2.6-1 3.6 0l.3.3c1 1 1 2.6 0 3.6l-9.4 9.4.3 1.2-2.2 2.2c-.6.6-1.6.6-2.2 0l-3.2-3.2c-.6-.6-.6-1.6 0-2.2z"/><circle class="ts-led" cx="18.6" cy="13.4" r="1.3"/><path class="ts-lead" d="M23.6 10.4c1.6-1.6 1.2-3.2 2.6-4.4 1.4-1.2 2.8.2 3.8-1"/><path class="ts-clip" d="M27.6 2.2l3 1.4-1.2 2.2-3-1.2z"/>',
    light: '<path class="ts-tip" d="M2 30l6.2-6.2"/><path class="ts-b" d="M7.4 21.8l2-2 .9.2 7.8-7.8c.9-.9 2.4-.9 3.3 0l.4.4c.9.9.9 2.4 0 3.3l-7.8 7.8.2.9-2 2c-.6.6-1.5.6-2.1 0l-2.7-2.7c-.6-.6-.6-1.5 0-2.1z"/><circle class="ts-bulb" cx="14.6" cy="17.4" r="2.1"/><path class="ts-lead" d="M21.6 12.2c3.4-1.2 4.4-4.6 5.6-6.6"/><path class="ts-clip" d="M25.6 2.6l4.2 1.8-1.4 2.6-4.2-1.6z"/>',
    diagram: '<path class="ts-b" d="M6 3h15l6 6v19.5c0 .8-.7 1.5-1.5 1.5h-19.5c-.8 0-1.5-.7-1.5-1.5v-24c0-.8.7-1.5 1.5-1.5z"/><path class="ts-fold" d="M21 3v6h6"/><path class="ts-w" d="M9 12h5v7h9M9 24h7v-5"/><circle class="ts-n" cx="14" cy="12" r="1.5"/><circle class="ts-n" cx="16" cy="19" r="1.5"/>',
    repair: '<path class="ts-b" d="M22.4 2.6a6.4 6.4 0 0 0-6 8.6L3.6 24c-1.1 1.1-1.1 2.9 0 4l.4.4c1.1 1.1 2.9 1.1 4 0l12.8-12.8a6.4 6.4 0 0 0 8.6-6l-3.8 3.4-3.6-1-1-3.6z"/><circle class="ts-n" cx="5.9" cy="26.1" r="1.3"/>'
  };
  function svgIcon(k, cls) { return '<svg class="' + (cls || 'ts-ico') + '" viewBox="0 0 32 32" aria-hidden="true" data-ts="' + k + '">' + ICO[k] + '</svg>'; }
  function defs() {
    if ($('ts-defs')) return; var s = document.createElementNS(NS, 'svg'); s.id = 'ts-defs'; s.setAttribute('aria-hidden', 'true'); s.setAttribute('width', '0'); s.setAttribute('height', '0');
    s.style.position = 'absolute'; s.style.width = '0'; s.style.height = '0'; s.style.overflow = 'hidden';
    s.innerHTML = '<defs>' + Object.keys(CLIPS).map(function (id) { return '<clipPath id="' + id + '" clipPathUnits="objectBoundingBox"><path d="' + CLIPS[id] + '"/></clipPath>'; }).join('') + '</defs>';
    document.body.appendChild(s);
  }
  function shell(el, shape) {
    if (!el || (el.parentNode && el.parentNode.classList.contains('ts-shell'))) return el && el.parentNode;
    var w = document.createElement('div'); w.className = 'ts-shell'; w.dataset.shape = shape;
    el.parentNode.insertBefore(w, el); w.appendChild(el); return w;
  }
  function deco(w, html, cls) { if (!w || w.querySelector(':scope > .' + cls)) return; var d = document.createElement('div'); d.className = cls; d.setAttribute('aria-hidden', 'true'); d.innerHTML = html; w.appendChild(d); }
  function build() {
    defs();
    // multimeter: holster + probe leads out of the jacks
    var m = shell($('dmm'), 'meter');
    deco(m, '<svg viewBox="0 0 200 60" preserveAspectRatio="none"><path class="ts-lead-b" d="M92 0C92 22 60 18 46 34S30 56 14 58"/><path class="ts-lead-r" d="M118 0C118 22 146 20 158 34S172 56 188 58"/></svg>', 'ts-leads');
    // scan tool: grips, top cable port + cable
    var s = shell($('scantool'), 'scan');
    deco(s, '<i class="ts-grip l"></i><i class="ts-grip r"></i>', 'ts-grips');
    deco(s, '<svg viewBox="0 0 120 40"><path class="ts-cable" d="M60 30C60 14 74 8 92 6S116 2 120 0"/></svg><span class="ts-port"></span>', 'ts-top');
    // names on the tool labels (meter / scan / probe body text is in index.html; the probe also gets a name plate)
    var pp = document.querySelector('.pp-tool');
    if (pp && !pp.querySelector('.ts-name')) {
      var nm = document.createElement('span'); nm.className = 'ts-name'; nm.textContent = NAMES.pprobe.brand + ' · circuit probe'; pp.appendChild(nm);
    }
    label($('p-diagram'), NAMES.diagram.brand + ' · wiring manual', 'diagram');
    label($('p-repair'), NAMES.repair.brand + ' · repair kit', 'repair');
    // tool bar: silhouettes + names in the tooltip
    document.querySelectorAll('#tray .tool').forEach(function (b) {
      var k = b.dataset.tool, n = NAMES[k], tic = b.querySelector('.tic'); if (!tic || !ICO[k]) return;
      if (!tic.querySelector('.ts-ico')) tic.insertAdjacentHTML('beforeend', svgIcon(k));
      tic.classList.add('ts-tic'); b.dataset.shape = k;
      if (n) { var lbl = (b.querySelector('.tl') || {}).textContent || n.kind; b.title = lbl + ': ' + n.brand + ' ' + n.kind; }
    });
    modes();
  }
  function label(panel, txt, k) {
    if (!panel || panel.querySelector(':scope > .ts-name')) return;
    var d = document.createElement('div'); d.className = 'ts-name ts-plate'; d.innerHTML = svgIcon(k, 'ts-mini') + '<span>' + txt + '</span>'; panel.insertBefore(d, panel.firstChild);
  }
  // fuse box tool modes (re-rendered by fusebox.js): silhouettes + names
  function modes() {
    var box = $('fbx-modes'); if (!box) return;
    box.querySelectorAll('button[data-mode]').forEach(function (b) {
      if (b.querySelector('.ts-mini')) return; var k = b.dataset.mode === 'light' ? 'light' : b.dataset.mode === 'pprobe' ? 'pprobe' : 'meter', n = NAMES[k];
      b.insertAdjacentHTML('afterbegin', svgIcon(k, 'ts-mini')); b.title = n.brand + ' ' + n.kind;
      if (k === 'light' && !b.querySelector('.ts-sub')) b.insertAdjacentHTML('beforeend', '<small class="ts-sub">GlowPick TL-1</small>');
    });
  }
  function init() {
    build();
    var fb = $('fbx-modes'); if (fb && window.MutationObserver) new MutationObserver(function () { modes(); }).observe(fb, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.GDPToolNames = NAMES;
  window.GDPToolShape = { names: NAMES, rebuild: build };
})();
