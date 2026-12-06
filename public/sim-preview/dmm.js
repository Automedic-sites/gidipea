/* Gidipea Shop Bay: realistic multimeter face (DMM-01, 2026-12-05).
   What: the rotary dial (OFF, V AC, V DC, ohms, continuity, A), the auto-range LCD helper, the readout settling
   animation and the continuity beep. Who uses it: sim.js (multimeter section) calls window.GDPDmm.
   It draws and plays sound only: every number still comes from the fault engine through sim.js. No reading is made here.

   Sourced numbers used here (meter behaviour, not car data):
   - Continuity beeper: "Beeper on < 20 Ω, off > 250 Ω" (a common handheld meter's published specifications,
     https://www.fluke.com/en-us/product/electrical-testing/digital-multimeters/fluke-115 ).
   - Ohms auto-range steps 600.0 Ω / 6.000 kΩ / 60.00 kΩ / 600.0 kΩ / 6.000 MΩ / 40.00 MΩ (same published page).
     The game only switches the unit (Ω, kΩ, MΩ) by magnitude; it never adds digits the engine did not give.
   Game design (not sourced): the 300 ms settling roll, the beep tone (2.7 kHz square, 180 ms) and the dial angles. */
(function () {
  'use strict';
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var CONT_BEEP_OHM = 20; // common handheld meter: beeper on below 20 ohm (see header)
  // dial positions, left to right; angle 0 = straight up
  var POS = [
    { k: 'off', lab: 'OFF', name: 'Off', ang: -120 },
    { k: 'VAC', lab: 'V~', name: 'AC volts', ang: -72 },
    { k: 'V', lab: 'V⎓', name: 'DC volts', ang: -24 },
    { k: 'R', lab: 'Ω', name: 'Ohms', ang: 24 },
    { k: 'C', lab: '•)))', name: 'Continuity (beep)', ang: 72 },
    { k: 'A', lab: 'A', name: 'Amps', ang: 120 }
  ];
  var cur = 'off', onPick = null, ctx = null, muted = false;
  try { muted = localStorage.getItem('gdp-dmm-mute') === '1'; } catch (e) { /* private mode */ }

  function knobSVG() {
    // knob with grip ridges and a pointer; the whole <g class="knob-rot"> rotates
    var ridges = '';
    for (var i = 0; i < 24; i++) { var a = i * 15 * Math.PI / 180; ridges += '<line x1="' + (50 + 41 * Math.sin(a)).toFixed(1) + '" y1="' + (50 - 41 * Math.cos(a)).toFixed(1) + '" x2="' + (50 + 46 * Math.sin(a)).toFixed(1) + '" y2="' + (50 - 46 * Math.cos(a)).toFixed(1) + '"/>'; }
    return '<svg class="knob-svg" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" class="k-rim"/><g class="k-ridge">' + ridges + '</g>' +
      '<g class="knob-rot" id="knob-rot"><circle cx="50" cy="50" r="38" class="k-cap"/><rect x="44" y="10" width="12" height="46" rx="6" class="k-bar"/><rect x="47" y="12" width="6" height="18" rx="3" class="k-ptr"/></g></svg>';
  }
  function html() {
    return '<div class="dial2" role="radiogroup" aria-label="Meter dial">' + knobSVG() +
      POS.map(function (p) {
        var r = 47, x = 50 + r * Math.sin(p.ang * Math.PI / 180), y = 50 - r * Math.cos(p.ang * Math.PI / 180);
        return '<button type="button" class="dp dp-' + p.k + '" data-dial="' + p.k + '" role="radio" aria-checked="false" aria-label="' + p.name + '" style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%">' + p.lab + '</button>';
      }).join('') + '</div>' +
      '<button type="button" class="dmm-mute" id="dmm-mute" aria-pressed="' + (muted ? 'true' : 'false') + '">' + (muted ? 'Beep off' : 'Beep on') + '</button>';
  }
  function mount(host, cb) {
    if (!host) return; host.innerHTML = html(); onPick = cb;
    host.addEventListener('click', function (e) {
      var b = e.target.closest('[data-dial]'); if (b) { unlock(); if (onPick) onPick(b.dataset.dial, true); return; }
      if (e.target.closest('#dmm-mute')) { muted = !muted; try { localStorage.setItem('gdp-dmm-mute', muted ? '1' : '0'); } catch (err) { /* ignore */ } var m = host.querySelector('#dmm-mute'); m.textContent = muted ? 'Beep off' : 'Beep on'; m.setAttribute('aria-pressed', muted ? 'true' : 'false'); if (!muted) { unlock(); beep(); } }
    });
    host.addEventListener('keydown', function (e) {
      if (!e.target.closest('[data-dial]')) return;
      var i = idx(cur), n = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? i - 1 : null;
      if (n == null) return; e.preventDefault(); n = Math.max(0, Math.min(POS.length - 1, n));
      if (onPick) onPick(POS[n].k, true);
      var nb = host.querySelector('[data-dial="' + POS[n].k + '"]'); if (nb) nb.focus();
    });
    set('off');
  }
  function idx(k) { for (var i = 0; i < POS.length; i++) if (POS[i].k === k) return i; return 0; }
  function set(k) {
    if (idx(k) === 0 && k !== 'off') k = 'off';
    cur = k; var p = POS[idx(k)];
    var rot = document.getElementById('knob-rot'); if (rot) rot.style.transform = 'rotate(' + p.ang + 'deg)';
    document.querySelectorAll('.dial2 [data-dial]').forEach(function (b) { var on = b.dataset.dial === k; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
  }
  // Ohms auto-range for the LCD only: switch the unit by magnitude, keep the engine's own digits (no added precision)
  function autoRange(v, u) {
    if (u !== 'Ω') return [v, u];
    var n = Number(v); if (!isFinite(n) || String(v).trim() === '') return [v, u];
    function trim(x, d) { return String(Number(x.toFixed(d))); }
    if (Math.abs(n) >= 1e6) return [trim(n / 1e6, 3), 'MΩ'];
    if (Math.abs(n) >= 1000) return [trim(n / 1000, 3), 'kΩ'];
    return [v, u];
  }
  // settling: the final text is set at once (screen readers and tests read it); a short aria-hidden roll plays over it
  function settle(elV, finalText, prevText) {
    var to = parseFloat(finalText), from = parseFloat(prevText);
    elV.textContent = finalText;
    var wrap = elV.parentNode, old = wrap.querySelector('.lcd-roll'); if (old) old.remove();
    if (RM.matches || !isFinite(to) || !/^-?[\d.]+$/.test(String(finalText).trim())) return;
    if (!isFinite(from)) from = 0;
    var dec = (String(finalText).split('.')[1] || '').length, roll = document.createElement('span');
    roll.className = 'lcd-roll'; roll.setAttribute('aria-hidden', 'true'); wrap.appendChild(roll); elV.classList.add('rolling');
    var t0 = performance.now(), D = 300;
    (function step(t) {
      var k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3), jitter = k < 1 ? (Math.random() - 0.5) * Math.abs(to - from) * 0.08 * (1 - k) : 0;
      roll.textContent = (from + (to - from) * e + jitter).toFixed(dec);
      if (k < 1) requestAnimationFrame(step); else { roll.remove(); elV.classList.remove('rolling'); }
    })(t0);
  }
  // WebAudio beep: the AudioContext is created only inside a user tap (never auto-plays), honours the Beep on/off switch
  function unlock() {
    if (ctx || muted) return;
    try { var AC = window.AudioContext || window.webkitAudioContext; if (AC) ctx = new AC(); } catch (e) { ctx = null; }
  }
  function beep() {
    if (muted || !ctx) return false;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = 'square'; o.frequency.value = 2700; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.2); return true;
    } catch (e) { return false; }
  }
  // continuity verdict from an engine ohms reading: beeps under the sourced threshold
  function continuity(r) {
    var v = r && typeof r.value === 'number' ? r.value : null;
    if (v == null) return { beep: false, text: r && r.value === 'OL' ? 'OL: open, no beep' : 'No ohms value, no beep' };
    if (v < CONT_BEEP_OHM) return { beep: true, text: 'BEEP: under ' + CONT_BEEP_OHM + ' Ω (common handheld-meter beeper threshold)' };
    return { beep: false, text: 'No beep: ' + v + ' Ω is not under ' + CONT_BEEP_OHM + ' Ω (common handheld-meter beeper threshold)' };
  }
  window.GDPDmm = { mount: mount, set: set, get pos() { return cur; }, autoRange: autoRange, settle: settle, beep: beep, unlock: unlock, continuity: continuity, CONT_BEEP_OHM: CONT_BEEP_OHM, get muted() { return muted; } };
})();
