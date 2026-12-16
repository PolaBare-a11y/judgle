/* Selection rules tests (squad and team bands). Run: node tests/selection-run.js
   Records are built by hand in the shape js/athlete-rules.js makes. */
const S = require('../js/selection-rules.js');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

// A TRP routine: points in, Sporttech units out (mark thousandths, DD tenths, ToF ms, HD hundredths).
const rt = (nr, mark, dd, tof, hd, complete = true) => ({ n: nr, mark: Math.round(mark * 1000), dd: Math.round(dd * 10), tof: Math.round(tof * 1000), hd: Math.round(hd * 100), complete });
const pass2 = (nr, mark, dd, complete = true) => ({ n: nr, mark: Math.round(mark * 1000), dd: Math.round(dd * 10), tof: 0, hd: 0, complete });
let id = 0;
const rec = (disc, date, routines, o = {}) => Object.assign({
  disc, phase: 'Q', stage: 'Qualification', senior: false, single: false,
  source: { kind: 'intl', div: 'SEN' }, event: { id: 'e' + (++id), title: 'Event ' + id, date, overseas: false, world: false }, comp: { title: 'C' },
  routines
}, o);
const opts = { asOf: '2026-12-01', year: 2027 };
const short = r => r && r.check ? r.check.parts.map(p => p.label + (p.ok ? ' ok' : ' -' + S.fmt(p.unit, p.gap))) : null;

// Objective score = DD + ToF + HD
eq('objective: DD + ToF + HD', S.objective(rt(2, 56, 15.0, 17.5, 9.4)), 41900);
eq('objective: none without HD', S.objective(rt(2, 56, 15.0, 17.5, 0)), null);

// Senior TRP man, 20 in 2027. Routine A: big total and DD but low objective. Routine B: hits Developing 19/22 in full.
const sam = { yob: 2007, gender: 'M', records: [
  rec('TRP', '2026-05-15', [rt(1, 55.8, 15.8, 16.0, 8.8), rt(2, 54.9, 15.2, 16.6, 9.0)]),   // R2 obj 15.2+16.6+9.0 = 40.8
  rec('TRP', '2026-09-20', [rt(1, 56.2, 16.0, 16.4, 9.0)])                                    // obj 41.4: Developing Senior? 56.2>=55.5, 41.4>=41.0, 16.0>=15.6
] };
const ss = S.forPerson(sam, 'TRP', opts);
eq('TRP at 20 with a senior squad band: senior squad, senior team, junior team (17-21)', ss.map(x => x.set.id), ['snrSquad', 'snrTeam', 'jnrTeam']);
eq('at 23: senior sets only', S.forPerson(Object.assign({}, sam, { yob: 2004 }), 'TRP', opts).map(x => x.set.id), ['snrSquad', 'snrTeam']);
const sq = ss[0];
eq('senior squad: best band hit (all three parts in one routine)', sq.best.band.name, 'Developing Senior');
eq('senior squad: the routine that hit it', [sq.best.check.cand.record.event.date, sq.best.check.cand.label], ['2026-09-20', 'R1']);
eq('senior squad: next band up with ticks and gaps', [sq.next.band.name, short(sq.next)], ['Podium Potential', ['Total -1.800', 'Objective -1.600', 'DD -0.6']]);
// Developing 17/18 doesn't apply at 20.
eq('age bands: 17/18 left out at 20', S.evaluate(S.SETS[0], sam, 'TRP', opts).next.band.name !== 'Developing 17/18', true);

// Never mixed across routines: total from one, objective from another, DD from a third = not hit.
const mix = { yob: 2007, gender: 'M', records: [
  rec('TRP', '2026-03-01', [rt(1, 60.6, 10.0, 15.0, 8.0)]),
  rec('TRP', '2026-04-01', [rt(1, 40.0, 17.4, 18.0, 9.5)]),
] };
const mq = S.forPerson(mix, 'TRP', opts)[0];
eq('mixed routines: no band hit', mq.best, null);
eq('mixed routines: next is the lowest band for the age', mq.next.band.name, 'Developing 19/22');
eq('closest routine: most parts met first', short(mq.next), ['Total ok', 'Objective ok', 'DD ok'].map((x, i) => i === 0 ? 'Total -14.500' : x));

