/* Tests for tests/pick-tests.js: a change gets the browser tests it needs, and nothing is ever left out by mistake. */
'use strict';
const fs = require('fs'), path = require('path'), { GROUPS, PAGE_GROUPS, pick, share } = require('./pick-tests.js');
const root = path.join(__dirname, '..'), ALL = Object.keys(GROUPS);
let ok = 0, bad = 0;
const check = (name, pass, detail) => { if (pass) ok++; else { bad++; console.log('FAIL ' + name + '  -> ' + detail); } };
const go = (...files) => pick(files.map(f => (typeof f === 'string' ? { file: f, added: [], lines: [] } : f))).join();
const is = (name, got, want) => check(name, got === want, got + ' (expected ' + want + ')');
const all = ALL.join(), version = { file: 'sw.js', added: [7], lines: ["var VERSION = 'a';", "var VERSION = 'b';"] };

is('Difficulty Trainer file: its own groups', go('js/dd-viewer.js', version, 'README.md', 'data/help.js'), 'pages,dd-write,dd,dd-links,dd-camera,dd-travel');
is('DD rules are used by the assessments and JED too', go('js/dd-rules.js'), 'pages,small,jed,dd-write,rtinput-dd,dd,dd-links,dd-camera,dd-travel,assess');
is('JED file', go('js/jed.js'), 'pages,small,jed');
is('AGC file', go('js/qualify.js'), 'pages,events');
is('shared theme: everything the pages use', ALL.filter(g => !go('css/theme.css').split(',').includes(g)).join(), '');
is('wording only', go('README.md', 'docs/dd-trainer-spec.md'), 'pages');
is('proxy worker', go('tools/sporttech-proxy/worker.js'), 'pages,alloc,events,assess');
is('offline list changed', go({ file: 'sw.js', added: [9], lines: ["  'js/new.js',"] }), 'pages,offline');
is('a file it does not know: everything', go('js/brand-new.js'), all);
is('the workflow itself: everything', go('.github/workflows/tests.yml'), all);
is('this picker: everything', go('tests/pick-tests.js'), all);
is('sample events: everything', go('tests/fixtures/sporttech-event.json'), all);

const smoke = fs.readFileSync(path.join(root, 'tests', 'browser-smoke.js'), 'utf8').split('\n');
const line = s => smoke.findIndex(l => l.includes(s)) + 1, at = n => ({ file: 'tests/browser-smoke.js', added: [n], lines: [] });
is('browser test changed inside one group', go(at(line("want('dd-travel')) {") + 3)), 'pages,dd-travel');
is('shared part of the browser tests changed: everything', go(at(5)), all);
is('end of the browser tests changed: everything', go(at(line('no page errors anywhere'))), all);

const inFile = [...new Set(smoke.join('\n').match(/^  if \(want\('[a-z-]+'\)\)/gm).map(l => l.match(/'(.*)'/)[1]))].sort().join();
is('every group in browser-smoke.js is listed, and the other way round', inFile, ALL.slice().sort().join());
const pages = fs.readdirSync(root).filter(f => /\.html$/.test(f)).map(f => f.replace('.html', '')).sort().join();
is('every page has its groups set', Object.keys(PAGE_GROUPS).sort().join(), pages);
const batches = share(ALL), longest = Math.max(...Object.values(GROUPS));   // one group can't be shared out any further
is('sharing out keeps every group, once', batches.join(' ').split(' ').sort().join(), ALL.slice().sort().join());
check('batches are even enough', batches.length >= 3 && batches.every(b => b.split(' ').reduce((a, g) => a + GROUPS[g], 0) <= longest), batches.join(' | '));

console.log(ok + ' test picker tests passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
