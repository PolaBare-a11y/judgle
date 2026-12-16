/* AGC qualification rule tests. Run: node tests/qualify-run.js */
const Q = require('../js/qualify-rules.js');
const models = require('./fixtures/qualify-events.json');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

// Year of birth / gender, whatever Sporttech calls the field
eq('yob: YearOfBirth number', Q.readYob({ YearOfBirth: 2012 }), 2012);
eq('yob: BirthDate string', Q.readYob({ BirthDate: '2011-04-02' }), 2011);
eq('yob: dateofbirth (CSV name)', Q.readYob({ dateofbirth: '14/03/2013' }), 2013);
eq('yob: DateOfBirth ISO', Q.readYob({ DateOfBirth: '2012-01-30T00:00:00' }), 2012);
eq('yob: Born text', Q.readYob({ Born: 'b. 2009' }), 2009);
eq('yob: none', Q.readYob({ GivenName: 'A', Representing: 'Club 2000' }), null);
eq('gender: Female', Q.readGender({ Gender: 'Female' }), 'F');
eq('gender: Sporttech Sex female', Q.readGender({ Sex: 'female' }), 'F');
eq('gender: Sporttech Sex empty', Q.readGender({ Sex: '' }), null);
eq('yob: Sporttech DateOfBirth', Q.readYob({ DateOfBirth: '2008-01-01T00:00:00Z', Level: 7 }), 2008);
eq('gender: number ignored', Q.readGender({ Gender: 1 }), null);

// Which competitions can give which divisions
const src = t => Q.competitionSource({ Title: t, Discipline: 0 }).source;
const can = (div, t) => Q.canQualify(Q.DIV[div], src(t));
eq('L5 event -> N5', can('N5', 'Level 5 TRP Girls'), true);
eq('L5 event -/-> N6', can('N6', 'Level 5 TRP Girls'), false);
eq('L7 event -> N5', can('N5', 'Level 7 TRP Girls'), true);
eq('L4 event -/-> N5', can('N5', 'Level 4 TRP Girls'), false);
eq('Youth event -> N7 (national is the fallback)', can('N7', 'Youth U13 Boys'), true);
eq('Levels event -/-> Youth U13', can('Y13', 'Level 7 TRP Boys'), false);
eq('Youth U13 event -> Junior U17 (age-up)', can('JU17', 'Youth U13 Boys'), true);
eq('Junior 17+ event -/-> Senior', can('SEN', 'Junior 17+ Men'), false);
eq('Senior event -> Senior', can('SEN', 'Senior TRP Men'), true);
eq('Senior event -> Junior 17+', can('J17', 'Senior TRP Men'), true);

// Age eligibility
const el = (lo, hi, d) => Q.eligibility(lo == null ? null : { lo, hi }, Q.DIV[d]);
eq('12 is N5', el(12, 12, 'N5'), 'yes');
eq('13 is not N5', el(13, 13, 'N5'), 'no');
eq('30 is N7', el(30, 30, 'N7'), 'yes');
eq('8 is nothing', el(8, 8, 'N7'), 'no');
eq('14-15 may be Y15', el(14, 15, 'Y15'), 'maybe');
eq('17+ is J17', el(17, Infinity, 'J17'), 'yes');
eq('unknown is maybe', el(null, null, 'N7'), 'maybe');

// Standards
const m = (disc, div, score, dd, g) => Q.meets(disc, div, { score, dd }, g).met;
eq('TRP N7 men 32.5/7.9', m('TRP', 'N7', 32500, 79, 'M'), true);
eq('TRP N7 men 32.499', m('TRP', 'N7', 32499, 79, 'M'), false);
eq('TRP N7 men DD 7.8', m('TRP', 'N7', 33000, 78, 'M'), false);
eq('TRP N7 women 32.0/7.2', m('TRP', 'N7', 32000, 72, 'F'), true);
eq('DMT SEN women 45.0/8.0', m('DMT', 'SEN', 45000, 80, 'F'), true);
eq('TUM Y13 35.5/3.6', m('TUM', 'Y13', 35500, 36, 'M'), true);

