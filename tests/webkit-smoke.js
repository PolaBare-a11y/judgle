/* Safari check (WebKit, the engine behind Safari on iPhones and iPads), on an iPhone-sized screen.
   Many judges use iPhones, and the main browser check (browser-smoke.js) runs Chrome only. This opens each tool on
   the home page, checks it loads without script errors, that the help sheet opens, and that the Difficulty Trainer
   shows its 3D view (or its plain-words fallback if WebGL is off).
   Run locally:  npm i --no-save playwright && npx playwright install webkit && node tests/webkit-smoke.js
   CI runs it on every push. */
'use strict';
const { webkit, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.tflite': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]), f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
// the tools on the home page, and the pages around them
const PAGES = ['index', 'rtinput', 'jed', 'position', 'dd', 'qira', 'landings', 'resources', 'about', '404'];
const ignorable = m => /Failed to load resource|ERR_|net::|youtube|ytimg|googlevideo|Permissions policy/i.test(m);
const results = []; const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + detail)); };

(async () => {
  await new Promise(r => server.listen(0, r)); const base = 'http://localhost:' + server.address().port + '/';
  const browser = await webkit.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  for (const pg of PAGES) {
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !ignorable(m.text())) errors.push(m.text()); });
    await p.goto(base + pg + '.html'); await p.waitForTimeout(pg === 'dd' ? 2000 : 700);
    check('safari ' + pg + ': loads without script errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    check('safari ' + pg + ': header and footer drawn', await p.$('.jg-header') !== null && await p.$('.jg-footer') !== null, '');
    if (pg !== 'about' && pg !== '404') {
      const help = await p.$('.jg-help');
      if (help) {
        await p.evaluate(() => { const o = document.querySelector('.jg-sheet-overlay'); if (o && !o.hidden) document.querySelector('.jg-sheet-close') && document.querySelector('.jg-sheet-close').click(); });
        await help.tap(); await p.waitForTimeout(200);
        check('safari ' + pg + ': help opens from the ? button', await p.evaluate(() => { const o = document.querySelector('.jg-sheet-overlay'); return !!o && !o.hidden; }), '');
      } else check('safari ' + pg + ': has a ? help button', false, 'no .jg-help');
    }
    if (pg === 'dd') check('safari dd: 3D view or its fallback shown', await p.evaluate(() => !!document.querySelector('#viewerBox canvas, .dd-viewer-fallback')), '');
    if (pg === 'index') check('safari index: tool cards on the home page', (await p.$$('a[href$=".html"]')).length >= 5, '');
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check('safari ' + pg + ': no sideways scrolling on an iPhone', wide <= 2, wide + 'px too wide');
    await p.close();
  }
  await browser.close(); server.close();
  const failed = results.filter(x => !x).length;
  console.log(failed ? failed + ' Safari checks failed' : results.length + ' Safari checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
