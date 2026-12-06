/* Gidipea Shop Bay: the floating readout window (UI-READ, 2026-12-05).
   What: a small pinned window that MIRRORS the reading the tool just gave, in its own clear box: tool + mode label,
   large mono digits, unit, and one short state line (in / out of spec only on levels that judge readings, LED state,
   lamp on/off). It is an extra, never a replacement: every tool keeps its own display (DMM LCD, Circuit Probe screen,
   scan tool live data, fuse box result), and notes / explanations stay on the tool, below its display.
   The window floats above the tool tray (bottom right; full width on a phone) and moves to the top while the fuse box
   overlay is open, so it never covers the part being tested. It also mirrors the value as a chip on the car stage bar,
   next to the zoomed spot (car-stage.js). Hide (46 px) tucks it away until the next reading.
   Who uses it: sim.js calls window.GDPReadout.mount() once, .show({...}) after each reading and .clear() on a new job.
   Values are passed in exactly as the tool shows them (engine readings); this file computes nothing. */
(function () {
  'use strict';
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var box = null, last = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function q(id) { return box && box.querySelector('#' + id); }
  function place() {
    if (!box) return;
    var tray = document.getElementById('tray'), tb = tray ? tray.getBoundingClientRect() : null, h = tb && tb.height && getComputedStyle(tray).display !== 'none' ? Math.max(0, window.innerHeight - tb.top) : 0; // the tray is position:fixed (no offsetParent)
    box.style.setProperty('--ro-bottom', (h + 10) + 'px');
  }
  function mount() {
    if (box) return box;
    box = document.createElement('aside'); box.id = 'ro'; box.className = 'ro hidden'; box.setAttribute('aria-label', 'Current reading');
    box.innerHTML = '<div class="ro-h"><span class="ro-tool" id="ro-tool">Reading</span><button type="button" class="ro-x" id="ro-x" aria-label="Hide the reading window">Hide</button></div>' +
      '<div class="ro-box" id="ro-box" role="status" aria-live="polite"><span class="ro-lbl" id="ro-lbl"></span><span class="ro-val"><b id="ro-v">----</b><i id="ro-u"></i></span></div>' +
      '<div class="ro-st" id="ro-st"></div><div class="ro-where" id="ro-where"></div>';
    document.body.appendChild(box);
    q('ro-x').addEventListener('click', function () { hide(); });
    window.addEventListener('resize', place); place();
    return box;
  }
  /* o = { tool: 'Multimeter', label: 'DC V', value: '12.6', unit: 'V', state: 'In spec', tone: 'in'|'out'|'na'|'live'|'dead'|'', where: 'Battery + to −' } */
  function show(o) {
    if (!o) return; mount(); place(); last = o;
    q('ro-tool').textContent = o.tool || 'Reading';
    q('ro-lbl').textContent = o.label || '';
    var v = String(o.value == null || o.value === '' ? '----' : o.value);
    q('ro-v').textContent = v; q('ro-u').textContent = o.unit || '';
    q('ro-box').classList.toggle('long', v.length > 7);
    q('ro-st').textContent = o.state || ''; q('ro-st').className = 'ro-st' + (o.tone ? ' ' + o.tone : '');
    q('ro-where').textContent = o.where || '';
    box.dataset.tool = o.tool || ''; box.dataset.tone = o.tone || '';
    box.classList.remove('hidden'); sync(); place();
    if (!RM.matches) { box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop'); }
    if (window.GDPCarStage && window.GDPCarStage.reading) window.GDPCarStage.reading(v + (o.unit ? ' ' + o.unit : ''), o.tone);
  }
  function sync() { if (box) document.body.classList.toggle('ro-on', !box.classList.contains('hidden') && !box.classList.contains('docked')); }
  function hide() { if (box) box.classList.add('hidden'); sync(); }
  /* while the fuse box overlay is open the window docks inside it (sticky, above the fuse box's own result line) */
  function dock(el) { mount(); if (el && box.parentNode !== el) el.appendChild(box); box.classList.add('docked'); sync(); }
  function undock() { if (!box) return; if (box.parentNode !== document.body) document.body.appendChild(box); box.classList.remove('docked'); place(); sync(); }
  function clear() { last = null; hide(); if (window.GDPCarStage && window.GDPCarStage.reading) window.GDPCarStage.reading(''); }
  /* split "12.6 V" / "0.4 Ω" / "OL" into [value, unit] */
  function split(t) { t = String(t == null ? '' : t).trim(); var m = /^(.*?)\s+([^\s\d.,+−-][^\s]*)$/.exec(t); return m && /\d|OL/.test(m[1]) ? [m[1], m[2]] : [t, '']; }
  window.GDPReadout = { mount: mount, show: show, hide: hide, clear: clear, dock: dock, undock: undock, split: split, last: function () { return last; } };
})();
