# Signal Bay: where every number comes from (PWM-01 + SCOPE-01 foundation, 2026-12-06)

Data: `vehicle/engine/signal-jobs.json` (`specs`, `sources`, `dtc_titles`). Engine: `vehicle/engine/gdp-signal-engine.js`.
Every reading in the Signal Bay carries a **basis** and, where it has one, a **ref** that resolves to a URL (`tests/test_signal_engine.js` checks this).

Basis words: **sourced** (read on a cited page), **derived** (arithmetic on sourced values), **design** (a simulator choice, labelled as such on screen), **generated** (a scenario value, judged against a cited band), **physics**, **TBD-unsourced** (no value is shown: "per service info").

## New sources (fetched 2026-12-06)

| Id | What it says that we use | URL |
|---|---|---|
| SG1 | Duty cycle = pulse width ÷ period × 100 % | https://en.wikipedia.org/wiki/Duty_cycle |
| SG2 | GM TechLink Sept 2004, Regulated Voltage Control: L-terminal is a **5 V PWM at 128 Hz**, normal duty **5–95 %** (0–5 / 95–100 % diagnostic); the **generator supplies the 5 V and the ECM pulls it to ground**; table **60 % = 13.81 V** set point; set the DVOM to frequency for L-terminal checks | https://www.centerlearning.com/tmswebtree/techlink/images/issues/sep04/TLsept04e.html |
| SG3 | US Patent 5,727,532 (Siemens): purge control signal is a duty-cycle pulse waveform, typically **5–50 Hz**, 0–100 % | https://patents.google.com/patent/US5727532A/en |
| SG5 | TLX Technologies purge valve data sheet: one maker's example part, coil **18.6 ± 1.8 Ω at 20 °C**, 12 V at 32 Hz PWM | https://static.tlxtech.com/files/Proportional-Canister-Purge-Valve-Data-Sheet.pdf |
| SG6 | Halderman injector waveform task sheet: turn-off **spike should exceed 30 V**; pulse width **normally 1.5–3.5 ms at warm idle** | https://jameshalderman.com/wp-content/uploads/2019/04/aepd_page_102.pdf |
| SG7 | Haltech: a Hall sensor has 3 wires (power, signal ground, signal) and gives a digital square wave | https://www.haltech.com/news-events/hall-effect-or-reluctor/ |
| SG8 | Haltech LS2/LS3: **60-2 crank pattern (58x)**, gap used for sync; **4x cam** pattern | https://support.haltech.com/portal/en/kb/articles/ls2-ls3-trigger |

Existing car sources reused: BAT-1 / BAT-2 (battery rest voltage), CHG-1 (charging band 13.7–14.7 V), SEN-1 (5 V reference 4.75–5.25 V), FUE-1 (port injector 12–16 Ω), IDLE-1 (600–1000 rpm), AIR-3 (MAP at idle 27–40 kPa), NET-2 (120 Ω terminator), NET-3 (60 Ω at the DLC, 54–67 Ω, battery disconnected), S32 (Halderman ch. 25: sensor ground drop over 0.6 V = bad ground). DTC titles: OBDex (CC0), `data/obdex/gidipea-dtc-en.json`.

## Values used

| Value | Number | Basis | Ref |
|---|---|---|---|
| System voltage key on | 12.6 V | sourced | BAT-1 |
| System voltage running | 13.81 V (shown 13.8) | sourced | SG2 (60 % set point); inside CHG-1 |
| Battery with no charge | 12.4 V | generated, judged vs CHG-1 | BAT-2 |
| Generator L terminal | 0–5 V, 128 Hz | sourced | SG2 |
| L-terminal command on this car | 60 % | design (SG2 table gives 13.81 V) | SG2 |
| Purge valve PWM frequency | 16 Hz | design, inside 5–50 Hz | SG3 |
| Purge command at idle | 30 % (scan tool can set 0 / 30 / 60 / 100 %) | design | — |
| Purge valve coil | 18.6 Ω (16.8–20.4) | sourced example part | SG5 |
| Injector pulse width at idle | 2.5 ms | derived (midpoint of 1.5–3.5) | SG6 |
| Injector turn-off spike (drawn) | 60 V | design; the sourced check is > 30 V | SG6 |
| Injector spike, shorted turns | 18 V | generated, judged vs > 30 V | SG6 |
| Injector winding | 14 Ω (12–16); shorted turns 7.0 Ω | derived / generated | FUE-1 |
| Injector frequency | rpm ÷ 120 (one injection per two crank turns, sequential) | physics on IDLE-1 picks | IDLE-1 |
| Idle rpm | I4 800, V6 875, V8 700 | generated (same picks as the fault engine) | IDLE-1 |
| Crank pattern | 60-2: 58 pulses per turn → 58 × rpm ÷ 60 Hz | sourced pattern, derived Hz | SG8 |
| Cam pattern | 4 pulses per cam turn → rpm ÷ 30 Hz | sourced pattern, derived Hz | SG8 |
| Cranking speed | 200 rpm | **design, simulator only** (not sourced) | — |
| Hall high level | 5 V (ECM pull-up to its 5 V reference) | design (maker-specific) | — |
| 5 V reference | 4.98 V, band 4.75–5.25 | generated, judged | SEN-1 |
| Sensor return drop | good 0.02 V; faulty 0.92 V; limit 0.6 V | design / generated / sourced limit | S32 |
| MAP at idle | 33 kPa (27–40); faulty 52 kPa | derived / generated | AIR-3 |
| CAN at the DLC | 60 Ω (54–67); one end missing 120 Ω; none OL | sourced | NET-3, NET-2 |
| A good wire end to end | 0.2 Ω | design ("near 0 Ω") | — |

## Deliberately not shown (no value invented)

- MAP signal volts at the pin (the MAP transfer function is maker-specific): "per service info"; the scan tool kPa reading is used instead.
- Generator default set point when the L wire is open: "per service info".
- CAN-H / CAN-L voltage levels and waveforms: not sourced yet, so the CAN job is ohms only.
- Purge valve turn-off spike: not drawn (labelled "simplified").
- ECM-internal bias on an open driver output: mentioned as "some ECMs add a small bias voltage (per service info)"; the model shows 0 V.

## Not on this car (founder's examples left for later)

The Gidipea Reference Vehicle runs its **cooling fans** (K03 / K04) and **fuel pump** (K02) through relays, not PWM drivers, so PWM fan and fuel-pump-driver jobs would contradict the car data. They need a car-data change first (a PWM fan / pump build variant in `vehicle/gen_car.py`, cited duty and frequency values). The **electronic throttle motor** (H-bridge PWM) and **GDI peak-and-hold** injectors are not modelled: no sourced frequency / current values on file yet.
