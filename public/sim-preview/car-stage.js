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
   never scrolls on a pick: the camera zooms on the stage instead. A pen or mouse hovering the stage previews the part name.
   VIS-01 (2026-12-05): redrawn in HD vector (multi-stop Go Mango metallic paint, clear-coat sweep, panel gaps, mirrors, shadowed
   wheel wells, treaded tyres, contact shadow, tinted glass, brushed-metal engine, stitched seats, lit / unlit lamps). The camera
   fits the car's own shape (BOX) snugly into the stage on every device and centres it; dash lamps and a build plate use any side room.
   VIS-02 (2026-12-05): setLook(look) draws the job's build (inline-4 / V6 / V8 layout, FWD / RWD / AWD / 4WD driveline, manual or
   automatic shifter; one generic body because the car data names no body style) and the symptoms car-visuals.js reads from the
   fault engine: lamps lit or dark, dash warning lamps, corroded battery post, cooling fan dead / stuck on, rough-idle shake.
   HD-3D-01 (2026-12-05): HD art mode (default once loaded; "HD" toggle in the bar, line drawing when off). Generated, unbranded,
   illustrative images in img/hd/ (car-plan, bay-plan, engine-i4/v6/v8) traced from this drawing, so hotspots, zoom and picks are
   unchanged; the job's lamps, corrosion, fan state, driveline, shifter, TCM, labels and hotspot dots stay vector, on top. Styles: hd.css.
   CAR-CLARITY-01 (2026-12-05): crisp zoom. The camera animates with a CSS scale, then COMMITS: the svg is redrawn at its real
   size (width = 1000 * fit * zoom, translate only), so vectors, labels and dots re-render sharp instead of a stretched bitmap.
   Raster art has a fixed resolution, so past a zoom where it would be upscaled (source px per device px < HDZ) the stage swaps
   that layer to the vector drawing (data-hdz="vec": body + bay art; "vec2": engine sprite too) and back when zoomed out.
   Declutter: hotspot dots keep one on-screen size at every zoom, zone labels hide once zoomed in, under-floor parts are clipped
   to the bay / rear in HD (no x-ray through the painted cabin), and an HD dash rail puts the dash dots on drawn modules.
   TOUCH-PAN-01 (2026-12-06): live() / settle() / view() / toCar() let touch-pan.js drag, pinch and wheel-zoom the camera (max 6x).
   ZOOM-FIX-01 (2026-12-08): one camera move at a time, timed from when it was asked for (Web Animation, 550 ms) instead of a CSS
   transition that started late under load; halt() freezes a move where it is on screen when a finger lands. See commit(). */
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
  // VIS-02: build variants. The base spots above are the inline-4 car; a V6 puts three cylinders on each bank (illustrative).
  var BASE = {}; Object.keys(LOC).forEach(function (k) { BASE[k] = LOC[k].slice(); });
  var VAR_LOC = {
    6: (function () { var o = {}, xs = [184, 210, 236];
      [1, 2, 3].forEach(function (n, i) { o['COIL' + n] = [xs[i], 174, 3, 'Coil ' + n]; o['INJ' + n] = [xs[i] - 6, 198, 3, 'Injector ' + n]; o['DI' + n] = [xs[i] + 6, 206, 3, 'Direct injector ' + n]; });
      [4, 5, 6].forEach(function (n, i) { o['COIL' + n] = [xs[i], 246, 3, 'Coil ' + n]; o['INJ' + n] = [xs[i] - 6, 222, 3, 'Injector ' + n]; o['DI' + n] = [xs[i] + 6, 232, 3, 'Direct injector ' + n]; });
      return o; })()
  };
  // HOTSPOT-FIX-01 (2026-12-06): where the HD art paints a part somewhere else than the vector drawing, the dot follows the art
  // that is on screen (spot()). Engine sprites (img/hd/engine-*.webp, drawn at x 125..289.8, y 129.3..292.6) per cylinder count;
  // measured on the sprites with an svg-unit grid. I4: the injectors sit on the fuel rail (y 225, not 200) and the sprite paints
  // the generator (alternator) at the lower left of the block; V8: one row of direct injectors shows below the rail. Parts not
  // listed keep their vector spot (the V6 sprite was traced from the vector spots). Illustrative, like every spot here.
  var HDENG = {
    4: { INJ1: [172, 225], INJ2: [196, 225], INJ3: [220, 225], INJ4: [244, 225], GEN: [150, 258] },
    8: { DI1: [172, 224], DI2: [196, 224], DI3: [220, 224], DI4: [244, 224], DI5: [184, 238], DI6: [208, 238], DI7: [232, 238], DI8: [256, 238], COIL5: [172, 252], COIL6: [196, 252], COIL7: [220, 252], COIL8: [244, 252] }
  };
  var BOX = [26, 0, 964, 420]; // the car's own extent in the plan view (tyres included): the camera fits this, snugly
  var host = null, cam = null, mark = null, lbl = null, cur = null, picks = [], pickFn = null, tip = null, look = null, vkey = '', s0 = 1;
  var NS = 'cs'; // gradient id prefix
  function g(id) { return 'url(#' + NS + id + ')'; }
  function defs() {
    function lin(id, x2, y2, stops) { return '<linearGradient id="' + NS + id + '" x1="0" y1="0" x2="' + x2 + '" y2="' + y2 + '">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</linearGradient>'; }
    function rad(id, stops, cx, cy, r) { return '<radialGradient id="' + NS + id + '" cx="' + (cx || .5) + '" cy="' + (cy || .5) + '" r="' + (r || .5) + '">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</radialGradient>'; }
    return '<defs>' +
      // Go Mango metallic paint: dark at the flanks, a clear-coat crown along the middle (plan view = across the car's width)
      lin('Paint', 0, 1, [[0, '#5E1C06'], [.05, '#9A330A'], [.16, '#D24E17'], [.3, '#E85920'], [.43, '#F27A45'], [.5, '#FFB08A'], [.57, '#F27A45'], [.7, '#E85920'], [.84, '#C9481A'], [.95, '#8F2D09'], [1, '#541905']]) +
      lin('Spec', 1, 0, [[0, '#FFFFFF', 0], [.3, '#FFFFFF', .55], [.55, '#FFFFFF', .12], [1, '#FFFFFF', 0]]) +
      lin('Bay', 0, 1, [[0, '#1C1E22'], [.5, '#2C2F35'], [1, '#1A1C20']]) +
      lin('Cabin', 0, 1, [[0, '#2A2C31'], [.5, '#3A3D44'], [1, '#2A2C31']]) +
      lin('Glass', 1, 0, [[0, '#2D3B47'], [.35, '#5E7484'], [.55, '#9DB2C0'], [.7, '#6A8292'], [1, '#33434F']]) +
      lin('GlassR', 0, 1, [[0, '#FFFFFF', 0], [.45, '#FFFFFF', .35], [.6, '#FFFFFF', 0]]) +
      lin('Alu', 0, 1, [[0, '#7E848C'], [.18, '#D9DDE2'], [.45, '#AEB4BB'], [.7, '#C7CCD2'], [1, '#6E747C']]) +
      lin('Steel', 0, 1, [[0, '#4A4F56'], [.4, '#9BA1A8'], [.6, '#C2C7CD'], [1, '#4A4F56']]) +
      lin('Black', 0, 1, [[0, '#3A3E45'], [.25, '#24272C'], [1, '#121316']]) +
      lin('Rubber', 0, 1, [[0, '#0E0F11'], [.18, '#2E3136'], [.5, '#1B1D20'], [.82, '#2E3136'], [1, '#0E0F11']]) +
      lin('Seat', 0, 1, [[0, '#8C8273'], [.2, '#CFC5B4'], [.5, '#E4DCCD'], [.8, '#CFC5B4'], [1, '#8C8273']]) +
      lin('Mod', 0, 1, [[0, '#6B7078'], [.15, '#8A9098'], [1, '#41454C']]) +
      lin('Blue', 0, 1, [[0, '#1E4FA8'], [.5, '#3B7BE0'], [1, '#183F86']]) +
      rad('Floor', [[0, '#16181B', .34], [.6, '#16181B', .14], [1, '#16181B', 0]]) +
      rad('Well', [[0, '#000000', .85], [.75, '#000000', .55], [1, '#000000', 0]]) +
      rad('Beam', [[0, '#FFF3C4', 1], [.4, '#FFE08A', .7], [1, '#FFE08A', 0]]) +
      rad('Red', [[0, '#FF5A4A', .95], [.5, '#E0201A', .45], [1, '#E0201A', 0]]) +
      rad('Amber', [[0, '#FFC04A', .95], [.5, '#FF9500', .4], [1, '#FF9500', 0]]) +
      rad('Dome', [[0, '#FFF4D6', .75], [1, '#FFF4D6', 0]]) +
      rad('Crust', [[0, '#E8F3E4'], [.5, '#9FD3B4'], [1, '#4E9F82', .2]]) +
      '<pattern id="' + NS + 'Tread" width="7" height="44" patternUnits="userSpaceOnUse"><rect width="7" height="44" fill="none"/><path d="M1 4v36M4.5 2l-1.5 8M4.5 34l-1.5 8" stroke="#000" stroke-opacity=".55" stroke-width="1.6"/></pattern>' +
      '<pattern id="' + NS + 'Fin" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 2h4" stroke="#16181B" stroke-opacity=".55" stroke-width="1"/></pattern>' +
      '<pattern id="' + NS + 'Grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#C9BFAE" stroke-opacity=".5" stroke-width="1"/></pattern>' +
      '</defs>';
  }
  function tyre(x, y) {
    var top = y < 210;
    return '<g class="cs-tyre-g"><ellipse cx="' + x + '" cy="' + (top ? y + 10 : y - 10) + '" rx="74" ry="26" fill="' + g('Well') + '"/>' +
      '<rect x="' + (x - 60) + '" y="' + (y - 20) + '" width="120" height="40" rx="13" fill="' + g('Rubber') + '"/>' +
      '<rect x="' + (x - 54) + '" y="' + (y - 20) + '" width="108" height="40" fill="' + g('Tread') + '"/>' +
      '<rect x="' + (x - 60) + '" y="' + (y - 20) + '" width="120" height="40" rx="13" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="2"/>' +
      '<path d="M' + (x - 56) + ' ' + (top ? y - 15 : y + 15) + 'h112" stroke="#5A5E65" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/></g>';
  }
  // the engine, transmission and driveline layer for this build (illustrative layout; parts sit on the LOC spots)
  function engineLayer(v) {
    var s = '', vee = (v.banks || 1) > 1, n = v.cyl || 4, i;
    // drive under-layer (dashed = under the floor, seen through it)
    var fwdish = v.drive === 'FWD' || v.drive === 'AWD';
    // HD-3D-01: the driveline parts sit in a .cs-drv group (no visual change) so the HD art layer can draw them over the baked body
    s += '<g class="cs-drv">';
    if (fwdish) s += '<path d="M176 40V380" class="cs-shaft"/>' + '<rect x="196" y="282" width="92" height="66" rx="12" fill="' + g('Alu') + '" class="cs-ol"/><path d="M206 296h72M206 314h72M206 332h72" class="cs-rib"/>';
    else s += '<rect x="262" y="188" width="78" height="44" rx="10" fill="' + g('Alu') + '" class="cs-ol"/><path d="M272 198v24M284 198v24M296 198v24" class="cs-rib"/>';
    if (v.drive !== 'FWD') {
      s += '<path d="M' + (fwdish ? 288 : 340) + ' 210H806" class="cs-under"/><circle cx="806" cy="210" r="22" fill="' + g('Steel') + '" class="cs-ol"/><path d="M806 40V380" class="cs-shaft"/>';
      if (v.drive === 'AWD') s += '<rect x="862" y="194" width="36" height="32" rx="7" fill="' + g('Mod') + '" class="cs-ol"/><path d="M828 210h34" class="cs-under"/>';
      if (v.drive === '4WD') s += '<rect x="500" y="192" width="42" height="36" rx="8" fill="' + g('Alu') + '" class="cs-ol"/><path d="M500 220H200V250" class="cs-under"/><circle cx="200" cy="262" r="12" fill="' + g('Steel') + '" class="cs-ol"/><path d="M176 40V380" class="cs-shaft"/>';
    }
    // exhaust (under the floor): one pipe on an inline engine, two banks merging on a vee
    s += vee ? '<path d="M240 296 Q250 304 300 304 L860 304 Q890 304 902 332" class="cs-exh"/><path d="M262 286 Q262 296 300 300" class="cs-exh"/>' : '<path d="M262 280 L262 300 Q262 304 300 304 L860 304 Q890 304 902 332" class="cs-exh"/>';
    s += '<ellipse cx="470" cy="304" rx="28" ry="13" fill="' + g('Steel') + '" class="cs-ol"/>';
    s += '</g>';
    // block + heads
    s += '<g class="cs-eng"><image class="cs-hd-eng" href="img/hd/engine-' + (vee ? (n >= 8 ? 'v8' : 'v6') : 'i4') + '.webp" x="125" y="129.26" width="164.77" height="163.35" preserveAspectRatio="none"/>';
    s += '<rect x="142" y="146" width="130" height="128" rx="16" fill="' + g('Alu') + '" class="cs-ol2"/>';
    if (!vee) {
      s += '<rect x="154" y="158" width="106" height="58" rx="10" fill="' + g('Black') + '" class="cs-ol"/><path d="M160 166h94" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>';
      s += '<rect x="160" y="232" width="96" height="14" rx="7" fill="' + g('Steel') + '" class="cs-ol"/>';
    } else {
      s += '<rect x="154" y="156" width="106" height="40" rx="10" fill="' + g('Black') + '" class="cs-ol"/><rect x="154" y="230" width="106" height="40" rx="10" fill="' + g('Black') + '" class="cs-ol"/>';
      s += '<rect x="160" y="198" width="96" height="30" rx="8" fill="' + g('Steel') + '" class="cs-ol"/><path d="M166 206h84M166 220h84" class="cs-rib"/>';
    }
    // coils and injectors exactly on their spots
    for (i = 1; i <= n; i++) {
      var c = LOC['COIL' + i]; if (c) s += '<circle data-pp="COIL' + i + '" cx="' + c[0] + '" cy="' + c[1] + '" r="9" fill="' + g('Black') + '" class="cs-ol"/><circle cx="' + (c[0] - 2.5) + '" cy="' + (c[1] - 2.5) + '" r="2.6" fill="#fff" fill-opacity=".35"/>';
      var j = LOC['INJ' + i]; if (j && (v.engine !== 'V8G')) s += '<rect data-pp="INJ' + i + '" x="' + (j[0] - 4) + '" y="' + (j[1] - 7) + '" width="8" height="14" rx="3" fill="' + g('Blue') + '" class="cs-ol"/>';
      var d = LOC['DI' + i]; if (d && v.engine !== 'I4P') s += '<rect data-pp="DI' + i + '" x="' + (d[0] - 3.5) + '" y="' + (d[1] - 5) + '" width="7" height="10" rx="2" fill="' + g('Steel') + '" class="cs-ol"/>';
    }
    s += '</g>';
    // starter + generator
    s += '<g class="cs-b"><rect data-pp="STARTER" x="158" y="290" width="38" height="22" rx="9" fill="' + g('Steel') + '" class="cs-ol"/><circle data-pp="GEN" cx="262" cy="150" r="19" fill="' + g('Steel') + '" class="cs-ol"/><circle cx="262" cy="150" r="7" fill="' + g('Black') + '"/></g>';
    // shifter on the console: manual H-gate or automatic selector (from the config's transmission)
    s += v.trans === 'MT' ? '<g class="cs-shift"><path d="M492 200v20M504 200v20M516 200v20M492 210h24" stroke="#A9ADB3" stroke-width="2"/><circle cx="504" cy="210" r="7" fill="' + g('Black') + '" stroke="#16181B"/></g>'
      : '<g class="cs-shift"><rect x="492" y="198" width="26" height="24" rx="6" fill="' + g('Black') + '" stroke="#16181B"/><text x="505" y="214" text-anchor="middle" class="cs-prnd">P R N D</text></g>';
    return s;
  }
  // HD-3D-01: the HD art layer (generated, unbranded, illustrative). car-plan = the whole car painted from this plan view
  // (traced from the vector drawing so every spot sits where the vector part is); bay-plan = a sharper engine bay, clipped
  // to the body shell and faded into the windscreen. Shown only in HD mode (.car-stage[data-hd="1"], set once the images
  // have loaded); otherwise display:none and the vector car shows exactly as before.
  function hdLayer(shell) {
    return '<clipPath id="' + NS + 'Shell"><path d="' + shell + '"/></clipPath>' +
      '<linearGradient id="' + NS + 'BayFadeG" x1="0" y1="0" x2="1" y2="0"><stop offset=".9" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<mask id="' + NS + 'BayFade" maskUnits="userSpaceOnUse" x="30" y="14" width="320" height="392"><rect x="30" y="14" width="320" height="392" fill="url(#' + NS + 'BayFadeG)"/></mask>' +
      // CAR-CLARITY-01: under-floor parts show only outside the painted cabin in HD (bay x < 346, rear x > 790)
      '<clipPath id="' + NS + 'UF" clipPathUnits="userSpaceOnUse"><rect x="0" y="-80" width="346" height="580"/><rect x="790" y="-80" width="260" height="580"/></clipPath>' +
      '<g class="cs-hd"><image class="cs-hd-car" href="img/hd/car-plan.webp" x="0" y="-62.5" width="1000" height="545.45" preserveAspectRatio="none"/>' +
      '<g clip-path="url(#' + NS + 'Shell)"><image class="cs-hd-bay" href="img/hd/bay-plan.webp" x="30" y="14" width="319.6" height="392" preserveAspectRatio="none" mask="url(#' + NS + 'BayFade)"/></g></g>';
  }
  // CAR-CLARITY-01: in HD the painted dash does not line up with the module spots, so a slim drawn instrument-panel rail with
  // one chip per dash module sits on the art (HD body mode only; the vector car already draws these parts)
  function hdDash() {
    var m = [[392, 300, 'IPC'], [420, 250, 'BCM'], [424, 196, 'GWM'], [400, 210, 'HVAC'], [404, 150, 'ACM'], [398, 320, 'PDC-I'], [418, 350, 'DLC'],
      [402, 290, 'IGNSW'], [402, 278, 'IMMO'], [420, 318, 'APP'], [420, 290, 'BPP'], [420, 304, 'CPP'], [420, 120, 'AB-PS'], [424, 230, 'XFER-SW']];
    return '<g class="cs-hdd" aria-hidden="true"><rect x="382" y="104" width="54" height="262" rx="10" class="cs-hdd-rail"/>' +
      m.map(function (q) { return '<rect x="' + (q[0] - 7) + '" y="' + (q[1] - 5) + '" width="14" height="10" rx="2.5" class="cs-hdd-chip"/>'; }).join('') +
      '<circle cx="392" cy="300" r="13" class="cs-hdd-ring"/><rect x="384" y="306" width="28" height="26" rx="4" class="cs-hdd-box"/><rect x="408" y="342" width="22" height="14" rx="3" class="cs-hdd-box"/></g>';
  }
  function lamp(id, inner) { return '<g class="cs-lp on" data-lamp="' + id + '">' + inner + '</g>'; }
  function svg(v) {
    v = v || { engine: 'I4P', banks: 1, cyl: 4, drive: 'FWD', trans: 'AT' };
    var shell = 'M80 60 C50 82 36 140 36 210 C36 280 50 338 80 360 C122 392 200 398 270 400 L790 402 C900 400 950 386 966 354 C978 320 982 262 982 210 C982 158 978 100 966 66 C950 34 900 20 790 18 L270 20 C200 22 122 28 80 60Z';
    var s = '<svg class="cs-svg" viewBox="0 0 ' + W + ' ' + H + '" shape-rendering="geometricPrecision" aria-hidden="true">' + defs() + hdLayer(shell) +
      // HD-3D-01: the parts the HD art paints are wrapped in .cs-b groups (no visual change in the vector view)
      '<g class="cs-b">' +
      // floor + contact shadow (ambient occlusion under the car)
      '<ellipse cx="510" cy="214" rx="500" ry="214" fill="' + g('Floor') + '"/>' +
      [[176, 26], [176, 394], [806, 26], [806, 394]].map(function (w) { return tyre(w[0], w[1]); }).join('') +
      // body shell: paint, then a clear-coat specular sweep, then the outline
      '<path d="' + shell + '" fill="' + g('Paint') + '"/>' +
      '<path d="M120 88 C300 70 700 66 940 92 L940 120 C700 98 300 102 120 118Z" fill="' + g('Spec') + '" opacity=".55"/>' +
      '<path d="' + shell + '" fill="none" stroke="#2B0D03" stroke-width="3"/>' +
      '<path d="M84 66 C56 88 42 142 42 210 C42 278 56 332 84 354" fill="none" stroke="#FFFFFF" stroke-opacity=".28" stroke-width="2"/>' +
      // mirrors
      '<path d="M432 22 L452 4 L474 6 L466 22Z" fill="' + g('Paint') + '" stroke="#2B0D03" stroke-width="2"/><path d="M432 398 L452 416 L474 414 L466 398Z" fill="' + g('Paint') + '" stroke="#2B0D03" stroke-width="2"/>' +
      // engine bay (hood off)
      '<path d="M78 82 Q58 110 58 210 Q58 310 78 338 Q112 372 250 376 L340 376 L340 44 L250 44 Q112 48 78 82Z" fill="' + g('Bay') + '" stroke="#0E0F11" stroke-width="2.5"/>' +
      '<path d="M84 90 Q66 116 66 210" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="6"/>' +
      // radiator + fans
      '<rect x="60" y="108" width="24" height="204" rx="4" fill="' + g('Steel') + '" class="cs-ol"/><rect x="62" y="112" width="20" height="196" fill="' + g('Fin') + '"/></g>' +
      ['FAN1', 'FAN2'].map(function (f, i) { var cy = i ? 252 : 168; return '<g class="cs-fan" data-fan="' + f + '"><circle cx="82" cy="' + cy + '" r="34" fill="' + g('Black') + '" class="cs-ol"/><g class="cs-blades" style="transform-origin:82px ' + cy + 'px">' +
        [0, 72, 144, 216, 288].map(function (a) { return '<path d="M82 ' + cy + ' q10 -8 4 -28 q-10 2 -8 28Z" fill="#5A5E65" transform="rotate(' + a + ' 82 ' + cy + ')"/>'; }).join('') + '</g><circle cx="82" cy="' + cy + '" r="7" fill="' + g('Steel') + '"/><circle class="cs-fan-x" cx="82" cy="' + cy + '" r="30" fill="none" stroke="#DC2626" stroke-width="4" stroke-dasharray="10 6"/></g>'; }).join('') +
      // headlamps: low (outer) + high (inner) cells, each lit or dark from the engine
      lamp('HL-R-lo', '<ellipse cx="14" cy="80" rx="44" ry="46" fill="' + g('Beam') + '" class="cs-glow"/><path d="M48 60 L80 50 L80 78 L50 86Z" class="cs-lens cs-lens-w"/>') +
      lamp('HL-R-hi', '<path d="M50 90 L80 82 L80 102 L52 108Z" class="cs-lens cs-lens-w"/>') +
      lamp('HL-L-lo', '<ellipse cx="14" cy="340" rx="44" ry="46" fill="' + g('Beam') + '" class="cs-glow"/><path d="M48 360 L80 370 L80 342 L50 334Z" class="cs-lens cs-lens-w"/>') +
      lamp('HL-L-hi', '<path d="M50 330 L80 338 L80 318 L52 312Z" class="cs-lens cs-lens-w"/>') +
      lamp('PK-PL-RF', '<rect x="82" y="44" width="16" height="9" rx="3" class="cs-lens cs-lens-w"/>') +
      lamp('TS-RF', '<circle cx="72" cy="50" r="18" fill="' + g('Amber') + '" class="cs-glow cs-blink"/><rect x="62" y="44" width="18" height="10" rx="3" class="cs-lens cs-lens-a"/>') +
      lamp('PK-PL-LF', '<rect x="82" y="367" width="16" height="9" rx="3" class="cs-lens cs-lens-w"/>') +
      lamp('TS-LF', '<circle cx="72" cy="370" r="18" fill="' + g('Amber') + '" class="cs-glow cs-blink"/><rect x="62" y="366" width="18" height="10" rx="3" class="cs-lens cs-lens-a"/>') +
      // battery (posts: + red cap, - black cap; corrosion layers shown only when the engine says so) + under-hood fuse box
      '<g class="cs-bat-g"><g class="cs-b"><rect x="88" y="82" width="64" height="60" rx="7" fill="' + g('Black') + '" stroke="#000" stroke-width="2"/><rect x="92" y="86" width="56" height="10" rx="3" fill="#fff" fill-opacity=".08"/>' +
      '<circle cx="104" cy="100" r="8" fill="#C62828" stroke="#16181B" stroke-width="1.5"/><circle cx="130" cy="100" r="8" fill="#3A3E45" stroke="#16181B" stroke-width="1.5"/>' +
      '<text x="104" y="105" text-anchor="middle" class="cs-t">+</text><text x="130" y="105" text-anchor="middle" class="cs-t">−</text></g>' +
      '<g class="cs-crust" data-post="pos"><circle cx="99" cy="95" r="7" fill="' + g('Crust') + '"/><circle cx="110" cy="104" r="6" fill="' + g('Crust') + '"/><circle cx="104" cy="92" r="4" fill="' + g('Crust') + '"/><circle cx="111" cy="94" r="3.5" fill="#D9EFE1"/></g>' +
      '<g class="cs-crust" data-post="neg"><circle cx="125" cy="95" r="7" fill="' + g('Crust') + '"/><circle cx="136" cy="104" r="6" fill="' + g('Crust') + '"/><circle cx="130" cy="92" r="4" fill="' + g('Crust') + '"/></g></g>' +
      '<g class="cs-b"><rect x="254" y="70" width="60" height="52" rx="7" fill="' + g('Black') + '" stroke="#000" stroke-width="2"/><path d="M262 84h44M262 96h44M262 108h44" stroke="#E85920" stroke-opacity=".55" stroke-width="2"/></g>' +
      engineLayer(v) +
      // intake + throttle
      '<g class="cs-b"><path d="M268 196 L300 212 L344 196" class="cs-duct"/><circle cx="300" cy="212" r="12" fill="' + g('Alu') + '" class="cs-ol"/><circle cx="300" cy="212" r="5" fill="#16181B"/>' +
      // modules: ECM, TCM, ABS + steering rack
      '<rect x="270" y="300" width="44" height="34" rx="5" fill="' + g('Mod') + '" class="cs-ol"/><path d="M274 330h36" stroke="#16181B" stroke-width="3"/></g>' +
      (v.trans === 'MT' ? '' : '<rect x="226" y="326" width="34" height="26" rx="4" fill="' + g('Mod') + '" class="cs-ol cs-tcm"/>') +
      '<g class="cs-b"><rect x="300" y="344" width="36" height="30" rx="5" fill="' + g('Mod') + '" class="cs-ol"/><rect x="120" y="340" width="70" height="14" rx="7" fill="' + g('Steel') + '" class="cs-ol"/>' +
      // windscreen + dash + cabin
      '<path d="M346 50 Q372 210 346 370 L380 370 Q400 210 380 50Z" fill="' + g('Glass') + '" stroke="#0E0F11" stroke-width="2"/><path d="M352 70 Q372 210 352 350" fill="none" stroke="' + g('GlassR') + '" stroke-width="10"/>' +
      '<rect x="380" y="44" width="352" height="332" rx="16" fill="' + g('Cabin') + '"/>' +
      '<rect x="384" y="58" width="52" height="304" rx="11" fill="' + g('Black') + '" stroke="#0E0F11" stroke-width="2"/>' +
      '<rect x="384" y="306" width="30" height="30" rx="5" fill="#16181B" stroke="#5A5E65" stroke-width="1.5"/><path d="M388 316h22M388 326h22" stroke="#E85920" stroke-opacity=".55" stroke-width="2"/>' +
      '<rect x="406" y="340" width="26" height="16" rx="3" fill="' + g('Mod') + '" class="cs-ol"/>' +
      '<circle cx="408" cy="298" r="22" fill="none" stroke="#0E0F11" stroke-width="8"/><circle cx="408" cy="298" r="22" fill="none" stroke="#5A5E65" stroke-width="2"/>' +
      '<rect x="408" y="236" width="24" height="28" rx="4" fill="' + g('Mod') + '" class="cs-ol"/><rect x="412" y="184" width="22" height="26" rx="4" fill="' + g('Mod') + '" class="cs-ol"/>' +
      // seats (stitched), console, rear bench
      '<rect x="470" y="250" width="96" height="84" rx="16" fill="' + g('Seat') + '" class="cs-ol"/><path d="M486 262v60M550 262v60" class="cs-stitch"/>' +
      '<rect x="470" y="86" width="96" height="84" rx="16" fill="' + g('Seat') + '" class="cs-ol"/><path d="M486 98v60M550 98v60" class="cs-stitch"/>' +
      '<rect x="640" y="78" width="82" height="264" rx="18" fill="' + g('Seat') + '" class="cs-ol"/><path d="M656 96v228M706 96v228" class="cs-stitch"/>' +
      '<rect x="476" y="190" width="150" height="40" rx="10" fill="' + g('Black') + '" stroke="#0E0F11" stroke-width="2"/><rect x="546" y="198" width="28" height="24" rx="4" fill="' + g('Mod') + '" class="cs-ol"/></g>' +
      hdDash() +
      lamp('DOME', '<circle cx="600" cy="210" r="70" fill="' + g('Dome') + '" class="cs-glow"/><rect x="590" y="202" width="20" height="16" rx="4" class="cs-lens cs-lens-w"/>') +
      // panel gaps, door handles, fuel door
      '<g class="cs-b"><path d="M440 22V40M612 20V40M728 20V44M440 380V398M612 380V400M728 376V400" class="cs-gap"/>' +
      '<rect x="560" y="26" width="26" height="6" rx="3" class="cs-handle"/><rect x="676" y="26" width="26" height="6" rx="3" class="cs-handle"/><rect x="560" y="388" width="26" height="6" rx="3" class="cs-handle"/><rect x="676" y="388" width="26" height="6" rx="3" class="cs-handle"/>' +
      '<circle cx="770" cy="391" r="7" fill="none" class="cs-gap"/>' +
      // rear glass, fuel tank (under the floor), trunk lid line
      '<path d="M730 58 Q752 210 730 362 L758 362 Q778 210 758 58Z" fill="' + g('Glass') + '" stroke="#0E0F11" stroke-width="2"/><path d="M736 76 Q754 210 736 344" fill="none" stroke="' + g('GlassR') + '" stroke-width="7"/></g>' +
      '<rect x="740" y="160" width="110" height="100" rx="16" class="cs-tank"/><circle cx="770" cy="210" r="14" fill="' + g('Steel') + '" class="cs-ol"/>' +
      '<path d="M786 48 Q810 210 786 372" class="cs-gap cs-b" fill="none"/>' +
      // tail lamps: tail (red) + turn (amber) per side, reverse lamp (white)
      lamp('PK-TL-R', '<circle cx="958" cy="76" r="26" fill="' + g('Red') + '" class="cs-glow"/><path d="M944 52 L966 70 L966 100 L930 96Z" class="cs-lens cs-lens-r"/>') +
      lamp('TS-RR', '<circle cx="950" cy="110" r="16" fill="' + g('Amber') + '" class="cs-glow cs-blink"/><path d="M932 100 L966 104 L964 118 L934 114Z" class="cs-lens cs-lens-a"/>') +
      lamp('PK-TL-L', '<circle cx="958" cy="344" r="26" fill="' + g('Red') + '" class="cs-glow"/><path d="M944 368 L966 350 L966 320 L930 324Z" class="cs-lens cs-lens-r"/>') +
      lamp('TS-LR', '<circle cx="950" cy="310" r="16" fill="' + g('Amber') + '" class="cs-glow cs-blink"/><path d="M932 320 L966 316 L964 302 L934 306Z" class="cs-lens cs-lens-a"/>') +
      lamp('RVL', '<circle cx="962" cy="210" r="22" fill="' + g('Dome') + '" class="cs-glow"/><rect x="944" y="196" width="18" height="28" rx="4" class="cs-lens cs-lens-w"/>') +
      // labels (overview)
      '<g class="cs-labels"><text x="200" y="136">ENGINE BAY</text><text x="410" y="38">DASH</text><text x="603" y="66" text-anchor="middle">CABIN</text><text x="860" y="150">REAR</text></g>' +
      '</svg>';
    return s;
  }
  function mount(el) {
    host = el; if (!host) return;
    host.innerHTML = '<div class="cs-view"><div class="cs-cam" id="cs-cam">' + svg() + '<span class="cs-mark" id="cs-mark"><i></i></span></div><span class="cs-tip hidden" id="cs-tip" aria-hidden="true"></span>' +
      '<span class="cs-plate" id="cs-plate" aria-hidden="true"></span></div>' +
      '<div class="cs-dash" id="cs-dash" role="img" aria-label="Dash warning lamps"></div>' +
      '<div class="cs-bar"><span class="cs-lbl" id="cs-lbl">Gidipea Reference Vehicle · plan view</span><span class="cs-read hidden" id="cs-read" aria-hidden="true"></span><button type="button" class="cs-btn cs-hdt" id="cs-hdt" aria-pressed="false" hidden aria-label="HD art view (off shows the line drawing)" title="HD art or line drawing">HD</button><button type="button" class="cs-btn" id="cs-all" aria-label="Show the whole car">Whole car</button></div>';
    cam = host.querySelector('#cs-cam'); mark = host.querySelector('#cs-mark'); lbl = host.querySelector('#cs-lbl');
    host.querySelector('#cs-all').addEventListener('click', function () { overview(); });
    hdInit();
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
      var r = view.getBoundingClientRect(); tip.textContent = spot(id)[3] + ' · tap to test'; tip.classList.remove('hidden');
      tip.style.left = Math.min(r.width - 10, Math.max(10, e.clientX - r.left)) + 'px'; tip.style.top = Math.max(8, e.clientY - r.top - 34) + 'px';
    });
    view.addEventListener('pointerleave', function () { if (tip) tip.classList.add('hidden'); });
    window.addEventListener('resize', function () { if (cur) apply(cur, true); });
    if (window.ResizeObserver) new ResizeObserver(function () { if (cur) apply(cur, true); }).observe(view);
    overview();
  }
  // HD-3D-01: HD art mode. On by default once its two images have loaded (off when the browser asks to save data, or when the
  // player turned it off: localStorage "gdp-car-hd" = "0"). If an image fails, the stage stays on the vector car and the toggle
  // stays hidden. The engine sprite for the current build swaps in only after it has loaded (.cs-eng[data-hd="ok"]).
  var HDK = 'gdp-car-hd', hdOk = false;
  function hdPref() { try { var v = localStorage.getItem(HDK); if (v === '0') return false; if (v === '1') return true; } catch (e) {} var c = navigator.connection; return !(c && c.saveData); }
  function hdSet(on) {
    if (!host) return; var b = host.querySelector('#cs-hdt'), hd = !!on && hdOk;
    host.dataset.hd = hd ? '1' : ''; respot(); if (b) { b.hidden = !hdOk; b.setAttribute('aria-pressed', hd ? 'true' : 'false'); }
  }
  function hdEngine() {
    var e = host && host.querySelector('.cs-eng'), im = e && e.querySelector('.cs-hd-eng'); if (!im) return;
    var url = im.getAttribute('href'), pre = new Image();
    pre.onload = function () { if (e.isConnected) { e.setAttribute('data-hd', 'ok'); respot(true); } }; pre.src = url;
  }
  function hdInit() {
    var b = host.querySelector('#cs-hdt'), left = 2;
    b.addEventListener('click', function () { var on = host.dataset.hd !== '1'; try { localStorage.setItem(HDK, on ? '1' : '0'); } catch (e) {} hdSet(on); });
    ['img/hd/car-plan.webp', 'img/hd/bay-plan.webp'].forEach(function (u) {
      var im = new Image(); im.onload = function () { if (--left === 0) { hdOk = true; hdSet(hdPref()); } }; im.onerror = function () { left = -1; }; im.src = u;
    });
    hdEngine();
  }
  function resolve(id, meta) {
    meta = meta || {};
    if (locOf(id)) return { p: spot(id), approx: false };
    if (meta.owner && LOC[meta.owner]) return { p: LOC[meta.owner], approx: false };
    var base = String(id).replace(/-[A-Z]$/, ''); if (LOC[base]) return { p: LOC[base], approx: false };
    if (meta.box && LOC[meta.box]) return { p: LOC[meta.box], approx: false };
    if (meta.zone && ZONE[meta.zone]) return { p: ZONE[meta.zone], approx: true };
    return { p: ZONE[1], approx: true };
  }
  // HOTSPOT-FIX-01: one place decides where a part's dot sits. locOf(): the part's own spot, else its module's (ECM-B, ECM-C sit
  // a few units right of ECM-A so each connector keeps its own dot). spot(): locOf() moved to the HD art when that art is on screen.
  function locOf(id) {
    if (LOC[id]) return LOC[id];
    var m = /^(.*)-([A-Z])$/.exec(String(id)); if (!m || !LOC[m[1]]) return null;
    var p = LOC[m[1]], k = m[2].charCodeAt(0) - 65; return [p[0] + k * 9, p[1] + (k ? 4 : 0), p[2], p[3] + (k ? ' (' + m[2] + ')' : '')];
  }
  function hdState() {
    if (!host || host.dataset.hd !== '1') return { bay: false, eng: false };
    var z = host.getAttribute('data-hdz') || '', e = host.querySelector('.cs-eng');
    return { bay: !z, eng: z !== 'vec2' && !!(e && e.getAttribute('data-hd') === 'ok') };
  }
  function spot(id) {
    var p = locOf(id); if (!p) return null;
    var hs = hdState(), cyl = look && look.variant ? look.variant.cyl || 4 : 4, o = hs.eng && HDENG[cyl] && HDENG[cyl][id];
    return o ? [o[0], o[1], p[2], p[3]] : p;
  }
  // move every drawn dot to spot() (called whenever the art on screen changes: HD on / off, the zoom swap, a new build)
  var hdSig = '';
  function respot(force) {
    var hs = hdState(), sig = hs.bay + '|' + hs.eng + '|' + vkey; if (!force && sig === hdSig) return; hdSig = sig;
    var svgEl = host && host.querySelector('.cs-svg'); if (!svgEl) return;
    svgEl.querySelectorAll('.cs-hs circle').forEach(function (c) { var p = spot(c.getAttribute('data-part')); if (p) { c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); } });
    if (cur) dotR(cur.z);
  }
  // VIS-01: the camera fits the car's own extent (BOX) snugly into the stage, whatever its shape: base scale s0 = contain-fit,
  // the svg is drawn at W * s0 px, and a zoom of z scales that. A car smaller than the stage on one axis is centred on it.
  function axis(view, a0, len, A, pt) {
    var t = view / 2 - pt * A;
    if (len * A <= view) return (view - len * A) / 2 - a0 * A;
    return Math.min(-a0 * A, Math.max(view - (a0 + len) * A, t));
  }
  var zc = 1, ctok = 0, ctimer = 0, HDZ = 0.6; // zc = zoom the svg is currently drawn at (committed); HDZ = swap threshold
  var SRC = { car: 1408 / 1000, eng: 1033 / 164.77 }; // HD art source pixels per svg unit (car-plan / engine sprites)
  function dpr() { return Math.max(1, window.devicePixelRatio || 1); }
  function dens(z) { var k = s0 * z * dpr(); return { car: SRC.car / k, eng: SRC.eng / k }; }
  // CAR-CLARITY-01: which HD layers stay raster at zoom z (attribute removed = all HD art shown)
  function hdzFor(z) { var d = dens(z); return d.eng < HDZ ? 'vec2' : d.car < HDZ ? 'vec' : ''; }
  function setHdz(z) { if (!host) return; var v = hdzFor(z); if (v) host.setAttribute('data-hdz', v); else host.removeAttribute('data-hdz'); respot(); }
  // dots keep about the same on-screen radius at every zoom (4 px on the whole car, up to 6 px zoomed in; a bit less on a phone).
  // Dots closer than ~12 px on screen merge into one ringed dot (.grp) until the camera zooms in far enough to part them;
  // the hidden ones are still picked by a tap (nearest() works from the spots, not the drawn dots) and a crowded tap zooms first.
  function dotR(z) {
    var svgEl = host && host.querySelector('.cs-svg'); if (!svgEl) return;
    var k = s0 * z, px = Math.min(6, 3.4 + z * .65) - (window.innerWidth <= 600 ? .5 : 0), r = (px / k).toFixed(2), gap = 12 / k, shown = [];
    svgEl.querySelectorAll('.cs-hs circle').forEach(function (c) {
      var x = +c.getAttribute('cx'), y = +c.getAttribute('cy'), rep = null;
      for (var i = 0; i < shown.length; i++) { var dx = shown[i].x - x, dy = shown[i].y - y; if (dx * dx + dy * dy < gap * gap) { rep = shown[i]; break; } }
      if (rep) { rep.n++; c.classList.add('cs-hs-x'); } else { shown.push({ x: x, y: y, n: 0, el: c }); c.classList.remove('cs-hs-x'); }
      c.setAttribute('r', r); c.style.r = r + 'px';
    });
    shown.forEach(function (d) { d.el.classList.toggle('grp', d.n > 0); if (d.n) d.el.setAttribute('data-n', d.n + 1); else d.el.removeAttribute('data-n'); });
  }
  // ZOOM-FIX-01 (2026-12-08): the camera move is a Web Animation anchored to the moment it was asked for (startTime = now), so
  // it lands DUR ms later however busy the page is (a CSS transition started late on a loaded iPad and then snapped to the
  // crisp redraw). One move at a time: a new move, a finger on the car (halt) or a read after the deadline (flush) ends the
  // old one, so tap-to-focus never fights a pinch, drag or double-tap. The cam keeps .instant: no CSS transition competes.
  var DUR = 550, EASE = 'cubic-bezier(.22,.8,.2,1)', anim = null, pend = null;
  function stopAnim() { var a = anim; anim = null; pend = null; if (a) try { a.cancel(); } catch (e) { /* already gone */ } }
  // the camera as it is on screen right now: translate (tx, ty) and scale k of the svg drawn at zc
  function onScreen() {
    var m = cam && getComputedStyle(cam).transform, v = m && /matrix\(([^)]+)\)/.exec(m);
    if (!v) return null; var a = v[1].split(',').map(parseFloat); return { tx: a[4], ty: a[5], k: a[0] };
  }
  // finish a move whose time is up (or every move, when all is set): commits it crisp at once
  function flush(all) { if (pend && (all || performance.now() >= pend.end)) { var p = pend; stopAnim(); commit(p.z, p.tx, p.ty, p.tok); } }
  // a finger / mouse is on the car: freeze the camera where it is on screen and make that the current view
  function halt() {
    if (!pend || !host) return; flush(); if (!pend) return;
    var o = onScreen(), v = host.querySelector('.cs-view'); stopAnim(); ++ctok; clearTimeout(ctimer); if (!o || !v) { if (cur) apply(cur, true); return; }
    var z = zc * o.k, A = s0 * z; cur = { x: (v.clientWidth / 2 - o.tx) / A, y: (v.clientHeight / 2 - o.ty) / A, z: z, mark: false };
    var fz = host.dataset.focus; live(cur.x, cur.y, cur.z); host.dataset.focus = fz || ''; // a halt alone does not leave the part
  }
  function commit(z, tx, ty, tok) {
    if (tok !== ctok || !cam) return;
    stopAnim(); clearTimeout(ctimer);
    cam.classList.add('instant'); cam.style.width = (W * s0 * z).toFixed(2) + 'px';
    cam.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px)'; mark.style.setProperty('--z', 1); zc = z;
    cam.style.willChange = 'auto';
    setHdz(z); host.dataset.crisp = '1';
  }
  function apply(c, instant) {
    if (!cam) return;
    var v = host.querySelector('.cs-view'), vw = v.clientWidth, vh = v.clientHeight;
    if (!vw || !vh) return; // hidden (job screen not shown yet): the ResizeObserver applies it once the stage has a size
    var s1 = Math.max(.05, Math.min(vw / BOX[2], vh / BOX[3]));
    if (Math.abs(s1 - s0) > 1e-4) { s0 = s1; instant = true; } // the fit changed (resize): redraw at once
    // side room beside the whole car: the dash lamps and build plate sit there; with no room the dash moves into the bar
    var room = (vw - BOX[2] * s0) / 2, d = host.querySelector('#cs-dash'), bar = host.querySelector('.cs-bar');
    host.dataset.room = room >= 140 ? 'side' : '';
    if (d && bar) { var inBar = room < 120; if (inBar && d.parentNode !== bar) bar.insertBefore(d, bar.querySelector('#cs-read')); else if (!inBar && d.parentNode === bar) host.insertBefore(d, bar); d.classList.toggle('inbar', inBar); }
    var z = c.z, A = s0 * z, tx = axis(vw, BOX[0], BOX[2], A, c.x), ty = axis(vh, BOX[1], BOX[3], A, c.y), tok = ++ctok;
    if (z > 1.3) host.dataset.zoomed = '1'; else delete host.dataset.zoomed;
    clearTimeout(ctimer); dotR(z);
    mark.style.left = (c.x / W * 100) + '%'; mark.style.top = (c.y / H * 100) + '%';
    mark.classList.toggle('hidden', !c.mark);
    var to = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + (z / zc).toFixed(4) + ')';
    if (instant || RM.matches || !cam.animate || Math.abs(z - zc) < 1e-3 && !cam.style.transform) { stopAnim(); commit(z, tx, ty, tok); }
    else {
      // ZOOM-FIX-01: start from where the camera is on screen (mid-move included), end on time, then commit crisp
      var o = onScreen(), from = o ? 'translate(' + o.tx.toFixed(1) + 'px,' + o.ty.toFixed(1) + 'px) scale(' + o.k.toFixed(4) + ')' : cam.style.transform || 'none';
      stopAnim();
      // zooming in: swap to the crisp layer first; zooming out: swap back to the art after the move lands
      if (z > zc) setHdz(z);
      cam.classList.add('instant'); cam.style.willChange = 'transform'; host.dataset.crisp = '';
      cam.style.transform = to; mark.style.setProperty('--z', z / zc);
      var a = cam.animate([{ transform: from }, { transform: to }], { duration: DUR, easing: EASE });
      try { if (document.timeline && document.timeline.currentTime != null) a.startTime = document.timeline.currentTime; } catch (e) { /* old Safari: starts next frame */ }
      anim = a; pend = { z: z, tx: tx, ty: ty, tok: tok, end: performance.now() + DUR };
      a.onfinish = function () { if (anim === a) flush(true); };
      ctimer = setTimeout(function () { if (anim === a) flush(true); }, DUR + 20);
    }
    if (c.mark && !RM.matches) { mark.classList.remove('ping'); void mark.offsetWidth; mark.classList.add('ping'); }
  }
  function overLabel() {
    var v = look && look.variant; if (!v || !v.name) return 'Gidipea Reference Vehicle · plan view';
    return 'Gidipea Reference Vehicle · ' + v.name.split(',')[0] + ' · ' + v.drive + ' · ' + TRANS[v.trans] + ' · generic body, illustrative';
  }
  // TOUCH-PAN-01 (2026-12-06): a live camera for finger / mouse gestures (touch-pan.js). live(x, y, z) moves the camera at
  // once (a transform on the drawn svg, no transition); settle() then commits it sharp (the CAR-CLARITY-01 crisp redraw + HD
  // swap). The centre is clamped with the same rule as apply(), so the car can never be dragged out of the stage.
  var ZMIN = 1, ZMAX = 6;
  function clampC(x, y, z) {
    var v = host.querySelector('.cs-view'), A = s0 * z;
    function cl(view, a0, len, pt) { return (view / 2 - axis(view, a0, len, A, pt)) / A; }
    return [cl(v.clientWidth, BOX[0], BOX[2], x), cl(v.clientHeight, BOX[1], BOX[3], y)];
  }
  function live(x, y, z) {
    if (!cam || !host) return null; var v = host.querySelector('.cs-view'), vw = v.clientWidth, vh = v.clientHeight; if (!vw || !vh) return null;
    z = Math.max(ZMIN, Math.min(ZMAX, z)); var c = clampC(x, y, z), A = s0 * z;
    stopAnim(); cur = { x: c[0], y: c[1], z: z, mark: false }; ++ctok; clearTimeout(ctimer);
    var tx = axis(vw, BOX[0], BOX[2], A, c[0]), ty = axis(vh, BOX[1], BOX[3], A, c[1]);
    cam.classList.add('instant'); cam.style.willChange = 'transform'; host.dataset.crisp = '';
    cam.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + (z / zc).toFixed(4) + ')';
    mark.classList.add('hidden'); if (z > 1.3) host.dataset.zoomed = '1'; else delete host.dataset.zoomed;
    if (z > zc) setHdz(z); host.dataset.focus = '';
    return cur;
  }
  function settle() { if (cur) apply(cur, true); }
  function overview() { cur = { x: BOX[0] + BOX[2] / 2, y: H / 2, z: 1, mark: false }; apply(cur); if (lbl) lbl.textContent = overLabel(); if (host) host.dataset.focus = ''; }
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
  var lastIds = [];
  function setParts(ids, fn) {
    if (fn) pickFn = fn; var seen = {}; picks = []; lastIds = (ids || []).slice();
    (ids || []).forEach(function (id) { var p = locOf(id); if (!p) return; var k = p[0] + ',' + p[1]; if (seen[k]) return; seen[k] = 1; picks.push(id); });
    var svgEl = host && host.querySelector('.cs-svg'); if (!svgEl) return picks.length;
    var g = svgEl.querySelector('.cs-hs'); if (g) g.remove();
    g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'cs-hs');
    g.innerHTML = picks.map(function (id) { var p = spot(id); return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5" data-part="' + id + '"/>'; }).join('');
    svgEl.appendChild(g); hdSig = hdState().bay + '|' + hdState().eng + '|' + vkey; if (cur) dotR(cur.z); return picks.length;
  }
  function nearest(cx, cy) {
    var svgEl = host && host.querySelector('.cs-svg'); if (!svgEl || !picks.length) return null;
    var r = svgEl.getBoundingClientRect(), sc = r.width / W, best = null, bd = 1e9;
    picks.forEach(function (id) { var p = spot(id), dx = r.left + p[0] * sc - cx, dy = r.top + p[1] * sc - cy, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = id; } });
    return bd <= 44 * 44 ? best : null;
  }
  function within(cx, cy, rad) {
    var svgEl = host && host.querySelector('.cs-svg'); if (!svgEl) return [];
    var r = svgEl.getBoundingClientRect(), sc = r.width / W;
    return picks.filter(function (id) { var p = spot(id), dx = r.left + p[0] * sc - cx, dy = r.top + p[1] * sc - cy; return dx * dx + dy * dy <= rad * rad; });
  }
  function toCar(cx, cy) { var svgEl = host && host.querySelector('.cs-svg'); if (!svgEl) return null; var r = svgEl.getBoundingClientRect(), sc = r.width / W; return [(cx - r.left) / sc, (cy - r.top) / sc]; }
  function pointOf(id) { var svgEl = host && host.querySelector('.cs-svg'), p = spot(id); if (!svgEl || !p) return null; var r = svgEl.getBoundingClientRect(), sc = r.width / W; return { x: r.left + p[0] * sc, y: r.top + p[1] * sc }; }
  // VIS-02: show this job's build and its symptoms. L = GDPCarVisuals.look(scenario). Rebuilds the drawing when the build
  // changes (variant spots move, hotspots are redrawn), then sets each lamp lit / dark, the dash lamps, battery posts, fans, idle.
  var TRANS = { AT: 'automatic', MT: 'manual', DCT: 'dual-clutch', CVT: 'CVT' };
  var DASH = [['mil', 'Check engine', 'amber', '<path d="M5 9h3V7h6l2 2h3v3h2V9h1v7h-1v-3h-2v3h-3l-2 2H9l-2-2H5z"/>'],
    ['abs', 'ABS', 'amber', '<circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><text x="12" y="14.6" text-anchor="middle" font-size="6.5" font-weight="800">ABS</text>'],
    ['trac', 'Traction control', 'amber', '<path d="M8 4l-2 9h12l-2-9zM5 20q3-3 7 0t7 0" fill="none" stroke="currentColor" stroke-width="2"/>'],
    ['steer', 'Steering', 'amber', '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="2.2"/><path d="M5 12h14" stroke="currentColor" stroke-width="2"/>'],
    ['airbag', 'Airbag', 'red', '<circle cx="9" cy="5.5" r="2.3"/><path d="M7 9h4l2 6h-2l-1-3-2 7H6zM15 10a5 5 0 1 1 0 8" fill="currentColor"/>'],
    ['awd', 'AWD', 'amber', '<text x="12" y="15" text-anchor="middle" font-size="8" font-weight="800">AWD</text>'],
    ['4wd', '4WD', 'amber', '<text x="12" y="15" text-anchor="middle" font-size="8" font-weight="800">4WD</text>'],
    ['multi', 'Several warnings', 'amber', '<path d="M12 3l10 18H2z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M11 9h2v6h-2zM11 16.5h2v2h-2z"/>']];
  function setLook(L) {
    look = L || null; if (!host) return;
    var v = (L && L.variant) || {}, key = [v.engine, v.cyl, v.drive, v.trans].join('|');
    if (key !== vkey) {
      vkey = key;
      Object.keys(BASE).forEach(function (k) { LOC[k] = BASE[k].slice(); });
      var ov = VAR_LOC[v.cyl] || {}; Object.keys(ov).forEach(function (k) { LOC[k] = ov[k]; });
      var old = host.querySelector('.cs-svg'); if (old) { var tmp = document.createElement('div'); tmp.innerHTML = svg(v); old.parentNode.replaceChild(tmp.firstChild, old); }
      if (lastIds.length) setParts(lastIds);
      hdEngine(); respot(true);
      if (cur) apply(cur, true);
    }
    var svgEl = host.querySelector('.cs-svg');
    if (svgEl) {
      svgEl.querySelectorAll('.cs-lp').forEach(function (e) { var id = e.getAttribute('data-lamp'), on = !L || !(id in L.lamps) || !!L.lamps[id]; e.classList.toggle('on', on); e.classList.toggle('off', !on); e.setAttribute('data-state', on ? 'lit' : 'dark'); });
      svgEl.querySelectorAll('.cs-crust').forEach(function (e) { var p = e.getAttribute('data-post'); e.classList.toggle('show', !!(L && L.battery && L.battery[p])); });
      svgEl.querySelectorAll('.cs-fan').forEach(function (e) { var st = L && L.fans ? L.fans[e.getAttribute('data-fan')] || '' : ''; e.setAttribute('data-state', st); });
      var eg = svgEl.querySelector('.cs-eng'); if (eg) eg.classList.toggle('rough', !!(L && L.rough));
    }
    var d = host.querySelector('#cs-dash');
    if (d) {
      var drv = v.drive === 'AWD' ? 'awd' : v.drive === '4WD' ? '4wd' : '', lit = [];
      d.innerHTML = DASH.filter(function (x) { return (x[0] !== 'awd' && x[0] !== '4wd') || x[0] === drv; }).map(function (x) {
        var on = !!(L && L.dash && L.dash[x[0]]); if (on) lit.push(x[1]);
        return '<span class="cs-wl ' + x[2] + (on ? ' lit' : '') + '" data-wl="' + x[0] + '" title="' + x[1] + (on ? ' warning lamp on' : '') + '"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + x[3] + '</svg></span>';
      }).join('');
      var cl = (L && L.cluster) || 'on'; d.setAttribute('data-cluster', cl);
      d.setAttribute('aria-label', cl === 'dark' ? 'Instrument cluster dark' : 'Dash warning lamps (key on): ' + (lit.length ? lit.join(', ') : 'none lit') + (cl === 'dim' ? '; cluster dim (weak battery)' : ''));
    }
    var pl = host.querySelector('#cs-plate');
    if (pl) pl.innerHTML = v.engine ? '<b>' + esc(v.engine) + '·' + esc(v.drive) + '·' + esc(v.trans) + '</b><small>illustrative</small>' : '';
    if (lbl && host.dataset.focus === '') lbl.textContent = overLabel();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function lampState(id) { var e = host && host.querySelector('.cs-lp[data-lamp="' + id + '"]'); return e ? e.getAttribute('data-state') : null; }
  // UI-READ: the current reading as a chip on the bar, next to the zoomed spot (readout.js calls this; '' hides it)
  function reading(t, tone) { var r = host && host.querySelector('#cs-read'); if (!r) return; r.textContent = t || ''; r.className = 'cs-read' + (t ? '' : ' hidden') + (tone ? ' ' + tone : ''); }
  window.GDPCarStage = { live: live, settle: settle, halt: halt, moving: function () { flush(); return !!pend; }, toCar: toCar, view: function () { flush(); return cur ? { x: cur.x, y: cur.y, z: cur.z, fit: s0, zmax: ZMAX } : null; }, clarity: function () { flush(); return { z: cur ? cur.z : 1, drawnAt: zc, fit: s0, dpr: dpr(), density: dens(cur ? cur.z : 1), hdz: host ? host.getAttribute('data-hdz') || '' : '', crisp: !!(host && host.dataset.crisp === '1'), threshold: HDZ }; }, setThreshold: function (t) { HDZ = +t || .6; if (cur) setHdz(cur.z); }, hd: function (on) { if (on !== undefined) hdSet(on); return !!(host && host.dataset.hd === '1'); }, setLook: setLook, lampState: lampState, look: function () { return look; }, setParts: setParts, nearest: nearest, within: within, zoom: function () { return cur ? cur.z : 1; }, pointOf: pointOf, spot: spot, picks: function () { return picks.slice(); }, mount: mount, focus: focus, overview: overview, resolve: resolve, reading: reading, LOC: LOC, ZONE: ZONE };
})();
