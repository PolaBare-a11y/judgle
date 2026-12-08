/* Builds tests/fixtures/athlete-events.json: small synthetic Sporttech events (same shape as a real event) for the athlete
   dashboard, with finals, HD and execution. Run after changing cases: node tests/fixtures/make-athlete-fixture.js
   tests/athlete-run.js holds what each case should give. */
const fs = require('fs'), path = require('path');

// frames: [mark, dd, tof, hd, e, elements, deducts, CJP penalty] in Sporttech units (thousandths, tenths, ms, hundredths, tenths); 'DNS'
function event(uuid, title, start) {
  const M = { Event: { Title: title, StartDate: start, UUID: uuid }, Competitions: {}, Stages: {}, Groups: {}, Performances: {}, Frames: {}, Athletes: {} };
  let cid = 1, sid = 1, gid = 1, pid = 1, fid = 1, aid = 1;
  // rounds: [[kind, [[given, surname, club, yob, frames]]]]
  M.comp = (title, disc, rounds) => {
    const c = cid++; M.Competitions[c] = { ID: c, Title: title, Discipline: disc, Stages: [] };
    for (const [kind, list] of rounds) {
      const s = sid++; M.Stages[s] = { ID: s, CompetitionID: c, Kind: kind, Groups: [] }; M.Competitions[c].Stages.push(s);
      const g = gid++; M.Groups[g] = { ID: g, StageID: s, Performances: [] }; M.Stages[s].Groups.push(g);
      for (const [given, surname, club, yob, frames] of list) {
        const a = aid++;
        M.Athletes[a] = Object.assign({ ID: a, GivenName: given, Surname: surname, Representing: club }, yob ? { DateOfBirth: yob + '-01-01T00:00:00Z' } : {}, { Sex: '' });
        const p = pid++; M.Performances[p] = { ID: p, GroupID: g, Athletes: [a], Frames: [] }; M.Groups[g].Performances.push(p);
        for (const fr of frames) {
          const f = fid++;
          M.Frames[f] = fr === 'DNS' ? { ID: f, State: 3, SubState: 1, NElements: 0, DifficultyT_G: 0, MarkTTT_G: 0, TimeTMS_G: 0 }
            : { ID: f, State: 3, SubState: 0, NElements: fr[5] == null ? { 0: 10, 2: 2, 3: 8 }[disc] : fr[5], DifficultyT_G: fr[1], MarkTTT_G: fr[0],
              TimeTMS_G: fr[2] || 0, Displacement_G: fr[3] || 0, ETotalT_G: fr[4] || 0, Rank_G: 1 };
          // deducts: skill-by-skill execution as Sporttech gives it ({ '0': .., '11': .. }: skills, landing [10], A column [11])
          if (fr !== 'DNS' && fr[6]) { const d = {}; fr[6].forEach((v, i) => { d[String(i)] = v; }); M.Frames[f].Deducts_G = d; }
          if (fr !== 'DNS' && fr[7] != null) M.Frames[f].PenaltyT = fr[7];
          M.Performances[p].Frames.push(f);
        }
        for (let i = 0; i < 2; i++) { const f = fid++; M.Frames[f] = { ID: f, State: 0, SubState: 0, NElements: 0, DifficultyT_G: 0, MarkTTT_G: 0, TimeTMS_G: 0 }; M.Performances[p].Frames.push(f); }
      }
    }
  };
  return M;
}

