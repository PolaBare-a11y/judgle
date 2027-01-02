#!/usr/bin/env node
/* Which number is the fairest guide to an athlete's next event? The Squad page (squad.html) uses the middle routine, as their usual score.

   Run by GitHub Actions (.github/workflows/selectors-check.yml), because GitHub can reach Sporttech:
     node tools/selectors-check/check.js          -> every World Cup and World Championships since 2022
     node tools/selectors-check/check.js --books  -> the results books only (no network)

   Senior individuals, athletes from every country. For each athlete at each event: their complete routines at these events in the year
   before (three or more), against their best complete qualification routine at that event.
   Double mini and tumbling: a round of both passes added together stands in for a routine, as qualification and GA's scores use both.
   Prints group numbers only: no athlete is named. */
'use strict';
const fs = require('fs'), path = require('path');
const A = require('../../js/athlete-rules.js'), SR = require('../../js/selection-rules.js'), R = require('../../js/analysis-rules.js'), Q = require('../../js/qualify-rules.js');

const DATA = path.join(__dirname, '..', '..', 'data', 'events');
const PROXY = 'https://sporttech-proxy.jed-spear.workers.dev';
const FROM = '2022-01-01', YEAR = 365 * 864e5, BEST = 3;
const COPIES = 1000;                // resamples for the margins: athletes are drawn, not results, as one athlete counts several times

const read = f => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
async function get(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url).catch(e => ({ ok: false, status: e.message }));
    if (r.ok) return r.json();
    if (i === 2) throw new Error(url.replace(PROXY, '') + ': ' + r.status);
    await new Promise(d => setTimeout(d, 2000 * (i + 1)));
  }
}

// -> [{ id, name, begin, book, model }], oldest first, each event once
async function load(booksOnly) {
  const books = read('index.json').map(e => ({ id: e.id, name: e.name, begin: e.begin, host: 'Other', book: true, fig: e.fig })), failed = [];
  let list = books, home = [];
  if (!booksOnly) {
    const lib = ((await get(PROXY + '/qualify/decisions')).eventLibrary || {}).events || [];
    list = books.concat(lib.filter(e => !e.book && e.host === 'Other' && !books.some(b => b.id === e.id)));
    home = lib.filter(e => !e.book && e.host && e.host !== 'Other' && e.begin >= '2021-06-01');
    const drop = A.copies(list); list = list.filter(e => !drop.includes(e.id));
  }
  const today = new Date().toISOString().slice(0, 10), out = [];
  for (const e of R.seriesEvents(list, 'intl').filter(e => e.begin >= FROM && e.begin <= today)) {
    try { out.push(Object.assign({}, e, { model: e.book ? read(e.id + '.json') : await get(PROXY + '/qualify/event/' + e.id) })); } catch (x) { failed.push(R.shortName(e) + ' (' + x.message + ')'); }
  }
  // Australian events, for our own athletes: Squad counts those as well.
  const aus = [], queue = home.slice();
  await Promise.all([1, 2, 3, 4].map(async () => { for (let e; (e = queue.shift());) { try { aus.push(Object.assign({}, e, { model: await get(PROXY + '/qualify/event/' + e.id) })); } catch (x) { failed.push(e.name + ' (' + x.message + ')'); } } }));
  return { events: out, aus, failed };
}

