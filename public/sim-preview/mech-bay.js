/* Gidipea Shop Bay: Mech Bay (MECH-TESTS-01, 2026-12-07, branch role/mechtests).
   What: a full-screen bay for hands-on mechanical tests the main fault engine does not model:
     smoke machine (Gidipea FogLine SM-3: EVAP, intake, exhaust ahead of the O2 sensor), cooling system pressure + cap test
     (Gidipea BrimGauge CP-5), combustion leak / block test (Gidipea SniffTint BT-4), cylinder leak-down (Gidipea BreathLine LD-6),
     charging system (Gidipea Pulse DV-7 meter + Gidipea AmpHoop IC-3 clamp), wobble and play (hands + Gidipea LeverLine PB-2).
   Who uses it: sim-preview/index.html loads it after sim.js. It adds one card to the bay screen ("Mech Bay") and opens with
   ?mech=1, or ?mech=<fault id>&cfg=<config>&seed=<n>&lvl=<level> to start one job (founder / tests). Mirrors the Signal Bay (role/pwm).
   Every reading comes from gdp-mech-engine.js (window.GDPMechEngine); this file draws and scores only.
   XP: a won job adds to the Shop Bay profile (localStorage gdp-sim-xp) and logs a job event through gdp-player.js (GDPPlayer.log).
   Gamepad: window.GDPMechBay.shake(dx, dy) shakes the part being checked (|dy| >= |dx| = 12 and 6, else 3 and 9); no gamepad code here.
   Design (not sourced): every drawing (plan-view car, lesson diagrams, corner / mount / belt views), the gauge scale drawn as a share
   of the cap rating, the animation timings, the clunk sound, the colours of the leak-down bands. */
