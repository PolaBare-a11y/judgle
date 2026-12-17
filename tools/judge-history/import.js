#!/usr/bin/env node
/* Judge History: import panel lists through Claude, without the website.
   See .claude/skills/import-judge-panels/SKILL.md for the whole process. Panel lists are confidential: keep the files and
   the plan this writes in a scratch folder, never in the repo.

   1. Read a sheet into a plan (nothing is sent):
        node tools/judge-history/import.js read rows.csv --level state [--state VIC] [--event "Name"] [--date YYYY-MM-DD] --out plan.json
      rows.csv: one row per judge per panel, headings first (Judge, State, Event, Date, Apparatus, Role, Position, Session,
      Level), comma or tab separated: the columns the website importer reads (js/judge-history-rules.js).
      AGC / National Clubs panel PDFs ("(Updated ...)" layout): pass the .pdf files and --pdfjs <path to pdfjs-dist 3.11.174
      legacy/build/pdf.js>; --date is the first day.
   2. Check it against what is stored (reads only):
        node tools/judge-history/import.js check plan.json
   3. Import it (after the owner says yes):
        node tools/judge-history/import.js go plan.json
   List the events stored (to reuse an event's exact name, so a re-import replaces it rather than adding a copy):
        node tools/judge-history/import.js list [words to find]
   Other changes (after the owner says yes), any /judges/change op as JSON:
        node tools/judge-history/import.js change '{"op":"merge","name":"Full Name","keys":["sam|VIC","sam taylor"]}'

   The import key: an editor makes it on judge-history.html (Import key for Claude). The session's network proxy adds it
   to requests for the proxy's host, so this script sends a placeholder unless JUDGES_IMPORT_KEY is set. */
'use strict';
// Behind the session's network proxy, Node's fetch only uses it with NODE_USE_ENV_PROXY=1 set at start: run again with it.
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = require('child_process').spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: Object.assign({}, process.env, { NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' }) });
  process.exit(r.status == null ? 1 : r.status);
}
const fs = require('fs');
const path = require('path');
const R = require('../../js/judge-history-rules.js');
const BASE = process.env.JUDGES_PROXY || 'https://sporttech-proxy.jed-spear.workers.dev';
const PLACEHOLDER = 'jhk_' + '0'.repeat(64);

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) out[a.slice(2)] = argv[++i]; else out._.push(a);
  }
  return out;
}
function die(msg) { console.error(msg); process.exit(1); }

async function call(p, body) {
  const r = await fetch(BASE + p, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (process.env.JUDGES_IMPORT_KEY || PLACEHOLDER) },
    body: JSON.stringify(body || {})
  });
  const t = await r.text();
  let j = {};
  try { j = JSON.parse(t); } catch (e) { die('The proxy replied ' + r.status + ' with something that is not JSON (often saving too fast: wait a few seconds and run it again).'); }
  if (!r.ok) die('The proxy replied ' + r.status + ': ' + (j.error || '') +
    (r.status === 401 ? '\nNo working import key: ask the owner to make one on the Judge History page and save it with request_credential.' : ''));
  return j;
}

// A PDF -> [[{ x, y, s }]], as the website's PDF reading expects.
async function pdfPages(file, pdfjsPath) {
  if (!pdfjsPath) die('Reading a PDF needs --pdfjs <path to pdfjs-dist@3.11.174/legacy/build/pdf.js> (npm install it in a scratch folder).');
  const lib = require(path.resolve(pdfjsPath));
  const doc = await lib.getDocument({ data: new Uint8Array(fs.readFileSync(file)), disableFontFace: true }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    pages.push(tc.items.filter(i => i.str && i.str.trim()).map(i => ({ x: i.transform[4], y: i.transform[5], s: i.str })));
  }
  return pages;
}

