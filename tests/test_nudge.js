#!/usr/bin/env node
// GAM-03 "one more job" nudge: node tests with a fake localStorage.  node tests/test_nudge.js
// Checks: the nudge is always true to the state it names (daily one fix away, weekly one fix away, badge one fix away,
// streak, XP to next level), in that priority, and it is one short line.
'use strict';
const path = require('path');
let pass = 0, fail = 0; const fails = [];
function ok(c, m) { if (c) pass++; else { fail++; fails.push(m); } }
global.localStorage = { _d: {}, getItem(k) { return k in this._d ? this._d[k] : null; }, setItem(k, v) { this._d[k] = String(v); } };
global.window = global;
global.document = { getElementById() { return null; }, createElement() { return { style: {}, appendChild() {}, setAttribute() {}, remove() {} }; }, head: { appendChild() {} }, body: null };
require(path.join(__dirname, '..', 'public', 'gdp-player.js'));
const GP = global.GDPPlayer; GP.toast = () => {}; GP.badgePopup = () => {};
const realCh = GP.challenges, realWk = GP.weekly;
const setSim = (p) => localStorage.setItem('gdp-sim-xp', JSON.stringify(Object.assign({ xp: 0, jobs: 0, fixed: 0, streak: 0, best: 0, stars: 0 }, p)));

// 1. fresh player: today's Shop Bay work order is not done, so it is named, with its real XP
setSim({}); let n = GP.nudge(); const bay = realCh().filter((c) => c.g === 'bay')[0];
ok(n && n.k === 'daily' && n.t.indexOf(bay.t) >= 0 && n.t.indexOf('+' + bay.xp + ' XP') >= 0, 'fresh: daily bay work order named: ' + JSON.stringify(n));
// 2. dailies done: a weekly bay challenge one fix away
GP.challenges = () => realCh().map((c) => Object.assign({}, c, { done: true }));
GP.weekly = () => [{ id: 'wk-5cars', g: 'bay', xp: 120, t: 'Five-car week', goal: 5, n: 4, done: false }, { id: 'wk-show4', g: 'wild', xp: 120, t: 'Show up', goal: 4, n: 3, done: false }];
n = GP.nudge(); ok(n && n.k === 'weekly' && /Five-car week/.test(n.t) && /\+120 XP/.test(n.t), 'weekly one fix away: ' + JSON.stringify(n));
// a weekly two fixes away is not "one fix away", and a non-bay weekly is never named
GP.weekly = () => [{ id: 'wk-5cars', g: 'bay', xp: 120, t: 'Five-car week', goal: 5, n: 3, done: false }, { id: 'wk-show4', g: 'wild', xp: 120, t: 'Show up', goal: 4, n: 3, done: false }];
setSim({ fixed: 4, jobs: 4, streak: 0, best: 1 });
n = GP.nudge(); ok(n && n.k === 'badge' && /Five cars/.test(n.t), 'badge one fix away at 4 fixes: ' + JSON.stringify(n));
setSim({ fixed: 9, jobs: 9, streak: 4, best: 4 });
n = GP.nudge(); ok(n && n.k === 'badge' && /Hot hands/.test(n.t), 'Hot hands at a 4-fix streak: ' + JSON.stringify(n));
setSim({ fixed: 9, jobs: 9, streak: 3, best: 6 });
n = GP.nudge(); ok(n && n.k === 'streak' && /3-fix streak/.test(n.t), 'streak alive: ' + JSON.stringify(n));
setSim({ fixed: 9, jobs: 10, streak: 0, best: 6, xp: 300 });
n = GP.nudge(); const st = GP.state();
ok(n && n.k === 'level' && n.t === st.toNextLevel + ' XP to Level ' + (st.level + 1), 'XP to next level matches state: ' + JSON.stringify(n));
// always one short line
ok([n].every((x) => x.t.length <= 90 && x.t.indexOf('\n') < 0), 'one short line');
GP.challenges = realCh; GP.weekly = realWk;
console.log(pass + ' passed, ' + fail + ' failed'); if (fail) { console.log('FAILS:\n' + fails.join('\n')); process.exit(1); }
