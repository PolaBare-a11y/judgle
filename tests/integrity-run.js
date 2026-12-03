/* Results Integrity rule tests. Run: node tests/integrity-run.js */
const R = require('../js/integrity-rules.js');
const M = require('./fixtures/sporttech-event.json');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

// Competition names: level, gender, age group, senior
const names = {
  'Level 5 TRP Female': [5, 'F', null], 'National 5 Women': [5, 'F', null], 'Nat5 M': [5, 'M', null], 'L6 Mens': [6, 'M', null],
  "Level 7 Women's Trampoline": [7, 'F', null], 'lvl 4 boys': [4, 'M', null], 'N4 F': [4, 'F', null],
  'Level 6 TRP': [6, null, null], 'Mixed Level 4': [4, null, null], 'Level 4 Men and Women': [4, null, null],
  'Youth U13 TRP Female': [null, 'F', 'U13'], 'Youth 11/12 Girls': [null, 'F', 'U13'], '11-12 Boys DMT': [null, 'M', 'U13'],
  '12 & Under TUM': [null, null, 'U13'], 'Youth 13/14 Girls': [null, 'F', 'U15'], 'U15 M': [null, 'M', 'U15'],
  'Junior 15-16 Boys': [null, 'M', 'U17'], 'Junior U17 Female': [null, 'F', 'U17'], 'Junior 17+ TRP Male': [null, 'M', 'U22'],
  'Junior 17-21 Women': [null, 'F', 'U22'], 'Junior U22': [null, null, 'U22']
};
for (const [t, [lv, g, age]] of Object.entries(names)) {
  const p = R.parseCompetitionName(t);
  eq('name: ' + t, [p.level, p.gender, p.age], [lv, g, age]);
}
eq('senior detected', R.parseCompetitionName('Senior TRP Male').senior, true);

// Which rules apply
const rule = (t, d) => R.competitionRule({ Title: t, Discipline: d });
eq('TRP L4 any gender', rule('Level 4 TRP Male', 0).limits, [31, 44]);
eq('TRP L6 men', rule('National 6 Men', 0).limits, [60, 78]);
eq('TRP L6 women', rule('National 6 Women', 0).limits, [60, 71]);
eq('TRP L7 men', rule('Level 7 M', 0).limits, [79, 102]);
eq('TRP L6 combined -> widest range', rule('Level 6 Combined', 0).limits, [60, 78]);
eq('TRP L7 no gender -> widest range', rule('Level 7 TRP', 0).limits, [72, 102]);
eq('DMT L6 mixed -> widest incl. single pass', rule('Level 6 DMT Mixed', 2).limits, [40, 66, 33]);
eq('TRP L6 men still own range', rule('Level 6 Men', 0).limits, [60, 78]);
eq('DMT L5', rule('Level 5 DMT Female', 2).limits, [29, 39, 20]);
eq('DMT L7 men', rule('National 7 DMT Men', 2).limits, [67, 91, 46]);
eq('TUM L6 any gender', rule('Level 6 TUM', 3).limits, [36, 47, 24]);
eq('TRP U13 skill max', rule('Youth 11/12 Girls', 0).skillMax, 17);
eq('DMT U22 skill max', rule('Junior 17+ DMT', 2).skillMax, 52);
eq('TUM U15 skill max', rule('Youth 13-14 TUM', 3).skillMax, 43);
eq('level beats age in the name', rule('Level 7 Girls 13-14', 0).kind, 'level');
eq('senior: no DD rule', [rule('Senior Women TUM', 3).kind, rule('Senior Women TUM', 3).limits, rule('Senior Women TUM', 3).skillMax], ['senior', null, null]);

// Expected DD penalty and completeness
const L4 = [31, 44];
eq('TRP qual R1 not checked', R.expectedTrpDdPenalty(L4, true, 0, 20, 10), null);
eq('TRP qual R2 under', R.expectedTrpDdPenalty(L4, true, 1, 27, 10).expected, 4);
eq('TRP qual R2 over', R.expectedTrpDdPenalty(L4, true, 1, 49, 10).expected, 5);
eq('TRP qual R2 incomplete: no min', R.expectedTrpDdPenalty(L4, true, 1, 12, 4).expected, 0);
eq('TRP final: no min', R.expectedTrpDdPenalty(L4, false, 0, 20, 10).expected, 0);
eq('TRP final: max', R.expectedTrpDdPenalty(L4, false, 0, 46, 10).expected, 2);
eq('DMT complete = 2 elements', [R.isComplete('DMT', { NElements: 2 }), R.isComplete('DMT', { NElements: 1 })], [true, false]);
eq('TUM complete', [R.isComplete('TUM', { NElements: 8 }), R.isComplete('TUM', { NElements: 5 }, null),
  R.isComplete('TUM', { NElements: 5 }, [0, 0, 0, 1, 1]), R.isComplete('TUM', { NElements: 7 })], [true, true, false, false]);