// Only international stream rounds; Levels never; overseas events with no division do.
const lev = { yob: 2007, gender: 'M', records: [
  rec('TRP', '2026-06-01', [rt(1, 62, 18, 18, 9.6)], { source: { kind: 'level', level: 10 } }),
  rec('TRP', '2026-07-01', [rt(1, 56.0, 15.6, 16.0, 9.5)], { source: null, event: { id: 'w', title: 'World Cup', date: '2026-07-01', overseas: true, world: true } })
] };
eq('Levels round never counts; overseas WGYM event does', S.forPerson(lev, 'TRP', opts)[0].best.check.cand.record.event.id, 'w');

// Window: 12 months back from asOf.
const old = { yob: 2007, gender: 'M', records: [rec('TRP', '2025-10-01', [rt(1, 62, 18, 18, 9.6)])] };
eq('older than 12 months: not counted', S.forPerson(old, 'TRP', opts)[0].best, null);
eq('window from', S.windowFrom('2026-12-01'), '2025-12-01');

// Interrupted routine doesn't count.
const inc = { yob: 2007, gender: 'M', records: [rec('TRP', '2026-06-01', [rt(1, 62, 18, 18, 9.6, false)])] };
eq('incomplete routine: nothing', S.forPerson(inc, 'TRP', opts)[0].next.check, null);

// Women's scores, and unknown gender flagged.
const wen = { yob: 2006, gender: 'F', records: [rec('TRP', '2026-06-01', [rt(1, 54.6, 14.5, 16.4, 9.4)])] };   // obj 40.3
const ws = S.forPerson(wen, 'TRP', opts);
eq('women: Podium Ready (podium misses total and objective)', [ws[0].best.band.name, short(ws[0].next)], ['Podium Ready', ['Total -1.100', 'Objective ok', 'DD ok']]);
eq('women: senior team A', ws.find(x => x.set.id === 'snrTeam').best.band.name, 'A');
eq('gender unknown: flagged', S.forPerson({ yob: 2006, records: wen.records }, 'TRP', opts)[0].flags, ['Gender not recorded: women\'s scores used']);

// DMT: both passes of one round, combined DD; finals rounds count too.
const dee = { yob: 2009, gender: 'F', records: [
  rec('DMT', '2026-05-15', [pass2(1, 23.6, 5.4), pass2(2, 23.5, 5.0)], { source: { kind: 'intl', div: 'J17' } }),     // 47.1 / 10.4
  rec('DMT', '2026-05-16', [pass2(1, 24.5, 6.0), pass2(2, 24.0, 6.0, false)], { phase: 'F', stage: 'Final 1', source: { kind: 'intl', div: 'J17' } })
] };
const ds = S.forPerson(dee, 'DMT', opts);
eq('DMT 18 in 2027 with a senior squad band: senior squad, senior team, junior team (no junior squad)', ds.map(x => x.set.id), ['snrSquad', 'snrTeam', 'jnrTeam']);
eq('DMT senior squad 17/18: total and DD from the same round', [ds[0].best.band.name, ds[0].best.check.cand.label], ['Senior 17/18', 'Passes 1 + 2']);
eq('DMT at 19, short of the senior 19/21 band: junior squad 18/22 hit', S.evaluate(S.setFor('jnrSquad', 'DMT'), Object.assign({}, dee, { yob: 2008 }), 'DMT', opts).best.band.name, 'Junior 18/22');
eq('DMT round with an incomplete pass: not used', ds[0].next.check.cand.record.phase, 'Q');

