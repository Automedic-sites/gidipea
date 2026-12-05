# The Gidipea Reference Vehicle ("the Gidipea car") — Spec v1

Status: spec for ROADMAP "Gidipea Reference Vehicle" step 1. Written 2026-12-01.
Next: step 2, `vehicle/gidipea-car.json` (outline in §11).

## 0. Ground rules

1. **Brand-neutral.** The Gidipea car is no real make or model. It mixes layouts that are common across many makes (two-bus CAN with a gateway, coil-on-plug, returnless fuel, etc.). Names come from **SAE J1930** generic terms and **SAE J2012** DTC titles, not from any OEM.
2. **No OEM manuals.** Nothing is copied from factory service information, OEM wiring diagrams, or OEM-manual mirror sites (lemon-manuals.la and similar are banned as sources). Every schematic is generated from our own JSON in our own notation (§7).
3. **Every number has a source.** Expected values in §9 cite a public, manufacturer-neutral source (SAE/EPA/NHTSA/ASE, test-equipment makers, trade magazines, textbooks). Ranges are **typical, not specs**. Anything not yet sourced is marked `TBD-source` and must not ship in a scenario until filled.
4. **Design choices are labelled.** Things we simply decided (displacements, connector numbers, which module terminates the bus) are marked *design choice*. They are ours, not facts about real cars.
5. **Safety notes travel with the data.** SRS and high-voltage (HV) items always carry the safety notes from `data/obdex/README.md` and §5.6.
6. Learner-facing text always says: *"Educational model. Real vehicles differ: follow the manufacturer's procedure and specs."*

---

## 1. Configurations

A configuration is one engine + one drive layout + one transmission (+ body options). Config ID format: `GDP-<engine>-<drive>-<trans>` e.g. `GDP-I4P-FWD-CVT`.

### 1.1 Engines (propulsion)

| Code | Description | Fuel / air | Banks | Phase |
|---|---|---|---|---|
| `I4P` | 2.0 L inline-4, naturally aspirated | Port fuel injection (PFI), MAF + MAP | 1 | v1 |
| `V6D` | 3.5 L V6, naturally aspirated | Dual injection (PFI + GDI), MAF + MAP | 2 | v1 |
| `V8G` | 5.0 L V8, naturally aspirated | Gasoline direct injection (GDI), MAF + MAP | 2 | v1 |
| `HEV` | `I4P` engine + traction motor + HV pack | PFI + HV system | 1 | later |
| `EV4` | Battery-electric, 400 V class | HV only (no engine) | – | later |
| `EV8` | Battery-electric, 800 V class | HV only | – | later |

*Design choice:* displacements were chosen so the MAF rule of thumb (§9) gives clean teaching numbers. All v1 engines are naturally aspirated because the 1 g/s-per-litre rule is a poor fit for boosted engines (turbo trims can come later with their own sourced values).

### 1.2 Drive layouts and transmissions

| Drive | Allowed engines | Extra hardware |
|---|---|---|
| `FWD` | I4P, V6D, HEV, EV4 | – |
| `RWD` | V6D, V8G, EV4, EV8 | – |
| `AWD` | all | AWD coupling + AWD module (on-demand rear) |
| `4WD` | V6D, V8G | Transfer case + TCCM (2H/4H/4L) |

| Trans | Allowed engines | Control module |
|---|---|---|
| `AT` (planetary automatic) | I4P, V6D, V8G | TCM |
| `MT` (manual, 6-speed) | I4P, V8G | none (CPP + neutral switches to ECM) |
| `DCT` (dual-clutch) | I4P | TCM (clutch actuators) |
| `CVT` | I4P | TCM |
| `eCVT` (power-split) | HEV | HPCM controls |
| `1SPD` (single reduction) | EV4, EV8 | motor inverter / VCU |

### 1.3 What changes per configuration

| System | I4P | V6D | V8G | HEV | EV4/EV8 |
|---|---|---|---|---|---|
| Starting | 12 V starter | 12 V starter | 12 V starter | motor-generator start | none |
| Charging | alternator (ECM-controlled) | alternator | alternator | DC/DC from HV | DC/DC from HV |
| Ignition | 4 COP coils | 6 COP | 8 COP | 4 COP | – |
| Injection | 4 PFI | 6 PFI + 6 GDI, HP pump | 8 GDI, HP pump | 4 PFI | – |
| O2 / fuel trim | B1S1, B1S2 | B1/B2 S1+S2 | B1/B2 S1+S2 | B1S1, B1S2 | – |
| EVAP | yes | yes | yes | yes (sealed tank, see note) | – |
| Cooling | engine loop | engine loop | engine loop | engine + inverter loop | pack + inverter loop |
| Modules on HS2-CAN | – | – | – | BECM, PIM, DCDC, HPCM | BECM, PIM, DCDC, OBCM, VCU |
| Trans module | per §1.2 | per §1.2 | per §1.2 | in HPCM | in VCU/PIM |

