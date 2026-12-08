/* Gidipea Shop Bay: controller + keyboard bindings (GAMEPAD-01, 2026-12-07).
   Why: founder 2026-12-07 01:43 ET: "We want this to be controller compatible too, like a web game."
   What: binds the Shop Bay to the shared input layer gdp-input.js (load this AFTER gdp-input.js, last in index.html):
     - dialogs keep the focus inside them while open, with a first button and a Back (B / Esc) button each:
       badge card #gp-bdlg -> #gp-bok, level up #ov-lvlup -> #lu-ok, payout #ov-win (focus #w-next), comeback #ov-comeback -> #cb-ok,
       give up #ov-giveup -> #gu-no (the safe answer), tour #ov-tut (Back = #tut-skip), fuse boxes #fbx -> #fbx-close,
       quick help #qh -> #qh-close, wiring quick view #qv -> #qv-close, account card #ha-pop, full-screen diagram -> #z-full;
     - B outside a dialog closes the key-position help, the full-screen diagram or the inspection sheet (GDPInspect), otherwise
       it puts the focus on the tool tray;
     - X = tool tray; Y = inspect the car part in focus (GDPInspect sheet), else the scan tool + SCAN (on the bay screen: How to play);
     - LB / RB = previous / next tab (scan tool tabs, wiring sheets, fuse boxes, quick view sheets, level cards, controls card)
       or tool (tray); LT / RT = zoom the car (GDPCarStage) or the wiring diagram (#z-out / #z-in); right stick = pan the car or
       the diagram (or GDPMechBay.shake(dx, dy) when a mechanical bay is loaded); L3 / R3 = whole car / fit the diagram;
     - repairs need a hold (#b-repair, 0.8 s ring); a light rumble when the comeback card opens (if rumble is on);
     - Start menu items "Quick help" and "Back to Shop Bay"; the meter and Circuit Probe cavities (#pb / #pp g[data-pt]) are focusable.
   The game code is not changed: every action presses the same buttons a finger would (GDPInput.activate / element.click()),
   so scoring, shop time and work notes stay exactly as they are. Who uses it: sim-preview/index.html. Reference: CONTROLLER.md. */
