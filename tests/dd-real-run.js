/* tools/dd-real/gather.js: reads per-skill DD from a Sporttech event, complete routines only, no names.
   Run: node tests/dd-real-run.js */
const G = require('../tools/dd-real/gather.js');
const m = JSON.parse(JSON.stringify(require('./fixtures/sporttech-event.json')));
let pass = 0, fail = 0;
const check = (name, ok, d) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + name, d === undefined ? '' : JSON.stringify(d)); };

const x = G.extract(m);
check('reads routines from a per-skill DD event', x.routines.length > 0, x.routines.length);
check('every routine has the full number of skills', x.routines.every(r => r.dd.length === { TRA: 10, DMT: 2, TUM: 8 }[r.d] || (r.d === 'TUM' && r.dd.length === 5)));
const text = JSON.stringify(x.routines);
const names = Object.values(m.Athletes || {}).map(a => a.Surname || a.FamilyName || '').filter(s => s.length > 2);
check('no athlete names kept', names.every(n => text.indexOf(n) < 0), names.filter(n => text.indexOf(n) >= 0));
check('only discipline, level, age, gender, round and DDs kept', x.routines.every(r => Object.keys(r).sort().join() === 'age,d,dd,g,lvl,r,sr'), x.routines[0]);

// An interrupted routine (fewer skills) is left out; a stage without per-skill DD is left out
const fid = Object.keys(m.Frames).find(k => m.Frames[k].JudgeDeducts && m.Frames[k].JudgeDeducts['5'] && m.Frames[k].NElements >= 10);
const before = G.extract(m).routines.length;
m.Frames[fid].NElements = 6;
check('an interrupted routine is left out', G.extract(m).routines.length === before - 1);
Object.values(m.Stages).forEach(s => { s.CalcOptions = (s.CalcOptions || []).filter(o => o !== 14); });
check('a competition without per-skill DD gives nothing', G.extract(m).routines.length === 0);

console.log(pass + ' dd-real tests passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
