#!/usr/bin/env node
// Cuts the DTC text the fault engine can emit out of data/obdex/gidipea-dtc-en.json (14 MB, CC0)
// into vehicle/engine/gdp-dtc-subset.json, small enough for the browser.
// Run after editing fault-templates.json or gidipea-car.json:  node vehicle/engine/build-dtc-subset.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const car = JSON.parse(fs.readFileSync(path.join(ROOT, 'vehicle', 'gidipea-car.json'), 'utf8'));
const tpl = JSON.parse(fs.readFileSync(path.join(__dirname, 'fault-templates.json'), 'utf8'));
const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'obdex', 'gidipea-dtc-en.json'), 'utf8'));
const want = new Set();
const isCode = (s) => typeof s === 'string' && /^[PBCU][0-9A-F]{4}$/.test(s);
function walk(o) { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') Object.values(o).forEach(walk); else if (isCode(o)) want.add(o); }
car.modules.forEach((m) => m.lost_comm_dtc && want.add(m.lost_comm_dtc));
walk(car.faults); walk(car.scenarios); walk(tpl);
for (let n = 1; n <= 8; n++) want.add('P030' + n);
['P0300'].forEach((c) => want.add(c));
const byCode = new Map(all.map((d) => [d.code, d]));
const out = [], missing = [];
[...want].sort().forEach((c) => {
  const d = byCode.get(c); if (!d) { missing.push(c); return; }
  out.push({ code: d.code, category: d.category, title: d.title, description: d.description, causes: d.causes, symptoms: d.symptoms,
    difficulty: d.difficulty, diy: d.diy, hours: d.hours, mil: d.mil, limp_mode: d.limp_mode, related: d.related });
});
fs.writeFileSync(path.join(__dirname, 'gdp-dtc-subset.json'), JSON.stringify({ source: 'OBDex (CC0) via data/obdex/gidipea-dtc-en.json', generated: new Date().toISOString().slice(0, 10), count: out.length, codes: out }));
console.log('wrote gdp-dtc-subset.json:', out.length, 'codes' + (missing.length ? '; MISSING from OBDex: ' + missing.join(' ') : ''));
if (missing.length) process.exit(1);
