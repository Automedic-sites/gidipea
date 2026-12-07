/* Gidipea Signal Engine (v0.1.0, PWM-01 + SCOPE-01 foundation, 2026-12-06).
   What: the Signal Bay's job engine. It models signal-type measurements the main fault engine does not: PWM / duty-cycle
   actuators (EVAP purge valve, generator L terminal), pulsed port-injector drive, Hall crank / cam sensors, a 5 V sensor
   return, and CAN termination. Each reading carries volts (average), frequency, duty and a waveform description for the
   scope, plus its basis (sourced / derived / design / generated / physics / qualitative) and the source id.
   Who uses it: public/sim-preview/signal-bay.js (browser: window.GDPSignalEngine) and tests/test_signal_engine.js (node).
   Data: vehicle/engine/signal-jobs.json (faults, specs, sources) + vehicle/gidipea-car.json (circuits, pins, configs).
   SERVED COPY: public/sim-preview/gdp-signal-engine.js must equal this file (scripts/sync-engine.sh copies it).
   Educational model, not a production vehicle: follow the manufacturer's procedure and specs.
   Not modelled: rise / fall times, ringing, current waveforms, GDI peak-and-hold drivers, CAN bus voltages (not sourced). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GDPSignalEngine = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = '0.1.0';
  var CONDS = ['key_off', 'KOEO', 'cranking', 'KOER', 'batt_off'];
  var COND_NAME = { key_off: 'Key off', KOEO: 'Key on, engine off', cranking: 'Cranking', KOER: 'Engine running (warm idle)', batt_off: 'Key off, battery disconnected' };
  var TOOLS = { V: 'DC volts', HZ: 'Frequency (Hz)', DUTY: 'Duty cycle (%)', R: 'Ohms', SCOPE: 'Scope', LOOK: 'Inspect / vacuum check' };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function fill(s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : m; }); }
  function fillObj(o, v) { return JSON.parse(fill(JSON.stringify(o), v)); }

  function create(opts) {
    var car = opts.car, D = opts.data, SP = D.specs;
    var comps = {}; (car.components || []).forEach(function (c) { comps[c.id] = c; });
    var conns = {}; (car.connectors || []).forEach(function (c) { conns[c.id] = c; });
    var circs = {}; (car.circuits || []).forEach(function (c) { circs[c.id] = c; });
    var cfgs = {}; (car.configs.list || []).forEach(function (c) { cfgs[c.id] = c; });
    var engines = {}; (car.configs.engines || []).forEach(function (e) { engines[e.id] = e; });
    var dtc = {}; (opts.dtc || []).forEach(function (d) { dtc[d.code] = d.title; });
    Object.keys(D.dtc_titles || {}).forEach(function (k) { if (!dtc[k]) dtc[k] = D.dtc_titles[k]; });
    var ev = {}; (car.expected_values || []).forEach(function (e) { ev[e.id] = e; });
    var srcUrl = {}; (car.sources || []).forEach(function (s) { srcUrl[s.id] = s.url; });
    Object.keys(D.sources || {}).forEach(function (k) { srcUrl[k] = D.sources[k].url; });

    function present(id, eng) { var c = comps[id]; if (!c) return false; var p = c.present_if; return !p || !p.engine || p.engine.indexOf(eng) >= 0; }
    function v1Configs() { return (car.configs.list || []).filter(function (c) { return c.phase === 'v1'; }).map(function (c) { return c.id; }); }
    function refUrls(ref) {
      if (!ref) return [];
      if (srcUrl[ref]) return [srcUrl[ref]];
      var e = ev[ref]; return e ? (e.source_urls || []) : [];
    }
    function pinCirc(conn, pin) { var c = conns[conn]; return c && c.pins[pin] ? (c.pins[pin].circuits || [])[0] : null; }
    function ecmPinOf(circ) { var c = circs[circ]; if (!c) return null; var s = c.segments.filter(function (g) { return /^ECM-/.test(g.from); })[0]; return s ? s.from : null; }
    function circInfo(id) { var c = circs[id]; return c ? { id: id, color: c.color, fn: c.function } : { id: id, color: '', fn: '' }; }
    function pfiInjectors(eng) { return Object.keys(comps).filter(function (k) { return comps[k].type === 'injector_pfi' && present(k, eng); }).sort(); }

    // ------------------------------------------------------------------ fault instances per config
    function instances(cfg) {
      var c = cfgs[cfg]; if (!c || c.phase !== 'v1') return [];
      var eng = c.engine, out = [];
      D.faults.forEach(function (f) {
        if (f.applies && f.applies.engine && f.applies.engine.indexOf(eng) < 0) return;
        if (f.over === 'pfi_injectors') {
          pfiInjectors(eng).forEach(function (inj) {
            var n = parseInt(inj.replace(/\D/g, ''), 10), circ = pinCirc(inj, '2');
            var v = { inj: inj, circ: circ, n: n, code_open: 'P02' + ('0' + n).slice(-2), code_misfire: 'P030' + n, ecm: ecmPinOf(circ) };
            var x = fillObj(f, v); x.id = f.id + ':' + inj; x.template = f.id; x.vars = v; out.push(x);
          });
        } else { var x = clone(f); x.template = f.id; x.vars = {}; out.push(x); }
      });
      return out;
    }
    function faultsFor(cfg) { return instances(cfg).map(function (f) { return { id: f.id, template: f.template, name: f.name, level: f.level, system: f.system }; }); }

    // ------------------------------------------------------------------ signals
    // A signal is what is on the wire for one point and condition. Tools read from it.
    function dc(v, extra) { var o = { k: 'dc', v: v }; if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; }); return o; }
    function na(reason) { return { k: 'na', reason: reason }; }
    function ohm(v, extra) { var o = { k: 'ohm', v: v }; if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; }); return o; }
    function pwm(hi, lo, hz, on, extra) { var o = { k: 'pwm', hi: hi, lo: lo, hz: hz, on: on }; if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; }); return o; }
    function look(text, abnormal) { return { k: 'look', text: text, abnormal: !!abnormal }; }
    function sysV(cond) { return cond === 'KOER' ? SP.v_koer.value : cond === 'KOEO' ? SP.v_koeo.value : cond === 'cranking' ? null : 0; }

    // ------------------------------------------------------------------ models
    var MODELS = {};

    // EVAP purge valve: IGN-RUN feed on pin 1, ECM low-side PWM driver on pin 2 (EVP002 via C101/10).
    MODELS.purge = function (J) {
      var s = J.state, ecm = ecmPinOf('EVP002') || 'ECM-A/11';
      function cmd() { return J.cmd == null ? SP.purge_duty_cmd.value : J.cmd; }
      function ctrl(cond) {
        if (cond === 'key_off' || cond === 'batt_off') return dc(0, { note: 'IGN-RUN feed is off with the key off.', basis: 'physics' });
        if (cond === 'cranking') return na('Check the purge circuit key on or with the engine running.');
        var b = sysV(cond);
        if (s.ctrl === 'short_gnd') return dc(0, { bad: true, flatLow: true, note: 'Flat at 0 V: the wire is pulled to ground all the time.', basis: 'physics' });
        if (s.coil === 'open') return dc(0, { bad: true, flatLow: true, note: 'No battery voltage reaches the control wire through an open coil. Some ECMs add a small bias voltage here (per service info).', basis: 'physics' });
        if (cond === 'KOEO') return dc(b, { flatHigh: true, note: 'Key on, engine off: the ECM is not purging, so the wire sits at battery voltage through the coil (design: this ECM purges only when running).', basis: 'design' });
        var d = cmd();
        if (d <= 0) return dc(b, { flatHigh: true, note: 'Commanded 0 %: driver off, battery voltage through the coil.', basis: 'physics' });
        if (d >= 100) return dc(0, { flatLow: true, note: 'Commanded 100 %: driver on all the time.', basis: 'physics' });
        return pwm(b, 0, SP.purge_hz.value, d / 100, { basis: 'design', ref: 'SG3', simplified: 'Turn-off spike not drawn for the purge valve (simplified).' });
      }
      var P = {
        'PURGE_V/1': { label: 'Purge valve pin 1 · feed', sub: 'EVP001 · IGN-RUN feed', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: function (c) {
          if (c === 'cranking') return na('Check the feed key on or with the engine running.');
          return dc(sysV(c), { basis: c === 'KOER' ? 'sourced' : c === 'KOEO' ? 'sourced' : 'physics', ref: c === 'KOER' ? 'SG2' : c === 'KOEO' ? 'BAT-1' : null }); } },
        'PURGE_V/2': { label: 'Purge valve pin 2 · control', sub: 'EVP002 · ECM ground-side driver', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: ctrl },
        'R:PURGE_V': { label: 'Purge valve coil (unplugged)', sub: 'Ohms across pins 1 and 2', tools: ['R'], unplug: true, read: function () {
          return s.coil === 'open' ? ohm('OL', { judge: 'out' }) : ohm(SP.purge_coil_ohm.value, { band: SP.purge_coil_ohm.band, basis: 'sourced', ref: 'SG5' }); } },
        'GND:EVP002': { label: 'EVP002 to chassis ground (both ends unplugged)', sub: 'Short-to-ground check', tools: ['R'], unplug: true, read: function () {
          return s.ctrl === 'short_gnd' ? ohm(0.4, { judge: 'out', basis: 'design', note: 'A low reading means the wire touches ground somewhere.' }) : ohm('OL', { judge: 'in', note: 'OL: no path to ground. Good.' }); } },
        'CONT:EVP002': { label: 'EVP002 end to end (both ends unplugged)', sub: ecm + ' to PURGE_V/2', tools: ['R'], unplug: true, read: function () {
          return ohm(0.2, { judge: 'in', basis: 'design', note: 'A good wire reads near 0 ohms.' }); } },
        'VAC:PURGE': { label: 'Vacuum at the purge valve canister hose', sub: 'Engine idling, scan tool command as set', tools: ['LOOK'], read: function (c) {
          if (c !== 'KOER') return na('Needs engine vacuum: run the engine.');
          var open = s.valve === 'stuck_open' || s.ctrl === 'short_gnd' ? 'always' : s.coil === 'open' ? 'never' : (cmd() > 0 ? 'cmd' : 'never');
          if (open === 'always') return look('Vacuum present even at a 0 % command: the valve is passing flow when it should be shut.', cmd() === 0 || s.valve === 'stuck_open' || s.ctrl === 'short_gnd');
          if (open === 'never') return look(cmd() > 0 ? 'No vacuum, even though the scan tool commands it open.' : 'No vacuum at a 0 % command: the valve is sealed.', cmd() > 0);
          return look('Vacuum pulses with the command: the valve opens as commanded.', false); } }
      };
      P[ecm] = { label: 'ECM ' + ecm.replace('ECM-', '') + ' · purge driver', sub: 'EVP002 at the ECM (back-probe)', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: ctrl };
      return {
        points: P, order: ['PURGE_V/1', 'PURGE_V/2', ecm, 'R:PURGE_V', 'GND:EVP002', 'CONT:EVP002', 'VAC:PURGE'],
        canCommand: { label: 'EVAP purge valve command', unit: '%', values: [0, 30, 60, 100], def: SP.purge_duty_cmd.value },
        pids: function (c) { return c === 'KOER' ? [{ name: 'EVAP purge command', value: cmd(), unit: '%', basis: 'design' }, { name: 'Engine speed', value: SP.idle_rpm[J.engine], unit: 'rpm', basis: 'generated', ref: 'IDLE-1' }] : []; },
        repairs: [{ action: 'replace', target: 'PURGE_V', label: 'Replace the purge valve' }, { action: 'repair_wire', target: 'EVP002', label: 'Repair wire EVP002 (control)' }, { action: 'repair_wire', target: 'EVP001', label: 'Repair wire EVP001 (feed)' }, { action: 'clean_terminal', target: 'PURGE_V', label: 'Clean the purge valve connector' }, { action: 'replace', target: 'ECM', label: 'Replace the ECM' }],
        heal: function (a) {
          if (a.action === 'replace' && a.target === 'PURGE_V') { var ch = s.coil === 'open' || s.valve === 'stuck_open'; s.coil = 'ok'; s.valve = 'ok'; return ch; }
          if (a.action === 'repair_wire' && a.target === 'EVP002') { var c2 = s.ctrl === 'short_gnd'; s.ctrl = 'ok'; return c2; }
          return false;
        },
        diagram: { title: 'EVAP purge valve (PWM, ground-side driver)', comp: { id: 'PURGE_V', label: 'Purge valve', sub: 'normally closed solenoid' },
          lanes: [{ circ: circInfo('EVP001'), from: 'S105 · IGN-RUN', to: 'PURGE_V/1', kind: 'feed' }, { circ: circInfo('EVP002'), from: ecm, mid: 'C101/10', to: 'PURGE_V/2', kind: 'ctrl' }] }
      };
    };

    // Generator L terminal: the generator supplies 5 V, the ECM pulls it low at 128 Hz (SG2).
    MODELS.gen = function (J) {
      var s = J.state, ecm = ecmPinOf('CHG002') || 'ECM-A/6';
      function lsig(atEcm) {
        return function (c) {
          if (c !== 'KOER') return na('The L-terminal command runs with the engine running (design: this ECM starts it after start-up).');
          if (s.lwire === 'open') return atEcm ? dc(0, { bad: true, flatLow: true, basis: 'design', note: 'No pull-up reaches the ECM side of a cut wire (design: this ECM has no internal pull-up).' }) : dc(SP.gen_l_amp.value, { bad: true, flatHigh: true, basis: 'sourced', ref: 'SG2', note: 'Steady 5 V: the generator supplies it, nothing pulls it low.' });
          return pwm(SP.gen_l_amp.value, 0, SP.gen_l_hz.value, SP.gen_l_duty_cmd.value / 100, { basis: 'sourced', ref: 'SG2' });
        };
      }
      var P = {
        'BAT/POS': { label: 'Battery + to battery − (system voltage)', sub: 'Charging check', tools: ['V'], read: function (c) {
          if (c === 'cranking') return na('Use the starter tests for cranking voltage.');
          if (c !== 'KOER') return dc(SP.v_koeo.value, { basis: 'sourced', ref: 'BAT-1' });
          if (s.gen === 'dead') return dc(SP.v_no_charge.value, { basis: 'generated', ref: 'CHG-1', band: ev['CHG-1'] ? ev['CHG-1'].healthy : [13.7, 14.7], judge: 'out', note: 'Below the charging band: the generator is not charging.' });
          if (s.lwire === 'open') return dc(null, { basis: 'TBD-unsourced', note: 'With no L-terminal command the generator runs on its own default set point; the value is per service info.' });
          return dc(SP.v_koer.value, { basis: 'sourced', ref: 'SG2', band: ev['CHG-1'] ? ev['CHG-1'].healthy : [13.7, 14.7], judge: 'in' }); } },
        'GEN/1': { label: 'Generator L terminal (pin 1)', sub: 'CHG002 · field control from the ECM', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: lsig(false) },
        'CONT:CHG002': { label: 'CHG002 end to end (both ends unplugged)', sub: ecm + ' to GEN/1', tools: ['R'], unplug: true, read: function () {
          return s.lwire === 'open' ? ohm('OL', { judge: 'out' }) : ohm(0.2, { judge: 'in', basis: 'design', note: 'A good wire reads near 0 ohms.' }); } }
      };
      P[ecm] = { label: 'ECM ' + ecm.replace('ECM-', '') + ' · generator command', sub: 'CHG002 at the ECM (back-probe)', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: lsig(true) };
      return {
        points: P, order: ['BAT/POS', 'GEN/1', ecm, 'CONT:CHG002'],
        pids: function (c) { return c === 'KOER' ? [{ name: 'Generator L-terminal command', value: SP.gen_l_duty_cmd.value, unit: '%', basis: 'design', ref: 'SG2' }, { name: 'System voltage', value: s.gen === 'dead' ? SP.v_no_charge.value : s.lwire === 'open' ? null : SP.v_koer.value, unit: 'V', basis: s.gen === 'dead' ? 'generated' : 'sourced' }] : []; },
        repairs: [{ action: 'replace', target: 'GEN', label: 'Replace the generator' }, { action: 'repair_wire', target: 'CHG002', label: 'Repair wire CHG002 (L terminal)' }, { action: 'replace', target: 'BAT', label: 'Replace the battery' }, { action: 'clean_terminal', target: 'GEN', label: 'Clean the generator connector' }, { action: 'replace', target: 'ECM', label: 'Replace the ECM' }],
        heal: function (a) {
          if (a.action === 'replace' && a.target === 'GEN') { var x = s.gen === 'dead'; s.gen = 'ok'; return x; }
          if (a.action === 'repair_wire' && a.target === 'CHG002') { var y = s.lwire === 'open'; s.lwire = 'ok'; return y; }
          return false;
        },
        diagram: { title: 'Generator L-terminal command (PWM, 128 Hz)', comp: { id: 'GEN', label: 'Generator', sub: 'regulator inside' },
          lanes: [{ circ: circInfo('CHG002'), from: ecm, mid: 'C101/6', to: 'GEN/1', kind: 'ctrl' }, { circ: circInfo('CHG001'), from: 'MF2 · battery +', mid: 'C101/5', to: 'GEN/B', kind: 'out' }] }
      };
    };

    // Port injector: IGN-RUN feed on pin 1, ECM low-side driver on pin 2. One injection per two crank turns (4-stroke, sequential).
    MODELS.inj = function (J) {
      var s = J.state, v = J.fault.vars, inj = v.inj, circ = v.circ, ecm = v.ecm, rpm = SP.idle_rpm[J.engine];
      var others = pfiInjectors(J.engine).filter(function (x) { return x !== inj; }), other = others[0];
      var hz = rpm / 120;
      function pulse(hi, spike, extra) { var o = pwm(hi, 0, hz, (SP.inj_pw_ms.value / 1000) * hz, { inj: true, pw_ms: SP.inj_pw_ms.value, spike: spike, basis: 'derived', ref: 'SG6' }); if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; }); return o; }
      function ctrl(atEcm, healthy) {
        return function (c) {
          if (c === 'key_off' || c === 'batt_off') return dc(0, { basis: 'physics', note: 'IGN-RUN feed is off with the key off.' });
          if (c === 'cranking') return na('Scope the injector at warm idle in this job.');
          var b = sysV(c);
          if (c === 'KOEO') return dc(b, { flatHigh: true, basis: 'physics', note: 'Key on, engine off: no injection, so battery voltage through the winding.' });
          if (!healthy && s.inj_ctrl === 'open') return atEcm ? dc(0, { bad: true, flatLow: true, basis: 'design', note: 'The ECM side of a cut wire has nothing pulling it up (design).' }) : dc(b, { bad: true, flatHigh: true, basis: 'physics', note: 'Flat at battery voltage: never pulled low, no pulse, no spike.' });
          if (!healthy && s.inj_coil === 'shorted_turns') return pulse(b, { v: 18, basis: 'generated', ref: 'SG6', judge: 'out', note: 'Spike below the 30 V check.' });
          return pulse(b, { v: SP.inj_spike_v.value, basis: 'design', ref: 'SG6', judge: 'in', note: 'Drawn height is a design value; the sourced check is above 30 V.' });
        };
      }
      var P = {};
      P[inj + '/1'] = { label: inj + ' pin 1 · feed', sub: 'FUE100 · IGN-RUN feed', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: function (c) { if (c === 'cranking') return na('Check the feed key on.'); return dc(sysV(c), { basis: c === 'key_off' || c === 'batt_off' ? 'physics' : 'sourced', ref: c === 'KOER' ? 'SG2' : c === 'KOEO' ? 'BAT-1' : null }); } };
      P[inj + '/2'] = { label: inj + ' pin 2 · control', sub: circ + ' · ECM ground-side driver', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: ctrl(false, false) };
      if (ecm) P[ecm] = { label: 'ECM ' + ecm.replace('ECM-', '') + ' · ' + inj + ' driver', sub: circ + ' at the ECM (back-probe)', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: ctrl(true, false) };
      if (other) P[other + '/2'] = { label: other + ' pin 2 · control (compare)', sub: 'Another cylinder, for comparison', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: ctrl(false, true) };
      P['R:' + inj] = { label: inj + ' winding (unplugged)', sub: 'Ohms across pins 1 and 2', tools: ['R'], unplug: true, read: function () {
        if (s.inj_coil === 'shorted_turns') return ohm(7.0, { band: SP.inj_ohm.band, judge: 'out', basis: 'generated', ref: 'FUE-1' });
        return ohm(SP.inj_ohm.value, { band: SP.inj_ohm.band, judge: 'in', basis: 'derived', ref: 'FUE-1' }); } };
      P['CONT:' + circ] = { label: circ + ' end to end (both ends unplugged)', sub: (ecm || 'ECM') + ' to ' + inj + '/2', tools: ['R'], unplug: true, read: function () {
        return s.inj_ctrl === 'open' ? ohm('OL', { judge: 'out' }) : ohm(0.2, { judge: 'in', basis: 'design', note: 'A good wire reads near 0 ohms.' }); } };
      return {
        points: P, order: [inj + '/1', inj + '/2', ecm, other ? other + '/2' : null, 'R:' + inj, 'CONT:' + circ].filter(Boolean),
        pids: function (c) { return c === 'KOER' ? [{ name: 'Injector pulse width', value: SP.inj_pw_ms.value, unit: 'ms', basis: 'derived', ref: 'SG6' }, { name: 'Engine speed', value: rpm, unit: 'rpm', basis: 'generated', ref: 'IDLE-1' }] : []; },
        repairs: [{ action: 'replace', target: inj, label: 'Replace ' + inj }, { action: 'repair_wire', target: circ, label: 'Repair wire ' + circ + ' (control)' }, { action: 'repair_wire', target: 'FUE100', label: 'Repair wire FUE100 (feed)' }, { action: 'clean_terminal', target: inj, label: 'Clean the ' + inj + ' connector' }, { action: 'replace', target: 'ECM', label: 'Replace the ECM' }],
        heal: function (a) {
          if (a.action === 'replace' && a.target === inj) { var x = s.inj_coil === 'shorted_turns'; s.inj_coil = 'ok'; return x; }
          if (a.action === 'repair_wire' && a.target === circ) { var y = s.inj_ctrl === 'open'; s.inj_ctrl = 'ok'; return y; }
          return false;
        },
        diagram: { title: inj + ' port injector drive (pulse width)', comp: { id: inj, label: 'Injector ' + v.n, sub: 'port, high impedance' },
          lanes: [{ circ: circInfo('FUE100'), from: 'F11 · IGN-RUN', mid: 'C101/8', to: inj + '/1', kind: 'feed' }, { circ: circInfo(circ), from: ecm, to: inj + '/2', kind: 'ctrl' }] }
      };
    };

    // MAP sensor: 5 V reference (pin 2), return (pin 3), signal (pin 1).
    MODELS.map = function (J) {
      var s = J.state;
      var P = {
        'MAP/2': { label: 'MAP pin 2 · 5 V reference', sub: 'AIR090 · 5VREF-A', tools: ['V', 'HZ', 'SCOPE'], read: function (c) {
          if (c === 'key_off' || c === 'batt_off') return dc(0, { basis: 'physics', note: 'The ECM is asleep with the key off. No spec on file for this.' });
          return dc(SP.five_v_ref.value, { band: SP.five_v_ref.band, judge: 'in', basis: 'generated', ref: 'SEN-1' }); } },
        'MAP/3~BAT/NEG': { label: 'MAP pin 3 (return) to battery − · voltage drop', sub: 'AIR091 · SIG-RTN-A', tools: ['V'], read: function (c) {
          if (c === 'key_off' || c === 'batt_off') return dc(0, { basis: 'physics', note: 'No current flows key off, so a drop test needs the circuit working.' });
          if (s.map_rtn === 'high_res') return dc(0.92, { band: [0, SP.sensor_gnd_drop_limit.value], judge: 'out', basis: 'generated', ref: 'S32', note: 'Over 0.6 V: bad ground (S32).' });
          return dc(SP.sensor_gnd_drop_ok.value, { band: [0, SP.sensor_gnd_drop_limit.value], judge: 'in', basis: 'design', ref: 'S32' }); } },
        'MAP/1': { label: 'MAP pin 1 · signal', sub: 'AIR010 · to the ECM', tools: ['V', 'HZ', 'SCOPE'], read: function (c) {
          if (c === 'key_off' || c === 'batt_off') return dc(0, { basis: 'physics' });
          return dc(null, { basis: 'TBD-unsourced', note: s.map_rtn === 'high_res' ? 'Per service info. Here it sits higher than on a known-good car by about the return drop.' : 'MAP signal volts are per service info (not sourced yet). Use the scan tool kPa reading.' }); } }
      };
      return {
        points: P, order: ['MAP/2', 'MAP/3~BAT/NEG', 'MAP/1'],
        pids: function (c) { return c === 'KOER' ? [{ name: 'MAP', value: s.map_rtn === 'high_res' ? 52 : SP.map_idle_kpa.value, unit: 'kPa', band: SP.map_idle_kpa.band, basis: s.map_rtn === 'high_res' ? 'generated' : 'derived', ref: 'AIR-3' }] : []; },
        repairs: [{ action: 'clean_terminal', target: 'MAP', label: 'Clean and tighten the MAP connector terminals' }, { action: 'replace', target: 'MAP', label: 'Replace the MAP sensor' }, { action: 'repair_wire', target: 'AIR090', label: 'Repair wire AIR090 (5 V reference)' }, { action: 'replace', target: 'ECM', label: 'Replace the ECM' }],
        heal: function (a) { if (a.action === 'clean_terminal' && a.target === 'MAP') { var x = s.map_rtn === 'high_res'; s.map_rtn = 'ok'; return x; } return false; },
        diagram: { title: 'MAP sensor 3-wire circuit', comp: { id: 'MAP', label: 'MAP sensor', sub: '3-wire, 5 V' },
          lanes: [{ circ: circInfo('AIR090'), from: ecmPinOf('AIR090') || 'ECM-C/3', mid: 'S110', to: 'MAP/2', kind: 'ref' }, { circ: circInfo('AIR010'), from: ecmPinOf('AIR010') || 'ECM-C/17', to: 'MAP/1', kind: 'sig' }, { circ: circInfo('AIR091'), from: ecmPinOf('AIR091') || 'ECM-C/4', mid: 'S111', to: 'MAP/3', kind: 'rtn' }] }
      };
    };

    // Hall crank / cam sensors: 5 V reference, return, open-collector signal pulled up inside the ECM (design: to 5 V).
    MODELS.hall = function (J) {
      var s = J.state, eng = J.engine, vEng = (engines[eng] || {}).banks === 2;
      var idle = SP.idle_rpm[eng], crank = SP.crank_rpm_sim.value, hi = SP.hall_hi_v.value;
      function rpmFor(c) { return c === 'KOER' ? idle : c === 'cranking' ? crank : 0; }
      function runs() { return s.ckp !== 'dead'; }
      function ckpSig(c) {
        if (c === 'key_off' || c === 'batt_off') return dc(0, { basis: 'physics', note: 'Sensor unpowered with the key off.' });
        if (c === 'KOER' && !runs()) return na('The engine does not start. Test while cranking.');
        if (c === 'KOEO') return dc(hi, { flatHigh: true, basis: 'design', note: 'Engine stopped: a Hall output sits steady high or low, depending on where a tooth stops.' });
        if (s.ckp === 'dead') return dc(hi, { bad: true, flatHigh: true, basis: 'design', note: 'Flat line while cranking: no teeth are being reported.' });
        var r = rpmFor(c);
        return pwm(hi, 0, 58 * r / 60, 0.5, { pattern: '60-2', rpm: r, basis: c === 'cranking' ? 'design' : 'derived', ref: 'SG8', note: c === 'cranking' ? 'Cranking speed is a simulator design value (' + crank + ' rpm); real cranking speed per service info.' : null });
      }
      function cmpSig(bank, atEcm) {
        return function (c) {
          if (c === 'key_off' || c === 'batt_off') return dc(0, { basis: 'physics', note: 'Sensor unpowered with the key off.' });
          if (c === 'KOER' && !runs()) return na('The engine does not start. Test while cranking.');
          if (bank === 2 && s.cmp2_sig === 'open') return atEcm ? dc(hi, { bad: true, flatHigh: true, basis: 'design', note: 'The ECM pull-up holds it high; nothing switches it.' }) : dc(0, { bad: true, flatLow: true, basis: 'design', note: 'No pull-up reaches the sensor side of a cut wire.' });
          if (c === 'KOEO') return dc(hi, { flatHigh: true, basis: 'design', note: 'Engine stopped: steady high or low, depending on where the cam stops.' });
          var r = rpmFor(c);
          return pwm(hi, 0, 4 * (r / 60) / 2, 0.5, { pattern: '4x', rpm: r, basis: c === 'cranking' ? 'design' : 'derived', ref: 'SG8', note: c === 'cranking' ? 'Cranking speed is a simulator design value.' : null });
        };
      }
      function ref5(c) { if (c === 'key_off' || c === 'batt_off') return dc(0, { basis: 'physics', note: 'The ECM is asleep with the key off. No spec on file for this.' }); return dc(SP.five_v_ref.value, { band: SP.five_v_ref.band, judge: 'in', basis: 'generated', ref: 'SEN-1' }); }
      function drop(c) { if (c === 'key_off' || c === 'batt_off') return dc(0, { basis: 'physics', note: 'No current flows key off.' }); if (c === 'KOER' && !runs()) return na('The engine does not start. Test key on or cranking.'); return dc(SP.sensor_gnd_drop_ok.value, { band: [0, SP.sensor_gnd_drop_limit.value], judge: 'in', basis: 'design', ref: 'S32' }); }
      var P = {
        'CKP/1': { label: 'CKP pin 1 · signal', sub: 'IGN120 · to ECM-C/7', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: ckpSig },
        'CKP/2': { label: 'CKP pin 2 · 5 V reference', sub: 'AIR092 · 5VREF-B', tools: ['V'], read: ref5 },
        'CKP/3~BAT/NEG': { label: 'CKP pin 3 (return) to battery − · drop', sub: 'AIR093 · SIG-RTN-B', tools: ['V'], read: drop },
        'CMP1/1': { label: 'CMP1 pin 1 · signal (bank 1)', sub: 'IGN121 · to ECM-C/8', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: cmpSig(1, false) }
      };
      var order = ['CKP/1', 'CKP/2', 'CKP/3~BAT/NEG', 'CMP1/1'];
      if (vEng && present('CMP2', eng)) {
        P['CMP2/1'] = { label: 'CMP2 pin 1 · signal (bank 2)', sub: 'IGN122 · to ECM-C/9', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: cmpSig(2, false) };
        P['ECM-C/9'] = { label: 'ECM C9 · CMP2 signal in', sub: 'IGN122 at the ECM (back-probe)', tools: ['V', 'HZ', 'DUTY', 'SCOPE'], read: cmpSig(2, true) };
        P['CONT:IGN122'] = { label: 'IGN122 end to end (both ends unplugged)', sub: 'CMP2/1 to ECM-C/9', tools: ['R'], unplug: true, read: function () { return s.cmp2_sig === 'open' ? ohm('OL', { judge: 'out' }) : ohm(0.2, { judge: 'in', basis: 'design', note: 'A good wire reads near 0 ohms.' }); } };
        order = order.concat(['CMP2/1', 'ECM-C/9', 'CONT:IGN122']);
      }
      P['CONT:IGN120'] = { label: 'IGN120 end to end (both ends unplugged)', sub: 'CKP/1 to ECM-C/7', tools: ['R'], unplug: true, read: function () { return ohm(0.2, { judge: 'in', basis: 'design', note: 'A good wire reads near 0 ohms.' }); } };
      order.push('CONT:IGN120');
      var rep = [{ action: 'replace', target: 'CKP', label: 'Replace the crank sensor (CKP)' }, { action: 'replace', target: 'CMP1', label: 'Replace the bank 1 cam sensor (CMP1)' }, { action: 'repair_wire', target: 'IGN120', label: 'Repair wire IGN120 (CKP signal)' }, { action: 'repair_wire', target: 'AIR092', label: 'Repair wire AIR092 (5 V reference B)' }, { action: 'replace', target: 'ECM', label: 'Replace the ECM' }];
      if (P['CMP2/1']) rep.splice(2, 0, { action: 'replace', target: 'CMP2', label: 'Replace the bank 2 cam sensor (CMP2)' }, { action: 'repair_wire', target: 'IGN122', label: 'Repair wire IGN122 (CMP2 signal)' });
      var lanes = [{ circ: circInfo('AIR092'), from: 'ECM-C/5', mid: 'S112', to: 'CKP/2', kind: 'ref' }, { circ: circInfo('IGN120'), from: 'ECM-C/7', to: 'CKP/1', kind: 'sig' }, { circ: circInfo('AIR093'), from: 'ECM-C/6', mid: 'S113', to: 'CKP/3', kind: 'rtn' }];
      if (P['CMP2/1']) lanes.push({ circ: circInfo('IGN122'), from: 'ECM-C/9', to: 'CMP2/1', kind: 'sig' });
      return {
        points: P, order: order,
        pids: function (c) { var r = c === 'cranking' ? (runs() ? crank : 0) : c === 'KOER' && runs() ? idle : 0; return c === 'cranking' || c === 'KOER' ? [{ name: 'Engine speed', value: r, unit: 'rpm', basis: c === 'cranking' ? 'design' : 'generated', ref: c === 'KOER' ? 'IDLE-1' : null, note: c === 'cranking' && !runs() ? 'No crank signal, so the ECM sees 0 rpm.' : null }] : []; },
        repairs: rep,
        heal: function (a) {
          if (a.action === 'replace' && a.target === 'CKP') { var x = s.ckp === 'dead'; s.ckp = 'ok'; return x; }
          if (a.action === 'repair_wire' && a.target === 'IGN122') { var y = s.cmp2_sig === 'open'; s.cmp2_sig = 'ok'; return y; }
          return false;
        },
        diagram: { title: s.cmp2_sig ? 'Cam sensors (Hall, 3-wire)' : 'Crankshaft position sensor (Hall, 3-wire)', comp: { id: s.cmp2_sig ? 'CMP2' : 'CKP', label: s.cmp2_sig ? 'CKP / CMP2' : 'CKP sensor', sub: 'Hall, 60-2 wheel' }, lanes: lanes }
      };
    };

    // HS-CAN termination: two 120-ohm resistors, one in the ECM, one in the gateway (GWM) (car data terminators).
    MODELS.can = function (J) {
      var s = J.state;
      function needOff(c) { return c !== 'batt_off' ? na('Disconnect the battery first: ohms on a live network read wrong (NET-3 conditions).') : null; }
      function par(list) { if (!list.length) return 'OL'; var g = 0; list.forEach(function (r) { g += 1 / r; }); return Math.round(1 / g); }
      function terms(skip) { var t = []; if (skip !== 'ECM') t.push(SP.can_term_ohm.value); if (skip !== 'GWM' && s.gwm_term !== 'open') t.push(SP.can_term_ohm.value); return t; }
      function dlc(skip) { return function (c) { var n = needOff(c); if (n) return n; var v = par(terms(skip)); var o = { basis: 'sourced', ref: skip ? 'NET-2' : 'NET-3' }; if (!skip) { o.band = SP.can_hl_ohm.band; o.judge = v !== 'OL' && v >= 54 && v <= 67 ? 'in' : 'out'; } return ohm(v, o); }; }
      var P = {
        'DLC/6~14': { label: 'DLC pin 6 (CAN-H) to pin 14 (CAN-L)', sub: 'HS-CAN termination check', tools: ['R'], read: dlc(null) },
        'DLC/6~14|ECM': { label: 'DLC 6 to 14 · ECM unplugged', sub: 'What is left without the ECM end', tools: ['R'], read: dlc('ECM') },
        'DLC/6~14|GWM': { label: 'DLC 6 to 14 · gateway (GWM) unplugged', sub: 'What is left without the GWM end', tools: ['R'], read: dlc('GWM') },
        'R:GWM-TERM': { label: 'Gateway terminator on the bench', sub: 'GWM unplugged, its CAN-H to CAN-L pins', tools: ['R'], read: function (c) { var n = needOff(c); if (n) return n; return s.gwm_term === 'open' ? ohm('OL', { judge: 'out' }) : ohm(SP.can_term_ohm.value, { judge: 'in', basis: 'sourced', ref: 'NET-2' }); } },
        'R:ECM-TERM': { label: 'ECM terminator on the bench', sub: 'ECM unplugged, its CAN-H to CAN-L pins', tools: ['R'], read: function (c) { var n = needOff(c); if (n) return n; return ohm(SP.can_term_ohm.value, { judge: 'in', basis: 'sourced', ref: 'NET-2' }); } }
      };
      return {
        points: P, order: ['DLC/6~14', 'DLC/6~14|ECM', 'DLC/6~14|GWM', 'R:GWM-TERM', 'R:ECM-TERM'],
        noScope: 'CAN-H / CAN-L voltage levels are not sourced yet, so this job is judged with ohms only.',
        pids: function () { return []; },
        repairs: [{ action: 'replace', target: 'GWM', label: 'Replace the gateway module (GWM)' }, { action: 'replace', target: 'ECM', label: 'Replace the ECM' }, { action: 'repair_wire', target: 'NET001', label: 'Repair wire NET001 (CAN-H)' }, { action: 'repair_wire', target: 'NET002', label: 'Repair wire NET002 (CAN-L)' }],
        heal: function (a) { if (a.action === 'replace' && a.target === 'GWM') { var x = s.gwm_term === 'open'; s.gwm_term = 'ok'; return x; } return false; },
        diagram: { title: 'High-speed CAN backbone and termination', comp: { id: 'GWM', label: 'Gateway (GWM)', sub: '120 Ω inside' },
          lanes: [{ circ: circInfo('NET001'), from: 'ECM-A/17', mid: 'DLC/6', to: 'GWM-A/4', kind: 'can' }, { circ: circInfo('NET002'), from: 'ECM-A/18', mid: 'DLC/14', to: 'GWM-A/5', kind: 'can' }] }
      };
    };

    // ------------------------------------------------------------------ tools: what each one shows for a signal
    function read(sig, tool, info) {
      var out = { tool: tool, toolName: TOOLS[tool], basis: sig.basis || null, ref: sig.ref || null, note: sig.note || null, judge: sig.judge || null, band: sig.band || null };
      out.source_urls = refUrls(sig.ref);
      if (sig.bad) out.judge = 'out';
      if (sig.k === 'na') { out.available = false; out.reason = sig.reason; return out; }
      out.available = true;
      if (tool === 'LOOK') { if (sig.k !== 'look') { out.available = false; out.reason = 'Nothing to inspect here: use a meter or the scope.'; return out; } out.text = sig.text; out.display = sig.text; out.judge = sig.abnormal ? 'out' : 'in'; return out; }
      if (sig.k === 'look') { out.available = false; out.reason = 'This is a look / vacuum check: use Inspect.'; return out; }
      if (tool === 'R') {
        if (sig.k !== 'ohm') { out.available = false; out.reason = 'Ohms only on an unpowered, unplugged part or wire. Pick an ohms test from the list.'; return out; }
        out.value = sig.v; out.unit = 'Ω'; out.display = sig.v === 'OL' ? 'OL' : (sig.v >= 100 ? Math.round(sig.v) : r1(sig.v)) + ' Ω'; if (sig.v === 'OL' && !out.judge) out.judge = 'out'; return out;
      }
      if (sig.k === 'ohm') { out.available = false; out.reason = 'This is an ohms test (part unplugged). Switch the meter to Ω.'; return out; }
      if (tool === 'V') {
        if (sig.k === 'dc') { out.value = sig.v; out.unit = 'V'; out.display = sig.v == null ? '— V' : r2(sig.v).toFixed(2) + ' V'; return out; }
        var avg = sig.hi * (1 - sig.on) + sig.lo * sig.on; out.value = r2(avg); out.unit = 'V'; out.display = r2(avg).toFixed(2) + ' V';
        out.note = 'A DC meter averages a switching signal: ' + r2(avg).toFixed(2) + ' V is neither the high nor the low level. Use Hz, % or the scope.'; out.judge = null; out.band = null; out.avgOfSwitching = true; return out;
      }
      if (tool === 'HZ') {
        if (sig.k === 'dc') { out.value = 0; out.unit = 'Hz'; out.display = '0.00 Hz'; out.note = sig.v == null ? 'No switching.' : 'No switching: a steady ' + r2(sig.v).toFixed(2) + ' V line has no frequency.'; out.judge = sig.bad ? 'out' : null; out.band = null; return out; }
        out.value = r2(sig.hz); out.unit = 'Hz'; out.display = (sig.hz >= 100 ? r1(sig.hz).toFixed(1) : r2(sig.hz).toFixed(2)) + ' Hz'; out.judge = null; out.band = null; out.spec = hzSpec(sig); if (out.spec) out.judge = out.spec.judge; return out;
      }
      if (tool === 'DUTY') {
        if (sig.k === 'dc') { var low = sig.flatLow || sig.v === 0; out.value = low ? 100 : 0; out.unit = '%'; out.display = (low ? '100.0' : '0.0') + ' %'; out.note = 'No switching: a flat line reads 0 % or 100 % on the duty scale. Check volts before you trust it.'; out.judge = sig.bad ? 'out' : null; out.band = null; return out; }
        out.value = r1(sig.on * 100); out.unit = '%'; out.display = r1(sig.on * 100).toFixed(1) + ' %';
        if (sig.pw_ms) out.pw_ms = sig.pw_ms;
        out.note = 'Duty = time pulled low ÷ period (meter set to − slope: on = pulled to ground).'; out.judge = null; out.band = null; out.spec = dutySpec(sig); if (out.spec) out.judge = out.spec.judge; return out;
      }
      if (tool === 'SCOPE') {
        if (sig.k === 'dc') { out.wave = { type: 'flat', v: sig.v == null ? 0 : sig.v, unknown: sig.v == null, note: sig.note || null }; out.display = sig.v == null ? 'Flat (level per service info)' : 'Flat line at ' + r2(sig.v).toFixed(2) + ' V'; return out; }
        out.wave = { type: sig.pattern || (sig.inj ? 'inj' : 'pwm'), hi: sig.hi, lo: sig.lo, hz: sig.hz, on: sig.on, pw_ms: sig.pw_ms || null, spike: sig.spike || null, simplified: sig.simplified || null };
        out.display = (sig.hz >= 100 ? r1(sig.hz) : r2(sig.hz)) + ' Hz · ' + r1(sig.on * 100) + ' % · ' + r2(sig.lo) + ' to ' + r2(sig.hi) + ' V';
        if (sig.spike) { out.spike = sig.spike; if (sig.spike.judge) out.judge = sig.spike.judge; out.note = sig.spike.note; }
        return out;
      }
      out.available = false; out.reason = 'Unknown tool.'; return out;
    }
    function hzSpec(sig) {
      if (sig.ref === 'SG2') return { text: '128 Hz (SG2)', judge: Math.abs(sig.hz - 128) < 6 ? 'in' : 'out', ref: 'SG2' };
      if (sig.ref === 'SG3') return { text: SP.purge_hz.value + ' Hz on this car (design, inside 5–50 Hz, SG3)', judge: sig.hz >= 5 && sig.hz <= 50 ? 'in' : 'out', ref: 'SG3' };
      return null;
    }
    function dutySpec(sig) {
      if (sig.ref === 'SG2') { var d = sig.on * 100; return { text: 'Normal 5–95 % (SG2)', judge: d >= 5 && d <= 95 ? 'in' : 'out', ref: 'SG2' }; }
      if (sig.pw_ms) return { text: 'Pulse width ' + SP.inj_pw_ms.band[0] + '–' + SP.inj_pw_ms.band[1] + ' ms at warm idle (SG6)', judge: sig.pw_ms >= 1.5 && sig.pw_ms <= 3.5 ? 'in' : 'out', ref: 'SG6' };
      return null;
    }

    // ------------------------------------------------------------------ jobs
    function newJob(cfg, faultId, seed, opts) {
      opts = opts || {};
      var c = cfgs[cfg]; if (!c) { var e = new Error('Unknown config ' + cfg); e.code = 'UNKNOWN_CONFIG'; throw e; }
      if (c.phase !== 'v1') { var e2 = new Error(cfg + ' is a future config'); e2.code = 'FUTURE_CONFIG'; throw e2; }
      var list = instances(cfg), rnd = rng(seed || 1), f;
      if (!faultId || faultId === 'random') { var pool = opts.level ? list.filter(function (x) { return x.level === opts.level; }) : list; if (!pool.length) pool = list; f = pool[Math.floor(rnd() * pool.length)]; }
      else { f = list.filter(function (x) { return x.id === faultId; })[0]; if (!f) { var any = D.faults.some(function (x) { return x.id === faultId || faultId.indexOf(x.id + ':') === 0; }); var e3 = new Error(faultId + (any ? ' does not apply to ' + cfg : ' unknown')); e3.code = any ? 'NOT_APPLICABLE' : 'UNKNOWN_FAULT'; throw e3; } }
      var J = { cfg: cfg, engine: c.engine, fault: f, state: clone(f.state), cmd: null, log: [], repairs: [], scanned: false, cleared: false };
      var M = MODELS[f.model](J);
      J.M = M;
      function faultActive() { return Object.keys(f.state).some(function (k) { return J.state[k] !== 'ok'; }); }
      var api = {
        id: f.id, cfg: cfg, engine: c.engine,
        info: function () {
          return { version: VERSION, cfg: cfg, engine: c.engine, engineName: (engines[c.engine] || {}).name, drive: c.drive, trans: c.trans, faultId: f.id, level: f.level, system: f.system, complaint: f.complaint,
            points: M.order.map(function (id) { var p = M.points[id]; return { id: id, label: p.label, sub: p.sub, tools: p.tools, unplug: !!p.unplug }; }),
            repairs: M.repairs.slice(), canCommand: M.canCommand || null, noScope: M.noScope || null, diagram: M.diagram, conds: CONDS.slice(), condNames: COND_NAME, tools: TOOLS };
        },
        measure: function (pt, tool, cond) {
          var p = M.points[pt];
          if (!p) return { available: false, reason: 'Unknown test point ' + pt };
          if (CONDS.indexOf(cond) < 0) return { available: false, reason: 'Unknown condition ' + cond };
          if (p.tools.indexOf(tool) < 0) { return { available: false, reason: tool === 'R' ? 'Ohms only on an unplugged part or wire. Pick an ohms test from the list.' : tool === 'LOOK' ? 'Nothing to inspect here.' : p.tools.indexOf('R') >= 0 ? 'This is an ohms test (part unplugged). Switch the meter to Ω.' : 'This tool cannot read this point.' }; }
          if (p.unplug && cond !== 'key_off' && cond !== 'batt_off') return { available: false, reason: 'Unplug and test with the key off: ohms on a live circuit read wrong.' };
          var sig = p.read(cond), r = read(sig, tool);
          r.pt = pt; r.cond = cond; r.label = p.label; r.condName = COND_NAME[cond];
          if (r.available) J.log.push({ pt: pt, tool: tool, cond: cond });
          return r;
        },
        command: function (duty) { if (!M.canCommand) return { ok: false, reason: 'No output test on this job.' }; J.cmd = Math.max(0, Math.min(100, Math.round(duty))); J.log.push({ pt: 'CMD', tool: 'SCAN', cond: 'KOER', v: J.cmd }); return { ok: true, duty: J.cmd }; },
        scan: function (cond) {
          J.scanned = true; J.log.push({ pt: 'SCAN', tool: 'SCAN', cond: cond || 'KOEO' });
          var codes = faultActive() ? f.codes.map(function (k) { return { code: k, title: dtc[k] || k, status: 'confirmed' }; })
            : J.cleared ? [] : f.codes.map(function (k) { return { code: k, title: dtc[k] || k, status: 'history (clear codes to verify)' }; });
          return { codes: codes, pids: M.pids(cond || 'KOEO').map(function (p) { var o = clone(p); o.source_urls = refUrls(p.ref); return o; }) };
        },
        repair: function (action, target) {
          var a = { action: action, target: target }, before = faultActive(), touched = M.heal(a), after = faultActive();
          var entry = { action: action, target: target, correct: !!touched, fixed: before && !after };
          J.repairs.push(entry);
          if (!touched) entry.message = 'Customer is back: the problem is still there. That repair did not touch the fault.';
          else if (after) entry.message = 'That fixed part of it, but the problem is still there.';
          else entry.message = 'Repair done. Clear codes and verify.';
          return entry;
        },
        fixed: function () { return !faultActive(); },
        clearCodes: function () { J.cleared = true; return { ok: true, remaining: faultActive() ? f.codes.slice() : [] }; },
        log: function () { return J.log.slice(); },
        score: function () {
          var steps = f.solution, hit = steps.map(function (st) { return J.log.some(function (l) { return l.pt === st.pt && (st.pt === 'SCAN' || !st.tools || st.tools.indexOf(l.tool) >= 0) && (st.pt === 'SCAN' || !st.cond || st.cond === l.cond || (st.cond === 'key_off' && l.cond === 'batt_off')); }); });
          var cov = hit.filter(Boolean).length / steps.length, wrong = J.repairs.filter(function (x) { return !x.correct; }).length;
          var tests = J.log.filter(function (l) { return l.tool !== 'SCAN'; }).length, wasted = Math.max(0, tests - (steps.length - 1) * 3);
          var pts = faultActive() ? 0 : Math.max(0, Math.round(30 + 50 * cov + 20 - 10 * wrong - Math.min(15, wasted)));
          return { points: pts, coverage: cov, steps: steps.map(function (st, i) { return { pt: st.pt, cond: st.cond || null, done: hit[i] }; }), wrongRepairs: wrong, fixed: !faultActive(), mult: (D.levels[f.level] || { mult: 1 }).mult, design: 'Design weights: 30 for the fix, 50 for the test path, 20 for no comebacks, minus 10 per wrong repair and 1 per extra test (max 15).' };
        },
        reveal: function () { return { id: f.id, name: f.name, level: f.level, codes: f.codes, solution: f.solution, fix: f.fix, lesson: f.lesson }; }
      };
      return api;
    }

    return { version: VERSION, configs: v1Configs, faultsFor: faultsFor, newJob: newJob, specs: SP, sources: D.sources, refUrl: function (r) { return refUrls(r)[0] || null; }, condNames: COND_NAME, tools: TOOLS };
  }

  function load(base) {
    base = base || 'data/';
    function j(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }); }
    return Promise.all([j(base + 'gidipea-car.json'), j(base + 'engine/signal-jobs.json'), j(base + 'engine/gdp-dtc-subset.json').catch(function () { return []; })])
      .then(function (a) { var dt = a[2]; if (dt && !Array.isArray(dt)) dt = dt.codes || Object.keys(dt).map(function (k) { return { code: k, title: dt[k].title || dt[k] }; }); return create({ car: a[0], data: a[1], dtc: dt }); });
  }
  function loadNode(rootDir) {
    var fs = require('fs'), path = require('path');
    var car = JSON.parse(fs.readFileSync(path.join(rootDir, 'vehicle/gidipea-car.json'), 'utf8'));
    var data = JSON.parse(fs.readFileSync(path.join(rootDir, 'vehicle/engine/signal-jobs.json'), 'utf8'));
    var dtc = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/obdex/gidipea-dtc-en.json'), 'utf8'));
    return create({ car: car, data: data, dtc: dtc });
  }
  return { version: VERSION, create: create, load: load, loadNode: loadNode };
}));