// Junior team TRP 13-14: two-routine total and objective, DD of the higher.
const kid = { yob: 2013, gender: 'F', records: [
  rec('TRP', '2026-05-15', [rt(1, 44.0, 4.5, 15.0, 9.2), rt(2, 45.0, 8.2, 15.2, 9.3)], { source: { kind: 'intl', div: 'Y15' } })
] };
const ks = S.forPerson(kid, 'TRP', opts);
const kt = ks.find(x => x.set.id === 'jnrTeam');
// total 89.0, obj 4.5+15+9.2 + 8.2+15.2+9.3 = 61.4, DD 8.2: B 13-14 women 88.8/55.1/9.1 -> DD short; C 85.7/53.5/8.0 -> hit
eq('junior team 13-14: two routines added', [kt.best.band.name, kt.best.check.cand.label, kt.best.check.cand.v.total, kt.best.check.cand.v.obj], ['C', 'R1 + R2', 89000, 61400]);
eq('junior team 13-14: next band B, DD short', short(kt.next), ['Total ok', 'Objective ok', 'DD -0.9']);
eq('junior squad 13/14 at 14: single routine', ks.find(x => x.set.id === 'jnrSquad').best, null);

// Tumbling junior team: double somersault note carried.
const tum = { yob: 2012, gender: 'M', records: [rec('TUM', '2026-05-15', [pass2(1, 23.6, 6.0), pass2(2, 23.5, 6.0)], { source: { kind: 'intl', div: 'JU17' } })] };
const tt = S.forPerson(tum, 'TUM', opts).find(x => x.set.id === 'jnrTeam');
eq('tumbling junior team 15-16 (born 2012): A hit, doubles in each pass to check', [tt.best.band.name, tt.best.doubles], ['A', '**']);

// Age not known: every band checked, flagged.
eq('age unknown: flagged', S.forPerson({ gender: 'M', records: sam.records }, 'TRP', opts)[0].flags, ['Age not known: every age group checked']);

// Lists: everyone who hit a band, grouped highest first; close = every part but one of the lowest band.
const near = { name: 'Near', yob: 2006, gender: 'M', records: [rec('TRP', '2026-06-01', [rt(1, 53.0, 15.2, 16.0, 9.9)])] };   // 53.0 / 41.1 / 15.2 at 21: 19/22 needs 54.5 total
const nobody = { name: 'Far', yob: 2006, gender: 'M', records: [rec('TRP', '2026-06-01', [rt(1, 40.0, 10.0, 12.0, 8.0)])] };
mix.name = 'Mix';
const lst = S.listFor([sam, near, nobody, wen, mix], 'snrSquad', 'TRP', 'M', opts);
eq('list: bands with athletes, highest first', lst.groups.map(g => g.band.name + ':' + g.rows.length), ['Developing Senior:1']);
eq('list: close (one part short of the lowest band), women left out', lst.close.map(c => c.person.name + ' ' + c.part.label), ['Near Total', 'Mix Total']);
eq('list: women', S.listFor([sam, wen], 'snrSquad', 'TRP', 'F', opts).groups.map(g => g.band.name), ['Podium Ready']);
eq('list: junior team groups carry their age group', S.listFor([kid], 'jnrTeam', 'TRP', 'F', opts).groups.map(g => g.band.name + ' ' + g.band.ages.join('-')), ['C 13-14']);
eq('setFor: DMT senior squad', S.setFor('snrSquad', 'DMT').bands[0].M, [52.0, 15.2]);

// In the Senior squad: not listed for the Junior squad (Sam, 20, hit Developing Senior).
eq('senior squad hit: junior squad left out', S.forPerson(sam, 'TRP', opts).map(x => x.set.id), ['snrSquad', 'snrTeam', 'jnrTeam']);
eq('no senior squad band: junior squad still shown', S.forPerson(near, 'TRP', opts).map(x => x.set.id), ['snrSquad', 'jnrSquad', 'snrTeam', 'jnrTeam']);
eq('junior squad list leaves out senior squad athletes', S.listFor([sam], 'jnrSquad', 'TRP', 'M', opts).groups.length, 0);

