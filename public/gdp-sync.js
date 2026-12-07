/* Gidipea: account progress sync (SIGNIN-SYNC-01 / SYNC-01, 2026-12-06).
   What: when a player is signed in with Google (Firebase Auth), their progress is kept in Firestore at users/{uid} so it follows
   them across devices. localStorage stays the working copy and the offline cache; guests are untouched (nothing here runs
   until GDPSync.start(user) is called after a sign-in).
   Synced stores (the same keys both apps already use):
     lessons   "gdp-progress-<uid>"  (the signed-in player's lesson store; the guest store "gdp-progress-guest" is merged IN
                                     on sign-in so nothing done as a guest is lost; the guest copy itself is left in place)
     player    "gdp-player"          (events, daily / weekly claims, badges, challenge bonus: gdp-player.js)
     sim       "gdp-sim-xp"          (Shop Bay profile: xp, jobs, fixed, streak, best, stars: sim-preview/sim.js)
     tut       "gdp-sim-tut"         (Shop Bay tutorial seen)
   Merge = never lose progress: union of lessons / flags / days / events / claims / badges, max of scores and counters, newest
   timestamps, earliest badge date. Pure functions (GDPSync.merge.*) are unit-tested in node: tests/test_sync_merge.js.
   Firestore document users/{uid}: { v: 1, lessons, player, sim: JSON strings, tut: bool, updatedAt: ms, server: timestamp }.
   Stored as JSON strings so lesson ids and event fields never hit Firestore field-name rules. Rules: only that uid reads/writes.
   Failure mode: any Firestore error (offline, no database, rules, blocked script) falls back silently to local progress;
   Firestore logging is set to silent so it never adds console errors.
   Who uses it: index.html (Firebase block) and sim-preview/signin.js. Events fired on window:
     "gdp-sync-merged"  local stores were rewritten with merged data (apps reload their in-memory copies)
     "gdp-sync-status"  detail.state = off | syncing | synced | local (UI shows "saved to your account" or "on this device") */
