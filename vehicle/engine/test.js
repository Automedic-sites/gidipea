#!/usr/bin/env node
// Fault engine tests.  node vehicle/engine/test.js   (add --fast to sample the template catalog instead of running all of it)
'use strict';
const path = require('path');
const G = require('./gdp-fault-engine.js');
const { validateScenario, buildCatalog, scanAbnormal } = require('./gen-scenarios.js');
const ROOT = path.resolve(__dirname, '..', '..');
const E = G.loadNode(ROOT);
const FAST = process.argv.indexOf('--fast') >= 0;

let pass = 0, fail = 0; const fails = [];
function ok(cond, msg) { if (cond) pass++; else { fail++; fails.push(msg); } }
function section(name, fn) { const f0 = fail; const t0 = Date.now(); fn(); console.log((fail === f0 ? 'PASS ' : 'FAIL ') + name + ' (' + (Date.now() - t0) + ' ms)'); }

const CONFIGS = E.configs();

section('18 v1 configs load; future configs are refused', () => {
  ok(CONFIGS.length === 18, 'expected 18 v1 configs, got ' + CONFIGS.length);
  E.configs(true).filter((c) => CONFIGS.indexOf(c) < 0).forEach((c) => {
    let code = null; try { E.newScenario(c, null, 1); } catch (e) { code = e.code; }
    ok(code === 'FUTURE_CONFIG', c + ' should be refused as FUTURE_CONFIG, got ' + code);
  });
  let code = null; try { E.newScenario('GDP-XXX-FWD-AT', null, 1); } catch (e) { code = e.code; } ok(code === 'UNKNOWN_CONFIG', 'unknown config refused');
});

section('healthy car: every test point in spec, no codes, no symptoms, engine runs (all 18 configs)', () => {
  CONFIGS.forEach((cid) => {
    const s = E.newScenario(cid, null, 42);
    const v = s.vehicle(false);
    ok(v.cranks && v.starts && !v.slowCrank && !v.deadCyl.length, cid + ' healthy car should crank, start, no misfire');
    Object.keys(v.monitors).forEach((m) => ok(v.monitors[m] === 'ok', cid + ' monitor ' + m + ' = ' + v.monitors[m]));
    Object.keys(v.sensors).forEach((m) => ok(v.sensors[m] === 'ok', cid + ' sensor ' + m + ' = ' + v.sensors[m]));
    ok(Object.keys(s.codes).length === 0, cid + ' healthy car has codes');
    ok(s.symptoms().symptoms.length === 0, cid + ' healthy car has symptoms: ' + JSON.stringify(s.symptoms().symptoms));
    const scan = s.scanCodes();
    ok(scan.tool_powered && !scanAbnormal(scan), cid + ' healthy scan abnormal');
    ok(!scan.mil.on, cid + ' MIL on for a healthy car');
    Object.keys(s.cm.tps).forEach((tp) => {
      const r = s.measure(tp);
      ok(r.available !== false, cid + ' ' + tp + ' not available at its own precondition: ' + r.note);
      ok(r.judgement === 'in_spec', cid + ' ' + tp + ' healthy reading ' + r.display + ' judged ' + r.judgement);
      ok(r.basis && r.basis !== 'TBD-unsourced', cid + ' ' + tp + ' basis ' + r.basis);
    });
  });
});

section('library faults x applicable configs: codes, symptoms, check-order readings, repair (8 faults, all variants)', () => {
  let n = 0;
  E.catalog().filter((r) => r.source === 'library').forEach((row) => {
    n++;
    const p = validateScenario(E, row.config, row.fault, row.params, 1);
    ok(!p.length, row.config + ' ' + row.fault + ' ' + JSON.stringify(row.params) + ': ' + p.join('; '));
  });
  ok(n === 174, 'expected 174 library scenarios (8 faults, param variants, applicable configs), got ' + n);
});

