/* Builds tests/fixtures/sporttech-event.json and sporttech-events.json: a small synthetic Sporttech event
   with one routine per rule case. Run after changing cases: node tests/fixtures/make-sporttech-fixture.js
   Each case notes what the checks should say about it (tests/integrity-run.js holds the expected list). */
const fs = require('fs'), path = require('path');
const R = require('../../js/integrity-rules.js');
const EVENT_ID = '11111111-2222-4333-8444-555555555555';
const M = { Event: { Title: 'Test Clubs Invitational', Subtitle: 'Test Arena', StartDate: '2026-12-05T00:00:00Z', UUID: EVENT_ID, UseGuestStyleUnranked: true },
  Competitions: {}, Stages: {}, Groups: {}, Performances: {}, Frames: {}, Athletes: {} };
let sid = 1, gid = 1, pid = 1, fid = 1, aid = 1;
const athleteIds = {};

// skills: per-skill DD in tenths (stage must be per-skill); sets DifficultyT_G to their sum unless given
function comp(id, title, disc, stages) {
  M.Competitions[id] = { ID: id, Title: title, Discipline: disc, Stages: [] };
  for (const [kind, perfs, opts] of stages) {
    const s = sid++; M.Stages[s] = { ID: s, CompetitionID: id, Kind: kind, Groups: [], CalcOptions: (opts && opts.calc) || [], rawSetup: !!(opts && opts.raw),
      Tiebreakers: (opts && opts.tiebreaks) || [0, 0, 0, 0, 0, 0, 0, 0], PerfomanceFramesLimit: (opts && opts.limit) || 0 };
    M.Competitions[id].Stages.push(s);
    const g = gid++; M.Groups[g] = { ID: g, StageID: s, Performances: [] }; M.Stages[s].Groups.push(g);
    for (const [name, frames, px] of perfs) {
      const key = id + ':' + name, a = athleteIds[key] || (athleteIds[key] = aid++);
      const [gn, sn] = name.split(' ');
      M.Athletes[a] = { ID: a, GivenName: gn, Surname: sn, Representing: 'Test Club' };
      const p = pid++; M.Performances[p] = Object.assign({ ID: p, GroupID: g, Athletes: [a], Frames: [], Ranked: true }, px || {}); M.Groups[g].Performances.push(p);
      for (const fr of frames) {
        const f = fid++, o = Object.assign({}, fr);
        if (o.e) {  // E deductions on the first three skills, same for all six E judges (no per-skill DD)
          o.JudgeDeducts = {}; for (const j of [0, 1, 2, 3, 4, 7]) { const row = {}; for (let i = 0; i < 12; i++) row[i] = i < 3 ? o.e[i] : (i < 8 ? 2 : null); o.JudgeDeducts[j] = row; }
          if (o.stray) { o.JudgeDeducts[0][1] = 1; delete o.stray; }  // one judge types 0.1 on a lead-in
          delete o.e;
        }
        if (o.skills) {
          const row = {}; for (let i = 0; i < 12; i++) row[i] = i < o.skills.length ? o.skills[i] : null;
          o.JudgeDeducts = { 5: row };
          if (o.DifficultyT_G == null) o.DifficultyT_G = o.skills.reduce((x, y) => x + y, 0);
          if (o.NElements == null) o.NElements = o.skills.length;
          delete o.skills;
        }
        M.Frames[f] = Object.assign({ ID: f, PerformanceID: p, State: 3, SubState: 0, NElements: { 0: 10, 2: 2, 3: 8 }[disc],
          DifficultyT_G: 0, DPenaltyT: 0, PenaltyT: 0, BonusT: 0, ETotalT_G: 0,
          LastPublishTime_G: '2026-12-05T10:' + String(10 + (f % 50)).padStart(2, '0') + ':00+10:00' }, o);
        M.Performances[p].Frames.push(f);
      }
    }
  }
}
const PS = { calc: [14] };   // DD entered skill by skill
const LEAD = [0, 0, 0];      // TUM 5 skill pass: three zero-DD lead-in skills