(function () {
  'use strict';
  var I = window.GDPInput; if (!I) return;
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function $(id) { return document.getElementById(id); }
  function shown(el) { if (!el || !el.isConnected) return false; if (el.hidden || el.classList.contains('hidden')) return false; var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; }
  function click(id) { var b = typeof id === 'string' ? $(id) : id; if (b && !b.disabled) { b.click(); return true; } return false; }
  function inJob() { var j = $('scr-job'); return !!(j && !j.classList.contains('hidden')); }
  function onBay() { var b = $('scr-bay'); return !!(b && !b.classList.contains('hidden')); }
  function inDialog() { return I.scopeEl() !== document.body || I.helpOpen() || I.menuOpen(); }
  function sim() { return window.__sim; }
  function tool() { var s = sim(); return s && s.state ? s.state.tool : null; }
  function later(fn, ms) { setTimeout(fn, ms || 60); }

  // ---------------------------------------------------------------- dialogs (focus stays inside; B / Esc = their Back button)
  // esc: only where the page has no Escape of its own (sim.js / gameux.js / signin.js / gdp-player.js already close the rest)
  I.scope('#gp-bdlg', { first: '#gp-bok', back: '#gp-bok', priority: 60 });
  I.scope('#ov-tut', { first: '#tut-next', back: '#tut-skip', priority: 55 });
  I.scope('#ov-lvlup', { first: '#lu-ok', back: '#lu-ok', priority: 50 });
  I.scope('#ov-comeback', { first: '#cb-ok', back: '#cb-ok', priority: 45 });
  I.scope('#ov-giveup', { first: '#gu-no', back: '#gu-no', priority: 45 });
  I.scope('#ha-pop', { back: function () { click('hud-acct'); }, priority: 42 });
  I.scope('#qh', { first: '#qh-close', back: '#qh-close', priority: 40 });
  I.scope('#ov-win', { first: '#w-next', priority: 35 });
  I.scope('#fbx', { first: '#fbx-close', back: '#fbx-close', priority: 30 });
  I.scope('#p-diagram.dia-full', { back: '#z-full', priority: 26 });
  I.scope('#qv', { first: '#qv-close', back: '#qv-close', priority: 24 });

  // the meter / Circuit Probe connector faces: every cavity is a focus target (they already take Enter / Space themselves)
  I.focusable('#pb g[data-pt]'); I.focusable('#pp g[data-pt]');

  // repairs: hold to confirm, so a stray press never swaps a part
  I.hold('#b-repair', { ms: 800, label: 'Hold to repair', what: 'the repair' });

  // help card wording for this game
  I.describe('tools', 'Tool tray');
  I.describe('info', 'Inspect the part in focus, or scan for codes');
  I.describe('tabs', 'Previous / next tool or tab');
  I.describe('pan', 'Pan the car or the diagram');
  I.describe('recenter', 'Whole car / fit the diagram');
  I.describe('back', 'Back / close (else: tool tray)');

  // ---------------------------------------------------------------- Start menu items
  I.menuItem({ id: 'quickhelp', label: 'Quick help', run: function () { var q = $('qh'); if (q && q.classList.contains('hidden')) click('b-help'); later(function () { if (I.mode() !== 'touch' && shown($('qh-close'))) I.focus($('qh-close')); }, 80); } });
  I.menuItem({ id: 'bay', label: 'Back to Shop Bay', when: inJob, run: function () { click('b-home'); } });

  // ---------------------------------------------------------------- B: back
  function trayFocus() {
    var t = document.querySelector('#tray .tool.on') || $('t-meter');
    if (t && shown(t)) { I.focus(t); return true; }
    return false;
  }
  I.on('back', function () {
    if (inDialog()) return false; // overlays + dialogs: gdp-input closes them through their Back button
    var kb = $('kb-help'); if (shown(kb)) { click('b-keyhelp'); later(function () { I.focus($('b-keyhelp')); }); return true; }
    var pd = $('p-diagram'); if (pd && pd.classList.contains('dia-full')) { click('z-full'); return true; }
    var us = $('uxi-sheet'); if (us && !us.classList.contains('hidden') && window.GDPInspect) { window.GDPInspect.close(); later(function () { I.ensureFocus(true); }); return true; }
    if (inJob()) return trayFocus();
    if (onBay()) { var n = $('b-next'); if (n && !n.disabled) I.focus(n); return true; }
    return false;
  });

  // ---------------------------------------------------------------- X: tool tray
  I.on('tools', function () {
    if (inDialog()) return false;
    if (inJob()) { trayFocus(); return true; }
    return false;
  });

  // ---------------------------------------------------------------- Y: inspect the part in focus, else scan tool + SCAN
  function partOf(el) {
    if (!el) return null;
    if (el.matches && el.matches('.cs-hs circle[data-part], .uxi-chip[data-part]')) return el.getAttribute('data-part');
    var c = el.closest && el.closest('.uxi-chip[data-part]'); return c ? c.getAttribute('data-part') : null;
  }
  I.on('info', function () {
    if (inDialog()) return false;
    if (onBay()) { click('b-howto'); later(function () { if (shown($('qh-close'))) I.focus($('qh-close')); }, 80); return true; }
    if (!inJob()) return false;
    var id = partOf(I.focused());
    if (id) {
      var G = window.GDPInspect;
      if (G && G.mode() !== 'off') {
        G.open(id);
        later(function () { var b = document.querySelector('#uxi-sheet:not(.hidden) .uxi-t.next .uxi-btn[data-tp], #uxi-sheet:not(.hidden) .uxi-btn[data-tp], #uxi-sheet:not(.hidden) button'); if (b) I.focus(b); }, 160);
      } else I.activate(I.focused());
      return true;
    }
    if (tool() !== 'scan') click('t-scan');
    later(function () {
      var s = sim(), b = $('b-scan');
      if (s && s.state && !s.state.scan && b && !b.disabled) b.click();
      if (b) I.focus(b);
    }, 120);
    return true;
  });

  // ---------------------------------------------------------------- LB / RB: tabs or tools
  function tabset() {
    var sc = I.scopeEl();
    if (I.helpOpen()) return [].slice.call(document.querySelectorAll('#gdp-help [data-gdp-kind]'));
    if (I.menuOpen()) return null;
    if (sc && sc.id === 'fbx') return [].slice.call(document.querySelectorAll('#fbx-tabs .chip'));
    if (sc && sc.id === 'qv') return [].slice.call(document.querySelectorAll('#qv-tabs .chip'));
    if (sc && sc.id === 'ov-win') return [].slice.call(document.querySelectorAll('#w-lvlpick button'));
    if (sc && sc.id === 'p-diagram') return [].slice.call(document.querySelectorAll('#sheet-tabs .chip'));
    if (sc !== document.body) return null;
    if (onBay()) return [].slice.call(document.querySelectorAll('#levels .lvl-card'));
    if (!inJob()) return null;
    var f = I.focused(), t = tool();
    // tabs of the open tool when the focus is in that tool's panel (or not in the tray); otherwise the tools themselves
    var inTray = f && f.closest && f.closest('#tray');
    if (!inTray && t === 'scan') return [].slice.call(document.querySelectorAll('#p-scan .st-tab'));
    if (!inTray && t === 'diagram') { var d = [].slice.call(document.querySelectorAll('#sheet-tabs .chip')); if (d.length > 1) return d; }
    return [].slice.call(document.querySelectorAll('#tray .tool'));
  }
  function isOn(b) { return b.classList.contains('on') || b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-pressed') === 'true'; }
  function cycle(step) {
    var list = tabset(); if (!list) return false;
    list = list.filter(shown); if (!list.length) return true;
    var i = -1; list.forEach(function (b, k) { if (i < 0 && isOn(b)) i = k; });
    if (i < 0) { var f = I.focused(); i = list.indexOf(f); }
    var n = list[((i < 0 ? (step > 0 ? -1 : 0) : i) + step + list.length) % list.length];
    I.activate(n);
    later(function () { var again = n.isConnected ? n : null; if (!again) { var l2 = tabset(); again = l2 && l2.filter(isOn)[0]; } if (again && shown(again)) I.focus(again); I.rumble('tick'); }, 90);
    return true;
  }
  I.on('prev', function () { return cycle(-1); });
  I.on('next', function () { return cycle(1); });

  // ---------------------------------------------------------------- view target: the car or the wiring diagram
  function CS() { return window.GDPCarStage; }
  function carVisible() { var h = $('car-stage'); if (!inJob() || !h) return false; var r = h.getBoundingClientRect(); return r.width > 40 && r.height > 40 && r.bottom > 0 && r.top < window.innerHeight && getComputedStyle(h).display !== 'none'; }
  function diaVisible() { var p = $('p-diagram'); return inJob() && p && !p.classList.contains('hidden') && shown($('sheet-wrap')); }
  function viewTarget() {
    if (I.helpOpen() || I.menuOpen()) return null;
    var sc = I.scopeEl();
    if (sc && sc.id === 'p-diagram') return 'diagram';
    if (sc && sc.id === 'qv') return 'qv';
    if (sc !== document.body) return null;
    var f = I.focused();
    if (f && f.closest && f.closest('#p-diagram') && diaVisible()) return 'diagram';
    if (f && f.closest && f.closest('#car-stage') && carVisible()) return 'car';
    if (document.body.classList.contains('sf-wiring') && diaVisible()) return 'diagram';
    if (carVisible()) return 'car';
    if (diaVisible()) return 'diagram';
    return null;
  }

  // ---------------------------------------------------------------- LT / RT: zoom
  var zt = null, zLast = 0, carZ = false;
  function carZoomBy(k) {
    var c = CS(), v = c && c.view(); if (!v) return;
    var z = Math.max(1, Math.min(v.zmax || 6, v.z * k)); c.live(v.x, v.y, z); carZ = true;
  }
  function carSettle() { var c = CS(); if (carZ && c) { c.settle(); carZ = false; if (window.GDPTouchPan) window.GDPTouchPan.sync(); } }
  I.on('zoom', function (d) {
    if (d.phase === 'end') { carSettle(); zt = null; return true; }
    var t = d.phase === 'start' || d.phase === 'step' ? (zt = viewTarget()) : zt;
    if (!t) return d.phase === 'step' ? false : true;
    var now = performance.now();
    if (t === 'car') {
      if (d.phase === 'step') { carZoomBy(d.dir > 0 ? 1.35 : 1 / 1.35); carSettle(); }
      else carZoomBy(1 + d.dir * (0.012 + 0.03 * (d.value || 1)));
    } else if (t === 'diagram') {
      if (d.phase === 'step' || d.phase === 'start' || now - zLast > 220) { zLast = now; click(d.dir > 0 ? 'z-in' : 'z-out'); }
    } else if (t === 'qv') {
      if (d.phase === 'step' || d.phase === 'start') click('qv-zoom');
    }
    return true;
  });

  // ---------------------------------------------------------------- right stick (Shift + arrows): pan / orbit
  var pt = null, carP = false;
  function scroller(t) { return t === 'qv' ? $('qv-sheet') : $('sheet-wrap'); }
  I.on('pan', function (d) {
    var MB = window.GDPMechBay;
    if (MB && typeof MB.shake === 'function' && (typeof MB.active !== 'function' || MB.active())) { if (d.phase !== 'end') MB.shake(d.x, d.y); return true; }
    if (d.phase === 'end') { if (carP) { carP = false; var c0 = CS(); if (c0) c0.settle(); } pt = null; return true; }
    var t = d.phase === 'start' || d.phase === 'step' ? (pt = viewTarget()) : pt;
    if (!t) return d.phase === 'step' ? false : true;
    var px = d.phase === 'step' ? 70 : 16;
    if (t === 'car') {
      var c = CS(), v = c && c.view(); if (!v) return true;
      var s = (v.fit || 1) * v.z; c.live(v.x + d.x * px / s, v.y + d.y * px / s, v.z); carP = true;
      if (d.phase === 'step') { c.settle(); carP = false; }
    } else {
      var w = scroller(t); if (w) { w.scrollLeft += d.x * px * 1.2; w.scrollTop += d.y * px * 1.2; }
    }
    return true;
  });

  // ---------------------------------------------------------------- L3 / R3 (R): recenter
  I.on('recenter', function () {
    var t = viewTarget(); if (!t) return false;
    if (t === 'car') { if (window.GDPTouchPan) window.GDPTouchPan.fit(); else if (CS()) CS().overview(); return true; }
    if (t === 'diagram') { click('z-fit'); return true; }
    return false;
  });

  // ---------------------------------------------------------------- repair steps: the ring follows the flow 1 -> 2 -> 3 -> repair
  // (with a controller or keys only; touch is untouched). Category -> its system chips (or the list); part -> its action chips;
  // action -> the repair button, so a pad player never has to hunt for the next step under the tray.
  document.addEventListener('click', function (e) {
    if (I.mode() === 'touch' || !e.target.closest) return;
    var next = null;
    if (e.target.closest('#r-cats .cat')) next = function () { return document.querySelector('#r-sys .chip.on') || document.querySelector('#r-list .ck'); };
    else if (e.target.closest('#r-list .ck')) next = function () { return document.querySelector('#r-acts .chip.on') || document.querySelector('#r-acts .chip'); };
    else if (e.target.closest('#r-acts .chip')) next = function () { var b = $('b-repair'); return b && !b.disabled ? b : null; };
    if (!next) return;
    later(function () { var el = next(); if (el && shown(el)) I.focus(el); }, 140);
  }, true); // capture: the game re-renders these lists in its own click handler, so read the target before it is replaced

  // ---------------------------------------------------------------- rumble when the comeback card opens
  var cb = $('ov-comeback');
  if (cb && window.MutationObserver) {
    var was = cb.classList.contains('hidden');
    new MutationObserver(function () { var h = cb.classList.contains('hidden'); if (was && !h) I.rumble('comeback'); was = h; }).observe(cb, { attributes: true, attributeFilter: ['class'] });
  }

  window.GDPInputShopBay = { tabset: tabset, viewTarget: viewTarget, reducedMotion: function () { return RM.matches; } };
})();