// Names differ between results books and Sporttech (order, capitals, accents): compare the words in them, in any order.
const nameOf = a => String((a.given || '') + ' ' + (a.surname || '') || a.name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
const DISCS = [['TRP', 'Trampoline'], ['DMT', 'Double mini'], ['TUM', 'Tumbling']];
// A double mini or tumbling round as one row: both passes added. half: twice the middle of single passes is another way to guess a round.
function roundOf(r) {
  const two = r.routines.filter(x => x.n <= 2 && x.kind !== 6), sum = k => two.reduce((s, x) => s + x[k], 0); if (!two.length || (r.phase === 'F' && two.length < 2)) return null;      // Final 1 and Final 2 are one pass each
  const total = sum('mark') / 1000, dd = sum('dd') / 10; return { ok: two.length === 2 && two.every(x => x.complete), passes: two.filter(x => x.complete).map(x => x.mark / 1000), v: { total, dd, e: total - dd } };
}
function rowsOf(events, disc) {
  const rows = []; disc = disc || 'TRP';
  events.forEach(e => A.readEvent(e.model, { id: e.id, name: e.name, host: 'Other' }).records.forEach(r => {
    const sex = r.compGender || r.athlete.gender;
    if (r.disc !== disc || r.team || !r.source || r.source.div !== 'SEN' || !sex) return;
    if (disc !== 'TRP') { const one = r.phase === 'Q' ? roundOf(r) : null; if (one) rows.push(Object.assign(one, { ev: e.id, date: e.begin, who: sex + ' ' + nameOf(r.athlete), sex, aus: /^AUS/.test(r.athlete.nation || ''), round: 'Q1' })); return; }
    r.routines.forEach(x => rows.push({ ev: e.id, date: e.begin, who: sex + ' ' + nameOf(r.athlete), sex, aus: /^AUS/.test(r.athlete.nation || ''), round: r.phase === 'F' ? 'F' : x.kind === 6 ? 'Q2' : 'Q1', ok: x.complete,
      v: { total: x.mark / 1000, tof: x.tof / 1000, dd: x.dd / 10, e: x.e / 10, hd: x.hd / 100 } }));
  }));
  return rows;
}

// What our athletes did at Australian events, as Squad counts it: complete international stream routines, every round, without the 1st routine of
// the younger age groups.
function homeRows(aus, sexOf, disc) {
  const rows = []; disc = disc || 'TRP';
  aus.forEach(e => A.readEvent(e.model, { id: e.id, name: e.name, host: e.host }).records.forEach(r => {
    const name = nameOf(r.athlete), sex = r.compGender || r.athlete.gender || sexOf(name); if (r.disc !== disc || !r.source || !SR.counts(r) || !sex) return;
    if (disc !== 'TRP') { const one = roundOf(r); if (one) rows.push(Object.assign(one, { ev: e.id, date: e.begin, who: sex + ' ' + name, sex, aus: true, round: 'home', sen: r.source.div === 'SEN' })); return; }
    r.routines.forEach(x => { if (r.phase === 'Q' && !r.senior && !r.single && x.n === 1) return; rows.push({ ev: e.id, date: e.begin, who: sex + ' ' + name, sex, aus: true, round: 'home', sen: r.source.div === 'SEN', ok: x.complete,
      v: { total: x.mark / 1000, tof: x.tof / 1000, dd: x.dd / 10, e: x.e / 10, hd: x.hd / 100 } }); });
  }));
  return rows;
}

const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
function median(a) { const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) / 2; return s.length ? (s[Math.floor(i)] + s[Math.ceil(i)]) / 2 : NaN; }
function group(list, key) { const m = new Map(); list.forEach(x => { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; }

const GUIDES = [['best', 'Best routine', t => t[0]], ['second', 'Second best', t => t[1]], ['best3', 'Best three, average', t => avg(t.slice(0, BEST))], ['best5', 'Best five, average', t => (t.length >= 5 ? avg(t.slice(0, 5)) : null)],
  ['median', 'Middle routine (usual score)', t => median(t)], ['last', 'Best at their last event', (t, l) => l]];
// One per athlete and event with enough behind it: { who, sex, aus, date, n: routines behind it, now: best complete qualification total, or null, g: { guide id: number } }
// use: which earlier routines count (everything, if left out)
// at: which rounds are the ones to guess (the first round of qualification at a World Cup or Worlds, if left out)
function pairs(rows, use, at) {
  const out = [], mine = group(rows, r => r.who);
  mine.forEach((all, who) => group(all.filter(at || (r => r.round === 'Q1')), r => r.ev).forEach(q => {
    const date = q[0].date, from = new Date(Date.parse(date) - YEAR).toISOString().slice(0, 10), before = all.filter(r => r.ok && r.date < date && r.date >= from && (!use || use(r)));
    if (before.length < BEST) return;
    const t = before.map(r => r.v.total).sort((a, b) => b - a), last = before.reduce((m, r) => (r.date > m ? r.date : m), ''), now = q.filter(r => r.ok).map(r => r.v.total), g = {};
    GUIDES.forEach(x => { g[x[0]] = x[2](t, Math.max(...before.filter(r => r.date === last).map(r => r.v.total))); });
    const passes = before.flatMap(r => r.passes || []); g.pass = passes.length ? 2 * median(passes) : null;
    out.push({ who, sex: q[0].sex, aus: q[0].aus, date, n: before.length, now: now.length ? Math.max(...now) : null, g });
  }));
  return out;
}

// Do our scores run higher at home? One athlete in one calendar year, so the same rules and about the same routines.
function homeAndAway(ours, home, parts, least) {
  parts = parts || ['total', 'e', 'dd', 'tof', 'hd']; least = least || 2;
  const key = r => r.who + r.date.slice(0, 4), away = group(ours.filter(r => r.ok), key), at = group(home.filter(r => r.ok && r.sen), key), list = [];
  away.forEach((w, k) => { const h = at.get(k); if (!h || h.length < least || w.length < least) return; const d = { who: w[0].who, sex: w[0].sex }; parts.forEach(p => { d[p] = median(h.map(r => r.v[p])) - median(w.map(r => r.v[p])); }); list.push(d); });
  return [['All', list], ['Men', list.filter(d => d.sex === 'M')], ['Women', list.filter(d => d.sex === 'F')]].filter(x => x[1].length).map(x => [x[0], ...parts.map(p => signed(median(x[1].map(d => d[p])))), x[1].filter(d => d.total > 0).length + ' of ' + x[1].length, x[1].length, new Set(x[1].map(d => d.who)).size]);
}

let seed = 7; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// How a guide did: the share who reached it next time (with a 95% margin), how far off it typically was, and which way
function score(list, id) {
  const l = list.filter(p => p.now != null && p.g[id] != null), hit = p => p.now >= p.g[id] - 1e-9; if (!l.length) return null;
  const people = [...group(l, p => p.who).values()].map(a => [a.filter(hit).length, a.length]), tries = [];
  for (let i = 0; i < COPIES; i++) { let h = 0, n = 0; for (let j = 0; j < people.length; j++) { const p = people[Math.floor(random() * people.length)]; h += p[0]; n += p[1]; } tries.push(h / n); }
  tries.sort((a, b) => a - b);
  return { n: l.length, people: people.length, reached: l.filter(hit).length / l.length, lo: tries[Math.floor(COPIES * 0.025)], hi: tries[Math.floor(COPIES * 0.975)],
    miss: median(l.map(p => Math.abs(p.now - p.g[id]))), change: median(l.map(p => p.now - p.g[id])) };
}

const pct = x => Math.round(x * 100) + '%', signed = v => (v < 0 ? '-' : '+') + Math.abs(v).toFixed(2);
function table(head, rows) { return ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|'].concat(rows.map(r => '| ' + r.join(' | ') + ' |')).join('\n'); }

function report(events, aus, failed, rows) {
  const P = pairs(rows), out = [], say = t => out.push(t);
  say('## What is a fair guide to the next event?\n\n' + events.length + ' events: ' + events.map(e => R.shortName(e) + (e.book ? '' : ' (Sporttech)')).join(', ') + '.');
  // Names that don't match across the two sources would quietly lose results: most Sporttech athletes should be in a results book too.
  const inBooks = new Set(rows.filter(r => events.find(e => e.id === r.ev).book).map(r => r.who)), online = new Set(rows.filter(r => !events.find(e => e.id === r.ev).book).map(r => r.who));
  if (online.size) say('Names: ' + [...online].filter(w => inBooks.has(w)).length + ' of the ' + online.size + ' athletes on Sporttech are in a results book too.\n\n' +
    table(['Event', 'Men', 'Women', 'Complete routines'], events.map(e => { const l = rows.filter(r => r.ev === e.id), q = l.filter(r => r.round === 'Q1'); return [R.shortName(e), ...['M', 'F'].map(x => new Set(q.filter(r => r.sex === x).map(r => r.who)).size), pct(q.filter(r => r.ok).length / q.length)]; })));
  if (failed.length) say('**Not loaded:** ' + failed.join(', '));
  let same = null;
  const sets = [['Everyone', P], ['Men', P.filter(p => p.sex === 'M')], ['Women', P.filter(p => p.sex === 'F')], ['Events since 2025', P.filter(p => p.date >= '2025-01-01')], ['Australians', P.filter(p => p.aus)]];
  if (aus.length) {
    const ours = rows.filter(r => r.aus), names = new Set(ours.map(r => r.who)), home = homeRows(aus, n => (names.has('M ' + n) ? 'M' : names.has('F ' + n) ? 'F' : null)).filter(r => names.has(r.who));
    same = homeAndAway(ours, home);
    sets.push(['Australians, counting Australian events as Squad does (' + aus.length + ' events)', pairs(ours.concat(home))], ['Australians, Australian events only', pairs(ours.concat(home), r => r.round === 'home')]);
  }
  sets.forEach(s => {
    const had = s[1].length, done = s[1].filter(p => p.now != null).length;
    say('### ' + s[0] + '\n\n' + had + ' times an athlete came to an event with three complete routines from the year before. ' + done + ' had a complete qualification routine to compare.\n\n' +
      table(['Guide', 'Reached it', '95% margin', 'Typically out by', 'Next result, usually', 'Results', 'Athletes'], GUIDES.map(g => { const x = score(s[1], g[0]); return x ? [g[1], pct(x.reached), pct(x.lo) + ' to ' + pct(x.hi), x.miss.toFixed(2), signed(x.change), x.n, x.people] : [g[1], '-', '-', '-', '-', 0, 0]; })));
  });
  // The best three of many routines are rarer highs than the best three of a few.
  const COUNTS = [['3 to 5', 3, 5], ['6 to 9', 6, 9], ['10 or more', 10, 999]], most = sets.find(s => /as Squad does/.test(s[0]));
  say('### Best three, by how many routines it was picked from\n\n' + table(['', 'Routines', 'Reached it', 'Next result, usually', 'Middle routine: reached it', 'Next result, usually', 'Results'],
    [['Everyone, World Cups and Worlds', P]].concat(most ? [['Australians, all events', most[1]]] : []).reduce((l, s) => l.concat(COUNTS.map(c => { const q = s[1].filter(p => p.n >= c[1] && p.n <= c[2]), x = score(q, 'best3'), y = score(q, 'median');
      return [s[0], c[0], ...(x ? [pct(x.reached), signed(x.change), pct(y.reached), signed(y.change), x.n] : ['-', '-', '-', '-', 0])]; })), [])));
  if (most) say('Routines in the year before, usually: everyone ' + median(P.map(p => p.n)) + ', Australians ' + median(most[1].map(p => p.n)) + ' (all events) or ' + median(P.filter(p => p.aus).map(p => p.n)) + ' (World Cups and Worlds).');
  if (same) say('### The same Australians at home and at World Cups and Worlds\n\nSenior, each calendar year on its own, two or more complete routines in each place. Their middle routine at home, less their middle routine overseas.\n\n' + table(['', 'Total', 'E', 'DD', 'ToF', 'HD', 'Higher at home', 'Athlete years', 'Athletes'], same));
  // The other things the selectors plan leans on, for events since 2025
  const since = rows.filter(r => r.date >= '2025-01-01'), fin = new Set(rows.filter(r => r.round === 'F').map(r => r.ev + r.who));
  say('### Semi-finals since 2025\n\n' + table(['', 'Missed the final', 'With an interrupted routine', 'Finalists ahead on E', 'DD', 'ToF', 'HD', 'Events'], ['M', 'F'].map(sex => {
    const semi = since.filter(r => r.sex === sex && r.round === 'Q2'), held = new Set(since.filter(r => r.sex === sex && r.round === 'F').map(r => r.ev)), out1 = semi.filter(r => held.has(r.ev) && !fin.has(r.ev + r.who)), evs = [...group(semi.filter(r => r.ok && held.has(r.ev)), r => r.ev).values()];
    const gap = k => median(evs.map(l => median(l.filter(r => fin.has(r.ev + r.who)).map(r => r.v[k])) - median(l.filter(r => !fin.has(r.ev + r.who)).map(r => r.v[k]))).filter(v => !isNaN(v)));
    return [sex === 'M' ? 'Men' : 'Women', out1.length, pct(out1.filter(r => !r.ok).length / out1.length), signed(gap('e')), signed(gap('dd')), signed(gap('tof')), signed(gap('hd')), evs.length];
  })));
  return out.join('\n\n') + '\n';
}

// Double mini and tumbling, more briefly: fewer events and fewer athletes.
function reportRounds(disc, name, events, aus) {
  const rows = rowsOf(events, disc), out = [], say = t => out.push(t), had = events.filter(e => rows.some(r => r.ev === e.id)), ours = rows.filter(r => r.aus), names = new Set(ours.map(r => r.who));
  say('## ' + name + ': both passes added\n\n' + had.length + ' events: ' + had.map(e => R.shortName(e)).join(', ') + '. Complete rounds (both passes): ' + pct(rows.filter(r => r.ok).length / rows.length) + ' of ' + rows.length + '.');
  const sets = [['Everyone, World Cups and Worlds', pairs(rows)]], guides = GUIDES.concat([['pass', 'Middle single pass, doubled']]);
  if (aus.length) {
    const home = homeRows(aus, n => (names.has('M ' + n) ? 'M' : names.has('F ' + n) ? 'F' : null), disc).filter(r => names.has(r.who)), all = ours.concat(home);
    sets.push(['Australians at their next World Cup or Worlds, counting Australian events as Squad does', pairs(all)], ['Australians at their next event of any kind', pairs(all, null, () => true)]);
    const year = new Date(Date.now() - YEAR).toISOString().slice(0, 10), last = group(all.filter(r => r.date >= year), r => r.who);
    say('Australians who have been to a World Cup or Worlds: ' + names.size + '. Rounds each in the last 12 months, usually: ' + median([...last.values()].map(l => l.length)) + ', complete ' + median([...last.values()].map(l => l.filter(r => r.ok).length)) + ' (' + last.size + ' athletes, ' + [...last.values()].filter(l => l.filter(r => r.ok).length >= BEST).length + ' with three or more complete).');
    const same = homeAndAway(ours, home, ['total', 'e', 'dd'], 1); if (same.length) say('### The same Australians at home and at World Cups and Worlds\n\nSenior, each calendar year on its own, one or more complete rounds in each place. E is after any landing penalty.\n\n' + table(['', 'Total', 'E', 'DD', 'Higher at home', 'Athlete years', 'Athletes'], same));
  }
  sets.forEach(s => say('### ' + s[0] + '\n\n' + s[1].length + ' times with three complete rounds from the year before, ' + s[1].filter(p => p.now != null).length + ' with a complete round to compare.\n\n' +
    table(['Guide', 'Reached it', '95% margin', 'Typically out by', 'Next result, usually', 'Results', 'Athletes'], guides.map(g => { const x = score(s[1], g[0]); return x ? [g[1], pct(x.reached), pct(x.lo) + ' to ' + pct(x.hi), x.miss.toFixed(2), signed(x.change), x.n, x.people] : [g[1], '-', '-', '-', '-', 0, 0]; }))));
  return out.join('\n\n') + '\n';
}

if (require.main === module) load(process.argv.includes('--books')).then(({ events, aus, failed }) => {
  const text = [report(events, aus, failed, rowsOf(events))].concat(DISCS.slice(1).map(d => reportRounds(d[0], d[1], events, aus))).join('\n'); console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  if (failed.length) process.exitCode = 1;
}).catch(e => { console.error(e.message); process.exit(1); });
module.exports = { pairs, score, rowsOf, nameOf, roundOf, GUIDES };
