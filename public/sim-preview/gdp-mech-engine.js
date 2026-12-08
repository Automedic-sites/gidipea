/* Gidipea Mech Engine (v0.1.0, MECH-TESTS-01, 2026-12-07, branch role/mechtests).
   What: the Mech Bay's job engine: hands-on diagnostic tests the main fault engine does not model.
     smoke  = Gidipea FogLine SM-3 smoke machine (EVAP, intake / vacuum, exhaust ahead of the O2 sensor)
     cool   = Gidipea BrimGauge CP-5 cooling system pressure tester (+ cap adapter)
     block  = Gidipea SniffTint BT-4 combustion leak tester + Gidipea BreathLine LD-6 cylinder leak-down
     chg    = charging system: Pulse DV-7 meter (rest / charging volts, voltage drop, ripple), AmpHoop IC-3 clamp, belt check
     play   = wobble and play: wheel 12-6 / 3-9 (with and without the brake held), tie rods, ball joint, hub bearing,
              CV axle, sway bar links, engine / transmission mounts, idler and tensioner pulleys, belt flutter
   Every job: work order, symptom, tests, one correct repair (wrong repair = comeback), verify, score.
   Config-aware: I4 / V6 / V8 (banks, cylinders), drive layout (front CV axles only where they exist), mount layout.
   Each reading carries its basis (sourced / design / generated / qualitative) and its source ref.
   Who uses it: public/sim-preview/mech-bay.js (browser: window.GDPMechEngine) and tests/test_mech_engine.js (node).
   Data: vehicle/engine/mech-jobs.json (faults, specs, sources, repairs) + vehicle/gidipea-car.json (configs, expected values).
   SERVED COPY: public/sim-preview/gdp-mech-engine.js must equal this file (scripts/sync-engine.sh copies it).
   Educational model, not a production vehicle: follow the manufacturer's procedure and specs.
   Design (not sourced): the plan-view spot layout, the gauge trace shapes, odd cylinders = bank 1 / even = bank 2,
   mount names per layout, generated readings for faulty parts (labelled 'generated', judged against the sourced limits). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GDPMechEngine = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = '0.1.0';
  var CORNER = { LF: 'front left', RF: 'front right' };
  var GRIP = { '126': 'Hands at 12 and 6 o\u2019clock', '39': 'Hands at 3 and 9 o\u2019clock', '126b': '12 and 6, helper holds the brake' };
  var WATCH = { tire: 'the tyre', outer_tr: 'outer tie rod end', inner_tr: 'inner tie rod (hand on the rack boot)', balljoint: 'lower ball joint', hub: 'hub / bearing',
    link: 'sway bar link', outer_cv: 'outer CV joint', inner_cv: 'inner CV joint', belt: 'the belt', tensioner: 'tensioner arm', idler: 'idler pulley', tens_pulley: 'tensioner pulley' };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function create(opts) {
    var car = opts.car, D = opts.data, SP = D.specs;
    var cfgs = {}; (car.configs.list || []).forEach(function (c) { cfgs[c.id] = c; });
    var engines = {}; (car.configs.engines || []).forEach(function (e) { engines[e.id] = e; });
    var ev = {}; (car.expected_values || []).forEach(function (e) { ev[e.id] = e; });
    var dtc = {}; Object.keys(D.dtc_titles || {}).forEach(function (k) { dtc[k] = D.dtc_titles[k]; });
    (opts.dtc || []).forEach(function (d) { if (!dtc[d.code]) dtc[d.code] = d.title; });
    function refUrl(ref) { if (!ref) return null; if (D.sources[ref]) return D.sources[ref].url; var e = ev[ref]; return e && e.source_urls ? e.source_urls[0] : null; }
    function refTitle(ref) { if (!ref) return null; if (D.sources[ref]) return D.sources[ref].title; var e = ev[ref]; return e ? 'Car data ' + ref + ' (' + e.param.replace(/_/g, ' ') + ')' : ref; }
    function v1Configs() { return (car.configs.list || []).filter(function (c) { return c.phase === 'v1'; }).map(function (c) { return c.id; }); }
    function cfgInfo(cfg) {
      var c = cfgs[cfg]; if (!c) throw new Error('unknown config ' + cfg);
      var p = cfg.split('-'), eng = p[1], drive = p[2], e = engines[eng];
      var transverse = (eng === 'I4P' || eng === 'V6D') && (drive === 'FWD' || drive === 'AWD');
      return { id: cfg, engine: eng, drive: drive, trans: p[3], banks: e.banks, cyls: e.cylinders, cv: drive !== 'RWD', transverse: transverse, engineName: e.name };
    }
    function bankOf(n, C) { return C.banks === 1 ? 1 : (n % 2 ? 1 : 2); } // design: odd = bank 1, even = bank 2
    function mountsOf(C) {
      return C.transverse ? [{ id: 'mt_right', label: 'Right (engine side) mount' }, { id: 'mt_left', label: 'Left (transmission side) mount' }, { id: 'mt_torque', label: 'Rear torque strut' }]
        : [{ id: 'mt_lh', label: 'Left engine mount' }, { id: 'mt_rh', label: 'Right engine mount' }, { id: 'mt_trans', label: 'Transmission crossmember mount' }];
    }
    function pairs(C) { var out = []; for (var n = 1; n <= C.cyls; n++) { var m = C.banks === 1 ? n + 1 : n + 2; if (m <= C.cyls) out.push([n, m]); } return out; }

    // ------------------------------------------------------------------ fault instances per config
    function instances(cfg) {
      var c = cfgs[cfg]; if (!c || c.phase !== 'v1') return [];
      var C = cfgInfo(cfg), out = [];
      D.faults.forEach(function (f) {
        if (f.applies_banks && C.banks < f.applies_banks) return;
        if (f.cv_only && !C.cv) return;
        function push(suffix, vars) { var x = clone(f); x.template = f.id; x.id = f.id + (suffix ? ':' + suffix : ''); x.vars = vars || {}; out.push(x); }
        if (f.corner) ['LF', 'RF'].forEach(function (k) { push(k, { corner: k }); });
        else if (f.cyl === 'pick') { for (var n = 1; n <= C.cyls; n++) push(String(n), { cyl: n, bank: bankOf(n, C) }); }
        else if (f.cyl === 'pair') pairs(C).forEach(function (p) { push(p[0] + '-' + p[1], { cyl: p[0], cyl2: p[1], bank: bankOf(p[0], C) }); });
        else if (f.mount === 'pick') mountsOf(C).forEach(function (m) { push(m.id, { mount: m.id }); });
        else push('', {});
      });
      return out;
    }
    function faultsFor(cfg) { return instances(cfg).map(function (f) { return { id: f.id, template: f.template, family: f.family, name: f.name, level: f.level }; }); }

    // ------------------------------------------------------------------ plan-view spots (design layout: 0..100 wide, 0..160 long, front at the top)
    function spots(family, C) {
      var two = C.banks === 2;
      if (family === 'smoke') return {
        'smoke:evap': [
          { id: 'cap', label: 'Fuel filler cap', x: 90, y: 118 }, { id: 'filler_neck', label: 'Filler neck', x: 84, y: 126 },
          { id: 'canister', label: 'Charcoal canister', x: 62, y: 134 }, { id: 'vent_hose', label: 'Vent hose (canister to vent valve)', x: 70, y: 146 },
          { id: 'vent_valve', label: 'Vent valve', x: 80, y: 152 }, { id: 'purge_line', label: 'Purge line (along the frame rail)', x: 30, y: 92 },
          { id: 'purge_valve', label: 'Purge valve', x: 36, y: 44 }],
        'smoke:intake': [
          { id: 'booster_hose', label: 'Brake booster vacuum hose', x: 18, y: 40 }, { id: 'pcv_hose', label: 'PCV hose', x: two ? 50 : 62, y: 18 },
          { id: 'intake_B1', label: two ? 'Intake manifold gasket, bank 1 side' : 'Intake manifold gasket', x: two ? 38 : 50, y: 30 },
          { id: 'throttle_body', label: 'Throttle body gasket', x: 50, y: 40 }].concat(two ? [{ id: 'intake_B2', label: 'Intake manifold gasket, bank 2 side', x: 62, y: 30 }] : []),
        'smoke:exhaust': [
          { id: 'exh_B1', label: two ? 'Exhaust manifold gasket, bank 1 (ahead of O2 B1S1)' : 'Exhaust manifold gasket (ahead of O2 B1S1)', x: two ? 24 : 50, y: two ? 24 : 10 },
          { id: 'o2_B1S1', label: 'Upstream O2 sensor B1S1 boss', x: two ? 24 : 64, y: two ? 38 : 12 },
          { id: 'flex_pipe', label: 'Flex pipe (after the catalyst)', x: 50, y: 70 }, { id: 'muffler', label: 'Muffler seams', x: 40, y: 146 }]
          .concat(two ? [{ id: 'exh_B2', label: 'Exhaust manifold gasket, bank 2 (ahead of O2 B2S1)', x: 76, y: 24 }, { id: 'o2_B2S1', label: 'Upstream O2 sensor B2S1 boss', x: 76, y: 38 }] : [])
      };
      if (family === 'cool' || family === 'block') return {
        'cool:inspect': [
          { id: 'upper_hose', label: 'Upper radiator hose', x: 42, y: 14 }, { id: 'lower_hose', label: 'Lower radiator hose', x: 64, y: 16 },
          { id: 'radiator', label: 'Radiator end tank', x: 14, y: 8 }, { id: 'water_pump', label: 'Water pump weep hole', x: two ? 50 : 30, y: 22 },
          { id: 'heater_hoses', label: 'Heater hoses at the firewall', x: 60, y: 46 }, { id: 'tstat_housing', label: 'Thermostat housing', x: two ? 66 : 50, y: two ? 32 : 26 }]
      };
      return {};
    }

    // ------------------------------------------------------------------ job
    function newJob(cfg, faultId, seed) {
      var C = cfgInfo(cfg);
      var F = instances(cfg).filter(function (x) { return x.id === faultId; })[0];
      if (!F) throw new Error(faultId + ' does not fit ' + cfg);
      var R = rng(seed || 1), V = F.vars, fam = F.family;
      var st = { fixed: false, steps: [], wrong: 0, wrongIds: [], pressurized: false, lastCyl: null, ran: {} };
      var SPOTS = spots(fam, C);
      // per-cylinder leak-down % (generated): healthy cylinders inside MS5's 5-10 % band, the bad one(s) well above 20 %
      var ld = {}; for (var n = 1; n <= C.cyls; n++) ld[n] = 5 + Math.round(R() * 40) / 10;
      var badLd = 34 + Math.round(R() * 100) / 10, badLd2 = 30 + Math.round(R() * 80) / 10;

      function fixRepairId() {
        if (F.fix === 'head_gasket') return 'head_gasket_B' + V.bank;
        if (F.fix === 'mount') return 'mount@' + V.mount;
        if (fam === 'play' && V.corner) return F.fix + '@' + V.corner;
        return F.fix;
      }
      function repairs() {
        var list = [], key = fam === 'block' ? 'cool' : fam;
        (D.repairs[key] || []).forEach(function (r) {
          var cond = r[2] || {};
          if (cond.banks && C.banks < cond.banks) return;
          if (cond.cv && !C.cv) return;
          if (fam === 'play' && r[0] === 'mount') { mountsOf(C).forEach(function (m) { list.push({ id: 'mount@' + m.id, label: 'Replace the ' + m.label.toLowerCase(), part: 'mount' }); }); return; }
          if (fam === 'play' && ['outer_tr', 'inner_tr', 'hub_bearing', 'ball_joint', 'cv_axle', 'sway_link', 'strut'].indexOf(r[0]) >= 0) {
            ['LF', 'RF'].forEach(function (k) { list.push({ id: r[0] + '@' + k, label: r[1] + ', ' + CORNER[k], part: r[0], side: k }); }); return; }
          list.push({ id: r[0], label: r[1], part: r[0] });
        });
        return list;
      }
      function codes() {
        if (st.fixed) return [];
        var c = F.codes || [];
        if (F.codes_by_banks) c = F.codes_by_banks[String(C.banks)];
        if (F.template === 'BLK-HG-PAIR') c = ['P0300', 'P030' + V.cyl, 'P030' + V.cyl2];
        if (F.template === 'BLK-VALVE') c = ['P030' + V.cyl];
        return c.map(function (k) { return { code: k, title: dtc[k] || '' }; });
      }
      function log(id) { if (st.steps.indexOf(id) < 0) st.steps.push(id); st.ran[id] = true; }
      function res(o) { o.basis = o.basis || 'qualitative'; if (o.ref) { o.refUrl = refUrl(o.ref); o.refTitle = refTitle(o.ref); } return o; }
      function judgeBand(v, band) { return v >= band[0] && v <= band[1] ? 'in' : 'out'; }

      // ------------------------------------------------ tests per family
      function testsList() {
        var T = [];
        if (fam === 'smoke') {
          T.push({ id: 'scan', tool: 'scan', label: 'Read codes', sub: 'GildScan GS-9: stored codes' });
          T.push({ id: 'smoke:evap', tool: 'smoke', label: 'Smoke the EVAP system', sub: 'Service port, vent valve commanded closed, key off' });
          T.push({ id: 'smoke:intake', tool: 'smoke', label: 'Smoke the intake', sub: 'After the air filter, inlet blocked, engine off' });
          T.push({ id: 'smoke:exhaust', tool: 'smoke', label: 'Smoke the exhaust', sub: 'Into the tailpipe, engine off and cool' });
        } else if (fam === 'cool' || fam === 'block') {
          if (fam === 'block') T.push({ id: 'scan', tool: 'scan', label: 'Read codes', sub: 'GildScan GS-9: stored codes' });
          T.push({ id: 'look', tool: 'look', label: 'Look first', sub: 'Engine cold: coolant level, stains, drips' });
          if (fam === 'cool') {
            T.push({ id: 'cool:pressurize', tool: 'cool', label: 'Pressurise the system', sub: 'Cold engine, pump to the cap rating, watch the gauge' });
            T.push({ id: 'cool:inspect', tool: 'cool', label: 'Inspect under pressure', sub: 'Find where coolant seeps or drips' });
            T.push({ id: 'cool:cap', tool: 'cool', label: 'Test the pressure cap', sub: 'Cap on the adapter, pump to its rating' });
          }
          T.push({ id: 'block:sniff', tool: 'block', label: 'Combustion leak test', sub: 'Engine warm and idling, cap off, air gap above the coolant' });
          T.push({ id: 'ld', tool: 'leakdown', label: 'Leak-down a cylinder', sub: 'Plugs out, cylinder at TDC on compression' });
        } else if (fam === 'chg') {
          T.push({ id: 'scan', tool: 'scan', label: 'Read codes', sub: 'GildScan GS-9: stored codes' });
          T.push({ id: 'chg:ocv', tool: 'meter', label: 'Battery resting voltage', sub: 'Engine off, rested, meter across the posts' });
          T.push({ id: 'chg:belt', tool: 'look', label: 'Belt and tensioner check', sub: 'Engine off: ribs, glazing, tensioner range marks' });
          T.push({ id: 'chg:idle', tool: 'meter', label: 'Charging voltage, no load', sub: 'Engine at 2,000 rpm, accessories off, at the battery' });
          T.push({ id: 'chg:loaded', tool: 'meter', label: 'Charging voltage, loaded', sub: '2,000 rpm, high beams on, blower on high' });
          T.push({ id: 'chg:amps', tool: 'clamp', label: 'Output current', sub: 'Amp clamp on the B+ wire, loaded' });
          T.push({ id: 'chg:vd_pos', tool: 'meter', label: 'Voltage drop, B+ side', sub: 'Generator B terminal to battery +, loaded' });
          T.push({ id: 'chg:vd_gnd', tool: 'meter', label: 'Voltage drop, ground side', sub: 'Generator case to battery -, loaded' });
          T.push({ id: 'chg:ripple', tool: 'meter', label: 'AC ripple', sub: 'AC volts, B terminal to battery -, loaded' });
        } else if (fam === 'play') {
          T.push({ id: 'play:wheel', tool: 'play', label: 'Rock the wheel', sub: 'Car on stands, wheel off the ground' });
          T.push({ id: 'play:link', tool: 'play', label: 'Shake the sway bar link', sub: 'By hand, wheel hanging' });
          if (C.cv) T.push({ id: 'play:cv', tool: 'play', label: 'Shake the CV axle', sub: 'Rotate it back and forth, then wiggle it' });
          T.push({ id: 'play:mount', tool: 'play', label: 'Brake-torque the engine', sub: 'Helper: brake held hard, light throttle in drive and reverse' });
          T.push({ id: 'play:belt', tool: 'play', label: 'Watch the belt run', sub: 'Engine idling, hands clear' });
          T.push({ id: 'play:pulley', tool: 'play', label: 'Rock the pulleys', sub: 'Engine off, belt removed' });
        }
        return T;
      }
      // the play checks: which grips / corners / watch targets each one offers
      function playChecks() {
        return {
          'play:wheel': { corners: true, grips: ['126', '39', '126b'], watch: ['tire', 'outer_tr', 'inner_tr', 'balljoint', 'hub'] },
          'play:link': { corners: true, watch: ['link'] },
          'play:cv': { corners: true, watch: ['outer_cv', 'inner_cv'] },
          'play:mount': { watch: mountsOf(C).map(function (m) { return m.id; }), labels: mountsOf(C).reduce(function (o, m) { o[m.id] = m.label; return o; }, {}) },
          'play:belt': { watch: ['belt', 'tensioner'] },
          'play:pulley': { watch: ['idler', 'tens_pulley'] }
        };
      }

      // ------------------------------------------------ smoke
      function smoke(test) {
        var where = { 'smoke:evap': 'EVAP', 'smoke:intake': 'intake', 'smoke:exhaust': 'exhaust' }[test];
        var hit = !st.fixed && F.test === test && F.leak;
        var r = { id: test, title: 'Smoke test: ' + where, spots: SPOTS[test], smokeAt: hit ? [F.leak] : [] };
        if (test === 'smoke:evap') { r.value = SP.evap_smoke_p.value; r.unit = 'psi'; r.basis = 'sourced'; r.ref = 'EVAP-3'; r.setup = 'Smoke at ' + SP.evap_smoke_p.value + ' psi (EVAP mode)'; }
        else { r.basis = 'qualitative'; r.ref = 'MS8'; r.setup = test === 'smoke:intake' ? 'Low pressure, per the machine\u2019s instructions and service info' : 'Low pressure into the tailpipe, per the machine\u2019s instructions and service info'; }
        if (hit) { r.text = 'Smoke escapes somewhere in the ' + where + ' system. Find it: tap the spot where it comes out.'; r.judge = 'out'; }
        else { r.text = 'The ' + where + ' system fills and holds. No smoke escapes anywhere.'; r.judge = 'in'; }
        return res(r);
      }
      function find(test, spotId) {
        var sp = (SPOTS[test] || []).filter(function (s) { return s.id === spotId; })[0];
        if (!sp) return res({ id: 'find', text: 'Pick a spot on the car.', judge: 'info' });
        var visible = st.ran[test] && !st.fixed && ((fam === 'smoke' && F.test === test && F.leak === spotId) || (test === 'cool:inspect' && F.leak === spotId && st.pressurized));
        if (visible) return res({ id: 'find:' + spotId, title: sp.label, text: (fam === 'smoke' ? 'Smoke pours out here: ' : 'Coolant drips here under pressure: ') + sp.label + '.', judge: 'out', found: spotId });
        return res({ id: 'find-miss', title: sp.label, text: (fam === 'smoke' ? 'No smoke here: ' : 'Dry here: ') + sp.label + '.', judge: 'in' });
      }
      // ------------------------------------------------ cooling
      function look() {
        if (fam === 'block') return res({ id: 'look', title: 'Look first', text: st.fixed ? 'Coolant at the line; no bubbles in the bottle.' : F.symptom, judge: st.fixed ? 'in' : 'info' });
        if (st.fixed) return res({ id: 'look', title: 'Look first', text: 'Coolant at the full line. No stains or drips.', judge: 'in' });
        return res({ id: 'look', title: 'Look first', text: F.symptom + (F.internal ? ' No external drips or stains anywhere.' : ''), judge: 'info' });
      }
      function pressurize() {
        st.pressurized = true;
        var kind = st.fixed ? 'hold' : F.drop;
        var trace = { hold: [1, 1, 1, 1, 1, 1, 1], slow: [1, 0.96, 0.91, 0.86, 0.81, 0.76, 0.71], fast: [1, 0.8, 0.62, 0.48, 0.37, 0.29, 0.23] }[kind];
        var txt = { hold: 'The needle holds steady at the cap rating: no leak.', slow: 'The needle creeps down: a small leak or seep.', fast: 'The needle falls quickly: a large leak.' }[kind];
        return res({ id: 'cool:pressurize', title: 'Pressure test', text: txt, trace: trace, drop: kind, judge: kind === 'hold' ? 'in' : 'out', basis: 'qualitative', ref: 'MS3',
          setup: 'Pumped to the cap\u2019s rated pressure (stamped on the cap / service info). Never above it.', scaleNote: 'Gauge drawn as a share of the cap rating; trace shape is design.' });
      }
      function inspect() {
        if (!st.pressurized) return res({ id: 'cool:inspect-early', text: 'Pressurise the system first: most leaks only show under pressure.', judge: 'info', spots: SPOTS['cool:inspect'] });
        var drip = !st.fixed && F.leak ? [F.leak] : [];
        var r = res({ id: 'cool:inspect', title: 'Inspect under pressure', spots: SPOTS['cool:inspect'], dripAt: drip, ref: 'MS3',
          text: drip.length ? 'Coolant is seeping somewhere. Tap the spot that is wet.' : (F.internal && !st.fixed ? 'Bone dry everywhere, yet the gauge fell. The coolant is going inside the engine: run the combustion leak test.' : 'Dry everywhere.'),
          judge: drip.length || (F.internal && !st.fixed) ? 'out' : 'in' });
        return r;
      }
      function capTest() {
        var bad = !st.fixed && F.cap_bad;
        return res({ id: 'cool:cap', title: 'Cap test', text: bad ? 'The cap will not hold: the needle falls away well below its rating.' : 'The cap holds its rating and releases just above it.', judge: bad ? 'out' : 'in', basis: 'qualitative', ref: 'MS3', capBad: bad, setup: 'Cap on the adapter, pumped slowly to the rating stamped on it.' });
      }
      // ------------------------------------------------ block + leak-down
      function gasInCoolant() { return !st.fixed && (F.hg_coolant || F.internal); }
      function sniff() {
        var y = gasInCoolant();
        return res({ id: 'block:sniff', title: 'Combustion leak test', color: y ? 'yellow' : 'blue', text: y ? 'The fluid turns from blue to yellow: combustion gas is in the coolant.' : 'The fluid stays blue: no combustion gas in the coolant.', judge: y ? 'out' : 'in', basis: 'qualitative', ref: 'MS2' });
      }
      function badCyl(n) { return !st.fixed && ((F.cyl && (V.cyl === n || V.cyl2 === n)) && (F.hg_coolant || F.internal || F.valve || F.template === 'BLK-HG-PAIR')); }
      function leakdown(n) {
        n = +n; if (!(n >= 1 && n <= C.cyls)) return res({ id: 'ld', text: 'Pick a cylinder.', judge: 'info' });
        st.lastCyl = n;
        var v = badCyl(n) ? (V.cyl2 === n ? badLd2 : badLd) : ld[n];
        var j = v > SP.ld_investigate.min ? 'out' : v > SP.ld_good.band[1] ? 'warn' : 'in';
        return res({ id: 'ld:' + n, title: 'Leak-down, cylinder ' + n + (C.banks === 2 ? ' (bank ' + bankOf(n, C) + ')' : ''), value: v, unit: '%', basis: 'generated', ref: 'MS5', cyl: n,
          spec: '5-10 % great to good · 10-20 % still OK · above 20 % investigate', judge: j,
          text: 'Cylinder ' + n + ' loses ' + v.toFixed(1) + ' %. ' + (j === 'out' ? 'Too much: listen for where the air goes.' : 'Within the normal range.') });
      }
      function listen(where) {
        var n = st.lastCyl; if (!n) return res({ id: 'listen', text: 'Pressurise a cylinder first.', judge: 'info' });
        var bad = badCyl(n), txt, j = 'in', ref = 'MS5';
        var other = V.cyl === n ? V.cyl2 : V.cyl;
        if (where === 'radiator') { if (bad && (F.hg_coolant || F.internal)) { txt = 'Bubbles rise at the radiator neck with every puff of air.'; j = 'out'; } else txt = 'Coolant is still. No bubbles.'; }
        else if (where === 'exhaust') { if (bad && F.valve) { txt = 'A steady hiss at the tailpipe.'; j = 'out'; } else txt = 'Nothing at the tailpipe.'; }
        else if (where === 'intake') txt = 'Nothing at the throttle body.';
        else if (where === 'oilfill') { txt = 'A faint hiss at the oil filler: a little leakage past the rings is normal on every engine.'; ref = 'MS9'; }
        else if (where === 'plug') { if (bad && F.template === 'BLK-HG-PAIR') { txt = 'Air rushes out of the open spark plug hole of cylinder ' + other + ', the neighbour.'; j = 'out'; ref = 'MS10'; } else txt = 'No air from the neighbouring cylinders\u2019 plug holes.'; }
        else return res({ id: 'listen', text: 'Listen where?', judge: 'info' });
        return res({ id: 'ld:' + n + ':' + where, title: 'Cylinder ' + n + ': listen at the ' + ({ radiator: 'radiator neck', exhaust: 'tailpipe', intake: 'throttle body', oilfill: 'oil filler', plug: 'neighbouring plug holes' })[where], text: txt, judge: j, basis: 'qualitative', ref: ref });
      }
      // ------------------------------------------------ charging
      var CH = {
        ok: { ocv: ['bat_rest_full'], idle: SP.chg_idle_ok.value, loaded: SP.chg_load_ok.value, vdp: 0.18, vdg: 0.06, rip: 0.12, amps: 'near', belt: 'ok' },
        'CHG-DIODE': { ocv: ['bat_rest_75'], idle: 13.6, loaded: 12.9, vdp: 0.15, vdg: 0.05, rip: 1.4, amps: 'half', belt: 'ok' },
        'CHG-REG': { ocv: ['bat_rest_full'], idle: 15.4, loaded: 15.2, vdp: 0.18, vdg: 0.06, rip: 0.12, amps: 'near', belt: 'ok' },
        'CHG-BELT': { ocv: ['bat_rest_75'], idle: 13.9, loaded: 12.8, vdp: 0.16, vdg: 0.05, rip: 0.14, amps: 'slip', belt: 'bad' },
        'CHG-BPLUS': { ocv: ['bat_rest_75'], idle: 13.5, loaded: 13.0, vdp: 0.9, vdg: 0.06, rip: 0.12, amps: 'near', belt: 'ok' },
        'CHG-GND': { ocv: ['bat_rest_75'], idle: 13.6, loaded: 13.1, vdp: 0.2, vdg: 0.6, rip: 0.12, amps: 'near', belt: 'ok' }
      };
      function chg(test) {
        var row = st.fixed ? CH.ok : CH[F.template], okRow = CH.ok;
        var band = SP.chg_band.band, v, o;
        function isOk(k) { return row[k] === okRow[k]; }
        switch (test) {
          case 'chg:ocv': var s = SP[row.ocv[0]]; o = { value: s.value, unit: 'V', basis: 'sourced', ref: s.ref, spec: '12.6 V = full (rested)', judge: s.value >= SP.bat_rest_full.value ? 'in' : 'warn', text: 'Battery rests at ' + s.value.toFixed(2) + ' V' + (s.value < SP.bat_rest_full.value ? ': about 75 % charged. Charge it before the load tests; then test the charging system.' : ': fully charged.') }; break;
          case 'chg:idle': v = row.idle; o = { value: v, unit: 'V', basis: isOk('idle') ? 'design' : 'generated', ref: 'CHG-1', spec: band[0] + '-' + band[1] + ' V', judge: judgeBand(v, band), text: 'At the battery, no load: ' + v.toFixed(1) + ' V.' }; break;
          case 'chg:loaded': v = row.loaded; o = { value: v, unit: 'V', basis: isOk('loaded') ? 'design' : 'generated', ref: 'CHG-1', spec: band[0] + '-' + band[1] + ' V', judge: judgeBand(v, band), text: 'Loaded (high beams, blower high, 2,000 rpm): ' + v.toFixed(1) + ' V at the battery.' }; break;
          case 'chg:vd_pos': v = row.vdp; o = { value: v, unit: 'V', basis: 'generated', ref: 'MS1', spec: 'under ' + SP.vd_pos_max.max + ' V', judge: v < SP.vd_pos_max.max ? 'in' : 'out', text: 'B+ side drops ' + v.toFixed(2) + ' V between the generator B terminal and battery +.' }; break;
          case 'chg:vd_gnd': v = row.vdg; o = { value: v, unit: 'V', basis: 'generated', ref: 'MS1', spec: 'under ' + SP.vd_gnd_max.max + ' V', judge: v < SP.vd_gnd_max.max ? 'in' : 'out', text: 'Ground side drops ' + v.toFixed(2) + ' V between the generator case and battery -.' }; break;
          case 'chg:ripple': v = row.rip; o = { value: v, unit: 'V AC', basis: 'generated', ref: 'MS1', spec: 'under ' + SP.ripple_max.max.toFixed(2) + ' V AC', judge: v < SP.ripple_max.max ? 'in' : 'out', text: 'AC ripple: ' + v.toFixed(2) + ' V AC.' }; break;
          case 'chg:amps':
            o = { basis: 'qualitative', ref: 'MS1', spec: 'compare with the rating on the generator label / service info',
              text: { near: 'Output current is close to the rating on the generator label.', half: 'Output current is only about half the label rating (generated), even with heavy load.', slip: 'Output climbs, then sags and recovers in surges as the belt slips and grabs.' }[row.amps],
              judge: row.amps === 'near' ? 'in' : 'out' }; break;
          case 'chg:belt':
            o = { basis: 'qualitative', ref: 'MS6', text: row.belt === 'bad' ? 'The belt ribs are shiny and glazed, and the tensioner arm sits outside its range marks.' : 'Belt ribs clean, no glazing; the tensioner arm sits inside its range marks.', judge: row.belt === 'bad' ? 'out' : 'in' }; break;
          default: return res({ id: test, text: 'Unknown test', judge: 'info' });
        }
        o.id = test; o.title = (testsList().filter(function (t) { return t.id === test; })[0] || {}).label;
        return res(o);
      }
      // ------------------------------------------------ wobble and play
      // run('play:<check>:<corner|->:<watch>[:<grip>]') after the player's shake; returns what moves
      function play(check, corner, watch, grip) {
        var t = F.template, here = !st.fixed && (!V.corner || V.corner === corner);
        var moves = null, clunk = false, txt = 'No play. Everything stays tight.';
        if (check === 'wheel') {
          var g = grip;
          if (here && t === 'PLY-OTR' && g === '39') { if (watch === 'outer_tr') { txt = 'The outer tie rod stud moves in its socket. Clunk.'; moves = 'outer_tr'; clunk = true; } else if (watch === 'inner_tr') txt = 'The inner joint is tight; the movement is out at the outer end.'; else if (watch === 'tire') { txt = 'Play: the tyre shifts side to side with a knock.'; moves = 'tire'; clunk = true; } else txt = 'Steady here. The play is somewhere in the steering linkage.'; }
          else if (here && t === 'PLY-ITR' && g === '39') { if (watch === 'inner_tr') { txt = 'Hand on the rack boot: the inner joint knocks. Clunk.'; moves = 'inner_tr'; clunk = true; } else if (watch === 'outer_tr') txt = 'The outer end is tight in its socket: it just moves with the knuckle.'; else if (watch === 'tire') { txt = 'Play: the tyre shifts side to side with a knock.'; moves = 'tire'; clunk = true; } else txt = 'Steady here. The play is somewhere in the steering linkage.'; }
          else if (here && t === 'PLY-BRG' && (g === '126' || g === '39')) { if (watch === 'hub') { txt = 'The hub and wheel rock on the knuckle. Clunk.'; moves = 'hub'; clunk = true; } else if (watch === 'balljoint') txt = 'The ball joint is steady: the movement is between the hub and the knuckle.'; else if (watch === 'tire') { txt = g === '126' ? 'Play at 12 and 6: the tyre rocks in and out.' : 'A little play at 3 and 9 as well.'; moves = 'tire'; clunk = g === '126'; } else txt = 'Tight here.'; }
          else if (here && t === 'PLY-BRG' && g === '126b') { txt = 'With the brake held the play is gone.'; }
          else if (here && t === 'PLY-BJ' && (g === '126' || g === '126b')) { if (watch === 'balljoint') { txt = 'The knuckle lifts at the lower ball joint. Clunk.'; moves = 'balljoint'; clunk = true; } else if (watch === 'hub') txt = 'The hub moves together with the knuckle: nothing moves between them.'; else if (watch === 'tire') { txt = g === '126b' ? 'Play is still there with the brake held.' : 'Play at 12 and 6: the tyre rocks in and out.'; moves = 'tire'; clunk = true; } else txt = 'Tight here.'; }
        } else if (check === 'link') { if (here && t === 'PLY-LINK') { txt = 'The link\u2019s ball stud knocks and moves freely. Clunk.'; moves = 'link'; clunk = true; } else txt = 'Link tight; no free movement.'; }
        else if (check === 'cv') { if (here && t === 'PLY-CV' && watch === 'outer_cv') { txt = 'The outer joint knocks as you rotate the axle back and forth. Clunk.'; moves = 'outer_cv'; clunk = true; } else txt = 'A little normal lash, smooth, no knock.'; }
        else if (check === 'mount') { if (!st.fixed && t === 'PLY-MOUNT' && V.mount === watch) { txt = 'The engine lifts hard here and the rubber gaps open. Clunk.'; moves = watch; clunk = true; } else txt = 'Small, normal movement.'; }
        else if (check === 'belt') { if (!st.fixed && t === 'PLY-TENS') { txt = watch === 'tensioner' ? 'The tensioner arm bounces and the belt flutters.' : 'The belt flutters between the pulleys.'; moves = watch; } else if (!st.fixed && t === 'PLY-IDLER') txt = 'The belt runs steady, but there is a rumble near the idler.'; else txt = 'The belt runs steady.'; }
        else if (check === 'pulley') { if (!st.fixed && t === 'PLY-IDLER' && watch === 'idler') { txt = 'The idler pulley rocks on its shaft and feels rough when spun. Wobble.'; moves = 'idler'; clunk = true; } else if (!st.fixed && t === 'PLY-TENS' && watch === 'tens_pulley') txt = 'The pulley spins smooth, but the arm swings with very little resistance when you lever it.'; else txt = 'Spins smooth, no wobble.'; }
        var id = 'play:' + (check === 'wheel' ? grip : check) + ':' + (corner || '-') + ':' + watch;
        var ref = check === 'mount' ? 'MS7' : (check === 'belt' || check === 'pulley') ? 'MS6' : 'MS4';
        return res({ id: id, title: (check === 'wheel' ? GRIP[grip] : (testsList().filter(function (x) { return x.id === 'play:' + check; })[0] || {}).label) + (corner && corner !== '-' ? ' · ' + CORNER[corner] : '') + ' · watching ' + (playChecks()['play:mount'].labels[watch] || WATCH[watch] || watch),
          text: txt, moves: moves, clunk: clunk, judge: moves ? 'out' : 'in', basis: 'qualitative', ref: ref, check: check, corner: corner, watch: watch, grip: grip || null });
      }

      // ------------------------------------------------ run dispatcher
      function run(id, a) {
        a = a || {};
        var r;
        if (id === 'scan') { var cs = codes(); r = res({ id: 'scan', title: 'Stored codes', codes: cs, text: cs.length ? cs.map(function (c) { return c.code; }).join(', ') : 'No codes stored.', judge: cs.length ? 'out' : 'in' }); }
        else if (/^smoke:/.test(id)) r = smoke(id);
        else if (id === 'find') r = find(a.test, a.spot);
        else if (id === 'look') r = look();
        else if (id === 'cool:pressurize') r = pressurize();
        else if (id === 'cool:inspect') r = inspect();
        else if (id === 'cool:cap') r = capTest();
        else if (id === 'block:sniff') r = sniff();
        else if (id === 'ld') r = a.listen ? listen(a.listen) : leakdown(a.cyl);
        else if (/^chg:/.test(id)) r = chg(id);
        else if (/^play:/.test(id)) r = play(id.split(':')[1], a.corner || '-', a.watch, a.grip);
        else r = res({ id: id, text: 'Unknown test', judge: 'info' });
        if (r.id && !/miss|early|^find$|^listen$|^ld$/.test(r.id)) log(r.id);
        if (C.banks && r.value != null && r.basis == null) r.basis = 'generated';
        return r;
      }

      // ------------------------------------------------ the expected path (for scoring and the debrief)
      function keySteps() {
        var t = F.template, c = V.corner, n = V.cyl;
        switch (fam) {
          case 'smoke': return ['scan', F.test].concat(F.test === 'smoke:exhaust' ? ['smoke:intake'] : []).concat(['find:' + F.leak]);
          case 'cool':
            if (F.cap_bad) return ['cool:pressurize', 'cool:cap'];
            if (F.internal) return ['cool:pressurize', 'cool:inspect', 'block:sniff', 'ld:' + n, 'ld:' + n + ':radiator'];
            return ['cool:pressurize', 'find:' + F.leak];
          case 'block':
            if (t === 'BLK-HG') return ['block:sniff', 'ld:' + n, 'ld:' + n + ':radiator'];
            if (t === 'BLK-VALVE') return ['block:sniff', 'ld:' + n, 'ld:' + n + ':exhaust'];
            if (t === 'BLK-HG-PAIR') return ['block:sniff', 'ld:' + V.cyl, 'ld:' + V.cyl2, 'ld:' + V.cyl + ':plug|ld:' + V.cyl2 + ':plug'];
            break;
          case 'chg':
            return { 'CHG-DIODE': ['chg:belt', 'chg:loaded', 'chg:ripple'], 'CHG-REG': ['chg:idle'], 'CHG-BELT': ['chg:loaded', 'chg:belt'], 'CHG-BPLUS': ['chg:loaded', 'chg:vd_pos'], 'CHG-GND': ['chg:vd_pos', 'chg:vd_gnd'] }[t];
          case 'play':
            return {
              'PLY-OTR': ['play:39:' + c + ':outer_tr'], 'PLY-ITR': ['play:39:' + c + ':outer_tr', 'play:39:' + c + ':inner_tr'],
              'PLY-BRG': ['play:126:' + c, 'play:126b:' + c], 'PLY-BJ': ['play:126b:' + c, 'play:126:' + c + ':balljoint|play:126b:' + c + ':balljoint'],
              'PLY-LINK': ['play:link:' + c], 'PLY-CV': ['play:cv:' + c + ':outer_cv'], 'PLY-MOUNT': ['play:mount:-:' + V.mount],
              'PLY-IDLER': ['play:pulley:-:idler'], 'PLY-TENS': ['play:belt:-:tensioner', 'play:pulley:-:tens_pulley']
            }[t];
        }
        return [];
      }
      function stepDone(key) { return key.split('|').some(function (k) { return st.steps.some(function (s) { return s === k || s.indexOf(k + ':') === 0; }); }); }
      function stepLabel(key) {
        var k = key.split('|')[0], tl = testsList(), p = k.split(':');
        if (/^find:/.test(k)) { var all = [].concat.apply([], Object.keys(SPOTS).map(function (x) { return SPOTS[x]; })); var sp = all.filter(function (s) { return s.id === p[1]; })[0]; return 'Pinpoint it: ' + (sp ? sp.label : p[1]); }
        if (/^ld:\d+:/.test(k)) return 'Cylinder ' + p[1] + ': listen at the ' + ({ radiator: 'radiator neck', exhaust: 'tailpipe', plug: 'neighbouring plug holes' })[p[2]];
        if (/^ld:\d+$/.test(k)) return 'Leak-down cylinder ' + p[1];
        if (/^play:/.test(k)) {
          var grip = GRIP[p[1]], ch = grip ? 'wheel' : p[1];
          var w = p[3] ? (playChecks()['play:mount'].labels[p[3]] || WATCH[p[3]]) : null;
          return (grip || (tl.filter(function (x) { return x.id === 'play:' + ch; })[0] || {}).label) + (p[2] && p[2] !== '-' ? ' · ' + CORNER[p[2]] : '') + (w ? ' · watch the ' + w : '');
        }
        var t = tl.filter(function (x) { return x.id === k; })[0]; return t ? t.label : k;
      }

      function repair(rid) {
        if (st.fixed) return { correct: true, message: 'Already repaired.' };
        var rp = repairs().filter(function (r) { return r.id === rid; })[0];
        if (!rp) return { correct: false, message: 'Unknown repair.' };
        if (rid === fixRepairId()) { st.fixed = true; return { correct: true, message: 'Repair done: ' + rp.label + '.' }; }
        st.wrong++; st.wrongIds.push(rid);
        return { correct: false, message: rp.label + ' did not cure it: the customer is back with the same complaint.' };
      }
      // verify: re-run the deciding test on the repaired car
      function verify() {
        var ks = keySteps(), out = [];
        ks.forEach(function (k) {
          k = k.split('|')[0];
          if (/^find:/.test(k)) { if (fam === 'cool') { pressurize(); out.push(inspect()); } return; }
          var p = k.split(':');
          if (/^ld:\d+:/.test(k)) { leakdown(+p[1]); out.push(listen(p[2])); }
          else if (/^ld:\d+$/.test(k)) out.push(leakdown(+p[1]));
          else if (/^play:/.test(k)) { var grip = GRIP[p[1]] ? p[1] : null; out.push(play(grip ? 'wheel' : p[1], p[2], p[3] || (grip ? 'tire' : ({ link: 'link', cv: 'outer_cv', belt: 'tensioner', pulley: 'idler' })[p[1]] || 'tire'), grip)); }
          else if (k === 'cool:inspect') { pressurize(); out.push(inspect()); }
          else out.push(run(k));
        });
        return out;
      }
      function score() {
        var ks = keySteps(), done = ks.filter(stepDone).length, missed = ks.length - done;
        var pts = Math.max(10, 100 - missed * 12 - st.wrong * 25);
        return { points: pts, steps: ks.map(function (k) { return { key: k, label: stepLabel(k), done: stepDone(k) }; }), wrongRepairs: st.wrong, design: 'Scoring (design): 100, minus 12 for each key test skipped, minus 25 for each comeback.' };
      }
      function info() {
        var tlist = testsList(), toolIds = [];
        tlist.forEach(function (t) { if (toolIds.indexOf(t.tool) < 0) toolIds.push(t.tool); });
        var complaint = F.complaint;
        return {
          cfg: cfg, car: C, family: fam, level: F.level, complaint: complaint, symptom: F.symptom, tests: tlist, repairs: repairs(), spots: SPOTS,
          tools: toolIds.filter(function (k) { return D.tools[k]; }).map(function (k) { var x = clone(D.tools[k]); x.id = k; return x; }),
          checks: fam === 'play' ? playChecks() : null, cyls: C.cyls, banks: C.banks, bankOf: (function () { var o = {}; for (var i = 1; i <= C.cyls; i++) o[i] = bankOf(i, C); return o; })(),
          corners: CORNER, grips: GRIP, watchNames: WATCH
        };
      }
      return {
        info: info, run: run, repair: repair, verify: verify, score: score, codes: codes, steps: function () { return st.steps.slice(); },
        fixed: function () { return st.fixed; },
        reveal: function () { return { id: F.id, template: F.template, name: F.name + (V.corner ? ', ' + CORNER[V.corner] : '') + (V.cyl ? ', cylinder ' + V.cyl + (V.cyl2 ? ' and ' + V.cyl2 : '') : '') + (V.mount ? ': ' + mountsOf(C).filter(function (m) { return m.id === V.mount; })[0].label : ''), lesson: F.lesson, fix: fixRepairId(), keys: keySteps() }; }
      };
    }

    return { version: VERSION, configs: v1Configs, faultsFor: faultsFor, newJob: newJob, specs: SP, sources: D.sources, tools: D.tools, refUrl: refUrl, refTitle: refTitle, cfgInfo: cfgInfo, mounts: mountsOf };
  }

  function load(base) {
    base = base || 'data/';
    function j(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }); }
    return Promise.all([j(base + 'gidipea-car.json'), j(base + 'engine/mech-jobs.json')]).then(function (a) { return create({ car: a[0], data: a[1] }); });
  }
  function loadNode(rootDir) {
    var fs = require('fs'), path = require('path');
    var car = JSON.parse(fs.readFileSync(path.join(rootDir, 'vehicle/gidipea-car.json'), 'utf8'));
    var data = JSON.parse(fs.readFileSync(path.join(rootDir, 'vehicle/engine/mech-jobs.json'), 'utf8'));
    return create({ car: car, data: data });
  }
  return { version: VERSION, create: create, load: load, loadNode: loadNode };
}));
