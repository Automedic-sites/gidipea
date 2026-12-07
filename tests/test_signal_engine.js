/* Gidipea: node tests for the Signal Engine (PWM-01 + SCOPE-01 foundation, 2026-12-06).
   Run: node tests/test_signal_engine.js   (from the source root; about 1 s)
   Checks, for every v1 config x every signal fault that applies:
     - the job builds and scans its codes (titles equal OBDex);
     - the fault's own readings are right (the abnormal values each lesson teaches);
     - the job is solvable: the listed fix clears it, codes clear, and the key reading goes back to healthy values;
     - every wrong repair on the list leaves the fault in place (a comeback);
   plus healthy values, config rules (I4 / V6 / V8), sources, determinism and refusals. */
'use strict';
var path = require('path'), fs = require('fs');
var ROOT = path.join(__dirname, '..');
var SE = require(path.join(ROOT, 'vehicle/engine/gdp-signal-engine.js'));
var S = SE.loadNode(ROOT);
var DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'vehicle/engine/signal-jobs.json'), 'utf8'));
var CAR = JSON.parse(fs.readFileSync(path.join(ROOT, 'vehicle/gidipea-car.json'), 'utf8'));
var OBD = {}; JSON.parse(fs.readFileSync(path.join(ROOT, 'data/obdex/gidipea-dtc-en.json'), 'utf8')).forEach(function (d) { OBD[d.code] = d.title; });
var pass = 0, fail = 0, fails = [];
function ok(c, m) { if (c) pass++; else { fail++; if (fails.length < 60) fails.push(m); } }
function near(a, b, t) { return typeof a === 'number' && Math.abs(a - b) <= (t || 0.01); }
function m(J, pt, tool, cond) { return J.measure(pt, tool, cond); }

var SP = DATA.specs, CFGS = S.configs();
ok(CFGS.length === 18, 'expected 18 v1 configs, got ' + CFGS.length);

