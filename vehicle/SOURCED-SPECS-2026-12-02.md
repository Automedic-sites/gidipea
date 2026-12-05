# Gidipea Reference Vehicle: sourced general-industry ranges (2026-12-02)

Research only. No engine or JSON files were changed. Every value below is a **general teaching range**, not a spec for any production vehicle. No rehosted OEM manuals (lemon-manuals, charm.li, jdmfsm, etc.) were used. Where an OEM document is cited (Ford OBD summary, Toyota/Nissan ERGs), it is a public regulatory or first-responder publication, and values are paraphrased, not copied.

"Fetched" means the page was opened and the value read on it. "Excerpt only" means seen in a search snippet but not opened. Treat those as weaker.

Key sources (all fetched unless marked otherwise):
- **[ASE-L1]** ASE L1 Composite Vehicle Type 4 Reference Booklet (a made-up teaching vehicle that matches no production car): https://ase.com/wp-content/uploads/L1_CV4.pdf
- **[HALD-25]** Halderman, *Automotive Technology*, ch. 25 (Pearson): https://www.pearsoned.ca/highered/divisions/virtual_tours/halderman/data/Halderman_AutoTec_ch25.pdf
- **[ASE-xEV]** ASE xEV High-Voltage Electrical Safety Standards v2.1 (2025): http://www.ase.com/wp-content/uploads/ASE_xEV_Electrical_Safety_Standards_Industry.pdf
- **[FMVSS305]** 49 CFR 571.305 (eCFR): https://www.ecfr.gov/current/title-49/subtitle-B/chapter-V/part-571/subpart-B/section-571.305

---

## 1. 5 V sensor reference band
- **Value:** Nominal 5.00 V. Sensor-maker supply tolerance is **4.75–5.25 V** (5 V ±5%). Suggested teaching bands: "healthy" 4.9–5.1 V; "accepted" 4.75–5.25 V; anything outside that range is a fault. The proposed 4.8–5.2 V sits inside the sensor tolerance and is defensible as a teaching band. No reputable source states exactly 4.8–5.2 V.
- **Related:** sensor-ground voltage drop should be under about 0.6 V generally. One worked GM example in Halderman uses 35 mV max [HALD-25].
- **Sources:**
  - Bosch Motorsport PSS-10 datasheet, "Power supply U_S 4.75 to 5.25 V", ratiometric 10–90% output: https://www.bosch-motorsport.com/media/catalog_content/downloads_catalog/pdf_catalog/data_sheet_69547659_pressure_sensor_fluid_pss-10.pdf
  - [HALD-25]: ECM supplies a regulated 5 V; reference "should be close to 5 volts"; ground drop >0.6 V means a bad ground. [ASE-L1]: ECM "provides a regulated 5-volt supply for most of the engine sensors".
- **Confidence:** High for 4.75–5.25 (sensor datasheet). Medium for 4.9–5.1 as the "healthy" band (only trade and blog sources). The commonly quoted P0641 window of 4.5–5.5 V came only from low-grade web articles and was not used.

## 2. Warm idle RPM (gasoline I4 / V6 / V8)
- **Value:** Passenger-car warm idle is usually **600–1000 rpm**. Suggested teaching split:
  - I4: 700–900 (small I4s often 750–950)
  - V6: 650–900 (ASE composite V6: 850–900 rpm, no load)
  - V8: 550–750 (large V8s run fine near 650)
  - Cold fast idle: 1000–1500 rpm, falling as the engine warms
  - ASE composite limp-in / fast idle: 1400–1500 rpm
- **Sources:**
  - Wikipedia "Idle (engine)": "customarily between 600 and 1000 rpm": https://en.wikipedia.org/wiki/Idle_(engine)
  - [ASE-L1] §Electronic Throttle Control: normal no-load idle 850–900 rpm at 5–10% throttle.
  - HP Academy idle-tuning lesson (excerpt only): small I4 750–950, large V8 ~650: https://www.hpacademy.com/courses/road-tuning/idle-tuning-idle-control-settings/
- **Confidence:** Medium. The 600–1000 envelope is well established. The per-cylinder-count split is an engineering consensus without a single authoritative table.

