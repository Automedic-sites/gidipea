// SIGNIN-SYNC-01 (2026-12-06): unit tests for the progress merge in public/gdp-sync.js (pure functions, node only).
// Rule under test: merging two devices' progress never loses anything (union of lessons / flags / days / events / claims /
// badges, max of scores and counters, newest timestamps, earliest badge date), and merging is order-independent.
// Usage: node tests/test_sync_merge.js   (prints COUNT; exits 1 on any FAIL)
'use strict';
const path = require('path');
const M = require(path.join(__dirname, '..', 'public', 'gdp-sync.js')).merge;
let P = 0, F = 0;
function ck(name, ok, info) { if (ok) { P++; console.log('PASS', name); } else { F++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } }
// canonical JSON (keys sorted at every level), so a test compares content, not key order
const canon = (x) => Array.isArray(x) ? x.map(canon) : (x && typeof x === 'object') ? Object.keys(x).sort().reduce((o, k) => (o[k] = canon(x[k]), o), {}) : x;
const J = (x) => JSON.stringify(canon(x));

// lessons
const a = { v: 1, lessons: { 'GDP-FND-101': { slides: true, t: 100 }, 'GDP-ELEC-101': { quiz: true, best: 4, total: 5, t: 300 } }, days: ['2026-12-01', '2026-12-03'], last: 'GDP-ELEC-101' };
const b = { v: 1, lessons: { 'GDP-FND-101': { video: true, quiz: true, best: 5, total: 5, t: 200 }, 'GDP-DIAG-101': { slides: true, t: 50 } }, days: ['2026-12-02', '2026-12-03'], last: 'GDP-FND-101' };
const l = M.lessons(a, b);
ck('lessons: union of lesson ids', Object.keys(l.lessons).sort().join() === 'GDP-DIAG-101,GDP-ELEC-101,GDP-FND-101', Object.keys(l.lessons));
ck('lessons: flags OR-ed (slides from A, video + quiz from B)', l.lessons['GDP-FND-101'].slides && l.lessons['GDP-FND-101'].video && l.lessons['GDP-FND-101'].quiz);
ck('lessons: best score is the max, total follows it', l.lessons['GDP-FND-101'].best === 5 && l.lessons['GDP-FND-101'].total === 5);
ck('lessons: newest timestamp kept', l.lessons['GDP-FND-101'].t === 200);
ck('lessons: lesson only on one side kept as is', J(l.lessons['GDP-DIAG-101']) === J(b.lessons['GDP-DIAG-101']) && l.lessons['GDP-ELEC-101'].best === 4);
ck('lessons: days are the sorted union', J(l.days) === J(['2026-12-01', '2026-12-02', '2026-12-03']));
ck('lessons: "last" comes from the store with the newest activity', l.last === 'GDP-ELEC-101');
ck('lessons: merge is order-independent', J(M.lessons(a, b)) === J(M.lessons(b, a)));
ck('lessons: merging with itself changes nothing', J(M.lessons(l, l)) === J(l));
ck('lessons: empty / null side keeps the other', J(M.lessons(a, null).lessons) === J(a.lessons) && J(M.lessons(null, null).lessons) === '{}');
ck('lessons: bad data on one side is ignored, not thrown', J(M.lessons({ lessons: 'x', days: 7 }, a).lessons) === J(a.lessons));
const lo = M.lessons({ lessons: { X: { best: 3, total: 4, t: 1 } } }, { lessons: { X: { best: 2, total: 2, t: 9 } } });
ck('lessons: a higher best score is never replaced by a newer lower one', lo.lessons.X.best === 3 && lo.lessons.X.total === 4 && lo.lessons.X.t === 9);
const many = { lessons: {}, days: [] }; for (let i = 0; i < 450; i++) many.days.push('2025-' + String(1 + (i % 12)).padStart(2, '0') + '-' + String(1 + Math.floor(i / 12)).padStart(2, '0'));
ck('lessons: days capped at the newest 400 (same cap as the app)', M.lessons(many, { days: ['2026-12-06'] }).days.length === 400 && M.lessons(many, { days: ['2026-12-06'] }).days.slice(-1)[0] === '2026-12-06');