// ---------------------------------------------------------------- per-fault expectations (what the lesson teaches)
var EXPECT = {
  'SIG-PURGE-COIL-OPEN': function (J) {
    ok(m(J, 'PURGE_V/2', 'V', 'KOER').value === 0, 'coil open: control reads 0 V');
    ok(m(J, 'PURGE_V/2', 'HZ', 'KOER').value === 0, 'coil open: 0 Hz');
    ok(m(J, 'PURGE_V/2', 'DUTY', 'KOER').value === 100, 'coil open: flat low reads 100 % (the trap)');
    ok(m(J, 'R:PURGE_V', 'R', 'key_off').value === 'OL', 'coil open: coil OL');
    ok(m(J, 'GND:EVP002', 'R', 'key_off').value === 'OL', 'coil open: wire not shorted');
    ok(near(m(J, 'PURGE_V/1', 'V', 'KOER').value, 13.81), 'coil open: feed still present');
  },
  'SIG-PURGE-CTRL-SHORT-GND': function (J) {
    J.command(0);
    ok(m(J, 'PURGE_V/2', 'DUTY', 'KOER').value === 100, 'short gnd: 100 % even at 0 % command');
    ok(m(J, 'PURGE_V/2', 'V', 'KOEO').value === 0, 'short gnd: 0 V key on');
    ok(typeof m(J, 'GND:EVP002', 'R', 'key_off').value === 'number', 'short gnd: low ohms to ground');
    ok(near(m(J, 'R:PURGE_V', 'R', 'key_off').value, 18.6), 'short gnd: coil good (18.6 ohm example part)');
    ok(m(J, 'VAC:PURGE', 'LOOK', 'KOER').judge === 'out', 'short gnd: vacuum at 0 % command');
  },
  'SIG-PURGE-STUCK-OPEN': function (J) {
    J.command(30);
    ok(near(m(J, 'PURGE_V/2', 'HZ', 'KOER').value, 16), 'stuck: signal still 16 Hz');
    ok(near(m(J, 'PURGE_V/2', 'DUTY', 'KOER').value, 30), 'stuck: duty follows command 30 %');
    J.command(60); ok(near(m(J, 'PURGE_V/2', 'DUTY', 'KOER').value, 60), 'stuck: duty follows command 60 %');
    J.command(0);
    ok(m(J, 'VAC:PURGE', 'LOOK', 'KOER').judge === 'out', 'stuck: vacuum present at 0 %');
    ok(m(J, 'PURGE_V/2', 'HZ', 'KOER').value === 0, 'stuck: 0 % command = no switching');
    J.command(30);
  },
  'SIG-GEN-L-OPEN': function (J, ecm) {
    ok(near(m(J, 'GEN/1', 'V', 'KOER').value, 5), 'L open: generator side steady 5 V');
    ok(m(J, 'GEN/1', 'HZ', 'KOER').value === 0, 'L open: 0 Hz at generator');
    ok(m(J, ecm, 'V', 'KOER').value === 0, 'L open: ECM side 0 V');
    ok(m(J, 'CONT:CHG002', 'R', 'key_off').value === 'OL', 'L open: wire OL');
    ok(m(J, 'BAT/POS', 'V', 'KOER').value === null, 'L open: default set point not invented (null)');
  },
  'SIG-GEN-NO-RESPONSE': function (J) {
    var b = m(J, 'BAT/POS', 'V', 'KOER'); ok(near(b.value, 12.4) && b.judge === 'out', 'gen dead: 12.4 V below CHG-1');
    ok(near(m(J, 'GEN/1', 'HZ', 'KOER').value, 128), 'gen dead: command 128 Hz present');
    var d = m(J, 'GEN/1', 'DUTY', 'KOER'); ok(near(d.value, 60) && d.judge === 'in', 'gen dead: duty 60 % in 5-95 %');
  },
  'SIG-INJ-CTRL-OPEN': function (J, ecm, v) {
    ok(near(m(J, v.inj + '/2', 'V', 'KOER').value, 13.81), 'inj open: control flat at battery voltage');
    ok(m(J, v.inj + '/2', 'HZ', 'KOER').value === 0, 'inj open: 0 Hz');
    var sc = m(J, v.inj + '/2', 'SCOPE', 'KOER'); ok(sc.wave && sc.wave.type === 'flat', 'inj open: scope flat');
    ok(m(J, 'CONT:' + v.circ, 'R', 'key_off').value === 'OL', 'inj open: wire OL');
    ok(near(m(J, 'R:' + v.inj, 'R', 'key_off').value, 14), 'inj open: winding good 14 ohm');
    if (ecm) ok(m(J, ecm, 'V', 'KOER').value === 0, 'inj open: ECM side 0 V');
  },
  'SIG-INJ-SHORTED-TURNS': function (J, ecm, v) {
    var sc = m(J, v.inj + '/2', 'SCOPE', 'KOER');
    ok(sc.wave && sc.wave.type === 'inj' && sc.wave.spike && sc.wave.spike.v < 30 && sc.judge === 'out', 'shorted turns: spike under 30 V');
    ok(near(sc.wave.pw_ms, 2.5), 'shorted turns: pulse width still 2.5 ms');
    var r = m(J, 'R:' + v.inj, 'R', 'key_off'); ok(r.value < 12 && r.judge === 'out', 'shorted turns: winding below 12 ohm');
  },
  'SIG-MAP-GND-HR': function (J) {
    var d = m(J, 'MAP/3~BAT/NEG', 'V', 'KOER'); ok(d.value > 0.6 && d.judge === 'out', 'MAP rtn: drop over 0.6 V');
    var r = m(J, 'MAP/2', 'V', 'KOEO'); ok(near(r.value, 4.98) && r.judge === 'in', 'MAP rtn: 5 V ref good');
    ok(m(J, 'MAP/1', 'V', 'KOER').value === null, 'MAP signal volts not invented');
  },
  'SIG-CKP-NO-SIGNAL': function (J) {
    ok(m(J, 'CKP/1', 'HZ', 'cranking').value === 0, 'CKP dead: 0 Hz cranking');
    ok(m(J, 'CKP/1', 'SCOPE', 'cranking').wave.type === 'flat', 'CKP dead: flat scope');
    ok(near(m(J, 'CKP/2', 'V', 'KOEO').value, 4.98), 'CKP dead: 5 V ref present');
    ok(m(J, 'CKP/3~BAT/NEG', 'V', 'KOEO').judge === 'in', 'CKP dead: return good');
    ok(m(J, 'CKP/1', 'HZ', 'KOER').available === false, 'CKP dead: engine does not run');
  },
  'SIG-CMP2-SIG-OPEN': function (J) {
    ok(m(J, 'CMP2/1', 'V', 'KOER').value === 0, 'CMP2 open: sensor side 0 V');
    ok(near(m(J, 'ECM-C/9', 'V', 'KOER').value, 5), 'CMP2 open: ECM side pulled high');
    ok(m(J, 'ECM-C/9', 'HZ', 'KOER').value === 0, 'CMP2 open: 0 Hz at ECM');
    ok(m(J, 'CMP1/1', 'HZ', 'KOER').value > 0, 'CMP2 open: bank 1 cam still switching');
    ok(m(J, 'CONT:IGN122', 'R', 'key_off').value === 'OL', 'CMP2 open: wire OL');
  },
  'SIG-CAN-TERM-OPEN': function (J) {
    ok(m(J, 'DLC/6~14', 'R', 'KOEO').available === false, 'CAN: refuses ohms with the battery connected');
    var a = m(J, 'DLC/6~14', 'R', 'batt_off'); ok(a.value === 120 && a.judge === 'out', 'CAN: 120 ohm at DLC');
    ok(m(J, 'DLC/6~14|ECM', 'R', 'batt_off').value === 'OL', 'CAN: OL with ECM unplugged');
    ok(m(J, 'DLC/6~14|GWM', 'R', 'batt_off').value === 120, 'CAN: unchanged with GWM unplugged');
    ok(m(J, 'R:GWM-TERM', 'R', 'batt_off').value === 'OL', 'CAN: GWM terminator open on the bench');
  }
};
// healthy values after the fix (the reference each student compares against)
var HEALTHY = {
  purge: function (J) { J.command(30); ok(near(m(J, 'PURGE_V/2', 'HZ', 'KOER').value, SP.purge_hz.value), 'healthy purge 16 Hz'); ok(near(m(J, 'PURGE_V/2', 'DUTY', 'KOER').value, 30), 'healthy purge 30 %'); ok(near(m(J, 'R:PURGE_V', 'R', 'key_off').value, 18.6), 'healthy purge coil 18.6'); var v = m(J, 'PURGE_V/2', 'V', 'KOER'); ok(near(v.value, 13.81 * 0.7, 0.02) && v.avgOfSwitching, 'healthy purge DC average = 70 % of 13.81 V'); J.command(0); ok(m(J, 'VAC:PURGE', 'LOOK', 'KOER').judge === 'in', 'healthy purge sealed at 0 %'); J.command(30); },
  gen: function (J) { var h = m(J, 'GEN/1', 'HZ', 'KOER'); ok(near(h.value, 128) && h.judge === 'in', 'healthy L 128 Hz'); ok(near(m(J, 'GEN/1', 'DUTY', 'KOER').value, 60), 'healthy L 60 %'); var sc = m(J, 'GEN/1', 'SCOPE', 'KOER'); ok(sc.wave.hi === 5 && sc.wave.lo === 0, 'healthy L 0-5 V'); var b = m(J, 'BAT/POS', 'V', 'KOER'); ok(near(b.value, 13.81) && b.judge === 'in', 'healthy charging 13.81 V in CHG-1'); },
  inj: function (J, v) { var rpm = SP.idle_rpm[J.engine]; var h = m(J, v.inj + '/2', 'HZ', 'KOER'); ok(near(h.value, Math.round(rpm / 120 * 100) / 100), 'healthy inj Hz = rpm/120 (' + J.engine + ')'); var sc = m(J, v.inj + '/2', 'SCOPE', 'KOER'); ok(sc.wave.type === 'inj' && sc.wave.spike.v >= 30 && near(sc.wave.pw_ms, 2.5), 'healthy inj spike >= 30 V, 2.5 ms'); var d = m(J, v.inj + '/2', 'DUTY', 'KOER'); ok(d.spec && d.spec.judge === 'in', 'healthy inj pulse width in 1.5-3.5 ms'); ok(near(m(J, 'R:' + v.inj, 'R', 'key_off').value, 14), 'healthy inj 14 ohm'); },
  map: function (J) { var d = m(J, 'MAP/3~BAT/NEG', 'V', 'KOER'); ok(near(d.value, 0.02) && d.judge === 'in', 'healthy MAP return drop'); var p = J.scan('KOER').pids[0]; ok(p.value === 33, 'healthy MAP 33 kPa (AIR-3 midpoint)'); },
  hall: function (J) { var rpm = SP.idle_rpm[J.engine]; var h = m(J, 'CKP/1', 'HZ', 'KOER'); ok(near(h.value, 58 * rpm / 60, 0.06), 'healthy CKP 58 x rpm/60 at idle (' + J.engine + ')'); ok(m(J, 'CKP/1', 'SCOPE', 'KOER').wave.type === '60-2', 'healthy CKP 60-2 pattern'); ok(near(m(J, 'CMP1/1', 'HZ', 'KOER').value, Math.round(rpm / 30 * 100) / 100), 'healthy CMP 4x = rpm/30'); ok(m(J, 'CKP/1', 'HZ', 'cranking').value > 0, 'healthy CKP switches while cranking'); },
  can: function (J) { var a = m(J, 'DLC/6~14', 'R', 'batt_off'); ok(a.value === 60 && a.judge === 'in', 'healthy CAN 60 ohm'); ok(m(J, 'DLC/6~14|GWM', 'R', 'batt_off').value === 120, 'healthy CAN 120 with GWM out'); ok(m(J, 'R:GWM-TERM', 'R', 'batt_off').value === 120, 'healthy GWM terminator 120'); }
};

