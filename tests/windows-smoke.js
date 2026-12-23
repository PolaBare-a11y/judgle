/* The Difficulty Trainer's 3D in Chrome on Windows, drawn through Direct3D (in software, so no graphics card is needed).
   Windows turns the drawing code into its own form with Microsoft's shader compiler. Something in the hair code once crashed that
   compiler, and the 3D stopped on every Windows PC while phones and Linux were fine (Dec 2026). Runs on GitHub (tests.yml). */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
let fail = 0; const check = (name, ok, detail) => { if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + detail)); };
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = 'http://127.0.0.1:' + server.address().port + '/dd.html';
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11-warp', '--ignore-gpu-blocklist'] });
  for (const simple of ['', 'simple=1&']) {
    const name = simple ? 'simpler version' : 'normal version', p = await (await browser.newContext({ viewport: { width: 500, height: 640 }, serviceWorkers: 'block' })).newPage(); p.setDefaultTimeout(90000);
    await p.addInitScript(() => { window.__stops = 0; window.__held = 0; new PerformanceObserver(l => l.getEntries().forEach(e => { window.__held = Math.max(window.__held, Math.round(e.duration)); })).observe({ type: 'longtask', buffered: true }); document.addEventListener('webglcontextlost', () => { window.__stops++; }, true); });
    try {
      await p.goto(url + '?' + simple + 'd=TRA&min=5&max=8&seed=5&ath=female'); await p.waitForFunction(() => window.__ddViewer && __ddViewer.total > 0 && __ddViewer._ready !== false);
      const load = await p.evaluate(() => { const g = __ddViewer._gl(); __ddViewer.seek(0); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); const t = Math.round(performance.now()); return new Promise(r => setTimeout(() => r({ picture: t, held: window.__held }), 100)); });
      console.log('ANGLE timing, ' + name + ': first picture after ' + load.picture + ' ms, page frozen for up to ' + load.held + ' ms');
      const gpu = await p.evaluate(() => { const g = __ddViewer._gl(), x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; });
      check(name + ': drawn through Direct3D', /Direct3D11/.test(gpu), gpu); console.log(gpu);
      const styles = await p.evaluate(() => { __ddViewer.pause(); return Object.keys(DDBody.HAIR); });
      for (const k of styles) {
        const r = await p.evaluate(async k => { const v = __ddViewer, sex = DDBody.HAIR[k].male ? 'male' : 'female', l = v.randomLook(5, sex), t = performance.now(); l.hairStyle = k; l.coach.sex = sex; l.coach.hairStyle = k; l.shorts = true;
          v.setAthlete(l); v.seek(1); const g = v._gl(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); await new Promise(z => setTimeout(z, 150));
          return { stops: window.__stops, lost: g.isContextLost(), error: g.getError(), ms: Math.round(performance.now() - t) }; }, k);
        check(name + ': ' + k + ' drawn, 3D still running (' + r.ms + ' ms)', !r.stops && !r.lost && !r.error, JSON.stringify(r)); if (r.lost) break;
      }
    } catch (e) { check(name + ': page works', false, e.message.split('\n')[0]); }
    await p.context().close().catch(() => {});
  }
  await browser.close(); server.close(); console.log(fail ? fail + ' Windows test(s) failed' : 'Windows tests passed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('SCRIPT ERROR', e.message); process.exit(1); });