(function (root) {
  'use strict';
  var FS_URL = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js';
  var MAX_EV = 600, MAX_DAYS = 400;

  // ---------------------------------------------------------------- pure merge helpers (node + browser)
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : null; }
  function num(x) { x = +x; return isFinite(x) ? x : 0; }
  function copy(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
  function sorted(o) { var out = {}; Object.keys(o).sort().forEach(function (k) { out[k] = o[k]; }); return out; }
  function union(a, b) { var out = [], seen = {}; (a || []).concat(b || []).forEach(function (v) { var k = typeof v + ':' + String(v); if (!seen[k]) { seen[k] = 1; out.push(v); } }); return out; }

  function mergeLesson(a, b) {
    if (!a || !b) { var one = a || b; return one ? sorted(copy(one)) : null; }
    var ta = num(a.t), tb = num(b.t), older = ta <= tb ? a : b, newer = ta <= tb ? b : a;
    var out = copy(older); Object.keys(newer).forEach(function (k) { out[k] = copy(newer[k]); });
    ['slides', 'video', 'quiz'].forEach(function (f) { if (a[f] || b[f]) out[f] = true; });
    if (a.best != null || b.best != null) {
      var ba = num(a.best), bb = num(b.best), win = ba > bb ? a : bb > ba ? b : (num(a.total) >= num(b.total) ? a : b);
      out.best = Math.max(ba, bb); if (win.total != null) out.total = win.total;
    }
    if (a.t != null || b.t != null) out.t = Math.max(ta, tb);
    return sorted(out);
  }
  function newestT(d) { var m = 0; Object.keys(d.lessons || {}).forEach(function (id) { m = Math.max(m, num((d.lessons[id] || {}).t)); }); return m; }
  /* lesson store { v, lessons: { id: { slides, video, quiz, best, total, t } }, days: [YYYY-MM-DD], last } */
  function mergeLessons(a, b) {
    a = obj(a) || {}; b = obj(b) || {};
    var la = obj(a.lessons) || {}, lb = obj(b.lessons) || {}, out = {};
    var older = newestT(a) <= newestT(b) ? a : b, newer = older === a ? b : a;
    Object.keys(older).forEach(function (k) { out[k] = copy(older[k]); }); Object.keys(newer).forEach(function (k) { out[k] = copy(newer[k]); });
    out.v = out.v || 1; out.lessons = {};
    Object.keys(la).concat(Object.keys(lb)).sort().forEach(function (id) { if (!out.lessons[id]) out.lessons[id] = mergeLesson(obj(la[id]), obj(lb[id])); });
    var days = union(Array.isArray(a.days) ? a.days : [], Array.isArray(b.days) ? b.days : []).filter(function (d) { return typeof d === 'string'; }).sort();
    out.days = days.length > MAX_DAYS ? days.slice(-MAX_DAYS) : days;
    var last = newer.last != null && out.lessons[newer.last] ? newer.last : older.last; if (last != null) out.last = last; else delete out.last;
    return sorted(out);
  }

  function evKey(e) { return e && e.t != null ? 't' + e.t + '|' + (e.k || '') + '|' + (e.id || '') : 'j' + JSON.stringify(e); }
  function mergeClaims(a, b) { a = obj(a) || {}; b = obj(b) || {}; var out = {}; Object.keys(a).concat(Object.keys(b)).forEach(function (d) { out[d] = union(Array.isArray(a[d]) ? a[d] : [], Array.isArray(b[d]) ? b[d] : []); }); return out; }
  function claimSum(claimed, table) { var s = 0; if (!table) return 0; Object.keys(claimed || {}).forEach(function (d) { (claimed[d] || []).forEach(function (id) { s += num(table[id]); }); }); return s; }
  /* gdp-player { v, ev: [{ d, k, t, ... }], claimed: { day: [ids] }, claimedW: { week: [ids] }, badges: { id: day }, bonus }
     xp (optional) = { daily: { id: xp, sweep }, weekly: { id: xp, sweep } } from GDPPlayer.CLAIM_XP: bonus is recomputed from the
     merged claims, never lower than either side's own bonus. */
  function mergePlayer(a, b, xp) {
    a = obj(a) || {}; b = obj(b) || {};
    var out = {}; Object.keys(a).forEach(function (k) { out[k] = copy(a[k]); }); Object.keys(b).forEach(function (k) { if (!(k in out)) out[k] = copy(b[k]); });
    out.v = out.v || 1;
    var seen = {}, ev = [];
    (Array.isArray(a.ev) ? a.ev : []).concat(Array.isArray(b.ev) ? b.ev : []).forEach(function (e) { if (!obj(e)) return; var k = evKey(e); if (!seen[k]) { seen[k] = 1; ev.push(copy(e)); } });
    ev.sort(function (x, y) { return num(x.t) - num(y.t); });
    out.ev = ev.length > MAX_EV ? ev.slice(-MAX_EV) : ev;
    out.claimed = mergeClaims(a.claimed, b.claimed);
    if (a.claimedW || b.claimedW) out.claimedW = mergeClaims(a.claimedW, b.claimedW);
    if (a.badges || b.badges) {
      var ba = obj(a.badges) || {}, bb = obj(b.badges) || {}, bo = {};
      Object.keys(ba).concat(Object.keys(bb)).forEach(function (id) { var x = ba[id], y = bb[id]; bo[id] = x && y ? (String(x) <= String(y) ? x : y) : (x || y); });
      out.badges = bo;
    }
    var re = xp ? claimSum(out.claimed, xp.daily) + claimSum(out.claimedW, xp.weekly) : 0;
    out.bonus = Math.max(num(a.bonus), num(b.bonus), re);
    return out;
  }

  var SIM0 = { xp: 0, jobs: 0, fixed: 0, streak: 0, best: 0, stars: 0 };
  /* gdp-sim-xp: every counter only grows in play, so the larger one is the progress to keep */
  function mergeSim(a, b) {
    a = obj(a) || {}; b = obj(b) || {};
    var out = {}; Object.keys(a).forEach(function (k) { out[k] = copy(a[k]); }); Object.keys(b).forEach(function (k) { if (!(k in out)) out[k] = copy(b[k]); });
    Object.keys(SIM0).forEach(function (k) { out[k] = Math.max(num(a[k]), num(b[k])); });
    Object.keys(out).forEach(function (k) { if (typeof a[k] === 'number' && typeof b[k] === 'number') out[k] = Math.max(a[k], b[k]); });
    return out;
  }
  // CAR-PAINT-01 / THEMES-01 (2026-12-06): look preferences { key: { v: value, t: ms } }; per key the newest choice wins
  // (keys: paint = Shop Bay car paint, theme = site theme). Never touches progress.
  function mergePrefs(a, b) {
    a = obj(a) || {}; b = obj(b) || {}; var out = {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (k) { var x = obj(a[k]), y = obj(b[k]); out[k] = !x ? y : !y ? x : num(y.t) > num(x.t) ? y : x; });
    return out;
  }
  /* bundle { lessons, player, sim, tut, prefs } */
  function mergeAll(a, b, xp) {
    a = obj(a) || {}; b = obj(b) || {};
    return { lessons: mergeLessons(a.lessons, b.lessons), player: mergePlayer(a.player, b.player, xp), sim: mergeSim(a.sim, b.sim), tut: !!(a.tut || b.tut), prefs: mergePrefs(a.prefs, b.prefs) };
  }
  var MERGE = { lessons: mergeLessons, lesson: mergeLesson, player: mergePlayer, sim: mergeSim, prefs: mergePrefs, all: mergeAll };

  if (typeof module === 'object' && module.exports) { module.exports = { merge: MERGE }; return; }

  // ---------------------------------------------------------------- browser: local stores
  function lsGet(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function parse(s) { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function xpTable() { try { return root.GDPPlayer && root.GDPPlayer.CLAIM_XP ? root.GDPPlayer.CLAIM_XP : null; } catch (e) { return null; } }
  function readLocal(uid) {
    var mine = parse(lsGet('gdp-progress-' + uid)), guest = parse(lsGet('gdp-progress-guest'));
    return { lessons: mergeLessons(guest, mine), player: parse(lsGet('gdp-player')), sim: parse(lsGet('gdp-sim-xp')), tut: !!lsGet('gdp-sim-tut'), prefs: parse(lsGet('gdp-prefs')) };
  }
  function snapshot(uid) { return [lsGet('gdp-progress-' + uid), lsGet('gdp-player'), lsGet('gdp-sim-xp'), lsGet('gdp-sim-tut'), lsGet('gdp-prefs')].join('\u0001'); }
  function writeLocal(uid, m) {
    lsSet('gdp-progress-' + uid, JSON.stringify(m.lessons));
    if (m.player && (m.player.ev || []).length + Object.keys(m.player.claimed || {}).length + num(m.player.bonus) > 0 || lsGet('gdp-player')) lsSet('gdp-player', JSON.stringify(m.player));
    if (lsGet('gdp-sim-xp') || Object.keys(SIM0).some(function (k) { return num(m.sim[k]) > 0; })) lsSet('gdp-sim-xp', JSON.stringify(m.sim));
    if (m.tut) lsSet('gdp-sim-tut', '1');
    if (m.prefs && Object.keys(m.prefs).length) { lsSet('gdp-prefs', JSON.stringify(m.prefs)); try { root.dispatchEvent(new CustomEvent('gdp-prefs')); } catch (e) { /* old browsers */ } }
  }
  function fromDoc(d) { d = d || {}; return { lessons: parse(d.lessons), player: parse(d.player), sim: parse(d.sim), tut: !!d.tut, prefs: parse(d.prefs) }; }
  function toDoc(m) {
    var doc = { v: 1, lessons: JSON.stringify(m.lessons || {}), player: JSON.stringify(m.player || {}), sim: JSON.stringify(m.sim || {}), tut: !!m.tut, prefs: JSON.stringify(m.prefs || {}), updatedAt: Date.now() };
    try { doc.server = root.firebase.firestore.FieldValue.serverTimestamp(); } catch (e) { /* optional */ }
    return doc;
  }
  function canon(x) { return Array.isArray(x) ? x.map(canon) : obj(x) ? Object.keys(x).sort().reduce(function (o, k) { o[k] = canon(x[k]); return o; }, {}) : x; }
  function same(a, b) { return JSON.stringify(canon(a)) === JSON.stringify(canon(b)); }

  // ---------------------------------------------------------------- browser: Firestore (loaded only after a sign-in)
  var fsLoading = null;
  function loadFirestore() {
    if (root.firebase && typeof root.firebase.firestore === 'function') return Promise.resolve();
    if (fsLoading) return fsLoading;
    fsLoading = new Promise(function (ok, no) {
      try {
        var s = document.createElement('script'); s.src = FS_URL; s.async = true;
        s.onload = function () { root.firebase && typeof root.firebase.firestore === 'function' ? ok() : no(new Error('no firestore')); };
        s.onerror = function () { fsLoading = null; no(new Error('firestore script')); };
        document.head.appendChild(s);
      } catch (e) { fsLoading = null; no(e); }
    });
    return fsLoading;
  }

  var S = { uid: null, ref: null, state: 'off', timer: null, poll: null, last: null, gen: 0, busy: false, again: false };
  function status(st) { S.state = st; try { root.dispatchEvent(new CustomEvent('gdp-sync-status', { detail: { state: st } })); } catch (e) { /* old browsers */ } }
  function merged() { try { root.dispatchEvent(new CustomEvent('gdp-sync-merged', { detail: { uid: S.uid } })); } catch (e) { /* ignore */ } }

  /* read remote, merge with local, write both sides (only what changed). Never throws; falls back to local. */
  function syncNow(gen) {
    if (!S.ref || gen !== S.gen) return Promise.resolve(false);
    if (S.busy) { S.again = true; return Promise.resolve(false); }
    S.busy = true; status('syncing');
    var uid = S.uid;
    return S.ref.get().then(function (snap) {
      if (gen !== S.gen) return false;
      var remote = snap && snap.exists ? fromDoc(snap.data()) : null;
      var local = readLocal(uid), m = mergeAll(local, remote || {}, xpTable());
      var before = snapshot(uid);
      writeLocal(uid, m);
      S.last = snapshot(uid);
      if (S.last !== before) merged();
      if (remote && same(mergeAll(remote, {}, null), mergeAll(m, {}, null))) return true;
      return S.ref.set(toDoc(m)).then(function () { return true; });
    }).then(function (ok) {
      S.busy = false; if (gen === S.gen) status(ok ? 'synced' : 'local');
      if (S.again) { S.again = false; schedule(300); }
      return ok;
    }, function () {
      S.busy = false; if (gen === S.gen) { S.last = snapshot(uid); status('local'); }
      return false;
    });
  }
  function schedule(ms) {
    if (!S.ref) return; clearTimeout(S.timer);
    var gen = S.gen; S.timer = setTimeout(function () { syncNow(gen); }, ms == null ? 2500 : ms);
  }
  function watch() {
    clearInterval(S.poll);
    S.poll = setInterval(function () { if (S.ref && !S.busy && snapshot(S.uid) !== S.last) { S.last = snapshot(S.uid); schedule(); } }, 4000);
  }
  function flush() { if (S.ref && snapshot(S.uid) !== S.last) syncNow(S.gen); }

  /* start(user[, app]): user is a Firebase user (needs .uid). Resolves true when synced with the account, false = local only. */
  function start(user, app) {
    try {
      if (!user || !user.uid) return Promise.resolve(false);
      if (S.uid === user.uid && S.ref) return Promise.resolve(S.state === 'synced');
      stop(true);
      S.uid = user.uid; var gen = ++S.gen; status('syncing');
      return loadFirestore().then(function () {
        if (gen !== S.gen) return false;
        var fb = root.firebase;
        try { if (fb.firestore.setLogLevel) fb.firestore.setLogLevel('silent'); } catch (e) { /* ignore */ }
        var a = app || (fb.apps && fb.apps.length ? fb.app() : null); if (!a) throw new Error('no app');
        S.ref = fb.firestore(a).collection('users').doc(user.uid);
        watch();
        return syncNow(gen);
      }).catch(function () { if (gen === S.gen) { S.ref = null; status('local'); } return false; });
    } catch (e) { status('local'); return Promise.resolve(false); }
  }
  /* stop(): on sign-out. Local stores stay as they are (REMOVE NOTHING); the signed-out app goes back to guest keys. */
  function stop(quiet) {
    S.gen++; clearTimeout(S.timer); clearInterval(S.poll);
    S.ref = null; S.uid = null; S.busy = false; S.again = false;
    if (!quiet) status('off');
  }
  function touch() { schedule(); }

  try {
    root.addEventListener('storage', function (e) { if (S.ref && e.key && (e.key === 'gdp-player' || e.key === 'gdp-sim-xp' || e.key === 'gdp-sim-tut' || e.key === 'gdp-prefs' || e.key.indexOf('gdp-progress-') === 0)) schedule(); });
    root.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
  } catch (e) { /* ignore */ }

  root.GDPSync = { merge: MERGE, start: start, stop: stop, touch: touch, syncNow: function () { return syncNow(S.gen); },
    state: function () { return S.state; }, uid: function () { return S.uid; } };
})(typeof window !== 'undefined' ? window : this);
