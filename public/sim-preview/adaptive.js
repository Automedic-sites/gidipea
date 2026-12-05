/* Gidipea Shop Bay: adaptive layout + progressive disclosure (UI-IPAD, 2026-12-05).
   What: picks one of four layouts from the device the player is on and keeps the job screen calm:
     phone   (<= 600 px)                      one column, car stage sticky under the HUD, slim tool tray at the bottom
     tabletP (601-1199 px, portrait)          stacked, same as phone with more room
     tabletL (601-1199 px, landscape)         two columns: car stage + reading + ticket on the left, the tool on the right
     desk    (>= 1200 px)                     three columns: ticket + Torque | car stage + reading | key + tool
   The layout itself is CSS (adaptive.css, keyed on body[data-lay]); this file only moves the car stage between columns,
   docks the readout window under the car stage on two/three-column layouts, and adds "Details" toggles.
   REMOVE NOTHING: every hint, explanation, spec line and safety note stays in the page; secondary text is collapsed
   behind a toggle (a <details> or a Details button), never deleted.
   Who uses it: loaded by sim-preview/index.html after sim.js; no other file calls it. window.GDPLayout.mode() for tests. */
(function () {
  'use strict';
  var mq = window.matchMedia ? function (q) { return window.matchMedia(q); } : function () { return { matches: false, addListener: function () {} }; };
  var DESK = mq('(min-width: 1200px)'), TABL = mq('(min-width: 601px) and (max-width: 1199px) and (orientation: landscape)'), PHONE = mq('(max-width: 600px)');
  function $(id) { return document.getElementById(id); }
  function mode() { return DESK.matches ? 'desk' : TABL.matches ? 'tabletL' : PHONE.matches ? 'phone' : 'tabletP'; }

  // ---- car stage + readout placement
  var carCol = null, roDock = null;
  function place() {
    var m = mode(), cs = $('car-stage'), grid = document.querySelector('.job-grid'), left = document.querySelector('.col-left'), right = document.querySelector('.col-right'), host = $('panel-host');
    document.body.dataset.lay = m;
    if (!cs || !grid || !left || !right) return;
    if (!carCol) { carCol = document.createElement('div'); carCol.className = 'col-car'; }
    if (!roDock) { roDock = document.createElement('div'); roDock.className = 'ro-dock'; roDock.id = 'ro-dock'; }
    if (m === 'desk') {
      if (carCol.parentNode !== grid) grid.insertBefore(carCol, right);
      if (cs.parentNode !== carCol) carCol.insertBefore(cs, carCol.firstChild);
      if (roDock.parentNode !== carCol) carCol.appendChild(roDock);
    } else if (m === 'tabletL') {
      if (cs.parentNode !== left || left.firstChild !== cs) left.insertBefore(cs, left.firstChild);
      if (roDock.parentNode !== left || roDock.previousSibling !== cs) left.insertBefore(roDock, cs.nextSibling);
    } else {
      if (cs.parentNode !== right || cs.nextSibling !== host) right.insertBefore(cs, host);
      if (roDock.parentNode) roDock.parentNode.removeChild(roDock);
    }
    if (carCol.parentNode && m !== 'desk') carCol.parentNode.removeChild(carCol);
    redock();
  }
  // the readout window docks under the car stage on two/three-column layouts; floats (as before) on phone / tablet portrait.
  // While the fuse box is open, readout.js docks it inside the fuse box (unchanged); on close it comes back here.
  function redock() {
    var R = window.GDPReadout; if (!R) return;
    var box = $('ro'), m = mode(), fbxOpen = $('fbx') && !$('fbx').classList.contains('hidden');
    if (!box || fbxOpen) return;
    if ((m === 'desk' || m === 'tabletL') && roDock && roDock.parentNode) { if (box.parentNode !== roDock) R.dock(roDock); }
    else if (box.classList.contains('docked') && box.parentNode === roDock) R.undock.__orig ? R.undock.__orig() : R.undock();
  }
  function wrapReadout() {
    var R = window.GDPReadout; if (!R || R.undock.__orig) return;
    var orig = R.undock; R.undock = function () { orig(); redock(); }; R.undock.__orig = orig;
    var show = R.show; R.show = function (o) { show(o); redock(); };
    R.mount(); redock();
  }

  // ---- disclosure toggles
  function btn(id, cls, label, ctl) { var b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = cls; b.textContent = label; b.setAttribute('aria-expanded', 'false'); if (ctl) b.setAttribute('aria-controls', ctl); return b; }
  function wrapDetails(el, label, cls) {
    if (!el || (el.parentNode && el.parentNode.tagName === 'DETAILS')) return;
    var d = document.createElement('details'); d.className = 'ad-more' + (cls ? ' ' + cls : '');
    var s = document.createElement('summary'); s.textContent = label; d.appendChild(s);
    el.parentNode.insertBefore(d, el); d.appendChild(el);
  }
  var tkUser = false;
  function setTicket(min, byUser) {
    var t = $('ticket'), b = $('tk-more'); if (!t || !b) return;
    t.classList.toggle('tk-min', !!min); b.setAttribute('aria-expanded', min ? 'false' : 'true'); b.textContent = min ? 'Details' : 'Less';
    if (byUser) tkUser = true;
  }
  function disclosure() {
    // ticket: one compact line (RO, customer, complaint) once a tool is in hand; Details shows the rest
    var head = document.querySelector('#ticket .tk-head');
    if (head && !$('tk-more')) {
      var b = btn('tk-more', 'tk-more', 'Less', 'ticket'); head.appendChild(b);
      b.addEventListener('click', function () { setTicket(!$('ticket').classList.contains('tk-min'), true); });
    }
    // a new job (new RO number) starts with the full ticket
    var ro = $('tk-ro'); if (ro && window.MutationObserver) new MutationObserver(function () { tkUser = false; setTicket(false); }).observe(ro, { childList: true, characterData: true, subtree: true });
    if (window.MutationObserver) new MutationObserver(function () {
      if (tkUser) return; var open = document.body.classList.contains('tool-open');
      if (open && mode() !== 'desk') setTicket(true); else if (!open) setTicket(false);
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    // Torque's bubble: three lines, tap to read all of it
    var bub = $('bubble');
    if (bub) { bub.classList.add('clamp'); bub.addEventListener('click', function () { bub.classList.toggle('open'); }); }
    if (bub && window.MutationObserver) new MutationObserver(function () { bub.classList.remove('open'); }).observe(bub, { childList: true, characterData: true, subtree: true });
    // multimeter: the spec line and the note (expected value, citation, why) sit behind "Spec & notes"
    var judge = document.querySelector('#dmm .dmm-judge'), dmm = $('dmm');
    if (judge && dmm && !$('dmm-more')) {
      var mb = btn('dmm-more', 'dmm-more hidden', 'Spec & notes', 'dmm-spec'); judge.appendChild(mb);
      mb.addEventListener('click', function () { var o = !dmm.classList.contains('more-open'); dmm.classList.toggle('more-open', o); mb.setAttribute('aria-expanded', o ? 'true' : 'false'); });
      var sync = function () { var has = ($('dmm-spec').textContent + $('dmm-note').textContent).trim().length > 0; mb.classList.toggle('hidden', !has); };
      if (window.MutationObserver) ['dmm-spec', 'dmm-note'].forEach(function (id) { new MutationObserver(sync).observe($(id), { childList: true, characterData: true, subtree: true }); });
      sync();
    }
    // long explanations under the tools
    wrapDetails(document.querySelector('#p-scan > .explain'), 'What SCAN, CLEAR and DRIVE do');
    wrapDetails(document.querySelector('#p-pprobe > .explain'), 'How it works · safety', 'safety');
    wrapDetails(document.querySelector('#p-diagram > p.hint'), 'Where are pin-by-pin checks?');
    // HUD: XP numbers behind a tap on the level badge on small screens
    var lvl = $('hud-lvl');
    if (lvl) { lvl.setAttribute('role', 'button'); lvl.tabIndex = 0; lvl.setAttribute('aria-expanded', 'false');
      var tg = function () { var o = !document.body.classList.contains('xp-open'); document.body.classList.toggle('xp-open', o); lvl.setAttribute('aria-expanded', o ? 'true' : 'false'); };
      lvl.addEventListener('click', tg); lvl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } }); }
  }

  function init() {
    place(); disclosure(); wrapReadout();
    var re = function () { place(); window.dispatchEvent(new Event('gdp-layout')); };
    [DESK, TABL, PHONE].forEach(function (m) { if (m.addEventListener) m.addEventListener('change', re); else if (m.addListener) m.addListener(re); });
    window.addEventListener('orientationchange', function () { setTimeout(re, 120); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.GDPLayout = { mode: mode, place: place };
})();