// Details-only event (last year's AGC): year of birth and gender, matched by unique name
{ const D = require('./fixtures/qualify-details.json');
  const dr = Q.analyse(models.concat(D), { agcYear: 2027, meta: [{ host: 'Australia' }, { host: 'QLD' }, { host: 'Australia', details: true }] });
  const dp = n => dr.rows.filter(x => x.person.name === n).map(x => [x.status, x.entry && x.entry.div.id, x.person.yob, x.person.gender, x.flags.map(f => f.code).join(',')]);
  eq('details: Hana gets her year of birth -> Youth U15', dp('Hana Guess'), [['qualified', 'Y15', 2013, 'F', 'details']]);
  eq('details: Gus gets his gender -> men\'s standard', dp('Gus Mixed'), [['none', null, 2005, 'M', 'details']]);
  eq('details: Alice year differs, GA event wins, noted', dp('Alice Ace'), [['qualified', 'Y15', 2013, 'F', 'yob-conflict']]);
  eq('details: two Ivy Twins here -> not used', dp('Ivy Twin').map(x => x[2]), [null, null]);
  eq('details: two Ola Boths there -> not used', dp('Ola Both')[0][2], 2016);
  eq('details: gender differs -> not used, noted', dp('Zoe Smith')[0][4], 'swapped,details-gender');
  const plain = Q.analyse(models, { agcYear: 2027 });
  // An event before the qualifying period counts as details only, even if marked for scores
  const early = Q.analyse(models.concat(D), { agcYear: 2027, scoresFrom: '2026-09-17', meta: [{ host: 'Australia' }, { host: 'QLD' }, { host: 'Australia' }] });
  eq('before the qualifying period: details only, whatever it is marked', [early.events.map(e => e.details + '/' + e.early).join(), early.rows.length, early.people.find(p => p.name === 'Hana Guess').yob],
    ['false/false,false/false,true/true', plain.rows.length, 2013]);
  eq('details: no scores counted', dr.rows.length, plain.rows.length);
  eq('details: no competitions in the coverage', dr.coverage.length, plain.coverage.length);
  eq('details: state from AGC (Representing is the state there)', ['Hana Guess', 'Gus Mixed', 'Alice Ace', 'Ivy Twin', 'Ola Both', 'Zoe Smith'].map(n => dr.people.find(p => p.name === n).state || null),
    ['NSW', 'VIC', 'TAS', null, null, null]);
  eq('state codes', ['qld', 'Queensland', 'W.A.', 'Sky Club', 'NT'].map(Q.stateCode), ['QLD', 'QLD', 'WA', null, 'NT']);
  eq('details: event listed as details only', dr.events.map(e => e.details), [false, false, true]);
  // A state event as the details event, against a GA qualifying event: the GA year stays
  const st = Q.analyse(models.concat(D), { agcYear: 2027, meta: [{ host: 'Australia' }, { host: 'QLD' }, { host: 'TAS', details: true }] });
  const al = st.people.find(p => p.name === 'Alice Ace');
  eq('details: state details event vs GA qualifying event -> GA year kept', [al.yob, /Using 2014 \(Gymnastics Australia event\)/.test(al.flags.map(f => f.text).join())], [2014, true]);
  // The age range from international divisions must fit
  const D2 = JSON.parse(JSON.stringify(D)); Object.values(D2[0].Athletes).filter(a => a.Surname === 'Guess').forEach(a => { a.DateOfBirth = '2009-01-01T00:00:00Z'; });
  const hg = Q.analyse(models.concat(D2), { agcYear: 2027, meta: [{}, {}, { details: true }] }).people.find(p => p.name === 'Hana Guess');
  eq('details: year that does not fit the divisions entered -> not used', [hg.yob, hg.flags.some(f => f.code === 'details-age')], [null, true]); }

