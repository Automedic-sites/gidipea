/* Gidipea input layer: game controllers + keyboard (GAMEPAD-01, 2026-12-07).
   Why: founder 2026-12-07 01:43 ET: "We want this to be controller compatible too, like a web game."
   What: one small, reusable layer that turns a game controller (standard Gamepad API, navigator.getGamepads(), 'standard'
   mapping: Xbox, PlayStation DualShock / DualSense, Switch Pro, most generic pads) and the keyboard into the same named
   actions, and gives every page console-style focus navigation:
     - spatial focus: D-pad / left stick / arrows / WASD move a visible focus ring to the nearest control in that direction
       (buttons, links, chips, car hotspots, wiring test points, pins and wires, menus, sheets). Dialogs keep the focus inside
       them while open; when a control disappears the focus moves to the next sensible one (never lost, never trapped);
     - A = select (tap), B = back / close, X = tools, Y = info, LB / RB = previous / next, LT / RT = zoom out / in,
       right stick = pan (and orbit, for a 3D view), L3 / R3 = recenter, Start = menu, Select / View = controls overlay;
     - hold-to-confirm for risky buttons (GDPInput.hold(selector)), with a progress ring;
     - button glyphs drawn as original, simple SVG shapes per pad family (no logos): Xbox-style letters, PlayStation-style
       shapes, Switch-style letters (by position: the bottom button reads B), generic = position dots;
     - optional light rumble (vibrationActuator) through GDPInput.rumble(); off under prefers-reduced-motion and when the
       player turns it off in the menu (pref "padRumble" in GDPPrefs, so it follows a signed-in player);
     - connect / disconnect toast; html.gdp-in-pad / gdp-in-key / gdp-in-nav classes (hide touch-only hints in CSS); any
       touch / mouse / pen press returns to touch mode (ring hidden).
   Subscribe API (full reference: CONTROLLER.md at the source root):
     GDPInput.on(action, fn, {priority}) -> unsubscribe. fn(detail) returns true to consume (stop lower handlers and the
       built-in default). Actions: nav {dir}, select, back, tools, info, prev, next, zoom {dir:-1|1, value, phase},
       pan {x, y, phase}, recenter, menu, help, release {action}, plus 'mode' {mode}, 'pad' {connected, kind, id}.
     GDPInput.focus(el) / .focused() / .move(dir) / .activate(el) / .mode() / .pad() / .glyph(name[, kind]) / .rumble(kind)
     GDPInput.hold(selector, {ms, label}) / .scope(selector, {back}) / .menuItem({id, label, run}) / .help(true|false)
     GDPInput.candidates(extraSelector) / .describe(action, label) for the help overlay rows.
     window 'gdp-input' CustomEvent mirrors every action for loose listeners.
   Who uses it: sim-preview/index.html loads it (after the game scripts) with gdp-input.css; gdp-input-shopbay.js binds the
   Shop Bay. Other modules (Signal Bay, mechanical tests, a 3D view) subscribe the same way. iPad Safari supports
   controllers (iPadOS 13+); the automated tests here run in Chromium only, with a mocked navigator.getGamepads(). */