## 3. Direct-injection (GDI) injector resistance
- **Value:** Solenoid GDI injector coil is about **1.0–2.0 Ω** (Bosch HDEV 6: 1.83 Ω at ambient). The ECU drives it with a **~65 V boost** (12–13 A peak), then a 12 V hold at 2.6–3.6 A. For contrast, a port (saturated) injector is **12–16 Ω**; the ASE composite uses 12 ±2 Ω.
- **Sources:**
  - Bosch Motorsport HDEV 6 datasheet (booster 65 V, booster current 12–13 A, hold 2.6–3.6 A, coil 1,830 mΩ): https://www.bosch-motorsport.com/media/catalog_content/downloads_catalog/pdf_catalog/datasheet_420215179_hp_injection_valve_hdev_6.pdf
  - [ASE-L1] §Fuel Injectors: port injector winding 12 ±2 Ω.
- **Confidence:** High for a solenoid GDI injector. Piezo GDI injectors are a different technology and are not covered here.

## 4. Wheel speed sensor output
**Passive (variable reluctance, 2-wire)**
- **Value:**
  - Coil resistance is roughly 800–2500 Ω, and varies by design.
  - AC output rises with speed: a few hundred mV at walking speed, about 1 V AC or more at ~5–7 mph, and several volts peak-to-peak at road speed. Amplitude also rises as the air gap shrinks.
  - Bendix WS-20 example: ≥0.8 VAC at 42 Hz (~5 mph) across a 3 kΩ load; >1.0 VAC at 1 rev/s (~7 mph); 2000–2500 Ω.
  - Passenger-car trade guidance for a hand-spun wheel: 0.5–1 VAC.
- **Sources:**
  - Bendix WS-20 SD-13-4754 (fetched; commercial-truck sensor): https://www.bendixvrc.com/itemDisplay.asp?documentID=4474
  - TE Connectivity VR sensor sheet E58AM (excerpt only): 870 Ω, 2.3 Vpp min at 5 m/s, 1 mm gap: https://www.te.com/content/dam/te-com/documents/sensors/global/GreenLine%20E58AM.pdf
- **Confidence:** Medium. Exact volts-vs-speed depends on tooth count, air gap and load, so state it as a trend with example points.

**Active (2-wire current interface, Hall/MR)**
- **Value:**
  - Low **7 mA** (5.9–8.4), high **14 mA** (11.8–16.8). High/low ratio is ≥1.9.
  - 3-level AK protocol adds **28 mA** (23.5–33.6).
  - Safe or error state is below ~3.9 mA.
  - Supply is typically 4.5–20 V.
  - Across a 115 Ω sense resistor, 7/14 mA reads about 0.81/1.61 V.
- **Sources:**
  - NXP/Philips AN98087 (KMI15, ABS): output switches between 7 and 14 mA, plus the 115 Ω voltage table: https://www.nxp.com/docs/en/application-note/AN98087.pdf
  - Infineon TLE4953 datasheet, Table 3-4 (I_Low 5.9/7/8.4 mA, I_High 11.8/14/16.8 mA): https://www.infineon.com/assets/row/public/documents/30/49/infineon-tle4953-datasheet-en.pdf
  - Allegro ATS604 (excerpt only), 7/14/28 mA levels: https://www.allegromicro.com/-/media/files/datasheets/ats604-datasheet.pdf
- **Confidence:** High. The 7/14 mA levels are an industry standard across NXP, Infineon, Allegro and ST.

## 5. ECT / IAT NTC thermistor curve (GM/Bosch-style)
- **Value (Merit Automotive 15373508 coolant sensor, GM-style, about 2.8 kΩ at 25 °C):**

| °C | Ω | | °C | Ω | | °C | Ω |
|---|---|---|---|---|---|---|---|
| -40 | 100,865 | | 20 | 3,511 | | 80 | 334 |
| -30 | 52,594 | | 25 | 2,795 | | 90 | 241.8 |
| -20 | 28,582 | | 30 | 2,240 | | 100 | 178.0 |
| -10 | 16,120 | | 40 | 1,465 | | 110 | 133.1 |
| 0 | 9,399 | | 50 | 980 | | 120 | 100.9 |
| 10 | 5,658 | | 60 | 671 | | 130 | 77.5 |
| | | | 70 | 469 | | | |

  - Tolerance is about ±2–5% (±0.6–1.0 °C).
  - The Halderman textbook GM table agrees within a few %: -40 °C ≈ 100,700 Ω; 20 °C ≈ 3,400–3,520 Ω; 100 °C ≈ 177–185 Ω. It also lists the voltage drop with a 5 V pull-up: 4.95 V at -40 °C, 3.89 V at 20 °C, 1.25 V at 80 °C, 0.75 V at 100 °C.
  - IAT uses the same curve in these teaching references.
  - The ASE composite voltage curve is an alternative to the Halderman one: 4.90 V at -40 °C, 2.93 V at 20 °C, 0.46 V at 100 °C, 0.25 V at 120 °C.
