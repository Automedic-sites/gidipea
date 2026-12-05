# Gidipea Reference Vehicle: JSON format (`vehicle/gidipea-car.json`)

Version 0.1, written 2026-12-02 (ROADMAP Reference Vehicle step 2). Spec: `vehicle/gidipea-car.md`.

*Educational model. Real vehicles differ: follow the manufacturer's procedure and specs.*

## How the files fit together

| File | Job |
|---|---|
| `vehicle/gen_car.py` | The source of truth. Edit it, then run `python3 vehicle/gen_car.py`. It writes the JSON and assigns pin numbers and inline-connector cavities automatically. |
| `vehicle/gidipea-car.json` | The generated data model. Do not hand-edit; changes are lost on the next run. |
| `vehicle/validate.py` | Run `python3 vehicle/validate.py`. Exit 0 = pass. Warnings list parts that point at TBD-source values. |
| `data/obdex/gidipea-dtc-en.json` | DTC titles, causes, symptoms. The car stores codes only; text is joined at build time. |

Rules that hold everywhere:
- All names are Gidipea notation (spec section 6). Pin numbers, wire colours, fuse ratings, harness routing and terminator placement are **design choices**, not facts about any real car. Nothing is copied from OEM service information or OEM-manual mirror sites.
- Every expected value cites a source id from spec section 10, or is marked `"usable": false, "status": "TBD-source"`. Scenario faults may not read a TBD value.
- DTCs are referenced by code only and must exist in the OBDex file.

## Presence rules (`present_if`)

Many objects exist only on some configurations. `present_if` is an object whose keys are `engine`, `drive`, `trans`, each a list of allowed ids. All keys must match (AND); any listed value matches (OR); a missing key means "any"; `{}` or no key means "always".

```json
"present_if": { "engine": ["V6D", "V8G"] }
```

Objects may also carry `"phase": "future"` (HEV/EV stubs). v1 scenarios never use future objects. Circuit segments can carry their own `present_if` (for example a CAN stub to the AWD module, or a shared feed branch to coil 7).

## Top-level keys

| Key | What it holds |
|---|---|
| `meta` | name, version, spec path, generator, date, disclaimer, DTC source, notation note |
| `sources` | `{id, title, url, retrieved}`. S1–S30 from the spec, plus `J1930` (terminology) and `OBDEX` (DTC data) |
| `configs` | `engines`, `drives`, `transmissions` (each with `allowed_engines` and `phase`), plain-text `rules`, and `list`: every valid `GDP-<engine>-<drive>-<trans>` with its `phase` |
| `systems` | the 16 system ids (STR … HVS) with their component, module and circuit ids |
| `modules` | control modules (below) |
| `buses` | CAN buses (below) |
| `terminators` | 120 Ω bus terminators, one object each |
| `gateway` | GWM routing between buses and which buses reach the DLC |
| `connectors` | every device, inline and relay connector with its pins |
| `grounds`, `splices`, `fuses`, `relays` | power distribution and junction points |
| `circuits` | every wire run, as segments between nodes |
| `components` | sensors, actuators, lamps, switches, service ports, SRS and HV parts |
| `pids` | scan-tool data items |
| `test_points` | everywhere a learner can probe |
| `expected_values` | typical values from spec section 9, each with sources |
| `fault_types` | the fault vocabulary |
| `faults` | fault library |
| `scenarios` | worked examples that combine a config with faults |
| `safety` | SRS, HV and general notes attached to scenarios |

## Objects

### Module
```json
{ "id": "GWM", "name": "Serial Data Gateway Module", "buses": ["HS","MS","HS2"],
  "present_if": {}, "phase": "v1", "lost_comm_dtc": "U0146",
  "terminates": ["HS","MS","HS2"], "harness": "IP", "home_system": "NET", "connectors": ["GWM-A"] }
```
`lost_comm_dtc` must exist in OBDex. `dtc_note` explains codes the spec left TBD (DDM U0199, PDM U0200, ACM U0184, PIM U0110, DCDC U0298, OBCM U019B).

### Bus and terminator
```json
{ "id": "HS", "bitrate_kbps": 500, "on_dlc": true, "dlc_pins": [6,14],
  "backbone": ["ECM","SP101","SP201","GWM"], "stubs": {"TCM": "SP101", "DLC": "SP201"},
  "terminators": ["TR-HS-1","TR-HS-2"], "wire": {"H": "YE/BK", "L": "YE"},
  "circuits": {"H": "NET001", "L": "NET002"}, "expected": [{"param": "h_l_resistance_ohm", "ref": "NET-3"}] }
{ "id": "TR-HS-1", "bus": "HS", "module": "ECM", "ohm": 120, "ref": "NET-2", "end": "backbone start" }
```
`backbone` is ordered end to end; the two terminators must sit in the modules at its two ends. Stubs hang off splice packs.

