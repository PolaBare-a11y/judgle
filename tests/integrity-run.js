/* Results Integrity rule tests. Run: node tests/integrity-run.js */
const R = require('../js/integrity-rules.js');
const M = require('./fixtures/sporttech-event.json');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

// Competition names: level words, gender words
const names = {
  'Level 5 TRP Female': [5, 'F'], 'National 5 Women': [5, 'F'], 'Nat5 M': [5, 'M'], 'L6 Mens': [6, 'M'],
  "Level 7 Women's Trampoline": [7, 'F'], 'Level 7 Girls 13-14': [7, 'F'], 'lvl 4 boys': [4, 'M'], 'N4 F': [4, 'F'],
  'Level 6 TRP': [6, null], 'Mixed Level 4': [4, null], 'Senior TRP Male': [null, 'M'], 'Youth U13 TRP Female': [null, 'F'],
  'Level 4 Men and Women': [4, null]
};
for (const [t, [lv, g]] of Object.entries(names)) eq('name: ' + t, R.parseCompetitionName(t), { level: lv, gender: g });

// Which limits apply
eq('limits: L4 any gender', R.competitionRule({ Title: 'Level 4 TRP Male', Discipline: 0 }).limits, [31, 44]);
eq('limits: L6 men', R.competitionRule({ Title: 'National 6 Men', Discipline: 0 }).limits, [60, 78]);
eq('limits: L6 women', R.competitionRule({ Title: 'National 6 Women', Discipline: 0 }).limits, [60, 71]);
eq('limits: L7 men', R.competitionRule({ Title: 'Level 7 M', Discipline: 0 }).limits, [79, 102]);
eq('limits: L6 no gender -> none', R.competitionRule({ Title: 'Level 6', Discipline: 0 }).limits, null);
eq('limits: DMT not set yet', R.competitionRule({ Title: 'Level 5 DMT Female', Discipline: 2 }).limits, null);

// Expected trampoline DD penalty
const L4 = [31, 44];
eq('qual R1 not checked', R.expectedTrpDdPenalty(L4, true, 0, 20, 10), null);
eq('qual R2 under', R.expectedTrpDdPenalty(L4, true, 1, 27, 10).expected, 4);
eq('qual R2 over', R.expectedTrpDdPenalty(L4, true, 1, 49, 10).expected, 5);
eq('qual R2 in range', R.expectedTrpDdPenalty(L4, true, 1, 35, 10).expected, 0);
eq('qual R2 incomplete: no min', R.expectedTrpDdPenalty(L4, true, 1, 12, 4).expected, 0);
eq('final: no min', R.expectedTrpDdPenalty(L4, false, 0, 20, 10).expected, 0);
eq('final: max applies', R.expectedTrpDdPenalty(L4, false, 0, 46, 10).expected, 2);

// Whole-event check on the fixture
const res = R.checkEvent(M);
const got = res.issues.map(i => i.athlete + ' R' + i.routine + ' ' + i.code).sort();
eq('fixture: issues found', got, [
  'Dmt Girl R2 cjp-odd', 'Extra Pen R2 dd-extra', 'Final High R1 dd-missing', 'Men Final R1 dd-missing',
  'Miss Over R2 dd-missing', 'Miss Under R2 dd-missing', 'Broken Routine R2 dd-incomplete', 'Short Pen R2 dd-short',
  'Wrong Box R2 cjp-odd', 'Wrong Box R2 dd-missing'
].sort());
eq('fixture: counts', res.counts, { high: 8, medium: 1, info: 1 });
eq('fixture: in-progress and DNS routines skipped', res.checked, 28);
eq('fixture: wrong-box hint', /CJP box/.test(res.issues.find(i => i.code === 'dd-missing' && i.athlete === 'Wrong Box').detail), true);
eq('fixture: expected penalty reported', res.issues.find(i => i.athlete === 'Miss Under').expectedDdPenalty, 5);
eq('fixture: high flags listed first', res.issues[0].severity, 'high');
eq('fixture: coverage', res.coverage.filter(c => c.limits).map(c => c.title).sort(), ["Level 4 TRP Female", "National 6 W", "Nat 6 Men's Trampoline"].sort());

// Event id from links
eq('id from link', R.parseEventId('https://sporttech.io/events/5F9F64AA-7d99-4f17-5452-64d3eca10ef6/ovs/#/results'), '5f9f64aa-7d99-4f17-5452-64d3eca10ef6');
eq('id: nothing', R.parseEventId('Clubs 2026'), null);

console.log(fail ? fail + ' integrity test(s) failed' : pass + '/' + pass + ' integrity tests passed');
process.exit(fail ? 1 : 0);
