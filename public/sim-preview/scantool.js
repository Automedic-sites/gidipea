/* Gidipea Shop Bay: pro scan tool screens (SCN-01, 2026-12-05), modelled on tablet scanners (generic tablet-scanner style):
   status bar (VCI link, battery volts at the DLC, clock), breadcrumb, boot screen, vehicle ID, system list with a scan sweep,
   DTC rows with a freeze-frame button, live-data graphs, clear-codes confirm.
   Who uses it: sim.js (scan tool section) calls window.GDPScan to build HTML. It only formats what sim.js hands it:
   every code, status, freeze-frame value and PID sample comes from the fault engine. Nothing here makes up a number.
   Gold is reserved for the scan tool (see AGENTS.md design rules). */
(function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  // top status bar: VCI link, DLC volts (engine reading or ----), local clock
  function statusBar(o) {
    var d = new Date();
    return '<span class="sb-vci' + (o.powered ? ' on' : '') + '"><i></i>VCI ' + (o.powered ? 'linked' : 'no power') + '</span>' +
      '<span class="sb-batt" title="Battery voltage at the diagnostic connector (engine reading)">' + (o.volts ? esc(o.volts) : '--.- V') + '</span>' +
      '<span class="sb-time">' + two(d.getHours()) + ':' + two(d.getMinutes()) + '</span>';
  }
  function crumb(parts) { return parts.map(function (p, i) { return '<span' + (i === parts.length - 1 ? ' class="here"' : '') + '>' + esc(p) + '</span>'; }).join('<b aria-hidden="true">›</b>'); }
  function boot(words) {
    return '<div class="st-boot" aria-live="polite"><img src="gidipea-logo-gold.png" alt="" width="132" height="55"><div class="bt-t">GILDSCAN GS-9 · OBD-II / CAN</div><div class="bt-bar"><i></i></div><div class="bt-s">Linking to the vehicle… ' + esc(words) + '</div></div>';
  }
  function vehicle(o) {
    return '<div class="st-veh"><div class="vh-h">Vehicle identified</div>' +
      '<dl><dt>Make / model</dt><dd>Gidipea Reference Vehicle</dd><dt>Build</dt><dd>' + esc(o.words) + '</dd><dt>Config</dt><dd>' + esc(o.cfg) + '</dd>' +
      '<dt>VIN</dt><dd>none: training vehicle (no VIN is shown, none is made up)</dd><dt>Protocol</dt><dd>OBD-II over CAN (' + esc(o.buses) + ')</dd>' +
      '<dt>Modules</dt><dd>' + esc(o.mods) + '</dd></dl>' +
      '<div class="vh-tiles"><button type="button" class="st-tile go" data-go="scan">Auto scan<small>every module · 0.2 h</small></button><button type="button" class="st-tile" data-st-go="live">Live data<small>pick PIDs, graph them</small></button></div></div>';
  }
  // line graph of engine samples (one series), drawn as SVG; flat line when the engine gives a steady value
  function graph(title, unit, pts, spec) {
    var W = 300, H = 96, P = 6, vals = pts.filter(function (v) { return typeof v === 'number'; });
    if (!vals.length) return '<div class="st-graph"><div class="gh"><b>' + esc(title) + '</b><span>no number from the engine</span></div></div>';
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), pad = (mx - mn) * 0.25 || Math.max(Math.abs(mx) * 0.05, 0.5);
    var lo = mn - pad, hi = mx + pad, n = pts.length;
    var d = pts.map(function (v, i) { var x = P + (W - 2 * P) * (n > 1 ? i / (n - 1) : 0), y = H - P - (H - 2 * P) * ((v - lo) / (hi - lo)); return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); }).join('');
    var last = vals[vals.length - 1];
    return '<div class="st-graph"><div class="gh"><b>' + esc(title) + '</b><span class="gv">' + esc(last) + ' ' + esc(unit || '') + '</span></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(title) + ' over ' + n + ' samples, ' + esc(mn) + ' to ' + esc(mx) + ' ' + esc(unit || '') + '">' +
      [0.25, 0.5, 0.75].map(function (f) { return '<line x1="0" x2="' + W + '" y1="' + (H * f) + '" y2="' + (H * f) + '" class="gl"/>'; }).join('') +
      '<path d="' + d + '" class="gp"/></svg><div class="gf"><span>min ' + esc(mn) + '</span><span>max ' + esc(mx) + '</span>' + (spec ? '<span>' + esc(spec) + '</span>' : '') + '</div></div>';
  }
  function confirmClear() {
    return '<div class="st-confirm" role="alertdialog" aria-label="Clear codes?"><b>Clear all trouble codes?</b><p>This erases stored codes and freeze-frame data in every module that answers. Real faults set their codes again on the next test drive.</p>' +
      '<div class="cf-btns"><button type="button" class="st-tile" id="st-clear-no">Cancel</button><button type="button" class="st-tile go" id="st-clear-ok">Clear codes · 0.1 h</button></div></div>';
  }
  window.GDPScan = { statusBar: statusBar, crumb: crumb, boot: boot, vehicle: vehicle, graph: graph, confirmClear: confirmClear, esc: esc };
})();
