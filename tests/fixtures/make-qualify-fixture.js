/* Athlete and frame fields follow a real event (AUS National Clubs 2026): DateOfBirth as an ISO date (often 1 Jan),
   Sex 'female' / 'male' / '', two placeholder frames after the routines, MarkTTT_G including TimeTMS_G.
   Builds tests/fixtures/qualify-events.json: two small synthetic Sporttech events (Clubs 2026, a state event 2027)
   with one athlete per AGC qualification case. Run after changing cases: node tests/fixtures/make-qualify-fixture.js
   tests/qualify-run.js holds what each case should give. */
const fs = require('fs'), path = require('path');

function event(uuid, title, start) {
  const M = { Event: { Title: title, StartDate: start, UUID: uuid }, Competitions: {}, Stages: {}, Groups: {}, Performances: {}, Frames: {}, Athletes: {} };
  let cid = 1, sid = 1, gid = 1, pid = 1, fid = 1, aid = 1;
  // athletes: [given, surname, club, yob|null, frames, extra athlete ids for synchro]
  // frames: [mark, dd, tof] in Sporttech units (thousandths, tenths, ms); a string 'DNS' for a did-not-start routine
  M.comp = (title, disc, athletes, finals) => {
    const c = cid++; M.Competitions[c] = { ID: c, Title: title, Discipline: disc, Stages: [] };
    const stage = (kind, list) => {
      const s = sid++; M.Stages[s] = { ID: s, CompetitionID: c, Kind: kind, Groups: [] }; M.Competitions[c].Stages.push(s);
      const g = gid++; M.Groups[g] = { ID: g, StageID: s, Performances: [] }; M.Stages[s].Groups.push(g);
      for (const [given, surname, club, yob, frames, pairs] of list) {
        const ids = [aid++];
        M.Athletes[ids[0]] = Object.assign({ ID: ids[0], GivenName: given, Surname: surname, Representing: club }, yob ? { DateOfBirth: yob + '-01-01T00:00:00Z' } : {}, { Sex: '' });
        for (const name of pairs || []) { const x = aid++; M.Athletes[x] = { ID: x, GivenName: name, Surname: 'Pair', Representing: club }; ids.push(x); }
        const p = pid++; M.Performances[p] = { ID: p, GroupID: g, Athletes: ids, Frames: [] }; M.Groups[g].Performances.push(p);
        for (const fr of frames) {
          const f = fid++;
          M.Frames[f] = fr === 'DNS' ? { ID: f, PerformanceID: p, State: 3, SubState: 1, NElements: 0, DifficultyT_G: 0, MarkTTT_G: 0, TimeTMS_G: 0 }
            : { ID: f, PerformanceID: p, State: 3, SubState: 0, NElements: { 0: 10, 1: 10, 2: 2, 3: 8 }[disc], DifficultyT_G: fr[1], MarkTTT_G: fr[0], TimeTMS_G: fr[2] || 0 };
          M.Performances[p].Frames.push(f);
        }
        // Sporttech adds empty placeholder frames (State 0) after the routines
        for (let i = 0; i < 2; i++) { const f = fid++; M.Frames[f] = { ID: f, PerformanceID: p, State: 0, SubState: 0, NElements: 0, DifficultyT_G: 0, MarkTTT_G: 0, TimeTMS_G: 0 }; M.Performances[p].Frames.push(f); }
      }
    };
    stage(0, athletes);
    if (finals) stage(3, finals);
  };
  return M;
}

