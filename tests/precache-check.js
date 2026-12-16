/* Checks every local file a page loads is listed in sw.js (so it works offline) and exists on disk.
   Run: node tests/precache-check.js */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const listed = new Set([...sw.matchAll(/'([^']+)'/g)].map(m => m[1]));
const LAZY = /^vendor\/mediapipe\/pose\/(pose_landmark_heavy\.tflite|.*\.wasm|.*\.data)$/; // cached on first use
let bad = 0;
const fail = m => { console.log('FAIL ' + m); bad++; };
for (const page of fs.readdirSync(root).filter(f => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"#?]+)(?:[?#][^"]*)?"/g)].map(m => m[1])
    .filter(r => !/^(https?:|\/\/|mailto:|data:|javascript:)/.test(r) && r !== '/');   // '/' is 404.html's <base>
  if (!listed.has(page)) fail(page + ' is not in the sw.js precache list');
  for (const r of refs) {
    const rel = r.replace(/^\//, '');
    if (!fs.existsSync(path.join(root, rel))) fail(page + ' references missing file ' + r);
    else if (!listed.has(rel) && !/\.html$/.test(rel)) fail(page + ' uses ' + rel + ' which is not in sw.js');
  }
  const ext = [...html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map(m => m[1]).filter(u => /cdn|unpkg|jsdelivr|googleapis|gstatic/.test(u));
  ext.forEach(u => fail(page + ' still loads from a CDN: ' + u));
}
for (const f of listed) {
  if (/\.(html|css|js|json|png|ico|woff2|webmanifest)$/.test(f) || f === './') {
    if (f !== './' && !fs.existsSync(path.join(root, f)) && !LAZY.test(f)) fail('sw.js lists missing file ' + f);
  }
}
// Every site script parses (a stray apostrophe in help text once broke data/help.js, and with it every page's help).
const vm = require('vm');
for (const f of listed) {
  if (!/^(js|data)\/.*\.js$/.test(f) || !fs.existsSync(path.join(root, f))) continue;
  try { new vm.Script(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }); } catch (e) { fail(f + ' does not parse: ' + e.message); }
}
for (const f of ['pose_landmark_heavy.tflite', 'pose_solution_simd_wasm_bin.wasm', 'pose_solution_packed_assets.data']) {
  if (!fs.existsSync(path.join(root, 'vendor/mediapipe/pose', f))) fail('missing vendor/mediapipe/pose/' + f);
}
console.log(bad ? bad + ' problem(s)' : 'precache check passed');
process.exit(bad ? 1 : 0);