section('library faults reproduce the numbers written in gidipea-car.json', () => {
  const near = (r, v, tol) => typeof r.value === 'number' && Math.abs(r.value - v) <= tol;
  CONFIGS.forEach((cid) => {
    const cfg = cid.split('-')[1];
    const gw = E.newScenario(cid, 'F-NET-GWM-01', 5, { params: { mode: 'unplugged' } });
    ok(near(gw.measure('TP-NET-01', 'key_off'), 120, 3) && near(gw.measure('TP-NET-02', 'key_off'), 120, 3), cid + ' GWM unplugged should read ~120 ohm on HS and MS');
    ok(gw.codes.U0146, cid + ' GWM unplugged sets U0146');
    const gi = E.newScenario(cid, 'F-NET-GWM-01', 5, { params: { mode: 'internal_failure' } });
    ok(near(gi.measure('TP-NET-01', 'key_off'), 60, 3), cid + ' GWM internal failure keeps ~60 ohm');
    ok(near(E.newScenario(cid, 'F-NET-EXTRATERM-01', 5).measure('TP-NET-01', 'key_off'), 40, 3), cid + ' extra terminator ~40 ohm');
    const sh = E.newScenario(cid, 'F-NET-HSSHORT-01', 5).measure('TP-NET-01', 'key_off');
    ok(typeof sh.value === 'number' && sh.value < 5, cid + ' HS short < 5 ohm');
    const hr = E.newScenario(cid, 'F-STR-BPLUS-HR-01', 5);
    ok(near(hr.measure('TP-STR-03', 'cranking'), 1.2, 0.1) && near(hr.measure('TP-STR-01', 'key_off'), 12.6, 0.1), cid + ' B+ HR: 1.2 V drop, battery 12.6 V');
    ok(hr.symptoms().symptoms.some((x) => /Slow crank/.test(x.text)), cid + ' B+ HR: slow crank');
    const ts = E.newScenario(cid, 'F-COL-TSTAT-01', 5).measure('TP-COL-01', 'KOER');
    ok(ts.value <= (cfg === 'V8G' ? 160 : 175) && ts.judgement === 'out_of_spec', cid + ' stuck thermostat stays under the max ' + ts.display);
    const vl = E.newScenario(cid, 'F-AIR-VACLEAK-01', 5);
    const maf = vl.measure('TP-AIR-01', 'KOER'), trim = vl.measure('TP-FUE-06', 'KOER');
    ok(maf.judgement === 'out_of_spec' && (cfg !== 'I4P' || near(maf, 1.4, 0.15)), cid + ' vacuum leak MAF ' + maf.display);
    ok(near(trim, 28, 4) && Math.abs(trim.detail.rpm2500_B1 - 8) <= 4, cid + ' vacuum leak trims +28 idle / +8 at 2,500');
    ok(!!vl.codes.P0171 && (cfg === 'I4P' ? !vl.codes.P0174 : !!vl.codes.P0174), cid + ' vacuum leak P0171 (+P0174 on 2-bank)');
    ['0.02', '0.04'].forEach((sz) => {
      const ev = E.newScenario(cid, 'F-EVP-VENTHOSE-01', 5, { params: { leak_size_in: Number(sz) } });
      ok(!!ev.codes[sz === '0.02' ? 'P0456' : 'P0442'], cid + ' EVAP ' + sz + ' in code');
    });
  });
});

section('faults that do not apply are refused', () => {
  ['GDP-V8G-RWD-AT', 'GDP-V8G-4WD-MT'].forEach((cid) => {
    let code = null; try { E.newScenario(cid, 'F-FUE-INJ1-OPEN-01', 1); } catch (e) { code = e.code; }
    ok(code === 'NOT_APPLICABLE', cid + ' must refuse F-FUE-INJ1-OPEN-01 (no PFI injectors), got ' + code);
    code = null; try { E.newScenario(cid, 'T-COIL-PRI-OPEN:COIL7', 1); } catch (e) { code = e.code; }
    ok(code === null, cid + ' accepts coil 7 on a V8');
  });
  let code = null; try { E.newScenario('GDP-I4P-FWD-AT', 'T-COIL-PRI-OPEN:COIL7', 1); } catch (e) { code = e.code; }
  ok(code === 'NOT_APPLICABLE', 'I4 must refuse a coil-7 fault, got ' + code);
  code = null; try { E.newScenario('GDP-I4P-FWD-AT', 'F-NOPE', 1); } catch (e) { code = e.code; }
  ok(code === 'UNKNOWN_FAULT', 'unknown fault refused');
});

section('worked examples SCN-001..005 from gidipea-car.json', () => {
  E.car.scenarios.forEach((sc) => {
    const s = E.newScenario(sc.config, sc.faults[0], 1, { params: sc.params || {} });
    const possible = new Set(); const f = E.faults[sc.faults[0]];
    f.dtcs.forEach((d) => possible.add(d.code));
    sc.dtcs.forEach((c) => {
      const isPossible = f.dtcs.some((d) => d.code === c && d.set === 'possible');
      if (isPossible && !s.requiredCodes().includes(c)) { ok(possible.has(c), sc.id + ' ' + c + ' should be a possible code'); return; }
      ok(!!s.codes[c], sc.id + ' should store ' + c + '; has ' + Object.keys(s.codes).join(' '));
    });
  });
});