// ---- National Clubs Carnival 2026 ----
const ncc = event('aaaaaaaa-0000-4000-8000-000000002026', 'National Clubs Carnival 2026', '2026-12-05T08:00:00+10:00');
// Youth U13 in 2026, 13 in 2027: routine 2 = 46.500 - ToF 15.000 = 31.500, DD 6.6 -> Youth U15 (and National 6)
ncc.comp('Youth U13 Girls TRP', 0, [['Alice', 'Ace', 'Sky Club', 2014, [[44000, 60, 14000], [46500, 66, 15000]]]]);
// Level 7, no year of birth here (2010 at the state event, same club): 33.000 / 8.0 -> National 7
ncc.comp('Level 7 Boys TRP', 0, [['Ben', 'Level', 'Bounce Club', null, [[30000, 0], [33000, 80]]]]);
// Youth 13/14 in 2026, 15 in 2027: 22.000 + 22.000 = 44.000, DD 6.2 -> Junior U17 (aged up)
ncc.comp('Youth 13/14 Girls DMT', 2, [['Cara', 'Cross', 'Sky Club', 2012, [[22000, 32], [22000, 30]]]]);
// Senior: routine 1 = 52.000 - 16.500 = 35.500 / 10.5 counts (Senior uses the best routine)
ncc.comp('Senior TRP Male', 0, [['Dan', 'Senior', 'Sky Club', 2000, [[52000, 105, 16500], [12000, 20, 4000]]]]);
// Junior 17+: 34.500 / 9.2 meets the Senior women's numbers, but Senior needs a Senior event -> Junior 17+
ncc.comp('Junior 17+ Women TRP', 0, [['Eve', 'Jun', 'Sky Club', 2008, [[40000, 0, 14000], [50000, 92, 15500]]]]);
// Level 6 tumbling, age 11: 19.600 + 19.800 = 39.400, DD 3.7 -> National 6 and National 5
ncc.comp('Level 6 TUM Boys', 3, [['Finn', 'Tum', 'Roll Club', 2016, [[19600, 18], [19800, 19]]]]);
// Combined, no gender anywhere: 32.200 / 7.5 meets the women's National 7 standard only
ncc.comp('Level 7 Combined TRP', 0, [['Gus', 'Mixed', 'Bounce Club', 2005, [[30000, 0], [32200, 75]]]]);
// Youth U15 in 2026, no year of birth: 14-15 in 2027. 47.600 - 15.000 = 32.600 / 7.3 -> Youth U15 or Junior U17, depends on age
ncc.comp('Youth U15 Girls TRP', 0, [['Hana', 'Guess', 'Sky Club', null, [[40000, 0, 14000], [47600, 73, 15000]]]]);
// Two different athletes with the same name, different clubs, no year of birth
ncc.comp('Level 5 DMT Girls', 2, [['Ivy', 'Twin', 'North Club', null, [[20500, 15], [20500, 15]]], ['Ivy', 'Twin', 'South Club', null, [[19000, 15], [19000, 15]]]]);
// Level 4 can't give anything, however good the score
ncc.comp('Level 4 TRP Girls', 0, [['Jo', 'Four', 'Sky Club', 2015, [[30000, 0], [40000, 44]]]]);
// Synchro is ignored
ncc.comp('Youth Synchro', 1, [['Kim', 'Sync', 'Sky Club', 2013, [[40000, 60], [40000, 60]], ['Lee']]]);
// Trampoline finals count: qualification gives National 5 only, the final gives National 6
ncc.comp('Level 6 TRP Girls', 0, [['Mia', 'Final', 'Sky Club', 2016, [[30000, 0], [29000, 60]]]], [['Mia', 'Final', 'Sky Club', 2016, [[33000, 70]]]]);
// DNS on routine 2: nothing to use
ncc.comp('Level 5 TRP Boys', 0, [['Ned', 'Dns', 'Sky Club', 2015, [[35000, 0], 'DNS']]]);

// Competed Youth U13 DMT (below standard) and Level 7 DMT (meets National 7): international stream, so no national stream
ncc.comp('Youth U13 Girls DMT', 2, [['Ola', 'Both', 'Sky Club', 2016, [[19000, 15], [19000, 15]]]]);

// Same athlete, year of birth typed differently at the state event (2012 here, 2013 there): needs a manual merge
ncc.comp('Level 6 Boys TRP', 0, [['Matthew', 'French', 'Sky Club', 2012, [[28000, 0], [31000, 65]]]]);

