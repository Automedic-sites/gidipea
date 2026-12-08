# Mech Bay: where every number comes from (MECH-TESTS-01, 2026-12-07)

Data: `vehicle/engine/mech-jobs.json` (`specs`, `sources`, `dtc_titles`, `tools`, `repairs`, `faults`). Engine: `vehicle/engine/gdp-mech-engine.js` (served copies in `public/sim-preview/`, kept equal by `scripts/sync-engine.sh` / `scripts/check-sync.sh`). UI: `public/sim-preview/mech-bay.js` + `.css`.
Every reading carries a **basis** and, where it has one, a **ref** that resolves to a URL. `tests/test_mech_engine.js` checks that every numeric reading has a basis, a unit and a source URL, and that any number with a unit in a reading's text either has a source or says "service info".

Basis words: **sourced** (read on a cited page), **design** (a simulator pick inside a sourced band, labelled on screen), **generated** (a fault reading, judged against a cited limit), **qualitative** (what you see / hear; no number). Where no generic number is safe, the game shows none and says **per service info** (cap pressure rating, generator amp rating, allowable joint play, belt tension, intake / exhaust smoke pressure).

Educational model, not a production vehicle. Real vehicles differ: follow the manufacturer's procedure and specs. Sources are cited, not copied: no OEM manual text or drawing is reproduced; all drawings are original.

## Sources (retrieved 2026-12-07)

| Id | What we use from it | URL |
|---|---|---|
| MS1 | Toyota Quick Training Guide QT611B (public NHTSA record): charging **voltage drop under 0.5 V on the B+ side, under 0.2 V on the ground side**, **AC ripple under 0.50 V AC**, output test at **2,000 rpm** without and with load; low output: belt first, then voltage drops, then the generator | https://static.nhtsa.gov/odi/inv/2021/INRD-PE21005-17157.pdf |
| MS2 | Combustion leak tester instructions #99081870: combustion gas turns the blue fluid **yellow on gasoline** engines (green on diesel); stays blue = no gas; usually a head gasket, may be a cracked / warped head or block | https://www.cpsproducts.com/wp-content/uploads/99081870_comb-leak.pdf |
| MS3 | Cooling system pressure tester manual, form 801943: pump to the **cap's rated range** (never above); a falling gauge = a leak; most leaks are external and visible; a drop with no visible leak can be a head gasket / cracked block; cap test on an adapter | https://www.matcotools.com/productassets/web-documents/MV4534_InstructionManual_01.pdf |
| MS4 | Train & Hire, suspension and steering inspection: **12 and 6 = bearing or ball joint; 3 and 9 = tie rods / linkage**; play gone with the brake held = bearing, still there = ball joint; watch the joint, not the tyre; shake sway bar links by hand; clicking on tight turns = outer CV | https://trainandhire.com/guides/suspension-and-steering-inspection |
| MS5 | Mobil, leak-down test: **5–10 % great to good, 10–20 % still OK, above 20 % investigate**; listen: intake = intake valve, tailpipe = exhaust valve, oil filler / PCV = rings, bubbles at the radiator = head gasket or cracked head | https://www.mobil.com/en/lubricants/for-personal-vehicles/auto-care/vehicle-maintenance/how-to-do-a-leakdown-test |
| MS6 | Brake & Front End, automatic belt tensioner: belt flutter / arm rocking = weak spring or worn bushing; pulley wobble = bearing; arm outside its range marks = problem; spin pulleys with the belt off | https://www.brakeandfrontend.com/tech-tip-inspecting-the-spring-loaded-automatic-belt-tensioner |
| MS7 | Brake & Front End, motor mount inspection: look for cracked / collapsed rubber; in gear with the brake held, lightly load the engine: excessive movement = loose or broken mount | https://www.brakeandfrontend.com/tech-tip-motor-mount-inspection-guidelines/ |
| MS8 | MOTOR Shop Talk, lean fuel conditions: smoke test for vacuum leaks; smoke the tailpipe for an exhaust leak near the upstream O2 sensor, which reads outside air as lean | http://www.motor.com/2025/05/motor-shop-talk-troubleshooting-lean-fuel-conditions |
| MS9 | Hagerty, leak-down tester: leak paths intake valve, exhaust valve, head / gasket into oil or coolant; some leakage past the rings is normal | https://www.hagerty.com/media/maintenance-and-tech/solving-compression-problems-with-a-leakdown-tester |
| MS10 | Nissan Engine Mechanical Service (2008 training text, p. 89): **high leakage in two adjacent cylinders = head gasket or block crack between them** | http://ctoprework.lms.nnanet.com/tech/EngineMechanicalTextSection.pdf |