var count = 0, perEngine = {};
CFGS.forEach(function (cfg) {
  S.faultsFor(cfg).forEach(function (f) {
    count++;
    var J = S.newJob(cfg, f.id, 7), info = J.info(), rv = J.reveal(), tpl = f.template;
    perEngine[J.engine] = perEngine[J.engine] || {}; perEngine[J.engine][tpl] = 1;
    var vars = (rv.id.split(':')[1]) ? { inj: rv.id.split(':')[1] } : {};
    if (vars.inj) { var circ = CAR.connectors.filter(function (c) { return c.id === vars.inj; })[0].pins['2'].circuits[0]; vars.circ = circ; }
    var ecm = info.points.filter(function (p) { return /^ECM-/.test(p.id); }).map(function (p) { return p.id; })[0];
    // scan codes + titles
    var sc = J.scan('KOER');
    ok(sc.codes.length === rv.codes.length && sc.codes.length > 0, cfg + ' ' + f.id + ': codes');
    sc.codes.forEach(function (c) { ok(OBD[c.code] && c.title === OBD[c.code], cfg + ' ' + f.id + ': ' + c.code + ' title equals OBDex'); });
    // every solution step is measurable with at least one of its tools
    rv.solution.forEach(function (st) {
      if (st.pt === 'SCAN') return;
      var got = (st.tools || ['V']).some(function (t) { return J.measure(st.pt, t, st.cond).available; });
      ok(got, cfg + ' ' + f.id + ': step ' + st.pt + ' ' + st.cond + ' measurable');
      ok(info.points.some(function (p) { return p.id === st.pt; }), cfg + ' ' + f.id + ': step ' + st.pt + ' is in the point list');
    });
    // the fault's own readings
    EXPECT[tpl](J, ecm, vars);
    // wrong repairs never clear it
    info.repairs.forEach(function (r) {
      var isFix = rv.fix.some(function (x) { return x.action === r.action && x.target === r.target; });
      if (isFix) return;
      var W = S.newJob(cfg, f.id, 7), res = W.repair(r.action, r.target);
      ok(!res.correct && !W.fixed(), cfg + ' ' + f.id + ': wrong repair ' + r.action + ' ' + r.target + ' does not clear');
      ok(W.scan('KOER').codes.length > 0, cfg + ' ' + f.id + ': codes stay after wrong repair ' + r.target);
    });
    // the fix list is offered and it clears the job
    rv.fix.forEach(function (x) { ok(info.repairs.some(function (r) { return r.action === x.action && r.target === x.target; }), cfg + ' ' + f.id + ': fix ' + x.target + ' is on the repair list'); });
    rv.fix.forEach(function (x) { J.repair(x.action, x.target); });
    ok(J.fixed(), cfg + ' ' + f.id + ': fix clears the fault');
    ok(J.scan('KOER').codes.length > 0 && /history/.test(J.scan('KOER').codes[0].status), cfg + ' ' + f.id + ': codes stay as history until cleared');
    J.clearCodes(); ok(J.scan('KOER').codes.length === 0, cfg + ' ' + f.id + ': codes clear after the fix');
    var model = DATA.faults.filter(function (x) { return x.id === tpl; })[0].model;
    HEALTHY[model](J, vars);
    // a solved job with the full path scores well
    var P = S.newJob(cfg, f.id, 7);
    P.scan('KOER'); rv.solution.forEach(function (st) { if (st.pt !== 'SCAN') (st.tools || ['V']).forEach(function (t) { P.measure(st.pt, t, st.cond); }); });
    rv.fix.forEach(function (x) { P.repair(x.action, x.target); });
    var s = P.score(); ok(s.fixed && s.coverage === 1 && s.points >= 85, cfg + ' ' + f.id + ': full path scores >= 85 (got ' + s.points + ')');
    var U = S.newJob(cfg, f.id, 7); ok(U.score().points === 0, cfg + ' ' + f.id + ': unsolved scores 0');
  });
});
ok(count > 250, 'instances: ' + count);

