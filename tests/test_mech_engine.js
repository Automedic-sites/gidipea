/* Gidipea: node tests for the Mech Engine (MECH-TESTS-01, 2026-12-07, branch role/mechtests).
   Run: node tests/test_mech_engine.js   (from the source root; a few seconds)
   Checks, for every v1 config x every mech fault instance that applies:
     - the job builds; every listed test runs without throwing;
     - solvable: the key tests show the fault ('out'), following them scores 100, the right repair is on the list,
       it clears the fault, and the verify tests all come back healthy;
     - every wrong repair on the list leaves the fault in place (comeback) and the key evidence still shows it;
     - no two faults on one build give identical results on every test but need different repairs (diagnosable);
   plus sourcing (every number has a cited source with a URL, a design / generated label, or says 'per service info'),
   no real tool brand names in player-facing text, config rules (I4 / V6 / V8, CV axles, mounts), determinism. */
'use strict';
var path = require('path'), fs = require('fs');
var ROOT = path.join(__dirname, '..');
var ME = require(path.join(ROOT, 'vehicle/engine/gdp-mech-engine.js'));
var E = ME.loadNode(ROOT);
var DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'vehicle/engine/mech-jobs.json'), 'utf8'));
var CAR = JSON.parse(fs.readFileSync(path.join(ROOT, 'vehicle/gidipea-car.json'), 'utf8'));
var EV = {}; CAR.expected_values.forEach(function (e) { EV[e.id] = e; });
var pass = 0, fail = 0, fails = [];
function ok(c, m) { if (c) pass++; else { fail++; if (fails.length < 60) fails.push(m); } }

var GRIPS = { '126': 1, '39': 1, '126b': 1 };
var BRANDS = /\b(snap-?on|matco|mac tools|fluke|stant|autel|topdon|thinkcar|launch x431|lisle|otc|power ?probe|mityvac|bosch|klein|milwaukee|redline|smoke ?pro|uview|craftsman|harbor freight|cps products)\b/i;
var NUM_UNIT = /\d[\d,.]*\s?(V AC|V|psi|%|A|rpm|ft-lb|Nm|kPa|bar|°F|°C|mm|in)\b/;

// a result is sourced if it carries a ref that resolves to a URL; numbers in its text then come from that ref (or are labelled)
function checkSourcing(r, where) {
  var txt = [r.text, r.spec, r.setup, r.title].filter(Boolean).join(' ');
  if (r.value != null && typeof r.value === 'number') {
    ok(['sourced', 'design', 'generated'].indexOf(r.basis) >= 0, where + ': numeric value without a basis label (' + r.id + ')');
    ok(!!r.refUrl, where + ': numeric value without a source URL (' + r.id + ')');
    ok(!!r.unit, where + ': numeric value without a unit (' + r.id + ')');
  }
  if (NUM_UNIT.test(txt)) ok(!!r.refUrl || /service info/i.test(txt), where + ': number with a unit and no source / service-info note: ' + txt.slice(0, 120));
  ok(!BRANDS.test(txt), where + ': real brand name in result text: ' + txt.slice(0, 120));
}