// player
const XP = { daily: { 'l-study': 25, 's-fix': 30, sweep: 50 }, weekly: { 'wk-5cars': 120, sweep: 100 } };
const pa = { v: 1, ev: [{ d: '2026-12-05', k: 'study', id: 'GDP-FND-101', t: 10 }, { d: '2026-12-05', k: 'job', won: true, t: 30 }], claimed: { '2026-12-05': ['l-study'] }, bonus: 25, badges: { 'b-first-lesson': '2026-12-05' } };
const pb = { v: 1, ev: [{ d: '2026-12-05', k: 'study', id: 'GDP-FND-101', t: 10 }, { d: '2026-12-06', k: 'quiz', id: 'GDP-FND-101', s: 5, n: 5, t: 20 }], claimed: { '2026-12-05': ['s-fix'], '2026-12-06': ['l-study'] }, claimedW: { '2026-11-30': ['wk-5cars'] }, bonus: 30, badges: { 'b-first-lesson': '2026-12-04', 'b-perfect': '2026-12-06' } };
const pm = M.player(pa, pb, XP);
ck('player: events unioned without duplicates, sorted by time', pm.ev.length === 3 && J(pm.ev.map(e => e.t)) === J([10, 20, 30]), pm.ev);
ck('player: daily claims unioned per day', J(pm.claimed['2026-12-05'].slice().sort()) === J(['l-study', 's-fix']) && J(pm.claimed['2026-12-06']) === J(['l-study']));
ck('player: weekly claims kept', J(pm.claimedW) === J({ '2026-11-30': ['wk-5cars'] }));
ck('player: badges unioned, earliest earned date kept', pm.badges['b-first-lesson'] === '2026-12-04' && pm.badges['b-perfect'] === '2026-12-06');
ck('player: bonus recomputed from merged claims (25+30+25+120 = 200)', pm.bonus === 200, pm.bonus);
ck('player: bonus never lower than either side without an XP table', M.player(pa, pb).bonus === 30);
ck('player: bonus never lower than a side with claims the table does not know', M.player({ bonus: 999, claimed: {} }, pb, XP).bonus === 999);
ck('player: order-independent', J(M.player(pa, pb, XP).ev) === J(M.player(pb, pa, XP).ev) && M.player(pb, pa, XP).bonus === 200);
ck('player: merging with itself changes nothing', J(M.player(pm, pm, XP)) === J(pm));
const evs = { ev: [] }; for (let i = 0; i < 700; i++) evs.ev.push({ d: '2026-12-01', k: 'job', t: i });
const capped = M.player(evs, { ev: [{ d: '2026-12-06', k: 'job', t: 5000 }] }, XP);
ck('player: events capped at the newest 600 (same cap as gdp-player.js)', capped.ev.length === 600 && capped.ev[599].t === 5000);
ck('player: null sides give an empty valid store', J(M.player(null, null)) === J({ v: 1, ev: [], claimed: {}, bonus: 0 }));

// Shop Bay profile
const sa = { xp: 420, jobs: 9, fixed: 7, streak: 2, best: 5, stars: 14 }, sb = { xp: 300, jobs: 12, fixed: 6, streak: 4, best: 4, stars: 15 };
const sm = M.sim(sa, sb);
ck('sim: every counter is the max (xp 420, jobs 12, fixed 7, streak 4, best 5, stars 15)', J(sm) === J({ xp: 420, jobs: 12, fixed: 7, streak: 4, best: 5, stars: 15 }), sm);
ck('sim: null side keeps the other; both null = zero profile', J(M.sim(sa, null)) === J(sa) && J(M.sim(null, null)) === J({ xp: 0, jobs: 0, fixed: 0, streak: 0, best: 0, stars: 0 }));
ck('sim: bad numbers do not poison the merge', M.sim({ xp: 'abc' }, { xp: 10 }).xp === 10);

// bundle
const all = M.all({ lessons: a, player: pa, sim: sa, tut: false }, { lessons: b, player: pb, sim: sb, tut: true }, XP);
ck('bundle: merges every store and ORs the tutorial flag', all.tut === true && all.sim.xp === 420 && all.player.bonus === 200 && Object.keys(all.lessons.lessons).length === 3);
ck('bundle: remote missing (first sign-in) keeps local progress exactly', J(M.all({ lessons: a, player: pa, sim: sa, tut: true }, {}, null).sim) === J(sa) && M.all({ lessons: a, player: pa, sim: sa }, null).lessons.lessons['GDP-ELEC-101'].best === 4);
ck('bundle: guest-only device + account progress = superset of both', (() => { const g = M.all({ lessons: a }, { lessons: b }); return Object.keys(a.lessons).concat(Object.keys(b.lessons)).every(id => g.lessons.lessons[id]); })());

// look preferences (CAR-PAINT-01 / THEMES-01): newest choice per key, progress untouched
const pr = M.prefs({ paint: { v: 'graphite', t: 10 }, theme: { v: '2', t: 50 } }, { paint: { v: 'blue', t: 20 } });
ck('prefs: newest choice per key wins (paint blue, theme 2 kept)', pr.paint.v === 'blue' && pr.theme.v === '2', pr);
ck('prefs: null sides are fine', J(M.prefs(null, null)) === '{}' && M.prefs(null, { paint: { v: 'red', t: 1 } }).paint.v === 'red');
ck('bundle: carries prefs', M.all({ prefs: { paint: { v: 'x', t: 1 } } }, {}).prefs.paint.v === 'x');

console.log(`COUNT: ${P} pass of ${P + F}`);
process.exit(F ? 1 : 0);