// Whole-event check on the fixture (cases are described in tests/fixtures/make-sporttech-fixture.js)
const res = R.checkEvent(M);
const got = res.issues.map(i => i.athlete + ' R' + i.routine + ' ' + i.code).sort();
eq('fixture: issues found', got, ["Big Skill R2 skill-max", "Dns Scored R2 dns-r2", "Dns Dnf R2 dns-r2-mark", "Dns Waiting R2 dns-r2-mark", "Level 5 DMT Boys · Final Rnull setup-final-kind", "Level 5 DMT Boys · Final Rnull setup-options", "Level 6 DMT Women · Qualification Rnull setup-options", "Level 6 DMT Women · Final 1 Rnull setup-options", "Level 6 DMT Women · Final 2 Rnull setup-options", "Level 5 Synchro · Final Rnull setup-options", "Calc Off R2 score-calc", "Total Off Rnull total-calc", "Guest Three Rnull final-extra", "Lh Ten Rnull final-missing", "Li Twelve Rnull final-reserve", "Bronze Win R1 dd-extra", "Edge Drop R2 dd-missing", "Gold Gone R1 dd-missing", "Big12 X & Big13 X Rnull tie-cut", "Cut Tie1 & Cut Tie2 Rnull tie-cut", "Med Tie1 & Med Tie2 Rnull tie-medal", "Both Gone R1 tofhd-missing", "Hd Big R1 hd-high", "Hd Typo R1 hd-low", "Hd Short R1 hd-low", "Tof Gone R1 tof-missing", "Tof Typo R1 tof-low", "Broken Routine R2 dd-incomplete", "Dmt Fell R2 dd-incomplete",
  "Comb Over R1 dd-missing", "Dmt Odd R2 cjp-odd", "Etum Eight R2 tum-bonus-missing", "Etum Five R2 tum-bonus-extra", "F1 Only R1 dd-missing", "No Gender R2 dd-missing", "Dmt Under R2 dd-missing", "Extra Pen R2 dd-extra", "Fin Over R1 dd-missing", "Fin Twomiss R2 dd-missing", "Final High R1 dd-missing", "Final Miss R1 dd-missing",
  "Fine Skills R1 trp-r1-pen", "Men Final R1 dd-missing", "Miss Over R2 dd-missing", "Miss Under R2 dd-missing", "Odd Req R1 trp-r1-pen",
  "Short Pen R2 dd-short", "Tum Eightfirst R1 tum-8-first", "Tum Final R1 dd-missing", "Tum Fivebonus R2 tum-bonus-extra",
  "Tum Nobonus R2 tum-bonus-missing", "Tum Stopped R2 dd-incomplete", "Tum Under R2 dd-missing", "Wrong Box R2 cjp-odd",
  "Wrong Box R2 dd-missing"].sort());
eq('fixture: counts', res.counts, { high: 33, medium: 19, info: 3 });
eq('fixture: in-progress and DNS routines skipped', res.checked, 274);
eq('fixture: wrong-box hint', /CJP box/.test(res.issues.find(i => i.code === 'dd-missing' && i.athlete === 'Wrong Box').detail), true);
eq('fixture: expected penalty reported', res.issues.find(i => i.athlete === 'Miss Under').expectedDdPenalty, 5);
eq('fixture: DMT F1 + F2 total in message', /2\.5 \+ 2\.0 = 4\.5/.test(res.issues.find(i => i.athlete === 'Final Miss').detail), true);
eq('fixture: high flags listed first', res.issues[0].severity, 'high');
eq('fixture: competitions with DD rules', res.coverage.filter(c => c.limits || c.skillMax).length, 23);
eq('ties: cut-off sizes', res.issues.filter(i => i.code === 'tie-cut').map(i => i.cut + '/' + i.competitors).sort(), ['12/30', '8/10']);
eq('ties: none on Nationals-style bottom zeros or unfinished rounds', res.issues.filter(i => /Int /.test(i.athlete)).length, 0);
eq('fixture: levels without ToF are not flagged for missing ToF', res.issues.filter(i => i.code === 'tof-missing' && /Level/.test(i.competition)).length, 0);
eq('fixture: ToF typo message', /1\.385 s/.test(res.issues.find(i => i.code === 'tof-low').detail), true);
eq('fixture: Final with no F2 uses the two-pass max', /Final treated as F2/.test(res.issues.find(i => i.athlete === 'Fin Over').detail), true);
eq('fixture: F1-only final uses single pass max', /single pass maximum 1\.4/.test(res.issues.find(i => i.athlete === 'F1 Only').detail), true);
eq('fixture: seniors get no DD flags', res.issues.filter(i => /Senior/.test(i.competition)).length, 0);