section('determinism: same seed replays identically, a new seed changes only noise', () => {
  const run = (seed) => { const s = E.newScenario('GDP-V6D-AWD-AT', 'random', seed); const out = [s.fault.id];
    ['TP-STR-01', 'TP-NET-01', 'TP-AIR-01', 'TP-FUE-06', 'TP-NET-01'].forEach((tp) => out.push(s.measure(tp).display)); out.push(JSON.stringify(s.codes)); return out.join('|'); };
  ok(run(123) === run(123), 'seed 123 replays identically');
  const a = E.newScenario('GDP-I4P-FWD-AT', null, 1).measure('TP-STR-01').value, b = E.newScenario('GDP-I4P-FWD-AT', null, 2).measure('TP-STR-01').value;
  ok(Math.abs(a - b) < 0.1, 'noise stays small');
  const picks = new Set(); for (let i = 0; i < 40; i++) picks.add(E.newScenario('GDP-V8G-4WD-AT', 'random', i).fault.id);
  ok(picks.size > 20, 'random picks vary across seeds: ' + picks.size);
});

section('scan / clear / drive cycle and freeze frame', () => {
  const s = E.newScenario('GDP-I4P-FWD-AT', 'T-COIL-CTRL-OPEN:IGN102.1', 9);
  const scan = s.scanCodes(), ecm = scan.modules.find((m) => m.module === 'ECM');
  ok(ecm.dtcs.some((d) => d.code === 'P0352' && d.title === 'Ignition Coil B Primary Control Circuit/Open'), 'P0352 with OBDex title');
  ok(scan.mil.on && scan.freeze_frame && scan.freeze_frame.dtc, 'MIL on + freeze frame');
  const ffv = scan.freeze_frame.values;
  ok(Object.keys(ffv).every((k) => ffv[k].value !== null && ffv[k].basis !== 'TBD-unsourced'), 'freeze frame shows no placeholder values: ' + JSON.stringify(ffv));
  ok(!ffv.RPM || (ffv.RPM.value === 0 && ffv.RPM.basis === 'physics') || (ffv.RPM.basis === 'generated' && ffv.RPM.ref === 'IDLE-1' && ffv.RPM.value >= 600 && ffv.RPM.value <= 1000), 'freeze-frame RPM is 0 (engine stopped) or a generated idle inside the sourced 600-1000 rpm band: ' + JSON.stringify(ffv.RPM));
  ok(scan.freeze_frame.condition !== 'KOER' || (ffv.RPM && ffv.RPM.ref === 'IDLE-1'), 'running freeze frame shows idle RPM from IDLE-1');
  ok(scan.freeze_frame.condition !== 'cranking' || scan.freeze_frame.hidden.indexOf('RPM') >= 0, 'cranking freeze frame hides the unsourced cranking RPM');
  const cl = s.clearCodes(); ok(cl.cleared.includes('P0352') && !s.mil().on, 'clear removes codes, MIL off');
  let d = s.drive(1); ok(d.codes.some((c) => c.code === 'P0352' && c.status === 'pending') && !d.mil.on, 'one drive cycle: pending, MIL off');
  d = s.drive(1); ok(d.codes.some((c) => c.code === 'P0352' && c.status === 'confirmed') && d.mil.on, 'second cycle: confirmed, MIL on');
  const u = E.newScenario('GDP-I4P-FWD-AT', 'T-MODULE-UNPLUGGED:ECM', 9).scanCodes();
  ok(!u.modules.find((m) => m.module === 'ECM').responds && u.modules.find((m) => m.module === 'BCM').dtcs.some((x) => x.code === 'U0100'), 'ECM unplugged: no response, BCM holds U0100');
  const dl = E.newScenario('GDP-I4P-FWD-AT', 'T-DLC-POWER-OPEN:NET010.1', 9).scanCodes();
  ok(dl.tool_powered === false, 'DLC pin 16 open: scan tool does not power up');
});