// Club names entered different ways
eq('club: KG', Q.clubName('KG'), 'Kingborough Gymsports');
eq('club: kingborough gymsports (case)', Q.clubName('kingborough  GYMSPORTS'), 'Kingborough Gymsports');
eq('club: YMCA', Q.clubName('YMCA State Sport Park'), 'YMCA Gymnastics State Sport Park');
eq('club: Queenstown', Q.clubName('Queenstown Gymnastics Club'), 'United Queenstown Gymsports');
eq('club: others unchanged', Q.clubName(' Sky Club '), 'Sky Club');
{ const m2 = JSON.parse(JSON.stringify(models));
  // Ben has no year of birth at Clubs and is matched to the state record by club: enter it as KG there and Kingborough Gymsports at the state event
  Object.values(m2[0].Athletes).filter(a => a.Surname === 'Level').forEach(a => { a.Representing = 'KG'; });
  Object.values(m2[1].Athletes).filter(a => a.Surname === 'Level').forEach(a => { a.Representing = 'Kingborough Gymsports'; });
  const ben = Q.analyse(m2, { agcYear: 2027 }).people.filter(p => p.name === 'Ben Level');
  eq('club: variants still match the same athlete, one club shown', ben.map(p => [p.records.length, p.clubs]), [[2, ['Kingborough Gymsports']]]); }

// Near names
const nn = (g1, s1, g2, s2) => Q.nearNames({ given: g1, surname: s1 }, { given: g2, surname: s2 });
eq('near: one letter in given name', nn('Matthew', 'French', 'Mathew', 'French'), true);
eq('near: short given name', nn('Matt', 'French', 'Matthew', 'French'), true);
eq('near: surname typo', nn('Matthew', 'French', 'Matthew', 'Frnech'), true);
eq('near: spacing', nn('Ava', 'Mc Donald', 'Ava', 'McDonald'), true);
eq('near: swapped with a typo', nn('French', 'Mathew', 'Matthew', 'French'), true);
eq('near: different first names', nn('Ella', 'Smith', 'Mia', 'Smith'), false);
eq('near: sisters two letters apart', nn('Ella', 'Smith', 'Elsa', 'Smith'), true);
eq('near: short surname not fuzzed', nn('Ava', 'Lee', 'Ava', 'Lea'), false);
eq('nameKey ignores order', Q.nameKey('French Matthew') === Q.nameKey('Matthew French'), true);

// Event list filter
eq('AUS event', Q.isAustralianEvent('AUS National Clubs 2026'), true);
eq('state event', Q.isAustralianEvent('QLD SEQ Qualifier 1 2027'), true);
eq('SA event', Q.isAustralianEvent('SA State Championships 2027'), true);
eq('not Australian', Q.isAustralianEvent('GBR British Championships 2027'), false);
eq('word starting SA is not SA', Q.isAustralianEvent('Saarland Cup 2027'), false);
eq('host: ACT event named "2026 ACT ..."', Q.isAustralianEvent({ name: '2026 ACT State Championships', hosts: ['5effdfa6-a281-4e0a-71bd-41418a224b75'] }), true);
eq('host: GA-hosted SA trial', Q.australianHost({ name: 'SA Term 1 Interclub', hosts: ['105858c4-1527-43a8-72f9-d20fe14b4d33'] }), 'Australia');
eq('host: unknown host with AUS-looking name', Q.isAustralianEvent({ name: 'AUS Invitational', hosts: ['00000000-0000-0000-0000-000000000000'] }), false);
eq('host: no host info falls back to name', Q.isAustralianEvent({ name: 'VIC Championships' }), true);
const list = [{ name: 'AUS National Clubs 2025', begin: '2025-09-18' }, { name: 'AUS National Clubs 2026', begin: '2026-09-17' }, { name: 'NZL National Clubs 2026', begin: '2026-08-01' }];
eq('period starts at Clubs the year before', Q.qualifyingFrom(list, 2027), { date: '2026-09-17', name: 'AUS National Clubs 2026' });
eq('no Clubs found: 1 July the year before', Q.qualifyingFrom(list, 2029), { date: '2028-07-01', name: null });

