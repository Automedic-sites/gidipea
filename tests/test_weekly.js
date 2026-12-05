#!/usr/bin/env node
// GAM-01 weekly challenges: node tests with fake dates and a fake localStorage.  node tests/test_weekly.js
// Checks: week key = local Monday (Sunday belongs to the week before), same 3 picks all week, progress only from logged
// events inside the week, XP claimed once per week, sweep bonus once, fresh set + no carry-over after Monday 00:00.
'use strict';
const path = require('path');
let pass = 0, fail = 0; const fails = [];
function ok(c, m) { if (c) pass++; else { fail++; fails.push(m); } }
const RealDate = Date; let NOW = new RealDate(2026, 11, 2, 10, 0); // Wed 2026-12-02 10:00 local
class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW.getTime()); } static now() { return NOW.getTime(); } }
global.Date = FakeDate;
global.localStorage = { _d: {}, getItem(k) { return k in this._d ? this._d[k] : null; }, setItem(k, v) { this._d[k] = String(v); } };
const toasts = []; global.window = global;
global.document = { getElementById() { return null; }, createElement() { return { style: {}, appendChild() {}, setAttribute() {}, remove() {} }; }, head: { appendChild() {} }, body: { appendChild() {} } };
require(path.join(__dirname, '..', 'public', 'gdp-player.js'));
const GP = global.GDPPlayer; GP.toast = (m, t) => toasts.push(m + ' ' + t);
const D = (y, m, d, h = 10) => new FakeDate(y, m - 1, d, h, 0);

ok(GP.weekKey(D(2026, 12, 2)) === '2026-11-30', 'Wednesday -> Monday 11-30');
ok(GP.weekKey(D(2026, 12, 6, 23)) === '2026-11-30', 'Sunday 23:00 still the same week');
ok(GP.weekKey(D(2026, 12, 7, 0)) === '2026-12-07', 'Monday 00:00 starts a new week');
const w1 = GP.weekly(D(2026, 12, 1)).map((c) => c.id), w1b = GP.weekly(D(2026, 12, 6)).map((c) => c.id), w2 = GP.weekly(D(2026, 12, 8)).map((c) => c.id);
ok(JSON.stringify(w1) === JSON.stringify(w1b), 'same three picks all week');
ok(new Set(GP.weekly(D(2026, 12, 1)).map((c) => c.g)).size === 3, 'one learn, one bay, one wild');
let differs = JSON.stringify(w1) !== JSON.stringify(w2); for (let k = 1; k < 8 && !differs; k++) differs = JSON.stringify(GP.weekly(D(2026, 12, 7 + 7 * k)).map((c) => c.id)) !== JSON.stringify(w1);
ok(differs, 'the set rotates between weeks');

// log activity inside and outside the week (events carry their own day)
const ev = (e) => { const s = JSON.parse(localStorage.getItem('gdp-player') || '{"ev":[]}'); s.ev = s.ev || []; s.ev.push(Object.assign({ t: NOW.getTime() }, e)); localStorage.setItem('gdp-player', JSON.stringify(s)); };
ev({ k: 'job', won: true, lvl: 'tech', sys: 'STR', stars: 3, cb: 0, d: '2026-11-29' }); // previous week: must not count
['2026-11-30', '2026-12-01', '2026-12-02'].forEach((d, i) => ev({ k: 'job', won: true, lvl: i ? 'tech' : 'master', sys: ['STR', 'FUE', 'IGN'][i], stars: 3, cb: 0, d }));
ev({ k: 'study', id: 'GDP-FND-101', d: '2026-12-01' }); ev({ k: 'quiz', id: 'GDP-FND-101', s: 5, n: 5, d: '2026-12-02' });
const t = GP.weeklyTally('2026-11-30');
ok(t.fix === 3 && t.clean === 3 && t.star3 === 3 && t.master === 1 && t.systems === 3, 'tally counts only this week\'s fixes: ' + JSON.stringify(t));
ok(t.days === 3 && t.studyIds === 1 && t.pass === 1, 'days / lessons / quizzes in the week: ' + JSON.stringify(t));

// claim: XP once per challenge per week
const before = GP.state(0).bonus; GP.check(); const after1 = GP.state(0).bonus; GP.check(); const after2 = GP.state(0).bonus;
const done = GP.weekly().filter((c) => c.done);
const wantXp = done.reduce((s, c) => s + c.xp, 0);
const s1 = JSON.parse(localStorage.getItem('gdp-player'));
const dailyXp = Object.values(s1.claimed || {}).length ? null : 0; // daily work orders may also pay out; measure weekly claims directly
ok((s1.claimedW['2026-11-30'] || []).length >= done.length, 'weekly claims stored under the week key');
ok(after2 === after1, 'claimed once: a second check pays nothing');
ok(after1 - before >= wantXp, 'weekly XP lands in the shared bonus (' + (after1 - before) + ' >= ' + wantXp + ')');
ok(toasts.some((x) => /Weekly: /.test(x)), 'toast on completion');

// rollover: next Monday, fresh progress, old claims kept under the old key only
NOW = D(2026, 12, 7, 0); NOW.setMinutes(1);
const nw = GP.weekly();
ok(nw.every((c) => c.n === 0 && !c.done && !c.claimed) && nw[0].week === '2026-12-07', 'new week starts at 0 with nothing claimed');

console.log(pass + ' passed, ' + fail + ' failed'); if (fail) { console.log('FAILS:\n' + fails.join('\n')); process.exit(1); }
