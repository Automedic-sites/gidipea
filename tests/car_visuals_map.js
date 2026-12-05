/* Gidipea VIS-02 mapping report (2026-12-05). Usage: node tests/car_visuals_map.js
   For every unique scenario in vehicle/engine/scenario-catalog.json, asks public/sim-preview/car-visuals.js what the car stage
   shows (lamps dark, dash lamps, corrosion, fans, rough idle) and prints, per fault template, how many instances have a visible
   symptom and an example of one that has none. Read-only: it changes nothing. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require(path.join(ROOT, 'vehicle/engine/gdp-fault-engine.js')).loadNode(ROOT);
const V = require(path.join(ROOT, 'public/sim-preview/car-visuals.js'));
const cat = require(path.join(ROOT, 'vehicle/engine/scenario-catalog.json')).scenarios;
const byT = {}, seen = {};
for (const [cfg, fid, p] of cat) {
  const key = cfg + '|' + fid; if (seen[key]) continue; seen[key] = 1;
  let s; try { s = E.newScenario(cfg, fid, 1, { params: p }); } catch (e) { continue; }
  const d = V.visibleDiff(V.look(s)), t = fid.split(':')[0], o = byT[t] || (byT[t] = { n: 0, vis: 0, none: [], ex: {} });
  o.n++; if (d.length) { o.vis++; d.forEach(x => { o.ex[x] = 1; }); } else o.none.push(cfg + ' ' + fid);
}
let total = 0, none = 0;
for (const t of Object.keys(byT).sort()) {
  const o = byT[t]; total += o.n; none += o.n - o.vis;
  console.log(t.padEnd(24), (o.vis + '/' + o.n).padStart(8), Object.keys(o.ex).slice(0, 6).join(', ') + (o.none.length ? '  | none, e.g. ' + o.none[0] : ''));
}
console.log(`\n${total - none} of ${total} unique job instances show a visible symptom on the car; ${none} show none.`);