// Team entries: per age group, athletes with a band by AGC (cutoff), capped at 4 for junior teams.
const kids = [1, 2, 3, 4, 5].map(i => ({ name: 'Kid' + i, yob: 2013, gender: 'F', records: [
  rec('TRP', '2026-05-15', [rt(1, 44.0, 4.5, 15.0, 9.2), rt(2, 45.0, 8.2, 15.2, 9.3)], { source: { kind: 'intl', div: 'Y15' } })] }));
const late = { name: 'Late', yob: 2013, gender: 'F', records: [rec('TRP', '2026-11-20', [rt(1, 44.0, 4.5, 15.0, 9.2), rt(2, 45.0, 8.2, 15.2, 9.3)], { source: { kind: 'intl', div: 'Y15' } })] };
const ent = S.entriesFor(kids.concat([late]), 'jnrTeam', 'TRP', 'F', Object.assign({ cutoff: '2026-10-01' }, opts));
eq('entries: age groups in order', ent.map(g => g.key), ['17-21', '15-16', '13-14', '11-12']);
eq('entries 13-14: 5 hit by the cutoff (the November result is after it), capped at 4', [ent[2].count, ent[2].entries, ent[2].cap], [5, 4, 4]);
eq('entries: no cutoff counts everything so far', S.entriesFor(kids.concat([late]), 'jnrTeam', 'TRP', 'F', opts)[2].count, 6);
eq('agcCutoff: from the event list', S.agcCutoff([{ name: 'Australian Gymnastics Championships 2027', begin: '2027-05-10' }, { name: 'AUS National Clubs 2026', begin: '2026-09-17' }], 2027), '2027-05-10');
eq('agcCutoff: not there yet', S.agcCutoff([{ name: 'AUS National Clubs 2026', begin: '2026-09-17' }], 2027), null);
eq('bandName: junior team band carries its age group', S.bandName(S.setFor('jnrTeam', 'TRP').bands[3]), 'A (15-16)');

// Repeat hits, short labels, notes, standards text.
const twice = { yob: 2007, gender: 'M', records: [rec('TRP', '2026-05-01', [rt(1, 56.0, 15.8, 16.5, 9.2)]), rec('TRP', '2026-08-01', [rt(1, 55.6, 15.7, 16.4, 9.1)])] };
eq('hits: two routines met the band', S.forPerson(twice, 'TRP', opts)[0].best.check.hits, 2);
eq('short label: Obj', S.forPerson(twice, 'TRP', opts)[0].best.check.parts.map(p => p.short), ['Total', 'Obj', 'DD']);
eq('notes: short', S.forPerson({ records: twice.records }, 'TRP', opts)[0].notes, ['Age unknown', 'Gender not recorded']);
eq('standardText', S.standardText(S.SETS[0].bands[2], 'M'), '58.0 / 43.0 / 16.6');

// Editors' counting events: a set with a list only counts those events.
const two = { yob: 2007, gender: 'M', records: [rec('TRP', '2026-05-01', [rt(1, 56.0, 15.8, 16.5, 9.2)]), rec('TRP', '2026-08-01', [rt(1, 60.6, 17.4, 17.0, 9.6)])] };
const ids2 = two.records.map(r => r.event.id);
eq('counting events: every event without a list', S.forPerson(two, 'TRP', opts)[0].best.band.name, 'Podium');
eq('counting events: only the chosen one', S.forPerson(two, 'TRP', Object.assign({ events: { snrSquad: [ids2[0]] } }, opts))[0].best.band.name, 'Developing Senior');
eq('counting events: other sets unaffected', S.forPerson(two, 'TRP', Object.assign({ events: { snrSquad: [ids2[0]] } }, opts))[1].best.band.name, 'B');

console.log(`selection: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
