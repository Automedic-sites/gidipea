/* gdp-forms.js · CONTENT-01 (2026-12-06, Hark)
   Shop forms data + the "Shop forms for this lesson" block.
   Used by: public/index.html (lesson Read tab, via GDPWatch.enhanceRead / GDPForms.block) and
            public/worksheets/index.html (the Worksheets / Shop Forms page, via GDPForms.page).
   Files: Edition 3 worksheet pack from the founder (19 fillable A4 PDFs + 3 bundles), served as plain files
   under worksheets/pdf/ and worksheets/bundles/ (never inlined). Thumbnails: worksheets/img/*.webp (360 px).
   Job Cue Cards (CONTENT-02) live under worksheets/cue-cards/.
   All paths are RELATIVE. GDPForms.block() builds links relative to the lesson site root (public/);
   GDPForms.page() is given its own prefix ("" from worksheets/, "../" back to the site). */
(function () {
  "use strict";
  var SHEETS = [
    { n: 1, f: "01_vehicle_condition_walk_around", t: "Vehicle condition & walk-around", c: "Inspection & service", kb: 383, use: "Record visible condition and the checks you actually did at intake, kept separate from what the customer said." },
    { n: 2, f: "02_pre_purchase_inspection", t: "Pre-purchase inspection", c: "Inspection & service", kb: 387, use: "Accessible condition, measurements, access limits and untested items for a buyer. Not a guarantee of future condition." },
    { n: 3, f: "03_noise_vibration_workup", t: "Noise & vibration workup", c: "Inspection & service", kb: 236, use: "Capture speed, load, turn and brake conditions and where the noise lives before you pick a test." },
    { n: 4, f: "04_brake_tire_measurements", t: "Brake & tire measurements", c: "Inspection & service", kb: 980, use: "Tread inner / center / outer, pressure vs placard, pad and rotor actual vs minimum, at all four corners." },
    { n: 5, f: "05_maintenance_service_check", t: "Maintenance service check", c: "Inspection & service", kb: 68, use: "Interval, fluid spec, parts fitment, leak check and fill level for a service visit, from OEM information." },
    { n: 6, f: "06_multi_point_condition_inspection", t: "Multi-point condition inspection", c: "Inspection & service", kb: 1824, use: "A snapshot of what was checked, with the suspension layout and play-check panel (play is a symptom, not a verdict)." },
    { n: 7, f: "07_service_work_record", t: "Service work record", c: "Inspection & service", kb: 56, use: "Requested vs completed work, parts and measured values with units and OEM limits." },
    { n: 8, f: "08_parts_scheduling_readiness", t: "Parts & scheduling readiness", c: "Inspection & service", kb: 56, use: "Confirm approved scope, part fitment, arrival and bay time before the job is booked." },
    { n: 9, f: "09_prior_work_existing_condition", t: "Prior work & existing condition", c: "Inspection & service", kb: 229, use: "Separate the customer's history, what you observed and what you could not verify, before you start." },
    { n: 10, f: "10_recommendation_customer_decision", t: "Recommendation & customer decision", c: "Inspection & service", kb: 55, use: "Explain the finding, the evidence and the next step in plain language, and record the customer's choice." },
    { n: 11, f: "11_vehicle_handoff_service_summary", t: "Vehicle handoff & service summary", c: "Inspection & service", kb: 49, use: "What was done, verified, left open or deferred, reviewed with the customer at pickup." },
    { n: 12, f: "12_return_visit_repeat_concern_review", t: "Return visit & repeat-concern review", c: "Inspection & service", kb: 55, use: "Compare a comeback with the earlier record without presuming cause; new work gets its own approval." },
    { n: 13, f: "13_job_start_safety_check", t: "Job-start & safety check", c: "Technician resource", kb: 45, use: "Pause and plan before work: authorization, hazards, lifting, chemicals, PPE, HV and when to stop and ask." },
    { n: 14, f: "14_diagnostic_evidence_record", t: "Diagnostic evidence record", c: "Technician resource", kb: 47, use: "Concern, codes, each test's question, method, value vs limit, and the next justified test. A code alone proves nothing." },
    { n: 15, f: "15_repair_closeout", t: "Repair closeout", c: "Technician resource", kb: 49, use: "Authorised work actually completed, verification evidence, limits and what was reviewed with the customer." },
    { n: 16, f: "16_days_1_30_self_review", t: "Days 1–30 self-review", c: "Technician resource", kb: 41, use: "New-tech reflection with a coach: safe habits, objective notes and one supervised learning goal." },
    { n: 17, f: "17_days_31_60_self_review", t: "Days 31–60 self-review", c: "Technician resource", kb: 37, use: "Review supervised practice and evidence quality with a coach; readiness stays a supervisor decision." },
    { n: 18, f: "18_days_61_90_self_review", t: "Days 61–90 self-review", c: "Technician resource", kb: 38, use: "Repeatable work habits, supported strengths and the next goal, agreed with a coach." },
    { n: 19, f: "19_business_paperwork_gap_review", t: "Business paperwork gap review", c: "Operations resource", kb: 49, use: "Discussion guide for documentation gaps and questions to take to qualified counsel. Not legal advice." }
  ];
  var BUNDLES = [
    { f: "Automedic_Illustrated_Inspection_and_Service_Worksheets", t: "Inspection & Service bundle", pages: 13, kb: 3432, use: "Cover + worksheets 01–12 in one PDF." },
    { f: "Automedic_Illustrated_Technician_Resource_Pack", t: "Technician Resource pack", pages: 8, kb: 195, use: "Cover + worksheets 13–19 in one PDF." },
    { f: "Automedic_Illustrated_All_Printable_Worksheets", t: "Complete collection", pages: 20, kb: 3619, use: "Cover + all 19 worksheets in one PDF." }
  ];
  /* Job Cue Cards (CONTENT-02): one A4 page per shop-floor lesson, pattern -> check -> likely cause -> next step */
  var CUES = [
    { id: "GDP-SHOP-101", f: "cue_101_tire_wear_reading", t: "Tire wear reading" },
    { id: "GDP-SHOP-102", f: "cue_102_brake_pad_wear_reading", t: "Brake pad wear reading" },
    { id: "GDP-SHOP-103", f: "cue_103_wheel_play_checks", t: "Wheel play checks: 12–6 and 3–9" },
    { id: "GDP-SHOP-104", f: "cue_104_steering_suspension_noise", t: "Steering & suspension noise clues" },
    { id: "GDP-SHOP-105", f: "cue_105_fluid_leak_id", t: "Fluid leak ID by color & location" },
    { id: "GDP-SHOP-106", f: "cue_106_belt_hose_condition", t: "Belt & hose condition" }
  ];
  /* which sheets go with which lesson (and why, in one line) */
  var MAP = {
    "GDP-FND-101": [[13, "Run it before every job: hazards, lifting, chemicals, PPE, HV."]],
    "GDP-FND-102": [[4, "Practise recording measurements with units and the OEM limit."], [14, "Write each reading with method, value, units and source."]],
    "GDP-FND-103": [[14, "Log a compression test: method, readings, conditions."]],
    "GDP-FND-104": [[5, "The service-visit record: interval, fluid spec, fill level, leak check."], [1, "The walk-around: lights, wipers, tires, leaks, belts."], [6, "Multi-point snapshot of what you checked."]],
    "GDP-ELEC-101": [[14, "Record each voltage-drop or resistance test and what it proves."]],
    "GDP-ELEC-102": [[14, "Turn the diagram into tests and log each result."]],
    "GDP-ELEC-103": [[14, "Battery, charging and draw tests with conditions and units."], [6, "Battery and connections on the multi-point."]],
    "GDP-ELEC-104": [[14, "Cranking voltage and voltage-drop results, logged."]],
    "GDP-ELEC-105": [[14, "Misfire evidence: codes, swaps, readings, next test."]],
    "GDP-DRV-101": [[5, "Fluid check and service record."], [14, "First-hour transmission evidence."]],
    "GDP-DRV-102": [[4, "Pad and rotor actual vs minimum at every corner."], [6, "Brake components on the multi-point."]],
    "GDP-DRV-103": [[6, "Suspension layout and play-check panel."], [3, "Noise and vibration conditions before testing."], [4, "Tread inner / center / outer by corner."]],
    "GDP-DIAG-101": [[14, "Codes and freeze frame recorded before clearing."], [15, "Verify the fix and close the job out."]],
    "GDP-DIAG-102": [[14, "Reference, signal, ground: record each check."]],
    "GDP-DIAG-103": [[14, "Save the waveform settings and what the pattern shows."]],
    "GDP-DIAG-104": [[14, "Termination and voltage checks, logged."]],
    "GDP-EVH-101": [[13, "HV hazards and PPE identified before work."]],
    "GDP-EVH-102": [[13, "HV safety check before pack work."], [14, "Pack data and isolation results."]],
    "GDP-EVH-103": [[13, "HV safety check before motor or inverter work."], [14, "Test results with conditions."]],
    "GDP-EVH-104": [[13, "Safety check before charging-system work."], [14, "No-charge evidence: EVSE, pilot, codes."]],
    "GDP-SHOP-101": [[4, "Record tread inner / center / outer and pressure vs placard per corner."], [6, "Tires on the multi-point."], [10, "Explain the pattern and the next check to the customer."]],
    "GDP-SHOP-102": [[4, "Pad inner / outer actual vs minimum per corner."], [10, "Explain the wear pattern and the cause you verified."]],
    "GDP-SHOP-103": [[6, "Suspension layout and play-check panel."], [3, "Noise and vibration conditions."], [10, "Movement found, limit, next step."]],
    "GDP-SHOP-104": [[3, "Speed, load, turn and brake conditions of the noise."], [6, "Joints, mounts and links checked."], [14, "Each test and what it ruled in or out."]],
    "GDP-SHOP-105": [[1, "Leaks seen at the walk-around."], [6, "Fluid levels, condition and leaks."], [5, "Leak check after a service."]],
    "GDP-SHOP-106": [[6, "Belts, hoses and connections."], [5, "Belts and hoses on a service visit."], [1, "Visible belts and hoses at intake."]]
  };
  /* short lesson names for the Worksheets page (keeps that page from loading the 700 KB lesson file) */
  var NAMES = { "GDP-FND-101": "Shop Safety", "GDP-FND-102": "Tools & Measurement", "GDP-FND-103": "How Engines Work", "GDP-FND-104": "Fluids & Maintenance",
    "GDP-ELEC-101": "DC Basics", "GDP-ELEC-102": "Wiring Diagrams", "GDP-ELEC-103": "Batteries & Charging", "GDP-ELEC-104": "Starting Systems", "GDP-ELEC-105": "Ignition Systems",
    "GDP-DRV-101": "Transmissions", "GDP-DRV-102": "Brakes", "GDP-DRV-103": "Suspension & Steering",
    "GDP-DIAG-101": "OBD-II & Scan Tools", "GDP-DIAG-102": "Sensors & Actuators", "GDP-DIAG-103": "Oscilloscope Basics", "GDP-DIAG-104": "CAN Bus",
    "GDP-EVH-101": "High-Voltage Safety", "GDP-EVH-102": "Battery Packs & BMS", "GDP-EVH-103": "Motors & Inverters", "GDP-EVH-104": "Charging Systems",
    "GDP-SHOP-101": "Tire Wear Reading", "GDP-SHOP-102": "Brake Pad Wear Reading", "GDP-SHOP-103": "Wheel Play Checks", "GDP-SHOP-104": "Steering & Suspension Noise", "GDP-SHOP-105": "Fluid Leak ID", "GDP-SHOP-106": "Belts & Hoses" };
  var NOTE = {
    h: "How to use these forms (and their limits)",
    p: [
      "Fillable A4 PDFs: open in a current PDF reader that supports forms, fill the fields and choose one status per item, then save a completed copy. Print portrait at Actual Size; Letter printers may shrink the page a little, so check the handwritten fields before shop-wide use. Typed names, signatures and dates are not certificate-based digital signatures.",
      "Each item gives a short check cue and a finding field. Write the component, how you checked it and under what conditions, the measured result with units, the vehicle-specific limit and its source, what you could not inspect, and the customer's next step. OK means the check met the applicable criterion; Follow-up means an exception or action is needed.",
      "The cues are prompts, not universal procedures or service specifications. Use current vehicle-specific service information, workplace procedures and the law that applies. A fault code alone or a wear pattern alone does not prove a failed part or its cause. A wobble or play symptom is not a diagnosis or a replacement order: identify the suspension design, isolate the source with the OEM procedure and load, compare the movement with the applicable limit, and recommend repair only when the evidence supports it and the approval is recorded separately. Do not work beyond authorization.",
      "The illustrations are generic and not to scale; they are not diagnostic evidence. The logo space on each sheet is left blank on purpose until the shop's own logo is supplied."
    ]
  };

  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var size = function (kb) { return kb >= 1000 ? (kb / 1024).toFixed(1) + " MB" : kb + " KB"; };
  var sheet = function (n) { return SHEETS[n - 1]; };
  var DL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14"/></svg>';

  /* lesson block (Read tab). base = path from the page to public/ ("" on the lesson site) */
  function block(id, base) {
    var rows = MAP[id]; base = base || "";
    if (!rows || !rows.length) return "";
    var cue = CUES.filter(function (c) { return c.id === id; })[0];
    return '<section class="x-lr-sec gf-block" id="ls-forms" aria-labelledby="ls-forms-h"><p class="x-label">Shop forms · Edition 3</p><h2 id="ls-forms-h">Shop forms for this lesson</h2>' +
      '<p class="x-muted gf-lead">Fillable A4 worksheets to use on the job. They record what you checked; they do not replace OEM procedures or specs.</p><ul class="gf-list">' +
      rows.map(function (r) {
        var s = sheet(r[0]);
        return '<li class="gf-item"><img src="' + base + 'worksheets/img/' + s.f + '.webp" alt="" width="72" height="102" loading="lazy" decoding="async" />' +
          '<div class="gf-txt"><span class="x-id">WS ' + pad(s.n) + '</span><b>' + esc(s.t) + '</b><span class="gf-why">' + esc(r[1]) + '</span></div>' +
          '<a class="x-btn x-btn--outline gf-dl" href="' + base + 'worksheets/pdf/' + s.f + '.pdf" download aria-label="' + esc("Download worksheet " + pad(s.n) + ", " + s.t + ", PDF " + size(s.kb)) + '">' + DL + '<span>PDF · ' + size(s.kb) + '</span></a></li>';
      }).join("") + '</ul>' +
      '<div class="x-ctas gf-more">' + (cue ? '<a class="x-btn x-btn--outline" href="' + base + 'worksheets/cue-cards/' + cue.f + '.pdf" download>' + DL + '<span>Job Cue Card PDF</span></a>' : '') +
      '<a class="x-btn x-btn--outline" href="' + base + 'worksheets/">All shop forms</a></div></section>';
  }

  /* lessons that use a sheet, for the Worksheets page */
  function lessonsFor(n) {
    var out = [];
    for (var id in MAP) if (MAP[id].some(function (r) { return r[0] === n; })) out.push(id);
    return out;
  }

  window.GDPForms = { SHEETS: SHEETS, BUNDLES: BUNDLES, CUES: CUES, MAP: MAP, NAMES: NAMES, NOTE: NOTE, block: block, lessonsFor: lessonsFor, size: size, pad: pad, esc: esc, DL: DL };
})();
