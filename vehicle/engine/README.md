# Gidipea Fault Engine (v0.1.3)

ROADMAP Reference Vehicle step 4, written 2026-12-02. Plain JavaScript, no build step, no dependencies.

*Educational model. Real vehicles differ: follow the manufacturer's procedure and specs.* Gidipea notation only; no OEM material.

## Files
| File | Job |
|---|---|
| `gdp-fault-engine.js` | The engine. Browser: `window.GDPFaultEngine`. Node: `require('./gdp-fault-engine.js')`. |
| `fault-templates.json` | **Data, edit this to add faults.** Behaviour tables (loads, ECM monitors, sensor monitors, driver schedule, comm expectations, supply voltages, noise) + 29 fault templates + overlays for the 8 library faults. |
| `gdp-dtc-subset.json` | 127 OBDex codes the engine can emit (cut from `data/obdex/gidipea-dtc-en.json`). Rebuild: `node vehicle/engine/build-dtc-subset.js` (fails if a code is missing from OBDex). |
| `gen-scenarios.js` | Expands library + templates across all 18 v1 configs, builds every scenario, and keeps only those that pass the realism checks. Writes `scenario-catalog.json`. |
| `test.js` | `node vehicle/engine/test.js` (full, ~45 s) or `--fast` (samples the catalog, ~4 s). |

## Load
```js
// browser (served next to vehicle/):
GDPFaultEngine.load('vehicle/').then(function (E) { var s = E.newScenario('GDP-V6D-AWD-AT', 'random', 42); });
// node:
const E = require('./vehicle/engine/gdp-fault-engine.js').loadNode(projectRoot);
// or: GDPFaultEngine.create({ car, templates, dtc })
```

## API
Engine: `configs()` (18 v1 ids), `faultsFor(configId)` (library + template instances that apply), `catalog()`, `newScenario(configId, faultId | 'random' | null, seed, {params})`, `dtcInfo(code)`, `differs(a, b)`.
Refusals throw `err.code`: `UNKNOWN_CONFIG`, `FUTURE_CONFIG` (HEV/EV stubs), `NOT_APPLICABLE` (e.g. INJ1 on a V8G), `UNKNOWN_FAULT`.