const e1 = event('a1a1a1a1-0000-4000-8000-000000002025', 'QLD State Championships 2025', '2025-08-10T08:00:00+10:00');
// Ava: Level 6, both routines, then a final
e1.comp('Level 6 Girls TRP', 0, [
  [0, [['Ava', 'Arc', 'Sky Club', 2012, [[44000, 0, 14000, 950, 165, null, [2, 3, 3, 4, 3, 3, 4, 3, 4, 4, 2, 0]],
    [49000, 60, 14500, 930, 160, null, [3, 3, 4, 4, 4, 4, 4, 4, 5, 3, 2, 0]]]]]],
  [3, [['Ava', 'Arc', 'Sky Club', 2012, [[49500, 62, 14600, 940, 160, null, [3, 4, 4, 4, 4, 4, 4, 4, 4, 3, 2, 0]]]]]]
]);
// Dee: Level 7 DMT, qualification + Final 1 + Final 2
e1.comp('Level 7 DMT Girls', 2, [
  [0, [['Dee', 'Mini', 'KG', 2010, [[22000, 30, 0, 0, 180, null, [6, 5, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0], 3], [22500, 34, 0, 0, 175, null, [7, 6, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0], 1]]]]],
  [8, [['Dee', 'Mini', 'KG', 2010, [[22600, 34, 0, 0, 180], [22400, 32, 0, 0, 178]]]]],
  [7, [['Dee', 'Mini', 'KG', 2010, [[23000, 38, 0, 0, 176], [21000, 30, 0, 0, 160, 1]]]]]
]);

const e2 = event('a2a2a2a2-0000-4000-8000-000000002026', 'AUS National Clubs 2026', '2026-06-20T08:00:00+10:00');
// Ava: Level 7, routine 2 interrupted (7 elements): no ToF / HD / E from it
e2.comp('Level 7 Girls TRP', 0, [
  [0, [['Ava', 'Arc', 'Sky Club', 2012, [[45000, 0, 14800, 960, 168, null, [4, 3, 3, 3, 3, 3, 3, 3, 3, 4, 0, 0]], [40000, 75, 11000, 700, 120, 7, [4, 4, 4, 5, 5, 5, 8, 0, 0, 0, 0, 0]]]]]]
]);
// Sam: Senior, both routines voluntary
e2.comp('Senior Men TRP', 0, [
  [0, [['Sam', 'Senior', 'Kingborough Gymsports', 2000, [[55000, 140, 17000, 920, 160], [56000, 145, 17200, 910, 162]]]]]
]);
// Tia: tumbling short track (5 skills entered as 8 with three lead-ins) and 8 skill passes, judged skill by skill
e2.comp('Level 4 TUM Girls', 3, [
  [0, [['Tia', 'Tumble', 'Roll Club', 2013, [[30000, 20, 0, 0, 180, null, [0, 0, 0, 3, 4, 4, 5, 6, 0, 0, 2, 0], 2], [30500, 22, 0, 0, 182, null, [0, 0, 0, 2, 3, 4, 4, 5, 0, 0, 2, 0], 0]]]]]
]);
e2.comp('Junior U17 TUM Women', 3, [
  [0, [['Tia', 'Tumble', 'Roll Club', 2013, [[33000, 40, 0, 0, 170, null, [2, 3, 3, 4, 4, 4, 5, 7, 0, 0, 3, 0], 1], [33500, 45, 0, 0, 172, null, [3, 3, 4, 4, 4, 5, 5, 6, 0, 0, 2, 0], 3]]]]]
]);
// Dee: a DNS on pass 2
e2.comp('Level 8 DMT Girls', 2, [
  [0, [['Dee', 'Mini', 'Kingborough Gymsports', 2010, [[23500, 40, 0, 0, 182], 'DNS']]]]
]);

const e3 = event('a3a3a3a3-0000-4000-8000-000000002026', 'World Cup Overseas 2026', '2026-11-20T08:00:00+01:00');
// Ava at an overseas Youth U15 event (after the HD change): harsher HD. Representing is the nation.
e3.comp('Youth U15 Women TRP', 0, [
  [0, [['Ava', 'Arc', 'AUS', 2012, [[46000, 0, 15000, 880, 170, null, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 30]], [50000, 70, 15200, 870, 165, null, [3, 3, 4, 3, 4, 4, 4, 4, 4, 2, 0, 0]]]],
       ['Olga', 'Over', 'GER', 2012, [[46000, 0, 15000, 880, 170], [49000, 65, 15000, 860, 160]]]]]
]);

const out = [e1, e2, e3].map(M => { delete M.comp; return M; });
fs.writeFileSync(path.join(__dirname, 'athlete-events.json'), JSON.stringify(out, null, 1));
console.log('Wrote athlete-events.json');