// ---- Trampoline levels (L4 3.1-4.4) ----
comp(1, 'Level 4 TRP Female', 0, [[0, [
  ['Ok Under', [{ DifficultyT_G: 20 }, { DifficultyT_G: 27, DPenaltyT: 4 }]],      // correct min penalty
  ['Miss Under', [{ DifficultyT_G: 20 }, { DifficultyT_G: 26 }]],                 // dd-missing 0.5
  ['Ok Over', [{ DifficultyT_G: 30 }, { DifficultyT_G: 49, DPenaltyT: 5 }]],        // correct max penalty
  ['Miss Over', [{ DifficultyT_G: 30 }, { DifficultyT_G: 46 }]],                  // dd-missing 0.2
  ['Wrong Box', [{ DifficultyT_G: 30 }, { DifficultyT_G: 28, PenaltyT: 3 }]],       // cjp-odd + dd-missing (wrong box hint)
  ['Short Pen', [{ DifficultyT_G: 30 }, { DifficultyT_G: 25, DPenaltyT: 2 }]],      // dd-short
  ['Extra Pen', [{ DifficultyT_G: 30 }, { DifficultyT_G: 35, DPenaltyT: 2 }]],      // dd-extra
  ['Broken Routine', [{ DifficultyT_G: 30 }, { DifficultyT_G: 12, NElements: 4 }]], // dd-incomplete (info)
  ['Not Yet', [{ DifficultyT_G: 30 }, { DifficultyT_G: 10, State: 1 }]],            // in progress: not checked
  ['Did Not', [{ DifficultyT_G: 30 }, { DifficultyT_G: 0, SubState: 1 }]],          // DNS: skipped
  ['Missing Req', [{ DifficultyT_G: 30, DPenaltyT: 20 }, { DifficultyT_G: 35 }]],   // R1 2.0: fine
  ['Odd Req', [{ DifficultyT_G: 30, DPenaltyT: 5 }, { DifficultyT_G: 35 }]]         // trp-r1-pen
]], [3, [
  ['Final Low', [{ DifficultyT_G: 20 }]],                                      // finals: no min
  ['Final High', [{ DifficultyT_G: 46, State: 2 }]]                            // dd-missing (finished, not published)
]]]);
comp(2, "Nat 6 Men's Trampoline", 0, [[3, [['Men Final', [{ DifficultyT_G: 80 }]]]]]);       // dd-missing 0.2 (7.8 max)
comp(3, 'National 6 W', 0, [[3, [['Women Final', [{ DifficultyT_G: 75, DPenaltyT: 4 }]]]]]);  // correct 0.4 (7.1 max)
comp(4, 'Level 6 TRP', 0, [[0, [['No Gender', [{ DifficultyT_G: 30 }, { DifficultyT_G: 90 }]]]]]); // combined 6.0-7.8: dd-missing 1.2
comp(10, 'Level 6 Combined TRP', 0, [[3, [['Comb Ok', [{ DifficultyT_G: 75 }]], ['Comb Over', [{ DifficultyT_G: 80 }]]]]]); // 7.5 fine, 8.0 dd-missing 0.2

// ---- Trampoline age groups (U15: 2.1 per skill) and senior ----
comp(5, 'Youth 13/14 Girls TRP', 0, [[0, [
  ['Big Skill', [{ skills: [6, 6, 6, 6, 6, 6, 6, 6, 6, 6] }, { skills: [22, 6, 6, 6, 6, 6, 6, 6, 6, 6] }]], // skill-max
  ['Fine Skills', [{ skills: [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], DPenaltyT: 3 }, { skills: [21, 6, 6, 6, 6, 6, 6, 6, 6, 6] }]] // trp-r1-pen
], PS]]);
comp(6, 'Senior TRP Male', 0, [[0, [['Senior Guy', [{ DifficultyT_G: 100 }, { DifficultyT_G: 150 }]]]]]); // no checks

