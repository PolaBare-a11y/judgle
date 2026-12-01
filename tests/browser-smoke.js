/* Browser smoke tests for the whole suite (headless Chromium via Playwright).
   Run locally:  npm i --no-save playwright && npx playwright install chromium && node tests/browser-smoke.js
   Covers: every page loads without errors, footer + rules line, help sheet, themes, phone width, Position Analyser
   (shape rules, quiz, pose model), index groups, and offline reload. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]); const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
const PAGES = ['index', 'jed', 'rtinput', 'judgle', 'landings', 'qira', 'position', 'about'];
const HELP_TITLES = { index: 'Judgle', jed: 'Judge Education Designer', rtinput: 'Electronic Judging Interface', judgle: 'Judgle Video Quiz', landings: 'Landing', qira: 'Qira HD Simulator', position: 'Position Analyser' };
const results = []; const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + detail)); };
const ignorable = m => /Failed to load resource|ERR_|net::|googletagmanager|gtag/.test(m);

(async () => {
  await new Promise(r => server.listen(0, r)); const base = 'http://localhost:' + server.address().port + '/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  const errors = []; const watch = p => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !ignorable(m.text())) errors.push(m.text()); }); };

  // 1. Every page: loads, footer with rules line and links, help sheet (fresh visitor sees it once)
  for (const pg of PAGES) {
    const p = await ctx.newPage(); watch(p);
    await p.goto(base + pg + '.html'); await p.waitForTimeout(500);
    const foot = await p.textContent('.jg-footer').catch(() => '');
    if (pg !== 'about') { const txt = await p.evaluate(() => document.body.innerText); check(pg + ': uses WGYM, not the old FIG name', !/\bFIG\b/.test(txt), (txt.match(/.{0,25}\bFIG\b.{0,25}/) || [''])[0]); }
    check(pg + ': footer has rules line and About link', /Rules: .*Code of Points/.test(foot) && await p.$('.jg-footer a[href="about.html"]') !== null, foot.slice(0, 80));
    if (HELP_TITLES[pg]) {
      const t = await p.textContent('#jg-sheet-title').catch(() => '');
      check(pg + ': help sheet opens for a first-time visitor', t.includes(HELP_TITLES[pg]), t);
    }
    await p.close();
  }

  // 2. Themes cycle and persist
  { const p = await ctx.newPage(); watch(p); await p.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ index: 1 })); } catch (e) {} });
    await p.goto(base + 'index.html'); const seen = [];
    for (let i = 0; i < 3; i++) { seen.push(await p.evaluate(() => document.documentElement.getAttribute('data-theme'))); await p.click('#themeToggle'); }
    check('index: theme button cycles dark, light and mono', new Set(seen).size === 3, seen.join(','));
    const cards = await p.$$eval('.project-group', gs => gs.map(g => g.querySelector('h2').textContent + ':' + g.querySelectorAll('.project-card').length));
    check('index: groups Learn 1, Practice 4, Live 1, Create 1', cards.join(' ') === 'Learn:1 Practice:4 Live judging:1 Create:1', cards.join(' '));
    await p.close(); }

  // 3. Phone width: no sideways scrolling on any page
  { const m = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await m.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ index: 1, jed: 1, rtinput: 1, judgle: 1, landings: 1, qira: 1, position: 1 })); } catch (e) {} });
    for (const pg of PAGES) { const p = await m.newPage(); await p.goto(base + pg + '.html'); await p.waitForTimeout(400);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(pg + ': fits a 390px phone without sideways scroll', over <= 1, over + 'px over'); await p.close(); }
    await m.close(); }

  // 4. Position Analyser
  const hush = () => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ position: 1 })); } catch (e) {} };
  const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 850 } }); await ctx2.addInitScript(hush);
  const pos = await ctx2.newPage(); watch(pos); await pos.goto(base + 'position.html');
  let ms = ''; for (let i = 0; i < 60; i++) { ms = await pos.textContent('#modelStatus'); if (!/Load|Init/i.test(ms)) break; await pos.waitForTimeout(1000); }
  check('position: pose model loads from the site\'s own files', /Ready/i.test(ms), ms);
  const ran = await pos.evaluate(async () => { try { const c = document.createElement('canvas'); c.width = 320; c.height = 320; c.getContext('2d').fillRect(0, 0, 320, 320); await pose.send({ image: c }); return 'ok'; } catch (e) { return 'ERR ' + e.message; } });
  check('position: pose.send() runs the model', ran === 'ok', ran);
  await pos.click('#emptyDemoBtn'); await pos.waitForTimeout(300);
  const shapes = await pos.evaluate(() => {
    const rad = d => d * Math.PI / 180, W = poseCanvas.width, H = poseCanvas.height, out = {};
    const set = (hip, knee) => { const hx = W / 2, hy = H / 2, th = H / 4; const kx = hx + th * Math.sin(rad(hip)), ky = hy - th * Math.cos(rad(hip));
      const a = Math.atan2(ky - hy, kx - hx) + rad(180 - knee);
      joints.shoulder = { x: hx / W, y: (hy - th) / H }; joints.hip = { x: hx / W, y: hy / H }; joints.knee = { x: kx / W, y: ky / H };
      joints.ankle = { x: (kx + th * Math.cos(a)) / W, y: (ky + th * Math.sin(a)) / H }; renderScene(); return document.getElementById('shapeTitle').textContent; };
    out.straight = set(160, 175); out.pike = set(80, 175); out.tuck = set(70, 70); out.hip135 = set(134.9, 175); out.hipOver = set(135.1, 175); out.knee135 = set(80, 134.9); out.kneeOver = set(80, 135.1); return out; });
  check('position: hip 160 is Straight', shapes.straight === 'Straight Position', shapes.straight);
  check('position: hip 80, knee 175 is Pike', shapes.pike === 'Pike Position', shapes.pike);
  check('position: hip 70, knee 70 is Tuck', shapes.tuck === 'Tuck Position', shapes.tuck);
  check('position: hip 134.9 is not Straight, 135.1 is', shapes.hip135 !== 'Straight Position' && shapes.hipOver === 'Straight Position', shapes.hip135 + ' / ' + shapes.hipOver);
  check('position: knee 134.9 is Tuck, 135.1 is Pike', shapes.knee135 === 'Tuck Position' && shapes.kneeOver === 'Pike Position', shapes.knee135 + ' / ' + shapes.kneeOver);
  await pos.click('#toolbarQuizBtn'); await pos.waitForTimeout(300);
  let wrong = 0, counted = 0;
  for (let i = 0; i < 20; i++) {
    const t = await pos.evaluate(() => { const W = poseCanvas.width, H = poseCanvas.height, P = k => ({ x: joints[k].x * W, y: joints[k].y * H });
      const h = calculateAngleDegrees(P('shoulder'), P('hip'), P('knee')), k = calculateAngleDegrees(P('hip'), P('knee'), P('ankle'));
      return { h, k, shape: JudgleRules.classifyPosition(h, k) }; });
    const near = Math.abs(t.h - 135) < 0.05 || Math.abs(t.k - 135) < 0.05;
    await pos.click('#quizChoicesGroup button:has-text("' + { straight: 'Straight', pike: 'Pike', tuck: 'Tuck' }[t.shape] + '")');
    if (!near) { counted++; if (!/Correct/.test(await pos.textContent('#quizPromptText'))) wrong++; }
    await pos.click('#nextQuizBtn'); await pos.waitForTimeout(60);
  }
  check('position: quiz marks the rule-correct answer right (' + counted + ' rounds)', wrong === 0 && counted > 10, wrong + ' wrong');

  // 5. Offline: warm the cache, then reload every page with the network off
  const warm = await ctx2.newPage(); await warm.goto(base + 'index.html'); await warm.evaluate(() => navigator.serviceWorker.ready); await warm.waitForTimeout(1500);
  for (const pg of PAGES) { await warm.goto(base + pg + '.html'); await warm.waitForTimeout(250); }
  await ctx2.setOffline(true);
  for (const pg of PAGES) { const p = await ctx2.newPage(); const e = []; p.on('pageerror', x => e.push(x.message));
    try { await p.goto(base + pg + '.html', { waitUntil: 'load', timeout: 15000 }); await p.waitForTimeout(400);
      check('offline: ' + pg + ' opens', (await p.title()).length > 0 && e.length === 0, e.join('|')); } catch (x) { check('offline: ' + pg + ' opens', false, x.message); }
    await p.close(); }
  const off = await ctx2.newPage(); await off.goto(base + 'position.html'); ms = '';
  for (let i = 0; i < 60; i++) { ms = await off.textContent('#modelStatus'); if (!/Load|Init/i.test(ms)) break; await off.waitForTimeout(1000); }
  check('offline: position pose model still loads', /Ready/i.test(ms), ms);

  check('no page errors anywhere', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  const failed = results.filter(r => !r).length; console.log(failed ? failed + ' browser test(s) failed' : results.length + ' browser tests passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('SCRIPT ERROR', e.message); process.exit(1); });