function runKey(j, k) {
  k = k.split('|')[0]; var p = k.split(':'), i = j.info();
  if (/^find:/.test(k)) {
    if (i.family === 'smoke') { var test = Object.keys(i.spots).filter(function (t) { return i.spots[t].some(function (s) { return s.id === p[1]; }); })[0]; j.run(test); return j.run('find', { test: test, spot: p[1] }); }
    j.run('cool:pressurize'); j.run('cool:inspect'); return j.run('find', { test: 'cool:inspect', spot: p[1] });
  }
  if (/^ld:\d+:/.test(k)) { j.run('ld', { cyl: +p[1] }); return j.run('ld', { listen: p[2] }); }
  if (/^ld:\d+$/.test(k)) return j.run('ld', { cyl: +p[1] });
  if (/^play:/.test(k)) { var g = GRIPS[p[1]] ? p[1] : null; var w = p[3] || (g ? 'tire' : { link: 'link', cv: 'outer_cv', belt: 'tensioner', pulley: 'idler' }[p[1]]); return j.run('play:' + (g ? 'wheel' : p[1]), { corner: p[2], watch: w, grip: g }); }
  return j.run(k);
}
// every test with every argument: the full fingerprint of a job, also used for the sourcing check
function everything(j, cb) {
  var i = j.info(), out = [];
  function rec(r) { cb && cb(r); out.push([r.id, r.judge, r.text, r.value, r.color, (r.smokeAt || []).join(), (r.dripAt || []).join(), r.moves, r.drop, (r.codes || []).map(function (c) { return c.code; }).join()].join('|')); }
  i.tests.forEach(function (t) {
    if (t.id === 'ld') { for (var n = 1; n <= i.cyls; n++) { rec(j.run('ld', { cyl: n })); ['radiator', 'exhaust', 'intake', 'oilfill', 'plug'].forEach(function (w) { rec(j.run('ld', { listen: w })); }); } return; }
    if (/^play:/.test(t.id)) { var ch = i.checks[t.id]; (ch.corners ? ['LF', 'RF'] : ['-']).forEach(function (c) { (ch.grips || [null]).forEach(function (g) { ch.watch.forEach(function (w) { rec(j.run(t.id, { corner: c, grip: g, watch: w })); }); }); }); return; }
    if (t.id === 'cool:inspect') j.run('cool:pressurize');
    rec(j.run(t.id));
    if (i.spots[t.id]) i.spots[t.id].forEach(function (s) { rec(j.run('find', { test: t.id, spot: s.id })); });
  });
  return out.join('\n');
}