// ---- Double mini, national 5 (2.9-3.9, single pass 2.0) with F1 + F2 ----
comp(7, 'National 5 DMT Women', 2, [[0, [
  ['Dmt Ok', [{ DifficultyT_G: 15 }, { DifficultyT_G: 16 }]],                    // total 3.1: fine
  ['Dmt Under', [{ DifficultyT_G: 12 }, { DifficultyT_G: 14 }]],                 // total 2.6: dd-missing 0.3
  ['Dmt Fell', [{ DifficultyT_G: 12 }, { DifficultyT_G: 8, NElements: 1 }]],     // incomplete: info
  ['Dmt Over', [{ DifficultyT_G: 20 }, { DifficultyT_G: 22, DPenaltyT: 3 }]],    // total 4.2, 0.3 on R2: fine
  ['Dmt Odd', [{ DifficultyT_G: 15, PenaltyT: 6 }, { DifficultyT_G: 16, PenaltyT: 1 }]] // cjp-odd on R2
]], [8, [
  ['Final Ok', [{ DifficultyT_G: 27 }]], ['Final Miss', [{ DifficultyT_G: 25 }]], ['Only F1', [{ DifficultyT_G: 30 }]]
]], [7, [
  ['Final Ok', [{ DifficultyT_G: 18, DPenaltyT: 6 }]],                         // 2.7 + 1.8 = 4.5: 0.6 fine
  ['Final Miss', [{ DifficultyT_G: 20 }]]                                       // 2.5 + 2.0 = 4.5: dd-missing 0.6
]]]);

// ---- Tumbling, level 4 (1.9-2.3, single pass 1.2), per-skill DD, final without F2 ----
comp(8, 'Level 4 TUM Male', 3, [[0, [
  ['Tum Ok', [{ skills: LEAD.concat([1, 1, 1, 1, 6]) }, { skills: [1, 1, 1, 1, 1, 1, 1, 6], BonusT: 20 }]],   // 1.0 + 1.3 = 2.3, bonus: fine
  ['Tum Nobonus', [{ skills: LEAD.concat([1, 1, 1, 1, 6]) }, { skills: [1, 1, 1, 1, 1, 1, 1, 6] }]],          // tum-bonus-missing
  ['Tum Fivebonus', [{ skills: LEAD.concat([1, 1, 1, 1, 6]) }, { skills: LEAD.concat([1, 1, 1, 1, 6]), BonusT: 20 }]], // tum-bonus-extra
  ['Tum Under', [{ skills: LEAD.concat([1, 1, 1, 1, 1]) }, { skills: LEAD.concat([1, 1, 1, 1, 6]) }]],      // 0.5 + 1.0 = 1.5: dd-missing 0.4
  ['Tum Stopped', [{ skills: LEAD.concat([1, 1]), NElements: 5 }, { skills: LEAD.concat([1, 1, 1, 1, 6]) }]], // incomplete: info
  ['Tum Eightfirst', [{ skills: [1, 1, 1, 1, 1, 1, 1, 1] }, { skills: [1, 1, 1, 1, 1, 1, 1, 6], BonusT: 20, DPenaltyT: 0 }]] // tum-8-first
], PS], [8, [
  ['Tum Final', [{ skills: [1, 1, 1, 1, 1, 1, 2, 6], BonusT: 20 }]]           // Final 1, no F2: 1.4 > 1.2 single pass: dd-missing 0.2
], PS]]);
// ---- Tumbling without per-skill DD: lead-ins told apart by E deductions; final with no F2 ----
comp(11, 'National 5 TUM Women', 3, [[0, [
  ['Etum Five', [{ e: [0, 0, 0], DifficultyT_G: 12 }, { e: [0, 0, 0], DifficultyT_G: 14, BonusT: 20 }]],   // tum-bonus-extra
  ['Etum Eight', [{ e: [0, 0, 0], DifficultyT_G: 12 }, { e: [1, 2, 1], DifficultyT_G: 14 }]],              // tum-bonus-missing
  ['Etum Stray', [{ e: [0, 0, 0], DifficultyT_G: 12 }, { e: [0, 0, 0], stray: true, DifficultyT_G: 14 }]]               // one stray 0.1: still a 5 skill pass, fine
]]]);
comp(12, 'Level 4 DMT Men', 2, [[8, [['F1 Only', [{ DifficultyT_G: 16 }]], ['F1 Fine', [{ DifficultyT_G: 14 }]]]]]); // no F2: single pass 1.4, dd-missing 0.2
// ---- Trampoline ToF / HD (ToF and HD in use in this competition) ----
const TH = (tof, hd, ne) => ({ DifficultyT_G: 40, TimeTMS_G: tof, Displacement_G: hd, NElements: ne == null ? 10 : ne });
comp(13, 'Youth U13 Boys TRP', 0, [[3, [
  ['Tof Fine1', [TH(13500, 920)]], ['Tof Fine2', [TH(12800, 950)]], ['Tof Fine3', [TH(14100, 900)]],
  ['Short Fine', [TH(6900, 470, 5)]],                    // 5 skills: fine
  ['Both Gone', [TH(0, 0)]],                              // tofhd-missing
  ['Tof Gone', [TH(0, 930)]],                             // tof-missing
  ['Tof Typo', [TH(1385, 930)]],                          // tof-low (1.385 s for 10 skills)
  ['Hd Typo', [TH(13200, 450)]],                          // hd-low (4.50 for 10 skills: impossible)
  ['Hd Worst', [TH(13200, 500)]],                         // 5.00 for 10 skills: worst possible, fine
  ['Hd Short', [TH(6900, 240, 5)]],                       // 2.40 for 5 skills: hd-low
  ['Hd Big', [TH(13200, 1000, 9)]],                       // hd-high (10.00 for 9 skills)
  ['Balked', [TH(0, 0, 0)]]                               // no skills: not checked
]]]);
// ---- Ties: rank / score / tie-break keys set on the performance ----
// rank list: [name, rank, mark, keyExtra] -> qualification entries with in-range DD so no other flags
function ranked(list, frames) {
  return list.map(([nm, rank, mark, kx, guest]) => [nm, frames(nm), { Rank_G: rank, MarkTTT_G: mark, RankingKeys_G: [1, 0, mark, kx || 0], Ranked: !guest }]);
}
const dmtQ = () => [{ DifficultyT_G: 10 }, { DifficultyT_G: 12 }];
// National stream, 11 entries but one double DNS -> 10 competitors -> cut 8. Tie for 8th across the cut.
comp(14, 'Level 4 DMT Girls', 2, [[0, ranked([
  ['Cut A', 1, 40000], ['Cut B', 2, 39000], ['Cut C', 3, 38000], ['Cut D', 4, 37000], ['Cut E', 5, 36000], ['Cut F', 6, 35000],
  ['Cut G', 7, 34000], ['Cut Tie1', 8, 33000], ['Cut Tie2', 8, 33000], ['Cut J', 10, 32000]
], dmtQ).concat([['Cut Dns', [{ DifficultyT_G: 0, SubState: 1 }, { DifficultyT_G: 0, SubState: 1 }], { Rank_G: 11, MarkTTT_G: 0 }]])],
]);
// A final with no qualification round (F1 only decides medals): genuine tie for bronze, plus a tie on score that
// tie-breaks separate (different keys)
comp(20, 'Level 4 DMT Women', 2, [[8, ranked([['Med A', 1, 20000], ['Med Tie1', 3, 19000], ['Med Tie2', 3, 19000], ['Med Split1', 2, 19500, 5], ['Med Split2', 2, 19500, 6], ['Med E', 5, 18000]],
  () => [{ DifficultyT_G: 12 }])]]);
