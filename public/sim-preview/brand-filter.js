/* Gidipea Shop Bay: no trademarked brand names on screen (TOOL-NAMES-01, 2026-12-06).
   Why: the founder asked that no real tool / parts brand (e.g. "Power Probe", Fluke, Snap-on, Autel, Bosch ...) shows to players.
   The site's own text was rewritten at the source. Text that comes from the fault engine and the car / code data (warnings, spec
   notes, code descriptions) is shared, synced data that this lane must not edit, so this small display filter rewrites those
   names generically in what the page SHOWS (text, title, aria-label, alt, placeholder). The data files themselves are unchanged and
   keep their source citations (URLs) for the team. Internal ids and file names (pprobe, p-pprobe) are not user text and stay.
   Who uses it: loaded first by sim-preview/index.html; window.GDPBrand.clean(s) / BRANDS for tests and other scripts. */
(function () {
  'use strict';
  // most specific first; each entry: [pattern, generic wording]
  var MAP = [
    [/\bPOWER PROBE\b/g, 'CIRCUIT PROBE'], [/\bPower[\s-]?Probe\b/g, 'Circuit Probe'], [/\bpower[\s-]?probe\b/g, 'circuit probe'],
    [/\bFluke\s*\d+(?:\s*\/\s*\d+)?V?\b/g, 'a handheld meter'], [/\bFluke's\b/g, "a meter maker's"], [/\bFluke\b/g, 'a meter maker'],
    [/\bBosch[- ]based\b/g, 'supplier-built'], [/\bBosch\s+(ME|MED|EDC)(\d)/g, '$1$2'], [/\band Bosch\b/g, 'and some supplier systems'], [/\bBosch(?: Motorsport| Mobility)?\b/g, 'a parts supplier'],
    [/\bHELLA's\b|\bHella's\b/g, "a parts maker's"], [/\bHELLA\b|\bHella\b/g, 'a parts maker'],
    [/\bDenso's\b|\bDENSO's\b/g, "a parts maker's"], [/\bDenso\b|\bDENSO\b/g, 'a parts maker'],
    [/\bDelphi(?: Technologies)?'s\b/g, "a parts maker's"], [/\bDelphi(?: Technologies)?\b/g, 'a parts maker'],
    [/\bSnap-?on\b|\bSnap-On\b|\bSNAP-ON\b/g, 'a tool maker'], [/\bBlue-?Point\b/g, 'a tool maker'], [/\bMac Tools\b/g, 'a tool maker'],
    [/\bMatco\b/g, 'a tool maker'], [/\bAutel\b/g, 'a tool maker'], [/\bTopdon\b|\bTOPDON\b/g, 'a tool maker'], [/\bThinkcar\b/g, 'a tool maker'],
    [/\bLaunch X-?431\b|\bLaunch Tech\b/g, 'a scan tool'], [/\bInnova\b/g, 'a tool maker'], [/\bKlein Tools\b|\bKlein\b/g, 'a tool maker'],
    [/\bMilwaukee\b/g, 'a tool maker'], [/\bOTC\b/g, 'a tool maker'], [/\bFoxwell\b/g, 'a tool maker'], [/\bMidtronics\b/g, 'a tool maker'],
    [/\bPico[Ss]cope\b/g, 'lab scope'], [/\bPico (?:Automotive(?: Diagnostics)?|Technology)\b/g, "a scope maker's channel"], [/\bPico\b/g, 'a scope maker']
  ];
  // third-party YouTube titles shown verbatim (founder: no YouTube changes); never rewritten
  var KEEP = ['Picoscope Basics Part 1 (scale, time base and trigger settings)'];
  var ANY = /POWER PROBE|Power[\s-]?Probe|power[\s-]?probe|Fluke|Bosch|HELLA|Hella|Denso|DENSO|Delphi|Snap-?[oO]n|SNAP-ON|Blue-?Point|Mac Tools|Matco|Autel|Topdon|TOPDON|Thinkcar|Launch X-?431|Launch Tech|Innova|Klein|Milwaukee|\bOTC\b|Foxwell|Midtronics|Pico[Ss]cope|\bPico\b/;
  function clean(s) { if (!s || !ANY.test(s) || KEEP.indexOf(String(s).trim()) >= 0) return s; MAP.forEach(function (m) { s = s.replace(m[0], m[1]); }); return s; }
  var ATTR = ['title', 'aria-label', 'alt', 'placeholder'];
  function fixEl(el) { ATTR.forEach(function (a) { var v = el.getAttribute && el.getAttribute(a); if (v && ANY.test(v)) el.setAttribute(a, clean(v)); }); }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (ANY.test(root.nodeValue)) root.nodeValue = clean(root.nodeValue); return; }
    if (root.nodeType !== 1 || root.tagName === 'SCRIPT' || root.tagName === 'STYLE') return;
    fixEl(root);
    var tw = document.createTreeWalker(root, 5 /* element + text */, null), n;
    while ((n = tw.nextNode())) { if (n.nodeType === 3) { if (ANY.test(n.nodeValue) && !(n.parentNode && /SCRIPT|STYLE/.test(n.parentNode.tagName))) n.nodeValue = clean(n.nodeValue); } else fixEl(n); }
  }
  function start() {
    walk(document.body);
    if (!window.MutationObserver) return;
    new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        if (m.type === 'characterData') { if (ANY.test(m.target.nodeValue)) m.target.nodeValue = clean(m.target.nodeValue); }
        else if (m.type === 'attributes') fixEl(m.target);
        else m.addedNodes.forEach(walk);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  window.GDPBrand = { clean: clean, test: function (s) { return ANY.test(s || ''); }, pattern: ANY };
})();