Car data reused (`vehicle/gidipea-car.json` expected_values, sources there): **BAT-1** rested full battery 12.6 V; **BAT-2** about 75 % charge 12.4 V; **CHG-1** charging band 13.7–14.7 V (smart-charge systems can run outside it on purpose); **EVAP-3** EVAP smoke test pressure 0.5 psi. DTC titles: the same OBDex wording the main game uses.

## Values used

| Value | Number | Basis | Ref |
|---|---|---|---|
| Battery at rest, full | 12.6 V | sourced | BAT-1 |
| Battery at rest, generator not keeping up | 12.4 V | sourced | BAT-2 |
| Charging band at the battery | 13.7–14.7 V | sourced | CHG-1 |
| Healthy charging, no load / loaded | 14.2 V / 14.0 V | design (inside CHG-1) | CHG-1 |
| Faulty charging readings (13.6, 12.9, 15.4 V …) | per fault | generated, judged vs CHG-1 | CHG-1 |
| Voltage drop limit, B+ side | under 0.5 V | sourced | MS1 |
| Voltage drop limit, ground side | under 0.2 V | sourced | MS1 |
| Voltage drops shown (0.18, 0.9, 0.6 V …) | per fault | generated, judged vs MS1 | MS1 |
| AC ripple limit | under 0.50 V AC | sourced | MS1 |
| Ripple shown (0.12 / 1.4 V AC) | per fault | generated, judged vs MS1 | MS1 |
| Test speed | 2,000 rpm | sourced | MS1 |
| Generator output current | none shown: "compare with the label / service info" | qualitative | MS1 |
| EVAP smoke pressure | 0.5 psi | sourced | EVAP-3 |
| Intake / exhaust smoke pressure | none: "per the machine's instructions and service info" | qualitative | MS8 |
| Cooling test pressure | none: "the cap's rating, stamped on the cap / service info"; gauge drawn as a share of that rating | qualitative + design scale | MS3 |
| Leak-down bands | 5–10 % / 10–20 % / above 20 % | sourced | MS5 |
| Leak-down readings | healthy 5.0–9.0 %, bad 30–44 % | generated, judged vs MS5 | MS5 |
| Block test colours | blue = no gas, yellow = gas (gasoline) | sourced | MS2 |
| Wheel / joint / mount / belt checks | moves or not, no mm | qualitative | MS4, MS6, MS7 |

## Design (not sourced, labelled in code headers)
- Every drawing (plan-view car, lesson diagrams, corner / mount / belt views), the spot layout (0..100 x 0..160, front at the top), odd cylinders = bank 1 / even = bank 2, mount names per layout.
- Gauge trace shapes (hold / slow / fast) and the 2.6 s needle animation; the 1.6 s fluid colour change; wobble and puff timings; the clunk sound (WebAudio, user-switchable).
- Scoring: 100, minus 12 per key test skipped, minus 25 per comeback; XP = score x level (1, 1.5, 2).
- Example values in drawings: the 0.18 V on the lesson meter (inside the MS1 limit, labelled "example").

## Gaps (honest list)
- No cap pressure numbers (vary by vehicle). No amp rating (varies by generator). No joint play in mm (varies; most makers specify zero or a small number).
- Cracked head / block are taught as "same results as a head gasket" (MS2, MS3, MS10); no separate job yet.
- Smart-charge (ECM-controlled) generators are mentioned, not modelled.