### Connector and pin
```json
{ "id": "INJ1", "kind": "device", "zone": 1, "harness": "ENG", "owner": "INJ1", "cavities": 2,
  "view": "mating face of the device, ...",
  "pins": { "1": {"circuits": ["FUE100"], "role": "IGN-RUN feed"},
            "2": {"circuits": ["FUE201"], "role": "ECM driver (low side)"} } }
```
- `kind`: `device` (owned by a module or component), `inline` (harness to harness, `joins` names the two harnesses), `relay` (ISO mini-relay socket, pins 30/85/86/87).
- Pin references are `<connector>/<pin>`, e.g. `ECM-B/9`, `C101/3`, `BAT/POS`.
- A pin carries one circuit, unless it is marked `"shared": true` (battery posts).
- Harnesses: `ENG` engine, `FRT` front body, `IP` instrument panel, `BODY` floor, `DOOR_L`, `DOOR_R`, `REAR`, `HV`. Crossing a harness boundary always goes through an inline connector: C101 ENG–FRT, C202 FRT–IP (bulkhead), C201 IP–BODY, C501 BODY–REAR, C401/C402 IP–doors, C601 BODY–HV.

### Ground, splice, fuse, relay
```json
{ "id": "G103", "zone": 1, "harness": "ENG", "location": "engine harness ground stud, cylinder head" }
{ "id": "S110", "zone": 1, "harness": "ENG", "kind": "splice", "description": "5VREF-A splice" }
{ "id": "F11", "box": "PDC-U", "rating_a": 15, "supply": "IGN-RUN", "feeds": ["FUE100"] }
{ "id": "K02", "name": "K-FP", "box": "PDC-U", "terminals": {"30": "...", "87": "...", "85": "...", "86": "..."} }
```
Fuse `supply` is `BATT` or `IGN-RUN` (IGN-RUN fuses sit on the bus switched by K08 K-RUN, a design-choice addition to the spec's K01–K07).

### Circuit
```json
{ "id": "STR003", "system": "STR", "function": "start relay output to starter solenoid S",
  "color": "2.0 VT/WH", "feed_type": "IGN-START",
  "segments": [ {"seg": "STR003.1", "from": "K01/87", "to": "C101/3"},
                {"seg": "STR003.2", "from": "C101/3", "to": "STARTER/S"} ],
  "present_if": {"engine": ["I4P","V6D","V8G"]} }
```
- ID = system + 3 digits. One ID end to end through inline connectors and splices; segments are `<id>.<n>`. Branched circuits (shared feeds, CAN stubs) are trees.
- Numbering habit: `x9nn` = module power and ground; `AIR090`–`AIR093` = 5VREF-A/B and SIG-RTN-A/B.
- `color` = size in mm² + base/tracer. Grounds are BK base; `OG` as base is only for HV cable (solid OG).
- `feed_type`: `BATT`, `IGN-RUN`, `IGN-START`, `GND`, `SIG-RTN`, `5VREF`, `signal`, `CAN`, `driver_low_side`, `driver_high_side`, `driver_h_bridge`, `srs_squib`, `HV`.
- `safety`: `["SRS"]` or `["HV"]` where it applies.

### Component
```json
{ "id": "COIL1", "name": "Ignition coil-on-plug, cylinder 1", "type": "coil_cop", "system": "IGN",
  "connector": "COIL1", "present_if": {"engine": ["I4P","V6D","V8G","HEV"]},
  "expected": [ {"param": "primary_resistance_ohm", "ref": "IGN-1", "between": ["1","2"], "condition": "unplugged, room temp"} ] }
```
Parts with no wiring (thermostat, canister, service ports) have no `connector`. `ref` may also be a per-engine object, e.g. the thermostat: `{"I4P": "COL-2", "V8G": "COL-1"}`.

### PID and test point
```json
{ "id": "MAF_GPS", "module": "ECM", "unit": "g/s", "expected_ref": "AIR-1" }
{ "id": "TP-NET-01", "location": "DLC pins 6 to 14", "binds": [{"pin": "DLC/6"}, {"pin": "DLC/14"}],
  "tools": ["dmm_ohm","scope"], "precondition": "battery_disconnected", "expected_ref": "NET-3" }
```
A bind is `{"pin": ...}`, `{"pid": ...}` or `{"component": ..., "part": ...}`. A test point has an `expected_ref` or, for smoke tests and command tests, a `qualitative` healthy description.

### Expected value
```json
{ "id": "AIR-1", "param": "maf_hot_idle", "unit": "g/s", "rule": "about 1 g/s per litre displacement",
  "per_config": {"I4P": {"nominal": 2.0, "healthy": [1.6, 2.4]}},
  "band_note": "+/-20 % band ... is a design choice", "typical": true, "sources": ["S3"], "usable": true }
{ "id": "FUE-7", "param": "gdi_injector_resistance", "unit": "ohm", "healthy": [1.0, 2.0], "typical": true,
  "sources": ["S35"], "source_urls": ["https://www.bosch-motorsport.com/...hdev_6.pdf"], "usable": true }
{ "id": "X-9", "param": "not_yet_sourced", "unit": "V", "typical": true, "sources": [], "source_urls": [],
  "usable": false, "status": "TBD-source" }
```
`source_urls` (since 2026-12-02) is generated from `sources`: the URL of each cited source, so every spec carries its citation. As of 2026-12-02 no expected value is TBD-source.
Value fields used: `nominal`, `min`, `max`, `healthy` [lo, hi], `borderline` [lo, hi] (wider band where sources disagree), `points` (named values), `per_config`, `start_open`/`full_open`, `alt_unit`, `derived_from` (arithmetic from another value; the source is still cited).

### Fault
```json
{ "id": "F-NET-GWM-01", "type": "module_offline", "applies_to": {}, "target": {"module": "GWM"},
  "params": {"mode": ["unplugged","internal_failure"]},
  "dtcs": [ {"code": "U0146", "set": "required"}, {"code": "U0100", "set": "possible", "note": "..."} ],
  "symptoms_extra": ["..."],
  "effects": [ {"tp": "TP-NET-01", "when": "mode=unplugged", "reading": {"value": 120, "unit": "ohm"},
                "basis": "sourced", "ref": "NET-4"} ],
  "solution_path": ["TP-NET-01","TP-NET-02"], "repair": "..." }
```
- `target` is one of `component`, `circuit`, `module`, `bus`, `connector`.
- DTC entries may carry `if` (a presence rule, e.g. bank-2 code only on V6D/V8G) or `if_param` (e.g. leak size picks P0456 vs P0442). `set` is `required` or `possible`.
- `symptoms_extra` adds the customer complaint to the OBDex symptoms of the codes set.
- Effect `basis`: `sourced` (the reading is the sourced value itself), `generated` (a scenario number chosen by us and judged against `ref`, e.g. 1.2 V drop vs the 0.3 V guide), `qualitative` (text, no number). Every numeric effect needs a `ref` to a usable value or its own `sources`. `per_config` replaces `reading` when the number differs by engine.

### Scenario
```json
{ "id": "SCN-002", "example": 2, "config": "GDP-V6D-AWD-AT", "faults": ["F-NET-GWM-01"],
  "params": {"mode": "unplugged"}, "dtcs": ["U0146","U0100","U0140"], "key_readings": ["..."] }
```
The five scenarios are the spec's worked examples (section 8). The fault engine (step 4) will generate many more from the fault library.

## What `validate.py` checks
1. The JSON parses and every top-level key is there; no duplicate ids.
2. Naming follows the spec: circuit, ground, splice, inline connector, fuse, relay and test-point id patterns; zone digits match.
3. Wire colours use the spec's codes; solid orange only on HV circuits; grounds have a BK base.
4. Every reference resolves: module connectors and buses, bus backbones/stubs/terminators, circuit segment nodes (pins declared on their connector and agreeing with it), test-point binds, PIDs, expected-value refs, fault targets, scenario configs and faults, system membership.
5. Every circuit is one connected path or tree; every claimed pin is actually reached.
6. Every DTC (module lost-comm codes, fault codes, scenario codes) exists in `data/obdex/gidipea-dtc-en.json`.
7. Every expected value has at least one known source, or is `usable: false` with `status: TBD-source`. Faults and DTC rules may not point at TBD values (error); components and test points may (warning).
8. Each bus has exactly two terminators at its backbone ends and computes to about 60 Ω (inside NET-3).
9. The config list matches the drive and transmission rules; future engines/transmissions are marked future.
10. For every v1 config, no present circuit segment lands on a device that is absent in that config.
11. Scenario faults apply to the scenario config, its test points exist there, and its DTCs are ones its faults can set on that config.
12. SRS and HV parts and circuits carry their safety flags; the disclaimer and safety notes are present; no source uses a banned domain.