// The fixture events
const r = Q.analyse(models, { agcYear: 2027 });
const row = (name, disc, club) => r.rows.find(x => x.person.name === name && x.disc === disc && (!club || x.person.clubs[0] === club));
const sum = x => x && [x.status, x.entry ? x.entry.div.id : null, x.met.map(m => m.div.id + ':' + m.elig).join(' '), x.flags.map(f => f.code).join(',')];
eq('Alice: Youth U13 2026 -> Youth U15 2027, ToF taken off', sum(row('Alice Ace', 'TRP')), ['qualified', 'Y15', 'Y15:yes Y13:no', '']);
eq('Alice: score without ToF', row('Alice Ace', 'TRP').entry.cand.score, 31500);
eq('Ben: matched across events by name + club, YOB from 2027', sum(row('Ben Level', 'TRP')), ['qualified', 'N7', 'N7:yes N6:no N5:no', '']);
eq('Ben: one person, two events', row('Ben Level', 'TRP').records.length, 2);
eq('Cara: DMT both passes added, aged up to Junior U17', sum(row('Cara Cross', 'DMT')), ['qualified', 'JU17', 'JU17:yes Y15:no Y13:no', '']);
eq('Dan: Senior uses the better routine', row('Dan Senior', 'TRP').entry.cand.label + ' ' + row('Dan Senior', 'TRP').entry.div.id, 'Routine 1 SEN');
eq('Eve: Junior 17+ event cannot give Senior (Senior standard met by score)', sum(row('Eve Jun', 'TRP')), ['qualified', 'J17', 'J17:yes JU17:no Y15:no Y13:no', '']);
eq('Finn: highest age-eligible national stream across events', sum(row('Finn Tum', 'TUM')), ['qualified', 'N7', 'N7:yes N6:yes N5:yes', '']);
eq('Gus: no gender, women\'s standard only', sum(row('Gus Mixed', 'TRP')), ['check', 'N7', 'N7:yes N6:no N5:no', 'gender']);
// Gender not known but both standards met: qualified, with a confirm-gender note
const both = JSON.parse(JSON.stringify(models));
const gusFrame = Object.values(both[0].Frames).find(f => f.MarkTTT_G === 32200 && f.DifficultyT_G === 75);
gusFrame.MarkTTT_G = 33000; gusFrame.DifficultyT_G = 80;
const gus2 = Q.analyse(both, { agcYear: 2027 }).rows.find(x => x.person.name === 'Gus Mixed');
eq('Gus: gender unknown, both standards met -> qualified, confirm gender', sum(gus2), ['qualified', 'N7', 'N7:yes N6:no N5:no', 'gender-confirm']);
eq('Hana: no YOB, age 14-15 guessed from Youth U15', sum(row('Hana Guess', 'TRP')), ['check', 'JU17', 'JU17:maybe Y15:maybe Y13:no', 'age,maybe']);
eq('Hana: international at both possible ages -> national ignored, both options listed',
  [row('Hana Guess', 'TRP').options.map(o => o.div.id + ' ' + o.ages.join()), row('Hana Guess', 'TRP').flags.find(f => f.code === 'maybe').text],
  [['JU17 15', 'Y15 14'], 'Depends on age: Junior U17 if 15, Youth U15 if 14.']);
{ // 31.5 / 7.0: Youth U15 if 14; at 15 Junior U17 isn't met, so National 6 (the highest national) -> both shown
  const m = JSON.parse(JSON.stringify(models));
  const f = Object.values(m[0].Frames).find(f => f.MarkTTT_G === 47600); f.MarkTTT_G = 46500; f.DifficultyT_G = 70;
  const h = Q.analyse(m, { agcYear: 2027 }).rows.find(x => x.person.name === 'Hana Guess');
  eq('Hana at 31.5: Youth U15 if 14, National 6 if 15 (both shown)', [h.status, h.options.map(o => o.div.id + ' ' + o.ages.join()), h.met.map(x => x.div.id).join(' ')],
    ['check', ['Y15 14', 'N6 15'], 'Y15 Y13 N6 N5']); }