section('symptoms', () => {
  const sym = (cid, f, p) => E.newScenario(cid, f, 1, { params: p || {} }).symptoms().symptoms.map((x) => x.text).join(' | ');
  ok(/No crank/.test(sym('GDP-V6D-AWD-AT', 'F-NET-GWM-01')), 'GWM unplugged: no crank (start request crosses the gateway)');
  ok(/Misfire cylinder 3/.test(sym('GDP-V8G-RWD-AT', 'T-COIL-PRI-OPEN:COIL3')), 'coil 3 open: misfire cyl 3');
  ok(/Cranks but does not start/.test(sym('GDP-I4P-FWD-AT', 'T-RELAY-OUTPUT-OPEN:FUE501.1')), 'fuel pump feed open: crank no start');
  ok(/Cooling fan 1 inoperative/.test(sym('GDP-I4P-FWD-AT', 'T-RELAY-CTRL-OPEN:COL010.1')), 'fan relay control open: fan inoperative');
  ok(/Slow crank/.test(sym('GDP-I4P-FWD-AT', 'T-BAT-WEAK:BAT')), 'weak battery: slow crank');
  ok(/No communication at the DLC with: ECM/.test(sym('GDP-I4P-FWD-AT', 'F-NET-HSSHORT-01')), 'HS short: no comm');
  ok(/Left low beam inoperative/.test(sym('GDP-I4P-FWD-AT', 'T-LAMP-FEED-OPEN:LGT001.2')), 'lamp feed open');
  ok(/Rough idle/.test(sym('GDP-I4P-FWD-AT', 'T-INJ-WINDING-OPEN:INJ3')), 'injector 3 open on I4: rough idle');
});

section('repair and scoring', () => {
  const s = E.newScenario('GDP-I4P-FWD-MT', 'F-STR-BPLUS-HR-01', 4);
  s.measure('TP-STR-01', 'key_off'); s.measure('TP-STR-03', 'cranking'); s.measure('TP-STR-04', 'cranking');
  const wrong = s.repair({ action: 'replace', target: 'STARTER' });
  ok(!wrong.fixed && wrong.comeback, 'wrong repair is a comeback');
  const right = s.repair('repair_wire STR002');
  ok(right.fixed && right.verification.every((v) => v.judgement === 'in_spec'), 'right repair verifies in spec');
  const sc = s.score();
  ok(sc.coverage === 1 && sc.order === 1 && sc.wrong_repairs === 1 && sc.score === 90, 'score: full coverage and order, one wrong repair = 90, got ' + JSON.stringify(sc));
  const s2 = E.newScenario('GDP-I4P-FWD-MT', 'F-STR-BPLUS-HR-01', 4);
  ['TP-AIR-01', 'TP-STR-04', 'TP-STR-03'].forEach((tp) => s2.measure(tp));
  const sc2 = s2.score();
  ok(sc2.coverage < 1 && sc2.order < 1 && sc2.wasted_checks === 1 && sc2.score < 50, 'out-of-order partial check scores lower: ' + sc2.score);
  ok(E.newScenario('GDP-I4P-FWD-MT', 'F-STR-BPLUS-HR-01', 4).score(['TP-STR-01', 'TP-STR-03', 'TP-STR-04']).order === 1, 'score accepts an explicit order');
});

