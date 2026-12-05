/* Gidipea Shop Bay: what the car stage should show for this job (VIS-02, 2026-12-05).
   What: turns the live fault-engine scenario into a "look" for car-stage.js: the build variant (engine layout, drive, shifter)
   from the job's config in the car data, and the visible symptoms the engine itself reports (lamps lit or dark, dash warning
   lamps, a corroded battery post, cooling fan stuck on or dead, rough idle). Nothing here is invented: every flag below is read
   from the engine (Scenario.symptoms(), .mil(), .vehicle(), lamp loads in fault-templates.json, the active fault's mods and fix).
   The car data names no body style, so every build uses one generic body (labelled illustrative on the stage).
   Because the engine answers for the repaired car once a repair fixes the fault, the symptoms clear by themselves after a fix.
   Who uses it: sim.js calls GDPCarVisuals.look(S) and hands the result to GDPCarStage.setLook(); tests and the mapping report
   (node) call it too. Works in the browser (window.GDPCarVisuals) and node (module.exports). */
(function (root) {
  'use strict';
  // lamp loads (fault-templates.json "loads", kind "lamp") grouped by what the stage draws. Key = component + driver circuit.
  var LAMP_PART = { LGT001: 'HL-L-lo', LGT003: 'HL-L-hi', LGT002: 'HL-R-lo', LGT004: 'HL-R-hi', LGT030: 'TS-LF', LGT031: 'TS-RF', LGT032: 'TS-LR', LGT033: 'TS-RR', LGT040: 'RVL', LGT050: 'DOME' };
  function lampKey(l) { if (l.driver === 'LGT010') return 'PK-' + l.component; return LAMP_PART[l.driver] || (l.component + '-' + l.driver); }
  // dash warning lamps: engine symptom text (fault-templates.json module_symptoms / car-data symptoms_extra) -> lamp id
  var DASH_TEXT = [
    [/ABS and traction warning/i, ['abs', 'trac']], [/Steering warning lamp/i, ['steer']], [/Airbag warning lamp/i, ['airbag']],
    [/AWD warning lamp/i, ['awd']], [/4WD warning lamp/i, ['4wd']], [/Several warning lamps on at once/i, ['multi']]
  ];
  function look(S) {
    var out = { cfg: null, variant: { engine: 'I4P', banks: 1, cyl: 4, drive: 'FWD', trans: 'AT', name: '' }, lamps: {}, dash: { mil: false, abs: false, trac: false, steer: false, airbag: false, awd: false, '4wd': false, multi: false }, cluster: 'on', crank: '', battery: { pos: '', neg: '' }, fans: {}, rough: false, active: false, sources: [] };
    if (!S || !S.cm) return out;
    var cm = S.cm, E = S.E, cfg = cm.cfg || {}, eng = cm.eng || {};
    out.cfg = cm.id || null;
    out.variant = { engine: cfg.engine || eng.id, banks: eng.banks || 1, cyl: eng.cylinders || 4, drive: cfg.drive || 'FWD', trans: cfg.trans || 'AT', name: eng.name || '' };
    out.active = S.active ? S.active() : false;
    var sy = []; try { sy = S.symptoms().symptoms.map(function (s) { return s.text; }); } catch (e) { sy = []; }
    // lamps: the same check the engine's symptoms() uses (each lamp commanded on, key on, engine off)
    (cm.loads || []).forEach(function (l) {
      if (l.kind !== 'lamp') return;
      var k = lampKey(l), on = false;
      try { on = !!E.loadWorks(cm, S.solve('KOEO', { command: [l.driver] }), l); } catch (e) { on = false; }
      // park/tail share one driver; a lamp group is lit only if every load in it works
      out.lamps[k] = (k in out.lamps) ? (out.lamps[k] && on) : on;
    });
    // dash
    try { out.dash.mil = !!S.mil().on; } catch (e) {}
    sy.forEach(function (t) { DASH_TEXT.forEach(function (m) { if (m[0].test(t)) m[1].forEach(function (id) { out.dash[id] = true; }); }); });
    if (sy.some(function (t) { return /Instrument cluster dark/i.test(t); })) out.cluster = 'dark';
    else if (S.curMods && S.curMods().battery === 'weak') out.cluster = 'dim'; // engine battery state "weak" (T-BAT-WEAK)
    out.crank = sy.filter(function (t) { return /^(No crank|Slow crank|Cranks but does not start)/.test(t); })[0] || '';
    // corroded battery post: active high-resistance joint on a segment that lands on a battery post, and the fault's own fix cleans a terminal
    if (out.active && S.fault) {
      var mods = S.curMods(), fix = S.fault.fix || [], cleans = fix.some(function (f) { return f.action === 'clean_terminal'; });
      Object.keys(mods.hr || {}).forEach(function (segId) {
        var seg = (cm.segById || {})[segId]; if (!seg || !cleans) return;
        [seg.from, seg.to].forEach(function (n) { if (n === 'BAT/POS') out.battery.pos = 'corroded'; if (n === 'BAT/NEG') out.battery.neg = 'corroded'; });
      });
    }
    // cooling fans: engine symptom text
    sy.forEach(function (t) {
      var m = /^(.*?fan.*?) (inoperative|runs whenever the key is on)/i.exec(t); if (!m) return;
      var n = /2/.test(m[1]) ? 'FAN2' : 'FAN1'; out.fans[n] = /inoperative/i.test(m[2]) ? 'dead' : 'stuck-on';
    });
    out.rough = sy.some(function (t) { return /^Rough idle/i.test(t); });
    out.symptoms = sy;
    return out;
  }
  // what changed against the healthy car (used by the mapping report and tests)
  function visibleDiff(L) {
    var d = [];
    Object.keys(L.lamps).forEach(function (k) { if (!L.lamps[k]) d.push('lamp ' + k + ' dark'); });
    Object.keys(L.dash).forEach(function (k) { if (L.dash[k]) d.push('dash ' + k); });
    if (L.cluster !== 'on') d.push('cluster ' + L.cluster);
    if (L.battery.pos) d.push('battery + ' + L.battery.pos); if (L.battery.neg) d.push('battery - ' + L.battery.neg);
    Object.keys(L.fans).forEach(function (k) { d.push(k + ' ' + L.fans[k]); });
    if (L.rough) d.push('rough idle shake');
    return d;
  }
  var api = { look: look, visibleDiff: visibleDiff, LAMP_PART: LAMP_PART };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GDPCarVisuals = api;
})(typeof window !== 'undefined' ? window : this);
