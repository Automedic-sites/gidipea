/* Gidipea Shop Bay: the car stage (CAR-01, 2026-12-05).
   What: a stylized plan-view (top-down, 2.5D shading) technical illustration of the Gidipea Reference Vehicle, front to the
   left, with the parts the Shop Bay can test placed where they sit on a typical front-engine car. Picking a part, fuse box,
   connector or test pans and zooms the "camera" to that spot (CSS transform, <= 600 ms, instant with reduced motion).
   Who uses it: sim.js calls window.GDPCarStage.mount(el) once and .focus(id, meta) when the tech picks a part.
   Locations are ILLUSTRATIVE (a design choice for teaching where to look), not a maker's component-locator chart.
   Ids not listed fall back to the car-data zone digit (1 engine bay, 2 instrument panel, 3 floor, 4 doors, 5 rear, 6 HV)
   and are marked "approximate". One SVG, transforms only, no per-frame JS.
   CAR-02 (2026-12-05): the car is also a picker. setParts(ids) draws a small dot on every part of this car that has a spot
   here; a tap picks the nearest dot (within about 44 px on screen) and calls onPick(id). When several dots are under the
   finger, the tap zooms the camera there first (2.4x on the whole car, 3.8x when parts are within ~22 px) and the next tap picks. The page
   never scrolls on a pick: the camera zooms on the stage instead. A pen or mouse hovering the stage previews the part name. */