// Finals line-up with guests: cut 8 (national, 9 non-guest competitors). Guests placed 2nd and 5th are in the top 8,
// so 10 go through; the guest placed 11th does not. Lh Ten (10th, the 8th non-guest) is missing from the final,
// Li Twelve (12th, next in line) is in as a reserve, and Guest Three (11th, guest outside the top 8) should not be there.
const lineQ = [['La One', 1, 60000], ['Guest One', 2, 59000, 0, true], ['Lb Three', 3, 58000], ['Lc Four', 4, 57000], ['Guest Two', 5, 56000, 0, true],
  ['Ld Six', 6, 55000], ['Le Seven', 7, 54000], ['Lf Eight', 8, 53000], ['Lg Nine', 9, 52000], ['Lh Ten', 10, 51000], ['Guest Three', 11, 50000, 0, true], ['Li Twelve', 12, 49000]];
const inFinal = ['La One', 'Guest One', 'Lb Three', 'Lc Four', 'Guest Two', 'Ld Six', 'Le Seven', 'Lf Eight', 'Lg Nine', 'Guest Three', 'Li Twelve'];
comp(21, 'Level 7 TRP Girls', 0, [[0, ranked(lineQ, () => [{ DifficultyT_G: 30 }, { DifficultyT_G: 80 }])],
  [3, ranked(inFinal.map((nm, i) => [nm, i + 1, 90000 - i * 100, 0, /^Guest/.test(nm)]), () => [{ DifficultyT_G: 80 }])]]);
