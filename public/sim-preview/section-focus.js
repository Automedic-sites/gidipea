/* Gidipea Shop Bay: section view switch (SECTION-FOCUS-01, 2026-12-06).
   Why: founder wants to minimize whole sections: see ONLY the wiring diagram (car hidden) or ONLY the car (wiring hidden), and
   swap between them in one tap. A 46 px segmented control at the top of the job screen: Car | Wiring | Tools | Both.
     Car     the car stage gets the full width and the height left on screen (job card, Torque and the tool panel are tucked away)
     Wiring  the wiring diagram tool opens and gets the full width and height (car, job card and Torque tucked away)
     Tools   whichever tool is in hand gets the full width (car, job card and Torque tucked away)
     Both    the normal layout (default)
   The key bar, the HUD, the tool tray and the reading window stay in every mode (they are what you test with). Nothing is removed:
   hidden sections stay in the page and come back with one tap. Picking a tool from the tray while on "Car" (or a part on the car,
   which opens the meter) goes back to Both, and another tool while on "Wiring" goes to Tools, so the tool you picked is never
   hidden. Clear view (CAR-CLARITY-01) and the per-panel minimize buttons keep working inside each mode. The wiring sheet keeps its
   own pan / pinch / double-tap / Fit (diagram-tools.js + touch-pan.js) and stays vector-sharp when zoomed (the svg is resized).
   Remembered for the browser session (sessionStorage "gdp-sf").
   Who uses it: loaded by sim-preview/index.html after touch-pan.js. window.GDPSection for tests. Styles: section-focus.css. */
