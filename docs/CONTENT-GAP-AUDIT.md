# CONTENT-02 gap audit: what the lessons teach vs what a tech meets on the job

2026-12-06, Hark (branch `role/content`). Audit of the 20 lessons in `public/gidipea-lessons.js` against the founder's ask:
practical, on-the-job "what you see -> what to check -> why" diagnostics.

## What the 20 lessons already cover well
- **Theory and measurement**: safety, tools, engines, fluids, DC electrical, wiring diagrams, batteries/charging, starting, ignition,
  OBD-II, sensors, scopes, CAN, transmissions, brakes, suspension/alignment, EV high voltage, packs, motors, charging.
- **Some symptom diagnosis** already exists, but only as one step inside a theory lesson:
  - DRV-103 step 7 "Diagnosing pulls, noises and tire wear": one paragraph on tire patterns, one on noises.
  - DRV-103 step 6 "Ball joint and tie rod inspection": load-carrying joints, dial indicator, dry-park check.
  - DRV-102 step 3 tip: thin inboard pad -> slide pins. Step 7: symptom -> test (pull, pulsation, spongy, sinking, hard pedal; squeal/grind).
  - FND-104 step 7: tread depth, both edges / center / one edge, walk-around (belt condition, leaks on the floor).

## Gaps (nothing, or only a sentence)
| # | Gap | Where it is today | Value on the job |
|---|-----|-------------------|------------------|
| 1 | Reading **all** tire wear patterns (both edges, center, one edge, feathering, cupping, flat spots, diagonal wipe) with the parts to check for each | 1 paragraph in DRV-103, 1 in FND-104 | Very high: every car, every visit |
| 2 | **Brake pad wear patterns** (inner, outer, tapered, side-to-side, front/rear, lining condition) -> cause | 1 tip in DRV-102 | Very high: most common repair |
| 3 | **Wheel play 12-6 vs 3-9**, brake-applied split (bearing vs joint), find the joint, measure vs limit | Not covered (DRV-103 covers joint loading only) | Very high: every suspension check, safety |
| 4 | **Steering/suspension noise by motion** (bump, turning parked, turning moving, speed, braking, shift) | 1 paragraph in DRV-103 | High: top customer complaint |
| 5 | **Fluid leak ID** by color, feel, smell and location; tracing to the highest wet point; urgent vs normal | 1 phrase in FND-104 ("any leaks on the floor") | High: every inspection |
| 6 | **Belt & hose condition** (rib wear, noises, tensioner, hoses, contamination root cause) | "belt condition" in FND-104 | High: maintenance + no-start/overheat prevention |
| 7 | Vibration by speed / order (tire, wheel, driveline) | Not covered | Medium-high |
| 8 | Cooling system / overheating diagnosis (pressure test, cap, thermostat, fans) | Coolant chemistry only (FND-104) | Medium-high |
| 9 | Warning-lamp triage (what a lamp alone tells you, what to check first) | Partly in DIAG-101 | Medium |
| 10 | Exhaust leaks and heat-shield rattles | Not covered | Medium |
| 11 | Evidence + customer explanation (record finding vs limit, plain-language next step) | Not covered as a skill; now supported by the Edition 3 worksheets | High (pairs with every lesson) |

## Built in this pass (highest value first): track "Shop Floor Diagnostics"
| ID | Title | Covers gap |
|----|-------|-----------|
| GDP-SHOP-101 | Tire Wear Reading | 1, 11 |
| GDP-SHOP-102 | Brake Pad Wear Reading | 2, 11 |
| GDP-SHOP-103 | Wheel Play Checks: 12–6 and 3–9 | 3, 11 |
| GDP-SHOP-104 | Steering & Suspension Noise Clues | 4 (+ CV, bearing, PS whine) |
| GDP-SHOP-105 | Fluid Leak ID by Color & Location | 5 |
| GDP-SHOP-106 | Belt & Hose Condition | 6 |

Each: Read tab (6-7 steps, tip + common mistake per step), 6-7 animated SVG diagrams (reveal groups), slide bullets + notes,
lab, safety, glossary, 6-question quiz, silent animated Watch with captions, printable Job Cue Card (HTML + A4 PDF),
links to the matching Edition 3 worksheets.

## Next candidates (not built)
7 Vibration by speed, 8 Cooling/overheating, 9 Warning-lamp triage, 10 Exhaust leaks and rattles. Same generator:
add a lesson dict to `tools/content/build_shop_lessons.py`, diagrams to `tools/content/diagrams.py`, a module name to TRACKS in
`public/index.html`, a cue file name in `public/gdp-forms.js` (CUES + MAP + NAMES) and `tools/content/build_cue_cards.py` (FILES), then rebuild and run `tests/test_content.py`.

## Accuracy rules applied
No invented specs or numbers (the test scans the shop lessons for numbers with units); likely causes are written as possibilities
to verify; every lesson says to verify with the OEM procedure / spec; safety notes in every lesson; "a pattern alone does not prove a
failed part" on every lesson and cue card (matches the worksheet README). No trademarked tool brand names (founder rule 2026-12-06).