// ---------------------------------------------------------------- data + sources
Object.keys(DATA.sources).forEach(function (k) { var s = DATA.sources[k]; ok(/^https?:\/\//.test(s.url) && s.title && s.retrieved, 'source ' + k + ' needs title, url, retrieved'); });
Object.keys(DATA.specs).forEach(function (k) {
  var s = DATA.specs[k];
  ok(['sourced', 'design'].indexOf(s.basis) >= 0, 'spec ' + k + ' basis'); ok(!!s.unit, 'spec ' + k + ' unit');
  ok(!!(DATA.sources[s.ref] || EV[s.ref]), 'spec ' + k + ' ref ' + s.ref + ' resolves'); ok(!!E.refUrl(s.ref), 'spec ' + k + ' ref has a URL');
});
// sourced car-data specs match the car's expected values
ok(DATA.specs.bat_rest_full.value === EV['BAT-1'].nominal, 'bat_rest_full = BAT-1');
ok(DATA.specs.bat_rest_75.value === EV['BAT-2'].points['75%'], 'bat_rest_75 = BAT-2 75 %');
ok(JSON.stringify(DATA.specs.chg_band.band) === JSON.stringify(EV['CHG-1'].healthy), 'chg_band = CHG-1 healthy');
ok(DATA.specs.evap_smoke_p.value === EV['EVAP-3'].nominal, 'evap_smoke_p = EVAP-3');
['chg_idle_ok', 'chg_load_ok'].forEach(function (k) { var v = DATA.specs[k].value, b = DATA.specs.chg_band.band; ok(v >= b[0] && v <= b[1], k + ' inside the CHG-1 band'); });
// tool names: invented Gidipea names only
Object.keys(DATA.tools).forEach(function (k) { var t = DATA.tools[k]; ok(/Gidipea/.test(t.name), 'tool ' + k + ' is a Gidipea name'); ok(!BRANDS.test(t.name + ' ' + t.what + ' ' + t.kind), 'tool ' + k + ' no real brand'); });
// player-facing fault text: no brands, no unsourced numbers with units
DATA.faults.forEach(function (f) {
  var t = [f.name, f.complaint, f.symptom, f.lesson].join(' ');
  ok(!BRANDS.test(t), f.id + ': real brand in fault text');
  ok(!NUM_UNIT.test(t), f.id + ': number with a unit in fault text (must come from a sourced reading instead): ' + t.slice(0, 80));
  ok(!!(f.codes || f.codes_by_banks || ['cool', 'play'].indexOf(f.family) >= 0 || f.cyl), f.id + ': codes or a no-code family');
  (f.codes || []).concat(f.codes_by_banks ? [].concat.apply([], Object.keys(f.codes_by_banks).map(function (b) { return f.codes_by_banks[b]; })) : []).forEach(function (c) { ok(!!DATA.dtc_titles[c], f.id + ': code ' + c + ' has a title'); });
});
ok(DATA.faults.length === 31, '31 fault templates, got ' + DATA.faults.length);
var fams = {}; DATA.faults.forEach(function (f) { fams[f.family] = (fams[f.family] || 0) + 1; });
['smoke', 'cool', 'block', 'chg', 'play'].forEach(function (k) { ok(fams[k] >= 3, 'family ' + k + ' has at least 3 faults'); });

// ---------------------------------------------------------------- every config x every fault
var CFGS = E.configs();
ok(CFGS.length === 18, 'expected 18 v1 configs, got ' + CFGS.length);
var total = 0, templatesSeen = {};
CFGS.forEach(function (cfg) {
  var C = E.cfgInfo(cfg), list = E.faultsFor(cfg), prints = {};
  // config rules
  var ids = list.map(function (f) { return f.template; });
  ok((ids.indexOf('SMK-EXH-B2') >= 0) === (C.banks === 2), cfg + ': bank 2 exhaust fault only on V engines');
  ok((ids.indexOf('SMK-INTAKE-B2') >= 0) === (C.banks === 2), cfg + ': bank 2 intake fault only on V engines');
  ok((ids.indexOf('PLY-CV') >= 0) === C.cv, cfg + ': CV fault only where front axles drive (not RWD)');
  ok(list.filter(function (f) { return f.template === 'BLK-VALVE'; }).length === C.cyls, cfg + ': one burnt-valve job per cylinder');
  ok(list.filter(function (f) { return f.template === 'PLY-MOUNT'; }).length === E.mounts(C).length, cfg + ': one mount job per mount');
  list.forEach(function (f) {
    total++; templatesSeen[f.template] = 1;
    var j, where = cfg + ' ' + f.id;
    try { j = E.newJob(cfg, f.id, 11); } catch (e) { ok(false, where + ': newJob threw ' + e.message); return; }
    var i = j.info(), rv = j.reveal();
    ok(i.tests.length >= 3, where + ': at least 3 tests');
    ok(i.tools.length >= 1 && i.tools.every(function (t) { return /Gidipea/.test(t.name); }), where + ': tools are Gidipea tools');
    ok(!!i.complaint && !!i.symptom, where + ': complaint + symptom');
    i.tests.forEach(function (t) { ok(!BRANDS.test(t.label + ' ' + t.sub), where + ': brand in test label'); if (NUM_UNIT.test(t.sub)) ok(t.tool === 'meter' || t.tool === 'clamp' || t.tool === 'smoke', where + ': number in a test label outside the sourced charging / smoke tests: ' + t.sub); });
    // the fingerprint (and the sourcing check on every single result)
    var print;
    try { print = everything(j, function (r) { checkSourcing(r, where); }); } catch (e) { ok(false, where + ': a test threw ' + e.message); return; }
    ok(!j.fixed(), where + ': running tests does not fix anything');
    (prints[print] = prints[print] || []).push(rv.fix);
    // solvable: key steps show it, and following them scores 100
    var J = E.newJob(cfg, f.id, 11), judges = rv.keys.map(function (k) { return runKey(J, k).judge; });
    ok(judges.indexOf('out') >= 0, where + ': key steps show the fault');
    ok(J.score().points === 100, where + ': following the key steps scores 100 (got ' + J.score().points + ')');
    ok(i.repairs.some(function (r) { return r.id === rv.fix; }), where + ': the fix ' + rv.fix + ' is on the repair list');
    ok(i.repairs.length >= 4, where + ': at least 4 repair choices');
    var rr = J.repair(rv.fix); ok(rr.correct && J.fixed(), where + ': the right repair fixes it');
    var ver = J.verify();
    ok(ver.length > 0, where + ': verify re-runs at least one test');
    ok(ver.every(function (r) { return r.judge !== 'out'; }), where + ': verify healthy after the fix: ' + ver.filter(function (r) { return r.judge === 'out'; }).map(function (r) { return r.id; }).join());
    ok(J.codes().length === 0, where + ': codes clear after the fix');
    // wrong repairs never clear it
    i.repairs.forEach(function (r) {
      if (r.id === rv.fix) return;
      var W = E.newJob(cfg, f.id, 11), x = W.repair(r.id);
      ok(!x.correct && !W.fixed(), where + ': wrong repair ' + r.id + ' must not clear it');
      ok(rv.keys.map(function (k) { return runKey(W, k).judge; }).indexOf('out') >= 0, where + ': after wrong repair ' + r.id + ' the evidence is still there');
      ok(W.score().wrongRepairs === 1 && W.score().points <= 75, where + ': a comeback costs points');
    });
    // determinism
    ok(everything(E.newJob(cfg, f.id, 11)) === print, where + ': same seed, same results');
  });
  Object.keys(prints).forEach(function (p) {
    var fx = {}; prints[p].forEach(function (x) { fx[x] = 1; });
    ok(Object.keys(fx).length === 1, cfg + ': two faults look identical on every test but need different repairs: ' + Object.keys(fx).join(', '));
  });
});
ok(Object.keys(templatesSeen).length === DATA.faults.length, 'every template appears on at least one build');

// ---------------------------------------------------------------- spot-check readings (what the lessons teach)
function job(cfg, id) { return E.newJob(cfg, id, 5); }
var j = job('GDP-I4P-FWD-AT', 'CHG-BPLUS');
ok(j.run('chg:vd_pos').judge === 'out' && j.run('chg:vd_gnd').judge === 'in', 'B+ cable: positive side drop over 0.5 V, ground side OK');
j = job('GDP-I4P-FWD-AT', 'CHG-DIODE'); ok(j.run('chg:ripple').value > DATA.specs.ripple_max.max, 'diode: ripple over 0.5 V AC');
j = job('GDP-I4P-FWD-AT', 'CHG-REG'); ok(j.run('chg:idle').value > DATA.specs.chg_band.band[1], 'regulator: idle over the band');
j = job('GDP-V6D-FWD-AT', 'BLK-HG:3'); ok(j.run('block:sniff').color === 'yellow', 'head gasket: block test yellow'); j.run('ld', { cyl: 3 }); ok(j.run('ld', { listen: 'radiator' }).judge === 'out', 'head gasket: bubbles at the radiator');
j = job('GDP-V6D-FWD-AT', 'BLK-HG-PAIR:1-3'); ok(j.run('block:sniff').color === 'blue', 'gasket between cylinders: block test blue'); j.run('ld', { cyl: 1 }); ok(/cylinder 3/.test(j.run('ld', { listen: 'plug' }).text), 'gasket between 1 and 3: air out of 3');
j = job('GDP-I4P-FWD-AT', 'PLY-BRG:LF'); ok(j.run('play:wheel', { corner: 'LF', grip: '126', watch: 'tire' }).judge === 'out' && j.run('play:wheel', { corner: 'LF', grip: '126b', watch: 'tire' }).judge === 'in', 'bearing: play at 12-6 goes away with the brake held');
j = job('GDP-I4P-FWD-AT', 'PLY-BJ:LF'); ok(j.run('play:wheel', { corner: 'LF', grip: '126b', watch: 'tire' }).judge === 'out', 'ball joint: play stays with the brake held');
ok(j.run('play:wheel', { corner: 'RF', grip: '126', watch: 'tire' }).judge === 'in', 'ball joint LF: the RF corner is tight');
j = job('GDP-I4P-FWD-AT', 'COOL-CAP'); ok(j.run('cool:pressurize').drop === 'hold' && j.run('cool:cap').capBad, 'cap: system holds, cap fails');
j = job('GDP-I4P-FWD-AT', 'COOL-UPPER'); ok(j.run('cool:inspect').judge === 'info', 'inspect before pressurising asks you to pressurise first');
var leak = j.run('ld', { cyl: 1 }); ok(leak.id === 'ld' || leak.id === 'ld:1', 'ld on a cool job answers');
var rf = false; try { E.newJob('GDP-V8G-RWD-AT', 'PLY-CV:LF', 1); } catch (e) { rf = true; } ok(rf, 'CV job refused on RWD');
rf = false; try { E.newJob('GDP-I4P-FWD-AT', 'SMK-EXH-B2', 1); } catch (e) { rf = true; } ok(rf, 'bank 2 job refused on I4');

console.log('mech engine: ' + total + ' job instances over ' + CFGS.length + ' configs');
if (fails.length) console.log('FAILS:\n  ' + fails.join('\n  '));
console.log('test_mech_engine: ' + pass + '/' + (pass + fail) + ' passed');
process.exit(fail ? 1 : 0);