(function () {
  'use strict';
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var W = 1000, H = 420;
  // [x, y, zoom, label]; x,y in the SVG's 1000 x 420 plan view. Front of the car is at the left, driver side at the bottom.
  var LOC = {
    BAT: [118, 112, 2.6, 'Battery'], 'PDC-U': [282, 96, 2.6, 'Under-hood fuse box'], ENGBLK: [205, 210, 1.9, 'Engine block'],
    STARTER: [176, 300, 2.6, 'Starter'], GEN: [262, 150, 2.6, 'Generator (alternator)'], BCS: [138, 140, 2.8, 'Battery current sensor'],
    ECM: [292, 318, 2.6, 'Engine control module'], TCM: [242, 338, 2.6, 'Transmission control module'], EBCM: [318, 360, 2.6, 'ABS module'],
    PSCM: [150, 352, 2.6, 'Power steering module'], CKP: [214, 272, 2.8, 'Crankshaft position sensor'], CMP1: [150, 196, 2.8, 'Camshaft sensor'], CMP2: [150, 226, 2.8, 'Camshaft sensor 2'],
    KS1: [228, 246, 2.8, 'Knock sensor'], KS2: [190, 246, 2.8, 'Knock sensor 2'],
    COIL1: [172, 174, 3, 'Coil 1'], COIL2: [196, 174, 3, 'Coil 2'], COIL3: [220, 174, 3, 'Coil 3'], COIL4: [244, 174, 3, 'Coil 4'],
    INJ1: [172, 200, 3, 'Injector 1'], INJ2: [196, 200, 3, 'Injector 2'], INJ3: [220, 200, 3, 'Injector 3'], INJ4: [244, 200, 3, 'Injector 4'],
    MAF: [318, 196, 2.8, 'Mass air flow sensor'], MAP: [286, 222, 2.8, 'MAP sensor'], ETB: [300, 212, 2.8, 'Throttle body'], PURGE_V: [300, 252, 2.8, 'Purge valve'],
    'O2-B1S1': [262, 286, 2.8, 'Upstream O2 sensor'], 'O2-B1S2': [470, 300, 2.6, 'Downstream O2 sensor'],
    ECT: [130, 248, 2.8, 'Coolant temp sensor'], FAN1: [78, 168, 2.6, 'Cooling fan 1'], FAN2: [78, 252, 2.6, 'Cooling fan 2'],
    'HL-L': [58, 340, 2.6, 'Left headlamp'], 'HL-R': [58, 80, 2.6, 'Right headlamp'], 'PL-LF': [72, 370, 2.8, 'Left front park lamp'], 'PL-RF': [72, 50, 2.8, 'Right front park lamp'],
    HORN: [62, 210, 2.8, 'Horn'], WIPER: [350, 120, 2.6, 'Wiper motor'], PNP: [262, 312, 2.8, 'Park/neutral switch'], NSW: [262, 312, 2.8, 'Neutral switch'],
    'WSS-LF': [176, 372, 2.6, 'Left front wheel speed sensor'], 'WSS-RF': [176, 48, 2.6, 'Right front wheel speed sensor'],
    'WSS-LR': [806, 372, 2.6, 'Left rear wheel speed sensor'], 'WSS-RR': [806, 48, 2.6, 'Right rear wheel speed sensor'],
    'PDC-I': [398, 320, 2.6, 'Interior fuse panel'], DLC: [418, 350, 2.8, 'Diagnostic connector (DLC)'], IGNSW: [402, 290, 2.8, 'Ignition switch'],
    BCM: [420, 250, 2.6, 'Body control module'], GWM: [424, 196, 2.6, 'Gateway module'], IPC: [392, 300, 2.6, 'Instrument cluster'], HVAC: [400, 210, 2.6, 'HVAC module'],
    ACM: [404, 150, 2.6, 'Audio module'], APP: [420, 318, 2.8, 'Accelerator pedal sensor'], BPP: [420, 290, 2.8, 'Brake pedal switch'], CPP: [420, 304, 2.8, 'Clutch pedal switch'],
    IMMO: [402, 278, 2.8, 'Immobiliser'], DOME: [600, 210, 2.6, 'Dome lamp'], RCM: [560, 210, 2.6, 'Restraints module'],
    DDM: [520, 386, 2.6, 'Driver door module'], PDM: [520, 34, 2.6, 'Passenger door module'], 'LOCK-DR': [560, 386, 2.8, 'Driver door lock'], 'LOCK-PS': [560, 34, 2.8, 'Passenger door lock'],
    'WIN-DR': [480, 386, 2.8, 'Driver window motor'], 'WIN-PS': [480, 34, 2.8, 'Passenger window motor'],
    FP: [770, 210, 2.6, 'Fuel pump (in tank)'], FLS: [790, 230, 2.8, 'Fuel level sender'], VENT_V: [840, 270, 2.8, 'EVAP vent valve'], FTP: [800, 190, 2.8, 'Fuel tank pressure sensor'],
    'TL-L': [944, 344, 2.6, 'Left tail lamp'], 'TL-R': [944, 76, 2.6, 'Right tail lamp'], RVL: [952, 210, 2.6, 'Reverse lamp'], CHMSL: [760, 210, 2.6, 'High-mount stop lamp'],
    C101: [300, 280, 2.6, 'Inline C101 (engine to front body)'], C201: [440, 340, 2.6, 'Inline C201 (dash to body)'], C202: [376, 80, 2.6, 'Inline C202 (dash to front)'],
    C401: [470, 372, 2.6, 'Inline C401 (driver door)'], C402: [470, 48, 2.6, 'Inline C402 (passenger door)'], C501: [720, 300, 2.6, 'Inline C501 (rear body)'],
    'AB-DR': [420, 290, 2.8, 'Driver airbag'], 'AB-PS': [420, 120, 2.8, 'Passenger airbag'], CLKSPR: [410, 300, 2.8, 'Clock spring'],
    // V6 / V8 builds: second bank and direct-injection parts sit on the same engine (illustrative)
    COIL5: [172, 246, 3, 'Coil 5'], COIL6: [196, 246, 3, 'Coil 6'], COIL7: [220, 246, 3, 'Coil 7'], COIL8: [244, 246, 3, 'Coil 8'],
    INJ5: [172, 226, 3, 'Injector 5'], INJ6: [196, 226, 3, 'Injector 6'],
    DI1: [172, 206, 3, 'Direct injector 1'], DI2: [196, 206, 3, 'Direct injector 2'], DI3: [220, 206, 3, 'Direct injector 3'], DI4: [244, 206, 3, 'Direct injector 4'],
    DI5: [172, 232, 3, 'Direct injector 5'], DI6: [196, 232, 3, 'Direct injector 6'], DI7: [220, 232, 3, 'Direct injector 7'], DI8: [244, 232, 3, 'Direct injector 8'],
    HPP: [256, 262, 2.8, 'High-pressure fuel pump'], FRP: [262, 222, 2.8, 'Fuel rail pressure sensor'],
    'O2-B2S1': [240, 296, 2.8, 'Bank 2 upstream O2 sensor'], 'O2-B2S2': [500, 300, 2.6, 'Bank 2 downstream O2 sensor'],
    AWDM: [870, 260, 2.6, 'AWD module'], AWD_CPL: [880, 210, 2.6, 'AWD coupling'], XFER: [520, 210, 2.6, 'Transfer case'], TCCM: [540, 240, 2.6, 'Transfer case module'], 'XFER-SW': [424, 230, 2.8, '4WD switch'],
    'FIS-L': [110, 370, 2.8, 'Left front impact sensor'], 'FIS-R': [110, 50, 2.8, 'Right front impact sensor'], 'PT-DR': [600, 370, 2.8, 'Driver belt pretensioner'], 'PT-PS': [600, 50, 2.8, 'Passenger belt pretensioner']
  };
  var ZONE = { 1: [210, 210, 1.7, 'Engine bay'], 2: [410, 250, 1.9, 'Instrument panel'], 3: [560, 210, 1.7, 'Floor'], 4: [520, 210, 1.4, 'Doors'], 5: [850, 210, 1.7, 'Rear of the car'], 6: [650, 210, 1.4, 'HV zone'] };
  var host = null, cam = null, mark = null, lbl = null, cur = null, picks = [], pickFn = null, tip = null;
  function svg() {
    var s = '<svg class="cs-svg" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' +
      '<defs><linearGradient id="csBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9E3D8"/><stop offset=".5" stop-color="#FFFDF9"/><stop offset="1" stop-color="#E2DBCD"/></linearGradient>' +
      '<linearGradient id="csGlass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9FB3C2"/><stop offset="1" stop-color="#C9D6DF"/></linearGradient>' +
      '<pattern id="csHatch" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="#D3C9B8" stroke-width="1"/></pattern></defs>' +
      // shadow + wheels
      '<ellipse cx="500" cy="214" rx="480" ry="200" fill="#16181B" opacity=".07"/>' +
      [[176, 26], [176, 394], [806, 26], [806, 394]].map(function (w) { return '<rect x="' + (w[0] - 58) + '" y="' + (w[1] - 22) + '" width="116" height="44" rx="14" class="cs-tyre"/><rect x="' + (w[0] - 30) + '" y="' + (w[1] - 10) + '" width="60" height="20" rx="6" class="cs-hub"/>'; }).join('') +
      // body shell
      '<path d="M70 70 Q40 90 38 210 Q40 330 70 350 Q120 392 260 396 L800 398 Q930 394 958 350 Q972 300 972 210 Q972 120 958 70 Q930 26 800 22 L260 24 Q120 28 70 70Z" fill="url(#csBody)" class="cs-shell"/>' +
      // engine bay (hood off, hatched floor)
      '<path d="M76 82 Q56 110 56 210 Q56 310 76 338 Q110 372 250 376 L340 376 L340 44 L250 44 Q110 48 76 82Z" fill="url(#csHatch)" class="cs-bay"/>' +
      // radiator + fans
      '<rect x="60" y="110" width="22" height="200" rx="4" class="cs-part"/><circle cx="82" cy="168" r="34" class="cs-fan"/><circle cx="82" cy="252" r="34" class="cs-fan"/>' +
      '<path d="M82 140v56M54 168h56M82 224v56M54 252h56" class="cs-thin"/>' +
      // headlamps
      '<path d="M48 60 L96 48 L96 96 L52 104Z" class="cs-lamp"/><path d="M48 360 L96 372 L96 324 L52 316Z" class="cs-lamp"/>' +
      // engine block, coils, injectors
      '<rect x="146" y="150" width="122" height="120" rx="14" class="cs-engine"/><rect x="156" y="160" width="102" height="54" rx="8" class="cs-head"/>' +
      [172, 196, 220, 244].map(function (x) { return '<circle cx="' + x + '" cy="174" r="9" class="cs-coil"/><rect x="' + (x - 4) + '" y="192" width="8" height="16" rx="3" class="cs-inj"/>'; }).join('') +
      '<rect x="160" y="236" width="96" height="10" rx="5" class="cs-thin-f"/>' +
      // transaxle, starter, generator
      '<rect x="196" y="282" width="92" height="66" rx="12" class="cs-part"/><rect x="160" y="290" width="34" height="20" rx="8" class="cs-motor"/><circle cx="262" cy="150" r="18" class="cs-motor"/>' +
      // battery + fuse box (PDC-U)
      '<rect x="88" y="84" width="62" height="56" rx="6" class="cs-bat"/><text x="102" y="104" class="cs-t">+</text><text x="128" y="104" class="cs-t">−</text>' +
      '<rect x="256" y="72" width="56" height="48" rx="6" class="cs-fuse"/><path d="M262 84h44M262 96h44M262 108h44" class="cs-thin"/>' +
      // intake + throttle + MAF
      '<path d="M268 196 L300 212 L344 196" class="cs-duct"/><circle cx="300" cy="212" r="12" class="cs-part"/>' +
      // ECM, TCM, ABS, steering
      '<rect x="270" y="300" width="44" height="34" rx="5" class="cs-mod"/><rect x="226" y="326" width="34" height="26" rx="4" class="cs-mod"/><rect x="300" y="344" width="36" height="30" rx="5" class="cs-mod"/>' +
      '<rect x="120" y="340" width="70" height="14" rx="7" class="cs-thin-f"/>' +
      // exhaust down the floor
      '<path d="M262 280 L262 300 Q262 304 300 304 L860 304 Q890 304 900 330" class="cs-exh"/><ellipse cx="470" cy="304" rx="26" ry="12" class="cs-part"/>' +
      // windscreen + dash
      '<path d="M346 52 Q372 210 346 368 L378 368 Q398 210 378 52Z" fill="url(#csGlass)" class="cs-glass"/>' +
      '<rect x="384" y="60" width="50" height="300" rx="10" class="cs-dash"/><rect x="384" y="306" width="30" height="30" rx="5" class="cs-fuse"/><path d="M388 316h22M388 326h22" class="cs-thin"/>' +
      '<rect x="406" y="340" width="26" height="16" rx="3" class="cs-mod"/><circle cx="408" cy="298" r="22" class="cs-wheel"/>' +
      '<rect x="408" y="236" width="24" height="28" rx="4" class="cs-mod"/><rect x="412" y="184" width="22" height="26" rx="4" class="cs-mod"/>' +
      // seats, console, doors
      '<rect x="470" y="250" width="96" height="84" rx="16" class="cs-seat"/><rect x="470" y="86" width="96" height="84" rx="16" class="cs-seat"/><rect x="640" y="80" width="80" height="260" rx="18" class="cs-seat"/>' +
      '<rect x="476" y="190" width="150" height="40" rx="10" class="cs-console"/><rect x="546" y="198" width="28" height="24" rx="4" class="cs-mod"/>' +
      '<path d="M440 30 L610 30 M440 390 L610 390" class="cs-door"/><path d="M612 26 L612 40 M612 380 L612 394" class="cs-thin"/>' +
      // rear glass, fuel tank, trunk, tail lamps
      '<path d="M730 60 Q752 210 730 360 L756 360 Q776 210 756 60Z" fill="url(#csGlass)" class="cs-glass"/>' +
      '<rect x="740" y="160" width="110" height="100" rx="16" class="cs-tank"/><circle cx="770" cy="210" r="14" class="cs-part"/>' +
      '<path d="M944 52 L966 70 L966 110 L930 104Z" class="cs-tail"/><path d="M944 368 L966 350 L966 310 L930 316Z" class="cs-tail"/>' +
      '<rect x="944" y="196" width="18" height="28" rx="3" class="cs-tail"/>' +
      // labels (overview)
      '<g class="cs-labels"><text x="200" y="138">ENGINE BAY</text><text x="410" y="40">DASH</text><text x="560" y="150">CABIN</text><text x="860" y="150">REAR</text><text x="40" y="414">FRONT</text></g>' +
      '</svg>';
    return s;
  }
  function mount(el) {
    host = el; if (!host) return;
    host.innerHTML = '<div class="cs-view"><div class="cs-cam" id="cs-cam">' + svg() + '<span class="cs-mark" id="cs-mark"><i></i></span></div><span class="cs-tip hidden" id="cs-tip" aria-hidden="true"></span></div>' +
      '<div class="cs-bar"><span class="cs-lbl" id="cs-lbl">Gidipea Reference Vehicle · plan view</span><span class="cs-read hidden" id="cs-read" aria-hidden="true"></span><button type="button" class="cs-btn" id="cs-all" aria-label="Show the whole car">Whole car</button></div>';
    cam = host.querySelector('#cs-cam'); mark = host.querySelector('#cs-mark'); lbl = host.querySelector('#cs-lbl');
    host.querySelector('#cs-all').addEventListener('click', function () { overview(); });
    tip = host.querySelector('#cs-tip');
    var view = host.querySelector('.cs-view'), down = null;
    view.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY }; });
    view.addEventListener('pointerup', function (e) {
      if (!down || Math.abs(e.clientX - down.x) > 10 || Math.abs(e.clientY - down.y) > 10) { down = null; return; }
      down = null; if (!pickFn) return;
      // parts sit close together on the whole-car view: when several are under the finger, zoom there first, then a second tap picks
      var hits = within(e.clientX, e.clientY, 44);
      var close = within(e.clientX, e.clientY, 22), zin = hits.length > 1 && cur && cur.z < 1.5 ? 2.4 : close.length > 1 && cur && cur.z < 3.4 ? 3.8 : 0;
      if (zin) { var p = toCar(e.clientX, e.clientY); if (p) { cur = { x: p[0], y: p[1], z: zin, mark: false }; apply(cur); if (lbl) lbl.textContent = 'Tap the part you want'; host.dataset.focus = ''; } e.preventDefault(); return; }
      var id = nearest(e.clientX, e.clientY); if (!id) return;
      e.preventDefault(); pickFn(id);
    });
    view.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch' || !tip) return; var id = nearest(e.clientX, e.clientY);
      if (!id) { tip.classList.add('hidden'); return; }
      var r = view.getBoundingClientRect(); tip.textContent = LOC[id][3] + ' · tap to test'; tip.classList.remove('hidden');
      tip.style.left = Math.min(r.width - 10, Math.max(10, e.clientX - r.left)) + 'px'; tip.style.top = Math.max(8, e.clientY - r.top - 34) + 'px';
    });
    view.addEventListener('pointerleave', function () { if (tip) tip.classList.add('hidden'); });
    window.addEventListener('resize', function () { if (cur) apply(cur, true); });
    overview();
  }
  function resolve(id, meta) {
    meta = meta || {};
    if (LOC[id]) return { p: LOC[id], approx: false };
    if (meta.owner && LOC[meta.owner]) return { p: LOC[meta.owner], approx: false };
    var base = String(id).replace(/-[A-Z]$/, ''); if (LOC[base]) return { p: LOC[base], approx: false };
    if (meta.box && LOC[meta.box]) return { p: LOC[meta.box], approx: false };
    if (meta.zone && ZONE[meta.zone]) return { p: ZONE[meta.zone], approx: true };
    return { p: ZONE[1], approx: true };
  }
  function apply(c, instant) {
    if (!cam) return;
    var vw = host.querySelector('.cs-view').clientWidth, vh = host.querySelector('.cs-view').clientHeight, k = vw / W; // svg drawn at width = view width
    var z = c.z, x = c.x * k, y = c.y * k, tx = vw / 2 - x * z, ty = vh / 2 - y * z;
    var maxTx = 0, minTx = vw - vw * z, minTy = vh - H * k * z;
    tx = Math.min(maxTx, Math.max(minTx, tx)); ty = Math.min(0, Math.max(Math.min(0, minTy), ty));
    cam.classList.toggle('instant', !!instant || RM.matches);
    cam.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + z + ')';
    mark.style.left = (c.x / W * 100) + '%'; mark.style.top = (c.y / H * 100) + '%';
    mark.classList.toggle('hidden', !c.mark); mark.style.setProperty('--z', z);
    if (c.mark && !RM.matches) { mark.classList.remove('ping'); void mark.offsetWidth; mark.classList.add('ping'); }
  }
  function overview() { cur = { x: W / 2, y: H / 2, z: 1, mark: false }; apply(cur); if (lbl) lbl.textContent = 'Gidipea Reference Vehicle · plan view'; if (host) host.dataset.focus = ''; }
  function focus(id, meta) {
    if (!host || !id) return null;
    var r = resolve(id, meta), p = r.p;
    cur = { x: p[0], y: p[1], z: p[2], mark: true }; apply(cur);
    var name = (meta && meta.title) || p[3];
    if (lbl) lbl.textContent = name + (r.approx ? ' · approximate spot' : '') + ' · illustrative location';
    host.dataset.focus = id; host.dataset.approx = r.approx ? '1' : '';
    return r;
  }
  // CAR-02: tappable parts. ids = the parts of this job's car (sim.js partList); only ids with a spot of their own get a dot.
  function setParts(ids, fn) {
    if (fn) pickFn = fn; var seen = {}; picks = [];
    (ids || []).forEach(function (id) { var p = LOC[id]; if (!p) return; var k = p[0] + ',' + p[1]; if (seen[k]) return; seen[k] = 1; picks.push(id); });
    var svgEl = host && host.querySelector('.cs-svg'); if (!svgEl) return picks.length;
    var g = svgEl.querySelector('.cs-hs'); if (g) g.remove();
    g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'cs-hs');
    g.innerHTML = picks.map(function (id) { var p = LOC[id]; return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5" data-part="' + id + '"/>'; }).join('');
    svgEl.appendChild(g); return picks.length;
  }
  function nearest(cx, cy) {
    var svgEl = host && host.querySelector('.cs-svg'); if (!svgEl || !picks.length) return null;
    var r = svgEl.getBoundingClientRect(), sc = r.width / W, best = null, bd = 1e9;
    picks.forEach(function (id) { var p = LOC[id], dx = r.left + p[0] * sc - cx, dy = r.top + p[1] * sc - cy, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = id; } });
    return bd <= 44 * 44 ? best : null;
  }
  function within(cx, cy, rad) {
    var svgEl = host && host.querySelector('.cs-svg'); if (!svgEl) return [];
    var r = svgEl.getBoundingClientRect(), sc = r.width / W;
    return picks.filter(function (id) { var p = LOC[id], dx = r.left + p[0] * sc - cx, dy = r.top + p[1] * sc - cy; return dx * dx + dy * dy <= rad * rad; });
  }
  function toCar(cx, cy) { var svgEl = host && host.querySelector('.cs-svg'); if (!svgEl) return null; var r = svgEl.getBoundingClientRect(), sc = r.width / W; return [(cx - r.left) / sc, (cy - r.top) / sc]; }
  function pointOf(id) { var svgEl = host && host.querySelector('.cs-svg'), p = LOC[id]; if (!svgEl || !p) return null; var r = svgEl.getBoundingClientRect(), sc = r.width / W; return { x: r.left + p[0] * sc, y: r.top + p[1] * sc }; }
  // UI-READ: the current reading as a chip on the bar, next to the zoomed spot (readout.js calls this; '' hides it)
  function reading(t, tone) { var r = host && host.querySelector('#cs-read'); if (!r) return; r.textContent = t || ''; r.className = 'cs-read' + (t ? '' : ' hidden') + (tone ? ' ' + tone : ''); }
  window.GDPCarStage = { setParts: setParts, nearest: nearest, within: within, zoom: function () { return cur ? cur.z : 1; }, pointOf: pointOf, mount: mount, focus: focus, overview: overview, resolve: resolve, reading: reading, LOC: LOC, ZONE: ZONE };
})();
