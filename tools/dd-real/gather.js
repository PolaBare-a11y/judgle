#!/usr/bin/env node
/* Real routines for the Difficulty Trainer: the DD of each skill in complete Australian routines.

   Run by GitHub Actions (.github/workflows/dd-real.yml), because GitHub can reach Sporttech:
     node tools/dd-real/gather.js            -> writes data/dd-real.json
     node tools/dd-real/gather.js --fixture  -> reads tests/fixtures/sporttech-event.json instead (no network)

   Events: the ones the editors chose for the Athlete Dashboard and AGC Qualification (from the proxy's shared
   decisions), Australian hosts only. Only competitions that enter DD skill by skill, and only complete routines.
   No names or clubs are kept: each routine is its discipline, level or age group, gender, round and skill DDs. */
'use strict';
const fs = require('fs'), path = require('path');
const IR = require('../../js/integrity-rules.js');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'data', 'dd-real.json');
const PROXY = 'https://sporttech-proxy.jed-spear.workers.dev';
const SPORTTECH = 'https://sporttech.io';
const PER_SKILL_OPTION = 14, J_DIFF = '5';
const SKILLS = { TRP: 10, DMT: 2, TUM: 8 };
const ROUND = { 0: 'Q', 6: 'Q', 1: 'F', 2: 'F', 3: 'F', 7: 'F', 8: 'F' };   // team rounds left out

const num = v => (typeof v === 'number' ? v : Number(v) || 0);
const get = (o, k) => (o ? (o[k] !== undefined ? o[k] : o[String(k)]) : undefined);

// One Sporttech event model -> { event, routines: [{ d, lvl, age, g, r, dd: [tenths...] }] }
function extract(m) {
  const routines = [];
  Object.values(m.Competitions || {}).forEach(c => {
    const disc = IR.DISCIPLINES[c.Discipline];
    if (!SKILLS[disc]) return;
    const who = IR.parseCompetitionName(c.Title || '') || {};
    (c.Stages || []).forEach(sid => {
      const st = get(m.Stages, sid);
      if (!st || (st.CalcOptions || []).indexOf(PER_SKILL_OPTION) < 0 || ROUND[st.Kind] === undefined) return;
      (st.Groups || []).forEach(gid => {
        const g = get(m.Groups, gid);
        ((g && g.Performances) || []).forEach(pid => {
          const p = get(m.Performances, pid);
          ((p && p.Frames) || []).forEach((fid, i) => {
            const f = get(m.Frames, fid);
            if (!f || f.SubState || !f.JudgeDeducts || !get(f.JudgeDeducts, J_DIFF)) return;
            const row = get(f.JudgeDeducts, J_DIFF), n = SKILLS[disc];
            const dd = [];
            for (let k = 0; k < n; k++) { const v = get(row, k); dd.push(typeof v === 'number' ? v : null); }
            if (dd.some(v => v === null) || !IR.isComplete(disc, f, dd)) return;
            if (disc === 'TUM' && num(f.NElements) === 5) dd.splice(0, 3);          // 5 skill pass: drop the lead-ins
            // Sporttech's total DD should match the skills (a typed total with no per-skill entry is left out)
            if (Math.abs(dd.reduce((a, b) => a + b, 0) - num(f.DifficultyT_G)) > 1) return;
            routines.push({ d: disc === 'TRP' ? 'TRA' : disc, lvl: who.level || null, age: who.age || null, sr: !!who.senior,
              g: who.gender || null, r: ROUND[st.Kind] + (ROUND[st.Kind] === 'Q' ? i + 1 : ''), dd });
          });
        });
      });
    });
  });
  const e = m.Event || {};
  return { event: { id: e.UUID || '', name: e.Title || '', begin: String(e.StartDate || '').slice(0, 10) }, routines };
}

async function getJson(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) throw new Error(url + ' -> ' + r.status);
  return r.json();
}

async function main() {
  let models;
  if (process.argv.includes('--fixture')) {
    models = [require(path.join(ROOT, 'tests', 'fixtures', 'sporttech-event.json'))];
  } else {
    const d = await getJson(PROXY + '/qualify/decisions', { headers: { Origin: 'https://www.judgle.com' } });
    const list = [].concat((d.athleteDefaults && d.athleteDefaults.events) || [], (d.defaults && d.defaults.events) || []);
    const seen = new Set(), evs = list.filter(e => e && e.id && !seen.has(e.id) && seen.add(e.id) && (!e.host || e.host !== 'Other'));
    console.log(evs.length + ' events chosen by the editors');
    models = [];
    for (const e of evs) {
      try { models.push(await getJson(SPORTTECH + '/events/' + e.id + '/ovs/api/event?' + IR.FULL_QUERY)); console.log('  read', e.name || e.id); }
      catch (err) { console.log('  skipped', e.name || e.id, err.message); }
    }
  }
  const events = [], routines = [];
  models.forEach(m => { const x = extract(m); if (x.routines.length) { events.push(Object.assign(x.event, { routines: x.routines.length })); routines.push(...x.routines); } });
  const out = { note: 'Per-skill DD (tenths) of complete routines at Australian events. Made by tools/dd-real/gather.js. No names.',
    built: new Date().toISOString().slice(0, 10), events, routines };
  if (process.argv.includes('--fixture')) { console.log(JSON.stringify({ events: out.events, routines: routines.length, first: routines[0] })); return; }
  // one routine per line: small diffs when it is rebuilt
  const body = '{\n "note": ' + JSON.stringify(out.note) + ',\n "built": ' + JSON.stringify(out.built) + ',\n "events": ' + JSON.stringify(events) +
    ',\n "routines": [\n' + routines.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n ]\n}\n';
  fs.writeFileSync(OUT, body);
  console.log('wrote ' + routines.length + ' routines from ' + events.length + ' events to data/dd-real.json');
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { extract };
