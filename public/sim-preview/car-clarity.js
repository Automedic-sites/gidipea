/* Gidipea Shop Bay: car view clarity, collapse + clear view (CAR-CLARITY-01, 2026-12-05).
   What: the founder (iPad) found the job screen jumbled around the car. Every panel and overlay around the car gets a clear
   minimize control (>= 46 px) and collapses to one slim bar (or chip) that restores it with one tap; nothing is removed,
   hints, safety notes and spec citations stay in the page. A "Clear view" button on the car stage bar collapses everything
   at once so only the car (and the app's HUD + tool hotbar) shows, and makes the car stage taller; tapping it again (or
   picking a tool) brings the previous layout back. State is remembered for the browser session (sessionStorage "gdp-cc").
   Regions: ticket (job card), torque (Torque's tip + Ask), key (key positions), tool (the tool panel area), next (the next
   action bar), reading (the floating readout), lamps (dash warning lamps on the stage), plate (build plate), legend (the
   meter's symbol legend).
   Who uses it: loaded by sim-preview/index.html after hd-tools.js; reads the DOM built by sim.js, adaptive.js, gameux.js,
   readout.js and car-stage.js and only adds controls and classes. window.GDPClarity for tests. Styles: car-clarity.css. */
(function () {
  'use strict';
  var KEY = 'gdp-cc', st = { min: {}, clear: 0, pre: null };
  function $(id) { return document.getElementById(id); }
  function load() { try { var v = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (v && v.min) st = v; } catch (e) { /* private mode */ } }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } }
  function txt(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function vis(el) { return el && !el.classList.contains('hidden'); }
  var MINUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  var PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';

  // ---- regions: id -> title, the elements it hides, where its minimize button goes, the one-line summary on its bar
  var R = {
    ticket: { t: 'Job card', els: function () { return [$('ticket')]; }, btnIn: function () { return document.querySelector('#ticket .tk-head'); },
      sum: function () { return vis($('tk-closed')) ? txt($('tk-closed-txt')) + ' · Next customer inside' : txt($('tk-ro')) + ' · ' + txt($('tk-quote')); } },
    torque: { t: "Torque's tip", els: function () { return [$('torque-row'), $('b-ask')]; }, btnIn: function () { return $('torque-row'); },
      sum: function () { return txt($('bubble')); } },
    key: { t: 'Key', els: function () { return [$('keybar')]; }, btnIn: function () { return $('keybar'); },
      sum: function () { var b = document.querySelector('#keyseg button.on'); return b ? (b.title || txt(b)) : ''; } },
    tool: { t: 'Tool', els: function () { return [$('panel-host')]; }, btnIn: function () { return $('panel-host'); },
      sum: function () { var p = document.querySelector('#panel-host > .panel:not(.hidden)'); return p ? (p.getAttribute('aria-label') || (p.id === 'p-empty' ? 'Your move: grab a tool from the tray' : '')) : ''; } }
  };
  var CHIPS = ['next', 'reading', 'lamps', 'plate', 'legend']; // these collapse in place (no separate bar)
  var ALL = Object.keys(R).concat(CHIPS);

  function mkBtn(cls, id, label, expanded) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'cc-min ' + (cls || ''); b.dataset.cc = id;
    b.setAttribute('aria-expanded', expanded ? 'true' : 'false'); b.setAttribute('aria-label', label); b.title = label; b.innerHTML = MINUS; return b;
  }
  function build() {
    Object.keys(R).forEach(function (id) {
      var r = R[id], els = r.els().filter(Boolean), into = r.btnIn(); if (!els.length || !into) return;
      if (!into.querySelector('.cc-min[data-cc="' + id + '"]')) {
        var b = mkBtn('cc-in-' + id, id, 'Minimize: ' + r.t, true); b.setAttribute('aria-controls', els[0].id);
        if (id === 'ticket' && $('tk-more')) into.insertBefore(b, $('tk-more')); else into.appendChild(b);
      }
      if (!document.querySelector('.cc-bar[data-cc="' + id + '"]')) {
        var bar = document.createElement('button'); bar.type = 'button'; bar.className = 'cc-bar'; bar.dataset.cc = id; bar.hidden = true;
        bar.setAttribute('aria-expanded', 'false'); bar.setAttribute('aria-controls', els[0].id);
        bar.innerHTML = '<span class="cc-t">' + r.t + '</span><span class="cc-s"></span><span class="cc-plus" aria-hidden="true">' + PLUS + '</span><span class="cc-sr">Show</span>';
        els[0].parentNode.insertBefore(bar, els[0]); r.bar = bar;
      }
    });
    // next action bar (gameux.js)
    var act = $('gx-act');
    if (act && !act.querySelector('.cc-min')) { var nb = mkBtn('cc-in-next', 'next', 'Minimize: next action', true); nb.setAttribute('aria-controls', 'gx-next'); act.appendChild(nb); }
    // readout window (readout.js): minimize sits next to Hide, in its own grid cell
    var ro = $('ro'), rx = $('ro-x');
    if (ro && rx && !ro.querySelector('.cc-rox')) {
      var w = document.createElement('span'); w.className = 'cc-rox'; rx.parentNode.insertBefore(w, rx);
      var rb = mkBtn('cc-in-reading', 'reading', 'Minimize: reading window', true); w.appendChild(rb); w.appendChild(rx);
    }
    // meter symbol legend: a native <details> (open by default), remembered
    var lg = document.querySelector('#p-meter .m-legend');
    if (lg && !(lg.parentNode && lg.parentNode.classList.contains('cc-legend'))) {
      var d = document.createElement('details'); d.className = 'cc-legend'; d.dataset.cc = 'legend'; d.open = true;
      var s = document.createElement('summary'); s.textContent = 'Symbols'; d.appendChild(s); lg.parentNode.insertBefore(d, lg); d.appendChild(lg);
      d.addEventListener('toggle', function () { if (d.__sync) return; set('legend', !d.open, true); });
    }
    stageBits();
  }
  // car stage: Clear view button in its bar; lamps + plate minimize (lamps are re-rendered by car-stage.js, so the button is
  // a sibling placed just before the lamp cluster, wherever car-stage.js moves the cluster)
  function stageBits() {
    var cs = $('car-stage'), bar = cs && cs.querySelector('.cs-bar'); if (!bar) return;
    if (!$('cc-clear')) {
      var c = document.createElement('button'); c.type = 'button'; c.id = 'cc-clear'; c.className = 'cs-btn cc-clear'; c.setAttribute('aria-pressed', 'false');
      c.setAttribute('aria-label', 'Clear view: hide everything but the car'); c.title = 'Clear view: hide everything but the car';
      c.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Clear view</span>';
      var hd = $('cs-hdt'); bar.insertBefore(c, hd || $('cs-all'));
      c.addEventListener('click', function () { clearView(!st.clear); });
    }
    var dash = $('cs-dash');
    if (dash) {
      var lb = $('cc-lamps');
      if (!lb) { lb = mkBtn('cc-lamps', 'lamps', 'Minimize: dash warning lamps', true); lb.id = 'cc-lamps'; }
      if (lb.nextSibling !== dash) dash.parentNode.insertBefore(lb, dash);
      lb.classList.toggle('inbar', dash.classList.contains('inbar'));
      lb.hidden = !st.min.lamps && getComputedStyle(dash).display === 'none';
    }
    var pl = $('cs-plate');
    if (pl && !$('cc-plate')) { var pb = mkBtn('cc-plate', 'plate', 'Minimize: build plate', true); pb.id = 'cc-plate'; pl.parentNode.insertBefore(pb, pl); }
  }

  // ---- apply state
  function lampSum() { var n = document.querySelectorAll('#cs-dash .cs-wl.lit').length, cl = $('cs-dash') && $('cs-dash').getAttribute('data-cluster'); return cl === 'dark' ? 'cluster dark' : n ? n + ' lit' : ''; }
  function render() {
    build();
    Object.keys(R).forEach(function (id) {
      var r = R[id], m = !!st.min[id], bar = document.querySelector('.cc-bar[data-cc="' + id + '"]');
      r.els().filter(Boolean).forEach(function (e) { e.classList.toggle('cc-hide', m); });
      if (bar) { bar.hidden = !m; if (m) { var cs0 = bar.querySelector('.cc-s'), sv = r.sum() || ''; if (cs0.textContent !== sv) cs0.textContent = sv; } }
      document.querySelectorAll('.cc-min[data-cc="' + id + '"]').forEach(function (b) { b.setAttribute('aria-expanded', m ? 'false' : 'true'); });
    });
    var body = document.body;
    body.classList.toggle('cc-next-min', !!st.min.next);
    var ro = $('ro'); if (ro) ro.classList.toggle('cc-min-ro', !!st.min.reading);
    var cs = $('car-stage');
    if (cs) { cs.classList.toggle('cc-lamps-min', !!st.min.lamps); cs.classList.toggle('cc-plate-min', !!st.min.plate); }
    CHIPS.forEach(function (id) {
      var m = !!st.min[id];
      document.querySelectorAll('.cc-min[data-cc="' + id + '"]').forEach(function (b) {
        b.setAttribute('aria-expanded', m ? 'false' : 'true'); var ic = m ? PLUS : MINUS; if (b.__ic !== ic) { b.innerHTML = ic; b.__ic = ic; }
        var nm = { next: 'next action', reading: 'reading window', lamps: 'dash warning lamps', plate: 'build plate', legend: 'symbol legend' }[id];
        b.setAttribute('aria-label', (m ? 'Show: ' : 'Minimize: ') + nm); b.title = b.getAttribute('aria-label');
        if (id === 'lamps') { var s = m ? lampSum() : ''; b.dataset.sum = s; b.classList.toggle('warn', m && !!s); }
        if (id === 'next') b.dataset.lbl = m ? 'Next' : '';
      });
    });
    var lg = document.querySelector('details.cc-legend'); if (lg && lg.open === !!st.min.legend) { lg.__sync = 1; lg.open = !st.min.legend; lg.__sync = 0; }
    body.classList.toggle('cc-clear', !!st.clear);
    var c = $('cc-clear'); if (c) { c.setAttribute('aria-pressed', st.clear ? 'true' : 'false'); var sp = c.querySelector('span'), lt = st.clear ? 'Show all' : 'Clear view'; if (sp.textContent !== lt) sp.textContent = lt; }
    sizeStage();
  }
  // Clear view: the stage grows to the room left between the HUD and the tool hotbar (the car fits by width, so this mostly
  // matters on landscape, where the stage spans the whole width)
  function sizeStage() {
    var root = document.documentElement, cs = $('car-stage');
    if (!st.clear || !cs) { root.style.removeProperty('--cc-stage-h'); return; }
    var hud = $('hud'), tray = $('tray'), top = hud ? hud.getBoundingClientRect().bottom : 0, tb = tray && getComputedStyle(tray).display !== 'none' ? tray.getBoundingClientRect().height : 0;
    var trk = $('gx-trk'), tk = trk && trk.offsetParent !== null && trk.getBoundingClientRect().top >= top - 1 ? trk.getBoundingClientRect().height : 0;
    var bar = cs.querySelector('.cs-bar'), bh = bar ? bar.offsetHeight : 46, w = cs.clientWidth || window.innerWidth;
    var room = window.innerHeight - top - tk - tb - bh - 28, want = w * 420 / 964 + 12;
    root.style.setProperty('--cc-stage-h', Math.round(Math.max(160, Math.min(room, want))) + 'px');
  }
  function set(id, min, byUser) {
    if (min) st.min[id] = 1; else delete st.min[id];
    if (byUser && st.clear && !min) { st.clear = 0; st.pre = null; } // showing one thing ends Clear view (the rest stay as they are)
    save(); render(); kick();
  }
  function clearView(on) {
    if (on) { st.pre = JSON.parse(JSON.stringify(st.min)); ALL.forEach(function (id) { st.min[id] = 1; }); st.clear = 1; }
    else { st.min = st.pre || {}; st.pre = null; st.clear = 0; }
    save(); render(); kick();
    if (on) { var cs = $('car-stage'); if (cs) try { cs.scrollIntoView({ block: 'nearest' }); } catch (e) { /* old Safari */ } }
  }
  // let the car stage refit (its ResizeObserver does) and the HUD re-measure after a layout change
  function kick() { setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 30); }

  function init() {
    load(); build(); render();
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.cc-min,.cc-bar'); if (!b) {
        // picking a tool from the hotbar (or the next action pressing one) brings the tool area back and ends Clear view
        var t = e.target.closest && e.target.closest('#tray .tool, #tray [id^="t-"]');
        if (t && (st.min.tool || st.clear)) { if (st.clear) { st.clear = 0; st.min = st.pre || {}; st.pre = null; } delete st.min.tool; save(); render(); kick(); }
        return;
      }
      var id = b.dataset.cc; if (!id) return; e.preventDefault();
      set(id, b.classList.contains('cc-bar') ? false : !st.min[id], true);
    });
    // keep summaries, the lamp button's place and the readout control current as the game redraws things
    var q = 0, later = function () { clearTimeout(q); q = setTimeout(render, 60); };
    if (window.MutationObserver) {
      var mo = new MutationObserver(later);
      ['bubble', 'tk-ro', 'tk-quote', 'tk-closed', 'keyseg', 'panel-host', 'cs-dash', 'car-stage'].forEach(function (id) { var e = $(id); if (e) mo.observe(e, { childList: true, attributes: id !== 'car-stage', subtree: id !== 'car-stage' && id !== 'panel-host', characterData: true }); });
      var ph = $('panel-host'); if (ph) mo.observe(ph, { attributes: true, attributeFilter: ['data-tool'] });
      var cs = $('car-stage'); if (cs) mo.observe(cs, { childList: true, subtree: true });
      new MutationObserver(function () { if ($('ro') && !$('ro').querySelector('.cc-rox')) later(); }).observe(document.body, { childList: true });
    }
    window.addEventListener('resize', function () { clearTimeout(q); q = setTimeout(render, 80); });
    window.addEventListener('gdp-layout', later);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.GDPClarity = { state: function () { return JSON.parse(JSON.stringify(st)); }, set: function (id, m) { set(id, m, true); }, clear: clearView, regions: ALL.slice() };
})();