eq('Ivy (North): same name flagged, age unknown', sum(row('Ivy Twin', 'DMT', 'North Club')), ['check', null, 'N5:maybe', 'same-name,age,maybe']);
eq('Ivy (South): kept separate', sum(row('Ivy Twin', 'DMT', 'South Club')), ['none', null, '', 'same-name,age']);
eq('Jo: Level 4 gives nothing', sum(row('Jo Four', 'TRP')), ['none', null, '', '']);
eq('Jo: Level 4 cannot qualify for anything (hidden on the page)', row('Jo Four', 'TRP').possible, false);
eq('Ned: Level 5 at 12 could have (shown)', row('Ned Dns', 'TRP').possible, true);
eq('Ivy (age unknown) could have (shown)', row('Ivy Twin', 'DMT', 'South Club').possible, true);
{ const m = JSON.parse(JSON.stringify(models)); Object.values(m[0].Athletes).filter(a => a.Surname === 'Dns').forEach(a => { a.DateOfBirth = '2013-01-01T00:00:00Z'; });
  eq('Level 5 at 14 cannot qualify (National 5 is 12 and under)', Q.analyse(m, { agcYear: 2027 }).rows.find(x => x.person.name === 'Ned Dns').possible, false); }
eq('Mia: TRP final counts (final 33.0/7.0 -> N6)', sum(row('Mia Final', 'TRP')), ['qualified', 'N6', 'N6:yes N5:yes', '']);
eq('Mia: entry comes from the final, linked to its round', [row('Mia Final', 'TRP').entry.cand.label, row('Mia Final', 'TRP').entry.cand.final, typeof row('Mia Final', 'TRP').entry.cand.stageId], ['Final', true, 'number']);
{ // Small event: international final (ToF taken off), Final 1 / Final 2, team final and DMT final ignored
  const fr = (mark, dd, tof) => ({ State: 3, SubState: 0, MarkTTT_G: mark, DifficultyT_G: dd, TimeTMS_G: tof || 0, NElements: 10 });
  const ev = { Event: { Title: 'Fin', StartDate: '2026-10-01' }, Athletes: { 1: { GivenName: 'Fay', Surname: 'Fin', Representing: 'C', DateOfBirth: '2013-01-01', Sex: 'female' } },
    Competitions: { 1: { ID: 1, Title: 'Youth U15 Women TRP', Discipline: 0, Stages: [1, 2, 3, 4] }, 2: { ID: 2, Title: 'Level 7 DMT Girls', Discipline: 2, Stages: [5, 6] } },
    Stages: { 1: { ID: 1, Kind: 0, Groups: [1] }, 2: { ID: 2, Kind: 8, Groups: [2] }, 3: { ID: 3, Kind: 7, Groups: [3] }, 4: { ID: 4, Kind: 5, Groups: [4] }, 5: { ID: 5, Kind: 0, Groups: [5] }, 6: { ID: 6, Kind: 3, Groups: [6] } },
    Groups: { 1: { Performances: [1] }, 2: { Performances: [2] }, 3: { Performances: [3] }, 4: { Performances: [4] }, 5: { Performances: [5] }, 6: { Performances: [6] } },
    Performances: { 1: { Athletes: [1], Frames: [1, 2] }, 2: { Athletes: [1], Frames: [3] }, 3: { Athletes: [1], Frames: [4] }, 4: { Athletes: [1], Frames: [5] }, 5: { Athletes: [1], Frames: [6, 7] }, 6: { Athletes: [1], Frames: [8] } },
    Frames: { 1: fr(25000, 0, 15000), 2: fr(45000, 60, 15000), 3: fr(47000, 66, 15500), 4: fr(46000, 64, 15000), 5: fr(60000, 90, 15000), 6: fr(20000, 20), 7: fr(20000, 20), 8: fr(45000, 70) } };
  const er = Q.analyse([ev], { agcYear: 2027 });
  const fay = er.rows.find(x => x.person.name === 'Fay Fin' && x.disc === 'TRP');
  eq('TRP finals: Final 1 and Final 2 used, team final not', fay.records[0].candidates.map(c => c.label + ' ' + c.score + '/' + c.dd), ['Routine 2 30000/60', 'Final 1 31500/66', 'Final 2 31000/64']);
  eq('TRP finals: Final 1 (31.5 less ToF, 6.6) meets Youth U15', [fay.entry && fay.entry.div.id, fay.entry && fay.entry.cand.label], ['Y15', 'Final 1']);
  const fd = er.rows.find(x => x.person.name === 'Fay Fin' && x.disc === 'DMT');
  eq('DMT finals not used', fd.records[0].candidates.map(c => c.label), ['Passes 1 + 2']); }