(function () {
  'use strict';
  var KEY = 'gdp-sf', MODES = ['car', 'wiring', 'tools', 'both'], mode = 'both', picked = 0, busy = false;
  var LBL = { car: 'Car', wiring: 'Wiring', tools: 'Tools', both: 'Both' };
  var TIP = { car: 'Car only: the car fills the screen', wiring: 'Wiring only: the wiring diagram fills the screen', tools: 'Tool only: the tool in hand fills the screen', both: 'Both: car, tools and job card together' };
  var ICON = {
    car: '<path d="M4 15l1.6-5A2 2 0 0 1 7.5 8.6h9a2 2 0 0 1 1.9 1.4L20 15v3h-2.2M6.2 18H4v-3h16M7 18a1.6 1.6 0 1 0 3.2 0M14 18a1.6 1.6 0 1 0 3.2 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    wiring: '<path d="M3 6h6v6h6v6h6M9 12H3M15 6h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="9" cy="6" r="1.8" fill="currentColor"/><circle cx="15" cy="12" r="1.8" fill="currentColor"/>',
    tools: '<path d="M14.5 4.5a4 4 0 0 0-4.8 5.1L4 15.3 6.7 18l5.7-5.7a4 4 0 0 0 5.1-4.8l-2.2 2.2-2.3-.7-.7-2.3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    both: '<rect x="3" y="4" width="8" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="4" width="8" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>'
  };
  function $(id) { return document.getElementById(id); }
  function load() { try { var v = sessionStorage.getItem(KEY); if (MODES.indexOf(v) >= 0) mode = v; } catch (e) { /* private mode */ } }
  function save() { try { sessionStorage.setItem(KEY, mode); } catch (e) { /* private mode */ } }
  function tool() { var h = $('panel-host'); return h ? h.dataset.tool || 'empty' : 'empty'; }

  function build() {
    var scr = $('scr-job'), grid = scr && scr.querySelector('.job-grid'); if (!grid || $('sf-switch')) return !!$('sf-switch');
    var w = document.createElement('div'); w.id = 'sf-switch'; w.className = 'sf-switch'; w.setAttribute('role', 'radiogroup'); w.setAttribute('aria-label', 'Show section');
    w.innerHTML = '<span class="sf-lbl" aria-hidden="true">View</span>' + MODES.map(function (m) {
      return '<button type="button" role="radio" data-sf="' + m + '" aria-checked="false" title="' + TIP[m] + '" aria-label="' + TIP[m] + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[m] + '</svg><span>' + LBL[m] + '</span></button>';
    }).join('');
    scr.insertBefore(w, grid);
    w.addEventListener('click', function (e) { var b = e.target.closest('button[data-sf]'); if (b) set(b.dataset.sf, true); });
    w.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; var i = MODES.indexOf(mode) + (e.key === 'ArrowRight' ? 1 : -1);
      set(MODES[(i + MODES.length) % MODES.length], true); var b = w.querySelector('[data-sf="' + mode + '"]'); if (b) b.focus(); e.preventDefault();
    });
    // a tool picked while its panel is tucked away brings it back (Car -> Both, Wiring + another tool -> Tools)
    var host = $('panel-host');
    if (host && window.MutationObserver) new MutationObserver(function () { if (!busy) follow(); }).observe(host, { attributes: true, attributeFilter: ['data-tool'] });
    var cs = $('car-stage');
    if (cs) cs.addEventListener('pointerup', function (e) { if (window.GDPCarStage && window.GDPCarStage.nearest(e.clientX, e.clientY)) picked = Date.now(); });
    ['pb', 'pp'].forEach(function (id) { var el = $(id); if (el && window.MutationObserver) new MutationObserver(function () { if (mode === 'car' && Date.now() - picked < 900) set('both', false); }).observe(el, { childList: true }); });
    window.addEventListener('resize', size); window.addEventListener('orientationchange', size);
    return true;
  }
  function follow() {
    var t = tool();
    if (mode === 'car' && t !== 'empty') set('both', false);
    else if (mode === 'wiring' && t !== 'diagram' && t !== 'empty') set('tools', false);
  }
  function set(m, byUser) {
    if (MODES.indexOf(m) < 0) return; mode = m; save(); render();
    if (m === 'wiring' && tool() !== 'diagram') { var b = $('t-diagram'); if (b) { busy = true; b.click(); busy = false; } }
    if (byUser) { var scr = $('scr-job'), sw = $('sf-switch'); if (sw && scr && !scr.classList.contains('hidden')) { var top = sw.getBoundingClientRect().top, hud = $('hud'), hb = hud ? hud.getBoundingClientRect().bottom : 0; if (top < hb || top > window.innerHeight * .4) window.scrollTo({ top: Math.max(0, window.scrollY + top - hb - 6), behavior: 'auto' }); } }
    requestAnimationFrame(function () { size(); refit(); });
  }
  function render() {
    var b = document.body; MODES.forEach(function (m) { b.classList.toggle('sf-' + m, m === mode && m !== 'both'); });
    b.classList.toggle('sf-on', mode !== 'both'); b.dataset.sf = mode;
    var w = $('sf-switch'); if (w) w.querySelectorAll('button[data-sf]').forEach(function (x) { var on = x.dataset.sf === mode; x.setAttribute('aria-checked', on ? 'true' : 'false'); x.tabIndex = on ? 0 : -1; x.classList.toggle('on', on); });
    // a column left with nothing to show folds away; the column holding the chosen section comes first
    var main = mode === 'car' ? $('car-stage') : (mode === 'wiring' || mode === 'tools') ? $('panel-host') : null;
    document.querySelectorAll('#scr-job .job-grid > div').forEach(function (c) {
      c.classList.remove('sf-empty', 'sf-main'); if (mode === 'both') return;
      var any = [].some.call(c.children, function (k) { return getComputedStyle(k).display !== 'none'; });
      if (!any) c.classList.add('sf-empty'); if (main && c.contains(main)) c.classList.add('sf-main');
    });
  }
  // the chosen section takes the height left between the HUD + switch and the tool tray
  function size() {
    var r = document.documentElement; if (mode === 'both') { r.style.removeProperty('--sf-stage-h'); r.style.removeProperty('--sf-sheet-h'); return; }
    var hud = $('hud'), tray = $('tray'), sw = $('sf-switch');
    var top = (hud ? hud.getBoundingClientRect().height : 56) + (sw ? sw.offsetHeight + 8 : 54);
    var tb = tray && getComputedStyle(tray).display !== 'none' ? tray.getBoundingClientRect().height : 0;
    var kb = $('keybar'), kh = kb && getComputedStyle(kb).display !== 'none' ? kb.offsetHeight + 8 : 0;
    var room = window.innerHeight - top - tb - 24;
    if (mode === 'car') { var cs = $('car-stage'), bar = cs && cs.querySelector('.cs-bar'), bh = (bar ? bar.offsetHeight : 46) + 30, w = cs ? cs.clientWidth : window.innerWidth;
      r.style.setProperty('--sf-stage-h', Math.round(Math.max(180, Math.min(room - kh - bh, w * 420 / 964 + 12))) + 'px'); }
    if (mode === 'wiring') { var sh = $('sheet-wrap'); if (sh && sw && sh.offsetParent !== null) { var hb = hud ? hud.getBoundingClientRect().bottom : 56, above = sh.getBoundingClientRect().top - sw.getBoundingClientRect().top;
      r.style.setProperty('--sf-sheet-h', Math.round(Math.max(260, window.innerHeight - hb - 6 - above - tb - 12)) + 'px'); } }
  }
  function refit() { if ((mode === 'wiring' || mode === 'both' || mode === 'tools') && tool() === 'diagram') { var f = $('z-fit'); if (f) f.click(); } }
  function init() {
    load();
    var tries = 0, t = setInterval(function () { if (build() || ++tries > 60) { clearInterval(t); render(); if (mode === 'wiring' && tool() !== 'diagram') set('wiring', false); size(); } }, 120);
    // a new job resets the tool to none: keep the chosen mode, re-open the wiring tool when that is the mode
    var scr = $('scr-job'); if (scr && window.MutationObserver) new MutationObserver(function () { if (!scr.classList.contains('hidden')) setTimeout(function () { render(); if (mode === 'wiring' && tool() !== 'diagram') set('wiring', false); size(); }, 60); }).observe(scr, { attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.GDPSection = { set: function (m) { set(m, true); }, mode: function () { return mode; }, modes: MODES.slice() };
})();