// ---------------------------------------------------------------- config rules
['GDP-V8G-RWD-AT', 'GDP-V8G-4WD-MT'].forEach(function (c) { ok(!S.faultsFor(c).some(function (f) { return /^SIG-INJ-/.test(f.id); }), c + ': no PFI injector jobs on the GDI V8'); });
S.configs().filter(function (c) { return /I4P/.test(c); }).forEach(function (c) { ok(!S.faultsFor(c).some(function (f) { return f.id === 'SIG-CMP2-SIG-OPEN'; }), c + ': no bank 2 cam job on the I4'); ok(S.faultsFor(c).filter(function (f) { return f.template === 'SIG-INJ-CTRL-OPEN'; }).length === 4, c + ': 4 injectors on the I4'); });
S.configs().filter(function (c) { return /V6D/.test(c); }).forEach(function (c) { ok(S.faultsFor(c).filter(function (f) { return f.template === 'SIG-INJ-CTRL-OPEN'; }).length === 6, c + ': 6 PFI injectors on the V6'); ok(S.faultsFor(c).some(function (f) { return f.id === 'SIG-CMP2-SIG-OPEN'; }), c + ': bank 2 cam job on the V6'); });
ok(!S.newJob('GDP-I4P-FWD-AT', 'SIG-CKP-NO-SIGNAL', 1).info().points.some(function (p) { return p.id === 'CMP2/1'; }), 'I4 hall job has no CMP2 point');
ok(S.newJob('GDP-V8G-RWD-AT', 'SIG-CKP-NO-SIGNAL', 1).info().points.some(function (p) { return p.id === 'CMP2/1'; }), 'V8 hall job has a CMP2 point');
function code(fn) { try { fn(); return null; } catch (e) { return e.code; } }
ok(code(function () { S.newJob('GDP-HEV-FWD-eCVT', 'random', 1); }) === 'FUTURE_CONFIG', 'HEV refused');
ok(code(function () { S.newJob('GDP-V8G-RWD-AT', 'SIG-INJ-CTRL-OPEN:INJ1', 1); }) === 'NOT_APPLICABLE', 'INJ1 on V8G refused');
ok(code(function () { S.newJob('GDP-I4P-FWD-AT', 'SIG-CMP2-SIG-OPEN', 1); }) === 'NOT_APPLICABLE', 'CMP2 on I4 refused');
ok(code(function () { S.newJob('NOPE', 'random', 1); }) === 'UNKNOWN_CONFIG', 'unknown config refused');
ok(code(function () { S.newJob('GDP-I4P-FWD-AT', 'SIG-NOPE', 1); }) === 'UNKNOWN_FAULT', 'unknown fault refused');
// determinism + level pick
ok(S.newJob('GDP-V6D-AWD-AT', 'random', 42).id === S.newJob('GDP-V6D-AWD-AT', 'random', 42).id, 'same seed, same job');
['apprentice', 'tech', 'master'].forEach(function (l) { for (var i = 1; i < 30; i++) { var J = S.newJob('GDP-V6D-AWD-AT', 'random', i, { level: l }); ok(J.reveal().level === l, 'level pick ' + l); } });
// measurement rules
var J0 = S.newJob('GDP-I4P-FWD-AT', 'SIG-PURGE-COIL-OPEN', 1);
ok(J0.measure('R:PURGE_V', 'R', 'KOER').available === false, 'ohms refused on a live circuit');
ok(J0.measure('PURGE_V/2', 'R', 'KOER').available === false, 'ohms refused on a pin');
ok(J0.measure('R:PURGE_V', 'V', 'key_off').available === false, 'volts refused on an ohms test');
ok(J0.measure('NOPE', 'V', 'KOER').available === false, 'unknown point refused');
ok(J0.measure('PURGE_V/2', 'V', 'nope').available === false, 'unknown condition refused');