const una = row('Una Single', 'TRP');
eq('one routine per athlete: routine 1 used', [una.entry && una.entry.div.id, una.entry && una.entry.cand.label], ['N7', 'Routine 1 (only routine)']);
eq('one routine per athlete: noted in coverage', r.coverage.find(c => c.title === 'Level 7 TRP Girls').note, 'One routine per athlete: routine 1 used');
eq('Sporttech link: qualification round', Q.sporttechUrl('5f9f', 58, 'TUM'), 'https://sporttech.io/events/5f9f/ovs/stages/58');
eq('Sporttech link: event page for the discipline', Q.sporttechUrl('5f9f', null, 'TRP'), 'https://sporttech.io/events/5f9f/ovs/event/TRA');
eq('Sporttech link: event home', Q.sporttechUrl('5f9f'), 'https://sporttech.io/events/5f9f/ovs/');
eq('record keeps its qualification round', typeof r.records[0].comp.stageId, 'number');
eq('Ned: DNS routine 2', sum(row('Ned Dns', 'TRP')), ['none', null, '', '']);
eq('Dan: Senior met, so neither Junior 17+ nor national stream is shown', row('Dan Senior', 'TRP').met.map(m => m.div.id).join(' '), 'SEN JU17 Y15 Y13');
{ // 16 in 2026 in Junior U17 (born 2010): Junior 17+ or National 7 in 2027
  const ju = (dd1, dd2) => { const m = JSON.parse(JSON.stringify(models));
    const comp = Object.values(m[0].Competitions).find(c => c.Title === 'Youth 13/14 Girls DMT'); comp.Title = 'Junior U17 Girls DMT';
    Object.values(m[0].Athletes).filter(a => a.Surname === 'Cross').forEach(a => { a.DateOfBirth = '2010-01-01T00:00:00Z'; });
    const fr = Object.values(m[0].Frames).filter(f => f.MarkTTT_G === 22000 && (f.DifficultyT_G === 32 || f.DifficultyT_G === 30));
    fr[0].DifficultyT_G = dd1; fr[1].DifficultyT_G = dd2;
    const x = Q.analyse(m, { agcYear: 2027 }).rows.find(x => x.person.name === 'Cara Cross'); return x.entry && x.entry.div.id; };
  eq('Junior U17 at 16: 44.0 / DD 6.8 -> Junior 17+', ju(34, 34), 'J17');
  eq('Junior U17 at 16: 44.0 / DD 6.2 -> National 7 (fallback)', ju(32, 30), 'N7'); }
{ // Senior competitor who misses Senior but meets Junior 17+
  const m = JSON.parse(JSON.stringify(models));
  const f = Object.values(m[0].Frames).find(f => f.MarkTTT_G === 52000); f.MarkTTT_G = 50500; f.DifficultyT_G = 90;   // 34.0 / 9.0
  const dan = Q.analyse(m, { agcYear: 2027 }).rows.find(x => x.person.name === 'Dan Senior');
  eq('Senior event, Senior missed, Junior 17+ met -> Junior 17+', [dan.entry.div.id, dan.met.map(x => x.div.id).join(' ')], ['J17', 'J17 JU17 Y15 Y13']); }
