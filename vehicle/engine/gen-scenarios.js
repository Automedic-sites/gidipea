#!/usr/bin/env node
// Scenario generator: expands the fault library + fault templates across every v1 config,
// builds each scenario, and keeps only the ones that pass the realism checks in validateScenario().
//   node vehicle/engine/gen-scenarios.js            -> writes vehicle/engine/scenario-catalog.json and prints the count
//   node vehicle/engine/gen-scenarios.js --quiet
'use strict';
const path = require('path'), fs = require('fs');
const G = require('./gdp-fault-engine.js');
const ROOT = path.resolve(__dirname, '..', '..');

function scanAbnormal(scan) {
  if (!scan.tool_powered) return true;
  return scan.modules.some((m) => !m.responds || m.dtcs.length);
}

// Returns a list of problems (empty = the scenario is realistic and complete).
function validateScenario(E, configId, faultId, params, seed) {
  const problems = [];
  let s;
  try { s = E.newScenario(configId, faultId, seed || 1, { params }); } catch (e) { return ['build: ' + e.message]; }
  const f = s.fault, codes = Object.keys(s.codes);
  // 1. codes
  let expected = [];
  if (f.source === 'library') {
    (f.dtcs || []).forEach((d) => {
      if (d.set !== 'required') return;
      if (d.if && !G._internals.presentIf(d.if, s.cm.cfg)) return;
      if (d.if_param && !Object.keys(d.if_param).every((k) => s.params[k] === d.if_param[k])) return;
      expected.push(d.code);
    });
  } else {
    expected = (f.expect_required || []).filter((c) => c !== '@derived');
    if ((f.expect_required || []).indexOf('@derived') >= 0 && !s.requiredCodes().length) problems.push('expected derived codes, none set');
  }
  expected.forEach((c) => { if (codes.indexOf(c) < 0) problems.push('missing required code ' + c); });
  codes.forEach((c) => { if (!E.dtc[c]) problems.push('code not in DTC data ' + c); });
  // 2. something observable
  const sym = s.symptoms();
  if (!codes.length && !sym.symptoms.length) problems.push('fault is invisible (no codes, no symptoms)');
  // 3. solution path: abnormal steps read abnormal, rule-out steps read healthy, no TBD reads
  const pathSteps = s.solutionPath();
  if (!pathSteps.length) problems.push('no solution path');
  let abnormal = 0;
  pathSteps.forEach((st) => {
    if (st.tp === 'SCAN') {
      const ab = scanAbnormal(s.scanCodes());
      if (st.expect === 'abnormal' && !ab) problems.push('SCAN expected abnormal but reads healthy');
      if (ab) abnormal++;
      return;
    }
    let r, h;
    try { r = s.reading(st.tp, st.condition, { unplug: st.unplug, command: st.command }, 'v'); h = s.healthyReading(st.tp, st.condition, { unplug: st.unplug, command: st.command }); }
    catch (e) { problems.push('step ' + st.tp + ': ' + e.message); return; }
    if (r.basis === 'TBD-unsourced' || h.basis === 'TBD-unsourced') problems.push('step ' + st.tp + ' reads a TBD-unsourced value');
    if (r.available === false || h.available === false) problems.push('step ' + st.tp + '@' + r.condition + ' not measurable: ' + (r.note || h.note));
    if (h.judgement === 'out_of_spec') problems.push('healthy car out of spec at ' + st.tp);
    const d = E.differs(r, h);
    if (st.expect === 'abnormal' && !d) problems.push('step ' + st.tp + '@' + r.condition + ' should read abnormal: got ' + r.display + ', healthy ' + h.display);
    if (st.expect === 'normal' && d) problems.push('rule-out step ' + st.tp + '@' + r.condition + ' should read normal: got ' + r.display + ', healthy ' + h.display);
    if (d) abnormal++;
  });
  if (!abnormal) problems.push('no step of the solution path reads abnormal');
  // 4. the documented repair fixes it
  const fix = s.fixList()[0];
  if (!fix) problems.push('no repair defined');
  else {
    const rep = s.repair(fix);
    if (!rep.fixed) problems.push('repair ' + fix.action + ' ' + fix.target + ' not accepted');
    else {
      pathSteps.forEach((st) => {
        if (st.tp === 'SCAN') return;
        const r = s.reading(st.tp, st.condition, { unplug: st.unplug, command: st.command }, 'after');
        const h = s.healthyReading(st.tp, st.condition, { unplug: st.unplug, command: st.command });
        if (E.differs(r, h)) problems.push('after repair ' + st.tp + ' still abnormal');
      });
      s.clearCodes(); s.drive(2);
      if (Object.keys(s.codes).length) problems.push('codes return after repair: ' + Object.keys(s.codes).join(' '));
    }
  }
  return problems;
}

function buildCatalog(E) {
  const rows = E.catalog(), kept = [], failed = [];
  rows.forEach((row) => {
    const p = validateScenario(E, row.config, row.fault, row.params, 1);
    if (p.length) failed.push(Object.assign({}, row, { problems: p })); else kept.push(row);
  });
  const by = (k) => kept.reduce((a, r) => { const key = r[k] || r.fault; a[key] = (a[key] || 0) + 1; return a; }, {});
  const uniq = new Set(kept.map((r) => r.fault + JSON.stringify(r.params)));
  return { kept, failed, summary: {
    generated: new Date().toISOString().slice(0, 10), engine: G.VERSION,
    candidates: rows.length, passing: kept.length, failing: failed.length,
    unique_fault_instances: uniq.size,
    library_scenarios: kept.filter((r) => r.source === 'library').length,
    template_scenarios: kept.filter((r) => r.source === 'template').length,
    by_template: by('template'), by_config: by('config'),
    note: 'A scenario = one v1 config x one fault instance x one parameter variant. Seeds only change meter noise and which "possible" codes appear, so they are not counted.'
  } };
}

if (require.main === module) {
  const E = G.loadNode(ROOT);
  console.time('catalog');
  const c = buildCatalog(E);
  console.timeEnd('catalog');
  fs.writeFileSync(path.join(__dirname, 'scenario-catalog.json'), JSON.stringify({ summary: c.summary, failed: c.failed, scenarios: c.kept.map((r) => [r.config, r.fault, r.params]) }));
  console.log(JSON.stringify(c.summary, null, 1));
  if (c.failed.length && process.argv.indexOf('--quiet') < 0) c.failed.slice(0, 40).forEach((f) => console.log('FAIL', f.config, f.fault, JSON.stringify(f.params), f.problems.join(' ; ')));
}
module.exports = { validateScenario, buildCatalog, scanAbnormal };
