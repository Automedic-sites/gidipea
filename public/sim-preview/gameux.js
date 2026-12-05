/* Gidipea Shop Bay: game-style navigation layer (UX-GAME-01, 2026-12-05).
   What: makes it obvious where you are in a job and what to do next, the way a console / tablet sim game does it.
     1. Objective tracker (#gx-trk): a compact strip in the HUD with the job loop
          Job card -> Verify -> Diagnose -> Repair -> Verify fix -> Payout
        Each step is done / now / skipped, plus a one-line objective for the current step.
     2. One next action (#gx-next), and the button / tool it would press glows in place (.gx-target): a single highlighted button in the tool hotbar (thumb reach: bottom right on tablet
        landscape / desktop, a full-width row above the tools on phone / tablet portrait). It only presses buttons that
        already exist (Verify, a tool, SCAN, Do the repair, Next customer). It never names a part or the fault, so it gives
        nothing away: it is the same advice Torque and the How to play card already give (verify, scan, prove it, repair).
     3. Hotbar: number badges 1-5 on the tools and keys 1-5 to switch tools (keyboard only; ignored while typing).
        Escape closes the topmost panel (quick help, key help, then what sim.js already closes: quick view, fuse box).
     4. Torque's 2.4 s corner reaction (#t-corner, sim.js corner()) is drawn as a notification inside the tracker strip
        (gameux.css), so it never sits over the ticket, the tool or the reading. Same poses, words and timing.
     5. Measures the HUD (tracker included) and the sticky car stage into CSS variables so sticky columns and
        scrollIntoView land below them (fixes the iPad portrait car stage covering the top of the meter LCD).
   REMOVE NOTHING: every existing button, hint and panel stays where it was and works as before; this file only adds.
   Reads game state through window.__sim (read-only). Engine and car data are not touched.
   Who uses it: loaded by sim-preview/index.html after adaptive.js. window.GDPGameUX.state() for tests. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var STEPS = [['job', 'Job card'], ['verify', 'Verify'], ['diagnose', 'Diagnose'], ['repair', 'Repair'], ['fix', 'Verify fix'], ['payout', 'Payout']];
  var TOOLS = ['meter', 'scan', 'pprobe', 'diagram', 'repair'];
  var trk = null, act = null, nextBtn = null, cur = null, cbSeen = 0, cbJob = null;

  function vis(el) { return el && !el.classList.contains('hidden'); }
  function sim() { return window.__sim || null; }

  // ---------------------------------------------------------------- build
  function build() {
    var hud = $('hud'), tray = $('tray'); if (!hud || !tray || trk) return;
    trk = document.createElement('div'); trk.className = 'gx-trk'; trk.id = 'gx-trk';
    trk.innerHTML = '<ol class="gx-steps" aria-label="Job progress">' + STEPS.map(function (s, i) {
      return '<li class="gx-step" data-step="' + s[0] + '"><i class="gx-n" aria-hidden="true">' + (i + 1) + '</i><span class="gx-l">' + s[1] + '</span><span class="gx-sr"></span></li>'; }).join('') +
      '</ol><p class="gx-obj" id="gx-obj" aria-live="polite"></p>';
    hud.appendChild(trk);
    act = document.createElement('div'); act.className = 'gx-act'; act.id = 'gx-act';
    act.innerHTML = '<button type="button" class="gx-next" id="gx-next"><small>Next</small><b id="gx-next-l">Verify the complaint</b><span class="gx-arr" aria-hidden="true">→</span></button>';
    tray.appendChild(act);
    nextBtn = $('gx-next');
    nextBtn.addEventListener('click', function () { if (cur && cur.go) cur.go(); later(); });
    // hotbar number badges
    TOOLS.forEach(function (t, i) { var b = $('t-' + t); if (b && !b.querySelector('.gx-key')) { var k = document.createElement('kbd'); k.className = 'gx-key'; k.setAttribute('aria-hidden', 'true'); k.textContent = String(i + 1); b.appendChild(k); b.setAttribute('aria-keyshortcuts', String(i + 1)); } });
  }

  // ---------------------------------------------------------------- state -> steps + next action
  function press(id) { var b = $(id); if (b && !b.disabled) b.click(); }
  function toView(el) { if (!el) return; try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); } }
  function compute() {
    var x = sim(), job = x && x.job, S = x && x.scenario, st = x && x.state;
    if (!job || !S || !document.body.classList.contains('in-job')) return null;
    if (cbJob !== job) { cbJob = job; cbSeen = job.comebacks || 0; }
    var log = S.log || [], tests = log.length, real = log.filter(function (l) { return l.tp !== 'SCAN'; }).length;
    var verified = !!job.verified, fixed = !!(job.verify || job.won), closed = !!job.closed, tool = st.tool;
    var cbOpen = vis($('ov-comeback')), winOpen = vis($('ov-win'));
    var s = { job: 'done', verify: '', diagnose: '', repair: '', fix: '', payout: '' }, now, a;
    s.verify = verified ? 'done' : tests ? 'skip' : 'now';
    if (closed) {
      s.diagnose = 'done'; s.repair = job.won ? 'done' : 'skip'; s.fix = job.won ? 'done' : 'skip'; s.payout = winOpen ? 'now' : 'done';
      now = 'payout';
      a = { tgt: winOpen ? 'w-next' : 'b-next2', label: 'Next customer', obj: job.won ? 'Paid out. Grab the next car.' : 'Keys handed back. Grab the next car.', go: function () { if (winOpen) press('w-next'); else press('b-next2'); } };
    } else if (fixed) {
      s.diagnose = 'done'; s.repair = 'done'; s.fix = 'now'; now = 'fix';
      a = { label: 'Checking the fix…', obj: 'The car is being checked. Payout next.', go: null, wait: true };
    } else if (tool === 'repair') {
      s.diagnose = real ? 'done' : 'now'; s.repair = 'now'; now = 'repair';
      if ((job.comebacks || 0) > cbSeen || cbOpen) {
        a = { tgt: 't-meter', label: 'Back to testing', obj: 'Comeback. Prove where the fault is before the next repair.', go: function () { cbSeen = job.comebacks || 0; if (cbOpen) press('cb-ok'); press('t-meter'); } };
      } else if (st.rTarget && st.rAction) {
        a = { tgt: 'b-repair', label: $('b-repair') ? $('b-repair').textContent.trim() : 'Do the repair', obj: 'Repair only what you proved.', go: function () { press('b-repair'); } };
      } else {
        a = { tgt: vis($('r-step3')) ? 'r-acts' : vis($('r-step2')) ? 'r-list' : 'r-cats', label: st.rTarget ? 'Pick how to fix it' : st.rCat ? 'Pick the part' : 'Pick what to fix', obj: 'Repair only what you proved.', go: function () { toView(vis($('r-step3')) ? $('r-step3') : vis($('r-step2')) ? $('r-step2') : $('r-cats')); } };
      }
    } else {
      s.diagnose = (verified || tests) ? 'now' : ''; now = s.verify === 'now' ? 'verify' : 'diagnose';
      if (!verified && !tests) a = { tgt: 'b-verify', label: 'Verify the complaint', obj: 'Turn the key and see the problem for yourself.', go: function () { press('b-verify'); toView($('b-verify')); } };
      else if (!st.scan && !real) a = tool === 'scan' ? { tgt: 'b-scan', label: 'Press SCAN', obj: 'Read every module for codes.', go: function () { press('b-scan'); } }
        : { tgt: 't-scan', label: 'Scan for codes', obj: 'Most techs scan first: codes point to a circuit.', go: function () { press('t-scan'); } };
      else if (!real) a = tool === 'meter' ? { tgt: 'm-list', label: 'Pick a test', obj: 'Prove it: measure the circuit the codes point to.', go: function () { toView($('m-search')); try { $('m-search').focus({ preventScroll: true }); } catch (e) { /* old Safari */ } } }
        : { tgt: 't-meter', label: 'Prove it with the meter', obj: 'Codes point to a circuit, not a part. Measure it.', go: function () { press('t-meter'); } };
      else a = { tgt: 't-repair', label: 'Proved it? Repair', obj: 'Keep testing until you can prove the fault, then repair.', go: function () { press('t-repair'); } };
    }
    return { steps: s, now: now, action: a, comeback: cbOpen };
  }

  function render() {
    if (!trk) return;
    var c = compute(); cur = c && c.action;
    document.body.classList.toggle('gx-on', !!c);
    if (!c) { document.querySelectorAll('.gx-target').forEach(function (e) { e.classList.remove('gx-target'); }); return; }
    trk.querySelectorAll('.gx-step').forEach(function (li) {
      var k = li.dataset.step, v = c.steps[k] || '';
      li.className = 'gx-step' + (v ? ' ' + v : '');
      if (k === c.now) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      li.querySelector('.gx-sr').textContent = v === 'done' ? ' (done)' : v === 'skip' ? ' (skipped)' : v === 'now' ? ' (now)' : '';
    });
    trk.dataset.now = c.now;
    var o = $('gx-obj'); if (o.textContent !== c.action.obj) o.textContent = c.action.obj;
    var l = $('gx-next-l'); if (l.textContent !== c.action.label) l.textContent = c.action.label;
    nextBtn.disabled = !c.action.go; nextBtn.classList.toggle('wait', !!c.action.wait);
    act.dataset.now = c.now;
    // the same target glows in the world (the button / tool the next action presses), one at a time
    var t = c.action.tgt ? $(c.action.tgt) : null;
    document.querySelectorAll('.gx-target').forEach(function (e) { if (e !== t) e.classList.remove('gx-target'); });
    if (t) t.classList.add('gx-target');
    measure();
  }

  // ---------------------------------------------------------------- measuring (sticky offsets, toast slot, bottom padding)
  function measure() {
    var root = document.documentElement, hud = $('hud'), tray = $('tray'), cs = $('car-stage');
    if (!hud) return;
    if (document.body.classList.contains('gx-on')) {
      var pt = parseFloat(getComputedStyle(hud).paddingTop) || 0, safe = Math.max(0, pt - 4), h = Math.round(hud.getBoundingClientRect().height - safe);
      root.style.setProperty('--hud-h', h + 'px');
      if (trk) { var r = trk.getBoundingClientRect(); root.style.setProperty('--gx-trk-top', Math.round(r.top) + 'px'); root.style.setProperty('--gx-trk-left', Math.round(r.left) + 'px'); root.style.setProperty('--gx-trk-w', Math.round(r.width) + 'px'); root.style.setProperty('--gx-trk-h', Math.round(r.height) + 'px'); }
      var sticky = cs && getComputedStyle(cs).position === 'sticky' ? Math.round(cs.getBoundingClientRect().height) : 0;
      root.style.setProperty('--gx-stage-h', sticky + 'px');
      var th = tray ? Math.round(tray.getBoundingClientRect().height) : 0, rb = $('ro'), rh = rb && !rb.classList.contains('hidden') && !rb.classList.contains('docked') ? Math.round(rb.getBoundingClientRect().height) : 0;
      root.style.setProperty('--gx-tray-real', th + 'px'); root.style.setProperty('--gx-bottom', (th + rh) + 'px');
    } else {
      ['--hud-h', '--gx-trk-top', '--gx-trk-left', '--gx-trk-w', '--gx-trk-h', '--gx-stage-h', '--gx-tray-real', '--gx-bottom'].forEach(function (k) { root.style.removeProperty(k); });
    }
  }

  // ---------------------------------------------------------------- keys
  function keys(e) {
    var t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (e.key === 'Escape') {
      if (vis($('qh'))) { press('qh-close'); return; }
      if (vis($('kb-help'))) { press('b-keyhelp'); return; }
      return; // quick view, fuse box and full-screen diagram already close on Escape (sim.js, diagram-tools.js)
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey || !document.body.classList.contains('gx-on')) return;
    var n = parseInt(e.key, 10);
    if (n >= 1 && n <= TOOLS.length && !document.querySelector('.ov:not(.hidden)')) { e.preventDefault(); press('t-' + TOOLS[n - 1]); }
  }

  // ---------------------------------------------------------------- wiring
  var q = null;
  function later() { clearTimeout(q); q = setTimeout(render, 30); setTimeout(render, 650); }
  function init() {
    build(); render();
    if (window.MutationObserver) {
      var mo = new MutationObserver(later);
      mo.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-lay'] });
      ['notes', 'ov-win', 'ov-comeback', 'b-verify', 'r-step2', 'r-step3', 'b-repair', 'st-body', 'scr-job'].forEach(function (id) { var e = $(id); if (e) mo.observe(e, { attributes: true, childList: true, subtree: id === 'notes' || id === 'st-body' }); });
      var ro = $('panel-host'); if (ro) mo.observe(ro, { attributes: true, attributeFilter: ['data-tool'] });
    }
    document.addEventListener('click', later, true);
    document.addEventListener('keydown', keys);
    window.addEventListener('resize', later); window.addEventListener('gdp-layout', later); window.addEventListener('orientationchange', function () { setTimeout(render, 150); });
    if (window.ResizeObserver) { var rz = new ResizeObserver(function () { measure(); }); ['hud', 'tray', 'car-stage'].forEach(function (id) { if ($(id)) rz.observe($(id)); }); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.GDPGameUX = { state: function () { return compute(); }, render: render };
})();