// National stream, 30 competitors -> cut 12: tie for 12th flagged, tie for 8th not.
const thirty = []; for (let i = 1; i <= 30; i++) thirty.push(['Big' + i + ' X', i === 9 ? 8 : i === 13 ? 12 : i, 50000 - (i === 9 ? 8 : i === 13 ? 12 : i) * 100]);
comp(15, 'Level 5 TRP Boys', 0, [[0, ranked(thirty, () => [{ DifficultyT_G: 30 }, { DifficultyT_G: 50 }])]]);
// International stream -> cut 8. Tie for 8th, but one routine still to go: not flagged yet.
comp(16, 'Junior 17+ DMT Men', 2, [[0, ranked([
  ['Int A', 1, 40000], ['Int B', 2, 39000], ['Int C', 3, 38000], ['Int D', 4, 37000], ['Int E', 5, 36000], ['Int F', 6, 35000],
  ['Int G', 7, 34000], ['Int Tie1', 8, 33000], ['Int Tie2', 8, 33000]
], nm => nm === 'Int A' ? [{ DifficultyT_G: 10 }, { DifficultyT_G: 12, State: 0 }] : dmtQ())]]);
// ---- DMT "Final" round with no F2 (treated as F2: two-pass max, L5 3.9) ----
comp(17, 'Level 5 DMT Boys', 2, [[3, [
  ['Fin One', [{ DifficultyT_G: 25 }]],                                        // 2.5: over single pass 2.0 but within 3.9: fine
  ['Fin Over', [{ DifficultyT_G: 41 }]],                                       // 4.1 > 3.9: dd-missing 0.2
  ['Fin Two', [{ DifficultyT_G: 20 }, { DifficultyT_G: 22, DPenaltyT: 3 }]],   // both passes in the round: 4.2, 0.3 on pass 2: fine
  ['Fin Twomiss', [{ DifficultyT_G: 20 }, { DifficultyT_G: 21 }]]             // 4.1: dd-missing 0.2 on pass 2
], { raw: true, calc: [4, 9, 14, 19, 30], tiebreaks: [10], limit: 2 }]]);          // set-up: "Final" round type, 2 routines
// ---- Placing impact: what a missing / extra penalty does to the standings ----
// Qualification, 10 competitors -> cut 8. Edge Drop (8th) is missing 0.7 and would drop to 9th; Edge Next moves in.
const tumQ = nm => nm === 'Edge Drop' ? [{ DifficultyT_G: 15 }, { DifficultyT_G: 15 }] : [{ DifficultyT_G: 10 }, { DifficultyT_G: 10 }];
const edge = []; for (let k = 1; k <= 10; k++) edge.push([k === 8 ? 'Edge Drop' : k === 9 ? 'Edge Next' : 'Edge' + k + ' X', k, 40000 - 500 * k]);
comp(18, 'Level 4 TUM Girls', 3, [[0, ranked(edge, tumQ)]]);
// Final 1 only (single pass max 2.4): Gold Gone is missing 0.2 and would drop to silver; Bronze Win has a 0.4 penalty
// with DD in range and would take bronze if it were removed.
comp(19, 'Level 6 TUM Boys', 3, [[8, ranked([['Gold Gone', 1, 30000], ['Silver Sam', 2, 29900], ['Bronze Bob', 3, 29200], ['Bronze Win', 4, 29000], ['Fifth Fred', 5, 28000]],
  nm => nm === 'Gold Gone' ? [{ DifficultyT_G: 26 }] : nm === 'Bronze Win' ? [{ DifficultyT_G: 20, DPenaltyT: 4 }] : [{ DifficultyT_G: 20 }])]]);
comp(9, 'Senior Women TUM', 3, [[0, [['Senior Tum', [{ DifficultyT_G: 90 }, { DifficultyT_G: 95 }]]]]]); // no checks

