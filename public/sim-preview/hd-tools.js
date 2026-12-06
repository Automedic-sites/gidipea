/* Gidipea Shop Bay: HD tool art switch (HD-TOOLS-01, 2026-12-05). Loaded after gameux.js.
   Sets html[data-hdt="1"] when the HD art is on: it follows the car stage's HD toggle (localStorage "gdp-car-hd"; off when the
   browser asks to save data) and only turns on once the tool housings have loaded, so a failed image leaves the vector tools.
   It adds the photo knob inside the meter's rotating knob group and an "illustrative" tag per tool; it never changes a reading,
   a button or a hotspot. Styles: hd-tools.css. */
(function () {
  'use strict';
  var HDK = 'gdp-car-hd', BASE = 'img/hd/tools/', ok = false;
  function pref() {
    var b = document.getElementById('cs-hdt'), cs = document.getElementById('car-stage');
    if (b && !b.hidden && cs) return cs.dataset.hd === '1';
    try { var v = localStorage.getItem(HDK); if (v === '0') return false; if (v === '1') return true; } catch (e) { /* private mode */ }
    var c = navigator.connection; return !(c && c.saveData);
  }
  function decorate() {
    var rot = document.getElementById('knob-rot');
    if (rot && !rot.querySelector('.k-hd')) {
      var im = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      im.setAttribute('class', 'k-hd'); im.setAttribute('href', BASE + 'knob.webp');
      im.setAttribute('x', '6'); im.setAttribute('y', '6'); im.setAttribute('width', '88'); im.setAttribute('height', '88');
      rot.appendChild(im);
    }
    ['dmm', 'scantool'].forEach(function (id) { tag(document.getElementById(id)); });
    tag(document.querySelector('.pp-tool'));
  }
  function tag(host) {
    if (!host || host.querySelector(':scope > .hdt-ill')) return;
    var s = document.createElement('span'); s.className = 'hdt-ill'; s.setAttribute('aria-hidden', 'true'); s.textContent = 'Illustrative tool art';
    host.appendChild(s);
  }
  function sync() {
    var on = ok && pref(), r = document.documentElement;
    if (on) decorate();
    if ((r.dataset.hdt === '1') !== on) r.dataset.hdt = on ? '1' : '';
  }
  function init() {
    var left = 2;
    ['meter-frame.webp', 'scan-frame.webp'].forEach(function (u) {
      var im = new Image(); im.onload = function () { if (--left === 0) { ok = true; sync(); } }; im.onerror = function () { left = -1; }; im.src = BASE + u;
    });
    // follow the car stage's HD toggle (it flips #car-stage[data-hd]) and re-mounts
    new MutationObserver(function () { sync(); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-hd', 'hidden'] });
  }
  window.GDPHdTools = { on: function () { return document.documentElement.dataset.hdt === '1'; }, sync: sync };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
