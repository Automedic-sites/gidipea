/* Gidipea player layer (2026-12-05 human review): ONE rank, XP, streak, daily challenges and learn-it -> prove-it quests
   shared by the lesson site (index.html) and the Shop Bay game (sim-preview/). Pure localStorage, same origin, no backend.
   Reads:  lesson progress  "gdp-progress-<uid|guest>" (key of the signed-in user is stored in "gdp-progress-key")
           Shop Bay profile "gdp-sim-xp"
   Writes: "gdp-player" { v, ev:[{d,k,...}], claimed:{ "YYYY-MM-DD": [challengeId] }, bonus }
   Removes nothing from either app: both keep their own stores; this file only adds a layer on top. */
(function (root) {
  'use strict';
  var KEY = 'gdp-player';
  var RANKS = [[1, 'Shop Rookie', 'Your first work orders. Learn the safety rules, then fix your first car.'],
    [2, 'Lube Tech', 'You can find your way around a battery and a meter. Try your first Tech job.'],
    [4, 'Junior Tech', 'Relays, drivers and sensor feeds. Tech jobs are your bread and butter now.'],
    [6, 'Line Tech', 'You prove before you replace. Try a Master job: CAN networks and modules.'],
    [9, 'Senior Tech', 'Customers ask for you by name. Chase three-star Master fixes.'],
    [12, 'Master Tech', 'You read wiring diagrams like a map. Help the next rookie.'],
    [16, 'Shop Legend', 'Every track, every bay. The shop runs on your word.']];
  /* learn it -> prove it: which Shop Bay jobs prove each lesson. sys = fault systems (engine ids); null = any job at that level or above */
  var PRACTICE = {
    'GDP-FND-101': { lvl: 'apprentice', sys: null, what: 'any Apprentice job (work safe, prove before you fix)' },
    'GDP-FND-102': { lvl: 'apprentice', sys: null, what: 'any Apprentice job with the multimeter' },
    'GDP-FND-103': { lvl: 'apprentice', sys: ['IGN', 'FUE'], what: 'an ignition or fuel injection job' },
    'GDP-FND-104': { lvl: 'tech', sys: ['COL'], what: 'a cooling system job' },
    'GDP-ELEC-101': { lvl: 'apprentice', sys: null, what: 'any Apprentice job (volts, ohms, voltage drop)' },
    'GDP-ELEC-102': { lvl: 'apprentice', sys: null, what: 'any job, using the wiring diagram' },
    'GDP-ELEC-103': { lvl: 'apprentice', sys: ['CHG', 'STR'], what: 'a battery, cable or charging job' },
    'GDP-ELEC-104': { lvl: 'apprentice', sys: ['STR'], what: 'a starting system job' },
    'GDP-ELEC-105': { lvl: 'apprentice', sys: ['IGN'], what: 'an ignition coil job' },
    'GDP-DIAG-101': { lvl: 'apprentice', sys: null, what: 'any job that starts with a scan' },
    'GDP-DIAG-102': { lvl: 'tech', sys: null, what: 'any Tech job (sensor feeds, drivers)' },
    'GDP-DIAG-103': { lvl: 'tech', sys: null, what: 'any Tech job' },
    'GDP-DIAG-104': { lvl: 'master', sys: ['NET'], what: 'a Master CAN network job' }
  };
  var LVL_RANK = { apprentice: 0, tech: 1, master: 2 };
  var SYS_NAME = { STR: 'starting', CHG: 'charging', IGN: 'ignition', FUE: 'fuel injection', AIR: 'intake', EVP: 'EVAP', EXH: 'exhaust', COL: 'cooling', LGT: 'lighting', BDY: 'body', NET: 'CAN network', FUSE: 'fuse & relay' };

  /* daily challenges: 3 a day (one learn, one Shop Bay, one wild card), same set for everyone on a given date */
  var CH = [
    { id: 'l-study', g: 'learn', xp: 25, t: 'Study a lesson', s: 'Finish the slides (or the video) of any lesson.', ok: function (x) { return x.study >= 1; } },
    { id: 'l-pass', g: 'learn', xp: 30, t: 'Pass a quiz', s: 'Score 80% or better on any lesson quiz.', ok: function (x) { return x.pass >= 1; } },
    { id: 'l-ace', g: 'learn', xp: 40, t: 'Ace a quiz', s: 'Get every question right on a lesson quiz.', ok: function (x) { return x.ace >= 1; } },
    { id: 's-fix', g: 'bay', xp: 30, t: 'Fix a customer\u2019s car', s: 'Close one Shop Bay job with the right repair.', ok: function (x) { return x.fix >= 1; } },
    { id: 's-nohint', g: 'bay', xp: 35, t: 'No whispers', s: 'Fix a Shop Bay job without asking Torque.', ok: function (x) { return x.nohint >= 1; } },
    { id: 's-book', g: 'bay', xp: 35, t: 'Beat the book', s: 'Fix a job at or under book time.', ok: function (x) { return x.book >= 1; } },
    { id: 's-clean', g: 'bay', xp: 35, t: 'Right first time', s: 'Fix a job with no comeback.', ok: function (x) { return x.clean >= 1; } },
    { id: 'w-tech', g: 'wild', xp: 45, t: 'Step up to Tech', s: 'Fix a Tech or Master level job.', ok: function (x) { return x.tech >= 1; } },
    { id: 'w-two', g: 'wild', xp: 40, t: 'Double shift', s: 'Fix two Shop Bay jobs today.', ok: function (x) { return x.fix >= 2; } },
    { id: 'w-loop', g: 'wild', xp: 50, t: 'Learn it, prove it', s: 'Pass a quiz AND fix a car on the same day.', ok: function (x) { return x.pass >= 1 && x.fix >= 1; } },
    { id: 'w-two-lessons', g: 'wild', xp: 40, t: 'Two-lesson night', s: 'Study two different lessons today.', ok: function (x) { return x.studyIds >= 2; } }
  ];
  var SWEEP = 50;
  /* GAM-01 (2026-12-05): weekly challenges. Same 3 for everyone in a week (seeded by the week's Monday), reset Monday 00:00 local
     time, computed only from logged events (no new store besides the claim list), XP into the one shared rank. */
  var WEEKLY = [
    { id: 'wk-3lessons', g: 'learn', xp: 100, t: 'Three lessons', s: 'Study 3 different lessons this week.', goal: 3, val: function (x) { return x.studyIds; } },
    { id: 'wk-3quiz', g: 'learn', xp: 100, t: 'Quiz run', s: 'Pass 3 quizzes this week (80% or better).', goal: 3, val: function (x) { return x.pass; } },
    { id: 'wk-5cars', g: 'bay', xp: 120, t: 'Five-car week', s: 'Fix 5 Shop Bay jobs this week.', goal: 5, val: function (x) { return x.fix; } },
    { id: 'wk-clean3', g: 'bay', xp: 100, t: 'Clean sheet', s: 'Fix 3 jobs with no comeback this week.', goal: 3, val: function (x) { return x.clean; } },
    { id: 'wk-3star', g: 'bay', xp: 100, t: 'Three-star tech', s: 'Earn 3 stars on one fix this week.', goal: 1, val: function (x) { return x.star3; } },
    { id: 'wk-show4', g: 'wild', xp: 120, t: 'Show up', s: 'Be active on 4 different days this week.', goal: 4, val: function (x) { return x.days; } },
    { id: 'wk-master', g: 'wild', xp: 150, t: 'Master class', s: 'Fix a Master level job this week.', goal: 1, val: function (x) { return x.master; } },
    { id: 'wk-systems', g: 'wild', xp: 120, t: 'Every system', s: 'Fix jobs in 3 different systems this week.', goal: 3, val: function (x) { return x.systems; } },
    { id: 'wk-grinder', g: 'wild', xp: 120, t: 'Daily grinder', s: 'Finish all 3 daily work orders on 2 days this week.', goal: 2, val: function (x) { return x.sweeps; } }
  ];
  var WEEK_SWEEP = 100;
  /* GAM-02 (2026-12-05): badges. Each one is derived from stores that already exist (lessons, gdp-player events and claims,
     the Shop Bay profile), so they are retroactive; only the earned date is stored (gdp-player.badges). No gold (scan tool only). */
  function bestStreak(days) { var ks = Object.keys(days).sort(), best = 0, run = 0, prev = null; ks.forEach(function (k) { var p = k.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2], 12); if (prev && Math.round((d - prev) / 86400000) === 1) run++; else run = 1; if (run > best) best = run; prev = d; }); return best; }
  function wonJobs(c) { return c.ev.filter(function (e) { return e.k === 'job' && e.won; }); }
  function lessonsPassed(c) { var n = 0; for (var id in c.L.lessons) { var l = c.L.lessons[id]; if (l.total && l.best / l.total >= 0.8) n++; } return n; }
  function trackDone(c) {
    var names = root.GDP_LESSON_NAMES || (root.GDP_LESSONS ? root.GDP_LESSONS : null); if (!names) return false;
    var tr = {}; Object.keys(names).forEach(function (id) { var t = id.split('-').slice(0, 2).join('-'); (tr[t] = tr[t] || []).push(id); });
    return Object.keys(tr).some(function (t) { return tr[t].every(function (id) { var l = c.L.lessons[id] || {}; return (l.slides || l.video) && l.total && l.best / l.total >= 0.8; }); });
  }
  var BADGES = [
    { id: 'b-first-lesson', t: 'First lesson', s: 'Finish the slides or video of any lesson.', ic: 'book', ok: function (c) { for (var id in c.L.lessons) if (c.L.lessons[id].slides || c.L.lessons[id].video) return true; return c.ev.some(function (e) { return e.k === 'study'; }); } },
    { id: 'b-first-pass', t: 'Checked out', s: 'Pass a lesson quiz (80% or better).', ic: 'check', ok: function (c) { return lessonsPassed(c) > 0 || c.ev.some(function (e) { return e.k === 'quiz' && e.n && e.s / e.n >= 0.8; }); } },
    { id: 'b-perfect', t: 'Perfect quiz', s: 'Get every question right on a quiz.', ic: 'star', ok: function (c) { for (var id in c.L.lessons) { var l = c.L.lessons[id]; if (l.total && l.best === l.total) return true; } return c.ev.some(function (e) { return e.k === 'quiz' && e.n && e.s === e.n; }); } },
    { id: 'b-first-fix', t: 'First fix', s: 'Fix your first customer car in the Shop Bay.', ic: 'wrench', ok: function (c) { return (+c.sim.fixed || 0) >= 1 || wonJobs(c).length >= 1; } },
    { id: 'b-fix-5', t: 'Five cars', s: 'Fix 5 cars.', ic: 'car', ok: function (c) { return (+c.sim.fixed || 0) >= 5; } },
    { id: 'b-fix-25', t: 'Twenty-five cars', s: 'Fix 25 cars.', ic: 'car', ok: function (c) { return (+c.sim.fixed || 0) >= 25; } },
    { id: 'b-three-star', t: 'Three-star fix', s: 'Earn 3 stars on a job.', ic: 'star', ok: function (c) { return wonJobs(c).some(function (e) { return e.stars >= 3; }); } },
    { id: 'b-no-hint', t: 'No whispers', s: 'Fix a job without asking Torque for a hint.', ic: 'ear', ok: function (c) { return wonJobs(c).some(function (e) { return !e.hints; }); } },
    { id: 'b-tech', t: 'Tech ticket', s: 'Fix a Tech level job.', ic: 'gauge', ok: function (c) { return wonJobs(c).some(function (e) { return e.lvl === 'tech' || e.lvl === 'master'; }); } },
    { id: 'b-master', t: 'Master ticket', s: 'Fix a Master level job.', ic: 'net', ok: function (c) { return wonJobs(c).some(function (e) { return e.lvl === 'master'; }); } },
    { id: 'b-streak-3', t: 'Three-day streak', s: 'Be active 3 days in a row.', ic: 'flame', ok: function (c) { return c.best >= 3; } },
    { id: 'b-streak-7', t: 'Seven-day streak', s: 'Be active 7 days in a row.', ic: 'flame', ok: function (c) { return c.best >= 7; } },
    { id: 'b-fix-streak', t: 'Hot hands', s: 'Fix 5 jobs in a row without a give-up.', ic: 'bolt', ok: function (c) { return (+c.sim.best || 0) >= 5; } },
    { id: 'b-quest', t: 'Proved it', s: 'Complete a lesson quest: study, pass, prove it in the Shop Bay.', ic: 'shield', ok: function (c) { return Object.keys(PRACTICE).some(function (id) { var l = c.L.lessons[id] || {}; return (l.slides || l.video) && l.total && l.best / l.total >= 0.8 && GP.proved(id); }); } },
    { id: 'b-track', t: 'Track complete', s: 'Study and pass every lesson in one track.', ic: 'flag', ok: trackDone },
    { id: 'b-daily-sweep', t: 'Daily sweep', s: 'Finish all 3 daily work orders in one day.', ic: 'list', ok: function (c) { return Object.keys(c.S.claimed).some(function (d) { return (c.S.claimed[d] || []).indexOf('sweep') >= 0; }); } },
    { id: 'b-weekly-sweep', t: 'Weekly sweep', s: 'Finish all 3 weekly challenges in one week.', ic: 'cal', ok: function (c) { var w = c.S.claimedW || {}; return Object.keys(w).some(function (k) { return (w[k] || []).indexOf('sweep') >= 0; }); } },
    { id: 'b-rank', t: 'Junior Tech', s: 'Reach the Junior Tech rank (level 4).', ic: 'chev', ok: function (c) { return c.level >= 4; } }
  ];
  var ICON = { book: 'M-7 -6h6v12h-6zM1 -6h6v12h-6z', check: 'M-7 0l5 5 9-10', star: 'M0 -8l2.4 5 5.6.6-4.2 3.8 1.2 5.6L0 4.2l-5 2.8 1.2-5.6-4.2-3.8 5.6-.6z', wrench: 'M-6 6l8-8M2 -2a4 4 0 1 0 4-4l-2 2 1 2 2 1 2-2', car: 'M-8 2h16v4h-16zM-6 2l2-5h8l2 5M-5 7v1M5 7v1', ear: 'M-3 6c4 2 7-2 5-5-1-2 2-3 2-6a5 5 0 0 0-10 0', gauge: 'M-8 4a8 8 0 0 1 16 0M0 4l4-6', net: 'M-6 -5h4v4h-4zM2 -5h4v4h-4zM-2 3h4v4h-4zM-4 -1l2 4M4 -1l-2 4', flame: 'M0 8c-5 0-6-5-3-9 0 3 2 3 2 3 0-4 2-7 4-9 0 4 4 6 4 10 0 3-3 5-7 5z', bolt: 'M2 -9l-8 10h6l-2 8 8-10h-6z', shield: 'M0 -8l7 3v4c0 5-3 8-7 9-4-1-7-4-7-9v-4zM-3 0l2 3 4-5', flag: 'M-5 8v-16M-5 -8h10l-2 4 2 4h-10', list: 'M-6 -5h12M-6 0h12M-6 5h12', cal: 'M-7 -6h14v13h-14zM-7 -2h14M-3 -8v4M3 -8v4', chev: 'M-6 2l6-5 6 5M-6 7l6-5 6 5' };

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function json(k, d) { try { var r = ls(k); return r ? JSON.parse(r) : d; } catch (e) { return d; } }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function day(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function weekKey(d) { d = d ? new Date(d.getTime()) : new Date(); var k = (d.getDay() + 6) % 7; d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - k); return day(d); }
  function weekDays(wk) { var p = wk.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2], 12), out = []; for (var i = 0; i < 7; i++) { out.push(day(d)); d.setDate(d.getDate() + 1); } return out; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function xpFor(n) { return 100 * (n - 1) * n; }
  function levelOf(xp) { var n = 1; while (xp >= xpFor(n + 1)) n++; return n; }
  function rankOf(n) { var r = RANKS[0]; RANKS.forEach(function (x) { if (n >= x[0]) r = x; }); return r; }
  function nextRankOf(n) { for (var i = 0; i < RANKS.length; i++) if (RANKS[i][0] > n) return RANKS[i]; return null; }

  function store() { var s = json(KEY, null); if (!s || typeof s !== 'object') s = {}; s.v = 1; s.ev = Array.isArray(s.ev) ? s.ev : []; s.claimed = s.claimed || {}; s.bonus = +s.bonus || 0; return s; }
  function save(s) { if (s.ev.length > 600) s.ev = s.ev.slice(-600); ls(KEY, JSON.stringify(s)); }
  function lessons() { var k = ls('gdp-progress-key') || 'gdp-progress-guest'; var d = json(k, null); return d && d.lessons ? d : { lessons: {}, days: [] }; }
  function sim() { var p = json('gdp-sim-xp', null); return p && typeof p === 'object' ? p : { xp: 0, jobs: 0, fixed: 0, streak: 0, best: 0, stars: 0 }; }
  function lessonXp(d) { var s = 0; for (var id in d.lessons) { var l = d.lessons[id]; s += (l.slides ? 20 : 0) + (l.video ? 20 : 0) + (l.best || 0) * 10; } return s; }

  var GP = {
    RANKS: RANKS, PRACTICE: PRACTICE, xpFor: xpFor, levelOf: levelOf, rankOf: rankOf, day: day,
    sysName: function (s) { return SYS_NAME[s] || s; },
    /* the lesson site logs study and quiz events; the Shop Bay logs finished jobs */
    log: function (e) { var s = store(); e.d = e.d || day(); e.t = Date.now(); s.ev.push(e); save(s); return GP.check(); },
    events: function (d) { return store().ev.filter(function (e) { return !d || e.d === d; }); },
    /* xp: 'ext' = everything except the Shop Bay's own profile XP (the game adds its live number itself) */
    state: function (simXpOverride) {
      var L = lessons(), P = sim(), s = store(), lx = lessonXp(L), sx = simXpOverride == null ? (+P.xp || 0) : simXpOverride;
      var xp = lx + sx + s.bonus, n = levelOf(xp), r = rankOf(n), nr = nextRankOf(n);
      return { xp: xp, lessonXp: lx, simXp: sx, bonus: s.bonus, ext: lx + s.bonus, level: n, rank: r[1], rankLine: r[2], next: nr, nextAt: nr ? xpFor(nr[0]) : null,
        pct: Math.round(100 * (xp - xpFor(n)) / (xpFor(n + 1) - xpFor(n))), toNextLevel: xpFor(n + 1) - xp, streak: GP.streak(), fixed: +P.fixed || 0, jobs: +P.jobs || 0, stars: +P.stars || 0 };
    },
    streak: function () {
      var days = {}; (lessons().days || []).forEach(function (d) { days[d] = 1; }); store().ev.forEach(function (e) { days[e.d] = 1; });
      var d = new Date(), n = 0; if (!days[day(d)]) d.setDate(d.getDate() - 1);
      while (days[day(d)]) { n++; d.setDate(d.getDate() - 1); }
      return n;
    },
    tally: function (d) {
      var x = { study: 0, studyIds: 0, pass: 0, ace: 0, fix: 0, nohint: 0, book: 0, clean: 0, tech: 0 }, ids = {};
      GP.events(d || day()).forEach(function (e) {
        if (e.k === 'study') { x.study++; ids[e.id] = 1; }
        if (e.k === 'quiz' && e.n) { if (e.s / e.n >= 0.8) x.pass++; if (e.s === e.n) x.ace++; }
        if (e.k === 'job' && e.won) { x.fix++; if (!e.hints) x.nohint++; if (e.under) x.book++; if (!e.cb) x.clean++; if (e.lvl === 'tech' || e.lvl === 'master') x.tech++; }
      });
      x.studyIds = Object.keys(ids).length; return x;
    },
    challenges: function (d) {
      d = d || day();
      var seed = 0; for (var i = 0; i < d.length; i++) seed = (seed * 31 + d.charCodeAt(i)) >>> 0;
      var g = function (k) { return CH.filter(function (c) { return c.g === k; }); };
      var a = g('learn'), b = g('bay'), w = g('wild');
      var pick = [a[seed % a.length], b[(seed >>> 3) % b.length], w[(seed >>> 6) % w.length]];
      var x = GP.tally(d), cl = store().claimed[d] || [];
      return pick.map(function (c) { return { id: c.id, g: c.g, xp: c.xp, t: c.t, s: c.s, done: c.ok(x), claimed: cl.indexOf(c.id) >= 0 }; });
    },
    /* GAM-03 (2026-12-05): "one more job" nudge. Names the single nearest goal, computed from the same state the rest of
       this file uses, so it is always true: a daily work order one fix away, then a weekly challenge one fix away, then a
       badge one fix away, then the fix streak, then XP to the next level. Returns { k, t } (one line) or null. */
    nudge: function () {
      var st = GP.state(), P = sim(), x = GP.tally(day()), fixed = +P.fixed || 0, streak = +P.streak || 0, best = +P.best || 0;
      var d = GP.challenges().filter(function (c) { return !c.done && (c.g === 'bay' || c.id === 'w-tech' || (c.id === 'w-two' && x.fix === 1) || (c.id === 'w-loop' && x.pass >= 1)); })[0];
      if (d) return { k: 'daily', t: 'One fix from today\u2019s work order \u201c' + d.t + '\u201d \u00b7 +' + d.xp + ' XP' };
      var bayW = ['wk-5cars', 'wk-clean3', 'wk-3star', 'wk-master', 'wk-systems'];
      var w = (GP.weekly ? GP.weekly() : []).filter(function (c) { return !c.done && bayW.indexOf(c.id) >= 0 && c.goal - c.n === 1; })[0];
      if (w) return { k: 'weekly', t: 'One fix from this week\u2019s challenge \u201c' + w.t + '\u201d \u00b7 +' + w.xp + ' XP' };
      var have = {}; if (GP.badges) GP.badges().forEach(function (b) { if (b.earned || b.now) have[b.id] = 1; });
      if (fixed === 0 && !have['b-first-fix']) return { k: 'badge', t: 'Your first fix earns the \u201cFirst fix\u201d badge' };
      if (fixed === 4 && !have['b-fix-5']) return { k: 'badge', t: 'One more fix earns the \u201cFive cars\u201d badge' };
      if (fixed === 24 && !have['b-fix-25']) return { k: 'badge', t: 'One more fix earns the \u201cTwenty-five cars\u201d badge' };
      if (streak === 4 && best < 5 && !have['b-fix-streak']) return { k: 'badge', t: 'One more fix in a row earns the \u201cHot hands\u201d badge' };
      if (streak >= 2) return { k: 'streak', t: 'You are on a ' + streak + '-fix streak \u00b7 keep it alive' };
      return { k: 'level', t: st.toNextLevel + ' XP to Level ' + (st.level + 1) };
    },
    weekKey: weekKey,
    weeklyTally: function (wk) {
      var dd = weekDays(wk), x = { study: 0, studyIds: 0, pass: 0, fix: 0, clean: 0, star3: 0, master: 0, days: 0, systems: 0, sweeps: 0 }, ids = {}, days = {}, sys = {}, s = store();
      store().ev.forEach(function (e) {
        if (dd.indexOf(e.d) < 0) return; days[e.d] = 1;
        if (e.k === 'study') { x.study++; ids[e.id] = 1; }
        if (e.k === 'quiz' && e.n && e.s / e.n >= 0.8) x.pass++;
        if (e.k === 'job' && e.won) { x.fix++; if (!e.cb) x.clean++; if (e.stars >= 3) x.star3++; if (e.lvl === 'master') x.master++; if (e.sys) sys[e.sys] = 1; }
      });
      (lessons().days || []).forEach(function (d) { if (dd.indexOf(d) >= 0) days[d] = 1; });
      dd.forEach(function (d) { if ((s.claimed[d] || []).indexOf('sweep') >= 0) x.sweeps++; });
      x.studyIds = Object.keys(ids).length; x.days = Object.keys(days).length; x.systems = Object.keys(sys).length; return x;
    },
    weekly: function (d) {
      var wk = weekKey(d), seed = 0; for (var i = 0; i < wk.length; i++) seed = (seed * 37 + wk.charCodeAt(i)) >>> 0;
      var g = function (k) { return WEEKLY.filter(function (c) { return c.g === k; }); };
      var a = g('learn'), b = g('bay'), w = g('wild');
      var pick = [a[seed % a.length], b[(seed >>> 4) % b.length], w[(seed >>> 8) % w.length]];
      var x = GP.weeklyTally(wk), cl = (store().claimedW || {})[wk] || [];
      return pick.map(function (c) { var v = Math.min(c.goal, c.val(x)); return { id: c.id, g: c.g, xp: c.xp, t: c.t, s: c.s, goal: c.goal, n: v, done: v >= c.goal, claimed: cl.indexOf(c.id) >= 0, week: wk }; });
    },
    BADGES: BADGES,
    badges: function () {
      var s = store(), L = lessons(), days = {}; (L.days || []).forEach(function (d) { days[d] = 1; }); s.ev.forEach(function (e) { days[e.d] = 1; });
      var st = GP.state(), c = { S: s, L: L, ev: s.ev, sim: sim(), best: bestStreak(days), level: st.level }, got = s.badges || {};
      return BADGES.map(function (b) { var ok = false; try { ok = !!b.ok(c); } catch (e) { ok = false; } return { id: b.id, t: b.t, s: b.s, ic: b.ic, earned: got[b.id] || null, now: ok }; });
    },
    /* stamp badges that became true; returns the newly earned ones (pop-up shows them) */
    badgeCheck: function () {
      var list = GP.badges().filter(function (b) { return b.now && !b.earned; }); if (!list.length) return [];
      var s = store(); s.badges = s.badges || {}; list.forEach(function (b) { s.badges[b.id] = day(); }); save(s);
      GP.badgePopup(list); return list;
    },
    emblem: function (b, big) {
      var on = !!b.earned, sz = big ? 72 : 56;
      return '<svg class="gp-emb' + (on ? ' is-on' : '') + '" viewBox="-20 -20 40 40" width="' + sz + '" height="' + sz + '" aria-hidden="true"><path d="M0 -18L15.6 -9V9L0 18L-15.6 9V-9Z" class="gp-hex"/><path d="' + (ICON[b.ic] || ICON.star) + '" class="gp-ico"/></svg>';
    },
    badgesHTML: function () {
      GP.css(); var bs = GP.badges(), n = bs.filter(function (b) { return b.earned; }).length;
      // UI-IPAD (2026-12-05): earned badges always show; the locked ones (with how to earn each) sit behind a toggle. Nothing removed.
      var li = function (b) { return '<li class="gp-b' + (b.earned ? ' is-on' : '') + '">' + GP.emblem(b) + '<b>' + esc(b.t) + '</b><span>' + (b.earned ? 'Earned ' + esc(b.earned) : esc(b.s)) + '</span></li>'; };
      var on = bs.filter(function (b) { return b.earned; }), off = bs.filter(function (b) { return !b.earned; });
      return '<div class="gp-badges"><div class="gp-daily__h"><b>Badges \u00b7 ' + n + ' / ' + bs.length + '</b><small>Earned from what you already did; locked ones say how to earn them.</small></div>' +
        (on.length ? '<ul class="gp-bgrid">' + on.map(li).join('') + '</ul>' : '') +
        (off.length ? '<details class="gp-more"' + (on.length ? '' : ' open') + '><summary>Locked badges (' + off.length + ') \u00b7 how to earn them</summary><ul class="gp-bgrid">' + off.map(li).join('') + '</ul></details>' : '') + '</div>';
    },
    /* accessible unlock pop-up: one dialog; several at once = one summary. Waits for the Shop Bay level-up / results animation. */
    badgePopup: function (list) {
      if (typeof document === 'undefined' || !document.body || !list || !list.length) return;
      var lu = document.getElementById('ov-lvlup'), win = document.getElementById('ov-win');
      if (lu && !lu.classList.contains('hidden')) { setTimeout(function () { GP.badgePopup(list); }, 900); return; }
      if (win && !win.classList.contains('hidden') && !win.dataset.badgeWait) { win.dataset.badgeWait = '1'; setTimeout(function () { GP.badgePopup(list); }, 1600); return; }
      GP.css(); var old = document.getElementById('gp-bdlg'); if (old) old.remove();
      var one = list.length === 1, d = document.createElement('div'); d.id = 'gp-bdlg'; d.className = 'gp-bdlg';
      d.innerHTML = '<div class="gp-bcard" role="dialog" aria-modal="true" aria-labelledby="gp-bt"><div class="gp-bems">' + list.slice(0, 6).map(function (b) { return GP.emblem({ ic: b.ic, earned: 1 }, true); }).join('') + '</div>' +
        '<h2 id="gp-bt">' + (one ? 'Badge earned: ' + esc(list[0].t) : 'You\u2019ve earned ' + list.length + ' badges') + '</h2><p>' + (one ? esc(list[0].s) : list.map(function (b) { return esc(b.t); }).join(' \u00b7 ')) + '</p><button type="button" class="gp-bok" id="gp-bok">Nice</button></div>';
      document.body.appendChild(d); if (win) delete win.dataset.badgeWait;
      var prev = document.activeElement, close = function () { d.remove(); document.removeEventListener('keydown', esc1); if (prev && prev.focus) try { prev.focus(); } catch (e) { /* gone */ } };
      var esc1 = function (e) { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', esc1); d.querySelector('#gp-bok').addEventListener('click', close); d.addEventListener('click', function (e) { if (e.target === d) close(); });
      d.querySelector('#gp-bok').focus();
    },
    /* award XP for newly finished challenges (and the 3-of-3 sweep). Returns what was just earned, for a toast. */
    check: function () {
      var d = day(), cs = GP.challenges(d), s = store(), cl = s.claimed[d] = s.claimed[d] || [], got = [];
      cs.forEach(function (c) { if (c.done && cl.indexOf(c.id) < 0) { cl.push(c.id); s.bonus += c.xp; got.push({ t: c.t, xp: c.xp }); } });
      if (cs.every(function (c) { return c.done; }) && cl.indexOf('sweep') < 0) { cl.push('sweep'); s.bonus += SWEEP; got.push({ t: 'Daily sweep: all three done', xp: SWEEP }); }
      // GAM-01 weekly: claimed once per week, plus a weekly sweep bonus
      var wk = weekKey(), ws = GP.weekly(), cw = (s.claimedW = s.claimedW || {})[wk] = s.claimedW[wk] || [];
      ws.forEach(function (c) { if (c.done && cw.indexOf(c.id) < 0) { cw.push(c.id); s.bonus += c.xp; got.push({ t: 'Weekly: ' + c.t, xp: c.xp }); } });
      if (ws.every(function (c) { return c.done; }) && cw.indexOf('sweep') < 0) { cw.push('sweep'); s.bonus += WEEK_SWEEP; got.push({ t: 'Weekly sweep: all three done', xp: WEEK_SWEEP }); }
      if (got.length) { save(s); got.forEach(function (g) { GP.toast('Challenge complete \u00b7 ' + g.t, '+' + g.xp + ' XP'); }); }
      try { GP.badgeCheck(); } catch (e) { /* badges never block a challenge award */ }
      return got;
    },
    /* learn it -> prove it quest for one lesson */
    quest: function (id) {
      var l = lessons().lessons[id] || {}, pr = PRACTICE[id] || null, steps = [];
      steps.push({ k: 'study', t: 'Study it', s: 'Slides or video', done: !!(l.slides || l.video) });
      steps.push({ k: 'check', t: 'Pass the check', s: '80% or better on the quiz', done: !!(l.total && l.best / l.total >= 0.8) });
      if (pr) steps.push({ k: 'prove', t: 'Prove it in the Shop Bay', s: 'Fix ' + pr.what, done: GP.proved(id) });
      var n = steps.filter(function (x) { return x.done; }).length;
      return { id: id, steps: steps, done: n, total: steps.length, certified: n === steps.length, practice: pr };
    },
    proved: function (id) {
      var pr = PRACTICE[id]; if (!pr) return false;
      return store().ev.some(function (e) { return e.k === 'job' && e.won && LVL_RANK[e.lvl] >= LVL_RANK[pr.lvl] && (!pr.sys || pr.sys.indexOf(e.sys) >= 0); });
    },
    practiceUrl: function (id, base) {
      var pr = PRACTICE[id]; if (!pr) return null;
      return (base || 'sim-preview/') + '?level=' + pr.lvl + (pr.sys ? '&sys=' + pr.sys.join(',') : '') + '&from=' + encodeURIComponent(id);
    },
    /* lesson that teaches a Shop Bay fault system (for "learn it" links from the game) */
    lessonFor: function (sys, lvl) {
      var m = { STR: 'GDP-ELEC-104', CHG: 'GDP-ELEC-103', IGN: 'GDP-ELEC-105', FUE: 'GDP-FND-103', COL: 'GDP-FND-104', NET: 'GDP-DIAG-104', AIR: 'GDP-DIAG-102', EVP: 'GDP-DIAG-102', EXH: 'GDP-DIAG-102', LGT: 'GDP-ELEC-102', BDY: 'GDP-ELEC-102', FUSE: 'GDP-ELEC-102' };
      return m[sys] || (lvl === 'master' ? 'GDP-DIAG-104' : 'GDP-ELEC-101');
    },

    /* ---------- shared UI (self-styled, gp-* classes) ---------- */
    css: function () {
      if (document.getElementById('gp-css')) return;
      var c = document.createElement('style'); c.id = 'gp-css';
      c.textContent = [
        '.gp-daily{display:grid;gap:10px}',
        '.gp-daily__h{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}',
        '.gp-daily__h b{font-size:18px}.gp-daily__h small{font:600 12px/1.3 "JetBrains Mono",ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;opacity:.7}',
        '.gp-chs{display:grid;gap:8px;grid-template-columns:1fr}@media(min-width:760px){.gp-chs{grid-template-columns:repeat(3,1fr)}}',
        '.gp-ch{position:relative;display:grid;grid-template-columns:40px 1fr;gap:10px;align-items:start;padding:12px 14px;border:1.5px solid rgba(127,127,127,.35);border-radius:12px;background:rgba(255,255,255,.04);min-height:44px}',
        '.gp-ch i{width:40px;height:40px;border-radius:10px;display:grid;place-items:center;font:800 13px/1 "JetBrains Mono",ui-monospace,monospace;font-style:normal;border:2px solid currentColor;opacity:.85}',
        '.gp-ch>div{padding-right:34px;min-width:0}',
        '.gp-ch b{display:block;font-size:15px;line-height:1.25}.gp-ch span{display:block;font-size:13px;opacity:.75;line-height:1.35;margin-top:2px}',
        '.gp-ch em{position:absolute;top:10px;right:12px;font:700 12px "JetBrains Mono",ui-monospace,monospace;font-style:normal;color:#E85920}',
        '.gp-prog{display:block;height:6px;border-radius:6px;background:rgba(127,127,127,.25);margin-top:8px;overflow:hidden}.gp-prog>span{display:block;height:100%;background:#E85920;border-radius:6px;opacity:1}.gp-ch.is-done .gp-prog>span{background:#2F7D4F}',
        '.gp-more{margin-top:8px}.gp-more>summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font:700 14px/1.3 inherit;list-style:none}.gp-more>summary::-webkit-details-marker{display:none}.gp-more>summary::before{content:"+";display:inline-grid;place-items:center;width:22px;height:22px;margin-right:8px;border:1.5px solid currentColor;border-radius:6px;font:800 14px/1 ui-monospace,monospace}.gp-more[open]>summary::before{content:"\u2212"}',
        '.gp-bgrid{list-style:none;margin:10px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:10px}',
        '.gp-b{display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;padding:10px 8px;border:1.5px dashed rgba(127,127,127,.45);border-radius:12px}',
        '.gp-b.is-on{border-style:solid;border-color:#16181B}.gp-b b{font-size:14px;line-height:1.2}.gp-b span{font-size:12px;opacity:.75;line-height:1.3}',
        '.gp-emb .gp-hex{fill:none;stroke:#8B8F96;stroke-width:1.6;stroke-dasharray:3 2}.gp-emb .gp-ico{fill:none;stroke:#8B8F96;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}',
        '.gp-emb.is-on .gp-hex{fill:#16181B;stroke:#E85920;stroke-width:2;stroke-dasharray:none}.gp-emb.is-on .gp-ico{stroke:#F6F3EE}',
        '.gp-bdlg{position:fixed;inset:0;z-index:9999;background:rgba(22,24,27,.55);display:grid;place-items:center;padding:20px}',
        '.gp-bcard{background:#FFFDF9;color:#16181B;border:2px solid #16181B;border-radius:18px;max-width:420px;width:100%;padding:22px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.35);animation:gpbin .35s cubic-bezier(.2,1.4,.4,1)}',
        '.gp-bcard h2{font:800 20px/1.2 Inter,system-ui,sans-serif;margin:10px 0 6px}.gp-bcard p{margin:0 0 14px;font-size:14px;opacity:.8}.gp-bems{display:flex;justify-content:center;gap:6px;flex-wrap:wrap}',
        '.gp-bok{min-height:48px;min-width:120px;border-radius:12px;border:0;background:#E85920;color:#fff;font:800 16px Inter,system-ui,sans-serif;cursor:pointer}',
        '@keyframes gpbin{from{transform:scale(.9);opacity:0}}@media(prefers-reduced-motion:reduce){.gp-bcard{animation:none}}',
        '.gp-progn{font:700 12px "JetBrains Mono",ui-monospace,monospace;margin-top:3px}',
        '.gp-ch.is-done{border-color:#2F7D4F;background:rgba(47,125,79,.10)}.gp-ch.is-done i{background:#2F7D4F;border-color:#2F7D4F;color:#fff;opacity:1}.gp-ch.is-done em{color:#2F7D4F}',
        '.gp-ch[data-g="bay"]:not(.is-done) i{color:#E85920}',
        '.gp-hud{display:flex;align-items:center;gap:10px;min-width:0;text-decoration:none;color:inherit;min-height:44px;padding:4px 10px 4px 4px;border-radius:999px;border:1.5px solid rgba(127,127,127,.35)}',
        '.gp-hud__n{width:32px;height:32px;border-radius:50%;background:#E85920;color:#fff;display:grid;place-items:center;font:800 14px/1 Inter,system-ui,sans-serif;flex:0 0 auto}',
        '.gp-hud__t{display:flex;flex-direction:column;min-width:0;line-height:1.1}.gp-hud__t b{font-size:13px;white-space:nowrap}',
        '.gp-hud__bar{display:block;width:72px;height:5px;border-radius:5px;background:rgba(127,127,127,.3);overflow:hidden;margin-top:3px}.gp-hud__bar i{display:block;height:100%;background:#E85920}',
        '.gp-hud__s{font:700 12px "JetBrains Mono",ui-monospace,monospace;color:#E85920;white-space:nowrap}',
        '.gp-toasts{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9999;display:grid;gap:8px;width:min(420px,calc(100vw - 24px));pointer-events:none}',
        '.gp-toast{background:#16181B;color:#F6F3EE;border-left:5px solid #E85920;border-radius:12px;padding:12px 14px;box-shadow:0 10px 30px rgba(0,0,0,.35);display:flex;justify-content:space-between;gap:12px;font:600 14px/1.35 Inter,system-ui,sans-serif;animation:gpIn .35s ease}',
        '.gp-toast b{color:#FF9A66;font-family:"JetBrains Mono",ui-monospace,monospace;white-space:nowrap}',
        '@keyframes gpIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}',
        '.gp-quest{display:grid;gap:8px}.gp-steps{display:grid;gap:6px;grid-template-columns:1fr;list-style:none;margin:0;padding:0}@media(min-width:640px){.gp-steps{grid-template-columns:repeat(3,1fr)}}',
        '.gp-steps li{display:grid;grid-template-columns:28px 1fr;gap:8px;align-items:start;padding:10px 12px;border-radius:10px;border:1.5px dashed rgba(127,127,127,.45);font-size:14px;line-height:1.3}',
        '.gp-steps li i{width:28px;height:28px;border-radius:50%;border:2px solid currentColor;display:grid;place-items:center;font:800 12px/1 Inter,system-ui,sans-serif;font-style:normal;opacity:.7}',
        '.gp-steps li small{display:block;opacity:.7;font-size:12.5px}',
        '.gp-steps li.is-done{border-style:solid;border-color:#2F7D4F;background:rgba(47,125,79,.08)}.gp-steps li.is-done i{background:#2F7D4F;border-color:#2F7D4F;color:#fff;opacity:1}',
        '.gp-cert{display:inline-flex;align-items:center;gap:6px;font:700 12px "JetBrains Mono",ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;color:#2F7D4F}',
        '.gp-ranks{display:grid;gap:6px;list-style:none;margin:0;padding:0}',
        '.gp-ranks li{display:grid;grid-template-columns:44px 1fr auto;gap:10px;align-items:center;padding:8px 10px;border-radius:10px;font-size:14px;line-height:1.3;opacity:.55}',
        '.gp-ranks li b{display:block}.gp-ranks li small{display:block;opacity:.85}',
        '.gp-ranks li span{font:700 12px "JetBrains Mono",ui-monospace,monospace}',
        '.gp-ranks li i{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;border:2px solid currentColor;font:800 13px/1 Inter,system-ui,sans-serif;font-style:normal}',
        '.gp-ranks li.is-got{opacity:1}.gp-ranks li.is-got i{background:#16181B;color:#F6F3EE;border-color:#16181B}',
        '.gp-ranks li.is-now{opacity:1;background:rgba(232,89,32,.10);outline:2px solid #E85920}.gp-ranks li.is-now i{background:#E85920;border-color:#E85920;color:#fff}'
      ].join('\n');
      document.head.appendChild(c);
    },
    toast: function (msg, tail) {
      if (typeof document === 'undefined' || !document.body) return;
      GP.css();
      var box = document.getElementById('gp-toasts'); if (!box) { box = document.createElement('div'); box.id = 'gp-toasts'; box.className = 'gp-toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
      var t = document.createElement('div'); t.className = 'gp-toast'; t.innerHTML = '<span>' + esc(msg) + '</span>' + (tail ? '<b>' + esc(tail) + '</b>' : '');
      box.appendChild(t); setTimeout(function () { t.style.transition = 'opacity .4s'; t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 450); }, 4200);
    },
    dailyHTML: function (opts) {
      GP.css(); opts = opts || {};
      var cs = GP.challenges(), n = cs.filter(function (c) { return c.done; }).length;
      var mid = new Date(); mid.setHours(24, 0, 0, 0); var left = Math.max(0, mid - Date.now()), h = Math.floor(left / 3600000), m = Math.floor(left % 3600000 / 60000);
      return '<div class="gp-daily"><div class="gp-daily__h"><b>' + esc(opts.title || 'Today\u2019s work orders') + ' \u00b7 ' + n + ' / 3</b><small>New set in ' + h + ' h ' + pad(m) + ' m \u00b7 all 3 = +' + SWEEP + ' XP</small></div><div class="gp-chs">' +
        cs.map(function (c) { return '<div class="gp-ch' + (c.done ? ' is-done' : '') + '" data-g="' + c.g + '"><i aria-hidden="true">' + (c.done ? '\u2713' : c.g === 'learn' ? 'LRN' : c.g === 'bay' ? 'BAY' : 'XTR') + '</i><div><b>' + esc(c.t) + '</b><span>' + esc(c.s) + '</span></div><em>+' + c.xp + '</em></div>'; }).join('') + '</div></div>';
    },
    weeklyHTML: function (opts) {
      GP.css(); opts = opts || {};
      var cs = GP.weekly(), n = cs.filter(function (c) { return c.done; }).length;
      var nx = new Date(), k = (nx.getDay() + 6) % 7; nx.setHours(0, 0, 0, 0); nx.setDate(nx.getDate() - k + 7); var left = Math.max(0, nx - Date.now()), dd = Math.floor(left / 86400000), hh = Math.floor(left % 86400000 / 3600000);
      return '<div class="gp-daily gp-weekly"><div class="gp-daily__h"><b>' + esc(opts.title || 'This week\u2019s challenges') + ' \u00b7 ' + n + ' / 3</b><small>Resets Monday \u00b7 in ' + dd + ' d ' + hh + ' h \u00b7 all 3 = +' + WEEK_SWEEP + ' XP</small></div><div class="gp-chs">' +
        cs.map(function (c) { var pct = Math.round(100 * c.n / c.goal); return '<div class="gp-ch' + (c.done ? ' is-done' : '') + '" data-g="' + c.g + '"><i aria-hidden="true">' + (c.done ? '\u2713' : c.g === 'learn' ? 'LRN' : c.g === 'bay' ? 'BAY' : 'XTR') + '</i><div><b>' + esc(c.t) + '</b><span>' + esc(c.s) + '</span>' +
          '<span class="gp-prog" role="progressbar" aria-valuemin="0" aria-valuemax="' + c.goal + '" aria-valuenow="' + c.n + '" aria-label="' + esc(c.t) + ' progress"><span style="width:' + pct + '%"></span></span><span class="gp-progn">' + c.n + ' / ' + c.goal + '</span></div><em>+' + c.xp + '</em></div>'; }).join('') + '</div></div>';
    },
    questHTML: function (id) {
      GP.css(); var q = GP.quest(id);
      return '<div class="gp-quest"><ol class="gp-steps">' + q.steps.map(function (s, i) { return '<li class="' + (s.done ? 'is-done' : '') + '"><i aria-hidden="true">' + (s.done ? '\u2713' : i + 1) + '</i><span><b>' + esc(s.t) + '</b><small>' + esc(s.s) + '</small></span></li>'; }).join('') + '</ol></div>';
    },
    rankPathHTML: function () {
      GP.css(); var S = GP.state();
      return '<ol class="gp-ranks">' + RANKS.map(function (r, i) {
        var nx = RANKS[i + 1], now = S.level >= r[0] && (!nx || S.level < nx[0]), got = S.level >= r[0];
        return '<li class="' + (now ? 'is-now' : got ? 'is-got' : '') + '"><i aria-hidden="true">' + r[0] + '</i><div><b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + '</small></div><span>' + (now ? 'YOU' : got ? '\u2713' : xpFor(r[0]) + ' XP') + '</span></li>';
      }).join('') + '</ol>';
    }
  };
  /* SIGNIN-SYNC-01 (2026-12-06): XP of each claimable id, so gdp-sync.js can recompute the challenge bonus after merging claims
     from two devices (read-only table; nothing here changes how claims are made). */
  GP.CLAIM_XP = (function () { var d = { sweep: SWEEP }, w = { sweep: WEEK_SWEEP }; CH.forEach(function (c) { d[c.id] = c.xp; }); WEEKLY.forEach(function (c) { w[c.id] = c.xp; }); return { daily: d, weekly: w }; })();
  root.GDPPlayer = GP;
})(typeof window !== 'undefined' ? window : this);
