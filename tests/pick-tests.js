/* Chooses which browser test groups a change needs, so a change to one tool doesn't wait for every other tool's tests.
   GitHub runs it on each pull request:   node tests/pick-tests.js <base commit>   (no commit: everything, as on main)
   It prints  shards=[...]  : the groups shared out into batches that run side by side.

   How it decides: a page's own files (read from its <script> and <link> tags) need that page's groups. So a file used by
   several pages needs all of theirs. Anything it doesn't recognise runs everything. "pages" (every page opens, footer,
   help, phone width) always runs. The rules tests and the Safari tests always run in full, outside this script. */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');

// Each group in browser-smoke.js and roughly how many seconds it takes on GitHub (only used to share them out evenly).
// Measured on main, 29 Dec 2026 to 1 Jan 2027. GitHub draws the 3D without a graphics card, so the dd groups take far longer there.
const GROUPS = { pages: 33, small: 38, jed: 5, position: 8, offline: 25, alloc: 21, 'dd-write': 245, 'rtinput-dd': 59, dd: 250, 'dd-links': 175, 'dd-camera': 80, 'dd-travel': 69,
  integrity: 25, events: 19, assess: 24 };
const ALL = Object.keys(GROUPS), DD = ['dd', 'dd-links', 'dd-camera', 'dd-travel', 'dd-write'];
// Which groups open each page. "small" covers the pages with only a few checks each. "events" is every tool that shares the
// saved event list (AGC Qualification, Athlete Dashboard, Event Analysis, Selectors, Squad, Events, Judge History): each one's tests carry on from the last.
const PAGE_GROUPS = { index: ['small'], resources: ['small'], judgle: ['small'], qira: ['small'], rtinput: ['small', 'rtinput-dd'], landings: ['small'],
  jed: ['small', 'jed'], position: ['small', 'position', 'offline'], dd: DD, integrity: ['integrity'], qualify: ['events'],
  athlete: ['events'], analysis: ['events'], selectors: ['events'], squad: ['events'], events: ['events'], assess: ['assess'], 'assess-admin': ['assess'], 'judge-allocation': ['alloc'],
  'judge-history': ['events'], ddpad: ['dd-write'], about: [], '404': [] };
const BATCH_SECONDS = 200;

// Files with no page that lists them. First match wins; [] means "pages" is enough.
const OTHER = [
  [/\.md$|^\.claude\/|^docs\/|^CNAME$|^\.gitignore$|\.(png|ico)$|^site\.webmanifest$/, []],
  [/^data\/help\.js$/, []],                                             // help wording: "pages" opens every help sheet
  [/^data\/dd-real\.json$/, DD],
  [/^data\/events\//, ['events']],
  [/^vendor\/mediapipe\//, ['position', 'offline']],
  [/^tools\/sporttech-proxy\//, ['alloc', 'events', 'assess']],
  [/^tools\//, []],
  [/^tests\/((?!browser-smoke|pick-tests)[a-z-]+-(run|tests|check|smoke)|run)\.(js|py)$/, []],   // these always run
  [/^\.github\/workflows\/(?!tests\.yml)/, []],
];

function pageFiles() {                                                  // file -> the pages that load it
  const out = {};
  for (const page of Object.keys(PAGE_GROUPS)) {
    const html = fs.readFileSync(path.join(root, page + '.html'), 'utf8');
    for (const m of html.matchAll(/(?:src|href)="([^":#?]+\.(?:js|css))/g)) (out[m[1]] = out[m[1]] || []).push(page);
    out[page + '.html'] = [page];
  }
  return out;
}

// changes: [{ file, added: [line numbers in the new file], lines: [changed text] }]
function pick(changes) {
  const need = new Set(['pages']), used = pageFiles(), add = list => list.forEach(g => need.add(g));
  for (const c of changes) {
    if (c.file === 'tests/browser-smoke.js') { add(smokeGroups(c.added)); continue; }
    if (c.file === 'sw.js') {                                           // the version goes up with every change
      if (!c.lines.length || !c.lines.every(l => /^var VERSION = /.test(l))) need.add('offline');
      continue;
    }
    const other = OTHER.find(([re]) => re.test(c.file));
    if (other) add(other[1]);
    else if (used[c.file]) used[c.file].forEach(p => add(PAGE_GROUPS[p]));
    else return ALL.slice();
  }
  return ALL.filter(g => need.has(g));
}

// The groups whose own lines changed in browser-smoke.js; a change to the shared part at the top or bottom means all.
function smokeGroups(added) {
  const text = fs.readFileSync(path.join(root, 'tests', 'browser-smoke.js'), 'utf8').split('\n'), at = [];
  let now = null;
  text.forEach((l, i) => {
    const m = l.match(/^  if \(want\('([a-z-]+)'\)\)/);
    if (m) now = m[1]; else if (/^  \/\/ @every group/.test(l)) now = null;
    at[i + 1] = now;
  });
  if (!added.length || added.some(n => !at[n])) return ALL;
  return added.map(n => at[n]);
}

function share(groups) {                                                // biggest first, each into the emptiest batch
  const total = groups.reduce((a, g) => a + GROUPS[g], 0), n = Math.max(1, Math.ceil(total / BATCH_SECONDS));
  const batches = Array.from({ length: n }, () => ({ s: 0, groups: [] }));
  groups.slice().sort((a, b) => GROUPS[b] - GROUPS[a]).forEach(g => {
    const b = batches.reduce((x, y) => (y.s < x.s ? y : x)); b.s += GROUPS[g]; b.groups.push(g);
  });
  return batches.map(b => b.groups.join(' '));
}

function changesSince(base) {
  const diff = execFileSync('git', ['diff', '--no-renames', '--no-color', '--no-ext-diff', '-U0', base, 'HEAD'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 29 });
  const names = execFileSync('git', ['diff', '--no-renames', '--name-only', '-z', base, 'HEAD'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  const by = {}; names.forEach(file => { by[file] = { file, added: [], lines: [] }; });
  let c = null, inHunk = false;
  for (const l of diff.split('\n')) {
    if (l.startsWith('diff --git ')) { c = null; inHunk = false; const f = names.find(x => l === 'diff --git a/' + x + ' b/' + x); if (f) c = by[f]; continue; }
    const h = l.match(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/);
    if (h) { inHunk = true; if (c) { const n = h[2] === undefined ? 1 : +h[2]; for (let i = 0; i < Math.max(1, n); i++) c.added.push(+h[1] + i); } continue; }
    if (c && inHunk && /^[+-]/.test(l)) c.lines.push(l.slice(1));
  }
  return Object.values(by);
}

module.exports = { GROUPS, PAGE_GROUPS, pick, share, smokeGroups };

if (require.main === module) {
  const base = process.argv[2];
  let groups = ALL;
  if (base) {
    try { groups = pick(changesSince(base)); } catch (e) { console.error('Could not read the change, so running everything: ' + e.message); }
  }
  console.error('Browser test groups: ' + (groups.length === ALL.length ? 'all' : groups.join(', ')));
  console.log('shards=' + JSON.stringify(share(groups)));
}