eq('Ola: missed the international standard, so her Level 7 result gives National 7 (fallback)', sum(row('Ola Both', 'DMT')), ['qualified', 'N7', 'N7:yes N6:yes N5:yes', '']);
eq('Synchro ignored', r.rows.some(x => x.person.name === 'Kim Sync'), false);
eq('20 people (Matthew French twice, Sophie and Sophia Brown)', r.people.length, 20);
const zoe = r.rows.find(x => x.person.name === 'Zoe Smith');
eq('swapped name joined by club, YOB from the state event', [zoe && zoe.records.length, zoe && zoe.person.yob, zoe && zoe.flags.map(f => f.code).join(',')], [2, 2015, 'swapped']);
eq('swapped: Clubs routine counts (29.5 / 5.0 -> National 5)', zoe && zoe.entry && zoe.entry.div.id + ' ' + zoe.entry.record.event.year, 'N5 2026');
const sophie = r.people.find(x => x.name === 'Sophie Brown');
eq('near match flagged, not joined', sophie.flags.map(f => f.code + ':' + (f.other || '')), ['near-name:sophia brown|2014']);
const ns = Q.analyse(models, { agcYear: 2027, notSame: [['sophia brown|2014', 'sophie brown|2014'], ['ivy twin|south club', 'ivy twin|north club']] });
eq('not the same: near flags gone', ns.people.find(x => x.name === 'Sophie Brown').flags.length, 0);
eq('not the same: same-name flags gone, people still separate', ns.people.filter(x => x.name === 'Ivy Twin').map(x => x.flags.map(f => f.code).join(',')), ['age', 'age']);
eq('not the same: other pairs untouched', ns.people.filter(x => x.name === 'Matthew French').map(x => x.flags[0].code), ['same-name', 'same-name']);
eq('near match mentions same club', /same club/.test(sophie.flags[0].text), true);
eq('Matthew 2012: same-name flag', sum(r.rows.find(x => x.person.key === 'matthew french|2012')), ['qualified', 'N6', 'N6:yes N5:no', 'same-name']);

// Manual merge: keep the 2012 record's details
const mr = Q.analyse(models, { agcYear: 2027, merges: [{ key: 'matthew french|2012', others: ['matthew french|2013'] }],
  meta: [{ id: 'ncc', host: 'Australia' }, { id: 'st', host: 'QLD' }] });
const mf = mr.rows.find(x => x.person.name === 'Matthew French');
eq('merge: one person', mr.people.length, 19);
eq('merge: key year of birth kept, both events used, flag gone', [mf.person.yob, mf.records.length, mf.entry.div.id, mf.flags.length], [2012, 2, 'N7', 0]);
eq('merge: records by event date', mf.records.map(x => x.event.title), ['National Clubs Carnival 2026', 'State Championships 2027']);
eq('merge: remembered on the person', mf.person.mergedFrom.map(x => x.key), ['matthew french|2013']);
eq('merge: missing key is ignored', Q.analyse(models, { merges: [{ key: 'nobody|1', others: ['matthew french|2013'] }] }).people.length, 20);
eq('hosts per athlete', mr.people.find(x => x.name === 'Ben Level').hosts, ['Australia', 'QLD']);
eq('people sorted by name as shown', mr.people.slice(0, 4).map(x => x.name), ['Alice Ace', 'Ben Level', 'Cara Cross', 'Dan Senior']);

// Gender: each event counts once; most events win, a tie stays unknown
{
  const rec = (id, title, g, cg) => ({ event: { id, title }, athlete: { gender: g || null }, compGender: cg || null });
  const pg = recs => { const r = Q.personGender({ records: recs }); return [r.gender, r.conflict, r.tie, r.odd]; };
  eq('gender: all men\'s', pg([rec('a', 'A', null, 'M'), rec('b', 'B', 'M')]), ['M', false, false, []]);
  eq('gender: one women\'s event by mistake -> men\'s (most events)', pg([rec('a', 'A', null, 'M'), rec('a', 'A', null, 'M'), rec('b', 'B', null, 'M'), rec('c', 'Clubs', null, 'F')]), ['M', true, false, ['Clubs']]);
  eq('gender: one each -> unknown', pg([rec('a', 'A', null, 'M'), rec('b', 'B', null, 'F')]), [null, true, true, []]);
  eq('gender: athlete record beats the competition name', pg([rec('a', 'A', 'M', 'F')]), ['M', false, false, []]);
  eq('gender: none', pg([rec('a', 'A')]), [null, false, false, []]);
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
