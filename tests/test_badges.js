#!/usr/bin/env node
// GAM-02 badges: node tests with a fake localStorage and fake dates.  node tests/test_badges.js
// Checks: badges derive from existing stores (retroactive), only the earned date is stored (gdp-player.badges),
// each badge is stamped once, several at once give one pop-up call, locked badges keep a "how to earn" line.
'use strict';
const path = require('path');
let pass = 0, fail = 0; const fails = [];
function ok(c, m) { if (c) pass++; else { fail++; fails.push(m); } }
const RealDate = Date; const NOW = new RealDate(2026, 11, 2, 10, 0);
class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW.getTime()); } static now() { return NOW.getTime(); } }
global.Date = FakeDate;
global.localStorage = { _d: {}, getItem(k) { return k in this._d ? this._d[k] : null; }, setItem(k, v) { this._d[k] = String(v); } };
global.window = global;
global.document = { getElementById() { return null; }, createElement() { return { style: {}, appendChild() {}, setAttribute() {}, remove() {} }; }, head: { appendChild() {} }, body: null };
require(path.join(__dirname, '..', 'public', 'gdp-player.js'));
const GP = global.GDPPlayer; GP.toast = () => {};
const pops = []; GP.badgePopup = (list) => pops.push(list.map((b) => b.id));

const all = GP.badges();
ok(all.length >= 18, 'at least 18 badges defined (' + all.length + ')');
ok(all.every((b) => b.t && b.s && !b.earned), 'fresh player: every badge locked with a how-to-earn line');
ok(GP.badgeCheck().length === 0 && pops.length === 0, 'fresh player: nothing unlocks, no pop-up');

// an existing player: Shop Bay profile with 6 fixes and a 5-fix streak, plus a won 3-star no-hint master job logged
localStorage.setItem('gdp-sim-xp', JSON.stringify({ xp: 900, jobs: 7, fixed: 6, streak: 5, best: 5, stars: 15 }));
const s = JSON.parse(localStorage.getItem('gdp-player') || '{"ev":[]}'); s.ev = s.ev || [];
s.ev.push({ k: 'job', won: true, lvl: 'master', sys: 'IGN', stars: 3, cb: 0, hints: 0, d: '2026-12-01', t: NOW.getTime() });
localStorage.setItem('gdp-player', JSON.stringify(s));
const got = GP.badgeCheck().map((b) => b.id);
['b-first-fix', 'b-fix-5', 'b-three-star', 'b-no-hint', 'b-tech', 'b-master', 'b-fix-streak'].forEach((id) => ok(got.indexOf(id) >= 0, 'retroactive unlock ' + id));
ok(got.indexOf('b-fix-25') < 0, '25 fixes still locked at 6');
ok(pops.length === 1 && pops[0].length === got.length, 'several unlocks = one pop-up call');
const st = JSON.parse(localStorage.getItem('gdp-player'));
ok(st.badges && Object.keys(st.badges).length === got.length && Object.values(st.badges).every((v) => v === '2026-12-02'), 'store keeps only the earned date: ' + JSON.stringify(st.badges));
ok(GP.badgeCheck().length === 0 && pops.length === 1, 'stamped once: second check unlocks nothing');
ok(GP.badges().filter((b) => b.earned).length === got.length, 'badges() reports earned dates');
const html = GP.badgesHTML(); ok(/Badges · \d+ \/ \d+/.test(html) && html.indexOf('Earned 2026-12-02') >= 0, 'garage HTML lists earned + locked');
ok(!/#FFC531|#D4A017|#C9A227|#EAB308|#F5B700|#FFD700/i.test(require('fs').readFileSync(path.join(__dirname, '..', 'public', 'gdp-player.js'), 'utf8').split('GAM-02')[1] || ''), 'no gold in the badge code');

console.log(pass + ' passed, ' + fail + ' failed'); if (fail) { console.log('FAILS:\n' + fails.join('\n')); process.exit(1); }