Bank-dependent items (V6D, V8G) double: O2 sensors, fuel-trim PIDs, cam actuators, and the matching DTCs (P0171 **and** P0174, etc.).
*HEV EVAP note:* ordinary hybrids keep a normal vented EVAP system; plug-in hybrids use a sealed tank with an isolation valve and a pump-based leak check (EVAP-4, [S42]; relief pressures are one maker's example, labelled typical).

---

## 2. System list (v1, all trims unless noted)

Each system has an ID used in the JSON and in schematic sheet names.

| ID | System | Key components |
|---|---|---|
| `STR` | Starting | battery, starter + solenoid, start relay (K-START), ignition/start input to BCM, PNP/CPP switch |
| `CHG` | Charging | alternator with ECM field control, battery current/temperature sensor (BCS), main fuse |
| `IGN` | Ignition (COP) | one coil-on-plug per cylinder, CKP, CMP (per bank), knock sensor(s) |
| `FUE` | Fuel delivery & injection | tank module (pump, sender), fuel pump control, PFI rail + injectors, GDI HP pump + rail pressure sensor + injectors (V6D/V8G) |
| `AIR` | Intake / air metering | air filter, MAF (with IAT), electronic throttle body (TP1/TP2), MAP, PCV |
| `EVP` | EVAP | charcoal canister, purge valve (N.C.), vent valve (N.O.), fuel-tank pressure sensor, fuel cap/capless filler, **service/smoke port** |
| `EXH` | Exhaust/emissions | upstream O2 (B1S1/B2S1), downstream O2 (B1S2/B2S2), three-way catalyst(s) |
| `COL` | Cooling | water pump, wax thermostat, radiator, pressure cap/degas bottle, electric fan(s) via fan relay/controller, ECT sensor(s) |
| `LGT` | Lighting | headlamps (low/high), park/tail, stop, turn/hazard, reverse, interior; BCM-driven outputs |
| `BDY` | Body / BCM | BCM, door modules (DDM/PDM), power locks/windows, wipers, horn, keyless entry/immobilizer |
| `NET` | Networks | HS-CAN, MS-CAN, HS2-CAN (EV/HEV), gateway (GWM), DLC |
| `BRK` | Brakes / ABS | hydraulic modulator + EBCM, 4 wheel-speed sensors, brake-pedal switch, booster (vacuum on ICE / electric on HEV-EV) |
| `STE` | Steering / suspension | EPS (column or rack) with PSCM, steering-angle sensor (SAS), conventional springs/dampers (no active suspension in v1) |
| `DRV` | Driveline | trans + TCM, AWD coupling/AWD module, or transfer case/TCCM |
| `SRS` | Restraints | RCM, front airbags, clock spring, belt pretensioners, crash sensors (**safety-flagged**) |
| `HVS` | High-voltage (HEV/EV) | HV pack + BECM, contactors, service disconnect, HVIL, inverter/PIM, motor(s), DC/DC, OBCM, charge port, HV A/C compressor/heater (**safety-flagged**) |

### 2.1 EVAP smoke-test ports
- `EVP-SP1`: service port on the purge line near the purge valve (green-capped in our art, *design choice*).
- `EVP-SP2`: fuel filler neck (cap off / capless adapter).
- Scenario rule: EVAP smoke tests use a low-pressure EVAP-rated machine with inert gas (§9, row EVAP-3).

### 2.2 Intake metering
All v1 engines carry **both** MAF and MAP (a common modern layout): MAF for fuel calculation, MAP for load/diagnosis. This lets scenarios teach MAF-vs-MAP rationality checks (P0101, P0106).

---

## 3. Module list

Names follow SAE J1930 / SAE J2012 wording so that U-codes in the OBDex file match module names one-to-one.

| Abbr | Name | Bus | Present on | Matching lost-comm DTC |
|---|---|---|---|---|
| ECM | Engine Control Module | HS-CAN | ICE + HEV | U0100 |
| TCM | Transmission Control Module | HS-CAN | AT, DCT, CVT | U0101 |
| EBCM | Electronic Brake Control Module (ABS) | HS-CAN | all | U0121 |
| PSCM | Power Steering Control Module | HS-CAN | all | U0131 |
| RCM | Restraints Control Module | HS-CAN | all | U0151 |
| AWDM | Four-Wheel Drive Clutch Control Module (AWD) | HS-CAN | AWD | U0114 |
| TCCM | Transfer Case Control Module | HS-CAN | 4WD | U0102 |
| GWM | Serial Data Gateway Module | HS + MS (+ HS2) | all | U0146 |
| BCM | Body Control Module | MS-CAN | all | U0140 |
| IPC | Instrument Panel Cluster | MS-CAN | all | U0155 |
| HVAC | HVAC Control Module | MS-CAN | all | U0164 |
| DDM / PDM | Driver / Passenger Door Module | MS-CAN | all | `TBD` (check OBDex) |
| ACM | Audio/infotainment Control Module | MS-CAN | all | `TBD` |
| BECM | Battery Energy Control Module | HS2-CAN | HEV, EV | U0111 |
| HPCM | Hybrid/EV Powertrain Control Module | HS2-CAN (+HS) | HEV | U0293 |
| VCU | Vehicle Control Unit (EV supervisor; same role as HPCM) | HS2-CAN (+HS) | EV | U0293 |
| PIM | Power Inverter Module (motor control) | HS2-CAN | HEV, EV | `TBD` |
| DCDC | DC/DC Converter Module | HS2-CAN | HEV, EV | `TBD` |
| OBCM | On-Board Charger Module | HS2-CAN | EV | `TBD` |

*Design choices:* separate ECM + TCM (not a combined PCM) so learners see two powertrain nodes; the GWM is a stand-alone module (some makers put the gateway in the cluster or BCM, which is also common — see MOTOR article [S12]).

---

## 4. Network topology

### 4.1 Buses

| Bus | Bit rate | Role | On DLC? |
|---|---|---|---|
| HS-CAN | 500 kbit/s | powertrain, chassis, safety | yes, pins 6 (H) / 14 (L) |
| MS-CAN | 125 kbit/s | body/comfort | yes, pins 3 (H) / 11 (L) — *design choice* (J1962 leaves 3/11 to the maker) |
| HS2-CAN | 500 kbit/s | HV/EV domain | **no** — reached only through the GWM (teaches gateway routing) |

Two-speed split with a gateway between them is a widespread real layout (500 kbit/s powertrain + 125 kbit/s body with a gateway node) [S12][S13]. HS2 at 500 kbit/s is a *design choice*.

### 4.2 Physical layer (ISO 11898-2 high-speed CAN, used on all three buses)
- Twisted pair, backbone + short stubs to each module.
- **Two 120 Ω terminators per bus, one at each end of the backbone → 60 Ω measured H-to-L with the bus unpowered** [S10][S12].
- Recessive: CAN-H ≈ CAN-L ≈ 2.5 V; dominant: CAN-H ≈ 3.5 V, CAN-L ≈ 1.5 V (nominal) [S11].

*Design choice — terminator locations:*

| Bus | Terminator 1 | Terminator 2 |
|---|---|---|
| HS-CAN | ECM (far front) | GWM |
| MS-CAN | BCM | GWM |
| HS2-CAN | BECM | GWM |

The GWM therefore holds three terminators (one per bus). Unplugging the GWM opens all three buses to one terminator each → ≈120 Ω on HS and MS at the DLC. This is a deliberate teaching trap.

### 4.3 Topology diagram

```
                         DLC (J1962)
                   pin6/14 |   | pin3/11
 HS-CAN 500k               |   |                 MS-CAN 125k
 [ECM]*--+------+------+---+   +---+------+------+------+------*[BCM]
         |      |      |   |       |      |      |      |
       [TCM] [EBCM] [PSCM] |     [IPC] [HVAC] [DDM]  [PDM]  [ACM]
         |      |          |
       [RCM] [AWDM/TCCM]   |
                           |
                     +-----+-----+
                     |   GWM *** |  (* = 120 Ω terminator, one per bus)
                     +-----+-----+
                           |
 HS2-CAN 500k (HEV/EV) ----+------+------+------+------*[BECM]
                         [HPCM/VCU] [PIM] [DCDC] [OBCM]
```

### 4.4 Network fault signatures (used by the fault engine)

| Condition (measured H-L at DLC, battery disconnected) | Reading | Source |
|---|---|---|
| Healthy | ≈60 Ω (typical acceptable 54–67 Ω) | [S12] |
| One terminator missing or backbone open on one side | ≈120 Ω | [S12] |
| CAN-H shorted to CAN-L | near 0 Ω (<5 Ω) | [S12] |
| Both sides open | open circuit (OL) | [S12] |
| Three terminators (wrong part fitted) | ≈40 Ω (three 120 Ω in parallel; arithmetic) | Ohm's law |

---

## 5. Power distribution, grounds, and safety domains

### 5.1 Power sources and feeds (design choices)
- `B+` battery positive → mega fuse `MF1` → underhood power distribution centre `PDC-U`.
- `PDC-U` feeds the cabin fuse block `PDC-I` and high-current loads (fans, ABS pump, EPS).
- Feed types used on every module pin: `BATT` (always hot), `IGN-RUN`, `IGN-START`, `ACC`, `GND`, `SIG-RTN` (sensor return, never chassis ground), `5VREF`.

### 5.2 Fuses and relays
- Underhood fuses `F01`–`F49`, cabin fuses `F50`–`F99`, mega/maxi fuses `MF1`–`MF4`.
- Relays `K01`–`K30` (K-prefix), each named by job too: `K01 K-START`, `K02 K-FP` (fuel pump), `K03 K-FAN1`, `K04 K-FAN2`, `K05 K-ECM-PWR`, `K06 K-HORN`, `K07 K-AC`.
- Fuse ratings for the JSON are *design choices* sized to load; they are not claims about any real car.

### 5.3 Grounds
- `G1xx` engine compartment, `G2xx` instrument panel, `G3xx` body/floor, `G4xx` doors, `G5xx` rear/trunk, `G6xx` HV/EV zone (12 V grounds only; the HV system is isolated from chassis).
- Ground straps: `G100` battery−→body, `G101` engine→body, `G102` trans→body.

### 5.4 Splices
- `S1xx`…`S6xx` use the same zone digit as grounds/connectors. CAN backbones may use splice packs `SP2xx` (in-harness star points) — *design choice* to teach "unplug the splice pack" isolation.

### 5.5 Sensor references
- `5VREF-A/B` from ECM; each sensor's low side returns on `SIG-RTN-A/B`. A shorted 5 V reference takes down every sensor on that rail — a classic multi-code scenario.

### 5.6 Safety domains (always carried into scenarios)
- **SRS:** never back-probe or ohm-test squib circuits; disarm per procedure; OBDex SRS safety notes ride along.
- **HV (HEV/EV):** HV is > 60 V DC / > 30 V AC rms [S19]; all HV cable is **orange** [S20]; scenario steps require PPE, service-disconnect removal, wait time, and absence-of-voltage verification before any HV measurement. Learners never "probe" live HV in the simulator without the lock-out sequence.

---

## 6. Wiring and connector naming convention (Gidipea notation)

All names are ours. They are short, sortable, and readable aloud in a lesson.

### 6.1 Connectors
- **Inline (harness-to-harness):** `C` + zone digit + two digits. `C1xx` engine bay, `C2xx` instrument panel, `C3xx` body/floor, `C4xx` doors, `C5xx` rear, `C6xx` HV zone. Example: `C201` = IP-to-body inline.
- **Device connectors:** `<device>-<letter>`. Example: `ECM-A`, `ECM-B`, `BCM-C`, `INJ3` (injector cylinder 3), `COIL5`, `MAF`, `WSS-LF`.
- **Pin reference:** `<connector>/<pin>`. Example: `ECM-A/23`, `C201/7`. Pins are numbered 1…n left-to-right, top row first, viewed from the **mating face of the device** (*design choice*, stated on every sheet).
- **HV connectors:** `HV1`… with an orange outline in schematics.

### 6.2 Circuits
- Circuit ID = system ID + 3 digits: `IGN101` (coil 1 control), `FUE210` (injector 3 control), `NET001` (HS-CAN H), `NET002` (HS-CAN L). One circuit ID is kept end-to-end through inline connectors and splices; the segment between two nodes is `<circuit>.<n>`.

### 6.3 Wire colours
- Codes: `BK` black, `BN` brown, `RD` red, `OG` orange, `YE` yellow, `GN` green, `BU` blue, `VT` violet, `GY` grey, `WH` white, `PK` pink, `LG` light green, `TN` tan.
- Two colours = base/tracer: `GN/WH`. Size prefix in mm²: `0.5 GN/WH`.
- House rules (*design choices*): grounds `BK` base; unfused battery feeds `RD`; IGN-RUN feeds `PK`; sensor returns `BN/…`; 5 V refs `GY/…`; HS-CAN `YE/BK`(H) + `YE`(L) twisted; MS-CAN `WH/BU`(H) + `WH`(L) twisted; HS2-CAN `GN/BK`(H) + `GN`(L) twisted.
- `OG` solid orange is **reserved for HV cable only** (real-world convention [S20]); 12 V wires may use orange only as a tracer.

### 6.4 Schematic sheet naming
`<system>-<nn>` e.g. `IGN-01 Coil power & control`, `NET-01 HS-CAN backbone`. Sheets are generated from the JSON (step 3) in the site palette.

---

## 7. Test points

Every place a learner can put a probe is a **test point** with a stable ID: `TP-<system>-<nn>`, bound to a pin or splice.

| Example ID | Location | Typical tool |
|---|---|---|
| `TP-STR-01` | battery posts | DMM V, load tester |
| `TP-STR-03` | B+ post → starter stud (voltage drop) | DMM V (cranking) |
| `TP-CHG-01` | battery posts, engine running | DMM V |
| `TP-NET-01` | DLC pins 6–14 | DMM Ω (battery off), scope |
| `TP-NET-02` | DLC pins 3–11 | DMM Ω |
| `TP-FUE-05` | `INJ1` pins 1–2 (unplugged) | DMM Ω |
| `TP-IGN-02` | `COIL1` primary pins | DMM Ω / scope |
| `TP-AIR-01` | MAF PID | scan tool g/s |
| `TP-EVP-01` | `EVP-SP1` | smoke machine |
| `TP-EXH-01` | B1S1 signal PID | scan tool / scope V |

Each test point lists: allowed tools, preconditions (key off / KOEO / KOER / cranking / battery disconnected), and the expected-value reference from §9.

---

## 8. How scenarios use the car

A **scenario** = `config` + `fault(s)` + `symptoms` + `DTCs` + `readings` + `solution path`.

1. **Config** — a config ID from §1 (e.g. `GDP-V6D-AWD-AT`).
2. **Injected fault(s)** — from a fault library keyed to components/circuits: `open`, `short_to_ground`, `short_to_power`, `high_resistance(Ω)`, `component_internal(mode)`, `mechanical(type)` (vacuum leak at node X, stuck-open thermostat, cracked EVAP hose, missing terminator, etc.).
3. **DTCs** — taken from `data/obdex/gidipea-dtc-en.json` (9,533 generic codes). A fault declares which codes it can set; the scenario copies `title`, `causes`, `symptoms`, `mil`, `limp_mode`, `related` straight from OBDex so learner text matches the code database. Bank-2 configs get bank-2 codes automatically (P0171→P0174).
4. **Symptoms** — union of OBDex symptoms for the set codes and the fault's own symptom list (customer complaint text).
5. **Readings** — for every test point, the fault engine returns a reading: the healthy value from §9 unless the fault changes it, in which case the fault's rule computes it (e.g. `missing_terminator(GWM)` → TP-NET-01 = 120 Ω; `vacuum_leak` → MAF below displacement rule + positive fuel trim).
6. **Solution path** — the minimum test sequence that proves the fault, plus the repair; scoring rewards fewer wasted tests.
7. **Safety** — SRS/HV notes from OBDex and §5.6 are attached automatically when the config or fault touches those systems.

### Worked examples (summaries)

| # | Config | Fault | Codes (OBDex) | Key readings |
|---|---|---|---|---|
| 1 | `GDP-I4P-FWD-CVT` | unmetered air leak after MAF | P0171 | MAF ≈1.4 g/s at hot idle on a 2.0 L (below the ≈2 g/s rule); total fuel trim well above +10 % at idle, improving at 2,500 rpm |
| 2 | `GDP-V6D-AWD-AT` | GWM unplugged/failed | U0146, U0100, U0140 (varies by module) | DLC 6–14 ≈120 Ω, DLC 3–11 ≈120 Ω |
| 3 | `GDP-V8G-RWD-AT` | thermostat stuck open | P0128 | ECT never reaches rating; heater weak |
| 4 | `GDP-I4P-FWD-MT` | high resistance in B+ cable | P0562 (possible) | slow crank; voltage drop B+ post→starter stud > guideline while cranking |
| 5 | `GDP-V6D-FWD-AT` | EVAP vent hose cracked | P0456 / P0442 | smoke exits at hose; purge/vent commands OK |

(Example 1's 1.4 g/s mirrors the real known-good/leak comparison in MOTOR's Corolla test [S3]; scenario numbers are generated, then sanity-checked against §9.)

---

## 9. Key expected values (typical, sourced)

All values are **typical ranges for teaching**, not specifications for any vehicle. Where sources disagree, both are shown and the JSON uses the narrower "healthy" band with the wider band as "borderline".

### 9.1 12 V battery, starting, charging

| ID | Item | Typical value | Conditions | Source |
|---|---|---|---|---|
| BAT-1 | Rest voltage, full charge (flooded) | ≈12.6 V | rested, no load | [S1][S2] |
| BAT-2 | Rest voltage ≈75 % / ≈50 % SOC | ≈12.4 V / ≈12.2 V | rested | [S1][S2] |
| BAT-3 | Rest voltage, full (AGM) | ≈12.8 V or higher | rested | [S5] |
| BAT-4 | Load test pass | ≥9.6 V after 15 s at ½ CCA | battery ≥ 70 °F (21 °C); lower limit when colder | [S6] |
| CHG-1 | Charging voltage, engine running | 13.7–14.7 V (Fluke); 13.5–14.7 V (others) | conventional regulation; smart-charge systems may run outside this on purpose | [S1][S4] |
| BAT-5 | Parasitic draw after modules sleep | ≤ 50 mA (rule of thumb when no spec) | key off, modules asleep | [S7] |
| STR-1 | Voltage drop, starter positive side | ≈0.3 V or less | cranking | [S8] |
| STR-2 | Voltage drop, starter ground side | ≈0.2 V or less | cranking | [S8] |
| GEN-1 | Max drop guide: connection / wire / switch | 0.00 V / 0.20 V / 0.30 V | circuit loaded | [S9] |

### 9.2 Ignition and fuel

| ID | Item | Typical value | Conditions | Source |
|---|---|---|---|---|
| IGN-1 | Coil primary resistance | 0.4–2 Ω | coil unplugged, room temp | [S14] |
| IGN-2 | Coil secondary resistance | 5,000–20,000 Ω | coil unplugged | [S14] |
| FUE-1 | Injector, high-impedance (saturated) | 12–16 Ω | unplugged | [S15] |
| FUE-2 | Injector, low-impedance (peak-and-hold) | 1–4 Ω | unplugged | [S15] |
| FUE-3 | PFI fuel pressure | 3–7 bar (≈44–102 psi) | engine running | [S16] |
| FUE-4 | GDI rail pressure | 50–250 bar (lecture range); systems up to 350 bar exist | engine running, varies with load | [S16][S17] |
| FUE-5 | Fuel trim, healthy total (STFT+LTFT) | within ±10 % | closed loop, warm | [S3] |
| FUE-6 | Lean/rich code threshold | ≈±25 % (maker-calibrated) | – | [S18] |

*Design choice:* I4P and V6D port injectors are high-impedance (FUE-1). GDI injectors are solenoid type, about 1–2 Ω (FUE-7, [S35]); do not apply the 12–16 Ω port band or FUE-2 to them.

### 9.3 Air, exhaust, EVAP

| ID | Item | Typical value | Conditions | Source |
|---|---|---|---|---|
| AIR-1 | MAF at hot idle (rule of thumb) | ≈1 g/s per litre displacement → I4P ≈2, V6D ≈3.5, V8G ≈5 g/s | warm, idle, accessories off, NA engine | [S3] |
| AIR-2 | Manifold vacuum at idle | 18–22 inHg | sea level to 1,000 ft; ≈1 inHg less per 1,000 ft | [S21] |
| AIR-3 | MAP at idle (derived from AIR-2) | ≈27–40 kPa abs | = 101.3 kPa − (18–22 inHg × 3.386); arithmetic, not a separate source | [S21] |
| AIR-4 | MAP key-on engine-off | = barometric (≈101 kPa at sea level) | KOEO | [S22] |
| EXH-1 | Narrowband O2 (upstream) | switches ≈0.1–0.9 V, crosses ≈0.45 V | closed loop | [S23] |
| EVAP-1 | Federal OBD leak detection | 0.040 in orifice | older federal rule | [S24] |
| EVAP-2 | Very-small-leak detection | 0.020 in orifice (MY2017+ federal; CARB earlier); DTC e.g. P0456 | – | [S24][S25] |
| EVAP-3 | Smoke-machine EVAP test pressure | ≈0.5 psi (≈13 inH2O), inert gas (N2/CO2) | EVAP mode | [S26] |

### 9.4 Cooling

| ID | Item | Typical value | Source |
|---|---|---|---|
| COL-1 | Thermostat "180 °F" | starts to open 180 °F (82 °C), fully open ≈200 °F (93 °C) | [S27] |
| COL-2 | Thermostat "195 °F" | starts to open 195 °F (91 °C), fully open ≈215 °F (102 °C) | [S27] |
| COL-3 | Pressure-cap rating | typically 13–16 psi | [S28] |
| COL-4 | Boiling-point rise | ≈3 °F per psi of system pressure | [S29] |

*Design choice:* I4P and V6D use 195 °F thermostats; V8G uses 180 °F (gives scenarios two different P0128 thresholds).

### 9.5 Network and DLC

| ID | Item | Typical value | Source |
|---|---|---|---|
| NET-1 | HS-CAN / MS-CAN bit rates | 500 kbit/s / 125 kbit/s | [S12][S13] |
| NET-2 | Terminators | 2 × 120 Ω per bus, one at each end | [S10] |
| NET-3 | H-L resistance, healthy | ≈60 Ω (54–67 Ω acceptable) | [S10][S12] |
| NET-4 | H-L resistance, one end open | ≈120 Ω | [S12] |
| NET-5 | Bus voltages | recessive 2.5/2.5 V; dominant ≈3.5 V (H) / ≈1.5 V (L) | [S11] |
| NET-6 | DLC pins | 4 chassis GND, 5 signal GND, 6 CAN-H, 14 CAN-L, 16 battery +; 1/3/8/9/11/12/13 maker-discretionary | [S30] |

### 9.6 HV (later trims)

| ID | Item | Typical value | Source |
|---|---|---|---|
| HV-1 | xEV pack voltage range | typically 100–400 V DC; up to 800 V DC in newer BEVs | [S19] |
| HV-2 | "High voltage" threshold | > 60 V DC or > 30 V AC rms | [S19] |
| HV-3 | HV cable identification | orange outer covering | [S20] |
| HV-4 | Pack nominal for HEV / EV4 / EV8 | design values inside HV-1: HEV 200 V, EV4 400 V, EV8 800 V (tier split is a teaching simplification) | [S19] |
| HV-5 | Isolation resistance minimum | ≥ 100 Ω/V DC, ≥ 500 Ω/V AC (and at the AC charge inlet); e.g. 400 V DC → 40 kΩ; meter ≥ 10 MΩ | [S40] |

### 9.7 Sensor, idle and starter values (sourced 2026-12-02, see `vehicle/SOURCED-SPECS-2026-12-02.md`)

| ID | Item | Typical value | Source |
|---|---|---|---|
| SEN-1 | 5 V sensor reference | 5.0 V nominal; 4.75–5.25 V accepted (5 V ±5 %) | [S31][S32][S33] |
| SEN-2 | Sensor ground drop | under about 0.6 V | [S32] |
| IDLE-1 | Warm idle | 600–1000 rpm (no load); per-engine scenario value is a design pick inside it | [S34][S33] |
| TPS-1 | Throttle / pedal voltages | single-track 0.5 V closed / 4.5 V WOT; TP1 4.5→0.5 V, TP2 0.5→4.5 V (sum 5.0 V); APP1 0.5→3.5 V, APP2 1.5→4.5 V | [S32][S33] |
| THERM-1 | ECT/IAT NTC curve | 3,511 Ω at 20 °C … 178 Ω at 100 °C; with 5 V pull-up 3.89 V at 20 °C, 1.25 V at 80 °C, 0.75 V at 100 °C | [S39][S32] |
| FUE-7 | GDI injector (solenoid) | 1.0–2.0 Ω; ~65 V boost, 2.6–3.6 A hold | [S35] |
| STR-3 | Starter draw, max allowed | 4-cyl 150–185 A, 6-cyl 160–200 A, 8-cyl 185–250 A (normally under 100 / 125 / 150 A) | [S36] |
| WSS-1 | Wheel speed sensor | active 2-wire: 7 mA low / 14 mA high (error < 3.9 mA); passive example ≥ 0.8 V AC at ~5 mph | [S37][S38][S41] |
| EVAP-4 | Hybrid EVAP | HEV vented; PHEV sealed tank + isolation valve + pump leak check (0.020 in) | [S42] |

Still unsourced: an exact 4.8–5.2 V band, ISO 6469-3 isolation numbers, a per-engine idle table, a passenger-car passive WSS volts-vs-speed curve, and the PHEV/BEV voltage split.

---

## 10. Sources

Retrieved 2026-12-01. Manufacturer-neutral or standards bodies, test-equipment makers, trade press, textbooks. No OEM service manuals.

- [S1] Fluke, "How to Measure Battery Voltage with a Multimeter" — https://www.fluke.com/en-us/learn/blog/digital-multimeters/how-to-test-a-battery-with-a-multimeter
- [S2] Crown Battery, open-circuit voltage vs state-of-charge chart — https://www.crownbattery.com/hs-fs/hub/435823/file-2580924738.pdf
- [S3] MOTOR Magazine, "Driveability Corner: Unmetered Air Leaks" (Oct 2005) — https://www.motor.com/magazine-summary/driveability-corner-october-2005/ (1 g/s per litre at hot idle; normal fuel trim ±10 %)
- [S4] Apex TechNation, "Charging System Diagnosis" (13.5–14.7 V; smart charging caveat) — https://apextechnation.com/articles/diagnosing-charging-system-concerns
- [S5] MK Battery, OCV vs SOC (flooded/gel/AGM) — https://mkbattery.com/wp-content/uploads/2024/01/Open_Circuit_Voltage_vs_State_of_Charge_2-10-1.pdf
- [S6] DENSO, "Visual & Performance Testing for Starters & Alternators" (½ CCA, 15 s, 9.6 V at 70 °F) — https://densoautoparts.com/battery-visual-inspection-performance-testing-for-starters-alternators
- [S7] MOTOR Magazine, "Quelling Quiescent Current Consumption" (50 mA rule of thumb) — https://www.motor.com/magazine-summary/quelling-quiescent-current-consumption/
- [S8] Fluke, "How to Check Starter Circuit Voltage Drop with a Multimeter" — https://www.fluke.com/en-us/learn/blog/digital-multimeters/how-to-check-starter-circuit-voltage-drop-with-a-multimeter
- [S9] Fluke app note 2418158, "Diagnosing voltage drop" — https://media.fluke.com/d2ea9167-56d8-4bc4-b4cb-b1060066c4e0_original%20file.pdf
- [S10] Kvaser, "How to test if your CAN termination works correctly" — https://kvaser.com/developer-blog/how-to-test-your-can-termination-works-correctly
- [S11] Texas Instruments SLLA109A, "A System Evaluation of CAN Transceivers" (bus states 3.5/2.5/1.5 V) — https://www.ti.com/lit/an/slla109a/slla109a.pdf
- [S12] MOTOR Magazine, "A New Twist on Network Diagnosis" (HS 500 / MS 125 kbps, gateway, 60 Ω, 54–67 Ω, 120 Ω open, <5 Ω short) — https://www.motor.com/magazine-summary/new-twist-network-diagnosis
- [S13] Johansson, Törngren, Nielsen (KTH), "Vehicle Applications of Controller Area Network" (500 kbps powertrain / 125 kbps body + gateway) — https://people.kth.se/~kallej/papers/can_necs_handbook05.pdf
- [S14] Delphi Technologies, "How to service ignition coils" (primary 0.4–2 Ω, secondary 5,000–20,000 Ω) — https://www.delphiautoparts.com/resource-center/article/how-to-service-ignition-coils ; cross-check HELLA 0.2–3.0 Ω / 5–20 kΩ — https://www.hella.com/techworld/us/technical/car-electronics-and-electrics/check-ignition-coil
- [S15] Fluke, "How to Measure Fuel Injector Pulse Width and Resistance" (12–16 Ω / 1–4 Ω) — https://www.fluke.com/en-us/learn/blog/digital-multimeters/how-to-measure-fuel-injector-pulse-width-and-resistance-with-a-multimeter
- [S16] MIT OCW 2.61 Internal Combustion Engines, Lecture 7 (PFI 3–7 bar, GDI 50–250 bar) — https://ocw.mit.edu/courses/2-61-internal-combustion-engines-spring-2017/ea6fff400434e4163a91c1579ccf7236_MIT2_61S17_lec7.pdf
- [S17] Bosch Mobility, Gasoline direct injection (rail up to 350 bar, supply up to 6 bar) — https://www.bosch-mobility.com/en/solutions/powertrain/gasoline/gasoline-direct-injection
- [S18] Vehicle Service Pros, "Fuel trim: How it works" (±25 % sets MIL) — https://www.vehicleservicepros.com/industry-news/article/53089900/fuel-trim-how-it-works-and-how-to-make-it-work-for-you-2015-02-11
- [S19] ASE, xEV High-Voltage Electrical Safety Standards v2.1 (100–400 V typical, up to 800 V; > 60 V DC / > 30 V AC) — http://www.ase.com/wp-content/uploads/ASE_xEV_Electrical_Safety_Standards_Industry.pdf
- [S20] 49 CFR 571.305a S6.1.2 (orange HV cable covering) — https://www.ecfr.gov/current/title-49/section-571.305a
- [S21] MOTOR Magazine, "Mastering the Basics — Reading a Vacuum Gauge" (18–22 inHg; altitude table) — https://www.motor.com/magazine-summary/mastering-the-basics-reading-a-vacuum-gauge
- [S22] MOTOR Magazine, "Driveability Corner: How MAP Systems Work" (KOEO MAP = atmospheric) — https://www.motor.com/magazine-summary/driveability-corner-dec-2016/
- [S23] Fluke, "How to Monitor Oxygen Sensor Voltage with a Multimeter" — https://www.fluke.com/en-us/learn/blog/digital-multimeters/how-to-monitor-oxygen-sensor-voltage-with-a-multimeter
- [S24] US EPA, "OBD Regulations and Requirements: Questions and Answers" EPA-420-F-03-042 — https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P100LW9G.TXT
- [S25] 40 CFR 86.1806-17 (0.020 in leak detection, MY2017+) — https://www.ecfr.gov/current/title-40/section-86.1806-17
- [S26] Snap-on EELD700A EVAP leak detector manual (0.5 psi / 13.0 inH2O; inert gas) — https://public.snapon.com/R_RRD/pdfs/EELD700A_Owners_Manual_English%205_22_25.pdf
- [S27] Halderman, *Automotive Engines: Theory and Servicing* (Pearson), thermostat chart — https://www.pearson.de/media/muster/ext/9781292053448.pdf
- [S28] NATCO, Radiator pressure caps (typically 13–16 psi) — https://natco.co/dms_auto_site/cooling_system/pressure_cap.php
- [S29] MACS, "Mind the cap!" (≈3 °F per psi) — http://macsmobileairclimate.org/2017/03/13/mind-the-cap
- [S30] SAE J1962 summary/pinout (iMatrix reference; standard at https://www.sae.org/standards/j1962_201607-diagnostic-connector) — https://imatrixsys.com/engineering/can-bus-connectors/obd2-pinout
- Terminology: SAE J1930 (terms/acronyms) — https://www.sae.org/standards/j1930_202408-electrical-electronic-systems-diagnostic-terms-definitions-abbreviations-acronyms-equivalent-iso-15031-2
- DTC data: OBDex (CC0) — see `data/obdex/README.md`.

Added 2026-12-02 (opened and read; values paraphrased):
- [S31] Bosch Motorsport PSS-10 datasheet (sensor supply 4.75–5.25 V) — https://www.bosch-motorsport.com/media/catalog_content/downloads_catalog/pdf_catalog/data_sheet_69547659_pressure_sensor_fluid_pss-10.pdf
- [S32] Halderman, *Automotive Technology* ch. 25 (Pearson) — https://www.pearsoned.ca/highered/divisions/virtual_tours/halderman/data/Halderman_AutoTec_ch25.pdf
- [S33] ASE L1 Composite Vehicle Type 4 Reference Booklet — https://ase.com/wp-content/uploads/L1_CV4.pdf
- [S34] Wikipedia, "Idle (engine)" — https://en.wikipedia.org/wiki/Idle_(engine)
- [S35] Bosch Motorsport HDEV 6 datasheet — https://www.bosch-motorsport.com/media/catalog_content/downloads_catalog/pdf_catalog/datasheet_420215179_hp_injection_valve_hdev_6.pdf
- [S36] Halderman ASE task sheet A6-C-1 (starter draw) — https://jameshalderman.com/wp-content/uploads/2022/12/A6_Task_Sheet_Starter_Voltage_Drop_Current_Draw.pdf
- [S37] NXP/Philips AN98087 (KMI15 wheel speed sensor) — https://www.nxp.com/docs/en/application-note/AN98087.pdf
- [S38] Infineon TLE4953 datasheet — https://www.infineon.com/assets/row/public/documents/30/49/infineon-tle4953-datasheet-en.pdf
- [S39] Merit Automotive Electronics 15373508 datasheet — https://resources.ampheo.com/static/datasheets/merit-automotive-electronics-systems/15373508.pdf
- [S40] 49 CFR 571.305 (FMVSS 305) — https://www.ecfr.gov/current/title-49/subtitle-B/chapter-V/part-571/subpart-B/section-571.305
- [S41] Bendix WS-20 SD-13-4754 — https://www.bendixvrc.com/itemDisplay.asp?documentID=4474
- [S42] Ford 2013 MY HEV/PHEV OBD System Operation Summary (public OBD summary) — http://www.fordservicecontent.com/ford_content/catalog/motorcraft/OBDSM1303_HEV.pdf

---

## 11. JSON data model outline (step 2: `vehicle/gidipea-car.json`)

One file, versioned; large tables may split into `vehicle/data/*.json` later.

```jsonc
{
  "meta": { "version": "0.1", "spec": "vehicle/gidipea-car.md", "disclaimer": "Educational model..." },

  "sources": [ { "id": "S3", "title": "...", "url": "...", "retrieved": "2026-12-01" } ],

  "configs": {
    "engines":   [ { "id": "I4P", "displacement_l": 2.0, "cylinders": 4, "banks": 1,
                     "injection": ["PFI"], "thermostat_f": 195, "phase": "v1" } ],
    "drives":    [ { "id": "AWD", "allowed_engines": ["I4P","V6D","V8G","HEV","EV4","EV8"], "adds": ["AWDM"] } ],
    "transmissions": [ { "id": "CVT", "allowed_engines": ["I4P"], "module": "TCM" } ],
    "rules":     [ "MT forbids TCM", "4WD requires V6D|V8G" ]
  },

  "systems":   [ { "id": "EVP", "name": "EVAP", "components": ["CANISTER","PURGE_V","VENT_V","FTP","EVP-SP1"] } ],

  "modules":   [ { "id": "GWM", "name": "Serial Data Gateway Module", "buses": ["HS","MS","HS2"],
                   "terminates": ["HS","MS","HS2"], "present_if": "always", "lost_comm_dtc": "U0146",
                   "connectors": ["GWM-A"] } ],

  "buses":     [ { "id": "HS", "bitrate_kbps": 500, "dlc_pins": [6,14],
                   "backbone": ["ECM","SP201","TCM","EBCM","PSCM","RCM","GWM"],
                   "terminators": ["ECM","GWM"], "wire": { "H": "YE/BK", "L": "YE" } } ],

  "components": [ { "id": "INJ1", "type": "injector_pfi", "system": "FUE", "connector": "INJ1",
                    "pins": { "1": "IGN-RUN feed", "2": "ECM driver" },
                    "expected": [ { "param": "resistance_ohm", "ref": "FUE-1" } ] } ],

  "connectors": [ { "id": "C201", "zone": 2, "kind": "inline", "cavities": 24, "view": "mating face" } ],
  "grounds":    [ { "id": "G101", "zone": 1, "location": "engine block to body strap" } ],
  "splices":    [ { "id": "S105", "zone": 1 } ],
  "fuses":      [ { "id": "F12", "box": "PDC-U", "rating_a": 15, "feeds": ["K02"], "note": "design choice" } ],
  "relays":     [ { "id": "K02", "name": "K-FP", "coil": ["ECM-A/41","IGN-RUN"], "switch": ["F12","FUE-PUMP"] } ],

  "circuits":  [ { "id": "FUE201", "function": "INJ1 control", "color": "0.5 GN/WH",
                   "path": ["ECM-B/12","C102/5","INJ1/2"], "feed_type": "driver_low_side" } ],

  "test_points": [ { "id": "TP-NET-01", "binds": ["DLC/6","DLC/14"], "tools": ["dmm_ohm","scope"],
                     "precondition": "battery_disconnected", "expected_ref": "NET-3" } ],

  "expected_values": [ { "id": "AIR-1", "param": "maf_gps_hot_idle",
                         "per_config": { "I4P": [1.6, 2.4], "V6D": [2.8, 4.2], "V8G": [4.0, 6.0] },
                         "rule": "≈1 g/s per litre (rule of thumb)", "typical": true, "sources": ["S3"],
                         "band_note": "band width is a design choice around the rule of thumb" } ],

  "faults": [ { "id": "missing_terminator", "targets": "module.terminates",
                "effects": [ { "tp": "TP-NET-01", "value": 120, "unit": "ohm", "ref": "NET-4" } ],
                "dtcs": ["U0001"], "symptoms_extra": [] } ],

  "safety": { "SRS": ["..."], "HV": ["..."] }
}
```

Model rules:
- Every `expected_values` entry has `sources` (IDs from §10) or `"status": "TBD-source"`; the generator refuses to emit a scenario that reads a TBD value.
- `per_config` bands are derived from §9; any band wider/narrower than the source range is flagged `band_note` (design choice).
- DTCs are referenced by code only; titles/causes/symptoms are joined at build time from `data/obdex/gidipea-dtc-en.json`.
- Module and pin IDs follow §6 exactly, so the schematic generator (step 3) and fault engine (step 4) share one vocabulary.