(function () {
  'use strict';
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var LV = {
    apprentice: { name: 'Apprentice', mult: 1, judge: true, tip: 'First hands-on jobs. In-spec labels on every reading.' },
    tech: { name: 'Tech', mult: 1.5, judge: true, tip: 'Harder faults, 1.5x XP. In-spec labels on.' },
    master: { name: 'Master', mult: 2, judge: false, tip: 'Trickiest faults, 2x XP. No in-spec labels.' }
  };
  var FAM = { all: 'Any test', smoke: 'Smoke', cool: 'Cooling', block: 'Block + leak-down', chg: 'Charging', play: 'Wobble + play' };
  var FAMSYS = { smoke: 'EVP', cool: 'COOL', block: 'ENG', chg: 'CHG', play: 'CHASSIS' };
  var TOOLWORD = { scan: 'Gidipea GildScan GS-9', look: 'Eyes + light', smoke: 'Gidipea FogLine SM-3', cool: 'Gidipea BrimGauge CP-5', block: 'Gidipea SniffTint BT-4', leakdown: 'Gidipea BreathLine LD-6', meter: 'Gidipea Pulse DV-7', clamp: 'Gidipea AmpHoop IC-3', play: 'Hands + Gidipea LeverLine PB-2' };
  var LISTEN = [['radiator', 'Radiator neck'], ['exhaust', 'Tailpipe'], ['intake', 'Throttle body'], ['oilfill', 'Oil filler'], ['plug', 'Neighbouring plug holes']];
  var E = null, loading = null, ov = null, st = null, audio = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function qs() { var o = {}; try { location.search.replace(/^\?/, '').split('&').forEach(function (kv) { var a = kv.split('='); if (a[0]) o[decodeURIComponent(a[0])] = decodeURIComponent(a[1] || ''); }); } catch (e) { /* ignore */ } return o; }
  function buildWords(cfg) { var p = cfg.split('-'); var eng = { I4P: '2.0 L inline-4', V6D: '3.5 L V6', V8G: '5.0 L V8' }[p[1]] || p[1]; return eng + ' · ' + p[2] + ' · ' + p[3]; }
  function shortRef(t) { t = String(t || ''); var i = t.indexOf(' ('); return i > 0 ? t.slice(0, i) : t; }

  function ensureEngine() {
    if (E) return Promise.resolve(E);
    if (!loading) loading = window.GDPMechEngine.load('data/').then(function (x) { E = x; return x; });
    return loading;
  }

  // ---------------------------------------------------------------- keyboard: arrows move along a row of buttons
  // role=radiogroup / tablist: arrows move AND select (click); plain lists (data-rove): arrows move focus only.
  function rove(box, sel, select) {
    if (!box) return;
    box.addEventListener('keydown', function (e) {
      var k = e.key; if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].indexOf(k) < 0) return;
      var items = $$(sel, box).filter(function (b) { return !b.disabled && b.offsetParent !== null; }); if (!items.length) return;
      var i = items.indexOf(document.activeElement); if (i < 0) return;
      e.preventDefault();
      var n = k === 'Home' ? 0 : k === 'End' ? items.length - 1 : (i + (k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
      items[n].focus(); if (select) items[n].click();
    });
  }
  function radios(box, sel, isOn) {
    $$(sel, box).forEach(function (b) { var on = isOn(b); b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
    if (!$$(sel, box).some(function (b) { return b.tabIndex === 0; })) { var f = $(sel, box); if (f) f.tabIndex = 0; }
  }

  // ---------------------------------------------------------------- SVG helpers (labels with leader lines)
  // lab(x, y, text, anchor, to): text at x,y; when `to` = [tx, ty] a leader line runs from the label to the part, ending in a dot.
  // fixLeaders() then starts each leader at the edge of its label's real box (so a leader never runs through its own text).
  function lab(x, y, t, anchor, to, cls) {
    var s = '<text x="' + x + '" y="' + y + '" class="lb' + (cls ? ' ' + cls : '') + '" text-anchor="' + (anchor || 'start') + '">' + esc(t) + '</text>';
    if (!to) return s;
    var sx = anchor === 'end' ? x + 4 : anchor === 'middle' ? x : x - 4, sy = anchor === 'middle' ? (to[1] > y ? y + 5 : y - 15) : y - 5;
    return '<g class="lbl" data-tx="' + to[0] + '" data-ty="' + to[1] + '">' + s + '<line x1="' + sx + '" y1="' + sy + '" x2="' + to[0] + '" y2="' + to[1] + '" class="ld"/><circle cx="' + to[0] + '" cy="' + to[1] + '" r="2.6" class="ldot"/></g>';
  }
  function fixLeaders(root) {
    $$('g.lbl', root).forEach(function (g) {
      var t = g.querySelector('text'), l = g.querySelector('line'), bb; if (!t || !l) return;
      try { bb = t.getBBox(); } catch (e) { return; } if (!bb.width) return;
      var tx = +g.getAttribute('data-tx'), ty = +g.getAttribute('data-ty'), r = bb.x + bb.width, mid = bb.y + bb.height / 2, sx, sy;
      if (tx >= r + 2) { sx = r + 3; sy = mid; } else if (tx <= bb.x - 2) { sx = bb.x - 3; sy = mid; }
      else { sx = Math.max(bb.x, Math.min(r, tx)); sy = ty > bb.y + bb.height ? bb.y + bb.height + 1 : bb.y - 1; }
      l.setAttribute('x1', sx.toFixed(1)); l.setAttribute('y1', sy.toFixed(1));
    });
  }
  function svg(vb, title, desc, body, cls) {
    var id = 'mkbf' + Math.random().toString(36).slice(2, 8);
    return '<svg viewBox="' + vb + '" class="mkb-svg ' + (cls || '') + '" role="img" aria-labelledby="' + id + 't ' + id + 'd"><title id="' + id + 't">' + esc(title) + '</title><desc id="' + id + 'd">' + esc(desc) + '</desc>' +
      '<defs><marker id="' + id + 'a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" class="arw"/></marker></defs>' +
      body.replace(/url\(#A\)/g, 'url(#' + id + 'a)') + '</svg>';
  }
  function arrow(x1, y1, x2, y2, cls) { return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" class="flow ' + (cls || '') + '" marker-end="url(#A)"/>'; }

  // ---------------------------------------------------------------- lesson diagrams, one per tool (viewBox 360 wide: readable on a phone)
  var LESSON = {
    smoke: {
      tab: 'Smoke machine', name: 'Gidipea FogLine SM-3 smoke machine',
      fig: function () {
        var b = '<rect x="14" y="78" width="96" height="66" rx="9" class="tool"/><text x="62" y="106" class="lb inv" text-anchor="middle">Smoke</text><text x="62" y="124" class="lb inv" text-anchor="middle">machine</text>';
        b += '<path d="M110 111 C140 111 146 111 172 111" class="hose"/>' + arrow(126, 100, 156, 100);
        b += '<text x="141" y="92" class="lb sm" text-anchor="middle">smoke</text>';
        b += '<rect x="172" y="101" width="16" height="20" rx="3" class="part"/>';
        b += '<rect x="188" y="72" width="156" height="82" rx="14" class="sys"/><text x="266" y="110" class="lb" text-anchor="middle">Sealed system</text><text x="266" y="130" class="lb sm" text-anchor="middle">EVAP, intake or exhaust</text>';
        b += '<g class="puffs static"><circle cx="318" cy="62" r="7"/><circle cx="326" cy="50" r="9"/><circle cx="314" cy="40" r="8"/></g>';
        b += lab(248, 30, 'Leak: smoke comes out', 'end', [312, 66]);
        b += lab(150, 178, 'Adapter on the port', 'middle', [180, 122]);
        return svg('0 0 360 196', 'Smoke machine set-up, labelled', 'The smoke machine feeds smoke through a hose and adapter into a sealed system. Smoke comes out wherever it leaks.', b);
      },
      steps: ['Seal the system: block the inlet or close the EVAP vent as the service info says.', 'Feed smoke in at low pressure: EVAP mode 0.5 psi (car data EVAP-3); intake and exhaust per the machine’s instructions and service info.', 'Look for smoke with a bright light. Smoke shows the exact spot.', 'Exhaust leaks ahead of the upstream O2 sensor make it read lean: smoke the tailpipe too (MS8).']
    },
    cool: {
      tab: 'Pressure tester', name: 'Gidipea BrimGauge CP-5 cooling pressure tester',
      fig: function () {
        var b = '<rect x="196" y="96" width="140" height="84" rx="6" class="part"/>';
        for (var i = 0; i < 8; i++) b += '<line x1="' + (212 + i * 16) + '" y1="104" x2="' + (212 + i * 16) + '" y2="172" class="fin"/>';
        b += '<rect x="240" y="80" width="30" height="16" class="part"/><rect x="236" y="68" width="38" height="12" rx="3" class="tool"/>';
        b += '<path d="M255 68 C255 30 176 28 150 56" class="hose"/>';
        b += '<rect x="126" y="56" width="44" height="104" rx="10" class="tool"/><rect x="138" y="30" width="20" height="26" class="tool"/><rect x="112" y="22" width="72" height="12" rx="6" class="tool"/>';
        b += '<circle cx="148" cy="96" r="17" class="dial"/><line x1="148" y1="96" x2="159" y2="86" class="needle"/>';
        b += '<rect x="22" y="156" width="56" height="18" rx="4" class="tool"/><rect x="26" y="142" width="48" height="14" rx="6" class="part"/>';
        b += lab(14, 64, 'Gauge (psi)', 'start', [131, 96]);
        b += lab(14, 132, 'Hand pump', 'start', [126, 140]);
        b += lab(300, 34, 'Neck adapter', 'middle', [270, 70]);
        b += lab(266, 204, 'Radiator (cold engine)', 'middle', null);
        b += lab(8, 200, 'Cap test adapter', 'start', null);
        return svg('0 0 360 212', 'Cooling system pressure tester, labelled', 'A hand pump with a gauge connects to the radiator filler neck through an adapter. A second adapter holds the pressure cap for its own test.', b);
      },
      steps: ['Engine cold. Fit the adapter in place of the cap.', 'Pump to the cap’s rated pressure: it is stamped on the cap or in the service info. Never above it (MS3).', 'Watch the gauge. Holding = sealed. Falling = a leak: look for drips while it is under pressure.', 'Falling with no drip anywhere: the coolant is going inside the engine. Test the cap on its own adapter too.']
    },
    block: {
      tab: 'Block tester', name: 'Gidipea SniffTint BT-4 combustion leak tester',
      fig: function () {
        var b = '<rect x="176" y="150" width="164" height="44" rx="6" class="part"/><rect x="176" y="166" width="164" height="28" rx="0" class="coolant"/>';
        b += '<rect x="236" y="120" width="40" height="46" class="part"/><rect x="236" y="148" width="40" height="18" class="coolant"/>';
        b += '<path d="M230 98 L282 98 L276 120 L236 120 Z" class="tool"/>';
        b += '<rect x="242" y="30" width="28" height="68" rx="6" class="glass"/><rect x="245" y="56" width="22" height="40" rx="3" class="fluid-b"/>';
        b += '<path d="M256 30 C256 14 210 12 196 26" class="hose thin"/><ellipse cx="184" cy="34" rx="16" ry="12" class="tool"/>';
        b += arrow(256, 144, 256, 104, 'up');
        b += lab(14, 40, 'Squeeze bulb', 'start', [168, 36]);
        b += lab(14, 76, 'Test fluid (blue)', 'start', [244, 76]);
        b += lab(14, 112, 'Rubber cone in the neck', 'start', [232, 108]);
        b += lab(14, 140, 'Air gap above coolant', 'start', [240, 140]);
        b += lab(14, 184, 'Coolant', 'start', [178, 182]);
        b += lab(346, 140, 'Radiator', 'end', null);
        return svg('0 0 360 206', 'Combustion leak tester, labelled', 'The bulb draws air from the gap above the coolant up through blue test fluid. Combustion gas in that air changes the fluid colour.', b);
      },
      legend: [['fluid-b', 'Blue: no combustion gas'], ['fluid-y', 'Yellow: combustion gas (gasoline engine; green on diesel)']],
      steps: ['Engine warm and idling. Lower the coolant a little so the tester draws air, never coolant (MS2).', 'Squeeze the bulb: air from above the coolant bubbles through the fluid.', 'Fluid turns yellow = combustion gas in the coolant: head gasket, or a cracked head or block.', 'Stays blue = no gas in the coolant. A gasket blown between two cylinders can still test blue.']
    },
    leakdown: {
      tab: 'Leak-down', name: 'Gidipea BreathLine LD-6 cylinder leak-down tester',
      fig: function () {
        var b = '<rect x="30" y="40" width="128" height="52" rx="10" class="tool"/><circle cx="66" cy="66" r="16" class="dial"/><circle cx="122" cy="66" r="16" class="dial"/>';
        b += '<line x1="66" y1="66" x2="74" y2="56" class="needle"/><line x1="122" y1="66" x2="114" y2="58" class="needle"/>';
        b += arrow(2, 66, 28, 66);
        b += '<path d="M158 66 C220 66 250 60 260 100" class="hose"/>';
        b += '<rect x="212" y="100" width="96" height="12" class="part"/><rect x="216" y="112" width="88" height="92" class="cyl"/>';
        b += '<rect x="222" y="128" width="76" height="30" rx="3" class="tool"/><line x1="222" y1="140" x2="298" y2="140" class="ring"/><line x1="222" y1="148" x2="298" y2="148" class="ring"/>';
        b += '<path d="M228 100 L228 86 M222 100 L234 100" class="valve"/><path d="M292 100 L292 86 M286 100 L298 100" class="valve"/>';
        b += lab(4, 32, 'Air in', 'start', null);
        b += lab(58, 118, 'Supply', 'middle', [62, 83]);
        b += lab(124, 118, 'Leakage %', 'middle', [122, 83]);
        b += lab(200, 18, 'Intake valve (shut)', 'end', [228, 88]);
        b += lab(356, 50, 'Exhaust valve (shut)', 'end', [292, 88]);
        b += lab(204, 140, 'Head gasket', 'end', [213, 107]);
        b += lab(170, 178, 'Piston at TDC', 'end', [222, 134]);
        b += lab(170, 200, 'Rings', 'end', [222, 148]);
        return svg('0 0 360 216', 'Cylinder leak-down tester, labelled', 'Shop air feeds one cylinder through the spark plug hole with the piston at top dead centre and both valves shut. The leakage gauge shows how much escapes.', b);
      },
      table: [['Throttle body', 'Intake valve'], ['Tailpipe', 'Exhaust valve'], ['Oil filler / PCV', 'Rings (a little is normal)'], ['Bubbles at the radiator neck', 'Head gasket or cracked head'], ['Neighbouring plug hole', 'Gasket blown between cylinders']],
      steps: ['Plugs out. Turn the engine so the cylinder is at TDC on its compression stroke: both valves shut.', 'Feed shop air through the tester. Read the leakage: 5–10 % great to good, 10–20 % still OK, above 20 % investigate (MS5).', 'Then listen: where the air comes out tells you what leaks.']
    },
    meter: {
      tab: 'Meter (charging)', name: 'Gidipea Pulse DV-7 meter on the charging system',
      fig: function () {
        var b = '<rect x="20" y="130" width="96" height="60" rx="6" class="part"/><rect x="30" y="118" width="16" height="12" class="post"/><rect x="86" y="118" width="16" height="12" class="post pos"/>';
        b += '<text x="38" y="150" class="lb" text-anchor="middle">−</text><text x="94" y="150" class="lb" text-anchor="middle">+</text><text x="68" y="178" class="lb" text-anchor="middle">Battery</text>';
        b += '<circle cx="270" cy="160" r="36" class="part"/><circle cx="270" cy="160" r="12" class="tool"/><rect x="264" y="110" width="12" height="14" class="post pos"/>';
        b += '<path d="M94 118 L94 117 L264 117" class="cable pos"/>';
        b += '<path d="M38 118 L38 104 L8 104 L8 214 L270 214 L270 196" class="cable gnd"/>';
        b += '<rect x="150" y="8" width="78" height="44" rx="8" class="tool"/><rect x="158" y="14" width="62" height="22" rx="3" class="lcd"/><text x="189" y="30" class="lb lcdt" text-anchor="middle">0.18 V</text>';
        b += '<path d="M214 52 C240 60 270 80 270 108" class="lead red"/><path d="M164 52 C120 58 72 70 86 116" class="lead blk"/>';
        b += lab(236, 30, 'Meter', 'start', null);
        b += lab(354, 112, 'B terminal', 'end', [277, 114]);
        b += lab(176, 146, 'B+ cable', 'middle', [176, 119]);
        b += lab(150, 204, 'Ground path', 'middle', null);
        b += lab(352, 232, 'Generator (case = ground)', 'end', null);
        return svg('0 0 360 240', 'Voltage drop test on the charging output cable, labelled', 'The meter leads sit on both ends of the B+ cable, red on the generator B terminal and black on battery plus, with the system loaded. The meter shows the volts lost in the cable. The example 0.18 V is an example value.', b);
      },
      legend: [['cable pos', 'Thick red: B+ output cable'], ['cable gnd', 'Thick dark: ground path (generator case to battery −)'], ['lead red', 'Thin red: meter red lead'], ['lead blk', 'Thin dashed: meter black lead']],
      steps: ['Battery first: rested, a full one reads 12.6 V (car data BAT-1).', 'Running at 2,000 rpm, at the battery: 13.7–14.7 V (car data CHG-1), with and without load (MS1).', 'Voltage drop, loaded: B+ side under 0.5 V, ground side under 0.2 V (MS1). The example reading above is 0.18 V.', 'AC ripple, B terminal to battery −: under 0.50 V AC (MS1).']
    },
    clamp: {
      tab: 'Amp clamp', name: 'Gidipea AmpHoop IC-3 inductive amp clamp',
      fig: function () {
        var b = '<path d="M12 120 H348" class="cable pos"/>';
        b += '<ellipse cx="180" cy="120" rx="30" ry="36" class="jaw"/>' + arrow(166, 74, 196, 74);
        b += '<rect x="160" y="156" width="40" height="44" rx="8" class="tool"/><rect x="166" y="162" width="28" height="16" rx="3" class="lcd"/><text x="180" y="174" class="lb lcdt sm" text-anchor="middle">A</text>';
        b += lab(352, 104, 'From the generator', 'end', null);
        b += lab(8, 104, 'To battery +', 'start', null);
        b += lab(180, 30, 'Arrow points with the current', 'middle', [181, 70]);
        b += lab(104, 172, 'Jaws round', 'end', null) + lab(104, 190, 'one wire only', 'end', [152, 130]);
        return svg('0 0 360 206', 'Inductive amp clamp on the generator output wire, labelled', 'The clamp jaws close round the B+ output wire only. The arrow on the jaw points the way current flows, from the generator to the battery.', b);
      },
      steps: ['Zero the clamp away from any wire.', 'Close the jaws round the B+ wire only, arrow pointing with the current.', 'Load the system (high beams, blower on high) at 2,000 rpm and read the amps.', 'Compare with the rating on the generator label or in the service info: no generic number fits every generator.']
    },
    play: {
      tab: 'Wobble + play', name: 'Hands + Gidipea LeverLine PB-2: wobble and play',
      fig: function () {
        var b = '<circle cx="110" cy="112" r="70" class="tyre"/><circle cx="110" cy="112" r="40" class="rim"/><circle cx="110" cy="112" r="11" class="tool"/>';
        b += '<text x="110" y="24" class="lb" text-anchor="middle">12</text><text x="110" y="212" class="lb" text-anchor="middle">6</text><text x="204" y="117" class="lb" text-anchor="middle">3</text><text x="16" y="117" class="lb" text-anchor="middle">9</text>';
        b += '<rect x="96" y="36" width="28" height="12" rx="6" class="hand a"/><rect x="96" y="176" width="28" height="12" rx="6" class="hand a"/>';
        b += '<rect x="174" y="98" width="12" height="28" rx="6" class="hand b"/><rect x="34" y="98" width="12" height="28" rx="6" class="hand b"/>';
        b += lab(226, 40, '12 and 6:', 'start', null) + lab(226, 58, 'bearing or', 'start', null) + lab(226, 76, 'ball joint', 'start', null);
        b += lab(226, 150, '3 and 9:', 'start', null) + lab(226, 168, 'tie rods,', 'start', null) + lab(226, 186, 'steering', 'start', null);
        return svg('0 0 360 220', 'Wheel play check, clock positions labelled', 'Wheel off the ground. Hands at 12 and 6 o clock check the bearing and ball joint; hands at 3 and 9 check the tie rods and steering linkage.', b);
      },
      legend: [['hand a', 'Hands at 12 and 6'], ['hand b', 'Hands at 3 and 9']],
      steps: ['Car safely on stands, wheel off the ground. Rock the wheel; watch the joints, not the tyre (MS4).', 'Play at 12 and 6 that goes away with the brake held = hub bearing; still there = ball joint (MS4).', 'Play at 3 and 9 = tie rod ends or inner tie rods: put a hand on each joint to feel which knocks.', 'Shake the sway bar links and CV axles by hand. Engine mounts: brake held, light throttle in gear, stand to the side (MS7). Belt flutter and a bouncing tensioner = weak tensioner (MS6).']
    }
  };
  var LESSON_ORDER = ['smoke', 'cool', 'block', 'leakdown', 'meter', 'clamp', 'play'];

  // ---------------------------------------------------------------- entry card on the bay screen
  function addEntry() {
    var bay = document.getElementById('scr-bay'); if (!bay || document.getElementById('mkb-entry')) return;
    var card = document.createElement('section');
    card.className = 'bay-card mkb-entry'; card.id = 'mkb-entry';
    card.innerHTML = '<div class="mkb-entry__ic" aria-hidden="true"><svg viewBox="0 0 64 64" width="44" height="44"><circle cx="32" cy="32" r="20" fill="none" stroke="currentColor" stroke-width="5"/><path d="M32 32 L44 22" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="32" r="4" fill="currentColor"/></svg></div>' +
      '<div class="mkb-entry__tx"><p class="eyebrow">New · Mech Bay</p><h2>Hands-on mechanical tests</h2>' +
      '<p>Smoke machine, cooling pressure, block test, leak-down, charging checks, wobble and play.</p></div>' +
      '<button type="button" class="btn dark mkb-entry__go" id="mkb-open">Open Mech Bay</button>';
    var daily = document.getElementById('bay-daily'), sig = document.getElementById('sgb-entry');
    if (sig && sig.parentNode === bay) bay.insertBefore(card, sig.nextSibling);
    else if (daily && daily.parentNode === bay) bay.insertBefore(card, daily); else bay.appendChild(card);
    document.getElementById('mkb-open').addEventListener('click', function () { open(); });
  }

  // ---------------------------------------------------------------- overlay shell
  function shell() {
    if (ov) return ov;
    ov = document.createElement('div');
    ov.className = 'mkb hidden'; ov.id = 'mkb'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'mkb-title');
    ov.innerHTML = '<header class="mkb-bar"><button type="button" class="mkb-back" id="mkb-close" aria-label="Back to the Shop Bay"><span aria-hidden="true">‹</span> Shop Bay</button>' +
      '<h1 id="mkb-title">Mech Bay</h1><span class="mkb-bar__sp"></span><span class="mkb-bar__tag" id="mkb-tag"></span></header>' +
      '<div class="mkb-body" id="mkb-body"></div><p class="mkb-sr" id="mkb-live" aria-live="polite"></p>';
    document.body.appendChild(ov);
    $('#mkb-close', ov).addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov && !ov.classList.contains('hidden')) close(); });
    return ov;
  }
  function open(start) {
    shell(); ov.classList.remove('hidden'); document.body.classList.add('mkb-open');
    $('#mkb-body', ov).innerHTML = '<p class="mkb-loading">Loading the Mech Bay…</p>';
    return ensureEngine().then(function () { if (start) startJob(start.cfg, start.fault, start.seed, start.level); else lobby(); })
      .catch(function (e) { $('#mkb-body', ov).innerHTML = '<p class="mkb-loading">Could not load the Mech Bay: ' + esc(e.message) + '</p>'; console.error(e); });
  }
  function close() { if (!ov) return; ov.classList.add('hidden'); document.body.classList.remove('mkb-open'); var b = document.getElementById('mkb-open'); if (b) b.focus(); }
  function say(t) { var l = $('#mkb-live', ov); if (l) { l.textContent = ''; setTimeout(function () { l.textContent = t; }, 30); } }

  // ---------------------------------------------------------------- lobby: short lesson (a labelled diagram per tool), level, test family
  function lobby() {
    st = { lvl: lsGet('gdp-mkb-lvl') || 'apprentice', fam: lsGet('gdp-mkb-fam') || 'all', lesson: 'smoke' };
    if (!LV[st.lvl]) st.lvl = 'apprentice'; if (!FAM[st.fam]) st.fam = 'all';
    $('#mkb-tag', ov).textContent = '';
    var body = $('#mkb-body', ov);
    body.innerHTML = '<div class="mkb-lobby">' +
      '<section class="mkb-card mkb-learn"><p class="eyebrow">Learn first · 1 minute per tool</p><h2>Hands-on tests: what each tool shows</h2>' +
      '<p>Scan tools and meters read what the computer sees. Some faults you prove with your hands and eyes: smoke finds leaks, pressure finds seeps, colour finds combustion gas, air finds bad valves and gaskets, and a firm shake finds worn joints.</p>' +
      '<div class="mkb-ltabs" role="tablist" aria-label="Pick a tool to learn">' + LESSON_ORDER.map(function (k) { return '<button type="button" role="tab" class="mkb-ltab" id="mkb-lt-' + k + '" data-tool="' + k + '" aria-controls="mkb-lpanel">' + esc(LESSON[k].tab) + '</button>'; }).join('') + '</div>' +
      '<div class="mkb-lpanel" id="mkb-lpanel" role="tabpanel"></div>' +
      '<p class="mkb-src">Numbers here come from the sources cited in each reading and in docs/SOURCES-MECH.md. Where no generic number is safe (cap rating, amp output, joint play), follow the service info.</p></section>' +
      '<section class="mkb-card"><h2>Pick your level</h2><div class="mkb-levels" role="radiogroup" aria-label="Mech job level">' +
      Object.keys(LV).map(function (k) { return '<button type="button" role="radio" class="mkb-lvl" data-lvl="' + k + '"><b>' + LV[k].name + '</b><span>' + LV[k].tip + '</span></button>'; }).join('') +
      '</div><h3 class="mkb-h3">Test bay</h3><div class="mkb-fams" role="radiogroup" aria-label="Kind of test">' +
      Object.keys(FAM).map(function (k) { return '<button type="button" role="radio" class="mkb-fam" data-fam="' + k + '">' + FAM[k] + '</button>'; }).join('') +
      '</div><button type="button" class="btn go huge mkb-go" id="mkb-next">Next mech job</button>' +
      '<p class="mkb-hint">Jobs fit the car: bank 2 jobs only on V engines, CV axle jobs only where the front wheels drive.</p></section></div>';
    function syncLesson() {
      $$('.mkb-ltab', body).forEach(function (b) { var on = b.dataset.tool === st.lesson; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
      var L = LESSON[st.lesson], p = $('#mkb-lpanel', body);
      p.setAttribute('aria-labelledby', 'mkb-lt-' + st.lesson);
      p.innerHTML = '<h3>' + esc(L.name) + '</h3><div class="mkb-lfig">' + L.fig() + '</div>' + legend(L.legend) +
        (L.table ? '<table class="mkb-tab"><caption>Where you hear the air → what leaks</caption><tbody>' + L.table.map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</tbody></table>' : '') +
        '<ol class="mkb-steps">' + L.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
      fixLeaders(p);
    }
    $$('.mkb-ltab', body).forEach(function (b) { b.addEventListener('click', function () { st.lesson = b.dataset.tool; syncLesson(); }); });
    rove($('.mkb-ltabs', body), '.mkb-ltab', true);
    syncLesson();
    function syncLv() { radios(body, '.mkb-lvl', function (b) { return b.dataset.lvl === st.lvl; }); radios(body, '.mkb-fam', function (b) { return b.dataset.fam === st.fam; }); }
    $$('.mkb-lvl', body).forEach(function (b) { b.addEventListener('click', function () { st.lvl = b.dataset.lvl; lsSet('gdp-mkb-lvl', st.lvl); syncLv(); }); });
    $$('.mkb-fam', body).forEach(function (b) { b.addEventListener('click', function () { st.fam = b.dataset.fam; lsSet('gdp-mkb-fam', st.fam); syncLv(); }); });
    rove($('.mkb-levels', body), '.mkb-lvl', true); rove($('.mkb-fams', body), '.mkb-fam', true);
    syncLv();
    $('#mkb-next', body).addEventListener('click', function () { nextJob(st.lvl, st.fam); });
    body.scrollTop = 0;
  }
  function legend(L) {
    if (!L) return '';
    return '<ul class="mkb-legend" aria-label="Key">' + L.map(function (x) { return '<li><svg viewBox="0 0 28 16" width="28" height="16" aria-hidden="true">' + (/cable|lead/.test(x[0]) ? '<path d="M2 8 H26" class="' + x[0] + '"/>' : /hand/.test(x[0]) ? '<rect x="4" y="3" width="20" height="10" rx="5" class="' + x[0] + '"/>' : '<rect x="2" y="2" width="24" height="12" rx="3" class="' + x[0] + '"/>') + '</svg>' + esc(x[1]) + '</li>'; }).join('') + '</ul>';
  }
  function nextJob(lvl, fam) {
    function fit(f) { return f.level === lvl && (!fam || fam === 'all' || f.family === fam); }
    var cfgs = E.configs().filter(function (c) { return E.faultsFor(c).some(fit); });
    if (!cfgs.length) { fam = 'all'; cfgs = E.configs(); }
    var cfg = cfgs[Math.floor(Math.random() * cfgs.length)];
    var pool = E.faultsFor(cfg).filter(fit); if (!pool.length) pool = E.faultsFor(cfg).filter(function (f) { return f.level === lvl; });
    var kinds = []; pool.forEach(function (f) { if (kinds.indexOf(f.template) < 0) kinds.push(f.template); });
    var k = kinds[Math.floor(Math.random() * kinds.length)], inst = pool.filter(function (f) { return f.template === k; });
    startJob(cfg, inst[Math.floor(Math.random() * inst.length)].id, 1 + Math.floor(Math.random() * 1e6), lvl);
  }

  // ---------------------------------------------------------------- job
  function startJob(cfg, faultId, seed, lvl) {
    var J;
    try { J = E.newJob(cfg, faultId, seed || 1); } catch (e) { $('#mkb-body', ov).innerHTML = '<p class="mkb-loading">' + esc(e.message) + '</p>'; return; }
    var info = J.info();
    st = { job: J, info: info, cfg: cfg, fault: faultId, lvl: LV[lvl] ? lvl : (LV[info.level] ? info.level : 'apprentice'), test: null, last: null, notes: [], done: false, repaired: false, rep: null,
      corner: 'LF', grip: '126', watch: null, cyl: 1, sound: lsGet('gdp-mkb-sound') !== 'off', scanned: false };
    $('#mkb-tag', ov).textContent = buildWords(cfg);
    renderJob();
  }
  function famWord(f) { return { smoke: 'Smoke test job', cool: 'Cooling system job', block: 'Engine mechanical job', chg: 'Charging system job', play: 'Wobble and play job' }[f]; }
  function renderJob() {
    var I = st.info, body = $('#mkb-body', ov);
    var groups = []; I.tests.forEach(function (t) { var g = groups.filter(function (x) { return x.tool === t.tool; })[0]; if (!g) groups.push(g = { tool: t.tool, tests: [] }); g.tests.push(t); });
    body.innerHTML = '<div class="mkb-job">' +
      '<div class="mkb-col mkb-col--a">' +
        '<section class="mkb-card mkb-ticket"><p class="eyebrow">' + esc(famWord(I.family)) + ' · ' + esc(LV[st.lvl].name) + '</p><h2>“' + esc(I.complaint) + '”</h2>' +
        '<p class="mkb-build">' + esc(buildWords(st.cfg)) + '</p><p class="mkb-sym"><b>You see:</b> ' + esc(I.symptom) + '</p><div class="mkb-codes" id="mkb-codes"></div></section>' +
        '<section class="mkb-card mkb-viewc"><div class="mkb-card__h"><h2 id="mkb-view-h">The car</h2><span class="mkb-muted" id="mkb-view-sub"></span></div><div class="mkb-view" id="mkb-view"></div><div id="mkb-ctl" class="mkb-ctl"></div></section>' +
      '</div><div class="mkb-col mkb-col--b">' +
        '<section class="mkb-card mkb-tests"><h2>Tests</h2>' + groups.map(function (g) {
          return '<div class="mkb-tg"><p class="mkb-tool' + (g.tool === 'scan' ? ' gold' : '') + '">' + esc(TOOLWORD[g.tool] || g.tool) + '</p><div class="mkb-tl" data-rove="1">' + g.tests.map(function (t) {
            return '<button type="button" class="mkb-test" data-test="' + esc(t.id) + '" aria-pressed="false"><b>' + esc(t.label) + '</b><small>' + esc(t.sub) + '</small></button>'; }).join('') + '</div></div>'; }).join('') + '</section>' +
        '<section class="mkb-card mkb-readc"><h2>Result</h2><div id="mkb-read" class="mkb-read" aria-live="polite"><p class="mkb-muted">Pick a test. Start with the cheapest, quickest check.</p></div></section>' +
        '<section class="mkb-card"><h2>Work notes</h2><ol class="mkb-notes" id="mkb-notes"><li class="mkb-muted">Your results land here.</li></ol></section>' +
        '<section class="mkb-card mkb-fix"><h2>Repair</h2><p class="mkb-muted">Pick one repair. A wrong one is a comeback: the customer returns and it costs points.</p>' +
        '<div class="mkb-reps" id="mkb-reps" role="radiogroup" aria-label="Repairs"></div><button type="button" class="btn go mkb-do" id="mkb-do" disabled>Do this repair</button><div id="mkb-res"></div></section>' +
      '</div></div>';
    rove($('.mkb-tests', body), '.mkb-test', false); // arrows run through every test, across the tool groups
    $$('.mkb-test', body).forEach(function (b) { b.addEventListener('click', function () { pickTest(b.dataset.test); }); });
    $('#mkb-reps', body).innerHTML = I.repairs.map(function (r, i) { return '<button type="button" role="radio" aria-checked="false" class="mkb-rep" data-i="' + i + '" data-rid="' + esc(r.id) + '">' + esc(r.label) + '</button>'; }).join('');
    $$('.mkb-rep', body).forEach(function (b) { b.addEventListener('click', function () { st.rep = I.repairs[+b.dataset.i]; radios(body, '.mkb-rep', function (x) { return x === b; }); $('#mkb-do', body).disabled = st.done; }); });
    radios(body, '.mkb-rep', function () { return false; });
    rove($('#mkb-reps', body), '.mkb-rep', true);
    $('#mkb-do', body).addEventListener('click', doRepair);
    drawView(); body.scrollTop = 0;
  }
  function testById(id) { return st.info.tests.filter(function (t) { return t.id === id; })[0]; }

  // ---------------------------------------------------------------- tests
  function pickTest(id) {
    if (st.done) return;
    st.test = id;
    $$('.mkb-test', ov).forEach(function (b) { var on = b.dataset.test === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    var t = testById(id), r;
    if (id === 'ld') { renderCtl(); drawView(); showHint('Pick a cylinder. The tester feeds it shop air at TDC.'); return; }
    if (/^play:/.test(id)) { var ch = st.info.checks[id]; if (ch.watch.indexOf(st.watch) < 0) st.watch = ch.watch[0]; if (ch.grips && ch.grips.indexOf(st.grip) < 0) st.grip = ch.grips[0]; renderCtl(); drawView(); showHint('Choose where to hold and what to watch, then shake.'); return; }
    if (id === 'cool:inspect' && !st.job.steps().some(function (s) { return s === 'cool:pressurize'; })) r = st.job.run(id);
    else r = st.job.run(id);
    if (id === 'scan') { st.scanned = true; showCodes(r.codes); }
    st.last = r; renderCtl(); drawView(r); showRead(r); addNote(r);
    void t;
  }
  function showHint(t) { $('#mkb-read', ov).innerHTML = '<p class="mkb-muted">' + esc(t) + '</p>'; }
  function showCodes(codes) {
    var c = $('#mkb-codes', ov);
    c.innerHTML = '<p class="mkb-tool gold">Gidipea GildScan GS-9</p>' + (codes.length ? codes.map(function (k) { return '<span class="mkb-code"><b>' + esc(k.code) + '</b> ' + esc(k.title) + '</span>'; }).join('') : '<span class="mkb-muted">No codes stored.</span>');
  }
  // controls under the view: spots to check, cylinders + where to listen, play pickers
  function renderCtl() {
    var box = $('#mkb-ctl', ov), I = st.info, id = st.test, h = '';
    var spotTest = /^smoke:/.test(id) ? id : (id === 'cool:inspect' && st.last && st.last.id === 'cool:inspect') ? 'cool:inspect' : null;
    if (spotTest && I.spots[spotTest]) {
      h += '<h3 class="mkb-h3">Check a spot</h3><div class="mkb-spots" data-rove="1">' + I.spots[spotTest].map(function (s, i) { return '<button type="button" class="mkb-spot" data-spot="' + esc(s.id) + '" data-test="' + esc(spotTest) + '"><span class="mkb-num">' + (i + 1) + '</span>' + esc(s.label) + '</button>'; }).join('') + '</div>';
    }
    if (id === 'ld') {
      h += '<h3 class="mkb-h3">Cylinder</h3><div class="mkb-cyls" role="radiogroup" aria-label="Cylinder to test">';
      for (var n = 1; n <= I.cyls; n++) h += '<button type="button" role="radio" class="mkb-cyl" data-cyl="' + n + '">' + n + (I.banks === 2 ? '<small>bank ' + I.bankOf[n] + '</small>' : '') + '</button>';
      h += '</div><button type="button" class="btn dark mkb-act" id="mkb-ld-go">Feed air to cylinder <span id="mkb-ld-n">' + st.cyl + '</span></button>';
      h += '<h3 class="mkb-h3">Then listen at</h3><div class="mkb-listen" data-rove="1">' + LISTEN.map(function (l) { return '<button type="button" class="mkb-lis" data-w="' + l[0] + '">' + l[1] + '</button>'; }).join('') + '</div>';
    }
    if (/^play:/.test(id)) {
      var ch = I.checks[id];
      if (ch.corners) h += '<h3 class="mkb-h3">Corner</h3><div class="mkb-seg" id="mkb-corner" role="radiogroup" aria-label="Corner">' + ['LF', 'RF'].map(function (k) { return '<button type="button" role="radio" data-v="' + k + '">' + (k === 'LF' ? 'Front left' : 'Front right') + '</button>'; }).join('') + '</div>';
      if (ch.grips) h += '<h3 class="mkb-h3">Hold the wheel</h3><div class="mkb-seg" id="mkb-grip" role="radiogroup" aria-label="Where to hold the wheel">' + ch.grips.map(function (g) { return '<button type="button" role="radio" data-v="' + g + '">' + gripIcon(g) + '<span>' + esc(I.grips[g]) + '</span></button>'; }).join('') + '</div>';
      h += '<h3 class="mkb-h3">Watch</h3><div class="mkb-seg mkb-watch" id="mkb-watch" role="radiogroup" aria-label="Part to watch">' + ch.watch.map(function (w) { return '<button type="button" role="radio" data-v="' + w + '">' + esc(cap1((ch.labels && ch.labels[w]) || I.watchNames[w] || w)) + '</button>'; }).join('') + '</div>';
      h += '<div class="mkb-shake-row"><button type="button" class="btn go mkb-act" id="mkb-shake">Shake it</button><button type="button" class="btn ghost mkb-snd" id="mkb-snd" aria-pressed="' + (st.sound ? 'true' : 'false') + '">Sound ' + (st.sound ? 'on' : 'off') + '</button></div>';
    }
    box.innerHTML = h;
    $$('.mkb-spot', box).forEach(function (b) { b.addEventListener('click', function () { checkSpot(b.dataset.test, b.dataset.spot); }); });
    rove($('.mkb-spots', box), '.mkb-spot', false);
    if (id === 'ld') {
      var syncC = function () { radios(box, '.mkb-cyl', function (b) { return +b.dataset.cyl === st.cyl; }); $('#mkb-ld-n', box).textContent = st.cyl; };
      $$('.mkb-cyl', box).forEach(function (b) { b.addEventListener('click', function () { st.cyl = +b.dataset.cyl; syncC(); }); });
      rove($('.mkb-cyls', box), '.mkb-cyl', true); syncC();
      $('#mkb-ld-go', box).addEventListener('click', function () { var r = st.job.run('ld', { cyl: st.cyl }); st.last = r; drawView(r); showRead(r); addNote(r); });
      $$('.mkb-lis', box).forEach(function (b) { b.addEventListener('click', function () { var r = st.job.run('ld', { listen: b.dataset.w }); st.last = r; showRead(r); addNote(r); }); });
      rove($('.mkb-listen', box), '.mkb-lis', false);
    }
    if (/^play:/.test(id)) {
      var sync = function () {
        if ($('#mkb-corner', box)) radios(box, '#mkb-corner button', function (b) { return b.dataset.v === st.corner; });
        if ($('#mkb-grip', box)) radios(box, '#mkb-grip button', function (b) { return b.dataset.v === st.grip; });
        radios(box, '#mkb-watch button', function (b) { return b.dataset.v === st.watch; });
      };
      [['#mkb-corner', 'corner'], ['#mkb-grip', 'grip'], ['#mkb-watch', 'watch']].forEach(function (p) {
        var g = $(p[0], box); if (!g) return;
        $$('button', g).forEach(function (b) { b.addEventListener('click', function () { st[p[1]] = b.dataset.v; sync(); drawView(); }); });
        rove(g, 'button', true);
      });
      sync();
      $('#mkb-shake', box).addEventListener('click', function () { shake(0, 0); });
      $('#mkb-snd', box).addEventListener('click', function (e) { st.sound = !st.sound; lsSet('gdp-mkb-sound', st.sound ? 'on' : 'off'); e.currentTarget.setAttribute('aria-pressed', st.sound ? 'true' : 'false'); e.currentTarget.textContent = 'Sound ' + (st.sound ? 'on' : 'off'); });
    }
  }
  function cap1(s) { s = String(s); return s.charAt(0).toUpperCase() + s.slice(1); }
  function gripIcon(g) {
    var a = g === '39' ? '<rect x="1" y="9" width="5" height="8" rx="2.5"/><rect x="20" y="9" width="5" height="8" rx="2.5"/>' : '<rect x="9" y="1" width="8" height="5" rx="2.5"/><rect x="9" y="20" width="8" height="5" rx="2.5"/>';
    return '<svg viewBox="0 0 26 26" width="26" height="26" aria-hidden="true" class="mkb-gi"><circle cx="13" cy="13" r="9" fill="none" stroke="currentColor" stroke-width="2.5"/>' + a + (g === '126b' ? '<text x="13" y="16.5" text-anchor="middle" font-size="9" font-weight="800">B</text>' : '') + '</svg>';
  }
  function checkSpot(test, spot) {
    var r = st.job.run('find', { test: test, spot: spot }); st.last = r; st.lastSpot = spot;
    showRead(r); addNote(r); drawView(st.lastView || null, true);
  }
  // play: shake the part. dx / dy come from the gamepad layer (GDPMechBay.shake); 0, 0 = the on-screen button.
  function shake(dx, dy) {
    if (!st || !st.job || st.done || !/^play:/.test(st.test || '')) return null;
    var ch = st.info.checks[st.test];
    if (ch.grips && (dx || dy)) { var g = Math.abs(dy) >= Math.abs(dx) ? (st.grip === '126b' ? '126b' : '126') : '39'; if (ch.grips.indexOf(g) >= 0) st.grip = g; renderCtl(); }
    var r = st.job.run(st.test, { corner: ch.corners ? st.corner : '-', grip: ch.grips ? st.grip : null, watch: st.watch });
    st.last = r; drawView(r); showRead(r); addNote(r);
    if (r.clunk) { clunk(); say('Clunk. ' + r.text); }
    return r;
  }
  function clunk() {
    if (!st.sound) return;
    try {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      audio = audio || new C(); var t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.18);
    } catch (e) { /* no sound: the visual cue still shows */ }
  }

  // ---------------------------------------------------------------- results
  function fmtVal(r) {
    if (typeof r.value !== 'number') return null;
    var d = r.unit === '%' ? 1 : r.unit === 'psi' ? 1 : /V/.test(r.unit) && r.value < 1 ? 2 : r.unit === 'V' && r.id === 'chg:ocv' ? 2 : 1;
    return r.value.toFixed(d) + ' ' + r.unit;
  }
  function judgeTag(r) {
    if (!LV[st.lvl].judge || !r.judge || r.judge === 'info') return '';
    return { out: '<span class="mkb-j bad">Not right</span>', warn: '<span class="mkb-j warn">Borderline</span>', in: '<span class="mkb-j ok">Normal</span>' }[r.judge] || '';
  }
  function basisLine(r) {
    var w = { sourced: 'Sourced value', design: 'Design value inside the sourced band', generated: 'Generated reading, judged against the sourced limit', qualitative: 'What you see / hear' }[r.basis] || '';
    return '<p class="mkb-basis">' + esc(w) + (r.refUrl ? ' · <a href="' + esc(r.refUrl) + '" target="_blank" rel="noopener">' + esc(shortRef(r.refTitle)) + '</a>' : '') + '</p>';
  }
  function showRead(r) {
    var v = fmtVal(r), box = $('#mkb-read', ov);
    box.innerHTML = '<div class="mkb-r mkb-r--' + esc(r.judge || 'info') + '">' + (r.title ? '<h3>' + esc(r.title) + '</h3>' : '') +
      (v ? '<div class="mkb-lcd"><b>' + esc(v) + '</b>' + (r.spec && LV[st.lvl].judge ? '<small>Spec: ' + esc(r.spec) + '</small>' : '') + '</div>' : (r.spec && LV[st.lvl].judge ? '<p class="mkb-spec">Spec: ' + esc(r.spec) + '</p>' : '')) +
      (r.setup ? '<p class="mkb-setup">' + esc(r.setup) + '</p>' : '') +
      '<p class="mkb-rt">' + judgeTag(r) + esc(r.text) + '</p>' + (r.clunk ? '<p class="mkb-clunk" aria-hidden="true">CLUNK</p>' : '') + basisLine(r) + '</div>';
  }
  function addNote(r) {
    if (!r || !r.title || r.judge === 'info' && !r.text) return;
    var key = r.id; if (st.notes.some(function (n) { return n.key === key; })) { st.notes = st.notes.filter(function (n) { return n.key !== key; }); }
    st.notes.unshift({ key: key, r: r });
    var ol = $('#mkb-notes', ov);
    ol.innerHTML = st.notes.slice(0, 40).map(function (n) { var x = n.r, v = fmtVal(x); return '<li><b>' + esc(x.title) + '</b><span class="mkb-n-v">' + esc(v || x.text) + '</span>' + (LV[st.lvl].judge && x.judge && x.judge !== 'info' ? (x.judge === 'out' ? '<em class="bad">not right</em>' : x.judge === 'warn' ? '<em class="warn">borderline</em>' : '<em class="ok">normal</em>') : '') + '</li>'; }).join('');
  }

  // ---------------------------------------------------------------- the view: plan-view car, gauge, block tester, leak-down gauge, meter, corner / mount / belt
  function drawView(r, keep) { drawView0(r, keep); fixLeaders($('#mkb-view', ov)); }
  function drawView0(r, keep) {
    var v = $('#mkb-view', ov), I = st.info, id = st.test || '', h = $('#mkb-view-h', ov), sub = $('#mkb-view-sub', ov);
    if (!keep) st.lastView = r || null;
    r = keep ? st.lastView : r;
    if (/^smoke:/.test(id) || id === 'cool:inspect' || (!id && (I.family === 'smoke' || I.family === 'cool'))) {
      var test = /^smoke:/.test(id) ? id : (I.family === 'cool' || id === 'cool:inspect') ? 'cool:inspect' : null;
      h.textContent = 'The car from above'; sub.textContent = 'Front at the top';
      v.innerHTML = planCar(test, r) + (test ? spotKey(test) : '') + legend(test && /^smoke/.test(test) ? [['puff', 'Grey cloud: smoke escaping']] : test ? [['drip', 'Blue drop: coolant dripping under pressure']] : null);
      bindMarkers(v, test);
      return;
    }
    if (id === 'cool:pressurize' || id === 'cool:cap') { h.textContent = id === 'cool:cap' ? 'Cap on the test adapter' : 'Pressure gauge'; sub.textContent = ''; v.innerHTML = gauge(r); animGauge(v, r); return; }
    if (id === 'block:sniff') { h.textContent = 'Combustion leak tester'; sub.textContent = ''; v.innerHTML = blockFig(r) + legend(LESSON.block.legend); animFluid(v, r); return; }
    if (id === 'ld') { h.textContent = 'Leak-down gauge'; sub.textContent = r && r.cyl ? 'Cylinder ' + r.cyl : ''; v.innerHTML = ldGauge(r); return; }
    if (/^chg:/.test(id) && id !== 'chg:belt') { h.textContent = id === 'chg:amps' ? 'Amp clamp' : 'Meter'; sub.textContent = ''; v.innerHTML = meterFace(r, id) + chgFig(id); return; }
    if (/^play:/.test(id) || id === 'chg:belt') {
      var check = id === 'chg:belt' ? 'belt' : id.split(':')[1], moving = r && r.moves ? r.moves : null;
      if (check === 'mount') { h.textContent = 'Engine and mounts, from above'; sub.textContent = 'Front at the top'; v.innerHTML = mountFig(moving); }
      else if (check === 'belt' || check === 'pulley') { h.textContent = 'Front of the engine: drive belt'; sub.textContent = ''; v.innerHTML = beltFig(moving, id === 'chg:belt' && r && r.judge === 'out'); }
      else { h.textContent = (st.corner === 'RF' ? 'Front right' : 'Front left') + ' corner, from the front'; sub.textContent = 'Wheel off the ground'; v.innerHTML = cornerFig(moving, st.corner); }
      if (moving) { var ch = I.checks[id] || I.checks['play:mount'] || {}; var nm = (I.checks['play:mount'].labels || {})[moving] || I.watchNames[moving] || moving; v.insertAdjacentHTML('beforeend', '<p class="mkb-mvt">Moves: ' + esc(cap1(nm)) + (r.clunk ? ' <span class="mkb-cue" aria-hidden="true">CLUNK</span>' : '') + '</p>'); void ch; }
      if (moving) v.insertAdjacentHTML('beforeend', legend([['mv', 'Orange outline: the part that moved']]));
      return;
    }
    h.textContent = 'The car'; sub.textContent = '';
    v.innerHTML = '<div class="mkb-plain">' + (r ? '<p>' + esc(r.text) + '</p>' : '<p class="mkb-muted">Pick a test on the right. Results and drawings show here.</p>') + '</div>';
  }
  // plan view: 0..100 wide, 0..160 long, front at the top (the engine's spot layout)
  function planCar(test, r) {
    var I = st.info, two = I.banks === 2, b = '';
    b += '<rect x="6" y="0" width="88" height="160" rx="22" class="body"/>';
    b += '<rect x="12" y="4" width="76" height="50" rx="10" class="bay"/>';
    b += '<path d="M14 58 Q50 50 86 58 L82 70 Q50 64 18 70 Z" class="glass2"/>';
    b += '<rect x="18" y="72" width="64" height="48" rx="6" class="cabin"/>';
    [[0, 22], [88, 22], [0, 112], [88, 112]].forEach(function (p) { b += '<rect x="' + p[0] + '" y="' + p[1] + '" width="12" height="26" rx="4" class="wheel"/>'; });
    b += '<rect x="' + (two ? 32 : 36) + '" y="14" width="' + (two ? 36 : 28) + '" height="26" rx="4" class="eng"/>';
    b += '<path d="M50 40 L50 98 L44 150 L44 160" class="exh"/>';
    b += '<rect x="14" y="124" width="26" height="16" rx="3" class="tank"/>';
    b += '<text x="104" y="-4" class="lb tiny" text-anchor="end">FRONT ▲</text>';
    var spots = test ? I.spots[test] || [] : [], leak = (r && (r.smokeAt || r.dripAt)) || [];
    // spots all in the engine bay (cooling, intake): zoom to the front half so the numbers stay big and apart
    var front = spots.length && spots.every(function (q) { return q.y <= 50; });
    if (!front) b += '<text x="27" y="134" class="lb tiny2" text-anchor="middle">fuel tank</text>';
    if (test === 'cool:inspect') b += '<rect x="16" y="2.5" width="68" height="5" rx="1.5" class="radf"/><text x="-6" y="-4" class="lb tiny2">Radiator</text><line x1="12" y1="-3" x2="20" y2="3" class="ld thin"/>';
    spots.forEach(function (s, i) {
      var hit = leak.indexOf(s.id) >= 0, found = st.lastSpot === s.id;
      // the smoke / drip is drawn on the side away from the nearest other spot, so it can only point at this one
      var ax = 0, ay = 1;
      if (hit) { var best = -1; for (var k = 0; k < 8; k++) { var dx = Math.cos(k * Math.PI / 4), dy = Math.sin(k * Math.PI / 4), px = s.x + dx * 9, py = s.y + dy * 9, m = 1e9;
        spots.forEach(function (o) { if (o !== s) m = Math.min(m, Math.hypot(o.x - px, o.y - py)); }); if (m > best + 0.01) { best = m; ax = dx; ay = dy; } } }
      var ox = (s.x + ax * 9).toFixed(1), oy = (s.y + ay * 9).toFixed(1);
      if (hit && /^smoke/.test(test)) b += '<g class="puffs' + (RM.matches ? ' static' : '') + '" transform="translate(' + ox + ' ' + (+oy + 4) + ')"><circle cx="0" cy="-7" r="4.5"/><circle cx="5" cy="-12" r="5.5"/><circle cx="-4" cy="-16" r="5"/></g>';
      if (hit && test === 'cool:inspect') b += '<g class="drips' + (RM.matches ? ' static' : '') + '" transform="translate(' + ox + ' ' + oy + ')"><path d="M0 -3.5 C-2.6 0.5 -2.6 3 0 3 C2.6 3 2.6 0.5 0 -3.5 Z" class="drip"/><ellipse cx="0" cy="6" rx="4.2" ry="1.3" class="pud"/></g>';
      b += '<g class="mk' + (found ? ' on' : '') + '" data-spot="' + esc(s.id) + '"><circle cx="' + s.x + '" cy="' + s.y + '" r="4.4"/><text x="' + s.x + '" y="' + (s.y + 2) + '" text-anchor="middle">' + (i + 1) + '</text></g>';
    });
    var smokeTxt = leak.length ? (test === 'cool:inspect' ? 'Coolant drips at one spot.' : 'Smoke escapes at one spot.') : '';
    return '<div class="mkb-plan' + (front ? ' front' : '') + '">' + svg(front ? '-8 -10 116 80' : '-12 -12 124 182', 'Plan view of the car' + (front ? ', front half' : '') + (test ? ' with numbered check spots' : ''), 'Car from above, front at the top. ' + smokeTxt + ' Numbered spots match the list below.', b, 'mkb-plansvg') + '</div>';
  }
  function spotKey() { return ''; }
  function bindMarkers(v, test) {
    $$('.mk', v).forEach(function (g) { g.addEventListener('click', function () { if (test) checkSpot(test, g.getAttribute('data-spot')); }); });
  }
  // pressure gauge drawn as a share of the cap rating (design): 0, half, rated
  function gauge(r) {
    var cx = 120, cy = 116, R = 84, b = '';
    function pt(f, rr) { var a = (210 - 240 * f) * Math.PI / 180; return [cx + rr * Math.cos(a), cy - rr * Math.sin(a)]; }
    var p0 = pt(0, R), p1 = pt(1, R);
    b += '<path d="M' + p0[0] + ' ' + p0[1] + ' A' + R + ' ' + R + ' 0 1 1 ' + p1[0] + ' ' + p1[1] + '" class="garc"/>';
    for (var i = 0; i <= 8; i++) { var f = i / 8, a = pt(f, R - 2), c = pt(f, R - (i % 4 ? 10 : 16)); b += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + c[0] + '" y2="' + c[1] + '" class="gtick"/>'; }
    var l0 = pt(0, R - 30), lh = pt(0.5, R - 30), l1 = pt(1, R - 30);
    b += '<text x="' + l0[0] + '" y="' + (l0[1] + 5) + '" class="lb" text-anchor="middle">0</text><text x="' + lh[0] + '" y="' + (lh[1] + 5) + '" class="lb" text-anchor="middle">½</text><text x="' + (l1[0] - 6) + '" y="' + (l1[1] + 5) + '" class="lb" text-anchor="middle">rated</text>';
    b += '<text x="' + cx + '" y="' + (cy + 66) + '" class="lb sm" text-anchor="middle">scale: share of the cap rating</text>';
    var f0 = r && r.trace ? r.trace[r.trace.length - 1] : r && r.capBad === true ? 0.3 : r && r.id === 'cool:cap' ? 1 : 0;
    b += '<g class="gneedle" id="mkb-needle" style="transform-origin:' + cx + 'px ' + cy + 'px;transform:rotate(' + (240 * f0) + 'deg)"><line x1="' + cx + '" y1="' + cy + '" x2="' + pt(0, R - 14)[0] + '" y2="' + pt(0, R - 14)[1] + '" class="needle big"/></g><circle cx="' + cx + '" cy="' + cy + '" r="7" class="tool"/>';
    return '<div class="mkb-gauge">' + svg('0 0 240 192', 'Pressure gauge, scale as a share of the cap rating', 'Gauge from 0 to the cap’s rated pressure. The needle shows whether the pressure holds or falls.', b) +
      '<p class="mkb-muted mkb-gnote">The real gauge reads psi. The rating is stamped on the cap / in the service info; this drawing shows it as a share of that rating (design).</p></div>';
  }
  function animGauge(v, r) {
    var n = $('#mkb-needle', v); if (!n || !r) return;
    var tr = r.id === 'cool:cap' ? (r.capBad ? [0, 0.6, 0.45, 0.35, 0.3] : [0, 0.6, 1, 1, 1]) : [0, 0.5, 1].concat(r.trace || []);
    if (RM.matches) { n.style.transform = 'rotate(' + 240 * tr[tr.length - 1] + 'deg)'; return; }
    var t0 = null, dur = 2600;
    function step(ts) {
      if (!document.body.contains(n)) return;
      if (t0 == null) t0 = ts; var p = Math.min(1, (ts - t0) / dur), x = p * (tr.length - 1), i = Math.floor(x), f = x - i;
      var val = i >= tr.length - 1 ? tr[tr.length - 1] : tr[i] + (tr[i + 1] - tr[i]) * f;
      n.style.transform = 'rotate(' + 240 * val + 'deg)'; if (p < 1) requestAnimationFrame(step);
    }
    n.style.transform = 'rotate(0deg)'; requestAnimationFrame(step);
  }
  function blockFig(r) {
    var y = r && r.color === 'yellow', b = '';
    b += '<rect x="60" y="150" width="200" height="40" rx="6" class="part"/><rect x="60" y="164" width="200" height="26" class="coolant"/><rect x="140" y="118" width="40" height="46" class="part"/><rect x="140" y="146" width="40" height="18" class="coolant"/>';
    b += '<path d="M134 96 L186 96 L180 118 L140 118 Z" class="tool"/><rect x="146" y="22" width="28" height="74" rx="6" class="glass"/>';
    b += '<rect x="149" y="50" width="22" height="44" rx="3" class="fluid-b' + (y ? ' to-y' : '') + '" id="mkb-fluid"/>';
    b += arrow(160, 142, 160, 104, 'up');
    b += lab(206, 60, y ? 'Fluid: yellow' : 'Fluid: blue', 'start', [172, 64]);
    b += lab(206, 112, 'Cone in the neck', 'start', [182, 106]);
    b += lab(54, 140, 'Air gap', 'end', [142, 138]);
    b += lab(270, 160, 'Radiator', 'start', null);
    b += lab(270, 184, 'Coolant', 'start', [258, 180]);
    return '<div class="mkb-blk">' + svg('0 0 360 200', 'Combustion leak tester on the radiator neck', y ? 'The test fluid has turned yellow: combustion gas in the coolant.' : 'The test fluid is blue: no combustion gas found.', b) + '</div>';
  }
  function animFluid(v, r) {
    var f = $('#mkb-fluid', v); if (!f || !r || r.color !== 'yellow' || RM.matches) return;
    f.classList.remove('to-y'); f.getBoundingClientRect(); setTimeout(function () { f.classList.add('to-y'); }, 60);
  }
  function ldGauge(r) {
    var b = '', x0 = 24, x1 = 336, max = 60;
    function X(p) { return x0 + (x1 - x0) * Math.min(p, max) / max; }
    b += '<rect x="' + X(0) + '" y="40" width="' + (X(5) - X(0)) + '" height="26" class="bd0"/><rect x="' + X(5) + '" y="40" width="' + (X(10) - X(5)) + '" height="26" class="bd1"/><rect x="' + X(10) + '" y="40" width="' + (X(20) - X(10)) + '" height="26" class="bd2"/><rect x="' + X(20) + '" y="40" width="' + (X(max) - X(20)) + '" height="26" class="bd3"/>';
    for (var p = 0; p <= max; p += 10) b += '<line x1="' + X(p) + '" y1="66" x2="' + X(p) + '" y2="74" class="gtick"/><text x="' + X(p) + '" y="92" class="lb sm" text-anchor="middle">' + p + '</text>';
    b += '<text x="' + x1 + '" y="112" class="lb sm" text-anchor="end">leakage, %</text>';
    if (r && typeof r.value === 'number') b += '<path d="M' + X(r.value) + ' 36 l-7 -12 h14 z" class="ptr"/><line x1="' + X(r.value) + '" y1="36" x2="' + X(r.value) + '" y2="70" class="needle"/><text x="' + Math.max(x0 + 30, Math.min(x1 - 30, X(r.value))) + '" y="18" class="lb" text-anchor="middle">' + r.value.toFixed(1) + ' %</text>';
    else b += '<text x="180" y="20" class="lb sm" text-anchor="middle">Pick a cylinder, then feed it air</text>';
    return '<div class="mkb-ldg">' + svg('0 0 360 120', 'Leak-down gauge, 0 to 60 percent', r && r.value != null ? 'Cylinder ' + r.cyl + ' leaks ' + r.value.toFixed(1) + ' percent.' : 'No reading yet.', b) +
      legend([['bd1', '5–10 % great to good'], ['bd2', '10–20 % still OK'], ['bd3', 'Above 20 % investigate (MS5)']]) + '</div>';
  }
  function meterFace(r, id) {
    var fn = { 'chg:ocv': 'V DC', 'chg:idle': 'V DC', 'chg:loaded': 'V DC', 'chg:vd_pos': 'V DC (drop)', 'chg:vd_gnd': 'V DC (drop)', 'chg:ripple': 'V AC', 'chg:amps': 'A (clamp)' }[id] || '';
    var v = r ? fmtVal(r) : null;
    return '<div class="mkb-meter"><p class="mkb-tool">' + esc(id === 'chg:amps' ? TOOLWORD.clamp : TOOLWORD.meter) + ' · ' + esc(fn) + '</p><div class="mkb-meter__lcd"><b>' + esc(v ? v : id === 'chg:amps' && r ? (r.judge === 'out' ? 'LOW' : 'OK') : '— — —') + '</b></div>' +
      (id === 'chg:amps' ? '<p class="mkb-muted">Compare the amps with the generator label / service info: this game does not invent an amp rating.</p>' : '') + '</div>';
  }
  function chgFig(id) {
    var where = { 'chg:ocv': 'Leads on the battery posts, engine off', 'chg:idle': 'Leads on the battery posts, 2,000 rpm, no load', 'chg:loaded': 'Leads on the battery posts, 2,000 rpm, loaded', 'chg:vd_pos': 'Red lead on the generator B terminal, black on battery +', 'chg:vd_gnd': 'Red lead on the generator case, black on battery −', 'chg:ripple': 'Meter on V AC: B terminal to battery −', 'chg:amps': 'Clamp round the B+ wire, arrow toward the battery' }[id];
    return where ? '<p class="mkb-hook"><b>Hook-up:</b> ' + esc(where) + '</p>' : '';
  }
  // the corner, seen from the front (LF: wheel on the right of the drawing; RF mirrored). Parts carry data-part for the wobble.
  function cornerFig(moving, corner) {
    var b = '', P = function (id, inner) { return '<g class="pt' + (moving === id ? ' mv' + (RM.matches ? ' still' : '') : '') + (st.watch === id ? ' watch' : '') + '" data-part="' + id + '">' + inner + '</g>'; };
    var m = corner === 'RF';
    b += '<g' + (m ? ' transform="translate(360 0) scale(-1 1)"' : '') + '>';
    b += '<rect x="20" y="86" width="74" height="20" rx="4" class="part"/>';
    b += P('inner_tr', '<circle cx="100" cy="96" r="8" class="joint"/>');
    b += '<line x1="108" y1="96" x2="186" y2="96" class="rod"/>';
    b += P('outer_tr', '<circle cx="192" cy="98" r="8" class="joint"/>');
    b += '<rect x="198" y="8" width="20" height="62" rx="5" class="part"/>';
    b += '<path d="M200 70 L220 70 L222 188 L206 188 Z" class="knuckle"/>';
    b += '<line x1="70" y1="208" x2="206" y2="196" class="arm"/>';
    b += P('balljoint', '<circle cx="212" cy="194" r="8" class="joint"/>');
    b += '<line x1="40" y1="160" x2="152" y2="160" class="rod"/>';
    b += P('link', '<line x1="152" y1="160" x2="152" y2="200" class="rod"/><circle cx="152" cy="160" r="5" class="joint"/><circle cx="152" cy="200" r="5" class="joint"/>');
    b += '<line x1="102" y1="140" x2="226" y2="132" class="axle"/>';
    b += P('inner_cv', '<rect x="86" y="128" width="22" height="22" rx="8" class="boot"/>');
    b += P('outer_cv', '<rect x="176" y="122" width="22" height="22" rx="8" class="boot"/>');
    b += P('hub', '<rect x="226" y="110" width="22" height="44" rx="5" class="hubp"/>');
    b += P('tire', '<rect x="246" y="38" width="64" height="188" rx="18" class="tyreR"/><rect x="254" y="92" width="48" height="80" rx="6" class="rim"/>');
    b += '</g>';
    function L(x, y, t, a, to) { if (m) { x = 360 - x; to = to ? [360 - to[0], to[1]] : to; a = a === 'start' ? 'end' : a === 'end' ? 'start' : a; } return lab(x, y, t, a, to); }
    b += L(352, 24, 'Tyre', 'end', [300, 42]);
    b += L(236, 16, 'Strut', 'start', [218, 22]);
    b += L(8, 76, 'Rack', 'start', [30, 88]);
    b += L(40, 48, 'Inner tie rod', 'start', [100, 89]);
    b += L(150, 24, 'Outer tie rod', 'middle', [192, 91]);
    b += L(8, 124, 'Inner CV', 'start', [88, 132]);
    b += L(130, 118, 'Outer CV', 'middle', [184, 126]);
    b += L(352, 248, 'Hub / bearing', 'end', [238, 152]);
    b += L(8, 186, 'Sway bar', 'start', [42, 162]);
    b += L(120, 228, 'Sway bar link', 'end', [150, 196]);
    b += L(228, 248, 'Lower ball joint', 'end', [212, 202]);
    return '<div class="mkb-corner">' + svg('0 0 360 256', (corner === 'RF' ? 'Front right' : 'Front left') + ' corner from the front, labelled', 'Steering rack, inner and outer tie rods, strut, knuckle, lower ball joint, sway bar and link, CV axle with inner and outer joints, hub and bearing, tyre.' + (moving ? ' The ' + moving.replace('_', ' ') + ' moves.' : ''), b) + '</div>';
  }
  function mountFig(moving) {
    var I = st.info, C = I.car, ms = E.mounts(C), b = '';
    var labs = I.checks['play:mount'].labels;
    if (C.transverse) {
      b += '<rect x="78" y="48" width="94" height="56" rx="10" class="part"/><rect x="172" y="40" width="94" height="70" rx="8" class="eng"/>';
      b += '<text x="125" y="80" class="lb sm" text-anchor="middle">Transmission</text><text x="219" y="80" class="lb sm" text-anchor="middle">Engine</text>';
      var pos = { mt_right: [278, 64], mt_left: [66, 70], mt_torque: [219, 124] };
      ms.forEach(function (m) { var p = pos[m.id]; b += '<g class="pt' + (moving === m.id ? ' mv' + (RM.matches ? ' still' : '') : '') + '" data-part="' + m.id + '"><rect x="' + (p[0] - 11) + '" y="' + (p[1] - 11) + '" width="22" height="22" rx="5" class="mount"/></g>'; });
      b += lab(8, 22, 'Left (transmission side) mount', 'start', [66, 59]);
      b += lab(352, 160, 'Right (engine side) mount', 'end', [282, 75]);
      b += lab(150, 160, 'Rear torque strut', 'end', [208, 128]);
    } else {
      b += '<rect x="140" y="16" width="80" height="78" rx="8" class="eng"/><rect x="134" y="94" width="92" height="58" rx="10" class="part"/>';
      b += '<text x="180" y="58" class="lb sm" text-anchor="middle">Engine</text><text x="180" y="128" class="lb sm" text-anchor="middle">Transmission</text>';
      var pos2 = { mt_lh: [126, 60], mt_rh: [234, 60], mt_trans: [180, 160] };
      ms.forEach(function (m) { var p = pos2[m.id]; b += '<g class="pt' + (moving === m.id ? ' mv' + (RM.matches ? ' still' : '') : '') + '" data-part="' + m.id + '"><rect x="' + (p[0] - 11) + '" y="' + (p[1] - 11) + '" width="22" height="22" rx="5" class="mount"/></g>'; });
      b += lab(8, 30, 'Left engine mount', 'start', [124, 49]);
      b += lab(352, 30, 'Right engine mount', 'end', [236, 49]);
      b += lab(180, 196, 'Transmission crossmember mount', 'middle', [180, 172]);
    }
    return '<div class="mkb-mount">' + svg('0 0 360 200', 'Engine and transmission from above with the mounts labelled', 'Front at the top. The mounts are labelled. Stand to the side, never in front, for the brake-torque test.', b) + '</div>';
  }
  function beltFig(moving, glazed) {
    var b = '', pul = { crank: [180, 168, 30, 'Crankshaft'], wp: [180, 70, 20, 'Water pump'], gen: [286, 52, 22, 'Generator'], idler: [92, 92, 15, 'Idler pulley'], tens: [268, 136, 15, 'Tensioner pulley'] };
    b += '<path d="M150 168 A30 30 0 0 0 210 168 L282 140 A15 15 0 0 0 286 122 L306 60 A22 22 0 0 0 266 42 L190 52 A20 20 0 0 0 162 62 L102 80 A15 15 0 0 0 82 104 Z" class="belt' + (glazed ? ' glazed' : '') + (moving === 'belt' || moving === 'tensioner' ? (RM.matches ? ' flut still' : ' flut') : '') + '"/>';
    b += '<g class="pt' + (moving === 'tensioner' ? ' mv' + (RM.matches ? ' still' : '') : '') + '" data-part="tensioner"><line x1="268" y1="136" x2="316" y2="176" class="arm"/><circle cx="316" cy="176" r="7" class="joint"/></g>';
    Object.keys(pul).forEach(function (k) { var p = pul[k], part = k === 'idler' ? 'idler' : k === 'tens' ? 'tens_pulley' : null; b += '<g class="pt' + (part && moving === part ? ' mv' + (RM.matches ? ' still' : '') : '') + '"' + (part ? ' data-part="' + part + '"' : '') + '><circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '" class="pulley"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" class="tool"/></g>'; });
    b += lab(180, 222, 'Crankshaft', 'middle', [180, 200]);
    b += lab(180, 22, 'Water pump', 'middle', [180, 50]);
    b += lab(352, 22, 'Generator', 'end', [298, 34]);
    b += lab(14, 140, 'Idler pulley', 'start', [86, 104]);
    b += lab(232, 112, 'Tensioner pulley', 'end', [256, 132]);
    b += lab(352, 214, 'Tensioner arm', 'end', [316, 184]);
    b += lab(14, 60, 'Belt', 'start', [120, 75]);
    return '<div class="mkb-belt">' + svg('0 0 360 232', 'Drive belt layout, labelled', 'Crankshaft, water pump, generator, idler pulley and tensioner with its arm. The belt runs round all of them.' + (glazed ? ' The belt is glazed.' : ''), b) + '</div>';
  }

  // ---------------------------------------------------------------- repair, verify, payout
  function doRepair() {
    if (!st.rep || st.done) return;
    var res = st.job.repair(st.rep.id), out = $('#mkb-res', ov);
    if (!res.correct) { out.innerHTML = '<div class="mkb-out bad"><b>Comeback.</b> ' + esc(res.message) + ' Keep testing.</div>'; say('Comeback. ' + res.message); return; }
    st.repaired = true;
    out.innerHTML = '<div class="mkb-out ok"><b>Repair done.</b> Re-test to prove the fix.</div><button type="button" class="btn go mkb-act" id="mkb-verify">Verify the fix</button>';
    $('#mkb-verify', ov).addEventListener('click', verify); $('#mkb-verify', ov).focus();
  }
  function verify() { if (st.done) return; finish(st.job.verify()); }
  function finish(ver) {
    st.done = true;
    var s = st.job.score(), rv = st.job.reveal(), mult = LV[st.lvl].mult, gain = Math.round(s.points * mult), stars = s.points >= 90 ? 3 : s.points >= 70 ? 2 : 1;
    award(gain, s, stars);
    var out = $('#mkb-res', ov);
    out.innerHTML = '<div class="mkb-win"><p class="eyebrow">Job closed</p><h3>' + esc(rv.name) + '</h3>' +
      '<p class="mkb-stars" aria-label="' + stars + ' of 3 stars">' + '★★★'.slice(0, stars) + '<span>' + '★★★'.slice(stars) + '</span></p>' +
      '<p><b>+' + gain + ' XP</b> · score ' + s.points + ' / 100 · ' + (s.wrongRepairs ? s.wrongRepairs + ' comeback' + (s.wrongRepairs > 1 ? 's' : '') : 'no comebacks') + '</p>' +
      '<h4>Verify</h4><ul class="mkb-ver">' + ver.map(function (r) { var v = fmtVal(r); return '<li><b>' + esc(r.title || r.id) + '</b> ' + esc(v ? v + ' · ' : '') + esc(r.text) + '</li>'; }).join('') + '</ul>' +
      '<h4>What was wrong</h4><p>' + esc(rv.lesson) + '</p>' +
      '<h4>How to prove it</h4><ol class="mkb-path">' + s.steps.map(function (x) { return '<li class="' + (x.done ? 'done' : '') + '">' + esc(x.label) + (x.done ? ' <em>✓ you did</em>' : '') + '</li>'; }).join('') + '</ol>' +
      '<p class="mkb-muted">' + esc(s.design) + '</p>' +
      '<div class="mkb-row"><button type="button" class="btn go mkb-act" id="mkb-again">Next mech job</button><button type="button" class="btn ghost mkb-act" id="mkb-lobby">Mech Bay home</button></div></div>';
    $('#mkb-do', ov).disabled = true;
    $('#mkb-again', ov).addEventListener('click', function () { nextJob(st.lvl, lsGet('gdp-mkb-fam') || 'all'); });
    $('#mkb-lobby', ov).addEventListener('click', lobby);
    try { out.scrollIntoView({ block: 'nearest', behavior: RM.matches ? 'auto' : 'smooth' }); } catch (e) { /* old browsers */ }
    say('Job closed. Plus ' + gain + ' XP.');
  }
  function award(gain, s, stars) {
    try {
      var raw = lsGet('gdp-sim-xp'), p = raw ? JSON.parse(raw) : {};
      ['xp', 'jobs', 'fixed', 'streak', 'best', 'stars'].forEach(function (k) { if (typeof p[k] !== 'number') p[k] = 0; });
      p.xp += gain; p.jobs++; p.fixed++; p.streak = s.wrongRepairs ? 0 : p.streak + 1; p.best = Math.max(p.best, p.streak); p.stars += stars;
      lsSet('gdp-sim-xp', JSON.stringify(p));
      window.dispatchEvent(new Event('gdp-sync-merged')); // sim.js reloads its profile and HUD on this event
    } catch (e) { /* keep playing */ }
    try { if (window.GDPPlayer) { window.GDPPlayer.log({ k: 'job', won: true, lvl: st.lvl, sys: FAMSYS[st.info.family], hints: 0, under: true, cb: s.wrongRepairs, stars: stars, mech: 1 }); if (window.GDPPlayer.toast) window.GDPPlayer.toast('Mech job fixed', '+' + gain + ' XP'); } } catch (e) { /* player layer optional */ }
  }

  // ---------------------------------------------------------------- boot
  function boot() {
    addEntry();
    var q = qs();
    if (q.mech) {
      if (q.mech === '1') open();
      else open({ cfg: q.cfg || 'GDP-I4P-FWD-AT', fault: q.mech, seed: +(q.seed || 1), level: q.lvl || null });
    }
  }
  window.GDPMechBay = { open: open, close: close, start: function (cfg, fault, seed, lvl) { return open({ cfg: cfg, fault: fault, seed: seed, level: lvl }); }, state: function () { return st; }, shake: shake, pick: function (id) { pickTest(id); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