// Surname typed in the given-name box at Clubs, no year of birth, same club: joined to the state record automatically
ncc.comp('Level 5 TRP Girls', 0, [['Smith', 'Zoe', 'Bounce Club', null, [[25000, 0], [29500, 50]]]]);
// One letter different, same club and year: flagged as a near match, not joined
ncc.comp('Level 6 DMT Girls', 2, [['Sophie', 'Brown', 'Roll Club', 2014, [[19000, 15], [19000, 15]]]]);

// Organiser set one routine per athlete and entered the voluntary there: routine 1 used, 32.500 / 7.5 -> National 7
ncc.comp('Level 7 TRP Girls', 0, [['Una', 'Single', 'Sky Club', 2010, [[32500, 75]]]]);

// ---- State Championships 2027 ----
const st = event('bbbbbbbb-0000-4000-8000-000000002027', 'State Championships 2027', '2027-03-14T08:00:00+10:00');
st.comp('Level 7 Boys TRP', 0, [['Ben', 'Level', 'Bounce Club', 2010, [[30000, 0], [32000, 80]]]]);
// Finn moves up: 40.200 / 4.9 -> National 7 (open age), above his National 6 from Clubs
st.comp('Level 7 TRP Boys', 0, [['Matthew', 'French', 'Sky Club', 2013, [[29000, 0], [33000, 80]]]]);
st.comp('Level 5 TRP Girls', 0, [['Zoe', 'Smith', 'Bounce Club', 2015, [[25000, 0], [28000, 40]]]]);
st.comp('Level 6 DMT Girls', 2, [['Sophia', 'Brown', 'Roll Club', 2014, [[20000, 20], [20000, 20]]]]);
st.comp('Level 7 DMT Girls', 2, [['Ola', 'Both', 'Sky Club', 2016, [[22000, 31], [22000, 31]]]]);
st.comp('Level 7 TUM Boys', 3, [['Finn', 'Tum', 'Roll Club', 2016, [[20000, 24], [20200, 25]]]]);

// ---- Details only: last year's AGC (Gymnastics Australia), for year of birth, gender and state ----
// At AGC, Representing is the athlete's state (QLD, NSW ... or the full name), not their club.
const agc = event('cccccccc-0000-4000-8000-000000002026', 'AUS Australian Championships 2026', '2026-06-01T08:00:00+10:00');
// Hana has no year of birth in the qualifying events: 2013 here -> 14 in 2027 -> Youth U15
agc.comp('Youth U13 Girls TRP', 0, [['Hana', 'Guess', 'NSW', 2013, [[30000, 0, 10000], [30000, 50, 10000]]]]);
// Gus competed only in a combined competition: men's here -> the men's National 7 standard applies (32.2 isn't enough)
agc.comp('Level 7 Men TRP', 0, [['Gus', 'Mixed', 'VIC', 2005, [[30000, 0], [30000, 70]]]]);
// Alice: 2014 at Clubs, 2013 here (a GA event) -> differs, noted
agc.comp('Youth U13 Girls DMT', 2, [['Alice', 'Ace', 'Tasmania', 2013, [[19000, 15], [19000, 15]]]]);
// Ivy Twin is two people in the qualifying events: not used
agc.comp('Level 6 DMT Girls', 2, [['Ivy', 'Twin', 'QLD', 2015, [[19000, 15], [19000, 15]]]]);
// Two different Ola Boths here (different years): not used
agc.comp('Level 5 DMT Girls', 2, [['Ola', 'Both', 'SA', 2014, [[19000, 15], [19000, 15]]], ['Ola', 'Both', 'WA', 2016, [[19000, 15], [19000, 15]]]]);
// Zoe Smith competed as a girl; listed in a boys' competition here: not used
agc.comp('Level 5 TRP Boys', 0, [['Zoe', 'Smith', 'QLD', 2012, [[25000, 0], [28000, 40]]]]);

for (const M of [ncc, st, agc]) delete M.comp;
fs.writeFileSync(path.join(__dirname, 'qualify-events.json'), JSON.stringify([ncc, st]));
fs.writeFileSync(path.join(__dirname, 'qualify-details.json'), JSON.stringify([agc]));
console.log('wrote qualify-events.json and qualify-details.json');