section('fuses, relays and grounds: repairs act on the real part', () => {
  const cid = 'GDP-I4P-FWD-AT';
  const a = E.newScenario(cid, 'T-FUSE-OPEN:F10', 1);
  ok(a.measure('FUSE:F10', 'key_off').value === 'OL', 'open fuse ohms OL');
  ok(a.measure('FUSE:F10/in', 'KOEO').judgement === 'in_spec' && a.measure('FUSE:F10/out', 'KOEO').judgement === 'out_of_spec', 'open fuse: volts in, none out');
  ok(a.measure('GND:IGN100', 'key_off').value === 'OL', 'open fuse: no short behind it');
  const w = a.repair({ action: 'replace', target: 'F11' });
  ok(!w.fixed && w.wasted_part, 'replacing a good fuse is a wasted part');
  ok(a.repair({ action: 'replace', target: 'F10' }).fixed, 'replacing the open fuse fixes it');
  const b = E.newScenario(cid, 'T-FEED-SHORT-GND:IGN100.1', 1);
  ok(b.measure('FUSE:F10', 'key_off').value === 'OL', 'shorted feed: fuse reads open');
  const again = b.repair({ action: 'replace', target: 'F10' });
  ok(!again.fixed && again.blew_again && again.comeback, 'new fuse on a shorted feed blows again');
  ok(b.measure('FUSE:F10', 'key_off').value === 'OL', 'blown again: still OL');
  ok(b.repair('repair_wire IGN100').fixed, 'repairing the short fixes it');
  ok(b.measure('FUSE:F10', 'key_off').value !== 'OL', 'after the wire repair the fuse holds');
  ok(b.score().wrong_repairs === 1, 'blow-again counts as a wrong repair');
  const c = E.newScenario(cid, 'T-RELAY-COIL-OPEN:K02', 1);
  ok(/no click/.test(c.measure('RELAY:K02', 'key_off').text), 'relay bench test: open coil');
  ok(!c.repair('repair_wire FUE500').fixed && c.repair('replace K02').fixed, 'relay coil open: wire repair no, new relay yes');
  const d = E.newScenario(cid, 'T-LOAD-GROUND-OPEN:COL012.1', 1);
  ok(!d.repair('clean_terminal G105').fixed && d.repair('clean_terminal G104').fixed, 'cleaning the right ground point fixes an open at the eyelet');
  const g = E.newScenario(cid, 'T-GROUND-STRAP-HR:STR011.2', 1);
  ok(g.repair('clean_terminal G101').fixed, 'cleaning G101 fixes the corroded engine ground strap');
  const h = E.newScenario(cid, 'F-STR-BPLUS-HR-01', 1);
  ok(!h.repair('clean_terminal ECM-A').fixed && h.repair('clean_terminal C101').fixed, 'cleaning the starter-stud connector fixes the corroded B+ terminal');
});

section('v0.1.2 repair rules: cleaning fixes corrosion only; repair never fixes a battery or generator', () => {
  const cid = 'GDP-I4P-FWD-AT';
  const o = E.newScenario(cid, 'T-FEED-OPEN:' + E.faultsFor(cid).filter((f) => f.template === 'T-FEED-OPEN')[0].id.split(':')[1], 1);
  const oc = o.fault.target.circuit;
  ok(!o.repair('clean_terminal ' + oc).fixed, 'cleaning the terminals does not mend an open wire');
  ok(o.repair('repair_wire ' + oc).fixed, 'repairing the wire does');
  const sh = E.newScenario(cid, 'F-NET-HSSHORT-01', 1);
  ok(!sh.repair('clean_terminal HS').fixed && !sh.repair('clean_terminal NET001').fixed, 'cleaning does not fix the chafed CAN pair');
  ok(sh.repair('repair_wire HS').fixed, 'repairing the CAN pair does');
  const hr = E.newScenario(cid, 'F-STR-BPLUS-HR-01', 1);
  ok(hr.repair('clean_terminal STR002').fixed, 'cleaning fixes the corroded B+ terminal (high resistance)');
  const fs = E.newScenario(cid, 'T-FEED-SHORT-GND:IGN100.1', 1);
  ok(!fs.repair('clean_terminal IGN100').fixed && !fs.repair('clean_terminal C101').fixed, 'cleaning does not fix a wire shorted to ground');
  const bw = E.newScenario(cid, 'T-BAT-WEAK:BAT', 1);
  ok(!bw.repair('repair BAT').fixed && bw.repair('replace BAT').fixed, 'weak battery: repair no, replace yes');
  const gn = E.newScenario(cid, 'T-GEN-NO-OUTPUT:GEN', 1);
  ok(!gn.repair('repair GEN').fixed && gn.repair('replace GEN').fixed, 'dead generator: repair no, replace yes');
  // every documented fix in every library/template instance still fixes it (sampled)
  let bad = [];
  E.configs().forEach((c, ci) => { E.faultsFor(c).forEach((f, i) => { if ((i + ci) % 7) return; const s0 = E.newScenario(c, f.id, 1); s0.fixList().forEach((fx) => { const s1 = E.newScenario(c, f.id, 1); if (!s1.repair(fx).fixed) bad.push(c + ' ' + f.id + ' ' + fx.action + ' ' + fx.target); }); }); });
  ok(!bad.length, 'every listed fix works: ' + bad.slice(0, 5).join(', '));
});