// ---- Score and round-total checks (HD in use so no missing-HD flags) ----
const sc = (e, dd, hd, extra) => Object.assign({ ETotalT_G: e, DifficultyT_G: dd, Displacement_G: hd }, extra || {});
comp(22, 'Level 5 TRP Men', 0, [[0, [
  ['Calc Ok', [sc(160, 30, 900), sc(165, 50, 920)]],
  ['Calc Off', [sc(160, 30, 900), sc(165, 50, 920, { MarkTTT_G: 32700 })]],     // parts make 30.700: score-calc
  ['Total Off', [sc(160, 30, 900), sc(165, 50, 920)], { MarkTTT_G: 61000, keepTotal: true }] // routines 28.000 + 30.700 = 58.700: total-calc
]]]);

// ---- Event set-up mistakes (DMT level 6, women 4.0-5.9): Q has "best routine" ticked and no "sum of routines"
// tiebreak; F1 shows medalists although there is an F2; F2 is missing "add qualification results" and has no tie-break.
comp(23, 'Level 6 DMT Women', 2, [
  [0, [['Setup Sue', [{ DifficultyT_G: 22 }, { DifficultyT_G: 22 }]]], { raw: true, calc: [5, 14, 30], limit: 2 }],
  [8, [['Setup Sue', [{ DifficultyT_G: 24 }]]], { raw: true, calc: [4, 9, 14, 19, 30], tiebreaks: [10], limit: 1 }],
  [7, [['Setup Sue', [{ DifficultyT_G: 24 }]]], { raw: true, calc: [9, 14, 19, 30], limit: 1 }]]);
// ---- Synchro: the only set-up check is that finals add qualification results ----
comp(24, 'Level 5 Synchro', 1, [[0, [['Syn Pair', [{ DifficultyT_G: 30 }, { DifficultyT_G: 40 }]]], { raw: true, calc: [14], limit: 2 }],
  [3, [['Syn Pair', [{ DifficultyT_G: 40 }]]], { raw: true, calc: [9, 14], tiebreaks: [1, 2, 3], limit: 1 }]]);
// ---- Routine 1 DNS: routine 2 should be DNS too ----
const DNS = { SubState: 1, State: 4 };
comp(26, 'Level 4 TRP Boys', 0, [[0, [
  ['Ok Kid', [{ DifficultyT_G: 30 }, { DifficultyT_G: 35 }]],
  ['Dns Proper', [DNS, DNS]],                                   // fine
  ['Dns Scored', [DNS, { DifficultyT_G: 35 }]],                 // dns-r2 (red)
  ['Dns Dnf', [DNS, { State: 4, SubState: 4 }]],                // dns-r2-mark: marked DNF
  ['Dns Waiting', [DNS, { State: 0 }]]                          // dns-r2-mark: everyone else has done routine 2
]]]);
// Mid-round: someone else still has routine 2 to do, so a pending routine 2 after a DNS is not flagged yet.
comp(27, 'Level 5 TRP Boys B', 0, [[0, [
  ['Wait Two', [DNS, { State: 0 }]], ['Still Going', [{ DifficultyT_G: 30 }, { State: 0 }]]
]]]);
// ---- Not checked: category not recognised from the name ----
comp(25, 'Open TRP Mixed', 0, [[0, [['Open Olly', [{ DifficultyT_G: 30 }, { DifficultyT_G: 40 }]]], { raw: true, calc: [], limit: 2 }]]);

// Round set-up: unless a test sets it (raw), each round gets the Nationals template for its discipline / category,
// so only the deliberate mistakes above are flagged.
Object.values(M.Stages).forEach(st => {
  const raw = st.rawSetup; delete st.rawSetup;
  if (raw) return;
  const comp = M.Competitions[st.CompetitionID], rule = R.competitionRule(comp);
  const cat = rule.kind === 'level' && rule.level >= 4 && rule.level <= 7 ? 'L' : rule.kind === 'age' ? 'YJ' : rule.kind === 'senior' ? 'S' : null;
  const tpl = R.SETUP[rule.disc]; const isQ = st.Kind === 0;
  st.PerfomanceFramesLimit = st.PerfomanceFramesLimit || (isQ ? 2 : 1);
  if (!tpl || !cat) return;
  const hasF2 = comp.Stages.some(id => M.Stages[id].Kind === 7);
  const want = (isQ ? tpl.Q : tpl.F)[cat].slice(); if (!isQ && (st.Kind === 7 || !hasF2)) want.push(9);
  st.CalcOptions = want;
  st.Tiebreakers = (isQ ? [] : tpl.tiebreaks).concat([0, 0, 0, 0, 0, 0, 0, 0]).slice(0, 8);
});