Scenario:
- `measure(tp, condition, {unplug:[conn], command:[circuit]})` returns `{value, unit, display, judgement, spec, basis, ref, note}`. Conditions: `key_off`, `KOEO`, `cranking`, `KOER`, `load_test`. Measuring in the wrong condition returns `available:false` with the reason (e.g. ohms on a powered bus, KOER when the engine won't start).
  Test-point ids: the 30 `TP-*` from the car JSON (TP-IGN-04 engine speed PID added in v0.1.3), plus `R:<component>` (resistance, unplugged), `PIN:<pin>` or `PIN:<a>~<b>` (DMM volts to ground / between), `CONT:<circuit>` or `CONT:<node>~<node>` (continuity, both ends unplugged), `GND:<circuit>` (short to chassis), `INSPECT:<connector>`. Since v0.1.1: `FUSE:<fuse>` (ohms across the pulled fuse, key off; OL when it is open or would blow), `FUSE:<fuse>/in` and `FUSE:<fuse>/out` (volts to ground on the supply side and the load side, fuse fitted), `RELAY:<relay>` (bench test of the pulled relay, qualitative).
- `scanCodes()` per-module DTCs (OBDex title, pending/confirmed), modules that don't respond, MIL, freeze frame. `clearCodes()`, `drive(cycles)` (codes return pending, then confirmed on cycle 2).
- `symptoms()` complaint + derived symptoms (no crank, slow crank, crank-no-start, misfire cyl N, fan inoperative/always on, lamp out, no comm, module symptoms) + OBDex code symptoms.
- `repair({action, target})` with `replace | repair | repair_wire | clean_terminal | reconnect`. Repairs are physical: they undo only the fault mods they touch, so a wrong repair is a comeback.
  Since v0.1.1: `replace <fuse>` fits a new fuse. An open fuse with nothing behind it is fixed; if a short to ground is still on its circuit the result has `blew_again: true` (a wrong repair); a fuse that was good returns `wasted_part: true` (a wrong repair). `replace <relay>` fits a new relay. `clean_terminal <Gxxx>` cleans and tightens a ground point (undoes an open or corroded joint on the segment that lands on it); `clean_terminal <connector>` cleans and re-seats one connector's terminals. Fault type `open` with `target.fuse` is a fuse that failed on its own; template selector `over.fuses` expands over fitted fuses, and `over.circuits` instances get `{fuse}` / `{fuse_rating}` when a fuse feeds the circuit.
- `score(order?)` coverage 50 + order 20 + correct repair 30, minus 3 per wasted check (max 30) and 10 per wrong repair (design weights).
- `reveal()` fault, params, required codes, solution path, fix, safety notes. `info()` for the UI.

Determinism: noise comes from a seeded RNG keyed by (seed, test point, condition, repeat count), so a replay gives identical readings.

## v0.1.2 (2026-12-02): lead probing, Power Probe, repair rules, freeze frame
- `resolveProbe(red, black, mode)` / `probe(red, black, 'V'|'R', condition, {unplug, command})`: a DMM reading between where the RED and BLACK leads sit. Points: a pin `CONN/pin` (relay sockets too, `K02/87`), `BAT/POS`, `BAT/NEG`, `CHASSIS`, or a fuse side `F10:in` / `F10:out`. The lead pair maps onto the canonical check the engine already has (test-point binds such as `TP-STR-01` / `TP-CHG-01` / `TP-NET-01`, `PIN:a`, `PIN:a~b`, `R:<comp>`, `CONT:...`, `GND:<circuit>`, `FUSE:...`, `RELAY:...`), so a lead placement and the matching list test are the same check (same reading, same log entry, same score credit). When two ids are the same physical measurement, the one on the solution path is used. Reversed leads in volts read negative. Refused placements (same point twice, ohms on a battery post, a fuse slot to a non-ground) return `available:false` with the reason and are not logged.
- `powerProbe(point, 'power'|'ground', condition, {unplug, command})`: the solver re-runs with battery + or - tied to that node (`solve(..., {inject})`). Loads that newly get a complete path are reported in `ran` (pump runs, fan spins, relay clicks, lamp lights, injector clicks) with current per load: Ohm's law on the sourced injector band (FUE-1), otherwise the design values in `fault-templates.json` `power_probe.current_a` (basis `design`). Power onto a grounded net, or ground onto a live feed, trips the probe breaker (`power_probe.breaker_a`, design 20 A); a load above the breaker (starter motor) trips it too. Touching a module pin (connector plugged in), a sensor signal / 5 V reference / sensor return / CAN circuit, or fighting a module driver (power on a low-side driver output, ground on a high-side one, module plugged in) sets `damage_risk` with a warning; SRS and HV circuits are refused. Each risky use is in `score().unsafe_probes` and costs 10 points. Limits: damage is flagged, not simulated (no part is broken by it); pulsed/PWM behaviour and inrush current are not modelled; currents other than injectors are typical design values.
- Repairs: `clean_terminal` on a wire or a bus (and on a connector) now only removes corrosion / high resistance, never an open or a chafed short (`repair_wire` does that). `clean_terminal` on a ground point still mends a loose or corroded eyelet. `repair` no longer fixes a weak battery or a dead generator (`replace`, or the UI's charge-and-retest). `repair_wire` on either wire of a CAN pair now mends a chafed H/L short (the library fault F-NET-HSSHORT-01 lists the pair and both wires as fixes).
- Judgements: `R:<comp>` carries an in-spec / out-of-spec verdict against its sourced band (and OL is out of spec); `CONT:` judges end-to-end continuity on a real wire (points that are not wired to each other read OL with judgement `unknown`); `GND:` judges OL as in spec and a low reading as a short.
- Freeze frame: only values the model can stand behind. Engine not turning when the code set: RPM 0 and MAF 0 g/s (physics). Running: ECT, MAF, fuel trim from the scenario; RPM is left out (listed in `freeze_frame.hidden`) because no idle or cranking rpm is sourced yet. No placeholder values. *(Superseded in v0.1.3: running freeze frames now show idle RPM; see below.)*

## v0.1.3 (2026-12-02): sourced specs wired in
Source file: `vehicle/SOURCED-SPECS-2026-12-02.md`. Only values marked fetched/sourced there are used; excerpt-only or suggested values are left out or labelled typical/design. Every expected value now carries `source_urls` (generated from `sources` in `gen_car.py`), and every reading whose spec or ref points at an expected value carries `source_urls` too (also copied into `spec.source_urls`). New sources S31-S42.
- **5 V reference** (SEN-1, 4.75-5.25 V, Bosch sensor supply tolerance + Halderman + ASE): `PIN:` readings on a 5VREF circuit with the key on (KOEO / cranking / KOER) are judged against the band, so a healthy reference reads *In spec* and a shorted or open one *Out of spec*. Key-off 5 V pins still have no spec (nothing is sourced for "0 V with the ECM asleep"). `supply_voltage.five_volt_ref` is now basis `sourced`, ref SEN-1.
- **Sensor signals** (`fault-templates.json` `sensor_signals`): at a powered, intact, plugged-in sensor circuit with the ECM awake, `PIN:` on the signal reads: ETB TP1 4.50 V / TP2 0.50 V closed (KOEO, sourced) and on the 4.5-to-0.5 / 0.5-to-4.5 line at 7.5 % idle throttle (KOER, derived; TP1 + TP2 = 5.0 V); APP1 0.50 V / APP2 1.50 V pedal released; ECT 3.89 V cold at 20 C shop ambient (sourced) and 0.75-1.25 V warm (derived between the 80 C and 100 C points); IAT 3.89 V. `R:ECT` reads the 20 C thermistor value (3,511 ohm, band +/-5 %). Unplugged sensor, lost supply/return or an open signal wire still return TBD-unsourced (the ECM pull-up level is maker-specific). The 20 C shop ambient is a design choice (`generated_healthy.ambient_c`).
- **Warm idle** (IDLE-1, 600-1000 rpm): new live-data test point `TP-IGN-04` (RPM PID). KOER reads a per-engine design pick inside the band (I4P 800, V6D 875 = inside the ASE composite V6 850-900, V8G 700; basis `generated`, ref IDLE-1); KOEO/key off read 0 rpm (physics). Running freeze frames now show RPM from the same value; cranking freeze frames still hide RPM (cranking rpm is not sourced). RPM displays with no decimals.
- **GDI injector** (FUE-7, 1.0-2.0 ohm solenoid, Bosch HDEV 6 1.83 ohm): `TP-FUE-07` and `R:DI<n>` read the band midpoint and are judged; Power Probe uses Ohm's law on it for GDI loads.
- **Starter draw** (STR-3, by cylinder count: max allowed 150-185 / 160-200 / 185-250 A, normally under 100 / 125 / 150 A): data in the car JSON; Power Probe's starter-motor current uses the "normally under" value instead of the old 150 A design number (in practice the probe never feeds the motor directly; on the S terminal only the solenoid runs).
- **Data only** (no reading uses them yet): WSS-1 active 7 / 14 mA (error < 3.9 mA) and a passive truck-sensor example; HV-4 pack nominal (design values HEV 200 / EV4 400 / EV8 800 V inside the sourced 100-400/800 V range); HV-5 FMVSS 305 isolation >= 100 ohm/V DC, >= 500 ohm/V AC; EVAP-4 hybrid/PHEV sealing text (relief psi labelled typical); TPS-1 fault behaviour (35 % throttle limit, 15 % / 1400-1500 rpm limp-in). EVAP-2 0.020 in was already sourced. HV and HEV content stays future-phase (configs refused).

## How readings are made
A topological circuit solver (union-find over wire segments, relay contacts, active drivers, fault edges) decides per node: grounded / battery-fed / 5 V reference / pulled up through a load / floating. Fuses blow on a short, relays energise, modules power up, the BCM drives K-RUN, the ECM drives K-START only after a start request over CAN. CAN resistance at the DLC is the parallel of reachable terminators (60 / 120 / 40 / OL / short). Library-fault numbers from the JSON (1.4 g/s, +28 %, 1.2 V, 120 Ω, ...) override the generic model where the fault states them.

Every reading carries `basis`: `sourced` (expected value), `derived` (midpoint/arithmetic), `generated` (scenario number judged against a cited ref), `physics`, `design`, `qualitative`, or `TBD-unsourced` (value null; never invented).

### Still unsourced (v0.1.3)
Readings that stay `TBD-unsourced` (value null):
- CAN pin levels on a DMM at a single pin, and any signal on a circuit with no `sensor_signals` entry: MAF frequency, MAP signal volts, CKP/CMP, knock, O2 at a pin (the O2 PID is sourced), FRP/FTP signal volts, wheel speed sensor volts at a pin (the 7/14 mA current is sourced but a DMM volts reading depends on the module's sense resistor), brake switch, immobilizer, SRS sensors.
- Sensor signal with the sensor unplugged, its 5 V supply or return lost, or the signal wire open (ECM pull-up/pull-down is maker-specific); MAP with the sensor unpowered (ECM substitute value).
- Voltage dividers between two loads; high-resistance joints on an ohmmeter; fuel pressure key-off residual; fuel pump and other part resistances with no expected value (`R:FP`).
- Cranking rpm.
Numbers in the source file that are deliberately not used: an exact 4.8-5.2 V band (no reputable source), ISO 6469-3 isolation values (paywalled), a per-engine idle table (no single authority: scenario idle values are design picks inside 600-1000 rpm), a passenger-car passive WSS volts-vs-speed curve, the PHEV/BEV voltage split (HV-4 values are labelled design), the 1:2 APP ratio and the HP Academy idle split (excerpt only), the P0641 4.5-5.5 V window.
Meter readings that show "No spec on file" in the sim (they have a value but no sourced band): `PIN:` volts on battery-fed, grounded, pulled-up or dead nodes (battery voltage / 0 V by physics), 5 V reference pins with the key off, and `INSPECT:` connector checks. Audit: `work/specwire-nospec-audit.js`.

## Adding faults (data only)
Add a template to `fault-templates.json`: `over` selector (`components`, `monitors`, `circuits` with `segments: each|first|trunk|leaf`, `modules`, `buses`, `bus_backbone`, `list`), `type`/`mode`, `target`, `expect_required` (or `@derived`), `solution_path` steps with `expect: abnormal|normal`, `fix`. Placeholders like `{circuit}`, `{module_pin}`, `{code_open}` are filled per instance. New codes need a monitor or `dtcs` entry; run `build-dtc-subset.js`, then `gen-scenarios.js` and `test.js`.

## Scenario count (2026-12-02, v0.1.1; unchanged in v0.1.3)
4,192 scenarios (v1 config x fault instance x parameter variant), all passing the realism checks; 264 unique fault instances; 174 from the 8 library faults, the rest from 29 templates (new in v0.1.1: T-FUSE-OPEN 459, T-FEED-SHORT-GND 670, T-RELAY-COIL-OPEN 72). v0.1.0 had 2,991 / 192. The x18-config multiplier inflates body faults (a lamp ground is the same lesson on every config), so the distinct fault-instance count (264) is the honest measure of variety.