section('v0.1.2 spec judgement is consistent (one band, one verdict)', () => {
  const s = E.newScenario('GDP-I4P-FWD-AT', null, 1);
  const r = s.measure('R:INJ2', 'key_off');
  ok(r.spec && r.spec.band && r.judgement === 'in_spec' && r.value >= r.spec.band[0] && r.value <= r.spec.band[1], 'injector ohms carry the band and an in-spec verdict ' + r.display);
  const o = E.newScenario('GDP-I4P-FWD-AT', 'T-INJ-WINDING-OPEN:INJ2', 1).measure('R:INJ2', 'key_off');
  ok(o.value === 'OL' && o.judgement === 'out_of_spec' && o.spec.band, 'open injector: OL out of spec with the band');
  const g = s.measure('GND:IGN100', 'key_off'); ok(g.value === 'OL' && g.judgement === 'in_spec', 'no short to ground: OL in spec');
  const g2 = E.newScenario('GDP-I4P-FWD-AT', 'T-FEED-SHORT-GND:IGN100.1', 1).measure('GND:IGN100', 'key_off'); ok(g2.judgement === 'out_of_spec', 'short to ground: out of spec');
});

section('v0.1.2 lead probing maps onto the same checks', () => {
  const cid = 'GDP-I4P-FWD-AT', s = E.newScenario(cid, 'T-INJ-WINDING-OPEN:INJ2', 3);
  let r = s.probe('INJ2/1', 'INJ2/2', 'R', 'key_off');
  ok(r.probe.tp === 'R:INJ2' && r.value === 'OL', 'red+black across injector 2 in ohms = R:INJ2 (OL on an open winding)');
  r = s.probe('INJ2/2', 'INJ2/1', 'R', 'key_off'); ok(r.probe.tp === 'R:INJ2', 'lead order does not matter for ohms');
  r = s.probe('BAT/POS', 'BAT/NEG', 'V', 'key_off'); ok(r.probe.tp === 'TP-STR-01' && r.value > 12, 'battery posts = TP-STR-01 ' + r.display);
  r = s.probe('BAT/NEG', 'BAT/POS', 'V', 'key_off'); ok(r.value < -12, 'reversed leads read negative ' + r.display);
  r = s.probe('BAT/POS', 'BAT/NEG', 'V', 'KOER'); ok(r.probe.tp === 'TP-CHG-01', 'battery posts with the engine running = charging test');
  r = s.probe('INJ2/1', 'CHASSIS', 'V', 'KOEO'); ok(r.probe.tp === 'PIN:INJ2/1' && r.value > 11, 'injector feed to chassis = PIN:INJ2/1 ' + r.display);
  r = s.probe('F10:in', 'CHASSIS', 'V', 'KOEO'); ok(r.probe.tp === 'FUSE:F10/in', 'fuse input side');
  r = s.probe('F10:in', 'F10:out', 'R', 'key_off'); ok(r.probe.tp === 'FUSE:F10' && r.value !== 'OL', 'fuse blades in ohms = FUSE:F10');
  r = s.probe('F10:in', 'F10:out', 'R', 'KOEO'); ok(r.available === false, 'ohms with the key on: not possible');
  r = s.probe('BAT/POS', 'CHASSIS', 'R', 'key_off'); ok(r.available === false && /battery/.test(r.note), 'ohms on a battery post refused');
  r = s.probe('DLC/6', 'DLC/14', 'R', 'key_off'); ok(r.probe.tp === 'TP-NET-01' && Math.abs(r.value - 60) < 8, 'CAN H-L at the DLC = TP-NET-01 ' + r.display);
  r = s.probe('K02/85', 'K02/86', 'R', 'key_off'); ok(r.probe.tp === 'RELAY:K02', 'relay coil pins = relay bench test');
  r = s.probe('FAN1/2', 'CHASSIS', 'R', 'key_off'); ok(/^CONT:FAN1\/2~G/.test(r.probe.tp) && r.judgement === 'in_spec', 'ground wire to chassis = continuity to its ground point ' + r.probe.tp);
  r = s.probe('INJ2/1', 'INJ2/1', 'V', 'KOEO'); ok(r.available === false, 'same point twice refused');
  ok(s.log.some((l) => l.tp === 'R:INJ2'), 'lead probes are logged like list tests');
  const before = s.log.length; s.probe('F10:in', 'INJ2/1', 'V', 'KOEO'); ok(s.log.length === before, 'refused probe is not logged');
});