- **Sources:**
  - Merit Automotive Electronics datasheet, part 15373508 (sensor supplier, not a service manual): https://resources.ampheo.com/static/datasheets/merit-automotive-electronics-systems/15373508.pdf
  - [HALD-25], Figs. 25-15 and the ECT/IAT tables, pp. 599–606.
- **Confidence:** High. Note that real sensors vary: some ECTs are 10 kΩ at 25 °C, and Bosch NTC M12 is about 2.5 kΩ at 20 °C.

## 6. Throttle position / electronic throttle pedal voltages
- **Value:**
  - **Single-track TPS:** about 0.5 V closed, about 4.5 V at WOT. Idle voltage is about 10% of the WOT voltage [HALD-25].
  - **ETC throttle body, two-track, inverse (ASE composite):** TP1 runs 4.50 V closed → 0.50 V WOT. TP2 runs 0.50 V → 4.50 V. The two always sum to 5.0 V.
  - **APP pedal, two-track, offset (ASE composite):** APP1 runs 0.50 V released → 3.50 V floored. APP2 runs 1.50 → 4.50 V (APP1 + 1.0 V). 80% pedal or more is a WOT request.
  - **Fault behaviour (ASE composite):** one sensor failed limits throttle to 35%. Both failed, or a correlation error, gives limp-in at 15% throttle and 1400–1500 rpm.
  - Another common real-world APP pattern is a **1:2 ratio** (APP2 ≈ ½ APP1). Seen in excerpts only, not fetched.
- **Sources:** [ASE-L1] §APP 1/2 and TP 1/2 sensor tables (p. 10, p. 16); [HALD-25] §Throttle Position Sensor.
- **Confidence:** High. These are published teaching values from ASE's own exam reference vehicle.

## 7. Starter current draw by engine size (on-vehicle, cranking)
- **Value:** General maximum allowable draw, with typical readings in brackets:
  - 4-cyl: 150–185 A max (normally <100 A)
  - 6-cyl: 160–200 A max (normally <125 A)
  - 8-cyl: 185–250 A max (normally <150 A)
  - Bench (no-load) starter draw is typically 60–100 A.
  - Cranking voltage-drop test: each leg should be under 0.2 V.
- **Sources:**
  - Halderman ASE task sheet A6-C-1: https://jameshalderman.com/wp-content/uploads/2022/12/A6_Task_Sheet_Starter_Voltage_Drop_Current_Draw.pdf
  - The same table appears in Halderman, *Automotive Engines: Theory and Servicing*, Fig. 17-21 (excerpt only).
- **Confidence:** High as a textbook guideline. Cold temperature and a large displacement raise the draw.

## 8. Hybrid / EV high-voltage pack nominal voltages
- **Value:**
  - xEV packs typically run **100–400 V DC**, with up to **800 V** common on newer BEVs. Heavy trucks and buses can exceed 1200 V.
  - Classic HEV examples: 144 V (Honda IMA); 201.6 V NiMH (Prius gen 2/3), boosted to about 500–650 V by the inverter/converter.
  - The FMVSS 305 "high voltage" threshold is >60 V DC or >30 V AC rms.
  - Suggested teaching tiers: HEV 100–300 V; PHEV about 300–400 V; BEV about 350–400 V or about 800 V class.
- **Sources:** [ASE-xEV] §D1 ("typically range in voltage from 100 V to 400 V DC but can be as high as 800 V DC"); [FMVSS305] S3/S4 thresholds. Prius 201.6 V comes from the University of Washington vehicle-fire course page (excerpt only): https://depts.washington.edu/vehfire/hybridalternative/hybridalternative7.html
- **Confidence:** High for the ranges. The PHEV/BEV tier split is an inferred teaching simplification.