async function read(a) {
  const files = a._.slice(1);
  if (!files.length || !a.out) die('Usage: read <file.csv|.tsv|.pdf ...> [--level state|national|clubs] [--state VIC] [--event "Name"] [--date YYYY-MM-DD] --out plan.json');
  const byK = {}, order = [], notes = [];
  for (const f of files) {
    let p;
    if (/\.pdf$/i.test(f)) {
      p = R.readPanelPdf(await pdfPages(f, a.pdfjs), { level: a.level, date: a.date, file: path.basename(f) });
      if (p.unread.length) notes.push(path.basename(f) + ': not read: ' + p.unread.join(', '));
    } else {
      p = R.readSheet(R.parseCSV(fs.readFileSync(f, 'utf8')), { level: a.level || 'state', state: a.state || '', event: a.event || '', date: a.date || '', file: path.basename(f) });
      if (p.skipped) notes.push(path.basename(f) + ': ' + p.skipped + ' rows without a name or event skipped');
      if (p.ignored) notes.push(path.basename(f) + ': ' + p.ignored + ' rows left out (VSA recording, or Video in a judge slot)');
    }
    if (p.missing.length) notes.push(path.basename(f) + ': not found: ' + p.missing.join(', '));
    p.events.forEach(e => { if (!byK[e.k]) order.push(e.k); byK[e.k] = e; });
  }
  const events = order.map(k => byK[k]);
  fs.writeFileSync(a.out, JSON.stringify({ file: a.file || files.map(f => path.basename(f)).join(', ').slice(0, 120), events: events }));
  console.log('Read ' + events.length + ' events, ' + events.reduce((n, e) => n + e.rows.length, 0) + ' panel spots -> ' + a.out);
  events.forEach(e => {
    const odd = e.rows.filter(r => !r[2] || r[3] === 'Other').length;
    console.log('  ' + [e.n, e.lv, e.st, e.d].filter(Boolean).join(' | ') + ': ' + e.rows.length + ' spots' + (odd ? ' (' + odd + ' with no apparatus or role Other)' : ''));
  });
  notes.forEach(n => console.log('NOTE ' + n));
}

async function check(a) {
  const plan = JSON.parse(fs.readFileSync(a._[1], 'utf8'));
  const data = await call('/judges/get');
  const sum = R.importSummary({ events: plan.events, spots: plan.events.reduce((n, e) => n + e.rows.length, 0), skipped: 0 }, data);
  console.log('Stored now: ' + data.events.length + ' events. This plan: ' + sum.events + ' events (' + sum.added + ' new, ' + sum.replaced + ' replace ones already stored), ' + sum.spots + ' panel spots.');
  const before = R.build(data);
  const keys = new Set(plan.events.flatMap(e => e.rows.map(r => R.nameKey(r[0], r[1] || e.st)).filter(Boolean)));
  const after = Object.assign({}, data, { events: data.events.filter(e => !plan.events.some(p => p.k === e.k)).concat(plan.events) });
  const idx = R.build(after);
  const known = [], fresh = [];
  keys.forEach(k => (before.byKey[k] ? known : fresh).push(k));
  console.log('Names already stored: ' + known.length + '. New names: ' + fresh.length);
  fresh.sort().forEach(k => console.log('  NEW ' + R.keyLabel(k)));
  const freshIds = new Set(fresh.map(k => idx.byKey[k] && idx.byKey[k].id));
  const sugg = R.suggestions(idx, data.notSame).filter(x => freshIds.has(x.a.id) || freshIds.has(x.b.id));
  if (sugg.length) console.log('Could be the same judge (merge after import, or mark not the same):');
  sugg.forEach(x => console.log('  ' + x.a.name + ' [' + x.a.keys.join(', ') + ']  <->  ' + x.b.name + ' [' + x.b.keys.join(', ') + ']  (' + x.why + ')'));
}

async function go(a) {
  const plan = JSON.parse(fs.readFileSync(a._[1], 'utf8'));
  const d = await call('/judges/change', { op: 'import', file: a.file || plan.file || 'Claude import', events: plan.events });
  console.log('Done: ' + d.log[0].text + '. Now ' + d.events.length + ' events stored.');
}

async function list(a) {
  const data = await call('/judges/get'), q = a._.slice(1).join(' ').toLowerCase();
  data.events.filter(e => !q || (e.n + ' ' + e.st + ' ' + e.lv).toLowerCase().includes(q))
    .sort((x, y) => (y.d || '').localeCompare(x.d || ''))
    .forEach(e => console.log([e.d, e.lv, e.st, e.n].filter(Boolean).join(' | ') + ': ' + e.rows.length + ' spots'));
  console.log(data.events.length + ' events stored, ' + (data.people || []).length + ' merged judges.');
}

async function change(a) {
  let body;
  try { body = JSON.parse(a._[1]); } catch (e) { die('Give the change as JSON.'); }
  const d = await call('/judges/change', body);
  console.log('Done: ' + d.log[0].text);
}

const a = args(process.argv.slice(2));
const cmd = { read: read, check: check, go: go, list: list, change: change }[a._[0]];
if (!cmd) die('Commands: read, check, go, list, change. See the top of this file.');
cmd(a).catch(e => die(e.message));