(function (root) {
  'use strict';
  if (root.GDPInput) return;
  var doc = root.document;
  var RM = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function $(id) { return doc.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ------------------------------------------------------------------ state
  var mode = 'touch', padIdx = -1, padId = '', kind = 'xbox', subs = {}, holdSel = [], scopes = [], menuItems = [], labels = {};
  var cur = null, lastRect = null, lastScope = null, scopeMemo = [], ring = null, badge = null, toastEl = null, toastT = 0, frameOn = false;
  var hold = null, holdSaid = null, prevBtn = [], prevAxes = [], rep = {}, panOn = false, zoomOn = 0, pollT = 0, helpKind = '';
  // standard mapping indices (W3C Gamepad "standard" layout)
  var B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

  // ------------------------------------------------------------------ subscribe
  function on(action, fn, opt) {
    var list = subs[action] || (subs[action] = []), e = { fn: fn, p: (opt && opt.priority) || 0, n: list.length };
    list.push(e); list.sort(function (a, b) { return b.p - a.p || b.n - a.n; });
    return function () { var i = list.indexOf(e); if (i >= 0) list.splice(i, 1); };
  }
  function emit(action, detail) {
    detail = detail || {}; detail.action = action; detail.mode = mode;
    try { root.dispatchEvent(new CustomEvent('gdp-input', { detail: detail })); } catch (e) { /* old browsers */ }
    var list = (subs[action] || []).slice();
    for (var i = 0; i < list.length; i++) { try { if (list[i].fn(detail) === true) return true; } catch (err) { if (root.console) console.warn('GDPInput handler', action, err); } }
    return dflt(action, detail);
  }

  // ------------------------------------------------------------------ mode
  function setMode(m) {
    if (m === mode) return; mode = m; var h = doc.documentElement;
    h.classList.toggle('gdp-in-pad', m === 'pad'); h.classList.toggle('gdp-in-key', m === 'key'); h.classList.toggle('gdp-in-nav', m !== 'touch');
    if (m === 'touch') { hideRing(); cancelHold(); } else { ensureFocus(); startFrame(); }
    emit('mode', { mode: m });
  }

  // ------------------------------------------------------------------ pad family + glyphs
  function detect(id) {
    id = String(id || '').toLowerCase();
    // vendor ids and maker names first: "Xbox Wireless Controller" must not read as Sony's generic "Wireless Controller" name
    if (/045e|xbox|xinput|x-box|microsoft/.test(id)) return 'xbox';
    if (/054c|playstation|dualshock|dualsense|ps[345]/.test(id)) return 'ps';
    if (/057e|nintendo|pro controller|switch|joy-con/.test(id)) return 'switch';
    if (/wireless controller/.test(id)) return 'ps';
    return 'generic';
  }
  var FAM = { xbox: 'Xbox-style controller', ps: 'PlayStation-style controller', 'switch': 'Switch-style controller', generic: 'Controller' };
  var FACE = { A: 'bottom', B: 'right', X: 'left', Y: 'top' };
  function svgw(inner, w) { return '<svg class="gdp-g" viewBox="0 0 ' + (w || 24) + ' 24" width="' + (w || 24) + '" height="24" aria-hidden="true" focusable="false">' + inner + '</svg>'; }
  function face(btn, k) {
    var pos = FACE[btn], c = '<circle cx="12" cy="12" r="10.5" class="gdp-g-b"/>';
    if (k === 'ps') {
      var sh = pos === 'bottom' ? '<path d="M8 8l8 8M16 8l-8 8" class="gdp-g-s"/>' : pos === 'right' ? '<circle cx="12" cy="12" r="4.6" class="gdp-g-s"/>' :
        pos === 'left' ? '<rect x="7.8" y="7.8" width="8.4" height="8.4" rx=".6" class="gdp-g-s"/>' : '<path d="M12 6.8l5.2 9H6.8z" class="gdp-g-s"/>';
      return svgw(c + sh);
    }
    if (k === 'generic') {
      var P = { top: [12, 6.5], right: [17.5, 12], bottom: [12, 17.5], left: [6.5, 12] }, d = '';
      Object.keys(P).forEach(function (q) { d += '<circle cx="' + P[q][0] + '" cy="' + P[q][1] + '" r="' + (q === pos ? 3.1 : 1.6) + '" class="' + (q === pos ? 'gdp-g-t' : 'gdp-g-d') + '"/>'; });
      return svgw(c + d);
    }
    var L = k === 'switch' ? { bottom: 'B', right: 'A', left: 'Y', top: 'X' }[pos] : btn;
    return svgw(c + '<text x="12" y="16.3" text-anchor="middle" class="gdp-g-t">' + L + '</text>');
  }
  function pill(txt, w) { w = w || 30; return svgw('<rect x="1" y="4" width="' + (w - 2) + '" height="16" rx="8" class="gdp-g-b"/><text x="' + (w / 2) + '" y="15.6" text-anchor="middle" class="gdp-g-t gdp-g-sm">' + txt + '</text>', w); }
  function shoulder(side, trig, k) {
    var t = k === 'ps' ? (trig ? side + '2' : side + '1') : k === 'switch' ? (trig ? 'Z' + side : side) : (trig ? side + 'T' : side + 'B'), w = 30;
    var shape = trig ? '<path d="M5 20V9.5C5 6 8 4 11.5 4h7C22 4 25 6 25 9.5V20z" class="gdp-g-b"/>' : '<rect x="2" y="6" width="26" height="13" rx="5" class="gdp-g-b"/>';
    return svgw(shape + '<text x="15" y="' + (trig ? 16.4 : 16) + '" text-anchor="middle" class="gdp-g-t gdp-g-sm">' + t + '</text>', w);
  }
  function glyph(name, k) {
    k = k || helpKind || kind;
    switch (name) {
      case 'A': case 'B': case 'X': case 'Y': return face(name, k);
      case 'LB': return shoulder('L', false, k); case 'RB': return shoulder('R', false, k);
      case 'LT': return shoulder('L', true, k); case 'RT': return shoulder('R', true, k);
      case 'DPAD': return svgw('<path d="M9 2.5h6v6.5h6.5v6H15v6.5H9V15H2.5V9H9z" class="gdp-g-b"/><path d="M12 5.2l1.8 2.3h-3.6zM12 18.8l1.8-2.3h-3.6zM5.2 12l2.3-1.8v3.6zM18.8 12l-2.3-1.8v3.6z" class="gdp-g-f"/>');
      case 'LS': case 'RS': case 'L3': case 'R3':
        // a stick: the full name (LS / RS, or L3 / R3 when it is pressed in) so it never reads as a single circled letter
        return svgw('<circle cx="12" cy="12" r="11" class="gdp-g-b"/><text x="12" y="15.4" text-anchor="middle" class="gdp-g-t gdp-g-xs">' + name + '</text>' + (name.charAt(1) === '3' ? '<path d="M7 3.4h10" class="gdp-g-s gdp-g-th"/>' : ''));
      case 'START':
        if (k === 'switch') return svgw('<circle cx="12" cy="12" r="9.5" class="gdp-g-b"/><path d="M12 7.5v9M7.5 12h9" class="gdp-g-s gdp-g-w"/>');
        if (k === 'generic') return pill('START', 40);
        return svgw('<rect x="2" y="4" width="20" height="16" rx="8" class="gdp-g-b"/><path d="M7.5 9h9M7.5 12h9M7.5 15h9" class="gdp-g-s"/>');
      case 'SELECT':
        if (k === 'switch') return svgw('<circle cx="12" cy="12" r="9.5" class="gdp-g-b"/><path d="M7.5 12h9" class="gdp-g-s gdp-g-w"/>');
        if (k === 'ps') return svgw('<rect x="2" y="4" width="20" height="16" rx="8" class="gdp-g-b"/><path d="M8 15.5l3-3M12 15.5V11M16 15.5l-3-3" class="gdp-g-s"/>');
        if (k === 'generic') return pill('SELECT', 44);
        return svgw('<rect x="2" y="4" width="20" height="16" rx="8" class="gdp-g-b"/><rect x="7" y="8" width="6.5" height="5.5" rx=".8" class="gdp-g-s"/><rect x="10.5" y="10.5" width="6.5" height="5.5" rx=".8" class="gdp-g-s gdp-g-bk"/>');
    }
    return '';
  }
  function keycap(t) { return '<kbd class="gdp-kbd">' + esc(t) + '</kbd>'; }
  var NAMES = { xbox: { START: 'Menu', SELECT: 'View' }, ps: { START: 'Options', SELECT: 'Create' }, 'switch': { START: 'Plus (+)', SELECT: 'Minus (−)' }, generic: { START: 'Start', SELECT: 'Select' } };

  // ------------------------------------------------------------------ focus candidates
  var BASE = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [tabindex], [role="button"], [role="radio"], [role="tab"], [role="checkbox"], [role="switch"]';
  var SPECIAL = ['.cs-hs circle[data-part]', '#sheet g.tp', '#qv-sheet g.tp', '#sheet [data-pin]', '#qv-sheet [data-pin]', '#sheet .wire-hit', '#qv-sheet .wire-hit', '[data-gdp-focus]'];
  var extra = [];
  function isSpecial(el) { for (var i = 0; i < SPECIAL.length; i++) if (el.matches(SPECIAL[i])) return true; for (i = 0; i < extra.length; i++) if (el.matches(extra[i])) return true; return false; }
  function visible(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
    var cs = root.getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0 && !el.closest('.cs-view')) return false;
    if (el.closest('.hidden, [hidden], [inert]')) return false;
    var v = el.closest('.cs-view'); if (v && v !== el) { var q = v.getBoundingClientRect(); if (r.right < q.left + 2 || r.left > q.right - 2 || r.bottom < q.top + 2 || r.top > q.bottom - 2) return false; }
    return true;
  }
  function eligible(el, sp) {
    if (el.id === 'gdp-ring') return false;
    if (!sp) {
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
      if (el.getAttribute('tabindex') === '-1' && !el.matches('[data-gdp-focus]')) return false;
      if (el.closest('[aria-hidden="true"]')) return false;
      if (el.tagName === 'A' && el.closest('p, li, dd') && !el.classList.contains('btn')) { /* inline text links are fine too */ }
      if (el.matches('[role="radio"]') && el.closest('[role="radiogroup"]') && el.tagName !== 'BUTTON' && el.getAttribute('tabindex') == null) return false;
    }
    if (el.matches('.cs-hs circle.cs-hs-x')) return false; // merged hotspot dots: their ringed representative is picked instead
    return visible(el);
  }
  function scopeEl() {
    for (var i = 0; i < scopes.length; i++) { var s = scopes[i], el = typeof s.sel === 'string' ? doc.querySelector(s.sel) : s.sel; if (el && visible(el)) return el; }
    return doc.body;
  }
  function scopeDef(el) { for (var i = 0; i < scopes.length; i++) { var s = scopes[i], e = typeof s.sel === 'string' ? doc.querySelector(s.sel) : s.sel; if (e === el) return s; } return null; }
  function candidates(sel) {
    var sc = scopeEl(), out = [], seen = new Set();
    var q = BASE + ', ' + SPECIAL.concat(extra).join(', ') + (sel ? ', ' + sel : '');
    sc.querySelectorAll(q).forEach(function (el) {
      if (seen.has(el)) return; seen.add(el);
      var sp = isSpecial(el);
      if (!sp && el.parentElement && el.parentElement.closest('button, a[href], summary') ) return; // nested inside another control
      if (eligible(el, sp)) out.push(el);
    });
    return out;
  }
  function valid(el) { if (!el || !el.isConnected) return false; var sc = scopeEl(); if (sc !== doc.body && !sc.contains(el)) return false; return eligible(el, isSpecial(el)); }

  // ------------------------------------------------------------------ spatial navigation
  function R(el) { var r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; }
  function score(a, c, dir) {
    var prim, gap, ov, off;
    if (dir === 'down') { if (!(c.cy > a.cy + 2 && c.t > a.t + 2)) return null; prim = Math.max(0, c.t - a.b); gap = Math.max(0, c.l - a.r, a.l - c.r); ov = Math.min(c.r, a.r) - Math.max(c.l, a.l); off = Math.abs(c.cx - a.cx); }
    else if (dir === 'up') { if (!(c.cy < a.cy - 2 && c.b < a.b - 2)) return null; prim = Math.max(0, a.t - c.b); gap = Math.max(0, c.l - a.r, a.l - c.r); ov = Math.min(c.r, a.r) - Math.max(c.l, a.l); off = Math.abs(c.cx - a.cx); }
    // left / right stay in the row band: nothing more than ~one screen-row (160 px) above or below, so Right never jumps from a
    // panel up into the car stage or the HUD just because nothing else is further right
    else if ((dir === 'right' || dir === 'left') && Math.max(0, c.t - a.b, a.t - c.b) > 160) return null;
    else if (dir === 'right') { if (!(c.cx > a.cx + 2 && c.l > a.l + 2)) return null; prim = Math.max(0, c.l - a.r); gap = Math.max(0, c.t - a.b, a.t - c.b); ov = Math.min(c.b, a.b) - Math.max(c.t, a.t); off = Math.abs(c.cy - a.cy); }
    else { if (!(c.cx < a.cx - 2 && c.r < a.r - 2)) return null; prim = Math.max(0, a.l - c.r); gap = Math.max(0, c.t - a.b, a.t - c.b); ov = Math.min(c.b, a.b) - Math.max(c.t, a.t); off = Math.abs(c.cy - a.cy); }
    return prim + gap * 3 + off * 0.15 - (ov > 0 ? Math.min(ov, 40) * 0.25 : 0);
  }
  function move(dir) {
    if (!valid(cur)) { ensureFocus(true); if (cur) return cur; }
    var a = cur ? R(cur) : lastRect, list = candidates(), best = null, bs = Infinity, alt = null, as = Infinity;
    if (!a) { setFocus(primary(list)); return cur; }
    // two layers: the page that scrolls, and the bars fixed over it (tool tray, next action, readout window). A move stays in its own
    // layer while that layer has something in that direction, so Down walks the page to its end instead of jumping to a bar that
    // happens to float over the bottom of the screen (X / B jump to the tray any time).
    var lay = cur ? fixedLayer(cur) : false, memoF = new Map();
    list.forEach(function (el) {
      if (el === cur || (cur && (el.contains(cur) || cur.contains(el)))) return; var s = score(a, R(el), dir); if (s == null) return;
      if (fixedLayer(el, memoF) === lay) { if (s < bs) { bs = s; best = el; } } else if (s < as) { as = s; alt = el; }
    });
    best = best || alt;
    if (best) setFocus(best); else bump(dir);
    return cur;
  }
  function fixedLayer(el, memo) {
    for (var e = el; e && e !== doc.body && e.nodeType === 1; e = e.parentElement) {
      if (memo && memo.has(e)) { var v = memo.get(e); if (memo) memo.set(el, v); return v; }
      if (e instanceof Element && root.getComputedStyle(e).position === 'fixed') { if (memo) memo.set(el, true); return true; }
    }
    if (memo) memo.set(el, false); return false;
  }
  function primary(list) {
    list = list || candidates(); var sc = scopeEl(), d = scopeDef(sc), pick = null;
    if (d && d.first) pick = sc.querySelector(d.first);
    if (!pick || list.indexOf(pick) < 0) {
      var pref = ['#gx-next', '[autofocus]', '.btn.go:not(:disabled)', '.btn.huge', '.btn'];
      for (var i = 0; i < pref.length && !pick; i++) { for (var j = 0; j < list.length; j++) if (list[j].matches(pref[i]) && inView(list[j])) { pick = list[j]; break; } }
    }
    // the screen's main action below the fold (e.g. Next customer on a phone) beats whatever small control happens to be in view
    if (!pick) for (var m = 0; m < list.length; m++) if (list[m].matches('.btn.go:not(:disabled), .btn.huge:not(:disabled)')) { pick = list[m]; break; }
    if (!pick) for (var k = 0; k < list.length; k++) if (inView(list[k])) { pick = list[k]; break; }
    return pick || list[0] || null;
  }
  function inView(el) { var r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < root.innerHeight && r.right > 0 && r.left < root.innerWidth; }
  function nearest(list, a) {
    var best = null, bd = Infinity; if (!a) return null;
    list.forEach(function (el) { var c = R(el), d = Math.hypot(c.cx - a.cx, c.cy - a.cy); if (d < bd) { bd = d; best = el; } }); return best;
  }
  function insets() {
    var cs = root.getComputedStyle(doc.documentElement), top = parseFloat(cs.getPropertyValue('--hud-h')) || 0, bot = parseFloat(cs.getPropertyValue('--gx-bottom')) || 0;
    var hud = $('hud'); if (hud && !top) { var hr = hud.getBoundingClientRect(); if (root.getComputedStyle(hud).position === 'sticky' || root.getComputedStyle(hud).position === 'fixed') top = Math.max(0, hr.bottom); }
    return { top: top + 8, bottom: root.innerHeight - bot - 8 };
  }
  function reveal(el) {
    if (!el) return;
    var stage = el.closest('.cs-view');
    var tgt = stage || el;
    if (el.closest('.gdp-card-f, [data-gdp-fixed]')) return; // sticky / fixed: already in view (scrollIntoView would still scroll the card)
    if (!stage) { try { tgt.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* old */ } }
    var sc = scopeEl(); if (sc !== doc.body && root.getComputedStyle(sc).position === 'fixed') return; // dialogs scroll themselves
    var r = tgt.getBoundingClientRect(), I = insets(), fixed = tgt.closest('#tray, #hud, #gx-next, .gx-next, [data-gdp-fixed]');
    if (fixed) return;
    var room = I.bottom - I.top;
    if (r.height > room) { root.scrollBy(0, r.top - I.top); return; }
    if (r.top < I.top) root.scrollBy(0, r.top - I.top);
    else if (r.bottom > I.bottom) root.scrollBy(0, r.bottom - I.bottom);
  }
  function setFocus(el, opt) {
    if (!el) return; cur = el;
    if (!el.matches(BASE) || el.getAttribute('tabindex') == null && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName)) { if (!el.hasAttribute('tabindex')) { el.setAttribute('tabindex', '-1'); el.setAttribute('data-gdp-ti', ''); } }
    // a text field gets the ring but not the caret: arrows / W A S D keep moving, A / Enter starts typing, Esc leaves the field
    if (typing(el)) { var ae = doc.activeElement; if (ae && ae !== doc.body && ae !== el && ae.blur) ae.blur(); else if (ae === el && opt && opt.keepCaret) { /* typing */ } else if (ae === el) el.blur(); }
    else { try { el.focus({ preventScroll: true }); } catch (e) { /* svg in old browsers */ } }
    if (!opt || opt.scroll !== false) reveal(el);
    lastRect = R(el); placeRing();
    var s = scopeEl(); memo(s, el);
  }
  function memo(s, el) { for (var i = 0; i < scopeMemo.length; i++) if (scopeMemo[i][0] === s) { scopeMemo[i][1] = el; return; } scopeMemo.push([s, el]); if (scopeMemo.length > 12) scopeMemo.shift(); }
  function recall(s) { for (var i = 0; i < scopeMemo.length; i++) if (scopeMemo[i][0] === s) return scopeMemo[i][1]; return null; }
  var TWIN = ['data-tp', 'data-id', 'data-part', 'data-pt', 'data-sys', 'data-sheet', 'data-st', 'data-lvl', 'data-cat', 'data-act', 'data-c', 'data-tool', 'data-box', 'data-gdp-mi', 'data-gdp-kind'];
  function twin(old, list) {
    if (old.id) { var byId = doc.getElementById(old.id); if (byId && list.indexOf(byId) >= 0) return byId; }
    var keys = TWIN.filter(function (k) { return old.hasAttribute && old.hasAttribute(k); }); if (!keys.length) return null;
    for (var i = 0; i < list.length; i++) { var c = list[i]; if (c.tagName === old.tagName && keys.every(function (k) { return c.getAttribute(k) === old.getAttribute(k); })) return c; }
    return null;
  }
  function ensureFocus(force) {
    var sc = scopeEl(), changed = sc !== lastScope; lastScope = sc;
    if (!force && !changed && valid(cur)) return;
    var a = doc.activeElement; if (!cur && a && a !== doc.body && valid(a)) { setFocus(a, { scroll: false }); return; }
    if (changed) { var m = recall(sc); if (valid(m)) { setFocus(m); return; } }
    var list = candidates(), pick = null;
    var lostScreen = cur && cur.closest && (!cur.isConnected || (cur.closest('main.screen') && cur.closest('main.screen').classList.contains('hidden')));
    if (cur && !cur.isConnected) pick = twin(cur, list); // the same control, re-rendered (lists, chips, tabs redraw on every pick)
    if (!pick && !changed && !lostScreen && lastRect) pick = nearest(list.filter(inView), lastRect) || nearest(list, lastRect);
    if (!pick) pick = primary(list);
    if (pick) setFocus(pick); else { cur = null; hideRing(); }
  }

  // ------------------------------------------------------------------ ring
  function mkRing() {
    if (ring) return;
    ring = doc.createElement('div'); ring.id = 'gdp-ring'; ring.className = 'gdp-ring'; ring.setAttribute('aria-hidden', 'true');
    ring.innerHTML = '<i class="gdp-ring-c tl"></i><i class="gdp-ring-c tr"></i><i class="gdp-ring-c bl"></i><i class="gdp-ring-c br"></i><span class="gdp-ring-b" id="gdp-ring-b"></span><svg class="gdp-ring-h" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="gdp-ring-ht"/><circle cx="18" cy="18" r="15" class="gdp-ring-hp" id="gdp-ring-hp"/></svg>';
    doc.body.appendChild(ring); badge = ring.querySelector('#gdp-ring-b');
  }
  function placeRing() {
    if (mode === 'touch' || !cur) { hideRing(); return; }
    mkRing(); var r = cur.getBoundingClientRect(), p = r.width < 30 || r.height < 30 ? 5 : 4;
    // kept inside the screen (its halo is 7 px wide), so a control flush with an edge still shows the whole ring
    var W = root.innerWidth, H = root.innerHeight, x0 = Math.max(9, r.left - p), y0 = Math.max(9, r.top - p), x1 = Math.min(W - 9, r.right + p), y1 = Math.min(H - 9, r.bottom + p);
    if (x1 - x0 < 12) { x0 = r.left - p; x1 = r.right + p; } if (y1 - y0 < 12) { y0 = r.top - p; y1 = r.bottom + p; }
    ring.style.transform = 'translate(' + Math.round(x0) + 'px,' + Math.round(y0) + 'px)';
    ring.style.width = Math.round(x1 - x0) + 'px'; ring.style.height = Math.round(y1 - y0) + 'px';
    ring.classList.add('on'); ring.classList.toggle('gdp-ring-small', r.width < 60 || r.height < 30);
    // UI QA (2026-12-07): no button chip on every ring (it sat on neighbouring controls / text). A hold-to-confirm control says so
    // once in the toast strip above the tray, and its ring carries the hold progress dial; the controls card explains the rest.
    var hs = holdOf(cur), want = hs ? (mode === 'pad' ? glyph('A') : keycap('Enter')) + '<span>' + esc(hs.label || 'Hold to confirm') + '</span>' : '';
    if (badge.getAttribute('data-k') !== want) { badge.innerHTML = want; badge.setAttribute('data-k', want); }
    if (hs && holdSaid !== cur) { holdSaid = cur; toast(want, 3200); } else if (!hs) holdSaid = null;
    ring.classList.toggle('gdp-ring-hold', !!hs); ring.classList.toggle('gdp-ring-hl', r.right + 26 > root.innerWidth); // hold dial on the left corner at the screen edge
    // label chip under the ring; beside it (left) when there is no room below (screen edge, or the bottom of the open dialog), so it
    // never sits on the dialog's text; above it only when there is no room on the left either
    var sc = scopeEl(), lim = root.innerHeight; if (sc !== doc.body) lim = Math.min(lim, sc.getBoundingClientRect().bottom); var sr = sc !== doc.body ? sc.firstElementChild || sc : null; if (sr && sr !== sc) lim = Math.min(lim, sr.getBoundingClientRect().bottom);
    var noRoom = r.bottom + 36 > lim, side = noRoom && r.left > 96, up = noRoom && !side;
    ring.classList.toggle('gdp-ring-side', side); ring.classList.toggle('gdp-ring-up', up);
  }
  function hideRing() { if (ring) ring.classList.remove('on'); }
  function bump(dir) { if (!ring || RM.matches) return; ring.setAttribute('data-bump', dir); ring.classList.remove('gdp-bump'); void ring.offsetWidth; ring.classList.add('gdp-bump'); }

  // ------------------------------------------------------------------ activation + hold-to-confirm
  function holdOf(el) { if (!el) return null; for (var i = 0; i < holdSel.length; i++) if (el.matches(holdSel[i].sel)) return holdSel[i]; return null; }
  function activate(el) {
    el = el || cur; if (!el) return false;
    if (el.tagName === 'INPUT' && /^(text|search|number|email|password|tel|url)$/.test(el.type) || el.tagName === 'TEXTAREA') { el.focus(); return true; }
    if (el.tagName === 'SELECT') { el.focus(); try { if (el.showPicker) el.showPicker(); } catch (e) { /* needs a user gesture */ } return true; }
    if (el.closest('.cs-view') && el.namespaceURI === 'http://www.w3.org/2000/svg') {
      var r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, o = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 77, pointerType: 'mouse', isPrimary: true, button: 0 };
      el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o));
      el.dispatchEvent(new MouseEvent('click', o)); return true;
    }
    if (typeof el.click === 'function') el.click();
    else { var q = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: q.left + q.width / 2, clientY: q.top + q.height / 2 })); }
    return true;
  }
  function startHold(el, hs) {
    cancelHold(); var ms = hs.ms || 800, t0 = performance.now();
    hold = { el: el, t0: t0, ms: ms, done: false };
    if (ring) ring.classList.add('gdp-holding');
    (function tick() {
      if (!hold || hold.el !== el) return;
      var k = Math.min(1, (performance.now() - t0) / ms), p = $('gdp-ring-hp'); if (p) p.style.strokeDashoffset = String(94.25 * (1 - k));
      if (k >= 1) { hold.done = true; var e = hold.el; endHoldUI(); hold = null; activate(e); setTimeout(function () { ensureFocus(); }, 60); return; }
      requestAnimationFrame(tick);
    })();
  }
  function endHoldUI() { if (ring) ring.classList.remove('gdp-holding'); var p = $('gdp-ring-hp'); if (p) p.style.strokeDashoffset = '94.25'; }
  function cancelHold(early) {
    if (!hold) return; var hs = holdOf(hold.el); hold = null; endHoldUI();
    if (early) toast((mode === 'pad' ? glyph('A') : keycap('Enter')) + '<span>Keep holding to confirm' + (hs && hs.what ? ' ' + esc(hs.what) : '') + '</span>', 1800);
  }
  function selectDown() {
    if (!valid(cur)) { ensureFocus(true); return; }
    var hs = holdOf(cur); if (hs && !(cur.disabled)) { startHold(cur, hs); return; }
    activate(cur); setTimeout(function () { ensureFocus(); placeRing(); }, 80); setTimeout(function () { ensureFocus(); placeRing(); }, 450);
  }
  function selectUp() { if (hold && !hold.done) cancelHold(true); }

  // ------------------------------------------------------------------ default actions
  function dflt(action, d) {
    switch (action) {
      case 'nav': move(d.dir); return true;
      case 'select': selectDown(); return true;
      case 'release': if (d.of === 'select') selectUp(); return true;
      case 'back': return back();
      case 'help': help(!helpOpen()); return true;
      case 'menu': menu(!menuOpen()); return true;
    }
    return false;
  }
  function back() {
    if (helpOpen()) { help(false); return true; }
    if (menuOpen()) { menu(false); return true; }
    var sc = scopeEl(), d = scopeDef(sc);
    if (d && d.back) { var b = typeof d.back === 'string' ? sc.querySelector(d.back) || doc.querySelector(d.back) : null; if (typeof d.back === 'function') d.back(); else if (b) activate(b); setTimeout(function () { ensureFocus(true); }, 60); return true; }
    return false;
  }

  // ------------------------------------------------------------------ overlays: controls (help) + menu
  var HELP = [
    ['Move', [['nav', 'Move between buttons and parts', ['DPAD', 'LS'], ['↑ ↓ ← →', 'W A S D']]]],
    ['Act', [['select', 'Select (tap)', ['A'], ['Enter', 'Space']], ['hold', 'Hold to confirm a repair', ['A'], ['hold Enter']], ['back', 'Back / close', ['B'], ['Esc']]]],
    ['Tools', [['tools', 'Tool tray', ['X'], ['T']], ['info', 'Scan tool / part info', ['Y'], ['I']], ['tabs', 'Previous / next tool or tab', ['LB', 'RB'], ['Q', 'E']], ['hotbar', 'Pick a tool directly', [], ['1', '2', '3', '4', '5']]]],
    ['View', [['zoom', 'Zoom out / in', ['LT', 'RT'], ['−', '+']], ['pan', 'Pan the car (orbit in 3D)', ['RS'], ['Shift + arrows']], ['recenter', 'Whole car', ['R3'], ['R']]]],
    ['Menus', [['menu', 'Menu (rumble, quick help)', ['START'], ['M']], ['help', 'This controls card', ['SELECT'], ['H', '?']]]]
  ];
  function describe(action, label) { labels[action] = label; }
  function helpOpen() { var h = $('gdp-help'); return !!(h && !h.hidden); }
  function menuOpen() { var h = $('gdp-menu'); return !!(h && !h.hidden); }
  function helpHTML() {
    var k = helpKind || kind, kk = k, rows = '';
    HELP.forEach(function (g) {
      rows += '<tr class="gdp-hg"><th colspan="3" scope="colgroup">' + g[0] + '</th></tr>';
      g[1].forEach(function (r) {
        var pad = r[2].map(function (n) { return glyph(n, kk); }).join('<span class="gdp-or">/</span>') || '<span class="gdp-na">-</span>';
        rows += '<tr><th scope="row">' + esc(labels[r[0]] || r[1]) + '</th><td class="gdp-pc">' + pad + '</td><td class="gdp-kc">' + r[3].map(keycap).join(' ') + '</td></tr>';
      });
    });
    var nm = NAMES[k] || NAMES.generic;
    return '<div class="gdp-card" role="document">' +
      '<div class="gdp-card-h"><div><p class="gdp-kick">Controls</p><h2 id="gdp-help-t">Play with a controller or the keyboard</h2>' +
      '<p class="gdp-sub" id="gdp-help-s">' + (padIdx >= 0 ? esc(FAM[kind]) + ' connected.' : 'No controller connected yet: press any button on it.') + ' ' + esc(nm.START) + ' opens the menu, ' + esc(nm.SELECT) + ' shows this card.</p></div></div>' +
      '<div class="gdp-seg" role="radiogroup" aria-label="Show buttons for">' + ['xbox', 'ps', 'switch', 'generic'].map(function (f) { return '<button type="button" role="radio" data-gdp-kind="' + f + '" aria-checked="' + (f === k) + '">' + { xbox: 'Xbox-style', ps: 'PlayStation-style', 'switch': 'Switch-style', generic: 'Other' }[f] + '</button>'; }).join('') + '</div>' +
      '<table class="gdp-map"><thead><tr><th scope="col">Action</th><th scope="col">Controller</th><th scope="col">Keyboard</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="gdp-note">Repairs ask you to <b>hold</b> the select button, so a stray press never swaps a part. Touch still works the same: tap the screen any time.</p>' +
      '<div class="gdp-card-f"><button type="button" class="btn go" id="gdp-help-x">' + glyph('B') + '<span>Got it</span></button></div></div>';
  }
  function overlay(id, label) {
    var o = $(id); if (o) return o;
    o = doc.createElement('div'); o.id = id; o.className = 'gdp-ov'; o.hidden = true; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', label);
    doc.body.appendChild(o); o.addEventListener('click', function (e) { if (e.target === o) { o.hidden = true; ensureFocus(true); } });
    return o;
  }
  function help(show, k) {
    var o = overlay('gdp-help', 'Controls');
    if (show) {
      if (menuOpen()) menu(false);
      if (k) helpKind = k; else if (!o.hidden) { /* keep */ } else helpKind = '';
      o.innerHTML = helpHTML(); o.hidden = false;
      o.querySelector('#gdp-help-x').addEventListener('click', function () { help(false); });
      o.querySelectorAll('[data-gdp-kind]').forEach(function (b) { b.addEventListener('click', function () { help(true, b.dataset.gdpKind); var nb = o.querySelector('[data-gdp-kind="' + b.dataset.gdpKind + '"]'); if (mode !== 'touch' && nb) setFocus(nb); }); });
      if (mode !== 'touch' && !k) setFocus(o.querySelector('#gdp-help-x'));
    } else { o.hidden = true; helpKind = ''; ensureFocus(true); }
  }
  function rumbleOK() { return !RM.matches && pref('padRumble', true); }
  function menuHTML() {
    var items = menuItems.filter(function (m) { return !m.when || m.when(); });
    var rOn = rumbleOK(), can = !RM.matches;
    return '<div class="gdp-card gdp-menu-card" role="document"><div class="gdp-card-h"><div><p class="gdp-kick">Menu</p><h2>Paused</h2><p class="gdp-sub">The shop clock only counts the work you do, so take your time.</p></div></div>' +
      '<div class="gdp-menu-list">' +
      '<button type="button" class="btn go gdp-mi" data-gdp-mi="resume">' + glyph('B') + '<span>Resume</span></button>' +
      '<button type="button" class="btn ghost gdp-mi" data-gdp-mi="controls">' + glyph('SELECT') + '<span>Controls and buttons</span></button>' +
      items.map(function (m) { return '<button type="button" class="btn ghost gdp-mi" data-gdp-mi="' + esc(m.id) + '"><span class="gdp-mi-sp" aria-hidden="true"></span><span>' + esc(m.label) + '</span></button>'; }).join('') +
      '<button type="button" class="btn ghost gdp-mi gdp-sw" role="switch" data-gdp-mi="rumble" aria-checked="' + rOn + '"' + (can ? '' : ' disabled') + '><span class="gdp-swk" aria-hidden="true"><i></i></span><span>Controller rumble: <b>' + (rOn ? 'On' : 'Off') + '</b>' + (can ? '' : ' <small>(off: reduced motion is on)</small>') + '</span></button>' +
      '</div></div>';
  }
  function menu(show) {
    var o = overlay('gdp-menu', 'Menu');
    if (show) {
      if (helpOpen()) help(false);
      o.innerHTML = menuHTML(); o.hidden = false;
      o.onclick = function (e) {
        if (e.target === o) { menu(false); return; }
        var b = e.target.closest('[data-gdp-mi]'); if (!b) return; var id = b.dataset.gdpMi;
        if (id === 'resume') { menu(false); return; }
        if (id === 'controls') { help(true); return; }
        if (id === 'rumble') { setPref('padRumble', !pref('padRumble', true)); menu(true); var nb = o.querySelector('[data-gdp-mi="rumble"]'); if (nb && mode !== 'touch') setFocus(nb); if (pref('padRumble', true)) rumble('tick'); return; }
        var m = menuItems.filter(function (x) { return x.id === id; })[0]; menu(false); if (m) setTimeout(function () { m.run(); setTimeout(function () { ensureFocus(true); }, 80); }, 30);
      };
      if (mode !== 'touch') setFocus(o.querySelector('[data-gdp-mi="resume"]'));
    } else { o.hidden = true; ensureFocus(true); }
  }
  function menuItem(m) { menuItems = menuItems.filter(function (x) { return x.id !== m.id; }); menuItems.push(m); }

  // ------------------------------------------------------------------ prefs, rumble, toast
  function pref(k, d) { try { return root.GDPPrefs ? root.GDPPrefs.get(k, d) : d; } catch (e) { return d; } }
  function setPref(k, v) { try { if (root.GDPPrefs) root.GDPPrefs.set(k, v); } catch (e) { /* private mode */ } }
  function rumble(what) {
    if (!rumbleOK() || padIdx < 0) return false;
    var p = pads()[padIdx], a = p && p.vibrationActuator; if (!a || !a.playEffect) return false;
    var fx = what === 'tick' ? { duration: 60, strongMagnitude: 0.15, weakMagnitude: 0.3 } : { duration: 220, strongMagnitude: 0.45, weakMagnitude: 0.35 };
    try { var r = a.playEffect(a.type || 'dual-rumble', fx); if (r && r.catch) r.catch(function () {}); } catch (e) { return false; }
    root.__gdpRumbles = (root.__gdpRumbles || 0) + 1; return true;
  }
  function toast(html, ms) {
    if (!toastEl) { toastEl = doc.createElement('div'); toastEl.id = 'gdp-in-toast'; toastEl.className = 'gdp-toast'; toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite'); doc.body.appendChild(toastEl); }
    toastEl.innerHTML = html; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 3200);
  }

  // ------------------------------------------------------------------ gamepad polling
  function pads() { try { return (root.navigator.getGamepads && root.navigator.getGamepads()) || []; } catch (e) { return []; } }
  function pickPad() {
    var list = pads(), best = -1;
    for (var i = 0; i < list.length; i++) { var p = list[i]; if (p && p.connected !== false) { if (best < 0 || p.mapping === 'standard' && list[best].mapping !== 'standard') best = i; } }
    return best;
  }
  function poll() {
    var i = pickPad();
    if (i >= 0 && padIdx < 0) connect(i);
    else if (i < 0 && padIdx >= 0) disconnect();
    else if (i >= 0 && i !== padIdx) connect(i);
  }
  function connect(i) {
    var p = pads()[i]; padIdx = i; padId = p.id || ''; kind = detect(padId); prevBtn = []; prevAxes = [];
    // the button that woke the pad is already down: ignore it until released
    (p.buttons || []).forEach(function (b, k) { prevBtn[k] = bp(b); });
    var nm = NAMES[kind];
    toast(glyph('A') + '<span><b>' + esc(FAM[kind]) + ' connected.</b> ' + esc(nm.SELECT) + ' shows the buttons.</span>', 3600);
    doc.documentElement.setAttribute('data-gdp-pad', kind);
    emit('pad', { connected: true, kind: kind, id: padId }); startFrame();
  }
  function disconnect() {
    padIdx = -1; doc.documentElement.removeAttribute('data-gdp-pad'); cancelHold(); stopPan(); stopZoom();
    toast('<span><b>Controller disconnected.</b> Touch and keyboard still work.</span>', 3200);
    emit('pad', { connected: false, kind: kind, id: padId });
    if (mode === 'pad') setMode('touch');
  }
  function bp(b) { return !!(b && (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5)); }
  function bv(b) { return b ? (typeof b === 'object' ? b.value : b) : 0; }
  function edge(name, down, now, fn, rpt) {
    var k = name;
    if (down && !rep[k]) { rep[k] = { t: now, n: 0 }; fn(); return; }
    if (down && rpt) { var r = rep[k], wait = r.n === 0 ? 380 : 110; if (now - r.t >= wait) { r.t = now; r.n++; fn(); } return; }
    if (!down && rep[k]) { delete rep[k]; }
  }
  function frame(now) {
    frameOn = false;
    if (padIdx >= 0) readPad(now || performance.now());
    if (mode !== 'touch') { if (cur && !valid(cur)) ensureFocus(); else if (scopeEl() !== lastScope) ensureFocus(); placeRing(); }
    if (padIdx >= 0 || mode !== 'touch') startFrame();
  }
  function startFrame() { if (frameOn) return; frameOn = true; requestAnimationFrame(frame); }
  function readPad(now) {
    var p = pads()[padIdx]; if (!p) { poll(); return; }
    var b = p.buttons || [], ax = p.axes || [], down = function (i) { return bp(b[i]); };
    var any = false;
    for (var i = 0; i < b.length; i++) if (down(i) && !prevBtn[i]) any = true;
    var lx = ax[0] || 0, ly = ax[1] || 0, rx = ax[2] || 0, ry = ax[3] || 0;
    if (Math.abs(lx) > 0.5 || Math.abs(ly) > 0.5 || Math.abs(rx) > 0.25 || Math.abs(ry) > 0.25 || bv(b[B.LT]) > 0.3 || bv(b[B.RT]) > 0.3) any = true;
    if (any && mode !== 'pad') setMode('pad');
    // directions (D-pad or left stick), with repeat
    var dirs = { up: down(B.UP) || ly < -0.5 && Math.abs(ly) >= Math.abs(lx), down: down(B.DOWN) || ly > 0.5 && Math.abs(ly) >= Math.abs(lx), left: down(B.LEFT) || lx < -0.5 && Math.abs(lx) > Math.abs(ly), right: down(B.RIGHT) || lx > 0.5 && Math.abs(lx) > Math.abs(ly) };
    Object.keys(dirs).forEach(function (d) { edge('d-' + d, dirs[d], now, function () { if (hold) cancelHold(); emit('nav', { dir: d, source: 'pad' }); }, true); });
    // buttons on press
    var map = [[B.A, 'select'], [B.B, 'back'], [B.X, 'tools'], [B.Y, 'info'], [B.LB, 'prev'], [B.RB, 'next'], [B.START, 'menu'], [B.SELECT, 'help'], [B.L3, 'recenter'], [B.R3, 'recenter']];
    map.forEach(function (m) {
      var d = down(m[0]);
      if (d && !prevBtn[m[0]]) emit(m[1], { source: 'pad' });
      if (!d && prevBtn[m[0]]) emit('release', { of: m[1], source: 'pad' });
      prevBtn[m[0]] = d;
    });
    // triggers: continuous zoom
    var lt = bv(b[B.LT]), rt = bv(b[B.RT]), z = rt > 0.3 ? 1 : lt > 0.3 ? -1 : 0;
    if (z) { emit('zoom', { dir: z, value: Math.max(lt, rt), phase: zoomOn ? 'move' : 'start', source: 'pad' }); zoomOn = z; } else stopZoom();
    // right stick: pan / orbit
    var dz = 0.22, px = Math.abs(rx) > dz ? rx : 0, py = Math.abs(ry) > dz ? ry : 0;
    if (px || py) { emit('pan', { x: px, y: py, phase: panOn ? 'move' : 'start', source: 'pad' }); panOn = true; } else stopPan();
  }
  function stopPan() { if (panOn) { panOn = false; emit('pan', { x: 0, y: 0, phase: 'end' }); } }
  function stopZoom() { if (zoomOn) { zoomOn = 0; emit('zoom', { dir: 0, value: 0, phase: 'end' }); } }

  // ------------------------------------------------------------------ keyboard
  var KEYS = { ArrowUp: ['nav', 'up'], ArrowDown: ['nav', 'down'], ArrowLeft: ['nav', 'left'], ArrowRight: ['nav', 'right'],
    w: ['nav', 'up'], s: ['nav', 'down'], a: ['nav', 'left'], d: ['nav', 'right'],
    t: ['tools'], i: ['info'], q: ['prev'], e: ['next'], '-': ['zoom', -1], _: ['zoom', -1], '=': ['zoom', 1], '+': ['zoom', 1], m: ['menu'], h: ['help'], '?': ['help'], r: ['recenter'] };
  // controls that already use the arrows themselves (the meter dial; the Car | Wiring | Tools switch, left / right only). Buttons only:
  // body[data-sf] also exists (section-focus.js), so a bare [data-sf] would swallow left / right on the whole page. W A S D still move on.
  var NATIVE_ARROWS = ['button[data-dial]', 'button[data-sf]'];
  function typing(t) { return t && (t.tagName === 'INPUT' && !/^(button|checkbox|radio|range|submit|reset)$/.test(t.type) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); }
  function keydown(e) {
    var t = e.target, k = e.key;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (k === 'Tab') { setMode('key'); setTimeout(function () { var a = doc.activeElement; if (a && a !== doc.body && valid(a)) { cur = a; lastRect = R(a); placeRing(); } }, 0); return; }
    if (k === 'Escape') {
      if (typing(t)) { t.blur(); if (valid(t)) setFocus(t, { scroll: false }); }
      // our overlays and the game dialogs that have no Escape of their own; everything else keeps its own Escape (sim.js, gameux.js ...)
      var sc = scopeEl(), d = scopeDef(sc);
      if (helpOpen() || menuOpen() || (d && d.esc)) { e.preventDefault(); e.stopImmediatePropagation(); if (mode === 'touch') setMode('key'); emit('back', { source: 'key' }); }
      else if (mode !== 'touch') setTimeout(function () { ensureFocus(true); }, 40);
      return;
    }
    if (typing(t)) return;
    var kk = k.length === 1 ? k.toLowerCase() : k;
    if (e.shiftKey && /^Arrow/.test(k)) { e.preventDefault(); setMode('key'); var v = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k]; emit('pan', { x: v[0], y: v[1], phase: 'step', source: 'key' }); emit('pan', { x: 0, y: 0, phase: 'end', source: 'key' }); return; }
    if (k === 'Enter' || k === ' ') {
      if (e.repeat) { e.preventDefault(); return; }
      var a = doc.activeElement;
      if (mode === 'touch') setMode('key');
      if (a && a !== doc.body && a !== cur && valid(a)) { cur = a; lastRect = R(a); }
      var hs = holdOf(cur);
      if (cur && hs && !cur.disabled) { e.preventDefault(); e.stopImmediatePropagation(); startHold(cur, hs); return; }
      var native = cur && /^(BUTTON|A|SUMMARY)$/.test(cur.tagName) && cur === doc.activeElement;
      if (!native && cur) { e.preventDefault(); emit('select', { source: 'key' }); }
      else setTimeout(function () { ensureFocus(); placeRing(); }, 80);
      return;
    }
    var m = KEYS[kk] || KEYS[k]; if (!m) return;
    if (m[0] === 'nav' && /^Arrow/.test(k)) { for (var i = 0; i < NATIVE_ARROWS.length; i++) if (t && t.closest && t.closest(NATIVE_ARROWS[i])) { if (!(NATIVE_ARROWS[i] === 'button[data-sf]' && (k === 'ArrowUp' || k === 'ArrowDown'))) return; } }
    if (e.shiftKey && m[0] === 'nav') return;
    e.preventDefault(); setMode('key');
    if (m[0] === 'nav') emit('nav', { dir: m[1], source: 'key' });
    else if (m[0] === 'zoom') { emit('zoom', { dir: m[1], value: 1, phase: 'step', source: 'key' }); emit('zoom', { dir: 0, value: 0, phase: 'end', source: 'key' }); }
    else emit(m[0], { source: 'key' });
  }
  function keyup(e) {
    if ((e.key === 'Enter' || e.key === ' ') && hold) { e.preventDefault(); e.stopImmediatePropagation(); if (!hold.done) cancelHold(true); }
    else if ((e.key === 'Enter' || e.key === ' ') && holdOf(cur) && !typing(e.target)) { e.preventDefault(); } // the hold already fired: no second native click on keyup
  }

  // ------------------------------------------------------------------ boot
  function init() {
    doc.addEventListener('keydown', keydown, true);
    doc.addEventListener('keyup', keyup, true);
    doc.addEventListener('pointerdown', function (e) { if (e.isTrusted === false && e.pointerId === 77) return; if (mode !== 'touch') setMode('touch'); }, true);
    doc.addEventListener('focusin', function (e) { if (mode !== 'touch' && e.target !== cur && e.target !== doc.body && valid(e.target)) { cur = e.target; lastRect = R(cur); placeRing(); } });
    root.addEventListener('scroll', function () { if (mode !== 'touch') placeRing(); }, true);
    root.addEventListener('resize', function () { if (mode !== 'touch') placeRing(); });
    root.addEventListener('gamepadconnected', poll); root.addEventListener('gamepaddisconnected', poll);
    pollT = setInterval(poll, 400); poll();
    scope('#gdp-help', { back: function () { help(false); }, first: '#gdp-help-x', esc: true });
    scope('#gdp-menu', { back: function () { menu(false); }, first: '[data-gdp-mi="resume"]', esc: true });
    scopes.sort(function (a, b) { return b.p - a.p; });
  }
  function scope(sel, opt) { opt = opt || {}; scopes.push({ sel: sel, back: opt.back, first: opt.first, esc: !!opt.esc, p: opt.priority != null ? opt.priority : (String(sel).indexOf('#gdp-') === 0 ? 100 : 10) }); scopes.sort(function (a, b) { return b.p - a.p; }); }
  function hold_(sel, opt) { opt = opt || {}; holdSel.push({ sel: sel, ms: opt.ms || 800, label: opt.label || 'Hold to confirm', what: opt.what || '' }); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();

  root.GDPInput = {
    on: on, emit: emit, mode: function () { return mode; }, setMode: setMode,
    pad: function () { return padIdx >= 0 ? { index: padIdx, id: padId, kind: kind, name: FAM[kind] } : null; },
    kind: function () { return kind; }, detect: detect, glyph: glyph, keycap: keycap,
    focus: function (el) { if (mode === 'touch') setMode('key'); setFocus(el); return cur; }, focused: function () { return valid(cur) ? cur : null; },
    move: move, activate: activate, candidates: candidates, scopeEl: scopeEl, ensureFocus: ensureFocus,
    hold: hold_, holding: function () { return !!hold; }, scope: scope, focusable: function (sel) { extra.push(sel); },
    menuItem: menuItem, describe: describe, help: function (v) { help(v !== false); }, menu: function (v) { menu(v !== false); },
    helpOpen: helpOpen, menuOpen: menuOpen, rumble: rumble, rumbleOn: rumbleOK, toast: toast, ring: function () { return ring; }
  };
})(window);