// Routine scores from their parts unless given; round totals = sum of published routines unless given. Where a test
// sets a round total (ranked cases), E on the first routine is fitted so the parts still add up.
const score = f => (f.ETotalT_G + f.DifficultyT_G - f.PenaltyT - f.DPenaltyT + f.BonusT) * 100 + (f.Displacement_G || 0) * 10 + (f.TimeTMS_G || 0);
// Round totals follow the round's options: best routine (5), plus the previous round's total (4).
const stageOf = p => M.Stages[M.Groups[p.GroupID].StageID];
function prevTotal(p) {
  const st = stageOf(p); if (st.CalcOptions.indexOf(4) < 0) return 0;
  const ids = M.Competitions[st.CompetitionID].Stages, prev = M.Stages[ids[ids.indexOf(st.ID) - 1]];
  if (!prev) return 0;
  const key = p.Athletes.slice().sort().join(',');
  const pp = Object.values(M.Performances).find(q => stageOf(q) === prev && q.Athletes.slice().sort().join(',') === key);
  return pp ? pp.MarkTTT_G : 0;
}
Object.values(M.Performances).forEach(p => {
  const fs = p.Frames.map(id => M.Frames[id]), keep = p.keepTotal; delete p.keepTotal;
  fs.forEach(f => { if (f.MarkTTT_G == null) f.MarkTTT_G = score(f); });
  const best = stageOf(p).CalcOptions.indexOf(5) > -1;
  const sum = () => { const m = fs.filter(f => f.State === 3).map(f => f.MarkTTT_G); return (best ? Math.max.apply(null, m.concat([0])) : m.reduce((a, b) => a + b, 0)) + prevTotal(p); };
  if (p.MarkTTT_G == null) { p.MarkTTT_G = sum(); return; }
  if (keep || !p.MarkTTT_G || !fs.length) return;
  const f0 = fs[0], gap = p.MarkTTT_G - sum();
  f0.ETotalT_G += gap / 100; f0.MarkTTT_G = score(f0);
});

fs.writeFileSync(path.join(__dirname, 'sporttech-event.json'), JSON.stringify(M));
const day = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10) + 'T00:00:00Z';
// Hosts: Sporttech organisation IDs (GA, QLD). Australian events are recognised by host.
const host = org => ({ organizations: [{ organization_id: org, participation: 'host' }] });
const GA = '105858c4-1527-43a8-72f9-d20fe14b4d33', QLD = '4ec42269-1454-4213-5b13-d3c1414e0def';
fs.writeFileSync(path.join(__dirname, 'sporttech-events.json'), JSON.stringify({ event: {
  [EVENT_ID]: Object.assign({ event_id: EVENT_ID, en_name: 'Test Clubs Invitational', sport: 'Trampoline', begin_date: day(0), end_date: day(1) }, host(GA)),
  '99999999-2222-4333-8444-555555555555': { event_id: '99999999-2222-4333-8444-555555555555', en_name: 'Some Rhythmic Cup', sport: 'Rhythmic gymnastics', begin_date: day(0), end_date: day(1) },
  'aaaaaaaa-2222-4333-8444-555555555555': Object.assign({ event_id: 'aaaaaaaa-2222-4333-8444-555555555555', en_name: 'Old State Champs 2019', sport: 'Trampoline', begin_date: '2019-05-01T00:00:00Z', end_date: '2019-05-02T00:00:00Z' }, host(QLD)),
  'cccccccc-2222-4333-8444-555555555555': Object.assign({ event_id: 'cccccccc-2222-4333-8444-555555555555', en_name: 'GBR Open', sport: 'Trampoline', begin_date: day(0), end_date: day(1) }, host('00000000-0000-4000-8000-000000000000'))
} }));
console.log('wrote fixtures');