// Placing and what a fix would do
const iss = nm => res.issues.find(i => i.athlete === nm);
eq('place shown', [iss('Edge Drop').place, iss('Edge Drop').field, iss('Edge Drop').cut], [8, 10, 8]);
eq('drop out of the final, next athlete named', /9th \(now 8th\)\. Would drop out of the final \(top 8\); Edge Next \(9th\) would move in/.test(iss('Edge Drop').impact.text), true);
eq('lose gold, who takes it', /from gold to silver\. Silver Sam \(2nd\) would move up to gold/.test(iss('Gold Gone').impact.text), true);
eq('win bronze, who loses it', /Would win bronze\. Bronze Bob would move down from bronze/.test(iss('Bronze Win').impact.text), true);
eq('crossing flags sorted first', res.issues.slice(0, 2).map(i => i.athlete).sort(), ['Edge Drop', 'Gold Gone']);
eq('no change in place said plainly', /still \d+(st|nd|rd|th)/.test(iss('Tum Final').impact ? iss('Tum Final').impact.text : 'still 1st'), true);

// Finals line-up with guests
eq('line-up: guests in the top 8 add places', /top 8 \+ 2 guests in the top 8 = 10/.test(iss('Lh Ten').detail), true);
eq('line-up: guest outside the top 8 should not be in', iss('Guest Three').severity + ' ' + iss('Guest Three').code, 'high final-extra');
eq('line-up: next in line is a reserve', iss('Li Twelve').severity + ' ' + iss('Li Twelve').code, 'medium final-reserve');
eq('line-up: qualifiers in the final are not flagged', res.issues.filter(i => i.kind === 'lineup' && /^(La|Lb|Guest One|Guest Two)/.test(i.athlete)).length, 0);
eq('line-up: no check without a qualification round', res.issues.filter(i => i.kind === 'lineup' && /Level 4 DMT Women/.test(i.competition)).length, 0);

// Score and total checks
eq('routine score formula', R.routineScore({ ETotalT_G: 165, DifficultyT_G: 50, Displacement_G: 920, TimeTMS_G: 15000, PenaltyT: 2, DPenaltyT: 3, BonusT: 20 }), 16500 + 5000 + 9200 + 15000 - 200 - 300 + 2000);
eq('score-calc message', /Routine score 32\.700, but E 16\.5 DD 5\.0 HD 9\.20 = 30\.700 \(difference 2\.000\)/.test(iss('Calc Off').detail), true);
eq('total-calc message', /Total 61\.000, but routines 28\.000 \+ 30\.700 = 58\.700 \(difference 2\.300\)/.test(iss('Total Off').detail), true);
eq('every other fixture routine and total adds up', res.issues.filter(i => /calc/.test(i.code)).length, 2);

// Event set-up
const su = t => res.issues.find(i => i.kind === 'setup' && i.athlete === t).detail;
eq('set-up: extra and missing options', su('Level 6 DMT Women · Qualification'), 'Should be on: "Use sum of routines as first tiebreak". Should be off: "Use best routine as the result".');
eq('set-up: medalists only on the deciding final', /Should be off: "Show medalists"/.test(su('Level 6 DMT Women · Final 1')), true);
eq('set-up: tie-breaks checked', /Tie-breaks should be Higher previous stage ranking; set to none/.test(su('Level 6 DMT Women · Final 2')), true);
eq('set-up: synchro finals add qual results', /Add qualification stage results/.test(su('Level 5 Synchro · Final')), true);
eq('set-up: unrecognised category not checked', res.coverage.find(c => c.title === 'Open TRP Mixed').setup, 'Not checked: category not recognised from the name');
eq('set-up: template rounds are clean', res.issues.filter(i => i.kind === 'setup').length, 6);
const evCheck = ev => R.checkEvent(Object.assign({}, M, { Event: Object.assign({}, M.Event, ev) })).issues.filter(i => i.code === 'setup-event').map(i => i.detail);
eq('event: guests must share a place', /should be on/.test(evCheck({ UseGuestStyleUnranked: false })[0] || ''), true);
eq('event: results must not be hidden', /Hide online results" should be off/.test(evCheck({ HideOnlineResults: true })[0] || ''), true);
eq('event: fine as set', evCheck({}).length, 0);

// Routine 1 DNS -> routine 2 DNS
eq('DNS: scored routine 2 is red', iss('Dns Scored').severity + ' ' + /published with a score of 3\.500/.test(iss('Dns Scored').detail), 'high true');
eq('DNS: marked DNF instead', /marked DNF/.test(iss('Dns Dnf').detail), true);
eq('DNS: both DNS is fine', res.issues.filter(i => i.athlete === 'Dns Proper').length, 0);
eq('DNS: pending routine 2 not flagged mid-round', res.issues.filter(i => /Wait Two|Still Going/.test(i.athlete) && /dns/.test(i.code)).length, 0);

// Event id from links
eq('id from link', R.parseEventId('https://sporttech.io/events/5F9F64AA-7d99-4f17-5452-64d3eca10ef6/ovs/#/results'), '5f9f64aa-7d99-4f17-5452-64d3eca10ef6');
eq('id: nothing', R.parseEventId('Clubs 2026'), null);

console.log(fail ? fail + ' integrity test(s) failed' : pass + '/' + pass + ' integrity tests passed');
process.exit(fail ? 1 : 0);