// ---------------------------------------------------------------- sources: every ref resolves to a URL
var EV = {}; CAR.expected_values.forEach(function (e) { EV[e.id] = e; });
var CS = {}; CAR.sources.forEach(function (s) { CS[s.id] = s; });
function refOk(r) { return !r || (DATA.sources[r] && /^https?:/.test(DATA.sources[r].url)) || (EV[r] && (EV[r].source_urls || []).length) || (CS[r] && /^https?:/.test(CS[r].url)); }
Object.keys(SP).forEach(function (k) { ok(refOk(SP[k].ref), 'spec ' + k + ' ref ' + SP[k].ref + ' resolves'); ok(SP[k].basis, 'spec ' + k + ' has a basis'); });
var engSrc = fs.readFileSync(path.join(ROOT, 'vehicle/engine/gdp-signal-engine.js'), 'utf8');
(engSrc.match(/ref: '([A-Z0-9-]+)'/g) || []).forEach(function (x) { var r = x.replace(/ref: '|'/g, ''); ok(refOk(r), 'engine ref ' + r + ' resolves'); });
Object.keys(DATA.sources).forEach(function (k) { ok(/^https?:\/\//.test(DATA.sources[k].url) && DATA.sources[k].retrieved, 'source ' + k + ' has url + date'); });
Object.keys(DATA.dtc_titles).forEach(function (k) { ok(OBD[k] === DATA.dtc_titles[k], 'dtc title ' + k + ' equals OBDex'); });
// no real tool brand names in teaching text
var BRANDS = /\b(fluke|snap-?on|pico|autel|topdon|thinkcar|launch|otc|matco|mac tools|hella|bosch scope)\b/i;
DATA.faults.forEach(function (f) { ok(!BRANDS.test(f.lesson + f.complaint + f.name), f.id + ': no tool brand names'); });
// served copies are identical
['gdp-signal-engine.js'].forEach(function (n) { ok(fs.readFileSync(path.join(ROOT, 'vehicle/engine', n), 'utf8') === fs.readFileSync(path.join(ROOT, 'public/sim-preview', n), 'utf8'), 'served copy ' + n + ' equals source'); });
ok(fs.readFileSync(path.join(ROOT, 'vehicle/engine/signal-jobs.json'), 'utf8') === fs.readFileSync(path.join(ROOT, 'public/sim-preview/data/engine/signal-jobs.json'), 'utf8'), 'served copy signal-jobs.json equals source');

console.log('signal engine: ' + count + ' job instances on ' + CFGS.length + ' configs; templates per engine: ' + JSON.stringify(Object.keys(perEngine).reduce(function (o, k) { o[k] = Object.keys(perEngine[k]).length; return o; }, {})));
fails.forEach(function (f) { console.log('FAIL ' + f); });
console.log((fail ? 'FAILED ' : 'PASS ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