## 9. HV insulation (isolation) resistance minimum
- **Value (FMVSS 305):**
  - **≥100 Ω/V for DC** HV sources.
  - **≥500 Ω/V for AC** sources. AC sources may use 100 Ω/V if they are conductively connected to DC and have physical-barrier protection.
  - **≥500 Ω/V** at the AC charge inlet.
  - Worked examples: 400 V DC × 100 Ω/V = 40 kΩ minimum; 800 V gives 80 kΩ.
  - Test meter internal resistance must be ≥10 MΩ.
  - Fuel-cell isolation monitors must warn below 100 Ω/V.
  - ASE notes that insulation-tester readings above 550 MΩ are expected in most healthy-component tests. Use that as a "good part" teaching value.
- **Sources:** [FMVSS305] S5.3(a), S5.4.3.1, S5.4.3.3, S7.6.2, S8; [ASE-xEV] §F9.2.
- **Confidence:** High for FMVSS 305. Caveat: ASE §F9.2 paraphrases the rule as "at least 500 Ω per volt" without separating DC from AC, so use the CFR text.
- **ISO 6469-3:** the standard is paywalled. Its isolation values are widely reported as the same 100 Ω/V DC / 500 Ω/V AC (UN GTR 20 / ECE R100 lineage), but I could not open the text to confirm. **UNSOURCED numerically**; cite only FMVSS 305.

## 10. EVAP leak test sizes and hybrid sealed-tank behavior
- **Value:**
  - Federal OBD originally required detecting a **0.040 in (1.0 mm)** leak. CARB OBD II requires **0.020 in (0.5 mm)**. EPA Tier 3 requires 0.020 in for all MY2017+ light-duty vehicles.
  - The test reference is an O'Keefe "Type B" orifice.
  - ASE composite teaching values: small-leak test 0.020 in by engine-off natural vacuum (EONV); large-leak test 0.040 in by engine-running vacuum decay.
- **Sources:**
  - EPA420-F-03-042 OBD Q&A: https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P100LW9G.TXT
  - [ASE-L1] §EVAP System monitor.
  - 40 CFR 86.1806-17(b)(1) (excerpt only): https://www.ecfr.gov/current/title-40/section-86.1806-17
- **Confidence:** High.
- **Hybrid sealed-tank behavior:**
  - Ordinary HEVs run the engine often enough to purge, so they keep a normal vented EVAP system.
  - **PHEVs** may run on electric power for long periods, so the canister can't purge and they use a **sealed** system. Ford calls it NIRCOS (non-integrated refueling canister only system). It has:
    - a strengthened steel tank;
    - mechanical relief at about **-2.5 psi / +5.5 psi**;
    - a normally closed **fuel tank isolation valve (FTIV)**;
    - a high-range tank pressure sensor;
    - an electric refuel request. The driver presses a button, the FTIV opens to vent the tank through the canister, and the filler door unlocks once pressure has dropped.
  - Leak checks use a pump-based module with its own 0.020 in reference orifice. Denso's version is the ELCM (evaporative leak check module). This is needed because EONV needs engine heat, which a PHEV may not have.
  - **Sources:** Ford 2013 MY HEV/PHEV OBD System Operation Summary, pp. 29–31 (public regulatory-style OBD summary; paraphrased, not copied): http://www.fordservicecontent.com/ford_content/catalog/motorcraft/OBDSM1303_HEV.pdf. Supporting: US patent US9415680B2 (excerpt only): https://patents.google.com/patent/US9415680B2/en
  - **Confidence:** Medium-high. The concept is industry-wide. The ±psi relief values are one OEM's example and should be labelled "typical" in Gidipea.

---

## Still unsourced / weak
- An exact **4.8–5.2 V** band: no reputable source found. Bosch's 4.75–5.25 V is the citable one.
- **ISO 6469-3** numeric isolation values: paywalled and not verified.
- A **per-engine-type idle table** (I4/V6/V8 split): no single authoritative table. Only the 600–1000 rpm envelope and the ASE V6 composite value are solid.
- **Passive WSS volts-vs-speed curve** for passenger cars: only point examples (Bendix truck sensor; trade-magazine hand-spin 0.5–1 VAC). No standard curve exists, because output depends on air gap, tooth count and load.
- **PHEV / BEV pack voltage split:** an inferred simplification of ASE's 100–400/800 V statement.