section('v0.1.2 Power Probe', () => {
  const cid = 'GDP-I4P-FWD-AT', s = E.newScenario(cid, null, 1);
  let p = s.powerProbe('FAN1/1', 'power', 'key_off');
  ok(p.result === 'runs' && p.ran.some((x) => x.component === 'FAN1' && /spins/.test(x.verb)) && p.amps > 5 && !p.damage_risk, 'power on the fan feed: fan spins ' + p.amps_text);
  p = s.powerProbe('FP/1', 'power', 'key_off'); ok(p.result === 'runs' && /hum/.test(p.note), 'power on the pump feed: pump runs ' + p.note);
  const g = E.newScenario(cid, 'T-LOAD-GROUND-OPEN:COL012.1', 1);
  p = g.powerProbe('FAN1/1', 'power', 'key_off'); ok(p.result === 'no_response' && p.amps === 0, 'fan ground open: power probe, nothing runs');
  p = g.powerProbe('FAN1/2', 'ground', 'key_off'); ok(p.result === 'no_response', 'ground on the fan ground pin with no power: nothing');
  p = s.powerProbe('FAN1/2', 'power', 'key_off'); ok(p.result === 'breaker_trip' && p.breaker_tripped, 'power onto a ground wire: breaker trips');
  const sh = E.newScenario(cid, 'T-FEED-SHORT-GND:IGN100.1', 1);
  p = sh.powerProbe('COIL1/1', 'power', 'key_off'); ok(p.breaker_tripped, 'power onto a feed shorted to ground: breaker trips');
  p = s.powerProbe('BAT/POS', 'ground', 'key_off'); ok(p.breaker_tripped, 'ground on battery +: breaker trips');
  const relayPin = E.cm(cid).segments.filter((x) => x.circuit === 'FUE500').map((x) => x.rawTo).filter((n) => /^K02\//.test(n))[0];
  p = s.powerProbe(relayPin || 'K02/85', 'ground', 'KOEO'); ok(p.ran.some((x) => x.component === 'K02') && p.ran.some((x) => x.component === 'FP'), 'ground on the fuel pump relay control (key on): relay clicks, pump runs ' + p.note);
  const s2 = E.newScenario(cid, null, 1);
  p = s2.powerProbe('ECM-A/8', 'power', 'key_off'); ok(p.damage_risk && /module pin/.test(p.warning), 'power on a module pin flagged as damage risk');
  const sens = Object.keys(E.cm(cid).pinCircuit).filter((n) => { const c = E.cm(cid).circuits[E.cm(cid).pinCircuit[n]]; return c.feed_type === 'signal' && !E.cm(cid).moduleOfConn[n.split('/')[0]]; })[0];
  p = s2.powerProbe(sens, 'power', 'key_off'); ok(p.damage_risk && /sensor/.test(p.warning), 'power on a sensor signal pin flagged ' + sens);
  ok(s2.score().unsafe_probes === 2, 'unsafe probes counted in the score');
  const s3 = E.newScenario(cid, null, 1); ok(s3.score().unsafe_probes === 0, 'clean job: no unsafe probes');
});

section('sourced specs wired 2026-12-02 (5 V ref, sensor signals, idle, GDI, starter, source urls)', () => {
  CONFIGS.filter((c) => /V6D|V8G/.test(c)).forEach((cid) => {
    const r = E.newScenario(cid, null, 1).measure('TP-FUE-07');
    ok(typeof r.value === 'number' && r.value >= 1 && r.value <= 2 && r.judgement === 'in_spec' && r.ref === 'FUE-7', cid + ' GDI injector reads inside the sourced 1-2 ohm band: ' + r.display);
    ok(r.source_urls && /bosch-motorsport/.test(r.source_urls[0]), cid + ' GDI spec carries its source url');
  });
  CONFIGS.forEach((cid) => {
    const s = E.newScenario(cid, null, 3), idle = s.measure('TP-IGN-04', 'KOER');
    ok(idle.value >= 600 && idle.value <= 1000 && idle.judgement === 'in_spec' && idle.basis === 'generated', cid + ' warm idle inside 600-1000 rpm: ' + idle.display);
    const ref = s.measure('PIN:ETB/5', 'KOEO');
    ok(ref.judgement === 'in_spec' && ref.spec && ref.spec.band[0] === 4.75 && ref.spec.band[1] === 5.25 && ref.source_urls && ref.source_urls.length, cid + ' 5 V reference judged against 4.75-5.25 V: ' + ref.display + ' ' + ref.judgement);
    const want = { 'ETB/3': [4.5, 'KOEO'], 'ETB/4': [0.5, 'KOEO'], 'APP/1': [0.5, 'KOEO'], 'APP/2': [1.5, 'KOEO'], 'ECT/1': [3.89, 'KOEO'], 'MAF/4': [3.89, 'KOER'] };
    Object.keys(want).forEach((pin) => { const r = s.measure('PIN:' + pin, want[pin][1]); ok(typeof r.value === 'number' && Math.abs(r.value - want[pin][0]) < 0.06 && r.judgement === 'in_spec', cid + ' ' + pin + ' sensor signal ' + r.display + ' expected ~' + want[pin][0] + ' V'); });
    const tp1 = s.measure('PIN:ETB/3', 'KOER').value, tp2 = s.measure('PIN:ETB/4', 'KOER').value;
    ok(Math.abs(tp1 + tp2 - 5.0) < 0.08, cid + ' TP1 + TP2 = 5.0 V at idle: ' + tp1 + ' + ' + tp2);
    const ectw = s.measure('PIN:ECT/1', 'KOER'); ok(ectw.value >= 0.75 && ectw.value <= 1.25 && ectw.judgement === 'in_spec', cid + ' warm ECT signal between the 80 C and 100 C points: ' + ectw.display);
    const rect = s.measure('R:ECT', 'key_off'); ok(rect.value >= 3336 && rect.value <= 3687 && rect.judgement === 'in_spec', cid + ' ECT ohms at 20 C: ' + rect.display);
    const un = s.measure('PIN:ETB/3', 'KOEO', { unplug: ['ETB'] }); ok(un.basis === 'TBD-unsourced', cid + ' unplugged sensor signal stays TBD (ECM pull-up is maker-specific)');
  });
  const sh = E.newScenario('GDP-I4P-FWD-AT', 'T-5VREF-SHORT-GND:AIR090.1', 1), rs = sh.measure('PIN:ETB/5', 'KOEO');
  ok(rs.judgement === 'out_of_spec', '5 V reference shorted to ground reads out of spec: ' + rs.display);
  const s3 = E.ev['STR-3'];
  ok(s3.usable && s3.per_config.I4P.max_allowed[1] === 185 && s3.per_config.V6D.max_allowed[1] === 200 && s3.per_config.V8G.max_allowed[1] === 250 && /halderman/.test(s3.source_urls[0]), 'starter draw by cylinder count is sourced data (STR-3)');
  ['FUE-7', 'TPS-1', 'THERM-1', 'WSS-1', 'HV-4', 'HV-5', 'EVAP-2', 'EVAP-4', 'SEN-1', 'IDLE-1'].forEach((id) => ok(E.ev[id].usable && E.ev[id].source_urls.length > 0 && E.ev[id].source_urls.every((u) => /^https?:\/\//.test(u)), id + ' is usable and carries source urls'));
  ok(E.ev['WSS-1'].active_ma.low === 7 && E.ev['WSS-1'].active_ma.high === 14, 'active wheel speed sensor 7/14 mA');
  ok(E.ev['HV-5'].points.dc_min === 100 && E.ev['HV-5'].points.ac_min === 500, 'FMVSS 305 isolation 100 ohm/V DC, 500 ohm/V AC');
});

section('no reading invents a number for a TBD-source value', () => {
  const r = E.newScenario('GDP-I4P-FWD-AT', null, 1).measure('R:FP', 'key_off');
  ok(r.value === null && r.basis === 'TBD-unsourced', 'fuel pump resistance has no source: TBD');
});

section('template catalog: every generated scenario passes the realism checks; count >= 1,000', () => {
  if (FAST) {
    const rows = E.catalog().filter((r, i) => i % 15 === 0);
    rows.forEach((row) => { const p = validateScenario(E, row.config, row.fault, row.params, 1); ok(!p.length, row.config + ' ' + row.fault + ': ' + p.join('; ')); });
    console.log('  (sampled ' + rows.length + ' scenarios; run without --fast for all)');
  } else {
    const c = buildCatalog(E);
    c.failed.forEach((f) => ok(false, f.config + ' ' + f.fault + ': ' + f.problems.join('; ')));
    ok(c.summary.passing >= 1000, 'catalog has ' + c.summary.passing + ' passing scenarios');
    console.log('  catalog: ' + c.summary.passing + ' passing of ' + c.summary.candidates + ' candidates; ' + c.summary.unique_fault_instances + ' unique fault instances');
  }
});

console.log('\n' + pass + ' checks passed, ' + fail + ' failed');
if (fail) { fails.slice(0, 50).forEach((m) => console.log('  - ' + m)); process.exit(1); }
