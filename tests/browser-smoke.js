/* Browser smoke tests for the whole suite (headless Chromium via Playwright).
   Run locally:  npm i --no-save playwright && npx playwright install chromium && node tests/browser-smoke.js
   One tool only: add its group, e.g. node tests/browser-smoke.js dd (groups are listed in tests/pick-tests.js).
   Covers: every page loads without errors, footer + rules line, help sheet, themes, phone width, Position Analyser
   (shape rules, quiz, pose model), index groups, and offline reload. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
// Fake Sporttech for integrity.html (it uses /sporttech/... on localhost). Version 2 of the event fixes one
// routine ("Miss Under" gets its 0.5 DD penalty), so the page should refetch just that round and clear one flag.
const ST_EVENT = '/sporttech/events/11111111-2222-4333-8444-555555555555/ovs/api';
const fixture = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'sporttech-event.json'), 'utf8'));
let sporttechVersion = 1, sporttechHits = { head: 0, full: 0, light: 0, stage: 0 };
function sporttechModel() {
  const m = fixture();
  if (sporttechVersion > 1) {
    const f = Object.values(m.Frames).find(fr => m.Athletes[m.Performances[fr.PerformanceID].Athletes[0]].GivenName === 'Miss' && fr.DifficultyT_G === 26);
    f.DPenaltyT = 5; f.MarkTTT_G -= 500; m.Performances[f.PerformanceID].MarkTTT_G -= 500;
    m.Stages[m.Performances[f.PerformanceID].GroupID].LastEdit_G = '2026-12-05T11:00:00+10:00';
  }
  return m;
}
const ST_OLD = '/sporttech/events/aaaaaaaa-2222-4333-8444-555555555555/ovs/api';  // a finished event (2019)
function sporttech(req, res, u, query) {
  // The current sample events (the test event, an overseas one, a rhythmic one) are kept "on now" whatever today's date,
  // so the picker (on now, coming up or just finished) always has them. The 2019 one stays old.
  const eventList = () => {
    const list = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'sporttech-events.json'), 'utf8'));
    const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10) + 'T00:00:00Z';
    Object.values(list.event).forEach(e => { if (/^2026-12-0[34]/.test(e.begin_date)) Object.assign(e, { begin_date: day(-1), end_date: day(0) }); });
    return list;
  };
  const send = o => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (u.startsWith(ST_OLD)) {
    if (req.method === 'HEAD') { sporttechHits.oldHead = (sporttechHits.oldHead || 0) + 1; res.writeHead(200, { ETag: 'old' }); return res.end(); }
    const old = fixture(); old.Event.Title = 'Old State Champs 2019'; old.Event.EndDate = '2019-05-02T00:00:00Z'; return send(old);
  }
  const qm = u.match(/^\/sporttech\/events\/([0-9a-f-]{36})\/ovs\/api\/event$/);
  const qev = qm && ['qualify-events.json', 'athlete-events.json'].map(f => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8')))
    .reduce((a, b) => a.concat(b), []).find(e => e.Event.UUID === qm[1]);
  if (qev) { sporttechHits.qualify = (sporttechHits.qualify || 0) + 1; return send(qev); }
  if (u === '/sporttech/api/events/' && /fetch_organizations/.test(req.url)) {
    // AGC Qualification asks for hosts: the integrity list plus the two qualification fixture events.
    const list = eventList();
    const host = (id, n, b, org) => { list.event[id] = { event_id: id, en_name: n, sport: 'Trampoline', begin_date: b, end_date: b, organizations: [{ organization_id: org, participation: 'host' }] }; };
    host('aaaaaaaa-0000-4000-8000-000000002026', 'AUS National Clubs Carnival 2026', '2026-12-05T00:00:00Z', '105858c4-1527-43a8-72f9-d20fe14b4d33');
    host('bbbbbbbb-0000-4000-8000-000000002027', 'QLD State Championships 2027', '2027-03-14T00:00:00Z', '4ec42269-1454-4213-5b13-d3c1414e0def');
    // Athlete Dashboard events: QLD, Gymnastics Australia and an overseas host
    host('a1a1a1a1-0000-4000-8000-000000002025', 'QLD State Championships 2025', '2025-08-10T00:00:00Z', '4ec42269-1454-4213-5b13-d3c1414e0def');
    host('a2a2a2a2-0000-4000-8000-000000002026', 'AUS National Clubs 2026', '2026-06-20T00:00:00Z', '105858c4-1527-43a8-72f9-d20fe14b4d33');
    host('a3a3a3a3-0000-4000-8000-000000002026', 'World Cup Overseas 2026', '2026-11-20T00:00:00Z', '99999999-0000-4000-8000-0000000000ff');
    return send(list);
  }
  if (u === '/sporttech/api/events/') return send(eventList());
  if (u === ST_EVENT && req.method === 'HEAD') { sporttechHits.head++; res.writeHead(200, { ETag: 'fixture-' + sporttechVersion }); return res.end(); }
  const m = sporttechModel();
  if (u === ST_EVENT + '/event') {
    if (/fetch_group_performances/.test(query)) { sporttechHits.full++; return send(m); }
    sporttechHits.light++; return send({ Event: m.Event, Competitions: m.Competitions, Stages: m.Stages });
  }
  const sm = u.match(/\/stages\/(\d+)$/);
  if (u.startsWith(ST_EVENT + '/stages/') && sm && m.Stages[sm[1]]) {
    sporttechHits.stage++; const st = m.Stages[sm[1]], out = { Stages: { [st.ID]: st }, Groups: {}, Performances: {}, Frames: {}, Athletes: {} };
    st.Groups.forEach(g => { out.Groups[g] = m.Groups[g]; m.Groups[g].Performances.forEach(p => { const pp = m.Performances[p]; out.Performances[p] = pp;
      pp.Frames.forEach(f => { out.Frames[f] = m.Frames[f]; }); pp.Athletes.forEach(a => { out.Athletes[a] = m.Athletes[a]; }); }); });
    return send(out);
  }
  res.writeHead(404); res.end();
}
// AGC Qualification shared storage: the real worker (tools/sporttech-proxy/worker.js) with a pretend KV store,
// editor password "jump", and the qualification fixture as Sporttech. The Clubs event is made out to have finished
// (EndDate in the past) so it is kept as a saved copy; the state event stays live.
const vm = require('vm');
const qualifyKV = {};
const qualifyWorker = (() => {
  const ctx = vm.createContext({ Response, Headers, URL, JSON, Date, Math, console, crypto, Uint8Array, Intl, TextEncoder, fetch: async (u) => {
    const id = (u.match(/events\/([0-9a-f-]{36})\//) || [])[1];
    let m = ['qualify-events.json', 'qualify-details.json', 'athlete-events.json'].map(f => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8')))
      .reduce((a, b) => a.concat(b), []).find(e => e.Event.UUID === id);
    if (!m) return new Response('nope', { status: 404 });
    sporttechHits.qualify = (sporttechHits.qualify || 0) + 1;
    if (/2026$/.test(id)) m.Event.EndDate = '2020-01-01T00:00:00Z';
    return new Response(JSON.stringify(m), { status: 200 });
  } });
  vm.runInContext(fs.readFileSync(path.join(root, 'tools', 'sporttech-proxy', 'worker.js'), 'utf8').replace('export default', 'var worker ='), ctx);
  return ctx.worker;
})();
const qualifyEnv = { EDITOR_PASSWORD: 'jump', QUALIFY: { get: async k => qualifyKV[k] || null, put: async (k, v) => { qualifyKV[k] = v; }, delete: async k => { delete qualifyKV[k]; } } };
// Judge assessment storage on the same worker: admin password "tuck".
const assessKV = {};
Object.assign(qualifyEnv, { ASSESS_ADMIN_PASSWORD: 'tuck', ASSESS: { get: async k => (k in assessKV ? assessKV[k] : null), put: async (k, v) => { assessKV[k] = v; }, delete: async k => { delete assessKV[k]; },
  list: async ({ prefix }) => ({ keys: Object.keys(assessKV).filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } });
async function qualifyStore(req, res) {
  const chunks = []; for await (const c of req) chunks.push(c);
  const headers = {}; for (const [k, v] of Object.entries(req.headers)) headers[k] = v;
  headers.origin = headers.origin || 'http://localhost';
  const r = await qualifyWorker.fetch(new Request('http://proxy' + req.url.replace(/^\/sporttech/, ''), { method: req.method, headers,
    body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), qualifyEnv, {});
  const out = {}; r.headers.forEach((v, k) => { out[k] = v; });
  res.writeHead(r.status, out); res.end(Buffer.from(await r.arrayBuffer()));
}
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u.startsWith('/sporttech/qualify/') || u.startsWith('/sporttech/assess/') || u.startsWith('/sporttech/judges/') || u.startsWith('/sporttech/squad/')) return qualifyStore(req, res);
  if (u.startsWith('/sporttech/')) return sporttech(req, res, u, req.url.split('?')[1] || ''); const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
const PAGES = ['index', 'jed', 'rtinput', 'judgle', 'landings', 'qira', 'position', 'about', 'integrity', 'qualify', 'athlete', 'analysis', 'selectors', 'squad', 'resources', 'assess', 'assess-admin', 'judge-allocation', 'events', 'judge-history', 'dd', '404'];
const HELP_TITLES = { index: 'Judgle', jed: 'Judge Education Designer', rtinput: 'Electronic Judging Interface', judgle: 'Judgle Video Quiz', landings: 'Landing', qira: 'Qira HD Simulator', position: 'Position Analyser', integrity: 'Results Integrity', qualify: 'AGC Qualification', athlete: 'Athlete Dashboard', analysis: 'Event Analysis', selectors: 'Selectors', squad: 'Squad', resources: 'Resources', assess: 'Judge Assessment', 'assess-admin': 'Assessment Admin', 'judge-allocation': 'Judge Allocation', events: 'Events', 'judge-history': 'Judge History', dd: 'Difficulty Trainer' };
const results = []; const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + detail)); };
// Groups: every section below starts with want('<group>'). No names given: all of them run.
// node tests/browser-smoke.js dd jed   runs just those two. tests/pick-tests.js chooses the groups a change needs.
const { GROUPS } = require('./pick-tests.js');
const only = process.argv.slice(2), unknown = only.filter(g => !GROUPS[g]);
if (unknown.length) { console.log('No such group: ' + unknown.join(', ') + '. Groups: ' + Object.keys(GROUPS).join(', ')); process.exit(1); }
const want = g => !only.length || only.includes(g);
const ignorable = m => /Failed to load resource|ERR_|net::|googletagmanager|gtag|Permissions policy violation/.test(m);

(async () => {
  await new Promise(r => server.listen(0, r)); const base = 'http://localhost:' + server.address().port + '/';
  const browser = await chromium.launch({ args: ['--disable-smooth-scrolling'] });   // jump, don't glide: a slow computer is still scrolling when a check looks
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  const errors = []; const watch = p => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !ignorable(m.text())) errors.push(m.text()); }); };

  // 1. Every page: loads, footer with rules line and links, help sheet (fresh visitor sees it once)
  if (want('pages')) for (const pg of PAGES) {
    const p = await ctx.newPage(); watch(p);
    await p.goto(base + pg + '.html'); await p.waitForTimeout(500);
    const foot = await p.textContent('.jg-footer').catch(() => '');
    if (pg !== 'about') { const txt = await p.evaluate(() => document.body.innerText); check(pg + ': uses WGYM, not the old FIG name', !/\bFIG\b/.test(txt), (txt.match(/.{0,25}\bFIG\b.{0,25}/) || [''])[0]); }
    check(pg + ': footer has rules line and About link', /Rules: .*Code of Points/.test(foot) && await p.$('.jg-footer a[href="about.html"]') !== null, foot.slice(0, 80));
    if (HELP_TITLES[pg]) {
      const auto = await p.evaluate(() => { const o = document.querySelector('.jg-sheet-overlay'); return !!o && !o.hidden; });
      await p.click('.jg-help'); await p.waitForTimeout(150);
      const t = await p.textContent('#jg-sheet-title').catch(() => '');
      const nowOpen = await p.evaluate(() => { const o = document.querySelector('.jg-sheet-overlay'); return !!o && !o.hidden; });
      check(pg + ': help stays closed on first visit and opens from the ? button', !auto && nowOpen && t.includes(HELP_TITLES[pg]), JSON.stringify([auto, nowOpen, t]));
      const tabs = await p.evaluate(() => { const r = document.querySelector('.jg-tabs'), out = []; if (!r) return ''; r.querySelectorAll('.jg-tab').forEach(t => { t.click(); if (r.clientHeight < t.offsetHeight) out.push(t.textContent); }); return out.join(', '); });
      check(pg + ': help tabs keep their full height, however long the tab', tabs === '', tabs);
    }
    await p.close();
  }

  // 2. Themes cycle and persist
  if (want('small')) { const p = await ctx.newPage(); watch(p); await p.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ index: 1 })); } catch (e) {} });
    await p.goto(base + 'index.html'); const seen = [];
    for (let i = 0; i < 3; i++) { seen.push(await p.evaluate(() => document.documentElement.getAttribute('data-theme'))); await p.click('#themeToggle'); }
    check('index: theme button cycles dark, light and mono', new Set(seen).size === 3, seen.join(','));
    const cards = await p.$$eval('.project-group', gs => gs.map(g => g.querySelector('h2').textContent + ':' + g.querySelectorAll('.project-card').length));
    check('index: groups Live judging 1, Practice 3, Create 1, Learn 1 (Video Quiz hidden)', cards.join(' ') === 'Live judging:1 Practice:3 Create:1 Learn:1', cards.join(' '));
    // Admin tools: hidden until signed in with the editor password through the footer lock icon
    check('index: no Admin tools before signing in', await p.$('.admin-group') === null);
    check('index: footer lock icon has no visible label', await p.$eval('.jg-footer #adminBtn', b => b.textContent.trim() === '' && !!b.getAttribute('aria-label')).catch(() => false));
    await p.click('#adminBtn'); await p.fill('#adminPassword', 'wrong'); await p.click('#adminSubmit');
    await p.waitForFunction(() => document.getElementById('adminError').textContent.length > 0);
    check('index: wrong admin password is refused', /not right|wait|many/i.test(await p.textContent('#adminError')), await p.textContent('#adminError'));
    await p.fill('#adminPassword', 'jump'); await p.click('#adminSubmit'); await p.waitForSelector('.admin-group');
    const adm = await p.$$eval('.admin-group .project-card', cs => cs.map(c => c.getAttribute('href')));
    check('index: Admin tools lists the hidden pages', ['events.html', 'qualify.html', 'athlete.html', 'analysis.html', 'selectors.html', 'squad.html', 'integrity.html', 'judge-history.html', 'judge-allocation.html', 'assess-admin.html', 'assess.html', 'dd.html', 'judgle.html'].every(h => adm.indexOf(h) > -1) && adm.length === 13, adm.join(','));
    check('index: own-password admin cards show a lock', await p.$$eval('.admin-group .admin-lock', ls => ls.length) === 2);
    const cards2 = await p.$$eval('.project-group:not(.admin-group)', gs => gs.map(g => g.querySelectorAll('.project-card').length).join(','));
    check('index: other groups unchanged when signed in', cards2 === '1,3,1,1', cards2);
    await p.reload(); await p.waitForSelector('.admin-group');
    check('index: sign-in kept on reload (this tab)', true);
    await p.click('#adminBtn'); await p.click('#adminSignOut');
    check('index: sign out hides Admin tools', await p.$('.admin-group') === null);
    await p.close(); }

  // 2b. Resources page (split out of the Video Quiz)
  if (want('small')) { const p = await ctx.newPage(); watch(p);
    await p.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ index: 1, resources: 1, judgle: 1 })); } catch (e) {} });
    await p.route(/youtube|ytimg/, r => r.abort());
    await p.goto(base + 'index.html');
    check('index: Resources card opens resources.html', await p.$eval('.project-card[href="resources.html"]', () => true).catch(() => false));
    await p.goto(base + 'resources.html'); await p.waitForTimeout(300);
    const n = await p.$$eval('.rs-card', c => c.length);
    check('resources: lists every resource in data/resources.js', n === await p.evaluate(() => resourceData.length) && n > 0, String(n));
    await p.click('.rs-chip:has-text("CJP")');
    check('resources: topic chip filters and updates the address', (await p.$$eval('.rs-card', c => c.length)) === 1 && /tag=CJP/.test(p.url()), p.url());
    await p.click('.rs-chip:has-text("All")');
    const firstId = await p.evaluate(() => resourceData[0].title);
    await p.click('.rs-card:first-child .rs-watch');
    const after = await p.$$eval('.rs-card', c => [c[0].querySelector('.rs-title').textContent, c[c.length - 1].querySelector('.rs-title').textContent, c[c.length - 1].classList.contains('watched')]);
    check('resources: marking watched moves the card to the end', after[0] !== firstId && after[1] === firstId && after[2], JSON.stringify(after));
    check('resources: watched tick uses the old quiz key, so earlier ticks carry over', await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('watchedResources'))).length === 1));
    await p.check('#hideWatched');
    check('resources: Hide watched leaves the watched card out', (await p.$$eval('.rs-card', c => c.length)) === n - 1);
    await p.click('.rs-card:first-child .rs-play'); await p.waitForTimeout(100);
    check('resources: tapping a video swaps in the player', await p.$('.rs-card:first-child iframe') !== null);
    await p.goto(base + 'judgle.html?view=resources'); await p.waitForURL(/resources\.html/);
    check('quiz: old ?view=resources links redirect to resources.html', /resources\.html/.test(p.url()), p.url());
    await p.goto(base + 'judgle.html'); await p.waitForTimeout(200);
    check('quiz: header Resources button links to resources.html', await p.$('.jg-header a.jg-header-btn[href="resources.html"]') !== null && await p.$('#resourceLibrary') === null);
    await p.close(); }

  // 2c. Qira: video drawer comes from data/resources.js, audio setting is remembered
  if (want('small')) { const p = await ctx.newPage(); watch(p);
    await p.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ qira: 1 })); } catch (e) {} });
    await p.route(/youtube/, r => r.abort());
    await p.goto(base + 'qira.html'); await p.waitForTimeout(300);
    const hd = await p.evaluate(() => resourceData.filter(r => (r.tags || []).includes('HD')).map(r => r.title));
    const shown = await p.$$eval('#hdVideoGrid .video-card-title', e => e.map(x => x.textContent.replace(/^\d+\. /, '')));
    check('qira: video drawer lists the HD resources', hd.length > 0 && JSON.stringify(hd) === JSON.stringify(shown), JSON.stringify(shown));
    check('qira: drawer links to Resources (HD topic)', await p.$('.vr-more a[href="resources.html?tag=HD"]') !== null);
    await p.click('#soundToggleBtn'); await p.reload(); await p.waitForTimeout(200);
    check('qira: Audio OFF is remembered after a reload', (await p.textContent('#soundToggleBtn')).includes('OFF'));
    await p.click('#soundToggleBtn');
    check('qira: page uses the suite font, the window keeps Segoe UI', await p.evaluate(() => /^-apple-system/.test(getComputedStyle(document.body).fontFamily) && /^"Segoe UI", Tahoma/.test(getComputedStyle(document.querySelector('.qira-app')).fontFamily)));
    await p.close(); }

  // 2c-2. Qira Timing practice and Guided on a phone, with the on-screen buttons. Time is stepped by hand; a fixed "random" number makes
  // the routine known: 0.3 = 4 warm-up jumps, 10 skills, 1 out-bounce; 0.2 = it stops after 5 skills, then 2 low bounces.
  if (want('small')) { const c = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const p = await c.newPage(); watch(p); await p.route(/youtube|ytimg/, r => r.abort());
    await p.addInitScript(() => { window.__r = 0.3; Math.random = () => window.__r; });
    await p.clock.install({ time: 1000 }); await p.goto(base + 'qira.html'); await p.clock.pauseAt(5000);
    const modes = () => p.$$eval('.mode-switch button', b => b.map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')).join());
    check('qira: first visit, Guided is first and already on', await modes() === 'Guided*,Standard,Timing practice' && /signal the athlete/.test(await p.textContent('#timingCoach')), await modes());
    await p.reload(); await p.clock.runFor(100);
    check('qira: after that, Guided is last and Standard opens', await modes() === 'Standard*,Timing practice,Guided', await modes());
    const run = ms => p.clock.runFor(ms), txt = s => p.textContent(s), coach = () => txt('#timingCoach');
    const state = () => txt('#gymPhaseBadge'), rows = () => p.$$eval('#liveTableBody tr:not(.tot-row) td:nth-child(2)', t => t.filter(x => x.textContent).length);
    const spaceTop = () => p.evaluate(() => document.querySelector('.hardware-deck').getBoundingClientRect().top + scrollY);
    const tap = async (id, n = 1) => { for (let i = 0; i < n; i++) await p.tap(id); };
    const SKILL1 = 6000, END = 25000;                         // skill 1 is in the air from 5.4 s to 7.1 s

    check('qira: opens in Standard, no coaching strip', await p.getAttribute('#modeStandard', 'aria-pressed') === 'true' && await p.isHidden('#timingCoach'));
    await tap('#keySpace'); await run(20000);
    check('qira standard: warm-ups go on until Space is pressed', await state() === 'START' && /Warm-up #2\d/.test(await txt('#gymSkillLabel')), await txt('#gymSkillLabel'));
    await tap('#keySpace'); check('qira standard: Space starts skill 1 straight away', await rows() === 1 && /^1:/.test(await txt('#gymSkillLabel')));
    await run(2600); await tap('#keySpace');
    check('qira standard: Space mid-routine opens Review with the skills so far', await state() === 'REVIEW' && await txt('#revDeductionFrom') === '3');
    await tap('#btnConfirm'); check('qira standard: Confirm accepts any count', await state() === 'READY' && await p.isVisible('#prevResultBar'));

    await tap('#keySpace'); await run(3000); await tap('#keySpace'); await run(25000);
    check('qira standard: ten skills and one out-bounce, then the athlete stops', await rows() === 10 && await txt('#gymSkillLabel') === 'Finished', await txt('#gymSkillLabel'));
    await tap('#keySpace'); for (let i = 0; i < 9; i++) await tap('#keyRight');
    check('qira standard: only the out-bounce comes after skill 10', await txt('#revRoutineShifted') === '1', await txt('#revRoutineShifted')); await tap('#keyX');

    await tap('#modeTiming'); await tap('#keySpace'); const top = await spaceTop();
    await run(SKILL1); await tap('#usbButtonInline');
    check('qira timing: the skill shows out of ten, and nothing is counted until it lands', await txt('#gymSkillLabel') === 'Skill 1 of 10' && await rows() === 0);
    await run(1200); check('qira timing: skill 1 counts when it lands', await rows() === 1, await rows());
    await run(END); check('qira timing: the Space key never moves while recording', await spaceTop() === top, await spaceTop() + ' was ' + top);
    check('qira timing: one out-bounce, then finished', await rows() === 10 && await txt('#gymSkillLabel') === 'Finished: 10 of 10', await txt('#gymSkillLabel'));
    await tap('#keySpace'); const right = await coach();
    check('qira timing: on time, ten skills', await txt('#revRoutineShifted') === '0' && await txt('#revDeductionFrom') === '10' && /^Good start/.test(right), right);
    await tap('#keySpace'); check('qira timing: spot on', await state() === 'READY' && /^Spot on/.test(await coach()), await coach());

    await tap('#keySpace'); await run(SKILL1 + 3000); await tap('#keySpace'); await run(END); await tap('#keySpace');
    check('qira timing: two skills late says Left twice', /2 skills late\. Press Left twice/.test(await coach()), await coach());
    await tap('#keyLeft'); check('qira timing: coaching counts down', /Press Left once/.test(await coach()), await coach());
    await tap('#btnConfirm'); check('qira timing: Confirm keeps Review open until it is right', await state() === 'REVIEW' && /^Not quite\. Press Left once, then Up once\.$/.test(await coach()), await coach());
    await tap('#keyLeft'); await tap('#keyUp'); await tap('#btnConfirm'); check('qira timing: then it is fixed', await state() === 'READY' && /^Fixed/.test(await coach()), await coach());

    await p.evaluate(() => { window.__r = 0.2; QiraRules.LIMITS.shortChance = 0.25; });   // off for now, still tested
    await tap('#keySpace'); await run(2500); await tap('#keySpace'); await run(END); await tap('#keySpace');
    check('qira timing: early on a short routine says Down first, then Right', /2 jumps early\. Press Down 4 times first, then Right twice/.test(await coach()), await coach());
    check('qira timing: the athlete panel says where it stopped', await txt('#gymSkillLabel') === 'Stopped after 5 of 10', await txt('#gymSkillLabel'));
    await tap('#keyDown', 4); await tap('#keyRight', 2); await tap('#keySpace');
    check('qira timing: HD out of 5', /HD is out of 5/.test(await coach()), await coach());

    await tap('#keySpace'); await run(END); check('qira timing: missed the start', await state() === 'START' && /wasn't pressed/.test(await coach()), await coach());
    await tap('#keySpace', 2); check('qira timing: Review still fixes a missed start', /^You missed the start\. Press Left 6 times/.test(await coach()), await coach());
    await tap('#keyLeft', 6); await tap('#keySpace'); check('qira timing: a wrong count is caught on Confirm', /Press Up 4 times/.test(await coach()), await coach());
    await tap('#keyUp', 4); await tap('#keySpace'); check('qira timing: missed start put right', await state() === 'READY' && /^Fixed/.test(await coach()), await coach());

    // Space too soon ends the recording; the whole routine is the last one in Recovery
    await p.evaluate(() => { window.__r = 0.3; QiraRules.LIMITS.shortChance = 0; });
    await tap('#keySpace'); await run(SKILL1); await tap('#keySpace'); await run(4000); await tap('#keySpace');
    check('qira timing: Space mid-routine opens Review and says the recording stopped', await state() === 'REVIEW' && /stopped early.*backup/.test(await coach()), await coach());
    await tap('#keySpace'); check('qira timing: the part score can be confirmed, then use the backup', await state() === 'READY' && /ESC 3 times/.test(await coach()), await coach());
    await tap('#keyEsc', 3); await run(100); await tap('#recOkBtn');
    check('qira timing: the wrong routine from Recovery is spotted', /isn't your routine/.test(await coach()), await coach());
    await tap('#keyX'); await tap('#keyEsc', 3); await run(100);
    await p.evaluate(() => document.getElementById('recSliderTrack').scrollIntoView({ block: 'center' }));
    const h = await (await p.$('#recHandleLeft')).boundingBox(), t = await (await p.$('#recSliderTrack')).boundingBox();
    await p.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await p.mouse.down(); await p.mouse.move(t.x + t.width * 0.72, h.y + h.height / 2, { steps: 5 }); await p.mouse.up();
    await tap('#recOkBtn'); check('qira timing: the full routine comes back', await txt('#revDeductionFrom') === '10' && /^Routine recovered/.test(await coach()), await coach());
    await tap('#keySpace'); check('qira timing: recovered', /^Recovered\. HD is out of 10/.test(await coach()), await coach());

    // Guided: every step in order, wrong keys do nothing, and skill 1 waits near the top for Space
    const ring = () => p.$$eval('.guide-next', e => e.map(x => x.id).join()), label = () => txt('#gymSkillLabel');
    const athlete = () => p.evaluate(() => document.getElementById('gymnastStageCanvas').toDataURL()), SPACE = 'keySpace,usbButtonInline,usbButton';
    await tap('#modeGuided'); check('qira guided: starts with the signal, Space is ringed', /signal the athlete/.test(await coach()) && await ring() === SPACE, await ring());
    await tap('#keySpace'); await run(2000); check('qira guided: nothing to press in the warm-ups', await ring() === '' && /warming up/.test(await coach()), await coach());
    await tap('#keySpace'); check('qira guided: Space too early does nothing', await state() === 'START' && /^Not yet/.test(await coach()), await coach());
    await run(4500); const slow = await athlete(); await run(500);
    check('qira guided: the first skill asks for Space', /first skill\. Press Space now/.test(await coach()) && await label() === 'Skill 1 of 10' && await ring() === SPACE, await coach());
    check('qira guided: the first skill is in slow motion', slow !== await athlete()); await run(6000); const held = await athlete(); await run(20000);
    check('qira guided: the athlete waits near the top', held === await athlete() && await label() === 'Skill 1 of 10' && await state() === 'START');
    await tap('#keySpace'); await run(3000); check('qira guided: then the routine goes on', await state() === 'ROUTINE' && await rows() === 2, await rows());
    await tap('#keySpace'); check('qira guided: Space mid-routine does nothing', await state() === 'ROUTINE' && /^Not yet/.test(await coach()), await coach());
    await run(20000); check('qira guided: skill 10 has landed, stop recording', await rows() === 10 && /stop recording/.test(await coach()) && await label() === 'Finished: 10 of 10', await coach());
    await tap('#keySpace'); await tap('#keyDown'); check('qira guided: Review asks for D, and Down waits its turn', await txt('#revDeductionFrom') === '10' && await ring() === 'keyD', await ring());
    await tap('#keyX'); await tap('#keyEsc', 3); check('qira guided: X and ESC do nothing', await state() === 'REVIEW' && !(await p.$('#recoveryModal.open')));
    const seen = []; for (const k of ['#keyD', '#keyDown', '#keyUp', '#keyLeft', '#keyRight']) { await tap(k); seen.push(await txt('#revDeductionFrom') + '/' + await txt('#revRoutineShifted') + ' ' + await ring()); }
    check('qira guided: fewer, more, left, right', seen.join('|') === '10/0 keyDown|9/0 keyUp|10/0 keyLeft|10/-1 keyRight|10/0 ' + SPACE, seen.join('|'));
    await run(100); check('qira guided: the graph and the keys are on screen together', await p.evaluate(() => { const top = document.querySelector('.jg-header').getBoundingClientRect().bottom, g = document.getElementById('revDetailChartCanvas').getBoundingClientRect(), k = document.querySelector('.hardware-deck').getBoundingClientRect();
      return g.top >= top && g.height > 40 && k.bottom <= innerHeight; }));
    await tap('#btnConfirm'); check('qira guided: saved, ready to go again', await state() === 'READY' && /^Saved/.test(await coach()) && await ring() === SPACE && await p.isVisible('#prevResultBar'), await coach());
    await tap('#modeTiming'); check('qira guided: Timing practice takes over cleanly', await ring() === '' && await coach() === await p.evaluate(() => QiraRules.TEXT.ready), await coach());

    // Nothing carries on after switching back mid-routine, and the strip's longest line fits
    await tap('#keySpace'); await run(3000); await tap('#modeStandard'); await run(5000);
    check('qira: switching mode mid-routine goes back to READY', await state() === 'READY' && await p.isHidden('#timingCoach') && await txt('#gymSkillLabel') === 'Standing');
    await tap('#modeTiming');
    check('qira timing: every message fits the strip', await p.evaluate(() => { const e = document.getElementById('timingCoach');
      return Object.values(QiraRules.TEXT).concat(QiraRules.GUIDE.steps.map(s => s.text), QiraRules.GUIDE.saved, QiraRules.GUIDE.early, QiraRules.GUIDE.recording, 'You pressed 3 jumps early. Press Down 4 times first, then Right 3 times.', 'Recovered. HD is out of 10. Next time, let the athlete finish before you press Space.').every(t => { e.textContent = t; return e.scrollHeight <= e.clientHeight; }); }));
    const faint = await p.evaluate(() => { const e = document.getElementById('timingCoach'), h = document.documentElement, was = h.dataset.theme, bad = [];
      const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => { if (!/^color/.test(c)) x /= 255; else x = +x; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      for (const th of ['dark', 'light', 'mono']) for (const tone of ['', 'warn', 'good']) { h.dataset.theme = th; e.className = 'timing-coach ' + tone;
        const s = getComputedStyle(e), a = lum(s.color), b = lum(s.backgroundColor), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (r < 4.5) bad.push(th + ' ' + tone + ' ' + r.toFixed(1)); }
      h.dataset.theme = was; return bad.join(', '); });
    check('qira: the coaching bar is readable in every theme and colour', !faint, faint);
    await c.close(); }

  // 2d. Shared data-on-* actions (replaced the inline onclick / oninput attributes)
  if (want('small')) { const p = await ctx.newPage(); watch(p);
    await p.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ rtinput: 1, landings: 1, position: 1, judgle: 1, jed: 1 })); } catch (e) {} });
    await p.route(/youtube/, r => r.abort());
    for (const pg of ['jed', 'rtinput', 'landings', 'judgle', 'position', 'qira', 'dd', 'assess', 'assess-admin']) {
      await p.goto(base + pg + '.html'); await p.waitForTimeout(150);
      check(pg + ': no inline on* event attributes left', await p.evaluate(() => [...document.querySelectorAll('*')].every(el => ![...el.attributes].some(a => /^on[a-z]+$/.test(a.name)))));
    }
    await p.goto(base + 'rtinput.html'); await p.waitForTimeout(200);
    await p.click('#discTumCard');
    check('rtinput: discipline card click runs selectDiscipline (passes the element)', await p.evaluate(() => document.getElementById('discTumCard').classList.contains('selected') && !document.getElementById('discTrpCard').classList.contains('selected')));
    await p.click('#btnHeaderLog');
    const logOpen = await p.evaluate(() => { const m = document.getElementById('logModal') || document.querySelector('.log-modal'); return !!m && getComputedStyle(m).display !== 'none'; });
    check('rtinput: header Log button opens the log', logOpen);
    await p.goto(base + 'landings.html'); await p.waitForTimeout(300);
    await p.click('#disc-TRP'); await p.waitForTimeout(150);
    check('landings: discipline buttons work through data-on-click', await p.evaluate(() => document.getElementById('disc-TRP').classList.contains('bg-wgym-blue')));
    await p.goto(base + 'position.html'); await p.waitForTimeout(200);
    const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null), p.click('[data-on-click*="imageUpload"]')]);
    check('position: upload button opens the file picker ("@click")', !!chooser);
    await p.goto(base + 'judgle.html'); await p.waitForTimeout(200);
    await p.click('#historyButton'); await p.waitForTimeout(100);
    check('quiz: History button toggles the list', await p.evaluate(() => document.getElementById('hiddenVideos').style.display === 'block'));
    await p.close(); }

  // 2d-2. Go-live fixes (Dec 2026), on a phone with real touches
  if (want('small')) { const c = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const p = await c.newPage(); watch(p); const cdp = await c.newCDPSession(p);
    let dialogs = 0, answer = true; p.on('dialog', d => { dialogs++; answer ? d.accept() : d.dismiss(); });
    const touch = async pts => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: i })) });
      await p.waitForTimeout(30); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const twoFingers = async () => { await touch([[100, 400], [260, 400]]); await p.waitForTimeout(100); await touch([[100, 400], [260, 400]]); await p.waitForTimeout(400); };
    const at = () => p.evaluate(() => currentSkillIndex);
    const enter = n => p.evaluate(n => { for (let i = 0; i < n; i++) handleDeductionValue(0.2); }, n);
    const cutOff = () => p.evaluate(() => {
      const bar = document.querySelector('.jg-header-actions'), b = bar.getBoundingClientRect(), t = document.querySelector('[data-theme-toggle]').getBoundingClientRect();
      return [...document.querySelectorAll('.jg-header-title, .jg-header-actions button:not([data-theme-toggle])')].filter(e => e.offsetWidth).filter(e => {
        const r = e.getBoundingClientRect(); return r.right > t.left + 1 || (e.tagName === 'BUTTON' && (r.width < 30 || r.right > b.right + 1 || e.scrollWidth > e.clientWidth + 1));
      }).map(e => e.id || e.className);
    });
    await p.goto(base + 'rtinput.html'); await p.waitForTimeout(200);
    check('rtinput phone: Setup header fits', (await cutOff()).length === 0, JSON.stringify(await cutOff()));
    for (const m of ['grid', 'swipe', 'multitouch', 'recognizer']) {
      await p.evaluate(m => startRoutine(m), m); await p.waitForTimeout(100); await enter(3);
      check('rtinput ' + m + ': judging header fits', (await cutOff()).length === 0, JSON.stringify(await cutOff()));
      await p.tap('#btnUndo'); check('rtinput ' + m + ': Undo button takes back one entry', await at() === 2, String(await at()));
    }
    await p.evaluate(() => startRoutine('swipe')); await p.waitForTimeout(100); await enter(3); await twoFingers();
    check('rtinput swipe: two-finger double-tap undoes one and scores nothing', await at() === 2, String(await at()));
    await touch([[180, 400]]); await p.waitForTimeout(100);
    check('rtinput swipe: a one-finger tap still scores', await at() === 3, String(await at()));
    await p.evaluate(() => startRoutine('grid')); await p.waitForTimeout(100);
    check('rtinput grid: skill number shows on a phone', await p.evaluate(() => { const e = document.getElementById('skillCounter'); return e.offsetWidth > 0 && /1 \/ 10/.test(e.textContent); }));
    await enter(10); check('rtinput grid: header says Landing', await p.textContent('#skillCounter') === 'Landing');
    // Unfinished routine: offered after a reload, scores intact
    await p.reload(); await p.waitForTimeout(200);
    check('rtinput: unfinished routine offered after a reload', await p.isVisible('#resumeCard'));
    await p.tap('#resumeCard button'); await p.waitForTimeout(100);
    check('rtinput: resume goes back to the landing with every score', await p.evaluate(() => phase === 'landing' && skillDeductions.every(v => v === 0.2) && document.querySelector('#zone5 .val').textContent === '1.0'));
    await enter(1); await p.reload(); await p.waitForTimeout(200); await p.tap('#resumeCard button'); await p.waitForTimeout(100);
    check('rtinput: an unsaved Review is resumed too', await p.evaluate(() => phase === 'review') && await p.textContent('#totalDeductDisplay') === '2.2');
    check('rtinput phone: Review header fits', (await cutOff()).length === 0, JSON.stringify(await cutOff()));
    await p.evaluate(() => confirmAndNextRoutine());
    check('rtinput: saving to the log clears the unfinished copy', await p.evaluate(() => routineLogHistory.length === 1 && !localStorage.getItem('judgle_routine_draft_v1')));
    // An older unfinished routine survives a look at the log
    await enter(4); await p.reload(); await p.waitForTimeout(200);
    await p.evaluate(() => { loadLogEntryToReview(0); stepSkillValue(0, 1); resetToSetup(); });
    check('rtinput: editing a log entry keeps the unfinished routine, and is saved', await p.isVisible('#resumeCard') && await p.evaluate(() => JSON.parse(localStorage.getItem('judgle_routine_logs_v1'))[0].skillDeductions[0] === 0.3));
    await p.tap('#resumeCard button'); await p.waitForTimeout(100);
    // Reset asks first
    dialogs = 0; answer = false; await p.tap('#btnReset'); await p.waitForTimeout(100);
    check('rtinput: Reset asks, and Cancel keeps the routine', dialogs === 1 && await at() === 4);
    answer = true; await p.tap('#btnReset'); await p.waitForTimeout(100);
    check('rtinput: Reset confirmed goes to Setup with nothing left to resume', await p.isVisible('#setupScreen') && !(await p.isVisible('#resumeCard')));
    // Delete can be undone
    await p.evaluate(() => openLogModal()); await p.tap('.btn-delete-log'); await p.waitForTimeout(50);
    const gone = await p.evaluate(() => routineLogHistory.length); await p.tap('.rt-notice button');
    check('rtinput: a deleted log entry can be brought back', gone === 0 && await p.evaluate(() => routineLogHistory.length === 1 && JSON.parse(localStorage.getItem('judgle_routine_logs_v1')).length === 1));
    await p.evaluate(() => { closeLogModal(); startRoutine('grid'); }); await enter(11);
    check('rtinput: a full device says the log was not saved', await p.evaluate(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; saveCurrentReviewToLog(); Storage.prototype.setItem = real; const n = document.querySelector('.rt-notice'); return !!n && /storage is full/.test(n.textContent); }));

    await p.goto(base + 'jed.html'); await p.waitForTimeout(200);
    check('jed phone: Setup header fits, full title shown', (await cutOff()).length === 0 && await p.evaluate(() => { const h = document.querySelector('.jg-header h1'); return h.scrollWidth <= h.clientWidth + 1 && h.getBoundingClientRect().height <= 42; }), JSON.stringify(await cutOff()));

    // Landings: nothing in a shared link can run
    await p.goto(base + 'landings.html'); await p.waitForTimeout(200);
    const bad = '<img src=x onerror="window.__ran=1">';
    const links = await p.evaluate(bad => ({
      pkg: encodePayload({ title: 'T' + bad, delivery: 'GUIDED', items: [{ label: 'L' + bad, note: 'N"' + bad, bp: { d: 'DMT', f: -1, tx: 2, ty: 0, sx: 0, sy: 0, st: 'CLEAN_STICK' } }, { label: 'broken', bp: { d: bad } }] }),
      s: encodePayload({ d: 'TUM', f: -1, tx: bad, ty: 0, st: bad, sub: bad }), junk: encodePayload({ d: bad })
    }), bad);
    await p.goto(base + 'landings.html?pkg=' + links.pkg); await p.waitForTimeout(200);
    await p.evaluate(() => { selectZone('A'); selectStability(0); submitRuling(); });
    const note = await p.textContent('#rule-explanation');
    await p.evaluate(() => { nextScenario(); togglePackageModal(true); editLinkPackage(); }); await p.waitForTimeout(200);
    check('landings: code in a package link shows as text and never runs', note.includes('N"<img') && await p.evaluate(() => !window.__ran && state.activePackage.items.length === 1 && !document.querySelector('#rule-explanation img, #pkg-items-list img, #pkg-sum-list img') && document.querySelector('#pkg-items-list input').value.startsWith('N"<img')));
    await p.goto(base + 'landings.html?s=' + links.s); await p.waitForTimeout(200);
    check('landings: a pass link with bad values still opens safely', await p.evaluate(() => state.sessionMode === 'SHARED' && !window.__ran));
    await p.goto(base + 'landings.html?s=' + links.junk); await p.waitForTimeout(200);
    check('landings: a link that is not a pass opens normal practice', await p.evaluate(() => state.sessionMode === 'RANDOM'));
    const kept = await p.evaluate(() => { const miss = []; ['DMT', 'TUM', 'TRP'].forEach(d => { state.discipline = d; for (let i = 0; i < 150; i++) { generateScenario(); const a = state.scenario, b = buildScenarioFromBlueprint(cleanBlueprint(decodePayload(encodePayload(a.blueprint)))); if (a.officialTotal !== b.officialTotal || a.telemetryStr !== b.telemetryStr) miss.push(d); } }); DELIBERATE_PRESETS.forEach(q => { if (buildScenarioFromBlueprint(q.bp).officialTotal !== buildScenarioFromBlueprint(cleanBlueprint(q.bp)).officialTotal) miss.push(q.label); }); return miss; });
    // Rulings checked against Newsletter 31 and the Code (Dec 2026)
    const rul = await p.evaluate(() => {
      state.mode = 'COMBINED';
      const z = b => { state.discipline = b.d; const s = buildScenarioFromBlueprint(b); return [s.officialInitialZone, s.officialZoneChange, s.officialStability].join('/'); };
      const out = 'COMPLETELY_OUT_STABILITY', one = 'ONE_STEP_RETURN';
      const a = z({ d: 'DMT', f: -1, tx: 2.0, ty: 0.3, sx: 0, sy: 1.4, st: out });                     // A to the floor
      const b = z({ d: 'DMT', f: -1, tx: 2.0, ty: 0.3, sx: 0, sy: 1.29, st: one });                    // A, foot half over the edge (touches C too)
      const c = z({ d: 'DMT', f: -1, tx: 2.0, ty: 0.0, sx: 0, sy: 0.8, st: one });                     // A to B
      const d = z({ d: 'TUM', f: -1, tx: 2.0, ty: 0.3, sx: 0, sy: 1.4, st: out });                     // landing zone to the floor
      const e = z({ d: 'TUM', f: -1, tx: -0.4, ty: 0.7, sx: 0, sy: 0.45, st: one });                   // track to landing area
      const t = o => { state.discipline = 'TRP'; const s = buildScenarioFromBlueprint(o); return [s.officialOutbounce, s.officialStability].join('/'); };
      const f = t({ d: 'TRP', f: 1, ob: false, tx: 4.58, ty: 0, sx: 0, sy: 0, st: 'CLEAN_STICK' });    // 10th skill on the end deck
      const g = t({ d: 'TRP', f: 1, ob: true, obt: 'CLEAN_STRAIGHT', tx: 4.58, ty: 0, sx: 0, sy: 0, st: 'CLEAN_STICK' });
      const h = t({ d: 'TRP', f: 1, ob: false, tx: 3.92, ty: 0, sx: 0.56, sy: 0, st: one });           // steps onto the end deck
      let deck = 0; state.discipline = 'TRP';
      for (let i = 0; i < 3000; i++) { const s = generateTrampolineScenario(); if (s.landedOnEndDeck && !s.hasOutbounce) deck++; }
      return [a, b, c, d, e, f, g, h, deck].join(' ');
    });
    check('landings: rulings (DMT A to floor, half over, A to B; TUM zone to floor, track to area; TRP end deck)',
      rul === '0/0.2/1 0/0.2/1 0/0.2/0.1 0/0.2/1 0.4/0/0.1 0/0 0/1 0/1 0', rul);
    check('landings: a double mini exit explains the +0.2 (Newsletter 31)', await p.evaluate(() => { state.mode = 'COMBINED'; const s = tx => buildScenarioFromBlueprint({ d: 'DMT', f: -1, tx: 2, ty: tx, sx: 0, sy: 1.6 - tx, st: 'COMPLETELY_OUT_STABILITY' }); return /Newsletter 31/.test(s(0.2).why) && !/Newsletter 31/.test(s(0.2).explanation) && !/Newsletter 31/.test(s(1.24).why); }));
    const deckHand = await p.evaluate(() => { state.mode = 'COMBINED'; state.discipline = 'TRP'; const s = (tx, sx, sub) => { const r = buildScenarioFromBlueprint({ d: 'TRP', f: 1, ob: true, obt: 'BODY_SHAPE_BREAK', tx, ty: 0, sx, sy: 0, st: 'STEPS_TO_HAND_TOUCH', sub }); return [r.officialOutbounce, r.officialStability, r.officialTotal, r.handOnEndDeck].join('/') + (/hand down on the end deck/.test(r.explanation) ? ' deck' : '') + (/20\.2\.2\.3/.test(r.why) ? ' .3' : ''); }; return [s(2, 0, 'HAND_TOUCH'), s(3.95, 0, 'HAND_TOUCH'), s(3.6, 0.42, 'STEPS_INTO_HAND_TOUCH'), s(3.92, 0.42, 'STEPS_INTO_HAND_TOUCH')].join(' | '); });
    check('landings: only a hand on the end deck is 0.5, a foot there is 1.0', deckHand === '0/0.5/0.5/false | 0/0.5/0.5/true deck .3 | 0/0.5/0.5/true deck .3 | 0/1/1/false', deckHand);
    const plain = await p.evaluate(() => { const bad = []; for (const d of ['DMT', 'TUM', 'TRP']) for (const m of ['COMBINED', 'PRIMARY', 'STABILITY']) { state.discipline = d; state.mode = m; for (let i = 0; i < 300; i++) { generateScenario(); const s = state.scenario, e = document.createElement('div'); e.innerHTML = s.explanation; const t = e.textContent; if (!t.includes('Total: ' + s.officialTotal.toFixed(1) + '.') || /undefined|\{A\}|[=→•]|\dm\b|\d ?cm|Code of Points|Newsletter|[Gg]reater|distractor/.test(t) || !/Measured: /.test(s.why)) bad.push(t); } } return bad; });
    check('landings: every explanation is plain words with the right total, and the rule is behind Why?', plain.length === 0, plain[0]);
    await p.evaluate(() => { setMode('COMBINED'); setDiscipline('DMT'); selectZone('A'); selectStability(0); submitRuling(); });
    const why = () => p.evaluate(() => !document.getElementById('rule-why').classList.contains('hidden'));
    const w0 = await why(); await p.click('.lt-why'); const w1 = await why(); await p.evaluate(() => { nextScenario(); selectZone('A'); selectStability(0); submitRuling(); });
    check('landings: Why? opens the rule and closes for the next pass', !w0 && w1 && !(await why()));
    check('landings: a pass added to a package starts with a blank coach note', await p.evaluate(() => { addCurrentScenarioToPackage(); const n = state.pkgBuilder.items.pop().note; savePackageToStorage(); return n === ''; }));
    check('landings: genuine links give the same pass and ruling', kept.length === 0, kept.join());

    // Landings: learning from misses (the rules are tested in tests/landings-run.js)
    await p.goto(base + 'landings.html'); await p.evaluate(() => localStorage.removeItem('judgle_landings_history_v1')); await p.reload(); await p.waitForTimeout(200);
    const seen = (...ids) => p.evaluate(ids => ids.map(i => document.getElementById(i).getClientRects().length > 0), ids);
    // Answers the pass on screen as the panel would, except: low = stability 0.1 off, miss = never adds the +0.2
    await p.evaluate(() => { window.answer = o => { const s = state.scenario; if (s.discipline === 'TRP') { if (s.hasOutbounce) selectOutbounce(s.outbounceInfo.ded); } else { selectZone(s.zoneEval.initZone.code); if (s.officialZoneChange && !(o && o.miss)) toggleWorseZoneMove(); } selectStability(o && o.low ? (s.officialStability === 0.1 ? 0.2 : 0.1) : s.officialStability); submitRuling(); };
      window.pass = b => { state.discipline = b.d; updateDisciplineUI(); nextScenario(); state.scenario = buildScenarioFromBlueprint(b); state.selectedOutbounce = b.d === 'TRP' && !b.ob ? 0 : null; }; });
    check('landings: TRP, DMT, TUM in that order, opening on TRP, below the header', (await p.$$eval('#disc-switcher button', e => e.map(b => b.textContent.trim()))).join() === 'TRP,DMT,TUM' && await p.evaluate(() => state.discipline) === 'TRP' && (await p.$$('.jg-header #disc-switcher, .jg-header #open-pkg-btn')).length === 0);
    check('landings: nothing about results on a first visit, and no package creator', (await seen('history-card', 'open-pkg-btn')).join() === 'false,false');
    const offers = await p.evaluate(() => { const at = { d: 'DMT', f: -1, tx: 1.9, ty: 0, sx: 0.2, sy: 0 }, bed = { d: 'TRP', f: 1, ob: true, tx: 2.1, ty: 0, sx: 0.3, sy: 0 }, out = [];
      const ask = (b, o) => { pass(b); answer(o); const v = document.getElementById('video-offer'); out.push(v.getClientRects().length ? document.getElementById('video-title').textContent.slice(20) + ' ' + offeredVideo.title.split(' - ')[1] : '-'); };
      ask({ ...at, st: 'STEP_BODY_RETURN' }, { low: true }); ask({ ...at, st: 'STEP_BODY_RETURN' }); ask({ ...at, st: 'STEPS_TO_HAND_TOUCH' }, { low: true }); ask({ ...at, d: 'TUM', st: 'STEP_BODY_RETURN' }, { low: true });
      ask({ ...bed, obt: 'BODY_SHAPE_BREAK', st: 'ONE_STEP_RETURN' }, { low: true }); ask({ ...bed, obt: 'BODY_SHAPE_BREAK', st: 'STEP_BODY_RETURN' }, { low: true }); ask({ ...bed, sx: 0, obt: 'CLEAN_STRAIGHT', st: 'CLEAN_STICK' }, { low: true }); return out.join(' | '); });
    check('landings: a real video only after a wrong stability answer with a match (trampoline on the total)', offers === 'with 0.2 0.2 Deduction | - | - | - | with 0.2 0.2 Deduction | - | with no deduction No Deduction', offers);
    await p.evaluate(() => { pass({ d: 'DMT', f: -1, tx: 1.9, ty: 0, sx: 0.2, sy: 0, st: 'STEP_BODY_RETURN' }); answer({ low: true }); });
    await p.click('#video-open'); const player = await p.evaluate(() => (document.querySelector('#video-frame iframe') || {}).src || ''); await p.evaluate(() => nextScenario());
    check('landings: the video plays on the page and stops at the next pass', /youtube-nocookie\.com\/embed\/HJF5reAIkU4/.test(player) && await p.evaluate(() => !document.querySelector('#video-frame iframe')), player);
    await p.evaluate(() => { landingLog = LandingsRules.empty(); setDiscipline('DMT'); for (let i = 0; i < 12; i++) { pass({ d: 'DMT', f: -1, tx: 2, ty: 0.26, sx: i % 2 ? 0.04 : 0, sy: i % 2 ? 0.48 : 0, st: i % 2 ? 'ONE_STEP_RETURN' : 'CLEAN_STICK' }); answer({ miss: true }); } nextScenario(); });
    const lineNow = () => p.textContent('#history-line');
    check('landings: the plain line', await lineNow() === 'Zones and stability are good. You often miss the +0.2.', await lineNow());
    await p.reload(); await p.waitForTimeout(200); await p.evaluate(() => setDiscipline('DMT'));
    check('landings: results are still there after a reload, each discipline on its own', await lineNow() === 'Zones and stability are good. You often miss the +0.2.' && await p.evaluate(() => { setDiscipline('TUM'); const t = document.getElementById('history-line').textContent; setDiscipline('DMT'); return t === ''; }));
    await p.evaluate(() => setMode('PRIMARY')); await p.click('#practise-misses-btn');
    const drill = await p.evaluate(() => { let yes = 0; for (let i = 0; i < 900; i++) { generateScenario(); if (state.scenario.officialZoneChange) yes++; }
      return { mode: state.sessionMode + ' ' + state.mode, title: document.getElementById('session-title').textContent, share: yes / 900 }; });
    check('landings: Practise my misses gives mostly the missed kind, not only that', drill.mode === 'MISSES COMBINED' && drill.title === 'Extra practice on the +0.2' && Math.abs(drill.share - 2 / 3) < 0.07 && !(await seen('history-card'))[0], JSON.stringify(drill));
    const done = await p.evaluate(() => { let n = 0; const right = () => { const s = state.scenario; selectZone(s.zoneEval.initZone.code); if (s.officialZoneChange) toggleWorseZoneMove(); selectStability(s.officialStability); submitRuling(); nextScenario(); };
      while (state.sessionMode === 'MISSES' && n++ < 200) right(); return [state.sessionMode, state.mode, document.getElementById('session-banner').classList.contains('hidden'), document.getElementById('history-line').textContent].join(); });
    check('landings: three right in a row ends it, back in the mode it started from', done === 'RANDOM,PRIMARY,true,Zones and stability are good.', done);
    await p.evaluate(() => { setMode('COMBINED'); const s = state.scenario; selectZone(s.zoneEval.initZone.code === 'A' ? 'B' : 'A'); selectStability(s.officialStability); submitRuling(); });
    await p.click('#history-card .jg-info'); answer = false; dialogs = 0; await p.click('.lt-history-clear'); const keptLog = (await seen('history-card'))[0];
    answer = true; await p.click('.lt-history-clear');
    check('landings: Clear my history asks first, then clears', dialogs === 2 && keptLog && !(await seen('history-card'))[0] && await p.evaluate(() => localStorage.getItem('judgle_landings_history_v1') === null));
    await p.evaluate(() => JudgleSignIn.save(JudgleStorage.KEYS.editorSignin, { token: 't', name: '' }, false)); await p.goto(base + 'landings.html?pkg=' + links.pkg); await p.waitForTimeout(200);
    await p.evaluate(() => { selectZone('B'); selectStability(0); submitRuling(); });
    check('landings: signed in shows the package creator; a package doesn\'t count towards results', (await seen('open-pkg-btn', 'result-add-pkg-btn', 'history-card')).join() === 'true,true,false' && await p.evaluate(() => localStorage.getItem('judgle_landings_history_v1') === null));
    await p.evaluate(() => JudgleSignIn.clear(JudgleStorage.KEYS.editorSignin)); await p.goto(base + 'landings.html?pkg=' + links.pkg); await p.waitForTimeout(200);
    // A package link never changes the package being built
    await p.evaluate(() => { JudgleSignIn.save(JudgleStorage.KEYS.editorSignin, { token: 't', name: '' }, false); state.pkgBuilder = { title: 'Mine', delivery: 'EXAM', items: [] }; addPresetToPackage(0); addPresetToPackage(1); });
    const stored = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('wgym_landing_pkg_v1')); return [s.title, s.delivery, s.items.length].join(); });
    const coachLink = await p.evaluate(() => encodePayload({ title: 'Coach drill', delivery: 'GUIDED', items: [DELIBERATE_PRESETS[2]] }));
    await p.goto(base + 'landings.html?pkg=' + coachLink); await p.waitForTimeout(200);
    const plays = await p.evaluate(() => [state.sessionMode, state.activePackage.title, state.activePackage.items.length].join());
    check('landings: a package link plays, and the package being built is kept', plays === 'PACKAGE,Coach drill,1' && await stored() === 'Mine,EXAM,2', plays + ' | ' + await stored());
    await p.click('#open-pkg-btn'); const offer = (await seen('pkg-link-row'))[0] && await p.textContent('#pkg-link-title') === 'Coach drill' && await p.inputValue('#pkg-title-input') === 'Mine';
    answer = false; dialogs = 0; await p.click('#pkg-link-row button'); const keptMine = await stored(); answer = true; await p.click('#pkg-link-row button');
    check('landings: Edit this package asks first, then loads it', offer && dialogs === 2 && keptMine === 'Mine,EXAM,2' && await stored() === 'Coach drill,GUIDED,1' && !(await seen('pkg-link-row'))[0] && await p.inputValue('#pkg-title-input') === 'Coach drill');
    await p.evaluate(() => { clearPackageItems(); JudgleSignIn.clear(JudgleStorage.KEYS.editorSignin); }); await p.goto(base + 'landings.html?pkg=' + links.pkg); await p.waitForTimeout(200);
    check('landings: signed out, a package link still plays but the creator is hidden', await p.evaluate(() => state.sessionMode === 'PACKAGE') && (await seen('open-pkg-btn'))[0] === false);

    // Readable text in every theme
    const contrast = sel => p.evaluate(sel => { const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgb = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
      const lum = c => { const f = c.slice(0, 3).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
      return Math.min(...[...document.querySelectorAll(sel)].map(e => { let q = e, bg; do { bg = rgb(getComputedStyle(q).backgroundColor); q = q.parentElement; } while (bg[3] < 250 && q); const a = lum(rgb(getComputedStyle(e).color)), b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); })); }, sel);
    for (const th of ['dark', 'light', 'mono']) {
      await p.goto(base + 'position.html'); await p.evaluate(t => JudgleTheme.set(t), th); await p.waitForTimeout(350);
      const a = await contrast('#emptyState h2, #emptyQuizBtn'); await p.evaluate(() => startNextQuizQuestion()); await p.waitForTimeout(350); const b = await contrast('.quiz-guess-btn');
      check('position ' + th + ': upload prompt and quiz answers are readable', a >= 4.5 && b >= 4.5 && await p.evaluate(() => [...document.querySelectorAll('.quiz-guess-btn')].every(e => e.offsetHeight >= 44)), a.toFixed(1) + ' / ' + b.toFixed(1));
      await p.goto(base + 'qira.html'); await p.waitForTimeout(150);
      const q = await contrast('#taraBtn, #trampSelect, #weightSelect, #recOkBtn, #recCancelBtn');
      check('qira ' + th + ': window buttons and menus are readable', q >= 4.5, q.toFixed(1));
    }
    check('qira: placeholder names only', !/last: "(?!ATHLETE")/.test(fs.readFileSync(path.join(root, 'js/qira.js'), 'utf8')));
    await c.close(); }

  // 2d-3. Launch polish (Dec 2026)
  if (want('small')) { const c = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const p = await c.newPage(); watch(p); await p.route(/youtube|ytimg/, r => r.abort());
    for (const pg of ['rtinput', 'jed', 'position', 'qira', 'landings', 'resources', 'about']) {
      await p.goto(base + pg + '.html'); await p.waitForTimeout(100);
      check(pg + ': title ends with Judgle and the page has a description', / - Judgle$/.test(await p.title()) && await p.evaluate(() => { const d = document.querySelector('meta[name=description]'); return !!d && d.content.length > 40 && d.content.length < 170; }));
    }
    await p.goto(base + 'index.html'); await p.waitForTimeout(500);
    check('index phone: no tool description is cut off', await p.evaluate(() => [...document.querySelectorAll('.card-content p')].every(e => e.scrollHeight <= e.clientHeight + 1)));
    await p.goto(base + 'rtinput.html'); await p.waitForTimeout(150);
    await p.evaluate(() => startRoutine('grid')); await p.tap('#btnFinishRoutine');
    check('rtinput: Finish with no skills does not make an empty routine', await p.evaluate(() => phase === 'routine' && !!document.querySelector('.rt-notice')));
    await p.tap('.rt-notice button'); check('rtinput: its button goes back to Setup, nothing logged', await p.evaluate(() => phase === 'setup' && routineLogHistory.length === 0));
    await p.addInitScript(() => { try { localStorage.setItem('judgle_qira_visited', 'true'); } catch (e) {} });   // Guided (first visit) has no Recovery
    await p.goto(base + 'qira.html'); await p.waitForTimeout(150);
    for (let i = 0; i < 3; i++) await p.tap('#keyEsc');
    check('qira: three ESC presses open Recovery, with a sensible hint and a clear title bar', await p.evaluate(() => document.getElementById('recoveryModal').classList.contains('open') && !/ 0 more/.test(document.getElementById('sbHint').textContent) && getComputedStyle(document.querySelector('.jg-home')).visibility === 'hidden'));
    await p.tap('#recCancelBtn'); check('qira: page buttons come back when Recovery closes', await p.evaluate(() => getComputedStyle(document.querySelector('.jg-home')).visibility === 'visible'));
    await p.goto(base + 'landings.html'); await p.waitForTimeout(200);
    const txt = await p.evaluate(() => { const out = {}; const real = ctx.fillText.bind(ctx);
      for (const d of ['DMT', 'TUM', 'TRP']) { const got = []; state.discipline = d; generateScenario(); ctx.fillText = (t, x, y) => { const w = ctx.measureText(t).width; got.push([t, ctx.textAlign === 'center' ? x - w / 2 : ctx.textAlign === 'right' ? x - w : x, w, y]); real(t, x, y); }; drawScene(1, false); delete ctx.fillText;
        const ruler = got.filter(g => /^[\d.]+m$/.test(g[0])).sort((a, b) => a[1] - b[1]);
        out[d] = ruler.every((g, i) => !i || g[1] >= ruler[i - 1][1] + ruler[i - 1][2]); }
      const cv = document.getElementById('simCanvas'); out.w = cv.clientWidth; return out; });
    // Submit moves down to Next Pass, with the ruling above it (with a deduction missing it stays put). Next Pass snaps up to the picture.
    await p.evaluate(() => { setDiscipline('DMT'); window.scrollTo(0, 9999); }); const down = await p.evaluate(() => scrollY);
    await p.evaluate(() => submitRuling()); const stayed = await p.evaluate(() => scrollY);
    await p.evaluate(() => { state.scenario = buildScenarioFromBlueprint({ d: 'DMT', f: -1, tx: 1.9, ty: 0, sx: 0, sy: 0, st: 'CLEAN_STICK' }); selectZone('A'); selectStability(0); window.scrollTo(0, 0); submitRuling(); });
    const where = () => p.evaluate(() => { const box = i => document.getElementById(i).getBoundingClientRect(), head = document.querySelector('.jg-header').getBoundingClientRect().bottom - 1;
      const inView = i => box(i).top >= head && box(i).bottom <= innerHeight; return { picture: inView('canvas-wrapper'), next: inView('next-landing-btn'), ruling: inView('result-banner'), focus: document.activeElement.id, y: Math.round(scrollY) }; });
    const after = await where();
    // A long ruling with a video button: too tall for a short phone, so Next Pass wins
    await p.setViewportSize({ width: 360, height: 600 }); await p.evaluate(() => { nextScenario(); state.scenario = buildScenarioFromBlueprint({ d: 'DMT', f: -1, tx: 2.9, ty: 0, sx: 0.68, sy: 0, st: 'STEP_BODY_RETURN' }); selectZone('A'); selectStability(0.1); submitRuling(); });
    const long = await where(); check('landings phone: Next Pass is on screen after a long ruling too', long.next && !long.ruling, JSON.stringify(long));
    check('landings phone: Submit moves to Next Pass with the ruling above it', down > 50 && stayed === down && after.next && after.ruling && after.focus === 'next-landing-btn', JSON.stringify({ down, stayed, after }));
    const spot = await p.evaluate(() => { const r = document.getElementById('next-landing-btn').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await p.evaluate(() => showNextButton()); await p.touchscreen.tap(spot[0], spot[1]); const held = await p.evaluate(() => state.submitted);
    await p.waitForTimeout(500); await p.tap('#next-landing-btn'); const next = await where();
    check('landings phone: a double tap on Submit does not skip the ruling', held);
    check('landings phone: Next Pass snaps back to the picture before the landing starts', next.picture && next.y === 0 && await p.evaluate(() => !state.submitted && state.isPlaying && state.animProgress === 0), JSON.stringify(next));
    check('landings phone: ruler numbers never overlap', txt.DMT && txt.TUM && txt.TRP, JSON.stringify(txt));
    check('landings: a direct hand touch or fall is not described as steps', await p.evaluate(() => { const a = getStabilityArchetypes('DMT', 'HAND_TOUCH').STEPS_TO_HAND_TOUCH, b = getStabilityArchetypes('DMT', 'STEPS_INTO_HAND_TOUCH').STEPS_TO_HAND_TOUCH, f = getStabilityArchetypes('TRP', 'FALL_TO_BACK').STEPS_TO_FALL; return !/steps/.test(a.say) && /steps/.test(b.say) && !/steps/.test(f.say) && a.ded === 0.5 && f.ded === 1; }));
    await c.close(); }

  // 2e. JED: HD routines show an H-Score on the end card, other disciplines an E-Score
  if (want('jed')) { const p = await ctx.newPage(); watch(p);
    await p.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ jed: 1 })); } catch (e) {} });
    await p.goto(base + 'jed.html'); await p.waitForTimeout(200);
    const labels = await p.evaluate(() => {
      const out = {};
      for (const d of ['HD', 'TRP']) {
        const said = [];
        const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
        const ctx = c.getContext('2d'); const orig = ctx.fillText.bind(ctx);
        ctx.fillText = (t, x, y) => { said.push(String(t)); return orig(t, x, y); };
        const ten = v => Array.from({ length: 10 }, () => v);
        try { drawEndSlateFrame(ctx, 1280, 720, { discipline: d, skillsPerformed: 10, skillDeductions: ten(1), skillFaults: ten([]), skillDDs: ten(''), landingDeduction: 0, landingFaults: [], slateTitle: '', watermarkText: '' }); } catch (e) { said.push('ERR ' + e.message); }
        out[d] = said.filter(t => /SCORE|Breakdown|ERR/i.test(t));
      }
      return out;
    });
    check('jed: HD end card says NET H-SCORE', labels.HD.includes('NET H-SCORE'), JSON.stringify(labels.HD));
    check('jed: TRP end card still says NET E-SCORE', labels.TRP.includes('NET E-SCORE'), JSON.stringify(labels.TRP));
    check('jed: default end card title is Routine HD Breakdown for HD, Execution for TRP', labels.HD.includes('Routine HD Breakdown') && labels.TRP.includes('Routine Execution Breakdown'), JSON.stringify(labels));
    await p.close(); }

  // 3. Phone width: no sideways scrolling on any page
  if (want('pages')) { const m = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await m.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ index: 1, jed: 1, rtinput: 1, judgle: 1, landings: 1, qira: 1, position: 1, integrity: 1, qualify: 1, athlete: 1, events: 1, resources: 1, assess: 1, assessAdmin: 1 })); } catch (e) {} });
    for (const pg of PAGES) { const p = await m.newPage(); await p.goto(base + pg + '.html'); await p.waitForTimeout(400);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(pg + ': fits a 390px phone without sideways scroll', over <= 1, over + 'px over'); await p.close(); }
    await m.close(); }

  // 3b. JED header on a small phone (360px): every button reachable on setup and while judging; light theme readable
  if (want('jed')) { const m = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true });
    await m.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ jed: 1 })); localStorage.setItem('judgle_theme', 'light'); } catch (e) {} });
    const p = await m.newPage(); watch(p); await p.goto(base + 'jed.html'); await p.waitForTimeout(400);
    const fits = () => p.evaluate(() => { const a = document.querySelector('.jg-header-actions'); const r = a.getBoundingClientRect();
      return a.scrollWidth - a.clientWidth <= 1 && r.right <= window.innerWidth + 1; });
    const h1 = await p.evaluate(() => getComputedStyle(document.querySelector('.jg-header h1')).display);
    check('jed phone: setup header shows the tool name', h1 !== 'none', h1);
    check('jed phone: setup header buttons all fit', await fits(), 'overflow');
    await p.evaluate(() => { ['setupScreen'].forEach(i => document.getElementById(i).classList.add('hidden'));
      ['judgingStage', 'btnFinishRoutine', 'skillCounter'].forEach(i => document.getElementById(i).classList.remove('hidden')); });
    await p.waitForTimeout(100);
    check('jed phone: judging header buttons all fit', await fits(), 'overflow');
    check('jed: New Video hidden while judging', await p.evaluate(() => getComputedStyle(document.querySelector('.jed-new-video')).display === 'none'));
    await p.evaluate(() => { document.getElementById('judgingStage').classList.add('hidden'); document.getElementById('setupScreen').classList.remove('hidden'); });
    const dz = await p.evaluate(() => { const m = getComputedStyle(document.getElementById('bsCsvDrop')).backgroundColor.match(/[\d.]+/g).map(Number);
      return m.length === 4 && m[3] < 0.3 ? 255 : (m[0] + m[1] + m[2]) / 3; });
    check('jed light: batch drop boxes are light, not dark grey', dz > 150, dz);
    check('jed: no empty black video box before a batch routine is picked', await p.evaluate(() => getComputedStyle(document.querySelector('.bs-video-stage')).display === 'none'));
    let asked = 0, yes = false; p.on('dialog', d => { asked++; yes ? d.accept() : d.dismiss(); });
    await p.evaluate(() => startNewVideo()); const quiet = asked === 0;
    await p.evaluate(() => { setupScreen.classList.add('hidden'); enterReviewPhase(); });
    await p.click('.review-action-bar button:has-text("New Video")'); const kept = await p.isVisible('#reviewScreen');
    yes = true; await p.click('.review-action-bar button:has-text("New Video")');
    check('jed: New Video asks before losing a judged routine, and not on Setup', quiet && asked === 2 && kept && await p.isVisible('#setupScreen'), JSON.stringify([quiet, asked, kept]));
    await m.close(); }

  // 3d. JED page code: styles in css/jed.css (only the header accent and JS-toggled display:none stay inline);
  //     settings saved through JudgleStorage
  if (want('jed')) { const html = fs.readFileSync(path.join(__dirname, '..', 'jed.html'), 'utf8');
    const inline = (html.match(/\sstyle="[^"]*"/g) || []).filter(x => !/^\sstyle="(--jg-accent: var\(--wgym-\w+\)|display:none;)"$/.test(x));
    check('jed.html: no inline styles left (besides the header accent and display:none)', inline.length === 0, inline.slice(0, 3).join(' '));
    const js = fs.readFileSync(path.join(__dirname, '..', 'js', 'jed.js'), 'utf8');
    check('jed.js: no direct localStorage (uses JudgleStorage)', !/localStorage\./.test(js)); }

  // 3c. JED setup layout: short on a phone, options folded, overlay colours kept apart from the page theme
  if (want('jed')) { const m = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await m.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ jed: 1 })); } catch (e) {} });
    const p = await m.newPage(); watch(p); await p.goto(base + 'jed.html'); await p.waitForTimeout(400);
    const h = await p.evaluate(() => document.getElementById('setupScreen').scrollHeight);
    check('jed phone: setup screen under 1,400px tall (was ~2,700)', h < 1400, h + 'px');
    check('jed: Video options, handwriting training and batch export start folded', await p.evaluate(() =>
      ['videoOptionsCard', 'jedTrainFold', 'batchCsvSyncSection'].every(i => !document.getElementById(i).open)));
    check('jed: start buttons come after Video options', await p.evaluate(() =>
      !!(document.getElementById('videoOptionsCard').compareDocumentPosition(document.querySelector('.btn-swipe-start')) & Node.DOCUMENT_POSITION_FOLLOWING)));
    await p.click('#videoOptionsCard > summary'); await p.click('[data-palette="mono"]');
    check('jed: Mono overlay colours show in the folded summary', /Mono colours/.test(await p.textContent('#videoOptionsSummary')));
    const themeBefore = await p.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await p.reload(); await p.waitForTimeout(400);
    check('jed: overlay colours remembered and page theme unchanged', await p.evaluate(() => currentColorScheme === 'mono') &&
      (await p.evaluate(() => document.documentElement.getAttribute('data-theme'))) === themeBefore);
    await p.click('#batchCsvSyncSection > summary'); await p.waitForTimeout(100);
    check('jed: batch export opens and its Sample CSV button shows', await p.isVisible('.jed-batch-tools button'));
    await m.close(); }

  // 3e. Judge Allocation: two devices change the allocations; the second save gets "Changed on another device".
  //     The real proxy worker runs here with a pretend KV store (made-up judges only), so the page talks to the same
  //     code as the live site.
  if (want('alloc')) { const vm = require('vm');
    const wsrc = fs.readFileSync(path.join(__dirname, '..', 'tools', 'sporttech-proxy', 'worker.js'), 'utf8').replace('export default', 'var worker =');
    const wctx = vm.createContext({ Response, Headers, URL, Request, JSON, Date, Math, console, crypto, Uint8Array, Intl, TextEncoder, TextDecoder,
      fetch: async () => new Response('no upstream in this test', { status: 502 }) });
    vm.runInContext(wsrc, wctx);
    const REG = { judges: [
      { id: 'ann', n: 'Ann Alpha', f: ['ann'], l: 'alpha', em: [], b: { TRP: 2, DMT: 0, TUM: 0 } },
      { id: 'bob', n: 'Bob Beta', f: ['bob'], l: 'beta', em: [], b: { TRP: 3, DMT: 0, TUM: 0 } } ], hist: [] };
    async function run(keepMine) {
      const kv = {};
      const env = { ALLOC_PASSWORD: 'barani', QUALIFY: { get: async k => (k in kv ? kv[k] : null), put: async (k, v) => { kv[k] = v; }, delete: async k => { delete kv[k]; } } };
      const call = (p, body, h) => wctx.worker.fetch(new Request('https://proxy.test' + p, { method: 'POST', body: JSON.stringify(body || {}),
        headers: Object.assign({ Origin: 'https://www.judgle.com', 'Content-Type': 'application/json' }, h || {}) }), env, {}).then(r => r.json());
      // Device B (here in Node) signs in and sets up the plan
      const b = await call('/alloc/signin', { name: 'Device B' }, { 'X-Alloc-Password': 'barani' });
      const B = { 'X-Alloc-Session': b.token };
      const s1 = await call('/alloc/save', { base: {}, parts: { register: REG, alloc: {} } }, B);
      // Device A: the page, with its proxy calls answered by the worker above
      const m = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await m.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ alloc: 1 })); } catch (e) {} });
      await m.route(u => u.hostname === 'sporttech-proxy.jed-spear.workers.dev', async route => {
        const rq = route.request(), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
        if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        const h = Object.assign({}, rq.headers(), { origin: 'https://www.judgle.com' });
        const r = await wctx.worker.fetch(new Request('https://proxy.test' + new URL(rq.url()).pathname, { method: 'POST', body: rq.postData() || '{}', headers: h }), env, {});
        route.fulfill({ status: r.status, headers: Object.assign({ 'Content-Type': 'application/json' }, cors), body: await r.text() });
      });
      const p = await m.newPage(); watch(p);
      // ?proxy= points the page at the live Worker's address (on localhost it would use the local dev server); route() answers it
      await p.goto(base + 'judge-allocation.html?proxy=https://sporttech-proxy.jed-spear.workers.dev'); await p.waitForTimeout(300);
      await p.fill('#who', 'Device A'); await p.fill('#pw', 'barani'); await p.click('#signinForm button[type=submit]');
      await p.waitForSelector('#app:not(.hidden)', { timeout: 5000 }).catch(async () => { console.log('ALLOCDBG', await p.textContent('#signinError'), await p.textContent('#syncText'), await p.evaluate(() => ['signin','firstRun','app'].map(i => i + ':' + document.getElementById(i).className).join(' '))); throw new Error('alloc: not signed in'); });
      // B puts Bob on Baku TRP, then A (still on the old plan) puts Ann there
      await call('/alloc/save', { base: { alloc: s1.revs.alloc }, parts: { alloc: { 'baku|TRP': ['bob'] } } }, B);
      await p.click('button[data-ch="baku|TRP"]'); await p.click('tr.j[data-j="ann"]');
      await p.waitForSelector('#conflictDialog[open]', { timeout: 6000 }).catch(() => {});
      const open = await p.evaluate(() => document.getElementById('conflictDialog').open);
      const tag = keepMine ? 'Keep mine' : 'Use theirs';
      check('alloc ' + tag + ': a stale save asks which copy to keep', open);
      const txt = await p.textContent('#conflictText');
      check('alloc ' + tag + ': says who changed what', /Device B saved the allocations on another device/.test(txt), txt);
      await p.click(keepMine ? '#btnKeepMine' : '#btnTakeTheirs');
      await p.waitForTimeout(keepMine ? 2500 : 600);
      const shown = await p.evaluate(() => [...document.querySelectorAll('[data-chip^="baku|TRP|"]')].map(e => e.dataset.chip.split('|')[2]));
      const server = (await call('/alloc/get', {}, B)).parts.alloc['baku|TRP'];
      if (keepMine) check('alloc Keep mine: this device\'s choice is saved over the other', JSON.stringify(shown) === '["ann"]' && JSON.stringify(server) === '["ann"]', [shown, server]);
      else check('alloc Use theirs: the other device\'s choice shows and nothing is overwritten', JSON.stringify(shown) === '["bob"]' && JSON.stringify(server) === '["bob"]', [shown, server]);
      check('alloc ' + tag + ': dialog closed and saved', !(await p.evaluate(() => document.getElementById('conflictDialog').open)) && /Saved/.test(await p.textContent('#syncText')), await p.textContent('#syncText'));
      await m.close();
    }
    await run(false); await run(true);
    // On a phone: tap a name, Move or swap, then a free place or another name
    { const PREG = { judges: REG.judges.concat({ id: 'cat', n: 'Cat Gamma', f: ['cat'], l: 'gamma', em: [], b: { TRP: 0, DMT: 3, TUM: 0 } }), hist: [] };
      const pl = { rev: 1, at: '', by: '', revs: { register: 1, alloc: 1, notes: 1, set: 1 }, parts: { register: PREG, alloc: { 'baku|TRP': ['ann'], 'metz|TRP': ['bob'], 'baku|DMT': ['cat'] }, notes: { 'baku|TRP|ann': 'Hello' }, set: { res: { 'metz|TRP|bob': 1 } } } };
      const kv = { 'alloc:plan': JSON.stringify(pl) };
      const env = { ALLOC_PASSWORD: 'barani', QUALIFY: { get: async k => (k in kv ? kv[k] : null), put: async (k, v) => { kv[k] = v; }, delete: async k => { delete kv[k]; } } };
      const m = await browser.newContext({ viewport: { width: 384, height: 832 }, hasTouch: true, isMobile: true });
      await m.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ alloc: 1 })); } catch (e) {} });
      await m.route(u => u.hostname === 'sporttech-proxy.jed-spear.workers.dev', async route => {
        const rq = route.request(), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
        if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        const r = await wctx.worker.fetch(new Request('https://proxy.test' + new URL(rq.url()).pathname, { method: 'POST', body: rq.postData() || '{}', headers: Object.assign({}, rq.headers(), { origin: 'https://www.judgle.com' }) }), env, {});
        route.fulfill({ status: r.status, headers: Object.assign({ 'Content-Type': 'application/json' }, cors), body: await r.text() });
      });
      const p = await m.newPage(); watch(p);
      await p.goto(base + 'judge-allocation.html?proxy=https://sporttech-proxy.jed-spear.workers.dev'); await p.waitForTimeout(300);
      await p.fill('#who', 'Phone'); await p.fill('#pw', 'barani'); await p.click('#signinForm button[type=submit]');
      await p.waitForSelector('#app:not(.hidden)', { timeout: 5000 });
      const chips = () => p.evaluate(() => [...document.querySelectorAll('[data-chip]')].map(e => e.dataset.chip).sort().join(' '));
      const pick = async k => { await p.tap('[data-chip="' + k + '"] .nm'); await p.tap('#btnMove'); };
      await pick('baku|TRP|ann');
      const bar = await p.evaluate(() => { const r = document.getElementById('moveBar').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
      check('alloc phone: the move bar is on screen', bar);
      check('alloc phone: no swap or move without the brevet', await p.evaluate(() => !document.querySelector('[data-sw="baku|DMT|cat"], [data-mv="metz|TUM"], [data-mv="ric|DMT"]')));
      await p.tap('[data-chip="baku|DMT|cat"] .nm');
      check('alloc phone: tapping a name that can\'t swap changes nothing', await chips() === 'baku|DMT|cat baku|TRP|ann metz|TRP|bob', await chips());
      await p.tap('[data-mv="ric|TRP"]');
      check('alloc phone: Move here moves, not copies', await chips() === 'baku|DMT|cat metz|TRP|bob ric|TRP|ann', await chips());
      await pick('ric|TRP|ann'); await p.tap('[data-sw="metz|TRP|bob"]');
      check('alloc phone: Swap swaps the two', await chips() === 'baku|DMT|cat metz|TRP|ann ric|TRP|bob', await chips());
      await p.waitForTimeout(2000);
      const s = JSON.parse(kv['alloc:plan']).parts;
      check('alloc phone: the note goes with the judge, the reserve mark stays with the place', JSON.stringify(s.notes) === '{"metz|TRP|ann":"Hello"}' && JSON.stringify(s.set.res) === '{"metz|TRP|ann":1}', [s.notes, s.set.res]);
      await pick('metz|TRP|ann'); await p.tap('[data-mv="metz|TRP"]');
      check('alloc phone: a reserve can take the empty place on their own event', await p.evaluate(() => !document.querySelector('[data-cell="metz|TRP"] .al-tg.rs')));
      await p.tap('[data-chip="metz|TRP|ann"] .nm'); await p.tap('#btnMove'); await p.tap('#btnMoveCancel');
      check('alloc phone: Cancel puts everything back to normal', await p.evaluate(() => document.getElementById('moveBar').classList.contains('hidden') && !document.querySelector('[data-mv], [data-sw]')));
      // Adding, editing, deleting a judge, and restoring a backup
      await p.click('#btnJudges'); await p.tap('#btnAddJudge');
      await p.fill('#jfName', 'Fay New'); await p.selectOption('[data-jb="TRP"]', '3'); await p.tap('#btnPastAdd');
      await p.fill('#jfEvents [data-pe="ev"]', 'World Cup'); await p.check('#jfEvents [data-pd="TRP"]');
      check('alloc phone: the judge form fits the screen', await p.evaluate(() => { const d = document.getElementById('judgeDialog'); return d.scrollWidth <= d.clientWidth && document.documentElement.scrollWidth <= innerWidth; }));
      await p.tap('#btnJfSave');
      check('alloc phone: a new judge is in the list, one event short of Cat 3', /3 −1/.test(await p.textContent('tr.j[data-j="fay-new"]')), await p.textContent('#judges'));
      await p.tap('tr.j[data-j="ann"]'); await p.tap('#btnEditJudge'); await p.selectOption('[data-jb="TRP"]', '0'); await p.tap('#btnJfSave');
      check('alloc phone: a brevet in use can\'t be removed', /They are on Metz World Cup TRP/.test(await p.textContent('#jfError')), await p.textContent('#jfError'));
      await p.selectOption('[data-jb="TRP"]', '1'); await p.check('#jfAway'); await p.tap('#btnJfSave');
      check('alloc phone: the change shows', /Not available/.test(await p.textContent('tr.j[data-j="ann"]')) && /Cat 1/.test(await p.textContent('[data-chip="metz|TRP|ann"]')));
      const before = await chips();
      await p.tap('#btnEditJudge'); await p.tap('#btnJfDelete');
      check('alloc phone: deleting needs a second tap', await p.evaluate(() => document.getElementById('judgeDialog').open));
      await p.tap('#btnJfDelete');
      check('alloc phone: deleting takes them off the events', !/ann/.test(await chips()), await chips());
      await p.tap('#btnCloseSide'); await p.tap('#btnUndo');
      check('alloc phone: undo brings the judge and their event back', await chips() === before, await chips());
      await p.waitForTimeout(2000);
      const now = JSON.parse(kv['alloc:plan']).parts;
      check('alloc phone: judge changes are saved', now.register.judges.length === 4 && now.register.judges.some(j => j.id === 'ann' && j.away && j.b.TRP === 1), now.register.judges);
      const bk = { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ kind: 'judgle-alloc-import', v: 1, register: { asOf: '1 Dec 2026', judges: REG.judges.slice(1), hist: [] }, alloc: { 'cot|TRP': ['bob'] }, noms: {}, notes: {} })) };
      await p.tap('#btnSetup'); await p.tap('[data-tab="data"]'); await p.setInputFiles('#regFile', bk); await p.waitForSelector('#btnRestReg');
      check('alloc phone: a backup says what is in it', /1 judges?, 1 allocations?/.test(await p.textContent('#restore')), await p.textContent('#restore'));
      await p.tap('#btnRestReg');
      check('alloc phone: Judges only keeps the plan, less judges not in the backup', await chips() === 'ric|TRP|bob', await chips());
      await p.tap('#btnUndo'); check('alloc phone: undo reverses a restore', await chips() === before, await chips());
      await p.tap('#btnSetup'); await p.tap('[data-tab="data"]'); await p.setInputFiles('#regFile', bk); await p.tap('#btnRestAll');
      check('alloc phone: Everything replaces the plan', await chips() === 'cot|TRP|bob', await chips());
      // One judge's nominations by hand, then an import that would undo it
      await p.tap('#btnJudges'); await p.tap('tr.j[data-j="bob"]'); await p.tap('#btnEditNoms');
      check('alloc phone: nominations form fits, and warns when it is the first', await p.isVisible('#nfFirst') && await p.evaluate(() => { const d = document.getElementById('nomDialog'); return d.scrollWidth <= d.clientWidth; }));
      await p.check('[data-nf="baku|TRP"]'); await p.tap('#btnNfSave');
      check('alloc phone: a late nomination counts, and the Cottbus place shows it has none', /Nominated for: Baku WC TRP/.test(await p.textContent('#detail')) && /not nom\./.test(await p.textContent('[data-chip="cot|TRP|bob"]')), await p.textContent('#detail'));
      await p.tap('#btnEditNoms'); await p.check('[data-nf="cot|TRP"]'); await p.uncheck('[data-nf="baku|TRP"]'); await p.tap('#btnNfSave'); await p.waitForTimeout(2000);
      check('alloc phone: nominations are saved', JSON.stringify(JSON.parse(kv['alloc:plan']).parts.noms) === '{"bob":{"cot":["TRP"]}}', JSON.parse(kv['alloc:plan']).parts.noms);
      await p.tap('#btnCloseSide'); await p.tap('#btnUndo'); await p.tap('#btnSetup');
      check('alloc phone: undo covers nominations', /Baku World Cup TRPBob Beta/.test(await p.textContent('#nomTable')), await p.textContent('#nomTable'));
      await p.setInputFiles('#nomFile', { name: 'n.csv', mimeType: 'text/csv', buffer: Buffer.from('Name,Metz World Cup\nBob Beta,TRP\n') }); await p.waitForSelector('#btnApplyImp');
      check('alloc phone: an import shows what it adds and removes', /Bob BetaMetz WC TRPBaku WC TRP/.test(await p.textContent('#imp')), await p.textContent('#imp'));
      // Replies, and the history
      await p.tap('#btnCancelImp'); await p.tap('#setupDialog [data-close]');
      await p.tap('[data-chip="cot|TRP|bob"] .nm'); await p.tap('[data-rep="yes"]');
      check('alloc phone: accepted shows on the name and in the totals', /Accepted/.test(await p.textContent('[data-chip="cot|TRP|bob"]')) && /1\/1accepted/.test(await p.textContent('#stats')), await p.textContent('#stats'));
      check('alloc phone: the bar with the reply buttons fits', await p.evaluate(() => { const r = document.getElementById('moveBar').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; }));
      await p.waitForTimeout(1800); await p.tap('[data-rep="no"]');
      check('alloc phone: declined opens the place again', await p.evaluate(() => !!document.querySelector('[data-cell="cot|TRP"] .al-chip.no') && !!document.querySelector('[data-cell="cot|TRP"] [data-ch]')));
      await p.tap('#btnMoveCancel'); await p.waitForTimeout(2000);
      await p.tap('#btnSetup'); await p.tap('[data-tab="hist"]'); await p.waitForSelector('.al-hist');
      const hist = await p.textContent('#histList');
      check('alloc phone: the history has the replies, the edits and who made them', /Bob Beta declined Cottbus WC TRP[^]*Bob Beta accepted Cottbus WC TRP[^]*Fay New added to the judges[^]*Ann Alpha moved from Baku WC TRP/.test(hist) && /· Phone/.test(hist), hist);
      check('alloc phone: the settings tabs fit', await p.evaluate(() => { const d = document.getElementById('setupDialog'); return d.scrollWidth <= d.clientWidth; }));
      await p.fill('#histQ', 'fay'); check('alloc phone: searching the history', await p.evaluate(() => [...document.querySelectorAll('.al-hist li')].every(l => /fay/i.test(l.textContent)) && !!document.querySelector('.al-hist li')));
      // Plan tags, an event's reason, and the plan by event
      await p.tap('[data-tab="data"]'); await p.tap('#tab-data details > summary');
      await p.fill('#regPaste', JSON.stringify({ kind: 'judgle-alloc-patch', changes: [{ op: 'tag', judge: 'Bob Beta', tags: ['fig1'] }] })); await p.tap('#btnReg');
      await p.tap('#btnJudges'); await p.tap('[data-jf="tag:fig1"]');
      check('alloc phone: tags show, and filter the list', await p.evaluate(() => { const r = [...document.querySelectorAll('#judges tr.j')]; return r.length === 1 && /Bob Beta/.test(r[0].textContent) && /Cat 1 next cycle/.test(r[0].textContent); }));
      await p.tap('tr.j[data-j="bob"]'); await p.tap('#btnEditJudge'); await p.check('[data-jt="oly"]'); await p.tap('#btnJfSave');
      check('alloc phone: a tag added on the form', /Olympic selection/.test(await p.textContent('#detail')));
      await p.tap('#btnCloseSide'); await p.tap('[data-why="cot"]'); await p.fill('#whyText', 'Events for next cycle'); await p.tap('#btnWhySave');
      check('alloc phone: the reason shows on the event', /Events for next cycle/.test(await p.textContent('[data-why="cot"]')));
      await p.tap('#btnEmail');
      check('alloc phone: the plan by event has the reason, and Overview is there too', /Cottbus World Cup[^]*Nominated:[^]*Reason: Events for next cycle/.test(await p.textContent('#mailPrev')), await p.textContent('#mailPrev'));
      await p.tap('[data-mt="all"]'); check('alloc phone: Overview', /judge allocations/.test(await p.textContent('#mailPrev')));
      // Cycle totals: on the name, under the badge, and in the message while dragging
      await p.tap('#mailDialog [data-close]'); await p.setViewportSize({ width: 1366, height: 900 });
      await p.click('[data-jf="all"]');
      const tot = await p.evaluate(() => {
        const row = document.querySelector('tr.j[data-j="bob"]'), cell = document.querySelector('[data-cell="baku|TRP"]'), dt = new DataTransfer(), ev = (el, t) => el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
        ev(row, 'dragstart'); ev(cell, 'dragover'); const over = document.getElementById('st').textContent; ev(cell, 'drop'); ev(row, 'dragend');
        return { over, after: document.getElementById('st').textContent, chip: (document.querySelector('[data-chip="baku|TRP|bob"] .cyc') || {}).textContent, row: document.querySelector('tr.j[data-j="bob"] .al-cyc').textContent };
      });
      check('alloc: cycle total while dragging, on the name and in the list', /TRP 0 → 1 this cycle/.test(tot.over) && tot.chip === '1 this cycle' && tot.row === '1 event', tot);
      await m.close(); } }

  // 3f. Difficulty Trainer camera: the whole athlete stays in shot through real senior routines and passes, on a computer
  //     and a phone, in the judges' and close views, without the camera panning up and down; scroll and pinch don't zoom
  if (want('dd-camera')) for (const [w, h, dev] of [[1100, 850, 'computer'], [390, 844, 'phone']]) {
    const m = await browser.newContext({ viewport: { width: w, height: h } });
    await m.addInitScript(() => {
      try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ dd: 1 })); } catch (e) {}
      window.__ddv = []; let real;
      Object.defineProperty(window, 'DDViewer', { configurable: true, get() { return real; },
        set(x) { const c = x.create; x.create = function () { const v = c.apply(this, arguments); window.__ddv.push(v); return v; }; real = x; } });
    });
    for (const [d, seed, lv] of [['TRA', 12345], ['TRA', 777], ['DMT', 4242], ['TUM', 9001], ['TUM', 5, '&lvl=1&rt=2'], ['TUM', 6, '&lvl=3&rt=2']]) {
      const p = await m.newPage(); watch(p);
      await p.goto(base + 'dd.html?d=' + d + '&seed=' + seed + (lv || '&real=1')); await p.waitForTimeout(1200);
      const r = await p.evaluate(() => {
        const v = window.__ddv[window.__ddv.length - 1]; if (!v || !v._inFrame) return null;
        v.pause(); let worst = 1, at = 0, yLo = 99, yHi = -99;
        for (const name of ['judges', 'close']) {
          v.setView(name);
          for (let t = 0; t < v.total; t += 0.1) {
            const f = v._inFrameAt(t, 0.95); if (f < worst) { worst = f; at = t; }
            if (name === 'judges') { const c = v._cam(); yLo = Math.min(yLo, c.y); yHi = Math.max(yHi, c.y); }
          }
        }
        // zoom: closer, and the whole athlete still in shot as the camera follows
        v.setView('judges'); const dStill = v._cam().d; v.setZoom(true); const dZoom = v._cam().d; let zWorst = 1, zAt = 0;
        for (let t = 0; t < v.total; t += 0.1) { const f = v._inFrameAt(t, 0.95); if (f < zWorst) { zWorst = f; zAt = t; } }
        v.setZoom(false);
        v.setView('judges'); const d0 = v._cam().d, cv = document.querySelector('#viewerBox canvas');
        cv.dispatchEvent(new WheelEvent('wheel', { deltaY: -600, bubbles: true, cancelable: true }));
        return { worst, at: +at.toFixed(1), pan: +(yHi - yLo).toFixed(3), zoomed: v._cam().d !== d0, zWorst, zAt: +zAt.toFixed(1), closer: dZoom <= dStill };
      });
      check('dd camera (' + dev + ', ' + d + ' #' + seed + '): whole athlete in shot throughout, clear of the edges', r && r.worst === 1, JSON.stringify(r));
      check('dd camera (' + dev + ', ' + d + ' #' + seed + '): no panning up and down, no scroll zoom', r && r.pan < 0.01 && !r.zoomed, JSON.stringify(r));
      check('dd camera (' + dev + ', ' + d + ' #' + seed + '): zoom button view is closer and keeps the athlete in shot', r && r.closer && r.zWorst === 1, JSON.stringify(r));
      await p.close();
    }
    await m.close();
  }

  // 3h. Difficulty Trainer on a 360 px phone: fits in every theme, a row's play button shows the small video, and the 3D view
  //     rests when paused (Dec 2026)
  if (want('dd')) { const m = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
    await m.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ dd: 1 })); } catch (e) {} });
    const p = await m.newPage(); watch(p);
    for (const d of ['TRA', 'DMT', 'TUM']) for (const theme of ['dark', 'light', 'mono']) {
      await p.goto(base + 'dd.html?d=' + d + '&seed=42&min=5&max=8'); await p.waitForTimeout(500);
      const wide = await p.evaluate(t => { document.documentElement.setAttribute('data-theme', t); document.getElementById('optionsBox').open = true; document.getElementById('btnCheck').click();
        return Math.max(innerWidth, document.documentElement.scrollWidth) - 360; }, theme);
      check('dd phone (' + d + ', ' + theme + '): fits 360 px, answers shown', wide <= 0, wide + ' px too wide');
    }
    await p.goto(base + 'dd.html?d=TRA&seed=42&min=5&max=8'); await p.waitForTimeout(600);
    const pin = await p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), stage = document.getElementById('viewerStage'), b = document.querySelectorAll('[data-play]')[8];
      b.scrollIntoView({ block: 'center' }); await wait(150); b.click(); await wait(400);
      const s = stage.getBoundingClientRect(), row = b.closest('.dd-skill').getBoundingClientRect(), head = document.querySelector('.jg-header').getBoundingClientRect();
      const o = { pinned: stage.classList.contains('dd-pinned'), below: s.top >= head.bottom - 1, seen: s.top >= 0 && s.bottom < innerHeight, clear: row.top >= s.bottom && row.bottom <= innerHeight };
      window.scrollTo(0, 0); await wait(400); o.back = !stage.classList.contains('dd-pinned');
      return o;
    });
    check('dd phone: playing a lower skill pins a small video clear of its row, and it goes back', Object.values(pin).every(Boolean), JSON.stringify(pin));
    const draws = await p.evaluate(async () => {
      window.__ddViewer.pause(); await new Promise(r => setTimeout(r, 1500));
      const G = window.WebGL2RenderingContext.prototype, clear = G.clear; let n = 0; G.clear = function () { n++; return clear.apply(this, arguments); };
      await new Promise(r => setTimeout(r, 1000)); const idle = n; n = 0; window.__ddViewer.playAll(); await new Promise(r => setTimeout(r, 1000)); G.clear = clear;
      return { idle, playing: n };
    });
    // loop one skill, a frame at a time, swipe, and the detail that turns itself down
    const o = await p.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)), v = window.__ddViewer, $ = i => document.getElementById(i), o = {}; v.pause();
      v.setSpeed(4); v.playSkill(2); await w(200); $('vLoop').click(); let back = 0, last = v.time; for (let i = 0; i < 50; i++) { await w(60); if (v.time < last) back++; last = v.time; }
      o.loops = back > 1 && v.time >= v.skills[2].start - 0.01 && v.time <= v.skills[2].end + 0.31 && $('vLoop').getAttribute('aria-pressed') === 'true';
      v.pause(); const t = v.time; $('vFwd').click(); const f = v.time - t; $('vBack').click(); $('vBack').click(); const b = v.time - t;
      o.step = Math.abs(f - 1 / 30) < 1e-6 && Math.abs(b + 1 / 30) < 1e-6; v.playAll(); o.loopOff = !v.loop && $('vLoop').getAttribute('aria-pressed') === 'false'; v.pause();
      const st = $('viewerStage'), touch = (n, x, on) => { const c = new Touch({ identifier: 1, target: st, clientX: x, clientY: 300 }); st.dispatchEvent(new TouchEvent(n, { touches: on ? [c] : [], changedTouches: [c], bubbles: true })); };
      const swipe = (a, z) => { touch('touchstart', a, true); for (let i = 1; i <= 6; i++) touch('touchmove', a + (z - a) * i / 6, true); touch('touchend', z, false); }, at = () => v.skills.findIndex(k => Math.abs(k.start - v.time) < 0.6);
      v.playSkill(3); v.pause(); swipe(300, 100); const n = at(); v.pause(); swipe(100, 300); o.swipe = n === 4 && at() === 3; v.pause();
      return o;
    });
    check('dd phone: loop, frame step and swipe work', Object.values(o).every(Boolean), JSON.stringify(o));
    await p.reload(); await p.waitForTimeout(500);
    const det = await p.evaluate(() => { const v = window.__ddViewer, d = []; v.pause(); v._setDetail(3); for (let i = 0; i < 51; i++) v._watch(40); d.push(v._detail); for (let i = 0; i < 50; i++) v._watch(30); d.push(v._detail);
      for (let i = 0; i < 400; i++) v._watch(33); d.push(v._detail); return d; });
    check('dd phone: detail drops when slow, and comes back if that does not help', det[0] === 2 && det[1] === 1 && det[2] === 2, det.join());
    const prog = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), v = window.__ddViewer, $ = i => document.getElementById(i), l = $('ddLevel'), was = l.value, pick = x => { l.value = x; l.dispatchEvent(new Event('change')); };
      pick('G'); await w(900); const shown = i => $(i).getBoundingClientRect().height > 0, n = v.skills.length, clean = !shown('btnCheck') && !shown('btnGenerate') && !document.querySelector('.dd-inputs').getBoundingClientRect().height;
      const rows = [...document.querySelectorAll('.dd-ans')], first = rows[0].textContent, r = $('viewerStage').getBoundingClientRect(), inView = r.top >= 0 && r.bottom <= innerHeight; document.querySelector('[data-play="34"]').click(); await w(300); const t = $('vSkill').textContent, q = location.search; v.pause();
      pick(was); await w(500); return [n, rows.length, first, t, clean, inView, /prog=1/.test(q), v.skills.length, shown('btnCheck'), document.querySelector('.dd-ans').textContent === ''].join('|'); });
    check('dd phone: Skill progression in the drop-down shows 35 skills with codes, then back to a routine', prog === '35|35|40oDD 0.5|844/ \u00b7 35/35|true|true|true|10|true|true', prog);
    // the progression's own link: opened fresh, it is the progression again
    { const q = await browser.newPage({ viewport: { width: 390, height: 780 } }); await q.goto(p.url().split('?')[0] + '?d=TRA&prog=1&seed=77&ath=female'); await q.waitForFunction(() => window.__ddViewer && __ddViewer.total > 0 && __ddViewer._ready);
      const link = await q.evaluate(() => [document.getElementById('quizTitle').textContent, document.getElementById('ddLevel').value, __ddViewer.skills.length, document.getElementById('btnShare').getBoundingClientRect().height > 0, location.search].join('|')); await q.close();
      check('dd phone: a Skill progression link opens the progression', link === 'Skill progression|G|35|true|?d=TRA&prog=1&seed=77&ath=female', link); }
    // new athletes use what is ready already (getting it ready again froze some PCs), and the 3D comes back if the computer stops it
    { const q = await browser.newPage({ viewport: { width: 900, height: 700 } }); await q.goto(p.url().split('?')[0] + '?d=TRA&min=5&max=8&seed=5&ath=female'); await q.waitForFunction(() => window.__ddViewer && __ddViewer.total > 0 && __ddViewer._ready);
      // first load: the pieces of drawing code are started together, and nothing waits for one before starting the next
      { const f = await browser.newPage({ viewport: { width: 900, height: 700 } }); await f.addInitScript(() => { window.__o = []; const G = WebGL2RenderingContext.prototype; for (const k of ['linkProgram', 'getProgramInfoLog', 'getProgramParameter', 'getActiveUniform']) { const w = G[k]; G[k] = function (a, b) { const ext = k === 'getProgramParameter' && b === 0x91B1; if (!ext) window.__o.push(k[0] === 'l' ? 'L' : 'w'); return w.apply(this, arguments); }; } });
        await f.goto(q.url()); await f.waitForFunction(() => window.__ddViewer && __ddViewer.total > 0 && __ddViewer._ready); const together = await f.evaluate(() => Math.max(...__o.join('').split(/w+/).map(x => x.length))), note = await f.evaluate(() => { const e = document.querySelector('.dd-viewer-note'); return !e || e.classList.contains('hidden'); });
        check('dd computer: first load prepares the drawing code side by side', together >= 8 && note, together + ',' + note); await f.close(); }
      const n = await q.evaluate(() => { const v = __ddViewer, G = WebGL2RenderingContext.prototype, link = G.linkProgram; let made = 0; G.linkProgram = function (x) { made++; return link.call(this, x); }; v.pause();
        const go = s => { for (let i = 0; i < 5; i++) for (const sex of ['female', 'male']) { v.setAthlete(v.randomLook(s + i, sex)); v.seek(1); } }; go(1); go(6); go(11); const before = made; for (let i = 0; i < 3; i++) go(20 + i * 5); G.linkProgram = link; return [made - before, v._programs < 40].join(); });
      check('dd computer: a new athlete needs nothing new from the graphics', n === '0,true', n);
      const back = await q.evaluate(async () => { const v = __ddViewer, gl = v._gl(), x = gl.getExtension('WEBGL_lose_context'), w = ms => new Promise(r => setTimeout(r, ms)), note = () => { const e = document.querySelector('.dd-viewer-note'); return e && !e.classList.contains('hidden') ? e.textContent : ''; };
        x.loseContext(); await w(200); const said = /Restarting/.test(note()); x.restoreContext(); await w(1500); const t = v.time; v.play(); await w(700); v.pause(); v.seek(v.time);
        const c = document.createElement('canvas'), cv = document.querySelector('#viewerMount canvas'); c.width = 60; c.height = 40; const g = c.getContext('2d'); g.drawImage(cv, 0, 0, 60, 40); const d = g.getImageData(0, 0, 60, 40).data, seen = new Set(); for (let i = 0; i < d.length; i += 4) seen.add(d[i] >> 4 << 8 | d[i + 1] >> 4 << 4 | d[i + 2] >> 4);
        return [said, note() === '', v.time !== t, seen.size > 12, v._detail].join(); });
      check('dd computer: the 3D comes back by itself, simpler, if the computer stops it', back === 'true,true,true,true,1', back);
      await q.reload(); await q.waitForFunction(() => window.__ddViewer && __ddViewer.total > 0 && __ddViewer._ready); check('dd computer: and starts simpler next time', await q.evaluate(() => __ddViewer._detail === 1)); await q.close(); }
    const people = await p.evaluate(() => { const v = window.__ddViewer, n = {}, faces = new Set(); for (let s = 1; s <= 300; s++) { const l = v.randomLook(s); n[l.hairStyle] = (n[l.hairStyle] || 0) + 1; faces.add(l.face.map(x => x.toFixed(2)).join()); }
      return [Object.keys(n).sort().join(), Math.min(...Object.values(n)) >= 12, faces.size > 290, JSON.stringify(v.randomLook(77)) === JSON.stringify(v.randomLook(77))].join('|'); });
    check('dd phone: athletes vary in hair and face, and a routine number keeps its athlete', people === 'bun,bunLow,buzz,crop,curls,plait,pony,ponyHigh|true|true|true', people);
    const coach = await p.evaluate(() => { const v = window.__ddViewer, d = v._detail; v._setDetail(3); const a = v._coach; v._setDetail(1); const b = v._coach; v._setDetail(d); 
      const n = { female: 0, male: 0 }; for (let s = 1; s <= 400; s++) n[v.randomLook(s).coach.sex]++; const same = JSON.stringify(v.randomLook(77).coach) === JSON.stringify(v.randomLook(77).coach);
      return [a === 'female' || a === 'male', b === '', n.female > 140 && n.male > 140, same].join(); });
    check('dd phone: a woman or man coach stands by the trampoline (left out on a slow phone)', coach === 'true,true,true,true', coach);
    // the stands are drawn once and used again while the camera is still (they are most of the triangles), and they do show
    const hall = await p.evaluate(() => { const v = window.__ddViewer, gl = v._gl(), d = v._detail, was = gl.drawElementsInstanced, t = v.time; let n = 0; gl.drawElementsInstanced = function (m, c, y, o, k) { n += c / 3 * k; return was.call(gl, m, c, y, o, k); };
      const count = f => { n = 0; f(); return Math.round(n / 1000); }; v._setDetail(3); const still = count(() => { v.seek(1.2); v.seek(1.3); }), moved = count(() => { v._view(4, 5); v.seek(1.3); }); v._view(0, 5); v.seek(1.3);
      const c = document.createElement('canvas'), cv = document.querySelector('#viewerMount canvas'); c.width = 80; c.height = 60; const g = c.getContext('2d'); g.drawImage(cv, 0, 0, 80, 60); const px = g.getImageData(0, 14, 80, 16).data, seen = new Set(); for (let i = 0; i < px.length; i += 4) seen.add([px[i] >> 3, px[i + 1] >> 3, px[i + 2] >> 3].join());
      gl.drawElementsInstanced = was; v._setDetail(d); v.seek(t); return [still < 60, moved > 200, seen.size > 25, still, moved, seen.size].join(); });
    check('dd phone: the crowd is drawn once, not in every picture', hall.startsWith('true,true,true'), hall);
    const where = await p.evaluate(async () => { const v = window.__ddViewer, d = v._detail, out = []; v._setDetail(3);
      for (const k of ['DMT', 'TUM', 'TRA']) { document.querySelector('[data-disc="' + k + '"]').click(); await new Promise(r => setTimeout(r, 600)); out.push(k + (v._coach ? ' coach' : ' none')); } v._setDetail(d); return out.join(); });
    check('dd phone: the coach is there on double mini and trampoline, not on tumbling', where === 'DMT coach,TUM none,TRA coach', where);
    const line = await p.evaluate(() => { document.getElementById('btnReveal').click(); return [...document.querySelectorAll('.dd-skill')].map(r => { const i = r.querySelector('.dd-inputs').getBoundingClientRect(), a = r.querySelector('.dd-ans').getBoundingClientRect();
      return a.height > 0 && a.top >= i.top - 1 && a.bottom <= i.bottom + 1 && a.left >= i.right && a.right <= innerWidth; }).filter(x => !x).length; });
    check('dd phone: answers show on the same line as the boxes', line === 0, line + ' rows not');
    const vid = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), out = {};
      const ok = () => { const b = document.getElementById('viewerBox').getBoundingClientRect(), h = document.querySelector('.jg-header').getBoundingClientRect(); return b.top >= h.bottom - 1 && b.bottom <= innerHeight + 1 && !/INPUT|SELECT/.test(document.activeElement.tagName); };
      document.getElementById('btnCheck').click(); await w(100);
      for (const id of ['btnNext', 'btnGenerate2', 'btnGenerate']) { const b = document.getElementById(id); b.scrollIntoView({ block: 'center' }); await w(100); b.click(); await w(1000); out[id] = ok(); }
      window.scrollTo(0, 99999); const l = document.getElementById('ddLevel'); l.focus(); l.value = 'P2'; l.dispatchEvent(new Event('change')); await w(1000); out.level = ok(); return out; });
    check('dd phone: a new routine shows the whole video, with no answer box selected', Object.values(vid).every(Boolean), JSON.stringify(vid));
    check('dd phone: the 3D view rests while paused and draws while playing', draws.idle === 0 && draws.playing > 3, JSON.stringify(draws));
    await m.close();
  }

  // 3f2. Difficulty Trainer: double mini levels, the Pass 2 button, the menu, and links (a group of its own, so it runs beside 'dd')
  if (want('dd-links')) { const m = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
    await m.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ dd: 1 })); } catch (e) {} });
    // Double mini levels: the figure is the athlete the page names
    const mp = await m.newPage(); watch(mp); const wrong = [];
    for (const seed of [4, 5, 6]) for (const ath of ['female', 'male']) {
      await mp.goto(base + 'dd.html?d=DMT&lvl=1&seed=' + seed + '&ath=' + ath); await mp.waitForTimeout(700);
      const got = await mp.evaluate(() => { const v = window.__ddViewer, was = v.randomLook; let sex; v.randomLook = function (s, x) { sex = x; return was.apply(this, arguments); }; document.getElementById('optEasy').click(); v.randomLook = was; return sex + ' ' + (document.body.innerText.match(/\b(female|male) athlete/) || [])[1]; });
      if (got !== ath + ' ' + ath) wrong.push(seed + ' ' + ath + ': ' + got);
    }
    check('dd phone: double mini levels show the athlete they name', !wrong.length, wrong.join('; '));
    const titles = await mp.evaluate(() => [...document.querySelectorAll('.dd-skill')].map(r => r.querySelector('.dd-desc').textContent + (r.querySelector('.dd-num').offsetParent ? ' and a number' : '')).join());
    check('dd phone: double mini skills are titled Skill 1 and Skill 2, nothing more', titles === 'Skill 1,Skill 2,Skill 1,Skill 2', titles); await mp.close();
    // Two passes: the big button says "Pass 2" between them, and is a plain play button again after New routine or dragging the time bar (owner, 24 Dec 2026)
    const p2 = await m.newPage(); watch(p2); await p2.goto(base + 'dd.html?d=DMT&min=3&max=6&pair=1&seed=5'); await p2.waitForTimeout(900);
    const big = () => p2.evaluate(() => { const b = document.getElementById('vBig'); return [b.textContent.trim(), b.classList.contains('dd-big-label'), b.classList.contains('hidden')].join() + ' ' + document.getElementById('vSkill').textContent; });
    // from just before the stop: a slow computer moves the video on by at most 0.05 s a picture
    const toBreak = async () => { await p2.evaluate(() => { const v = window.__ddViewer; v.seek(v.breaks[0] - 0.02); v.setSpeed(1); v.play(); }); await p2.waitForSelector('#vBig.dd-big-label', { timeout: 20000 }); return big(); };
    const pass2 = [await toBreak()]; await p2.click('#btnGenerate'); await p2.waitForTimeout(500); pass2.push(await big());
    pass2.push(await toBreak()); await p2.evaluate(() => { const s = document.getElementById('vScrub'); s.value = 100; s.dispatchEvent(new Event('input')); }); pass2.push(await big());
    check('dd phone: the Pass 2 button goes with a new routine', pass2[0] === 'Pass 2,true,false Ready for pass 2' && pass2[1] === ',false,false Ready', pass2.join(' | '));
    check('dd phone: the Pass 2 button goes when the time bar is moved', /^Pass 2,true,false/.test(pass2[2]) && /^,false,false/.test(pass2[3]), pass2.join(' | '));
    const left = {};
    for (const [name, go] of [['tumbling', () => p2.click('[data-disc="TUM"]')], ['trampoline', () => p2.click('[data-disc="TRA"]')], ['a DD range', () => p2.selectOption('#ddLevel', 'P1')]]) {
      await p2.goto(base + 'dd.html?d=DMT&min=3&max=6&pair=1&seed=5'); await p2.waitForTimeout(900);
      const was = await toBreak(); await go(); await p2.waitForTimeout(700); left[name] = /^Pass 2,true,false/.test(was) ? await big() : 'no stop: ' + was;
    }
    check('dd phone: the Pass 2 button goes when the discipline or DD range changes', Object.values(left).every(x => x === ',false,false Ready'), JSON.stringify(left)); await p2.close();
    // Level 1 to 3 tumbling: opened from a link (levels are off the menu), answered by name, and the link opens the same pass
    const lp = await m.newPage(); watch(lp); await lp.goto(base + 'dd.html?d=TUM&seed=3&min=3&max=6'); await lp.waitForTimeout(900);
    const tops = await lp.evaluate(async () => { const out = []; for (const b of document.querySelectorAll('[data-disc]')) { b.click(); await new Promise(r => setTimeout(r, 500)); out.push(document.querySelector('#ddLevel option').value); } return out.join(); });
    check('dd: real competition routines are first in the list on every discipline', tops === 'R,R,R', tops);
    // ALP levels are off the menu (owner, Dec 2026): links to one still open it, and a level saved before gives real routines
    const menu = await lp.evaluate(async () => { const out = []; for (const b of document.querySelectorAll('[data-disc]')) { b.click(); await new Promise(r => setTimeout(r, 400)); out.push([...document.querySelectorAll('#ddLevel option')].filter(o => /^L/.test(o.value)).length + '/' + document.querySelectorAll('#ddLevel option').length); } return out.join(); });
    check('dd: no ALP levels in the menu on any discipline', menu === '0/7,0/6,0/6', menu);
    const saved = [];
    for (const d of ['TRA', 'DMT', 'TUM']) {
      await lp.evaluate(d => localStorage.setItem(JudgleStorage.KEYS.ddPrefs, JSON.stringify({ disc: d, routine: 2, [d]: { level: 3, min: '5', max: '8' } })), d);
      await lp.goto(base + 'dd.html'); await lp.waitForTimeout(700);
      saved.push(await lp.evaluate(() => [document.getElementById('ddLevel').value, document.getElementById('quizTitle').textContent, /real=1/.test(location.search)].join('|')));
    }
    check('dd: a saved level falls back to real routines', saved.every(x => /^R\|Real competition (routine|passes|pass)\|true$/.test(x)), saved.join(' ; '));
    const links = [];
    for (const q of ['d=TRA&lvl=5&rt=2&seed=9&ath=female', 'd=DMT&lvl=4&seed=9&ath=male', 'd=TRA&min=5&max=8&seed=42&ath=female', 'd=TRA&min=5&max=8&seed=42&ath=female&v=2']) {
      await lp.goto(base + 'dd.html?' + q); await lp.waitForTimeout(700);
      links.push(await lp.evaluate(q => [location.search === '?' + q, document.getElementById('ddLevel').selectedOptions[0].textContent].join(), q));
    }
    await lp.selectOption('#ddLevel', 'P1'); await lp.waitForTimeout(500); links.push(await lp.evaluate(() => [/&v=2$/.test(location.search), document.querySelectorAll('#ddLevel option').length].join()));
    check('dd: old links keep their routine and level, new ones say v=2', /^true,Level 5 · 2nd routine;true,Level 4;true,Intermediate.*;true,Intermediate.*;true,7$/.test(links.join(';')), links.join(';'));
    await lp.goto(base + 'dd.html?d=TUM&lvl=3&rt=2&seed=3&ath=female'); await lp.waitForTimeout(900);
    const wideNow = () => lp.evaluate(() => document.documentElement.scrollWidth - innerWidth), named = ['round off', 'half turn step out', '(', 'flic', 'straight jump'], boxes = await lp.$$('#skills .dd-code');
    for (let i = 0; i < boxes.length; i++) await boxes[i].fill(named[i] || '');
    const lvl = { n: boxes.length, url: lp.url(), wide: await wideNow() };
    await lp.click('#btnCheck'); await lp.waitForTimeout(300);
    lvl.score = await lp.textContent('.dd-score'); lvl.wideAfter = await wideNow();
    check('dd phone: Level 3 tumbling pass 2 is answered by name', lvl.n === 5 && /Skills 5\/5/.test(lvl.score) && lvl.wide <= 0 && lvl.wideAfter <= 0, JSON.stringify(lvl));
    await lp.goto(lvl.url); await lp.waitForTimeout(900);
    const again = await lp.evaluate(() => [document.getElementById('ddLevel').value, document.querySelectorAll('#skills .dd-code').length].join());
    check('dd phone: the link to a tumbling level opens that pass', again === 'L3-2,5', again + ' ' + lvl.url); await lp.close();
    await m.close();
  }

  // 3g. Difficulty Trainer travel (trampoline): landings stay on the bed, sometimes leave the box, and don't yo-yo
  //     from one end to the other (Dec 2026)
  if (want('dd-travel')) { const m = await browser.newContext({ viewport: { width: 1100, height: 850 } });
    await m.addInitScript(() => {
      try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ dd: 1 })); } catch (e) {}
      window.__ddv = []; let real;
      Object.defineProperty(window, 'DDViewer', { configurable: true, get() { return real; },
        set(x) { const c = x.create; x.create = function () { const v = c.apply(this, arguments); window.__ddv.push(v); return v; }; real = x; } });
    });
    let n = 0, out = 0, off = 0, yoyo = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const p = await m.newPage(); watch(p);
      await p.goto(base + 'dd.html?d=TRA&seed=' + seed + '&min=6&max=9'); await p.waitForTimeout(700);
      const xs = await p.evaluate(() => { const v = window.__ddv[window.__ddv.length - 1]; v.pause(); return v.skills.map(sk => { const a = v._at(sk.start + 0.01); return [a.x, a.z]; }); });
      let prev = null;
      for (let i = 1; i < xs.length; i++) {
        const [x, z] = xs[i], dx = x - xs[i - 1][0]; n++;
        if (Math.abs(x) > 1.075 || Math.abs(z) > 0.54) out++;
        if (Math.abs(x) > 1.6 || Math.abs(z) > 0.8) off++;
        if (prev !== null && Math.abs(dx) > 0.6 && Math.abs(prev) > 0.6 && Math.sign(dx) !== Math.sign(prev)) yoyo++;
        prev = dx;
      }
      await p.close();
    }
    check('dd travel: landings stay on the bed, some outside the box, no end-to-end yo-yo', off === 0 && out > 0 && out < n * 0.3 && yoyo === 0, JSON.stringify({ n, out, off, yoyo }));
    await m.close();
  }

  // 3a. Results Integrity: event picker, flags from the fixture event, Reviewed button, polling
  // Electronic Judging, Difficulty: codes written by hand on a phone-size pad
  if (want('rtinput-dd')) { const H = require('./hand.js'); const c = await browser.newContext({ viewport: { width: 360, height: 740 } }); const p = await c.newPage(); watch(p); p.on('dialog', d => d.accept());
    await p.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ rtinput: 1 })); } catch (e) {} });
    await p.goto(base + 'rtinput.html'); H.seed(11);
    check('rtinput-dd: opens on Execution, as before', await p.isVisible('#execSetup') && !(await p.isVisible('#ddSetup')));
    await p.click('#roleDdCard'); check('rtinput-dd: Difficulty shows its own setup', await p.isVisible('#ddStart') && !(await p.isVisible('#execSetup')));
    const write = async code => { const n = await p.textContent('#ddStatus'), B = await p.locator('#ddCanvas').boundingBox();
      for (const s of H.write(code, .2)) { const at = q => [B.x + q[0], B.y + 60 + q[1]]; await p.mouse.move(...at(s.pts[0])); await p.mouse.down(); for (const q of s.pts.slice(1)) await p.mouse.move(...at(q)); await p.mouse.up(); }
      await p.waitForFunction(x => document.getElementById('ddStatus').textContent !== x || !document.getElementById('reviewScreen').classList.contains('hidden'), n, { timeout: 8000 }); };
    const codes = () => p.$$eval('#reviewList .dd-code', xs => xs.map(x => x.value).join(' ')), vals = () => p.$$eval('#reviewList .dd-val', xs => xs.map(x => x.firstChild.textContent).join(' '));
    await p.click('#ddStart'); check('rtinput-dd: the pad fills the screen', (await p.locator('#ddCanvas').boundingBox()).height > 650);
    for (const w of ['001<', '11<', '001<', '30/', '51<', 'o']) await write(w);
    await p.click('#btnFinishRoutine');
    check('rtinput-dd: doubles, triples, back landings and jumps are read', await codes() === '12001< 811< 12001< 30/ 51< o', await codes());
    check('rtinput-dd: a repeat counts 0', await vals() === '2.0 1.5 0.0 0.3 0.7 0.1' && await p.textContent('#ddTotal') === '4.6', await vals());
    await p.click('#reviewList [data-on-click*=ddNotRepeat]'); check('rtinput-dd: Not a repeat counts it', await p.textContent('#ddTotal') === '6.6', await p.textContent('#ddTotal'));
    await p.fill('#reviewList .dd-code >> nth=1', '31<'); await p.press('#reviewList .dd-code >> nth=1', 'Enter');
    await p.click('#reviewList [data-on-click*=ddMine]'); check('rtinput-dd: a judge\'s own slip isn\'t learned from', (await codes()).split(' ')[1] === '831<' && await p.evaluate(() => !localStorage.getItem('judgle_dd_learnt')));
    await p.click('#reviewList .dd-add'); check('rtinput-dd: a missing skill shows by the total', await p.textContent('#ddMissing') === '1 skill missing');
    await p.fill('#reviewList .dd-code >> nth=6', '41/'); await p.press('#reviewList .dd-code >> nth=6', 'Enter');
    check('rtinput-dd: a typed 41/ is the single', await p.textContent('#ddTotal') === '7.4' && !(await p.locator('#ddMissing').count()), await p.textContent('#ddTotal'));
    check('rtinput-dd: no sideways scrolling on Review', await p.evaluate(() => document.getElementById('reviewList').scrollWidth <= document.getElementById('reviewList').clientWidth));
    await p.click('text=Confirm & Next Routine'); check('rtinput-dd: next routine starts with an empty pad', await p.isVisible('#ddScreen') && /first skill/.test(await p.textContent('#ddStatus')));
    // unfinished routine, undo
    await write('01<'); await write('22/'); await p.click('#btnUndo'); await p.reload();
    check('rtinput-dd: an unfinished routine is offered again', /TRP difficulty, 1 of 10/.test(await p.textContent('#resumeInfo')), await p.textContent('#resumeInfo'));
    await p.click('text=Discard');
    // double mini and tumbling end by themselves
    await p.click('#discDmtCard'); await p.click('#ddStart'); await write('01<'); await write('22/'); await p.waitForSelector('#reviewScreen', { state: 'visible', timeout: 9000 });
    check('rtinput-dd: a double mini pass', await codes() === '801< 822/', await codes());
    await p.click('text=Change Input Method'); await p.click('#discTumCard'); await p.click('#ddStart'); await write('(f00/^^^f22/'); await p.waitForSelector('#reviewScreen', { state: 'visible', timeout: 12000 });
    check('rtinput-dd: a tumbling pass is read as one string', await codes() === '( F 00/ ^ ^ ^ F 22/', await codes());
    // log: difficulty and execution side by side
    await p.click('text=Change Input Method'); await p.click('#roleExecCard'); await p.click('#discDmtCard'); await p.click('text=Start Grid Judging'); for (let i = 0; i < 3; i++) await p.click('#zone2');
    check('rtinput-dd: execution still works after it', await p.isVisible('#execBanner') && await p.textContent('#totalDeductDisplay') === '0.6');
    await p.click('#btnNavPrev'); check('rtinput-dd: a logged difficulty routine opens from an execution one', await p.isVisible('#ddBanner') && /22\/$/.test(await codes()));
    await p.click('#btnNavNext'); check('rtinput-dd: and back', await p.isVisible('#execBanner') && await p.textContent('#totalDeductDisplay') === '0.6');
    const csv = await p.evaluate(() => new Promise(r => { const real = URL.createObjectURL; URL.createObjectURL = b => { b.text().then(r); URL.createObjectURL = real; return 'blob:x'; }; HTMLAnchorElement.prototype.click = () => {}; exportLogCSV(); }));
    check('rtinput-dd: the export has both kinds', /Difficulty,7\.4,/.test(csv) && /,Execution,/.test(csv) && csv.trim().split('\n').length === 5, csv);
    // the time from the last skill being read to Review. close: as if the two were begun at the same moment, so one could be half a skill
    await p.evaluate(() => { const f = DDInk.writer; DDInk.writer = function (a, o) { const c = o.changed, w = f.apply(this, arguments); o.changed = es => { if (window.__close && es[1]) es[1].strokes[0].t0 = es[0].strokes[0].t0; window.__read = performance.now(); c(es); }; return w; };
      const g = window.finishRoutineEarly; window.finishRoutineEarly = function () { window.__wait = performance.now() - window.__read; g.apply(this, arguments); }; });
    const wait = async close => { await p.click('text=Change Input Method'); await p.click('#roleDdCard'); await p.click('#discDmtCard'); await p.evaluate(c => { window.__close = c; }, close); await p.click('#ddStart');
      await write('01<'); await p.waitForTimeout(600); await write('22/'); await p.waitForSelector('#reviewScreen', { state: 'visible', timeout: 9000 }); return p.evaluate(() => Math.round(window.__wait)); };
    const now = await wait(false), later = await wait(true);
    check('rtinput-dd: it ends as soon as the last skill is read, but waits when a pause may have split a skill', now < 300 && later > 1200, now + ' ' + later);
    // teaching
    await p.click('text=Change Input Method'); await p.click('#roleDdCard'); await p.click('#discTrpCard'); await p.click('#ddTeach');
    for (const m of ['-', '1', '2', '3', '4', '5', 'o', '<', '/']) for (let i = 0; i < 2; i++) { const t = await p.textContent('#ddPrompt'), B = await p.locator('#ddCanvas').boundingBox();
      for (const s of H.mark(m, .2, 0)) { const at = q => [B.x + q[0], B.y + 40 + q[1]]; await p.mouse.move(...at(s.pts[0])); await p.mouse.down(); for (const q of s.pts.slice(1)) await p.mouse.move(...at(q)); await p.mouse.up(); }
      await p.waitForFunction(x => !document.getElementById('setupScreen').classList.contains('hidden') || document.getElementById('ddPrompt').textContent !== x, t); }
    check('rtinput-dd: taught marks are kept', /knows your writing/.test(await p.textContent('#ddTaught')) && await p.evaluate(() => JSON.parse(localStorage.getItem('judgle_ddpad_marks')).length) === 18);
    await c.close(); }

  // Difficulty Trainer, Write it by hand: the codes are written with the mouse while the picture is held still, as drawing it on a
  // slow machine would split the marks
  if (want('dd-write')) { const H = require('./hand.js'); H.seed(5); const c = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }); const p = await c.newPage(); watch(p); p.on('dialog', d => d.accept());
    await p.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ dd: 1 })); } catch (e) {} });
    const loaded = () => p.waitForFunction(() => window.__ddViewer && window.__ddViewer.skills.length, null, { timeout: 30000 }), txt = s => p.textContent(s);
    const open = async q => { await p.goto(base + 'dd.html?' + q); await loaded(); };
    const answers = async q => { await open(q); await p.click('#btnReveal'); const a = await p.$$eval('.dd-ans b', xs => xs.map(x => x.textContent.replace(/ \(.*$/, ''))); await open(q); return a; };
    const hand = code => { const s = code.replace(/F/g, 'f').replace(/^(?:12(?=\d{3})|8(?=\d\d)|4(?=\d))/, ''); return s === '01' ? '0/' : s; };
    const hold = () => p.evaluate(() => window.__ddViewer.pause()), play = () => p.evaluate(() => window.__ddViewer.play()), playing = () => p.waitForFunction(() => window.__ddViewer.time > 0.05, null, { timeout: 30000 });
    const seek = (i, by) => p.evaluate(([i, by]) => { const v = window.__ddViewer; v.seek(v.skills[i].end + by); }, [i, by]);
    const draw = async st => { const B = await p.locator('#writeCanvas').boundingBox(); for (const s of st) { const at = q => [B.x + q[0], B.y + 20 + q[1] * .9]; await p.mouse.move(...at(s.pts[0])); await p.mouse.down(); for (const q of s.pts.slice(1)) await p.mouse.move(...at(q)); await p.mouse.up(); } };
    const write = async code => { const n = await txt('#writeCount'); await draw(H.write(code, .2)); await p.waitForFunction(x => document.getElementById('writeCount').textContent !== x, n, { timeout: 8000 }); };
    const ended = () => p.waitForSelector('#writeLive', { state: 'hidden', timeout: 30000 }).then(() => true, () => false), boxes = () => p.$$eval('.dd-code', xs => xs.map(x => x.value + (x.classList.contains('ok') ? '' : '*')).join(' '));

    const TRA = 'd=TRA&real=1&seed=5&ath=female', a = await answers(TRA);
    check('dd-write: offered on a touch screen', await p.isVisible('#btnWrite'));
    await p.click('#btnWrite'); await playing();
    const v = await p.locator('#viewerMount canvas').boundingBox(), d = await p.locator('#writeCanvas').boundingBox();
    check('dd-write: the routine is above the pad, both on screen', v.height > 300 && d.height > 250 && d.y >= v.y + v.height - 1 && d.y + d.height <= 741, JSON.stringify([v, d]));
    await hold();
    for (let i = 0; i < 10; i++) { if (i === 4) continue; await seek(i, -0.05); await write(i === 2 ? '31o' : hand(a[i])); }        // one missed, one wrong
    await play();                                                // nine written, so it waits for the landing
    check('dd-write: the routine ends by itself soon after the last skill', await ended() && await p.evaluate(() => window.__ddViewer.total - window.__ddViewer.time) > 0.1);
    check('dd-write: the 3D view goes back to its place', await p.evaluate(() => document.querySelector('#viewerStage').firstElementChild.id === 'viewerMount') && await p.isVisible('#vBig'));
    const want9 = a.map((x, i) => i === 2 ? '831o*' : i === 4 ? '*' : x).join(' ');
    check('dd-write: a missed skill doesn\'t make the rest wrong', await boxes() === want9, await boxes() + ' wanted ' + want9);
    check('dd-write: codes right, reading and total are shown', /^8 of 10DD codes right9 of 9read as you wrote/.test(await txt('#writeScore')) && /your DD, 1 missing/.test(await txt('#writeScore')), await txt('#writeScore'));
    await p.click('#skills [data-write=mine]');
    check('dd-write: My mistake keeps the reading', /Your mistake: you wrote 31o/.test(await txt('#skills')) && /9 of 9read/.test(await txt('#writeScore')), await txt('#writeScore'));
    await p.click('#skills [data-write=undo]'); await p.click('#skills [data-write=misread]');
    check('dd-write: Misread puts the answer in and counts against the reading', /^9 of 10DD codes right8 of 9read/.test(await txt('#writeScore')), await txt('#writeScore'));
    await p.fill('.dd-code >> nth=0', '831o'); await p.press('.dd-code >> nth=0', 'Tab');
    check('dd-write: a right answer can be changed to what was really written', /^8 of 10DD codes right7 of 9read/.test(await txt('#writeScore')) && (await boxes()).startsWith('831o*') && /you wrote 31o/.test(await txt('#skills')), await txt('#writeScore'));
    check('dd-write: no sideways scrolling', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.click('#btnWriteNext'); await playing();
    check('dd-write: Write the next one starts a new routine', await p.isVisible('#writeLive') && !(await p.locator('.dw-ink').count())); await p.click('#writeStop');
    check('dd-write: Finish with nothing written marks nothing', !(await p.isVisible('#writeLive')) && !(await p.isVisible('#writeScore')));

    // all ten written: it ends at once, even before the last landing, but not when the tenth came too soon to be skill 10
    await open(TRA); await p.click('#btnWrite'); await playing(); await hold();
    for (let i = 0; i < 9; i++) { await seek(i, -0.05); await write(hand(a[i])); }
    await write('1/'); await p.waitForTimeout(600); const early = await p.isVisible('#writeLive');
    await seek(9, -0.3); await draw(H.write(hand(a[9]), .2)); await p.waitForSelector('#writeLive', { state: 'hidden', timeout: 5000 }).catch(() => {});
    check('dd-write: with every skill written it ends at the pause, before the landing', early && !(await p.isVisible('#writeLive')) && await p.evaluate(() => window.__ddViewer.time < window.__ddViewer.skills[9].end), early);
    // routines from the old DD Pad are learned from once, not at every tap
    const studied = await p.evaluate(() => { const K = JudgleStorage.KEYS, t = JudgleStorage.getJSON(K.ddPadTries, []), old = Object.assign({}, t[0], { id: 1 }); delete old.disc; old.entries = old.entries.filter(e => e.code); JudgleStorage.setJSON(K.ddPadTries, [old]);
      let n = 0; const f = DDPadRules.learn; DDPadRules.learn = function () { n++; return f.apply(this, arguments); }; DDInk.known(); DDInk.known(); DDPadRules.learn = f; JudgleStorage.setJSON(K.ddPadTries, t); return n; });
    check('dd-write: an old DD Pad routine is studied once', studied === 1, studied);

    // double mini: the video stops between the passes, and goes on by itself
    const DMT = 'd=DMT&real=1&seed=4', b = await answers(DMT); await p.click('#btnWrite'); await playing(); await hold();
    for (const i of [0, 1]) { await seek(i, -0.05); await write(hand(b[i])); }
    await seek(1, 0.01); await play(); await p.waitForFunction(() => /Pass 2/.test(document.getElementById('writeCount').textContent), null, { timeout: 30000 });
    await p.evaluate(() => window.__ddViewer.seek(window.__ddViewer.breaks[0] - 0.05));      // skip most of the wait: a slow machine takes too long over it
    await p.waitForFunction(() => window.__ddViewer.time > window.__ddViewer.breaks[0] + 0.02, null, { timeout: 30000 }); await hold();
    for (const i of [2, 3]) { await seek(i, -0.05); await write(hand(b[i])); }
    await play(); await ended(); check('dd-write: two double mini passes', await boxes() === b.join(' '), await boxes() + ' wanted ' + b.join(' '));

    // tumbling: one string for the pass
    const TUM = 'd=TUM&real=1&seed=3&ath=male', t = await answers(TUM); await p.click('#btnWrite'); await playing(); await hold(); await seek(7, -0.05); await write(t.map(hand).join(''));
    await play(); await ended(); check('dd-write: a tumbling pass', await boxes() === t.join(' '), await boxes() + ' wanted ' + t.join(' '));
    check('dd-write: routines are kept, for Save my writing', await p.evaluate(() => JSON.parse(localStorage.getItem('judgle_ddpad_tries')).length) === 4);

    // teaching, and where it isn't offered
    await p.click('#writeOptions summary'); await p.selectOption('#writePause', '700'); await open(TRA); await p.click('#writeOptions summary'); check('dd-write: the pause is remembered', await p.inputValue('#writePause') === '700');
    await p.click('#writeTeach');
    for (const m of ['-', '1', '2', '3', '4', '5', 'o', '<', '/']) for (let i = 0; i < 2; i++) { const s = await txt('#writePrompt'); await draw(H.mark(m, .2, 0));
      await p.waitForFunction(x => document.getElementById('writeLive').classList.contains('hidden') || document.getElementById('writePrompt').textContent !== x, s); }
    check('dd-write: taught marks are kept', /knows your marks/.test(await txt('#writeAbout')) && await p.evaluate(() => JSON.parse(localStorage.getItem('judgle_ddpad_marks')).length) === 18);
    await open('d=TUM&lvl=3&rt=2&seed=3&ath=female'); check('dd-write: not offered for skills answered by name', !(await p.isVisible('#btnWrite')));
    await p.goto(base + 'ddpad.html'); await p.waitForURL(/dd\.html/, { timeout: 10000 }); check('dd-write: the old DD Pad address opens the trainer', /\/dd\.html/.test(p.url()));
    await c.close();
    const m = await browser.newContext({ viewport: { width: 1100, height: 850 } }), q = await m.newPage(); watch(q); await q.goto(base + 'dd.html'); await q.waitForTimeout(500);
    check('dd-write: not shown without a touch screen', !(await q.isVisible('#btnWrite'))); await m.close(); }

  if (want('integrity')) { const ic = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    await ic.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ integrity: 1 })); } catch (e) {} });
    const p = await ic.newPage(); watch(p); await p.goto(base + 'integrity.html'); await p.waitForSelector('.ig-event', { timeout: 5000 }).catch(() => {});
    const evs = await p.$$eval('.ig-event-name', e => e.map(x => x.textContent));
    check('integrity: picker lists current Australian trampoline events only', evs.indexOf('Test Clubs Invitational') > -1 && evs.indexOf('GBR Open') < 0 && evs.indexOf('Some Rhythmic Cup') < 0, evs.join('|'));
    const meta = await p.textContent('.ig-event[data-id="11111111-2222-4333-8444-555555555555"] .ig-event-meta');
    check('integrity: picker shows the host', /^Gymnastics Australia · /.test(meta), meta);
    await p.check('#showAll'); const allEvs = await p.$$eval('.ig-event-name', e => e.map(x => x.textContent));
    check('integrity: "other countries" shows overseas events', allEvs.indexOf('GBR Open') > -1, allEvs.join('|')); await p.uncheck('#showAll');
    await p.fill('#eventSearch', 'state champs');
    const old = await p.$$eval('.ig-event-name', e => e.map(x => x.textContent));
    check('integrity: search finds older events', old.join('|') === 'Old State Champs 2019', old.join('|'));
    await p.fill('#eventSearch', ''); await p.click('.ig-event[data-id="11111111-2222-4333-8444-555555555555"]'); await p.waitForSelector('.ig-issue', { timeout: 5000 }).catch(() => {});
    const counts = await p.evaluate(() => ['countHigh', 'countMedium', 'countInfo', 'countChecked'].map(id => document.getElementById(id).textContent).join(','));
    check('integrity: fixture event gives 33 red, 19 orange, 3 info, 274 routines', counts === '33,19,3,274', counts);
    check('integrity: event id goes into the address', /event=11111111-2222-4333-8444-555555555555/.test(p.url()), p.url());
    check('integrity: title from Sporttech', (await p.textContent('#eventTitle')).trim() === 'Test Clubs Invitational ↗', await p.textContent('#eventTitle'));
    const links = await p.$$eval('#issues .ig-st-link', e => e.map(a => a.href + '|' + a.target));
    check('integrity: every flag links to its round in Sporttech', links.length >= 30 && links.every(h => /^https:\/\/sporttech\.io\/events\/11111111-2222-4333-8444-555555555555\/ovs\/stages\/\d+\|_blank$/.test(h)), links[0]);
    check('integrity: auto refresh on for a live event', await p.isChecked('#autoRefresh'), 'unchecked');
    const hot = await p.$$eval('#issues .ig-issue', e => e.slice(0, 2).map(x => (x.querySelector('.ig-hot') || {}).textContent + '|' + (x.querySelector('.ig-impact.hot') ? 'impact' : '')));
    check('integrity: flags that change the final or medals come first, tagged', hot.slice().sort().join(',') === 'Affects medals|impact,Affects the final|impact', hot.join(','));
    check('integrity: place shown on flags', /Place 8 of 10 · finals cut-off 8/.test(await p.textContent('#issues')), 'no place line');
    const setupLinks = await p.$$eval('#setup .ig-issue .ig-st-link', e => e.map(x => x.href));
    check('integrity: event set-up group lists 6 round problems, linked to their rounds', setupLinks.length === 6 && setupLinks.every(h => /\/ovs\/stages\/\d+$/.test(h)) && !(await p.$eval('#setupBox', e => e.classList.contains('hidden'))), setupLinks.length);
    const shown = await p.$$eval('#issues .ig-issue', e => e.length);
    check('integrity: info hidden by default (46 flags shown)', shown === 46, shown);
    await p.click('#issues .ig-ack'); await p.waitForTimeout(100);
    const after = await p.evaluate(() => [document.getElementById('countHigh').textContent, document.querySelectorAll('#issues .ig-issue').length].join(','));
    check('integrity: Reviewed moves a flag out of the open list', after === '32,45', after);
    const cov = await p.textContent('#coverageSummary');
    check('integrity: coverage says 23 of 27 competitions have DD rules', cov === '23 of 27 with DD rules', cov);
    const fulls = sporttechHits.full; await p.selectOption('#pollSelect', '10'); await p.click('#btnRefresh'); await p.waitForTimeout(600);
    check('integrity: Check now downloads the whole event again', sporttechHits.full === fulls + 1, (sporttechHits.full - fulls) + ' downloads');
    const h0 = sporttechHits.head, f0 = sporttechHits.full, l0 = sporttechHits.light; await p.waitForTimeout(10800);
    check('integrity: polls with HEAD and downloads nothing when unchanged', sporttechHits.head > h0 && sporttechHits.full === f0 && sporttechHits.light === l0,
      (sporttechHits.head - h0) + ' HEAD, ' + (sporttechHits.full - f0) + ' full, ' + (sporttechHits.light - l0) + ' light');
    sporttechVersion = 2; const s0 = sporttechHits.stage; await p.waitForTimeout(10800);
    const upd = await p.evaluate(() => [document.getElementById('countHigh').textContent, document.getElementById('resolvedCount').textContent].join(','));
    check('integrity: a corrected score refetches only its round and clears the flag', sporttechHits.stage - s0 === 1 && sporttechHits.full === f0 && upd === '31,1',
      (sporttechHits.stage - s0) + ' rounds, ' + (sporttechHits.full - f0) + ' full, counts ' + upd);
    const o = await ic.newPage(); watch(o); await o.goto(base + 'integrity.html?event=aaaaaaaa-2222-4333-8444-555555555555');
    await o.waitForSelector('.ig-issue', { timeout: 5000 }).catch(() => {}); await o.waitForTimeout(1500);
    const ost = await o.textContent('#statusText');
    check('integrity: finished event loads once with auto refresh off', !(await o.isChecked('#autoRefresh')) && /auto refresh off \(event finished\)/.test(ost) && sporttechHits.oldHead === 1, ost + ' / ' + sporttechHits.oldHead + ' HEAD');
    await o.check('#autoRefresh'); await o.waitForTimeout(600);
    check('integrity: ticking auto refresh starts polling again', /next in \d+s/.test(await o.textContent('#statusText')) && sporttechHits.oldHead >= 2, await o.textContent('#statusText'));
    await o.close();
    const m = await ic.newPage(); await m.setViewportSize({ width: 390, height: 844 }); await m.goto(p.url()); await m.waitForSelector('.ig-issue', { timeout: 5000 }).catch(() => {});
    const over = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check('integrity: dashboard with flags fits a 390px phone', over <= 1, over + 'px over');
    await ic.close(); }

  // 3c. AGC Qualification: two fixture events from the address, athletes matched across them
  if (want('events')) { const qc = await browser.newContext({ viewport: { width: 1100, height: 900 }, acceptDownloads: true });
    await qc.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ qualify: 1 })); } catch (e) {} });
    const p = await qc.newPage(); watch(p);
    const qurl = base + 'qualify.html?events=aaaaaaaa-0000-4000-8000-000000002026,bbbbbbbb-0000-4000-8000-000000002027&year=2027';
    await p.goto(qurl);
    await p.waitForSelector('.qa-person', { timeout: 5000 }).catch(() => {});
    const counts = await p.evaluate(() => ['countQualified', 'countCheck', 'countNone', 'countPeople'].map(id => document.getElementById(id).textContent).join(','));
    check('qualify: fixture gives 12 qualified, 3 to check, 4 not, 19 athletes (Level 4 hidden)', counts === '12,3,4,19', counts);
    check('qualify: each event downloaded once', sporttechHits.qualify === 2, sporttechHits.qualify);
    const names = () => p.$$eval('.qa-person .qa-sum strong', e => e.map(x => x.textContent).join('|'));
    check('qualify: Everyone is the default (19 athletes listed)', (await p.$$eval('.qa-person', e => e.length)) === 19 &&
      await p.$eval('[data-status="all"]', e => e.classList.contains('on')), await p.$$eval('.qa-person', e => e.length));
    check('qualify: Level 4 athlete hidden', !/Jo Four/.test(await names()) && await p.textContent('#cantCount') === '(1)', await p.textContent('#cantCount'));
    await p.check('#showCant');
    check('qualify: Include those who can\'t qualify brings them back', /Jo Four/.test(await names()) && await p.textContent('#countPeople') === '20', await p.textContent('#countPeople'));
    await p.uncheck('#showCant');
    await p.click('[data-status="in"]');
    const people = await names();
    check('qualify: by athlete, alphabetical (15 qualified or to check)', people === 'Alice Ace|Ben Level|Cara Cross|Dan Senior|Eve Jun|Finn Tum|Gus Mixed|Hana Guess|Ivy Twin|Matthew French|Matthew French|Mia Final|Ola Both|Una Single|Zoe Smith', people);
    const ben = await p.$eval('.qa-person:has-text("Ben Level")', e => e.textContent);
    check('qualify: Ben matched across both events, National 7, born 2010, hosts shown', /National 7/.test(ben) && /born 2010/.test(ben) && /Events by Australia, QLD/.test(ben), ben.slice(0, 160));
    check('qualify: condensed by default (cards closed, badge per discipline)', (await p.$$eval('.qa-card[open]', e => e.length)) === 0 &&
      /TRP National 7/.test(await p.$eval('.qa-person:has-text("Ben Level") .qa-badges', e => e.textContent)), await p.$$eval('.qa-card[open]', e => e.length));
    await p.click('.qa-person:has-text("Ben Level") .qa-sum');
    check('qualify: tap opens the card', await p.$eval('.qa-person:has-text("Ben Level") .qa-card', e => e.open && e.querySelector('.qa-disc').offsetHeight > 0), 'not open');
    await p.click('.qa-person:has-text("Ben Level") .qa-disc summary');
    check('qualify: tap a discipline shows its routines', await p.$eval('.qa-person:has-text("Ben Level") .qa-disc', e => e.open && e.querySelector('.qa-detail').offsetHeight > 0), 'not open');
    // Tap and filter in the same moment (before the browser's toggle event): nothing should close
    await p.evaluate(() => {
      document.querySelector('.qa-person[data-key^="hana"] .qa-sum').click();
      const i = document.getElementById('nameFilter'); i.value = 'a'; i.dispatchEvent(new Event('input'));
      i.value = ''; i.dispatchEvent(new Event('input'));
    });
    check('qualify: open cards stay open while filtering', await p.$eval('.qa-person:has-text("Ben Level") .qa-disc', e => e.open) &&
      await p.$eval('.qa-person[data-key^="hana"] .qa-card', e => e.open), 'closed');
    await p.click('#btnExpand');
    check('qualify: expand all', (await p.$$eval('.qa-card:not([open])', e => e.length)) === 0, await p.$$eval('.qa-card:not([open])', e => e.length));
    await p.click('#btnExpand');
    check('qualify: collapse all', (await p.$$eval('.qa-card[open]', e => e.length)) === 0, await p.$$eval('.qa-card[open]', e => e.length));
    await p.selectOption('#hostFilter', 'QLD');
    check('qualify: host filter (QLD)', await names() === 'Ben Level|Finn Tum|Matthew French|Ola Both|Zoe Smith', await names());
    await p.selectOption('#hostFilter', 'all');

    await p.selectOption('#clubFilter', 'bounce club');
    check('qualify: club filter', await names() === 'Ben Level|Gus Mixed|Zoe Smith', await names());
    const clubCounts = await p.evaluate(() => ['countQualified', 'countCheck', 'countNone', 'countPeople'].map(id => document.getElementById(id).textContent).join(','));
    check('qualify: counts follow the filters (Bounce Club: 2 qualified, 1 to check, 0 not, 3 athletes)', clubCounts === '2,1,0,3', clubCounts);
    await p.selectOption('#clubFilter', 'all');
    // Event filter: athletes at the state event, and what each met there
    await p.selectOption('#eventFilter', 'bbbbbbbb-0000-4000-8000-000000002027');
    check('qualify: event filter lists athletes at that event', await names() === 'Ben Level|Finn Tum|Matthew French|Ola Both|Zoe Smith', await names());
    await p.click('.qa-person:has-text("Finn Tum") .qa-sum');
    const finnHere = await p.$eval('.qa-person:has-text("Finn Tum")', e => e.querySelector('.qa-badges').textContent + ' | ' + e.querySelector('.qa-here').textContent);
    check('qualify: shows what was met at that event (Finn: National 7 there)', /TUM National 7 ★/.test(finnHere) && /At State Championships 2027: National 7 \(40\.200/.test(finnHere), finnHere);
    const zoeHere = await p.$eval('.qa-person:has-text("Zoe Smith") .qa-here', e => e.textContent);
    check('qualify: and when nothing was met there (Zoe: N5 from Clubs)', zoeHere === 'At State Championships 2027: no standard met', zoeHere);
    check('qualify: counts follow the event filter (6 athletes there, incl. Sophia not qualified)', await p.textContent('#countPeople') === '6', await p.textContent('#countPeople'));
    await p.click('.qa-person:has-text("Finn Tum") .qa-sum');
    await p.selectOption('#eventFilter', 'all');
    await p.click('[data-view="club"]');
    const heads = await p.$$eval('.qa-club-head strong', e => e.map(x => x.textContent).join('|'));
    check('qualify: by club groups under each club', heads === 'Bounce Club|North Club|Roll Club|Sky Club', heads);
    check('qualify: club groups collapsed by default too', (await p.$$eval('.qa-group[open]', e => e.length)) === 0 && (await p.$$eval('.qa-group', e => e.length)) === 4, 'open');
    const bounce = await p.$eval('.qa-club-head', e => e.textContent);
    check('qualify: club heading counts athletes and qualified', /3 athletes · 2 qualified/.test(bounce), bounce);
    await p.click('[data-view="state"]');
    const stHeads = await p.$$eval('.qa-club-head', e => e.map(x => x.textContent).join(' | '));
    check('qualify: by state groups by most-attended host, national-only last, qualified first', stHeads === 'QLD5 qualified · 5 athletes | National events only7 qualified · 10 athletes', stHeads);
    check('qualify: state groups collapsed by default', (await p.$$eval('.qa-group', e => e.filter(x => x.open).length)) === 0 && (await p.$$eval('.qa-group', e => e.length)) === 2, 'open');
    await p.click('.qa-group summary >> text=QLD');
    check('qualify: tap a state to open it', await p.$eval('.qa-group', e => e.open && e.querySelector('.qa-person').offsetHeight > 0), 'closed');
    await p.fill('#nameFilter', 'e'); await p.fill('#nameFilter', '');
    check('qualify: open state stays open while filtering', await p.$eval('.qa-group', e => e.open), 'closed');
    await p.click('#btnExpand');
    check('qualify: expand all opens the groups too', (await p.$$eval('.qa-group:not([open])', e => e.length)) === 0, 'some closed');
    await p.click('#btnExpand');
    const qld = await p.$$eval('.qa-person', e => e.slice(0, 5).map(x => x.querySelector('.qa-sum strong').textContent).join('|'));
    check('qualify: by state sorts by division (National 7s, then National 5)', qld === 'Ben Level|Finn Tum|Matthew French|Ola Both|Zoe Smith', qld);
    const nat = await p.$$eval('.qa-person', e => e.slice(5).map(x => x.querySelector('.qa-sum strong').textContent).join('|'));
    check('qualify: national-only group: Senior, Junior 17+, Junior U17, Youth U15 ... then To check', nat.startsWith('Dan Senior|Eve Jun|Cara Cross|Alice Ace'), nat);
    await p.click('[data-view="athlete"]');

    // Merge the two Matthew French records, keeping the 2012 one
    check('qualify: results came from the proxy (Clubs kept as a saved copy, state event live)',
      /Saved copy/.test(await p.textContent('#coverageEvents')) && /Live from Sporttech/.test(await p.textContent('#coverageEvents')), await p.textContent('#coverageEvents'));
    check('qualify: shared storage, view only to start', /Shared with everyone[\s\S]*View only/.test(await p.textContent('#sharedStatus')), await p.textContent('#sharedStatus'));
    // A merge saved on this phone before shared storage: uploaded once when the editor signs in
    await p.evaluate(() => localStorage.setItem('judgle_qualify_merges', JSON.stringify([{ key: 'ivy twin|north club', others: ['ivy twin|south club'], label: 'Ivy Twin (North Club)', otherLabels: ['Ivy Twin (South Club)'] }])));
    await p.click('#btnMerge');
    check('qualify: merge lists records with the same or a similar name', await names() === 'Ivy Twin|Ivy Twin|Matthew French|Matthew French|Sophia Brown|Sophie Brown', await names());
    await p.click('.qa-person:has-text("Sophie Brown") [data-notsame]');
    await p.waitForSelector('#editorDialog[open]', { timeout: 3000 }).catch(() => {});
    check('qualify: a change asks for the editor password', await p.$eval('#editorDialog', e => e.open), 'no dialog');
    await p.fill('#editorPassword', 'nope'); await p.click('#editorForm [type=submit]');
    await p.waitForFunction(() => document.getElementById('editorError').textContent, null, { timeout: 3000 }).catch(() => {});
    check('qualify: wrong password says so', /not right/.test(await p.textContent('#editorError')), await p.textContent('#editorError'));
    await p.fill('#editorPassword', 'jump'); await p.fill('#editorName', 'Tester'); await p.click('#editorForm [type=submit]');
    await p.waitForFunction(() => !document.getElementById('editorDialog').open, null, { timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(300);
    check('qualify: Not the same person clears the pair; the phone\'s merge (Ivy) was uploaded', await names() === 'Matthew French|Matthew French', await names());
    const qk = await p.evaluate(() => ({ tab: JSON.parse(sessionStorage.getItem('judgle_qualify_editor') || 'null'), device: localStorage.getItem('judgle_qualify_editor') }));
    check('qualify: editor sign-in kept for this tab only (box not ticked), never the password', !!qk.tab && !!qk.tab.token && qk.tab.name === 'Tester' && qk.device === null && !JSON.stringify(qk).includes('jump'), JSON.stringify(qk));
    check('qualify: the sign-in form has "Keep me signed in", unticked', await p.$eval('#rememberMe', e => !e.checked) && /Keep me signed in on this device for 30 days/.test(await p.textContent('#editorDialog')));
    check('qualify: pair listed for undo, with who', /Sophie Brown[\s\S]*by Tester/.test(await p.textContent('#notSameList')), await p.textContent('#notSameList'));
    check('qualify: change log', /Tester[\s\S]*Not the same person[\s\S]*Tester[\s\S]*Added 1 merge/.test(await p.textContent('#logList')), await p.textContent('#logList'));
    check('qualify: stored on the proxy', JSON.parse(qualifyKV.decisions).notSame.length === 1 && JSON.parse(qualifyKV.decisions).merges.length === 1, qualifyKV.decisions);
    await p.click('#mergesCard summary'); await p.click('[data-samenot]'); await p.waitForTimeout(300); await p.click('#mergesCard summary');
    // AGC events come from the Events page: an editor saves the two fixture events there (as the page sends them),
    // then a page opened without a link checks them, with no event picker to change them.
    { const d = await qc.newPage(); await d.goto(base + 'qualify.html'); await d.waitForTimeout(400);
      check('qualify: no AGC events chosen yet says where to choose them', await d.$eval('#noEvents', e => !e.classList.contains('hidden') && /Events page/.test(e.textContent)) &&
        await d.$eval('#picker', e => e.classList.contains('hidden')) && await d.$eval('#btnEvents', e => e.classList.contains('hidden')), 'picker or calendar still shown');
      await d.close(); }
    const libSaved = await p.evaluate(async () => {
      return (await fetch('/sporttech/qualify/decisions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Editor-Password': 'jump' }, body: JSON.stringify({ op: 'eventLibrary', agcYear: 2027, events: [
        { id: 'aaaaaaaa-0000-4000-8000-000000002026', name: 'AUS National Clubs 2026', begin: '2026-09-17', host: 'Australia', uses: { dash: false, agc: 'scores' } },
        { id: 'bbbbbbbb-0000-4000-8000-000000002027', name: 'QLD State Championships 2027', begin: '2027-03-01', host: 'QLD', uses: { dash: false, agc: 'scores' } }] }) })).status; });
    check('qualify: Events page list saved (AGC events follow it)', libSaved === 200 && JSON.parse(qualifyKV.decisions).defaults.events.length === 2, libSaved);
    { const d = await qc.newPage(); await d.goto(base + 'qualify.html'); await d.waitForSelector('.qa-person', { timeout: 5000 }).catch(() => {});
      check('qualify: opening the page without a link checks the AGC events', (await d.$$eval('.qa-chip', e => e.length)) === 2 && (await d.$$eval('.qa-person', e => e.length)) > 0, await d.$$eval('.qa-chip', e => e.length));
      check('qualify: no event picker without a link', await d.$eval('#btnEvents', e => e.classList.contains('hidden')), 'calendar shown');
      await d.close(); }
    check('qualify: undo brings the warning back', /Sophie Brown/.test(await names()), await names());
    await p.check('#mergeAll');
    check('qualify: merge can show everyone', (await p.$$eval('.qa-person', e => e.length)) === 19, await p.$$eval('.qa-person', e => e.length));
    await p.uncheck('#mergeAll'); await p.fill('#nameFilter', 'Ben');
    check('qualify: searching while merging looks through everyone', await names() === 'Ben Level', await names());
    await p.fill('#nameFilter', 'french');
    await p.$$eval('.qa-person input[data-sel]', es => es.forEach(e => e.click()));
    await p.selectOption('#mergeKey', 'matthew french|2012');
    await p.click('#btnDoMerge'); await p.waitForTimeout(300);
    const mf = await p.$$eval('.qa-person', e => e.map(x => x.textContent));
    check('qualify: stays in merge mode after merging', !(await p.$eval('#mergeBar', e => e.classList.contains('hidden'))) && await p.textContent('#mergeSelCount') === '0 selected', await p.textContent('#mergeSelCount'));
    check('qualify: merge leaves one Matthew French, born 2012, National 7 from the state event', mf.length === 1 && /born 2012/.test(mf[0]) && /Merged with/.test(mf[0]) && /National 7/.test(mf[0]), mf.join(' / ').slice(0, 200));
    await p.reload(); await p.waitForSelector('.qa-person', { timeout: 5000 }).catch(() => {});
    await p.fill('#nameFilter', 'french');
    check('qualify: merge remembered after reload', (await p.$$eval('.qa-person', e => e.length)) === 1 && await p.textContent('#mergeCountTotal') === '2', await p.textContent('#mergeCountTotal'));
    await p.click('#mergesCard summary'); await p.click('.qa-merge-item:has-text("Matthew") [data-unmerge]'); await p.waitForTimeout(300);
    check('qualify: undo merge', (await p.$$eval('.qa-person', e => e.length)) === 2, await p.$$eval('.qa-person', e => e.length));
    await p.fill('#nameFilter', '');

    // By division
    await p.click('[data-status="in"]'); await p.click('[data-view="status"]');
    const divHeads = () => p.$$eval('.qa-group > summary strong', e => e.map(x => x.textContent).join('|'));
    check('qualify: by division groups Senior down to National 5, then To check', await divHeads() === 'Senior|Junior 17+|Junior U17|Youth U15|National 7|National 6|National 5|To check', await divHeads());
    check('qualify: division groups collapsed by default', (await p.$$eval('.qa-group[open]', e => e.length)) === 0, 'open');
    await p.click('#btnExpand');
    check('qualify: by division: one line per discipline reached (15)', (await p.$$eval('.qa-person .qa-disc', e => e.length)) === 15, await p.$$eval('.qa-person .qa-disc', e => e.length));
    await p.click('[data-disc="DMT"]');
    const dmt = await names();
    check('qualify: DMT filter (by division order)', dmt === 'Cara Cross|Ola Both|Ivy Twin', dmt);
    await p.click('[data-disc="all"]'); await p.click('[data-status="all"]'); await p.selectOption('#divFilter', 'N7');
    const n7 = (await names()).split('|').sort().join('|');
    check('qualify: division filter (National 7 entries)', n7 === 'Ben Level|Finn Tum|Gus Mixed|Matthew French|Ola Both|Una Single', n7);
    await p.selectOption('#divFilter', 'Y15');
    const y15 = await p.$$eval('.qa-group', e => e.map(g => g.querySelector('summary strong').textContent + ': ' +
      [...g.querySelectorAll('.qa-person')].map(x => x.querySelector('.qa-sum strong').textContent + ' (' + x.querySelector('.qa-badge').textContent + ')').join(', ')).join(' | '));
    check('qualify: depends-on-age entry filters under each division, shown under To check', y15 === 'Youth U15: Alice Ace (TRP Youth U15) | To check: Hana Guess (TRP Junior U17 or Youth U15)', y15);
    await p.selectOption('#divFilter', 'all'); await p.click('.qa-person:has-text("Finn Tum") .qa-disc summary');
    const rows = await p.$$eval('.qa-person:has-text("Finn Tum") .qa-disc[open] .qa-detail tr', e => e.length - 1);
    check('qualify: tapping a discipline lists every routine used', rows === 2, rows);
    await p.click('[data-disc="TRP"]'); await p.click('.qa-person:has-text("Ned Dns") .qa-disc summary');
    const ned = await p.$eval('.qa-person:has-text("Ned Dns") .qa-detail', e => e.textContent);
    check('qualify: no usable routine shows none under standards met', /No scored 2nd routine/.test(ned) && /none$/.test(ned.trim()), ned.slice(-80));
    const href = await p.$$eval('.qa-person:has-text("Ned Dns") .qa-detail a', e => e.map(x => x.href + ' ' + x.target).join(' | '));
    check('qualify: event and qualification round link to Sporttech in a new tab', /^https:\/\/sporttech\.io\/events\/aaaaaaaa-0000-4000-8000-000000002026\/ovs\/event\/TRA _blank \| https:\/\/sporttech\.io\/events\/aaaaaaaa-0000-4000-8000-000000002026\/ovs\/stages\/\d+ _blank$/.test(href), href);
    await p.click('#btnExpand');
    await p.click('[data-disc="all"]');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#btnCsv')]);
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    check('qualify: CSV download has a header and 18 rows, with hosts', csv.trim().split(/\r\n/).length === 19 && /AGC division/.test(csv) && /Australia \/ QLD/.test(csv), csv.slice(0, 80));
    // Last year's AGC as details only: Hana gets her year of birth (Youth U15)
    { const d = await qc.newPage();
      await d.goto(qurl.replace('&year', ',cccccccc-0000-4000-8000-000000002026&details=cccccccc-0000-4000-8000-000000002026&year'));
      await d.waitForSelector('.qa-person', { timeout: 5000 }).catch(() => {});
      const hana = await d.$eval('.qa-person:has-text("Hana Guess")', e => e.textContent);
      check('qualify: details-only event fills year of birth (Hana: Youth U15, born 2013)', /TRP Youth U15/.test(hana) && /born 2013/.test(hana) && /from AUS Australian Championships 2026/.test(hana), hana.slice(0, 200));
      check('qualify: details-only event adds no athletes (18: the shared Ivy merge applies, Level 4 hidden)', await d.textContent('#countPeople') === '18', await d.textContent('#countPeople'));
      check('qualify: details-only event labelled in the events list', /AUS Australian Championships 2026Before the qualifying period: details only/.test(await d.textContent('#coverageEvents')), await d.textContent('#coverageEvents'));
      await d.click('[data-view="state"]');
      const hanaState = await d.$$eval('.qa-club-head strong, .qa-person .qa-sum strong', e => e.map(x => x.textContent).join('|'));
      check('qualify: by state uses the state from Australian Championships (Hana under NSW, Gus under VIC)', /NSW\|Hana Guess\|/.test(hanaState) && /VIC\|Gus Mixed/.test(hanaState), hanaState);
      await d.click('[data-view="athlete"]');
      await d.click('#btnEvents');
      check('qualify: an event before the qualifying period is locked to Details only', await d.$eval('[data-details="cccccccc-0000-4000-8000-000000002026"]', e => e.disabled && e.textContent === 'Details only'), 'not locked');
      const ncc = '[data-details="aaaaaaaa-0000-4000-8000-000000002026"]';
      await d.click(ncc);
      check('qualify: Scores / Details only switch, kept in the link', /details=[^&]*aaaaaaaa/.test(d.url()) && await d.$eval(ncc, e => e.textContent) === 'Details only', d.url());
      await d.click(ncc);
      check('qualify: and back to Scores', !/details=[^&]*aaaaaaaa/.test(d.url()) && await d.$eval(ncc, e => e.textContent) === 'Scores', d.url());
      await d.close(); }
    const m = await qc.newPage(); await m.setViewportSize({ width: 390, height: 844 }); await m.goto(qurl); await m.waitForSelector('.qa-person', { timeout: 5000 }).catch(() => {});
    const over = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check('qualify: results fit a 390px phone', over <= 1, over + 'px over');
    await m.click('#btnMerge');
    const barOver = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check('qualify: merge bar fits a 390px phone', barOver <= 1, barOver + 'px over');
    await qc.close(); }

  // 3d. Athlete Dashboard: events chosen by an editor (shared), one athlete across three events
  if (want('events')) { const ac = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    await ac.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ athlete: 1, events: 1 })); } catch (e) {} });
    const p = await ac.newPage(); watch(p);
    await p.goto(base + 'athlete.html'); await p.waitForTimeout(600);
    check('athlete: no events chosen yet says so', /No events chosen/.test(await p.textContent('#statusText')), await p.textContent('#statusText'));
    // Editor chooses the events (as the picker would send them, with hosts)
    const saved = await p.evaluate(async () => (await fetch('/sporttech/qualify/decisions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Editor-Password': 'jump' },
      body: JSON.stringify({ op: 'athleteDefaults', by: 'Tester', events: [
        { id: 'a1a1a1a1-0000-4000-8000-000000002025', name: 'QLD State Championships 2025', begin: '2025-08-10', host: 'QLD' },
        { id: 'a2a2a2a2-0000-4000-8000-000000002026', name: 'AUS National Clubs 2026', begin: '2026-06-20', host: 'Australia' },
        { id: 'a3a3a3a3-0000-4000-8000-000000002026', name: 'World Cup Overseas 2026', begin: '2026-11-20', host: 'Other' }] }) })).status);
    check('athlete: editor saves the events for everyone', saved === 200, saved);
    await p.reload(); await p.waitForFunction(() => /3 events loaded/.test(document.getElementById('statusText').textContent), null, { timeout: 6000 }).catch(() => {});
    await p.reload(); await p.waitForFunction(() => /events loaded/.test(document.getElementById('statusText').textContent), null, { timeout: 6000 }).catch(() => {});
    check('athlete: finished events load from this device on return', /3 events loaded \(3 from this device\)/.test(await p.textContent('#statusText')), await p.textContent('#statusText'));
    const list = async () => p.$$eval('.at-item-name', e => e.map(x => x.textContent).join('|'));
    check('athlete: lists Australian athletes (overseas-only hidden)', await list() === 'Ava Arc|Dee Mini|Sam Senior|Tia Tumble', await list());
    await p.check('#showOverseas');
    check('athlete: Possible duplicates tick hidden until an editor signs in', !(await p.isVisible('#showDupes')));
    await p.click('#adminCard > summary'); await p.click('#eventsCard > summary');
    check('athlete: Admin holds Events loaded (no athlete open: no Same athlete?)', await p.isVisible('#eventsTable') && !(await p.isVisible('#mergeCard')));
    await p.click('#btnSignIn'); await p.fill('#editorPassword', 'jump'); await p.fill('#editorName', 'Tester'); await p.click('#editorForm button[type=submit]');
    await p.waitForSelector('#btnSignOut', { timeout: 4000 }).catch(() => {});
    check('athlete: Possible duplicates tick shows for a signed-in editor', await p.isVisible('#showDupes'));
    await p.check('#showDupes');
    check('athlete: Possible duplicates filter (none in the test events)', await list() === '', await list());
    await p.click('#btnSignOut'); await p.waitForTimeout(150);
    check('athlete: signing out hides the tick and clears the filter', !(await p.isVisible('#showDupes')) && !(await p.isChecked('#showDupes')));
    await p.click('#eventsCard > summary'); await p.click('#adminCard > summary');
    check('athlete: Overseas adds them', await list() === 'Ava Arc|Dee Mini|Olga Over|Sam Senior|Tia Tumble', await list());
    await p.uncheck('#showOverseas');
    await p.click('.at-li:has-text("Sam Senior") .at-fav');
    check('athlete: starring a favourite brings it to the top', await list() === 'Sam Senior|Ava Arc|Dee Mini|Tia Tumble' && (await p.$$eval('.at-fav.on', e => e.length)) === 1, await list());
    await p.reload(); await p.waitForFunction(() => document.querySelectorAll('.at-item').length > 0, null, { timeout: 6000 }).catch(() => {});
    check('athlete: favourites kept on this device', await list() === 'Sam Senior|Ava Arc|Dee Mini|Tia Tumble', await list());
    await p.click('.at-fav.on');
    check('athlete: unstarring puts it back in order', await list() === 'Ava Arc|Dee Mini|Sam Senior|Tia Tumble' && (await p.$$eval('.at-fav.on', e => e.length)) === 0, await list());
    await p.selectOption('#clubFilter', { label: 'Kingborough Gymsports' });
    const clubNames = async () => p.$$eval('#clubTable .at-club-name', e => e.map(x => x.textContent).join('|'));
    check('club view: shown for a chosen club, list hidden', !(await p.$eval('#clubCard', e => e.classList.contains('hidden'))) && await p.$eval('#athleteList', e => e.classList.contains('hidden')), 'no club view');
    check('club view: disciplines of the club (club spellings joined)', (await p.$$eval('#clubDisc button', e => e.map(b => b.textContent).join(','))) === 'TRP,DMT' && await clubNames() === 'Sam Senior', await clubNames());
    check('club view: ALP level and best Q1 columns', /Level 9/.test(await p.textContent('#clubTable')) && /56\.000/.test(await p.textContent('#clubTable')), await p.textContent('#clubTable'));
    await p.click('[data-club-disc="DMT"]');
    check('club view: discipline switch', await clubNames() === 'Dee Mini' && /45\.000|44\.500/.test(await p.textContent('#clubTable')), await p.textContent('#clubTable'));
    await p.click('[data-club-sort="name"]');
    check('club view: sort by heading', /Athlete ▲/.test(await p.textContent('#clubTable')), await p.textContent('#clubTable tr'));
    await p.fill('#athleteSearch', 'dee');
    check('athlete: club filter with search lists (club spellings joined)', await list() === 'Dee Mini', await list());
    await p.fill('#athleteSearch', '');
    await p.selectOption('#clubFilter', 'all'); await p.fill('#athleteSearch', 'ava');
    check('athlete: search', await list() === 'Ava Arc', await list());
    await p.click('.at-item:has-text("Ava Arc")'); await p.waitForTimeout(300);
    check('athlete: picking shows the dashboard and folds the list', await p.textContent('#athName') === 'Ava Arc' && await p.$eval('#athleteList', e => e.classList.contains('hidden')), await p.textContent('#athName'));
    const kpis = await p.$$eval('.at-kpi', e => e.map(x => Array.from(x.querySelectorAll('small')).map(s => s.textContent.replace(/ since.*/, '')).join('+')).join('|'));
    check('athlete: three headline tiles (2nd routine, DD, ToF + HD)', kpis === '2nd routine|DD|Time of flight+HD', kpis);
    const total = await p.$eval('.at-kpi[data-metric="tof,hd"]', e => e.textContent);
    check('athlete: tile shows best and latest against the average', /^Time of flight15\.200★ PB · World Cup Overseas 2026 \(Nov 2026\)Latest 15\.200 ▲ above avg/.test(total), total);
    check('athlete: trend lines cover the tile\'s 12 months (only ToF has 2+ competitions in them)', (await p.$$eval('.at-kpi .at-spark', e => e.length)) === 1, await p.$$eval('.at-kpi .at-spark', e => e.length));
    await p.click('#moreCard summary');
    const more = await p.$$eval('#moreTable tr', e => e.slice(1).map(r => r.cells[0].textContent.replace(/ \(since.*/, '') + ' ' + r.cells[2].textContent).join('|'));
    check('athlete: All numbers table lists every number with its average (Both by default)', /^2nd routine 50\.000\|1st routine 45\.500\|Final 49\.500\|Qualification total 96\.000\|DD 7\.0\|Time of flight 15\.000\|HD 8\.75\|Execution 16\.8\|Routines completed 75%\|Skills completed 93%$/.test(more), more);
    const lv = await p.textContent('#levelRow');
    check('athlete: levels in one line (passed, competed, next)', /^ALP passedLevel 6CompetedLevel 7NextLevel 758\.0 \/ DD 7\.26A marks met/.test(lv), lv);
    check('athlete: Levels and selection fold starts closed, its line shows the ALP level', await p.isVisible('#standCard') && !(await p.$eval('#standCard', e => e.open)) &&
      !(await p.isVisible('#levelRow')) && /ALP: Level 6/.test(await p.textContent('#standSum')), await p.textContent('#standSum'));
    await p.click('#standCard > summary');
    check('athlete: tapping it opens the levels (line hidden while open)', await p.isVisible('#levelRow') && !(await p.isVisible('#standSum')));
    await p.click('#standCard > summary');
    check('athlete: How the numbers are worked out is off the page', !/How the numbers are worked out/.test(await p.textContent('main')));
    await p.click('.jg-help'); await p.click('#jg-tab-rules');
    check('athlete help: Numbers tab lists how each number is worked out', await p.textContent('#jg-tab-rules') === 'Numbers' && (await p.$$eval('#jg-panel-rules li', e => e.length)) === 20 && /^Tiles:/.test(await p.textContent('#jg-panel-rules li')), await p.textContent('#jg-panel-rules li'));
    await p.click('.jg-sheet-x');
    check('athlete: levels notes (how passed, international division, completion)', /Passed with preliminary 93\.000 \/ DD 6\.0/.test(lv) && /International: Youth U15/.test(lv) && /Completed 75% of routines/.test(lv), lv);
    check('athlete: score chart has a Routines / Q total switch and a Completion chart', !!(await p.$('[data-score="total"]')) && !!(await p.$('[data-show="completion"]')), 'switch or completion missing');
    check('athlete: routine score chart has 1st and 2nd routine lines with a legend', /^Routine scoreR1R2/.test(await p.$eval('.at-panel', g => g.textContent)), await p.$eval('.at-panel', g => g.textContent));
    await p.click('[data-score="total"]');
    check('athlete: Q total switch shows the total', /^Qualification total/.test(await p.$eval('.at-ptitle', e => e.textContent)), await p.$eval('.at-ptitle', e => e.textContent));
    await p.click('[data-score="routines"]');
    check('athlete: World Cup dots have a red border (no extra ring)', (await p.$$eval('.at-pt.at-world', e => e.length)) > 0 && (await p.$$eval('circle.at-world:not(.at-pt)', e => e.length)) === 0, 'no border');
    check('athlete: personal best starred', (await p.$$eval('.at-pb-mark', e => e.length)) > 0, 'no PB');
    check('athlete: chart has a panel per ticked number (5 by default)', (await p.$$eval('#chart .at-ptitle', e => e.length)) === 5, await p.$$eval('#chart .at-ptitle', e => e.length));
    // Time period: 12 months (default) drops the 2025 event; All shows it
    const xt = async () => p.$$eval('.at-xtick', e => e.map(x => x.textContent).join(' '));
    check('athlete chart: time period is one dropdown (5 options for an athlete with a level)', (await p.$$eval('#rangeSel option', o => o.map(x => x.textContent).join('|'))) === '12 months|2 years|All|Since Level 7|Custom dates', await p.$$eval('#rangeSel option', o => o.map(x => x.textContent).join('|')));
    check('athlete chart: 12 months by default (from Nov 2025)', await p.inputValue('#rangeSel') === '12m' && (await p.$$eval('.at-pt-old', e => e.length)) === 1, await xt());
    check('athlete chart: Since level option names the level', await p.textContent('#rangeLevel') === 'Since Level 7', await p.textContent('#rangeLevel'));
    await p.selectOption('#rangeSel', 'all');
    const rules = await p.$$eval('.at-rule-text', e => e.map(x => x.textContent).join('|'));
    const legend = async () => p.textContent('#chartLegend');
    check('athlete legend: lists what the chart shows (WGYM, finals, old HD)', /Qualification/.test(await legend()) && /Final round/.test(await legend()) && /WGYM/.test(await legend()) && /HD pre 2026 rule change/.test(await legend()), await legend());
    check('athlete: HD rule change marked on the chart (All; the 2025 DD line is before these results)', (await p.$$eval('.at-rule', e => e.length)) === 1 && rules === 'New HD rules' && (await p.$$eval('.at-pt-old', e => e.length)) === 4, rules + ' ' + (await p.$$eval('.at-pt-old', e => e.length)));
    await p.selectOption('#rangeSel', 'custom');
    check('athlete chart: Custom shows date boxes filled with the athlete\'s span', !(await p.$eval('#rangeCustom', e => e.classList.contains('hidden'))) && await p.inputValue('#rangeFrom') === '2025-08-10' && await p.inputValue('#rangeTo') === '2026-11-20', await p.inputValue('#rangeFrom'));
    await p.fill('#rangeTo', '2026-07-01'); await p.dispatchEvent('#rangeTo', 'change');
    check('athlete chart: custom range drops later results', !(await p.$$eval('.at-pt', e => e.some(c => c.getAttribute('data-date') === '2026-11-20'))), 'Nov 2026 still shown');
    await p.selectOption('#rangeSel', 'level');
    check('athlete chart: Since Level 7 starts at the first Level 7 event', (await p.$$eval('.at-pt[data-date]', e => [...new Set(e.map(c => c.getAttribute('data-date')))].sort().join(','))) === '2026-06-20,2026-11-20', await p.$$eval('.at-pt', e => [...new Set(e.map(c => c.getAttribute('data-date')))].join(',')));
    await p.selectOption('#rangeSel', 'all');
    await p.click('.at-kpi[data-metric="tof,hd"]'); await p.waitForTimeout(100);
    check('athlete legend: old HD key goes when HD is not on the chart', !/HD pre 2026/.test(await legend()), await legend());
    check('athlete: tapping a tile hides its numbers on the chart (ToF and HD together)', (await p.$$eval('#chart .at-ptitle', e => e.length)) === 3, await p.$$eval('#chart .at-ptitle', e => e.length));
    check('athlete: fewer charts are taller', (await p.$eval('#chart svg', e => +e.getAttribute('height'))) > 22 + 3 * 120, await p.$eval('#chart svg', e => e.getAttribute('height')));
    await p.click('.at-kpi[data-metric="tof,hd"]'); await p.check('[data-show="e"]'); await p.waitForTimeout(100);
    check('athlete: chart ticks add a number', (await p.$$eval('#chart .at-ptitle', e => e.length)) === 6, await p.$$eval('#chart .at-ptitle', e => e.length));
    const box = await p.$eval('#chart svg', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.right - 20, y: r.top + 80 }; });
    await p.mouse.move(box.x, box.y); await p.waitForTimeout(100);
    const tip = await p.textContent('#chartTip');
    const tipBox = await p.$eval('#chartTip', e => { const t = e.getBoundingClientRect(), c = document.querySelector('.at-cross').getBoundingClientRect(); return t.right <= c.left + 1 || t.left >= c.right - 1; });
    check('athlete: tooltip sits beside the crosshair, not over it', tipBox, 'overlaps');
    check('athlete: chart tooltip lists that event\'s numbers', /World Cup Overseas 2026/.test(tip) && /R2 50\.000 · DD 7\.0 · ToF 15\.200 · HD 8\.70 · E 16\.5/.test(tip) && /Completed 2 of 2 routines/.test(tip), tip);
    // Over time: Combine (the default) gives one line per number; off, a line per routine (R1, R2, F)
    await p.selectOption('#rangeSel', 'all'); await p.waitForTimeout(100);
    check('chart: Combine is on to start with', await p.isChecked('[data-show="combine"]'), 'off');
    await p.uncheck('[data-show="combine"]'); await p.waitForTimeout(100);
    const tofPanel = async () => p.$$eval('#chart .at-panel', gs => { const g = gs.find(x => /^Time of flight/.test(x.querySelector('.at-ptitle').textContent)); return { text: g.textContent, lines: g.querySelectorAll('path.at-line').length }; });
    const tp = await tofPanel();
    check('chart: ToF split into R1, R2 and F lines (Combine off; one final, so F is a dot)', /^Time of flightR1R2F/.test(tp.text) && tp.lines === 2, JSON.stringify(tp));
    await p.check('[data-show="combine"]'); await p.waitForTimeout(100);
    const tc = await tofPanel();
    check('chart: Combine gives one line, no legend', /^Time of flight[\d.]/.test(tc.text) && tc.lines === 1, JSON.stringify(tc));
    check('chart: Combine leaves the routine score lines alone', /^Routine scoreR1R2F/.test(await p.$eval('#chart .at-panel', g => g.textContent)), await p.$eval('#chart .at-panel', g => g.textContent));
    if (process.env.SKILL_SHOT) await (await p.$('.at-chart-card')).screenshot({ path: process.env.SKILL_SHOT + '-top.png' });
    // Skill by skill (under the chart): R1 / R2 / F lines, skills 1-10 and landing
    await p.selectOption('#rangeSel', 'all'); await p.waitForTimeout(100);
    check('skill by skill: Combine is on to start with', await p.isChecked('[data-skill="combine"]'), 'off');
    await p.uncheck('[data-skill="combine"]');
    const skTicks = await p.$$eval('#skillToggles label', e => e.map(x => x.textContent.trim()).join('|'));
    check('skill by skill: routine and chart ticks', skTicks === 'R1|R2|F|Combine', skTicks);
    const skX = await p.$$eval('#skillChart .at-xtick', e => e.map(x => x.textContent).join(' '));
    check('skill by skill: skills 1-10 and the landing', skX === '1 2 3 4 5 6 7 8 9 10 L', skX);
    check('skill by skill: one execution chart, a line per routine', (await p.$$eval('#skillChart .at-ptitle', e => e.map(x => x.textContent).join('|'))) === 'E judge deduction per skill (lower is better)' &&
      (await p.$$eval('#skillChart path.at-line', e => e.length)) === 3, await p.$$eval('#skillChart .at-ptitle', e => e.map(x => x.textContent).join('|')));
    const skBox = await p.$eval('#skillChart svg', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + 44 + (r.width - 58) / 11 * 8.5, y: r.top + 80 }; });
    await p.mouse.move(skBox.x, skBox.y); await p.waitForTimeout(100);
    const skTip = await p.textContent('#skillTip');
    check('skill by skill: tooltip per skill, one E judge, 2 decimals (R2 skill 9: panel 0.4 and 0.5 -> 0.20 and 0.25)', /^Skill 9/.test(skTip) && /R2 E 0\.23 \(0\.20–0\.25, 2 routines\)/.test(skTip), skTip);
    if (process.env.SKILL_SHOT) await (await p.$('#skillCard')).screenshot({ path: process.env.SKILL_SHOT + '-trp.png' });
    await p.check('[data-skill="combine"]');
    check('skill by skill: Combine shows one line for the ticked routines', (await p.$$eval('#skillChart path.at-line', e => e.length)) === 1 &&
      /R1 \+ R2 \+ F together, 5 routines/.test(await p.textContent('#skillChart')), await p.textContent('#skillChart .at-ptitle'));
    await p.mouse.move(skBox.x, skBox.y); await p.waitForTimeout(100);
    check('skill by skill: combined tooltip pools the routines (5 complete)', /R1 \+ R2 \+ F E 0\.20 \(0\.15–0\.25, 5 routines\)/.test(await p.textContent('#skillTip')), await p.textContent('#skillTip'));
    await p.uncheck('[data-skill="combine"]');
    check('skill by skill: legend shows how many routines each line has', /R1 \(2\)R2 \(2\)F \(1\)/.test(await p.textContent('#skillChart .at-panel')), await p.textContent('#skillChart .at-panel'));
    check('skill by skill: notes behind the ? (hidden until tapped)', await p.$eval('#skillNote', e => e.classList.contains('hidden')), 'note shown');
    await p.click('#skillHelpBtn');
    check('skill by skill: ? shows the notes (complete routines only)', !(await p.$eval('#skillNote', e => e.classList.contains('hidden'))) && /complete routines only/i.test(await p.textContent('#skillNote')) &&
      await p.getAttribute('#skillHelpBtn', 'aria-expanded') === 'true', await p.textContent('#skillNote'));
    if (process.env.SKILL_SHOT) await (await p.$('#skillCard')).screenshot({ path: process.env.SKILL_SHOT + '-help.png' });
    await p.click('#skillHelpBtn');
    await p.uncheck('[data-skill="r1"]'); await p.uncheck('[data-skill="f"]');
    check('skill by skill: ticks choose the lines', (await p.$$eval('#skillChart path.at-line', e => e.length)) === 1, await p.$$eval('#skillChart path.at-line', e => e.length));
    await p.check('[data-skill="r1"]'); await p.check('[data-skill="f"]');
    await p.click('[data-phase="F"]');
    check('skill by skill: follows Finals', (await p.$$eval('#skillToggles label', e => e.map(x => x.textContent.trim()).join('|'))) === 'F', 'not finals');
    const fk = await p.$$eval('.at-kpi small', e => e.map(x => x.textContent.replace(/ since.*/, '')).join('|'));
    check('athlete: finals tiles', fk === 'Final|DD|Time of flight|HD', fk);
    await p.click('#resultsCard summary');
    await p.click('[data-phase="Q"]'); await p.click('#resultsCard summary');
    check('athlete: interrupted routine shown without its numbers', /R2 Interrupted: 7 of 10 skills(?!, not counted)/.test(await p.textContent('#resultsTable')) && !/40\.000/.test(await p.textContent('#resultsTable')), await p.textContent('#resultsTable'));
    await p.click('#resultsCard summary'); await p.click('[data-phase="F"]');
    check('athlete: every result (finals: 1 round)', await p.textContent('#resultCount') === '1', await p.textContent('#resultCount'));
    const rl = await p.$$eval('#resultsTable a', e => e.map(x => x.href + ' ' + x.target).join(' | '));
    check('athlete: event and round link to Sporttech in a new tab', /^https:\/\/sporttech\.io\/events\/a1a1a1a1-0000-4000-8000-000000002025\/ovs\/event\/TRA _blank \| https:\/\/sporttech\.io\/events\/a1a1a1a1-0000-4000-8000-000000002025\/ovs\/stages\/\d+ _blank$/.test(rl), rl);
    check('athlete: ALP note links to the round passed', /\/ovs\/stages\/\d+$/.test(await p.$eval('#levelRow a', a => a.href)), 'no link');
    check('athlete: events loaded link to Sporttech', (await p.$$eval('#eventsTable a[target=_blank]', e => e.length)) === 3, await p.$$eval('#eventsTable a', e => e.length));
    // Compare mode
    await p.click('[data-phase="Q"]');
    await p.click('#btnCompare'); await p.fill('#compareSearch', 'sam');
    await p.click('#compareList [data-cmp-add]'); await p.waitForTimeout(200);
    check('compare: two athletes in chips and the head-to-head table', (await p.$$eval('.at-chip-ath', e => e.length)) === 2 && (await p.$$eval('#compareTable tr:first-child th', e => e.length)) === 3, await p.textContent('#compareChips'));
    check('compare: Levels and selection hidden; legend has no Qualification key (colours are athletes)', !(await p.isVisible('#standCard')) && !/Qualification/.test(await p.textContent('#chartLegend')), await p.textContent('#chartLegend'));
    check('compare: single-athlete tiles hidden', await p.$eval('#kpis', e => e.classList.contains('hidden')) && !(await p.$eval('#compareCard', e => e.classList.contains('hidden'))), 'tiles still shown');
    const h2h = await p.textContent('#compareTable');
    check('compare: R2 / Senior Q1 row with both athletes (Sam 56.000 leads)', /2nd routine \/ Senior: Q1/.test(h2h) && /56\.000▲/.test(h2h.replace(/\s+/g, '')), h2h);
    check('compare: a line label per athlete on the chart', (await p.$$eval('.at-end-label', e => e.map(x => x.textContent))).some(n => n === 'Sam'), await p.$$eval('.at-end-label', e => e.map(x => x.textContent).join(',')));
    check('compare: link keeps the athletes', /vs=sam/.test(p.url()), p.url());
    await p.click('.at-chip-focus[data-cmp-focus^="sam"]'); await p.waitForTimeout(100);
    check('compare: tapping a name highlights that athlete (others faded)', (await p.$$eval('#chart [data-ath="0"].at-faded', e => e.length)) > 0 && (await p.$$eval('#chart [data-ath="1"].at-faded', e => e.length)) === 0, 'no fade');
    await p.click('.at-chip-focus[data-cmp-focus^="sam"]');
    check('compare: Q phase score options are only those with results (no F)', (await p.$$eval('[data-cmp-score]', e => e.map(b => b.textContent).join(','))) === 'R2 / Q1,R1,Q total', await p.$$eval('[data-cmp-score]', e => e.map(b => b.textContent).join(',')));
    await p.click('#btnCompare'); await p.fill('#compareSearch', 'dee'); await p.click('#compareList [data-cmp-add]'); await p.waitForTimeout(150);
    await p.click('#btnCompare'); await p.check('#showOverseas'); await p.fill('#compareSearch', 'olga'); await p.click('#compareList [data-cmp-add]'); await p.waitForTimeout(150); await p.uncheck('#showOverseas');
    check('compare: more than three athletes (4 chips, 4th dashed)', (await p.$$eval('.at-chip-ath', e => e.length)) === 4 && (await p.$$eval('.at-chip-ath:nth-child(4) .at-ckey .at-dashed', e => e.length)) === 1, await p.textContent('#compareChips'));
    await p.click('.at-chip-ath:nth-child(4) [data-cmp-remove]'); await p.click('.at-chip-ath:nth-child(3) [data-cmp-remove]'); await p.waitForTimeout(100);
    await p.click('[data-phase="QF"]'); await p.click('[data-cmp-score="fin"]');
    check('compare: score line switch (F)', /Routine score: F/.test(await p.$eval('.at-ptitle', e => e.textContent)), await p.$eval('.at-ptitle', e => e.textContent));
    await p.reload(); await p.waitForSelector('#compareTable th', { timeout: 6000 }).catch(() => {});
    check('compare: opening the link restores the comparison', (await p.$$eval('.at-chip-ath', e => e.length)) === 2, await p.textContent('#compareChips'));
    await p.click('#btnCompareEnd'); await p.waitForTimeout(150);
    check('compare: End compare returns to the single dashboard', !(await p.$eval('#kpis', e => e.classList.contains('hidden'))) && !/vs=/.test(p.url()), p.url());
    await p.click('[data-phase="F"]');
    await p.fill('#athleteSearch', 'dee'); await p.click('.at-item:has-text("Dee Mini")'); await p.waitForTimeout(200);
    const dk = await p.$$eval('.at-kpi small', e => e.map(x => x.textContent).join('|'));
    check('athlete: DMT athlete opens on DMT (finals kept): total, DD, best single pass', /DMT/.test(await p.textContent('#discSeg')) && dk === 'Final total|DD|Single pass', dk);
    check('athlete: link opens the athlete', /athlete=dee/.test(p.url()), p.url());
    await p.click('[data-phase="Q"]'); await p.waitForTimeout(100);
    const dq = await p.$$eval('.at-kpi small', e => e.map(x => x.textContent).join('|'));
    check('athlete: DMT tiles: landing penalty where trampoline has ToF + HD (lowest is best)', dq === 'Qualification total|DD|Single pass|Landing penalty (CJP)' && /^Landing penalty \(CJP\)0\.1/.test(await p.$eval('.at-kpi-pair .at-kpi-part:last-child', e => e.textContent)), dq + ' ' + await p.$eval('.at-kpi-pair', e => e.textContent));
    const dX = await p.$$eval('#skillChart .at-xtick', e => e.map(x => x.textContent).join(' '));
    check('skill by skill DMT: two skills, landing and CJP penalty', dX === '1 2 L CJP' && /CJP penalty/.test(await p.textContent('#skillToggles')) && /E judge deduction per skill, landing and CJP penalty/.test(await p.textContent('#skillChart')), dX);
    check('DMT: CJP landing penalty over time is a tick (off by default)', !!(await p.$('[data-show="pen"]')) && !(await p.isChecked('[data-show="pen"]')) && /Landing penalty/.test(await p.$eval('[data-show="pen"]', e => e.parentNode.textContent)), 'no tick');
    await p.fill('#athleteSearch', 'tia'); await p.click('.at-item:has-text("Tia Tumble")'); await p.waitForTimeout(200);
    const tX = async () => p.$$eval('#skillChart .at-xtick', e => e.map(x => x.textContent).join(' '));
    const tTrack = await p.$$eval('#skillToggles [data-track]', e => e.map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join('|'));
    check('skill by skill TUM: 8 skill / 5 skill switch', /^8 skill\*?\|5 skill\*?$/.test(tTrack) && /\*/.test(tTrack), tTrack);
    await p.click('#skillToggles [data-track="5"]');
    check('skill by skill TUM: short track from the first real skill (lead-ins dropped)', await tX() === '1 2 3 4 5 L CJP' && /5 skill passes/.test(await p.textContent('#skillChart')), await tX());
    await p.click('#skillToggles [data-track="8"]');
    check('skill by skill TUM: 8 skill passes', await tX() === '1 2 3 4 5 6 7 8 L CJP', await tX());
    if (process.env.SKILL_SHOT) await (await p.$('#skillCard')).screenshot({ path: process.env.SKILL_SHOT + '-tum.png' });
    await p.fill('#athleteSearch', 'dee'); await p.click('.at-item:has-text("Dee Mini")'); await p.waitForTimeout(200);
    if (process.env.SKILL_SHOT) { await p.check('[data-show="pen"]'); await (await p.$('#skillCard')).screenshot({ path: process.env.SKILL_SHOT + '-dmt.png' }); await (await p.$('.at-chart-card')).screenshot({ path: process.env.SKILL_SHOT + '-dmt-time.png' }); await p.uncheck('[data-show="pen"]'); }
    await p.click('[data-phase="F"]');
    await p.click('#btnCloseAthlete');
    check('athlete: close button returns to the list', await p.$eval('#dash', e => e.classList.contains('hidden')) && !/athlete=/.test(p.url()) && (await p.$$('.at-item')).length > 0, p.url());
    // Editor event picker filters
    await p.evaluate(() => localStorage.setItem('judgle_qualify_editor', JSON.stringify({ password: 'jump', name: 'Tester' })));
    await p.reload(); await p.waitForTimeout(300);
    check('athlete: an editor password kept by an older version is forgotten', await p.evaluate(() => localStorage.getItem('judgle_qualify_editor')) === null);
    await p.evaluate(() => fetch('/sporttech/qualify/editor', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Editor-Password': 'jump' }, body: JSON.stringify({ name: 'Tester', remember: true }) })
      .then(r => r.json()).then(d => window.JudgleSignIn.save('judgle_qualify_editor', { token: d.token, name: d.name, expires: d.expires }, true)));
    await p.reload(); await p.waitForFunction(() => /events loaded/.test(document.getElementById('statusText').textContent), null, { timeout: 6000 }).catch(() => {});
    // Events page: the dashboard's events, joined into one list; the event finder; ticking uses and saving for everyone.
    { const e = await ac.newPage(); watch(e);
      await e.goto(base + 'events.html'); await e.waitForFunction(() => document.querySelectorAll('#libList .ev-row').length > 0, null, { timeout: 6000 }).catch(() => {});
      const rows = await e.$$eval('#libList .ev-row', r => r.length);
      check('events: the pages\' lists joined into one (3 dashboard + 2 AGC events from the AGC test)', rows === 5 && (await e.$$eval('#libList [data-use="dash"].on', b => b.length)) === 3 &&
        (await e.$$eval('#libList [data-use="agc"].on', b => b.length)) === 2, rows);
      check('events: signed in (shared with the other pages)', /Editing as/.test(await e.textContent('#sharedStatus')), await e.textContent('#sharedStatus'));
      await e.click('#addCard summary');
      await e.waitForSelector('#eventList [data-pick]', { timeout: 6000 }).catch(() => {});
      const evNames = async () => e.$$eval('#eventList .ig-event-name', x => x.map(y => y.textContent));
      const ausList = await evNames();
      check('events finder: Australian events by default, ticked when on the list', ausList.includes('✓AUS National Clubs 2026') && ausList.includes('✓QLD State Championships 2025') && !ausList.some(n => /World Cup Overseas/.test(n)), ausList.join('|'));
      await e.selectOption('#evHost', 'QLD');
      const qldMeta = await e.$$eval('#eventList .ig-event-meta', x => x.map(y => y.textContent));
      check('events finder: host filter', qldMeta.length > 0 && qldMeta.every(m => / · QLD$/.test(m)) && (await evNames()).includes('✓QLD State Championships 2025'), qldMeta.join('|'));
      await e.click('#evWhere [data-where="overseas"]');
      const ov = await evNames();
      check('events finder: Overseas only (host list hidden)', ov.includes('✓World Cup Overseas 2026') && !ov.some(n => /AUS National Clubs|QLD State/.test(n)) && await e.$eval('#evHost', x => x.classList.contains('hidden')), ov.join('|'));
      await e.click('#evWhere [data-where="all"]');
      await e.click('#evTypes [data-type="worldcup"]');
      const wc = await evNames();
      check('events finder: event type chips (World Cup)', wc.includes('✓World Cup Overseas 2026') && wc.every(n => /World Cup/.test(n)), wc.join('|'));
      await e.click('#evTypes [data-type="worldcup"]'); await e.click('#evTypes [data-type="state"]');
      const st = await evNames();
      check('events finder: State chip', st.includes('✓QLD State Championships 2025') && !st.some(n => /World Cup|National Clubs/.test(n)), st.join('|'));
      await e.click('#evTypes [data-type="state"]');
      await e.click('#evTypes [data-type="book"]');
      const bk = await evNames(), bkMeta = await e.$$eval('#eventList .ig-event-meta', x => x.map(y => y.textContent));
      check('events finder: Results books chip lists the converted World Champs / Junior Worlds / WAGC books', bk.length === require('../data/events/index.json').length && bk.some(n => /Junior World Championships/.test(n)) && bk.some(n => /38th .*World Championships 2025/.test(n)) && bk.some(n => /Riccione/.test(n)) && bk.some(n => /World Age Group/.test(n)) && bkMeta.every(m => /Results book/.test(m)), bk.join('|') + ' / ' + bkMeta.join('|'));
      await e.click('#evTypes [data-type="book"]');
      const yrs = await e.$$eval('#evYear option', o => o.map(x => x.value));
      check('events finder: years from the list', yrs[0] === 'all' && yrs.includes('2025'), yrs.join(','));
      await e.selectOption('#evYear', '2026');
      check('events finder: year onwards', !(await evNames()).some(n => /2025|2019/.test(n)) && (await evNames()).includes('✓AUS National Clubs 2026'), (await evNames()).join('|'));
      const upcoming = async () => (await evNames()).some(n => /QLD State Championships 2027/.test(n));
      const before = await upcoming(); await e.uncheck('#evFinished'); const after = await upcoming();
      check('events finder: Finished only hides upcoming events', !before && after, before + '/' + after);
      await e.check('#evFinished'); await e.selectOption('#evYear', 'all');
      // Tick uses on National Clubs: AGC (scores, then details) and Jnr team; save for everyone.
      const ncc = '#libList [data-ev="a2a2a2a2-0000-4000-8000-000000002026"]';
      check('events: nothing to save yet', await e.$eval('#btnSave', b => b.disabled));
      await e.click(ncc + '[data-use="agc"]'); await e.click(ncc + '[data-use="agc"]'); await e.click(ncc + '[data-use="jnrTeam"]');
      check('events: AGC chip goes Scores then Details', /AGC: details/.test(await e.textContent(ncc + '[data-use="agc"]')), await e.textContent(ncc + '[data-use="agc"]'));
      await e.click('#btnSave'); await e.waitForTimeout(400);
      const dec = JSON.parse(qualifyKV.decisions);
      check('events: saved for everyone; the pages\' lists follow', dec.eventLibrary.events.length === 5 && dec.athleteDefaults.events.length === 3 &&
        dec.selectionEvents.jnrTeam.events[0] === 'a2a2a2a2-0000-4000-8000-000000002026' && dec.defaults.events.length === 3 && dec.defaults.events.filter(x => x.details).length === 1 && await e.$eval('#btnSave', b => b.disabled),
        JSON.stringify({ lib: dec.eventLibrary && dec.eventLibrary.events.length, sel: dec.selectionEvents }));
      check('events: change log', /Events page: 5 events/.test(await e.textContent('#logList')), await e.textContent('#logList'));
      await e.click('#evWhere [data-where="overseas"]');
      await e.reload(); await e.click('#addCard summary'); await e.waitForSelector('#eventList [data-pick]', { timeout: 6000 }).catch(() => {});
      check('events finder: filter remembered', await e.$eval('#evWhere .on', b => b.getAttribute('data-where')) === 'overseas', 'not kept');
      await e.click('#evWhere [data-where="aus"]');
      await e.close(); }
    // The dashboard has no event picker now: it points to the Events page.
    check('athlete: events chosen on the Events page (no picker here)', !(await p.$('#evWhere')) && /Events page/.test(await p.textContent('#sharedStatus')), await p.textContent('#sharedStatus'));
    // Same athlete? merge from the dashboard (shared with AGC Qualification), then undo
    p.on('dialog', d => d.accept());
    await p.fill('#athleteSearch', 'sam'); await p.click('.at-item:has-text("Sam Senior")'); await p.waitForTimeout(200);
    check('athlete: Senior athlete\'s score tile is their best routine', await p.$eval('.at-kpi small', e => e.textContent) === 'Best routine', await p.$eval('.at-kpi small', e => e.textContent));
    if (!(await p.$eval('#adminCard', e => e.open))) await p.click('#adminCard > summary');
    await p.click('#mergeCard > summary'); await p.fill('#mergeSearch', 'olga');
    check('athlete merge: search finds another record', (await p.$$('#mergeFound [data-merge]')).length === 1, await p.textContent('#mergeFound'));
    await p.click('#mergeFound [data-merge]'); await p.waitForTimeout(500);
    check('athlete merge: records joined (Olga into Sam: Sam has the year of birth and more results? both do; Sam kept)', /Olga Over/.test(await p.textContent('#mergeDone')) && await p.textContent('#athName') === 'Sam Senior', await p.textContent('#mergeDone'));
    const sh = await p.evaluate(async () => (await (await fetch('/sporttech/qualify/decisions')).json()).merges.map(m => m.key + '<' + m.others.join(',')));
    check('athlete merge: saved to the shared decisions', sh.includes('sam senior|2000<olga over|2012'), sh.join(' '));
    await p.click('#mergeDone [data-unmerge]'); await p.waitForTimeout(500);
    check('athlete merge: undo', (await p.textContent('#mergeDone')) === '', await p.textContent('#mergeDone'));
    await p.close();
    const m = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await m.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ athlete: 1 })); } catch (e) {} });
    const ph = await m.newPage(); await ph.goto(base + 'athlete.html?athlete=ava%20arc%7C2012');
    await ph.waitForSelector('.at-kpi', { timeout: 6000 }).catch(() => {}); await ph.waitForTimeout(300);
    const over = await ph.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check('athlete: dashboard fits a phone', over <= 1 && await ph.textContent('#athName') === 'Ava Arc', over + 'px over');
    await ph.goto(base + 'athlete.html'); await ph.waitForSelector('#athleteSearch:enabled', { timeout: 6000 }); await ph.fill('#athleteSearch', 'Ava Arc'); await ph.waitForTimeout(300);
    await ph.click('[role="option"]:has-text("Ava Arc")'); await ph.waitForTimeout(1500);
    const gap = await ph.evaluate(() => Math.round(document.getElementById('athName').getBoundingClientRect().top - document.querySelector('.jg-header').getBoundingClientRect().bottom));
    check('athlete phone: opening an athlete shows their name below the header', gap >= 0 && gap < 200, gap + 'px');
    await m.close(); await ac.close(); }

  // 3b. Judge Education Designer: HD discipline (10 skills, no landing, no fault tags)
  if (want('jed')) { const hdCtx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    await hdCtx.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ jed: 1 })); } catch (e) {} });
    const p = await hdCtx.newPage(); watch(p); await p.goto(base + 'jed.html'); await p.waitForTimeout(500);
    const cards = await p.$$eval('#disciplineGroup .preset-card h4', e => e.map(x => x.textContent));
    check('jed: disciplines are TRP, DMT, TUM, HD', cards.join(',') === 'TRP,DMT,TUM,HD', cards.join(','));
    await p.click('#discHdCard');
    check('jed: choosing HD shows its input note', await p.$eval('#hdInputNote', e => getComputedStyle(e).display !== 'none'));
    const r = await p.evaluate(async () => {
      const o = {}; const key = k => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: 'Digit' + k, bubbles: true, cancelable: true }));
      const setup = d => { currentDiscipline = d; const mx = getMaxSkills(); skillDeductions = new Array(mx).fill(0); skillTimestamps = new Array(mx).fill(0); skillThumbnails = new Array(mx).fill(null); skillMatchScores = new Array(mx).fill(null); skillDDs = new Array(mx).fill(''); skillFaults = Array.from({ length: mx }, () => []); landingDeduction = 0; landingTimestamp = 0; landingFaults = []; currentSkillIndex = 0; skillsPerformed = mx; phase = 'routine'; currentInterface = 'keyboard'; };
      setup('HD'); ['2', '4', '9', '1', '3', '5', '0', '1', '3', '5', '0', '1', '3'].forEach(key);
      o.phase = phase; o.vals = skillDeductions.slice(); o.rows = document.querySelectorAll('#reviewList .review-row').length;
      o.landingRows = document.querySelectorAll('#reviewList .landing-row').length; o.pills = document.querySelectorAll('#reviewList .fault-pill-btn').length;
      o.net = document.getElementById('netScoreDisplay').textContent;
      stepSkillValue(0, 1); o.step = skillDeductions[0]; skillDeductions[1] = 0.2; stepSkillValue(1, 1); o.stepOdd = skillDeductions[1];
      const rd = { discipline: 'HD', skillsPerformed: 10, skillDeductions: [0.1, 0, 0.3, 0.5, 0, 0, 0.1, 0.3, 0, 0.5], skillTimestamps: Array.from({ length: 10 }, (_, i) => i + 1), skillDDs: new Array(10).fill(''), skillFaults: Array.from({ length: 10 }, () => []), landingDeduction: 0.5, landingTimestamp: 12, landingFaults: ['Step'], rawVideoBaseName: 'x', outputBaseName: 'x' };
      const csv = await buildRoutineFlatCsvPayload(rd).blob.text(); const imp = parseRoutineCsvToStructuredObject(csv);
      o.csvLanding = /landing/i.test(csv.split('\n').slice(1).join('\n')); o.imp = { d: imp.discipline, n: imp.skills.length, l: imp.landing };
      const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; try { drawBurnedOverlays(cv.getContext('2d'), 1280, 720, 10.5, true, rd); drawEndSlateFrame(cv.getContext('2d'), 1280, 720, rd, null, 1); o.draw = 'ok'; } catch (e) { o.draw = 'ERR ' + e.message; }
      setup('TRP'); for (let i = 0; i < 10; i++) recordLiveDeduction(0.1, 't', null, null, i + 1); o.trpA = phase; recordLiveDeduction(0.3, 't', null, null, 11);
      o.trpB = phase; o.trpLanding = document.querySelectorAll('#reviewList .landing-row').length; o.trpPills = document.querySelectorAll('#reviewList .fault-pill-btn').length;
      return o; });
    check('jed HD: keys 0, 1, 3, 5 only; ten skills go straight to review', r.phase === 'review' && JSON.stringify(r.vals) === JSON.stringify([0.1, 0.3, 0.5, 0, 0.1, 0.3, 0.5, 0, 0.1, 0.3]), JSON.stringify([r.phase, r.vals]));
    check('jed HD: no landing row and no fault tags on review', r.rows === 10 && r.landingRows === 0 && r.pills === 0, JSON.stringify([r.rows, r.landingRows, r.pills]));
    check('jed HD: net score is 10.0 minus the 2.2 recorded', r.net === '7.8', r.net);
    check('jed HD: +/- steps follow 0.0, 0.1, 0.3, 0.5', r.step === 0.3 && r.stepOdd === 0.3, JSON.stringify([r.step, r.stepOdd]));
    check('jed HD: CSV has no landing and re-imports as HD', r.csvLanding === false && r.imp.d === 'HD' && r.imp.n === 10 && r.imp.l === null, JSON.stringify([r.csvLanding, r.imp]));
    check('jed HD: overlay and closing card draw', r.draw === 'ok', r.draw);
    check('jed: TRP still has a landing step, landing row and fault tags', r.trpA === 'landing' && r.trpB === 'review' && r.trpLanding === 1 && r.trpPills > 0, JSON.stringify([r.trpA, r.trpB, r.trpLanding, r.trpPills]));
    // HD zone map: picker, saved tag, canvas overlay, live preview
    const z = await p.evaluate(async () => {
      const o = {};
      const mx = 10; currentDiscipline = 'HD'; skillDeductions = [0, 0.1, 0.3, 0.5, 0.3, 0.1, 0, 0.5, 0.3, 0.1]; skillTimestamps = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      skillThumbnails = new Array(mx).fill(null); skillMatchScores = new Array(mx).fill(null); skillDDs = new Array(mx).fill(''); skillFaults = Array.from({ length: mx }, () => []);
      landingDeduction = 0; skillsPerformed = 10; enterReviewPhase();
      o.pickers = document.querySelectorAll('#reviewList .zone-picker').length; o.cellsPerPicker = document.querySelectorAll('#reviewList .zone-picker')[0].children.length;
      o.candidates = document.querySelectorAll('#reviewList .review-row')[2].querySelectorAll('.zone-cell.candidate').length;   // untagged 0.3: 8 edge cells
      setSkillZone(2, 'r0c4'); o.afterCorner = { v: skillDeductions[2], f: skillFaults[2].join() };            // corner tag sets 0.5
      setSkillZone(2, 'r0c4'); o.afterClear = { v: skillDeductions[2], f: skillFaults[2].length };               // same cell again clears the tag, keeps value
      setSkillZone(3, 'r1c2'); o.centre = { v: skillDeductions[3], f: skillFaults[3].join() };                   // centre sets 0.0
      stepSkillValue(3, 1); o.stepDropsTag = skillFaults[3].length;                                              // value change drops a mismatched tag
      setSkillZone(3, 'r1c0'); o.end = { v: skillDeductions[3], f: skillFaults[3].join() };
      const sample = (rd, t, fn) => { const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const ctx = cv.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1280, 720); drawBurnedOverlays(ctx, 1280, 720, t, false, rd); return fn(ctx); };
      const mk = (vals, faults) => ({ discipline: 'HD', skillsPerformed: 10, skillDeductions: vals, skillTimestamps: Array.from({ length: 10 }, (_, i) => i + 1), skillDDs: new Array(10).fill(''), skillFaults: faults, landingDeduction: 0, landingTimestamp: 0, landingFaults: [] });
      // a point 30% in from the top-left of a cell (clear of the red lines and the centre cross)
      const cellPoint = (m, id) => { const c = JudgleRules.HD_CELLS.find(k => k.id === id); let x = 0, w = 0, y = 0; for (let i = 0; i < c.col; i++) x += JudgleRules.HD_MAP_COLS[i]; for (let i = c.col; i < c.col + c.colSpan; i++) w += JudgleRules.HD_MAP_COLS[i]; for (let j = 0; j < c.row; j++) y += JudgleRules.HD_MAP_ROWS[j];
        return [Math.round(m.panelX + m.padT + (x + w * 0.3) * m.gridW), Math.round(m.panelY + m.padT + (y + JudgleRules.HD_MAP_ROWS[c.row] * 0.3) * m.gridH)]; };
      const m = hdZoneMapMetrics(1, 20, 1280, 720);
      const px = (ctx, id) => Array.from(ctx.getImageData(...cellPoint(m, id), 1, 1).data.slice(0, 3));
      const faults = Array.from({ length: 10 }, () => []); faults[3] = ['Top Right Corner'];
      const vals = [0, 0.1, 0.3, 0.5, 0, 0, 0, 0, 0, 0];
      o.red = sample(mk(vals, faults), 4.5, ctx => px(ctx, 'r0c4'));            // tagged 0.5 corner is red
      o.otherCorner = sample(mk(vals, faults), 4.5, ctx => px(ctx, 'r2c0'));    // other corners stay white
      o.pads = sample(mk(vals, faults), 4.5, ctx => Array.from(ctx.getImageData(m.panelX + 2, m.panelY + Math.round(m.panelH / 2), 1, 1).data.slice(0, 3)));   // blue pads round the bed
      o.orange = ['r1c4', 'r0c1', 'r2c1', 'r1c0'].map(id => sample(mk(vals, faults), 3.5, ctx => px(ctx, id)));   // untagged 0.3: top, bottom and both ends
      o.notOrange = ['r1c2', 'r1c1', 'r0c0'].map(id => sample(mk(vals, faults), 3.5, ctx => px(ctx, id)));
      o.yellow = ['r1c1', 'r1c3'].map(id => sample(mk(vals, faults), 2.5, ctx => px(ctx, id)));   // 0.1 yellow, both inner boxes
      o.green = sample(mk([0, 0, 0, 0, 0, 0, 0, 0, 0, 0], faults), 1.5, ctx => px(ctx, 'r1c2'));   // 0.0 green, centre only
      o.hiddenBefore = sample(mk(vals, faults), 0.2, ctx => px(ctx, 'r0c4'));   // map not drawn before the first skill
      o.hiddenEnded = (() => { const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const ctx = cv.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1280, 720); drawBurnedOverlays(ctx, 1280, 720, 11, true, mk(vals, faults)); return px(ctx, 'r1c1'); })();
      o.lineRed = sample(mk(vals, faults), 4.5, ctx => { const d = ctx.getImageData(Math.round(m.panelX + m.padT + m.gridW * 0.25) - 4, Math.round(m.panelY + m.padT + m.gridH * 0.5) - 8, 9, 3).data; let best = [255, 255, 255]; for (let i = 0; i < d.length; i += 4) if (d[i + 1] < best[1]) best = [d[i], d[i + 1], d[i + 2]]; return best; });   // the red line at 0.25 across the bed
      // live preview (same drawing on a canvas)
      skillFaults = faults.map(a => [...a]); skillDeductions = vals.slice(); skillTimestamps = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; skillsPerformed = 10; currentDiscipline = 'HD';
      const el = document.getElementById('overlayZoneMap'); const dm = () => hdZoneMapMetrics(Math.min(window.devicePixelRatio || 1, 2), 0, el.width, el.height);
      const dpx = id => Array.from(el.getContext('2d').getImageData(...cellPoint(dm(), id), 1, 1).data.slice(0, 3));
      updateOverlayZoneMap({ key: 'skill_3', val: 0.5, faults: ['Top Right Corner'], alpha: 1 }, 4.5, false);
      o.domVisible = el.classList.contains('visible'); o.domRed = dpx('r0c4'); o.domOtherCorner = dpx('r2c0');
      updateOverlayZoneMap({ key: 'skill_2', val: 0.3, faults: [], alpha: 1 }, 3.5, false); o.domEdges = ['r0c1', 'r2c1', 'r1c0', 'r1c4'].map(dpx); o.domCentre = dpx('r1c2');
      updateOverlayZoneMap(null, 5.5, true); o.domHiddenEnd = !el.classList.contains('visible');
      currentDiscipline = 'TRP'; updateOverlayZoneMap(null, 4.5, false); o.domHiddenTrp = !el.classList.contains('visible');
      return o; });
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 14);
    const white = a => a.every(v => v > 235);
    check('jed HD zones: a picker per skill, 11 cells each, 4 candidate cells for an untagged 0.3', z.pickers === 10 && z.cellsPerPicker === 11 && z.candidates === 4, JSON.stringify([z.pickers, z.cellsPerPicker, z.candidates]));
    check('jed HD zones: tapping a corner sets 0.5 and tags it; again clears the tag', z.afterCorner.v === 0.5 && z.afterCorner.f === 'Top Right Corner' && z.afterClear.f === 0 && z.afterClear.v === 0.5, JSON.stringify([z.afterCorner, z.afterClear]));
    check('jed HD zones: centre sets 0.0; changing the value drops a mismatched tag; end sets 0.3', z.centre.v === 0 && z.centre.f === 'Centre' && z.stepDropsTag === 0 && z.end.v === 0.3 && z.end.f === 'Left End', JSON.stringify([z.centre, z.stepDropsTag, z.end]));
    check('jed HD overlay: bed is white with blue pads and red lines', white(z.otherCorner) && near(z.pads, [31, 86, 179]) && (z.lineRed[0] > 190 && z.lineRed[1] < 130 && z.lineRed[2] < 130), JSON.stringify([z.otherCorner, z.pads, z.lineRed]));
    check('jed HD overlay: tagged corner lights red, other corners stay white', near(z.red, [244, 67, 54]) && white(z.otherCorner), JSON.stringify([z.red, z.otherCorner]));
    check('jed HD overlay: untagged 0.3 lights the top and bottom edges and both ends in orange, not the centre, inner boxes or corners', z.orange.every(c => near(c, [255, 159, 28])) && z.notOrange.every(white), JSON.stringify([z.orange, z.notOrange]));
    check('jed HD overlay: 0.1 lights both inner boxes yellow and 0.0 lights the centre green', z.yellow.every(c => near(c, [255, 210, 63])) && near(z.green, [53, 208, 127]), JSON.stringify([z.yellow, z.green]));
    check('jed HD overlay: map hidden before the first skill and on the closing card', z.hiddenBefore.every(v => v < 60) && z.hiddenEnded.every(v => v < 60), JSON.stringify([z.hiddenBefore, z.hiddenEnded]));
    check('jed HD live preview: same bed, tagged corner red, untagged edges orange, hides at the end and for TRP', z.domVisible && near(z.domRed, [244, 67, 54]) && white(z.domOtherCorner) && z.domEdges.every(c => near(c, [255, 159, 28])) && white(z.domCentre) && z.domHiddenEnd && z.domHiddenTrp, JSON.stringify([z.domVisible, z.domRed, z.domOtherCorner, z.domEdges, z.domCentre, z.domHiddenEnd, z.domHiddenTrp]));
    // Live score (trampoline): entry on Review, saved with the routine, drawn on the video
    { const lp = await hdCtx.newPage(); watch(lp); await lp.goto(base + 'jed.html'); await lp.waitForTimeout(400);
      await lp.evaluate(() => { selectDiscipline('TRP', document.getElementById('discTrpCard')); skillDeductions = [.2, .1, .2, .1, .3, .2, .1, .2, .2, .3]; skillTimestamps = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20]; landingDeduction = .2; landingTimestamp = 22; skillsPerformed = 10; enterReviewPhase(); });
      check('jed live score: off to start with, no extra boxes', !(await lp.isVisible('#liveScoreBody')) && await lp.locator('#reviewList .zone-picker').count() === 0);
      await lp.check('#liveScoreCheckbox'); await lp.fill('#liveDDList', '801< 811< 803< 800< 801o 811o 40/ 41/ 42/ 43/');
      check('jed live score: a pasted list fills the skills; HD still missing', await lp.inputValue('#ddInput9') === '43/' && /HD 0 of 10/.test(await lp.textContent('#liveScoreStatus')));
      for (let i = 0; i < 10; i++) await lp.locator('#reviewList .review-row').nth(i).locator('.zone-cell[aria-label^="' + (i === 9 ? 'Top Left Corner' : 'Centre') + '"]').click();
      const s = await lp.evaluate(async () => {
        const d = getActiveRoutineSnapshot('x'), back = parseRoutineCsvToStructuredObject(await buildRoutineFlatCsvPayload(d).blob.text());
        const draw = t => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d'), said = [], f = g.fillText.bind(g); g.fillText = (x, ...a) => { said.push(String(x)); f(x, ...a); }; drawBurnedOverlays(g, 1280, 720, t, t > 23, d); return said; };
        const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d'), end = [], f = g.fillText.bind(g); g.fillText = (x, ...a) => { end.push(String(x)); f(x, ...a); }; drawEndSlateFrame(g, 1280, 720, d, null, 1);
        return { ded: skillDeductions.join(), status: document.getElementById('liveScoreStatus').textContent, live: back.liveScore, tof: LiveScore.demoTof(d).map(LiveScore.fmtTof), sk: back.skills[9], mid: draw(8.1), final: draw(24), end }; });
      check('jed live score: total of the four parts; tapping HD leaves the E deductions alone', /E-SCORE 15.8.*HD 9.5.*ToF 1\d\.\d\d.*TOTAL/.test(s.status) && s.ded === '0.2,0.1,0.2,0.1,0.3,0.2,0.1,0.2,0.2,0.3', s.status);
      check('jed live score: saved in the CSV', s.live === true && s.sk.hdZone === 'Top Left Corner' && !('tof' in s.sk), JSON.stringify(s.sk));
      check('jed live score: after skill 4 the video says Demo, E 6.8, HD 4.0 and that skill\'s ToF', ['DEMO · PROVISIONAL', '6.8', '4.0', 'ToF skill 4', s.tof[3] + ' s'].every(x => s.mid.includes(x)), s.mid.join('|'));
      check('jed live score: at the end every skill is listed and the old score card is gone', s.final.includes('Skill 1 (801<)') && s.final.includes('15.8') && !s.final.includes('ROUTINE SCORE'), s.final.join('|'));
      check('jed live score: closing card shows the demo total', s.end.includes('DEMO TOTAL'), s.end.slice(0, 8).join('|'));
      check('jed live score: trampoline only', await lp.evaluate(() => { currentDiscipline = 'DMT'; renderReviewSummary(); const a = document.getElementById('liveScoreCard').classList.contains('hidden') && !getActiveRoutineSnapshot().liveScore; currentDiscipline = 'TRP'; return a; }));
      await lp.close(); }
    // Loading a saved routine file from the setup screen goes straight to Review
    { const lp = await hdCtx.newPage(); watch(lp); lp.on('dialog', d => d.dismiss());
      await lp.goto(base + 'jed.html'); await lp.waitForTimeout(400);
      await lp.setInputFiles('#routineJsonInput', path.join(__dirname, 'fixtures', 'hd-routine.json')); await lp.waitForTimeout(500);
      const s = await lp.evaluate(() => ({ phase, disc: currentDiscipline, rows: document.querySelectorAll('#reviewList .review-row').length, landing: document.querySelectorAll('#reviewList .landing-row').length, zone: document.querySelector('#reviewList .zone-picker-name.set') ? document.querySelector('#reviewList .zone-picker-name.set').textContent : '' }));
      check('jed: loading a saved HD routine shows the Review screen, not Setup', await lp.isVisible('#reviewScreen') && !(await lp.isVisible('#setupScreen')) && s.phase === 'review', JSON.stringify(s));
      check('jed: loaded HD routine has 10 rows, no landing, and keeps its saved zone', s.disc === 'HD' && s.rows === 10 && s.landing === 0 && /Left End/.test(s.zone), JSON.stringify(s));
      await lp.close(); }
    await hdCtx.close(); }

  // 3d-2. Event Analysis: results books plus the saved Australian events; the three views, what it took to get through, copy for email, links
  if (want('events')) { const nc = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
    await nc.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ analysis: 1 })); } catch (e) {} });
    const p = await nc.newPage(); watch(p);
    const settled = () => p.waitForFunction(() => /^(Ready|Results books only|.*load)$/.test(document.getElementById('statusText').textContent), null, { timeout: 10000 }).catch(() => {}).then(() => p.waitForTimeout(150));
    await p.goto(base + 'analysis.html'); await settled();
    const text = sel => p.textContent(sel), table = async n => (await p.$$eval('#tables table', (t, i) => [...t[i].rows].map(r => [...r.cells].map(c => [...c.childNodes].filter(x => !/^(small|svg)$/i.test(x.nodeName)).map(x => x.textContent).join('').trim()).join(' ')), n));
    const fits = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check('analysis: opens on the latest world championships', /Worlds 2026.*Junior Worlds 2026.*WAGC 2026/.test(await text('#pickBody .an-chips')) && await text('#statusText') === 'Ready', await text('#statusText'));
    const men = await table(0);
    check('analysis: Nanjing men, medians', men[1] === 'Worlds 16.67 18.10 14.20 8.95 57.37 \u224864%' && men[3] === 'WAGC (all) 14.78 12.10 14.50 9.20 50.45 71%', JSON.stringify(men));
    check('analysis: a strip for each group, men and women', (await p.$$('#charts .an-mid')).length === 10, (await p.$$('#charts .an-mid')).length);
    check('analysis: events fits a phone, the table without scrolling', await fits() <= 0 && await p.$eval('#tables .an-table', e => e.scrollWidth <= e.clientWidth + 1), await p.$eval('#tables .an-table', e => e.scrollWidth + ' in ' + e.clientWidth));
    await p.click('#charts .an-hit'); check('analysis: tapping a strip shows its numbers', /Men, Worlds.*Median 16\.67.*112 complete routines/.test(await text('.an-tip')), await text('.an-tip').catch(() => 'no tip'));
    await p.click('[data-col="hd"]'); await settled(); await p.click('[data-col="e"]'); await settled(); await p.click('[data-stat="mean"]'); await settled();
    check('analysis: columns off, averages on', (await table(0))[1] === 'Worlds 16.61 17.46 57.13 \u224864%' && /hide=hd,e/.test(p.url()) && /stat=mean/.test(p.url()), (await table(0))[1] + ' ' + p.url());
    await p.click('#btnCopy'); await p.waitForTimeout(200);
    const clip = await p.evaluate(async () => { const i = (await navigator.clipboard.read())[0], g = async t => (await i.getType(t)).text(); return { types: i.types, html: await g('text/html'), text: await g('text/plain') }; });
    check('analysis: copy for email puts a table and the notes on the clipboard', /<table/.test(clip.html) && /17\.46/.test(clip.html) && /What.s included/.test(clip.text) && /Worlds: 16\.61 \/ 17\.46/.test(clip.text), clip.text);
    await p.goto(p.url()); await settled();
    check('analysis: the address opens the same view', (await table(0))[1] === 'Worlds 16.61 17.46 57.13 \u224864%', (await table(0))[1]);
    // What it took to get through: rows in the table, markers on the chart
    await p.goto(base + 'analysis.html?lev=p75,semi,fin&m=total'); await settled();
    { const t = await table(0), marks = async k => (await p.$$('#charts line.an-lv.' + k)).length;
      check('analysis levels: 75%, semi-final and final rows under each event', t.slice(1, 5).map(r => r.trim()).join('|') === 'Worlds 16.67 18.10 14.20 8.95 57.37 \u224864%|75% 17.17 18.95 15.03 9.23 60.02|Semi-final 16.98 18.50 14.70 8.98 58.97 top 24|Final 17.46 19.93 16.25 9.00 62.70 top 8', JSON.stringify(t.slice(1, 5)));
      check('analysis levels: WAGC has no semi-final, and all ages together has no levels', t.slice(9, 13).map(r => r.replace(/ \d+\.\d.*/, '')).join('|') === 'WAGC (all)|WAGC 11-12|75%|Final', JSON.stringify(t.slice(9, 13)));
      check('analysis levels: marked on the strips', await marks('p75') === 0 && await marks('semi') === 4 && await marks('fin') === 10, [await marks('p75'), await marks('semi'), await marks('fin')].join());
      check('analysis levels: a flag with its number for each, and only two colours of dot', /S58\.97/.test(await text('#charts')) && /F62\.70/.test(await text('#charts')) && (await p.$$('#charts .an-flag')).length === 14 && (await p.$$('#charts .an-dot.semi, #charts .an-dot.fin')).length === 0 && (await p.$$('#charts .an-dot-aus')).length > 0, (await p.$$('#charts .an-flag')).length);
      await p.click('[data-mark="p75"]'); await settled(); check('analysis levels: 75% can be added', await marks('p75') === 10);
      await p.click('#charts .an-hit'); check('analysis levels: in the pop-up', /75% 60\.02.*Semi-final 58\.97 \(24 through\).*Final 62\.70 \(8 through\)/.test(await text('.an-tip')), await text('.an-tip').catch(() => 'no tip'));
      await p.click('[data-mark="semi"]'); await settled(); await p.click('[data-mark="p75"]'); await settled(); await p.click('[data-mark="fin"]'); await settled();
      check('analysis levels: markers turn off, and the address keeps it', await marks('semi') + await marks('p75') + await marks('fin') === 0 && (await p.$$('#charts .an-flag')).length === 0 && /marks=none/.test(p.url()), p.url());
      await p.goto(p.url()); await settled(); check('analysis levels: still off from the link', await marks('semi') + await marks('p75') + await marks('fin') === 0 && (await table(0)).length === t.length);
      await p.click('[data-mark="semi"]'); await settled(); check('analysis levels: one back on', await marks('semi') === 4 && await marks('fin') === 0);
      check('analysis levels: fits a phone', await fits() <= 0 && await p.$eval('#tables .an-table', e => e.scrollWidth <= e.clientWidth + 1), await p.$eval('#tables .an-table', e => e.scrollWidth + ' in ' + e.clientWidth)); }
    // An Australian event is tagged and green
    await p.goto(base + 'analysis.html'); await settled(); await p.selectOption('#addEvent', { label: 'National Clubs 2026' }); await settled();
    check('analysis: an Australian event is tagged green in the chips, the table and the chart', (await p.$$('#pickBody .an-chip-home .an-home')).length === 1 && (await p.$$('#tables .an-home')).length > 0 && (await p.$$('#charts .an-half.home')).length > 0 &&
      await p.$eval('#charts .an-half.home', e => getComputedStyle(e).fill) !== await p.$eval('#charts .an-half:not(.home)', e => getComputedStyle(e).fill), await text('#pickBody .an-chips'));
    // Trends: the international season
    await p.goto(base + 'analysis.html?view=time&m=total'); await settled();
    check('analysis trends: World Cups and Worlds in date order, with the median, semi-final, final and Australians', (await table(0))[0] === 'Event Median Semi Final Aus' && (await table(0))[10] === 'Worlds 2026 57.37 58.97 62.70 57.63*' && /^Worlds 2022/.test((await table(0))[1]) && (await table(0)).length === 11, JSON.stringify(await table(0)));
    check('analysis trends: three lines for men and for women, Australians as dots', (await p.$$('#charts path.an-line')).length === 6 && (await p.$$('#charts .an-pt.aus')).length === 20, [(await p.$$('#charts path.an-line')).length, (await p.$$('#charts .an-pt.aus')).length].join());
    check('analysis trends: the chart comes before the table, and it fits a phone', await p.evaluate(() => document.getElementById('chartCard').getBoundingClientRect().top < document.getElementById('tableCard').getBoundingClientRect().top) && await fits() <= 0 && await p.$eval('#tables .an-table', e => e.scrollWidth <= e.clientWidth + 1));
    await p.click('#charts .an-hit'); check('analysis trends: tapping the chart shows that event', /Men, .*Median .*Semi-final .*Final /.test(await text('.an-tip')), await text('.an-tip').catch(() => 'no tip'));
    await p.selectOption('#yearSel', '2026'); await settled(); await p.click('[data-line="semi"]'); await settled(); await p.click('[data-line="p75"]'); await settled();
    check('analysis trends: one season, lines on and off', (await table(0)).map(r => r.split(' ')[0]).join('|') === 'Event|Alkmaar|Arosa|Riccione|Worlds' && (await table(0))[0] === 'Event Median 75% Final Aus' && /year=2026/.test(p.url()) && /lines=all,fin,aus,p75/.test(p.url()), JSON.stringify(await table(0)) + p.url());
    await p.click('[data-line="home"]'); await settled();
    check('analysis trends: Australian events can be laid over it', await p.$eval('[data-line="home"]', e => e.getAttribute('aria-pressed')) === 'true' && await fits() <= 0);
    await p.goto(base + 'analysis.html?view=time&m=dd&series=worlds'); await settled();
    check('analysis trends: Worlds only, with the DD change marked', (await table(0)).slice(1).map(r => r.split(' ').slice(0, 3).join(' ')).join('|') === 'Worlds 2022 15.80|Worlds 2023 15.90|Worlds 2025 17.45|Worlds 2026 18.10' && (await p.$$('#charts .an-rule')).length === 2 && /1 January 2025/.test(await text('#warnings')), JSON.stringify(await table(0)));
    await p.selectOption('#seriesSel', 'ages'); await settled(); await p.selectOption('#ageSel', 'JU17'); await settled();
    check('analysis trends: 15-16s join WAGC and Junior Worlds', (await table(0)).slice(1).map(r => r.replace(/ \d.*/, '')).join('|') === 'WAGC|WAGC|Junior Worlds|Junior Worlds', JSON.stringify(await table(0)));
    await p.goto(base + 'analysis.html?view=ages&set=w2026'); await settled();
    check('analysis: an old Age groups link opens Trends', await p.$eval('[data-view="time"]', e => e.classList.contains('active') || e.getAttribute('aria-pressed') === 'true' || e.classList.contains('on')) && (await table(0)).length > 5, await text('#tableTitle'));
    // Australia v the world: at the same events, then an Australian event from the saved list
    await p.goto(base + 'analysis.html?m=dd'); await settled(); await p.click('[data-view="aus"]'); await settled();
    check('analysis v world: the same events', (await table(0))[5] === 'Senior 17.90* 18.10 \u22120.20 48% 18.50 19.93' && await fits() <= 0 && await p.$eval('#tables .an-table', e => e.scrollWidth <= e.clientWidth + 1), (await table(0))[5]);
    const homes = await p.$$eval('#ausSel option', o => o.map(x => x.textContent));
    check('analysis v world: Australian events from the Events page, overseas ones left out', homes.includes('National Clubs 2026') && homes.includes('QLD State Championships 2025') && !homes.some(h => /World Cup/.test(h)), homes.join('|'));
    await p.selectOption('#ausSel', { label: 'National Clubs 2026' }); await settled();
    check('analysis v world: an Australian event against the world, with the two-panels note', /National Clubs 2026 v world championships 2026/.test(await text('#tableTitle')) && /Two different judging panels/.test(await text('#warnings')) && (await table(0)).length > 1, await text('#tableTitle') + ' / ' + await text('#tables'));
    // Double mini and tumbling
    await p.goto(base + 'analysis.html?disc=DMT&m=pen'); await settled();
    check('analysis DMT: pass numbers with the average landing penalty', (await table(0))[0] === 'Event DD E Landing (avg) Total Complete' && (await table(0))[1] === 'Worlds 9.20 18.50 0.36 27.20 \u224878%', JSON.stringify((await table(0)).slice(0, 2)));
    await p.click('[data-disc="TUM"]'); await settled();
    check('analysis TUM: numbers and strips', (await table(1)).length === 7 && (await p.$$('#charts .an-mid')).length === 10 && (await p.$$('#charts line.an-lv.fin')).length === 10, JSON.stringify(await table(1)));
    await p.selectOption('#roundSel', 'T'); await settled(); await p.click('[data-disc="TRP"]'); await settled();
    check('analysis: a round with nothing for an event just leaves it out', (await table(0)).length === 2, JSON.stringify(await table(0)));
    // No proxy: the results books still work
    await p.route('**/qualify/decisions', r => r.abort()); await p.goto(base + 'analysis.html'); await settled();
    check('analysis: without the proxy it says so and still shows the results books', await text('#statusText') === 'Results books only' && (await table(0)).length === 7, await text('#statusText'));
    await nc.close(); }

  // 3d-3. Selectors: how are scores tracking? Results books only are enough; the saved events join if they are World Cups
  if (want('events')) { const nc = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
    await nc.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ selectors: 1 })); } catch (e) {} });
    const p = await nc.newPage(); watch(p); await p.clock.setFixedTime(new Date('2027-01-01T12:00:00+10:00'));
    const settled = () => p.waitForFunction(() => /^(Ready|Results books only|.*load)$/.test(document.getElementById('statusText').textContent), null, { timeout: 15000 }).catch(() => {}).then(() => p.waitForTimeout(150));
    const text = sel => p.textContent(sel), count = async sel => (await p.$$(sel)).length;
    const table = (box, n) => p.$$eval(box + ' table', (t, i) => [...t[i].rows].map(r => [...r.cells].map(c => c.textContent.trim()).join(' ')), n);
    const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.an-table')].every(e => e.scrollWidth <= e.clientWidth + 1));
    // the saved "World Cup Overseas 2026" from the Events page is made up: leave it out
    await p.route('**/qualify/decisions', r => r.fulfill({ contentType: 'application/json', body: '{}' }));
    await p.goto(base + 'selectors.html'); await settled();
    check('selectors: opens on this Olympic cycle, men and women', await text('#statusText') === 'Ready' && /Men5 of 6 events we made the semi-final1 of 6 events we made the final/.test(await text('#now')) && /Women2 of 6.*0 of 6/.test(await text('#now')), await text('#now'));
    check('selectors: a strip per event with GA\'s scores through them', await count('#spread .an-hit') === 12 && await count('#spread .an-flag') === 24 && await count('#spread .an-guide') === 6 && /A 59\.4\s+\u00b7\s+B 56\.8\s+\u00b7\s+C 55\.0/.test(await text('#spread')) && await count('#spread .an-dot-aus') > 10, [await count('#spread .an-hit'), await count('#spread .an-flag'), await count('#spread .an-guide')].join());
    check('selectors: tracking lines for the semi-final, final and our best', await count('#track path.an-line') === 6 && await count('#track path.an-line.best') === 2);
    const men = await table('#results', 0), ga = await table('#ga', 0);
    check('selectors: our results', men.length === 7 && men[4] === 'Arosa World Cup 2026 60.28 11th20 pts +2.152 of 4 +1.120 of 4' && men[6] === 'Worlds 2026 58.81 28th \u22120.160 of 3 \u22123.890 of 3', JSON.stringify(men));
    const axis = () => p.$$eval('#spread svg', l => l.map(v => { const y = Math.max(...[...v.querySelectorAll('text.an-tick')].map(t => +t.getAttribute('y'))); return [...v.querySelectorAll('text.an-tick')].filter(t => +t.getAttribute('y') === y).map(t => t.textContent + '@' + Math.round(t.getAttribute('x'))).join(' '); }));
    const scales = [await axis()]; await p.click('[data-m="e"]'); await settled(); scales.push(await axis()); await p.click('[data-m="total"]'); await settled();
    check('selectors: men and women have their own scale on Total, and share one on E', scales[0].length === 2 && scales[0][0] !== scales[0][1] && scales[1][0] === scales[1][1] && scales.flat().every(t => t.split(' ').length > 1), JSON.stringify(scales));
    check('selectors: where GA\'s scores place', ga[0] === 'Event A59.4 B56.8 C55.0 Semi' && ga[6] === 'Worlds 2026 21st 44th 55th top 24' && await count('#ga .se-up') > 5, JSON.stringify(ga));
    check('selectors: no athlete is named', !/[A-Z]{3,} |Surname/.test(await text('#spread')) && await p.evaluate(() => !/"(Surname|GivenName)"/.test(document.body.innerHTML)));
    check('selectors: fits a phone', await fits());
    await p.click('#spread .an-hit'); check('selectors: tapping a strip shows the event', /Men, Riccione World Cup 2025.*Australians: 3 entered, 1 in the semi-final, 0 in the final/.test(await text('.an-tip')), await text('.an-tip').catch(() => 'no tip'));
    await p.click('[data-info="roadNote"]'); check('selectors: what counts for LA 2028, and the next events', /best three results count, with no more than two from 2027/.test(await text('#roadNote')) && await p.isVisible('#roadNote') && await count('#road li') === 5 && await count('#road .se-og') === 4, await text('#road'));
    await p.click('#btnCopy'); await p.waitForTimeout(200);
    const clip = await p.evaluate(async () => { const i = (await navigator.clipboard.read())[0], g = async t => (await i.getType(t)).text(); return { html: await g('text/html'), text: await g('text/plain') }; });
    check('selectors: copy for email has both tables', (clip.html.match(/<table/g) || []).length === 4 && /Worlds 2026: 58\.81 \/ 28th/.test(clip.text) && /Worlds 2026: 21st \/ 44th \/ 55th \/ top 24/.test(clip.text), clip.text.slice(0, 400));
    await p.selectOption('#gaSel', 'snrSquad'); await settled(); await p.click('[data-m="obj"]'); await settled(); await p.click('[data-sex="M"]'); await settled(); await p.selectOption('#spanSel', 'all'); await settled();
    check('selectors: squad scores, objective score, men, all years', /P 44\.0.*PR 43\.3.*PP 43\.0.*Dev 41\.0/.test(await text('#spread')) && (await table('#results', 0)).length === 11 && await count('#results table') === 1 && /Paris 2024/.test((await table('#results', 0))[3]) && /ga=snrSquad/.test(p.url()), p.url());
    await p.click('[data-mark="fin"]'); await settled(); await p.click('[data-line="best"]'); await settled(); await p.goto(p.url()); await settled();
    check('selectors: the address opens the same view', await count('#spread line.an-lv.fin') === 0 && await count('#spread line.an-lv.semi') === 10 && await count('#track path.an-line.best') === 0 && await p.inputValue('#spanSel') === 'all' && await fits(), p.url());
    await p.selectOption('#gaSel', 'none'); await settled(); check('selectors: GA scores can be hidden', await count('.an-guide') === 0 && await p.isHidden('#gaCard'));
    await p.click('[data-m="e"]'); await settled(); check('selectors: a number GA sets no score for', /Our results: E/.test(await text('#tableTitle')) && await count('#spread .an-hit') === 10);
    await nc.close(); }

  // 3d-3b. World Cups as they are on Sporttech: competitions called just "Men", women straight to a final, and one that is also a results book
  if (want('events')) { const nc = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await nc.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ selectors: 1, athlete: 1 })); } catch (e) {} });
    const p = await nc.newPage(); watch(p); await p.clock.setFixedTime(new Date('2027-01-01T12:00:00+10:00'));
    const like = (fig, id, title, begin) => { const m = JSON.parse(fs.readFileSync(path.join(root, 'data/events/b0000000-2026-4000-8000-0000000' + fig + '.json'), 'utf8')); m.Event = { Title: title, StartDate: begin + 'T00:00:00Z', UUID: id };
      Object.values(m.Competitions).forEach(c => { const w = /Women/.test(c.Title); Object.assign(c, { Title: w ? 'Women' : 'Men', AgeGroup: 'SEN' }); if (w && fig === '18302') c.Stages = c.Stages.filter(s => m.Stages[s].Kind !== 6); });
      return { id, name: title, begin, host: 'Other', book: false, uses: { dash: true }, m }; };
    const two = [like('18302', '11111111-2222-4333-8444-000000000001', 'FIG World Cup 2026 COTTBUS', '2026-10-17'), like('18300', '11111111-2222-4333-8444-000000000002', 'FIG TRA World Cup - 53rd Nissen Cup - ID 18300', '2026-06-26')];
    const list = two.map(({ m, ...e }) => e), arosa = { id: 'b0000000-2026-4000-8000-000000018300', name: 'FIG Trampoline World Cup Arosa 2026 (53rd Nissen Cup)', begin: '2026-06-25', host: 'Other' };
    await p.route('**/qualify/decisions', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ eventLibrary: { events: list }, athleteDefaults: { events: list.concat(arosa) } }) }));
    await p.route('**/qualify/event/*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(two.find(e => r.request().url().endsWith(e.id)).m) }));
    const ready = re => p.waitForFunction(x => new RegExp(x).test(document.getElementById('statusText').textContent), re, { timeout: 15000 }).catch(() => {}).then(() => p.waitForTimeout(200));
    await p.goto(base + 'selectors.html'); await ready('^(Ready|.*load)$');
    const rows = n => p.$$eval('#results table', (t, i) => [...t[i].rows].slice(1).map(r => [...r.cells].map(c => c.textContent.trim()).join(' ')), n), men = await rows(0), women = await rows(1);
    check('selectors: a World Cup on Sporttech with plain names counts, and one in both places counts once', men.length === 7 && men.filter(t => /^Arosa World Cup 2026 60\.28 11th/.test(t)).length === 1 && /^Cottbus World Cup 2026 59\.67/.test(men[5]), JSON.stringify(men));
    check('selectors: no semi-final held: said so, and only counted for the finals', /^Cottbus World Cup 2026 .*-none held/.test(women[5]) && /Women2 of 6 events we made the semi-final0 of 7 events we made the final/.test(await p.textContent('#now')) && /-final 8$/.test((await p.$$eval('#ga table', t => [...t[1].rows].map(r => r.textContent.trim())))[6]), JSON.stringify(women[5]) + await p.textContent('#now'));
    await p.goto(base + 'athlete.html'); await ready('loaded');
    const evs = await p.$$eval('#eventsTable tr', t => t.map(r => r.textContent));
    check('athlete dashboard: an event in both places is counted once, from Sporttech', evs.filter(t => /Listed twice, counted once/.test(t)).length === 1 && /results bookListed twice/.test(evs.find(t => /Listed twice/.test(t))) && / 2 events /.test(await p.textContent('#headSub')), JSON.stringify(evs) + await p.textContent('#headSub'));
    await nc.close(); }

  // 3d-4. Squad: one row per athlete, against the real worker. Who is in the squad is private, so the Australians in the World Cup and World
  // Championships results books are given made-up names here ("Testa Alpha", "Testa Bravo" ... in the order they appear).
  if (want('events')) { const QR = require('../js/qualify-rules.js'), AR = require('../js/analysis-rules.js');
    const SURNAMES = 'Alpha Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey Xray Yankee Zulu'.split(' ');
    const given = {}, others = {}, renamed = {}, dir = path.join(root, 'data', 'events');
    JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).filter(e => e.begin >= '2025-01-01' && ['wcup', 'worlds'].includes(AR.kindOf(e))).sort((a, b) => a.begin.localeCompare(b.begin)).forEach(e => {
      const m = JSON.parse(fs.readFileSync(path.join(dir, e.id + '.json'), 'utf8')), trp = new Set();
      Object.values(m.Competitions).filter(c => QR.competitionSource(c).disc === 'TRP').forEach(c => c.Stages.forEach(s => m.Stages[s].Groups.forEach(g => m.Groups[g].Performances.forEach(x => m.Performances[x].Athletes.forEach(a => trp.add(String(a)))))));
      Object.keys(m.Athletes).filter(a => trp.has(a) && m.Athletes[a].Representing === 'AUS').forEach(a => {
        const k = QR.nameKey(m.Athletes[a].GivenName + ' ' + m.Athletes[a].Surname); given[k] = given[k] || SURNAMES[Object.keys(given).length] || 'Other';
        Object.assign(m.Athletes[a], { GivenName: 'Testa', Surname: given[k] }); });
      // Double mini and tumbling: the Australians who aren't in trampoline are "Minny Alpha" ...
      Object.keys(m.Athletes).filter(a => !trp.has(a) && m.Athletes[a].Representing === 'AUS').forEach(a => {
        const k = QR.nameKey(m.Athletes[a].GivenName + ' ' + m.Athletes[a].Surname); if (given[k]) return Object.assign(m.Athletes[a], { GivenName: 'Testa', Surname: given[k] });
        others[k] = others[k] || SURNAMES[Object.keys(others).length] || 'Other'; Object.assign(m.Athletes[a], { GivenName: 'Minny', Surname: others[k] }); });
      renamed[e.id] = JSON.stringify(m); });
    const open = async () => { const nc = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'], serviceWorkers: 'block' });      // blocked: it would fetch the real names
      await nc.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ squad: 1 })); } catch (e) {} });
      const p = await nc.newPage(); watch(p); p.on('dialog', d => d.accept()); await p.clock.setFixedTime(new Date('2027-01-01T12:00:00+10:00'));
      await p.route('**/qualify/decisions', r => r.fulfill({ contentType: 'application/json', body: '{}' }));
      await p.route('**/data/events/*.json', r => { const id = r.request().url().match(/([^/]+)\.json/)[1]; return renamed[id] ? r.fulfill({ contentType: 'application/json', body: renamed[id] }) : r.continue(); });
      await p.goto(base + 'squad.html'); await p.waitForTimeout(300); return { nc, p }; };
    const { nc, p } = await open(), text = (sel, q) => (q || p).textContent(sel), count = async (sel, q) => (await (q || p).$$(sel)).length;
    const settled = q => (q || p).waitForFunction(() => /^(Ready|Saved|Results books only|.*load)$/.test(document.getElementById('statusText').textContent), null, { timeout: 15000 }).catch(() => {}).then(() => (q || p).waitForTimeout(250));
    const rows = n => p.$$eval('#athletes > .an-table > table', (t, i) => [...t[i].rows].map(r => [...r.cells].map(c => c.textContent.trim()).join(' ')), n);
    const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.an-table')].every(e => e.scrollWidth <= e.clientWidth + 1));
    check('squad: signed out shows only the sign-in', await p.isVisible('#signinCard') && await p.isHidden('#app') && await text('#athletes') === '');
    await p.fill('#pw', 'AAAA-BBBB-CCCC'); await p.click('#signinForm [type=submit]'); await p.waitForTimeout(300);
    check('squad: no selectors\' password yet says so', /no selectors' password yet/.test(await text('#signinError')), await text('#signinError'));
    await p.click('#btnMode'); await p.fill('#pw', 'jump'); await p.fill('#who', 'Ed'); await p.click('#signinForm [type=submit]'); await p.waitForSelector('#app:not(.hidden)'); await settled();
    check('squad: an editor starts with an empty list, open', await p.isVisible('#emptyCard') && await p.isHidden('#tableCard') && await p.isVisible('#sqText') && /only editors can open/.test(await text('#passText')), await text('#passText'));
    const list = 'Senior Men\nNAME\tCLUB\tSTATE\nTesta Bravo\tSometown Gymnastics\tNSW\nTesta Charlie\tSometown Gymnastics\tNSW\nTesta Delta\nSometown Youth Club\nVIC\nSenior Women\n', checks = () => p.$$eval('#sqCheck li', l => l.map(x => x.textContent.trim()).join('; '));
    await p.fill('#sqTitle', '2027 Test Squad'); await p.fill('#sqText', list + 'Testa Ecco\nTesta Kilo\nNobody Known'); await p.waitForTimeout(450);
    check('squad: pasted names are checked against the results, clubs left out', /^Testa Bravo18 routines found; Testa Charlie9 routines found; Testa Delta4 routines found; Testa Ecconot found\. Is it:Testa Echo; Testa Kilo2 routines found; Nobody Knownno results yet$/.test(await checks()) && await text('#sqLeft') === 'Left out: Sometown Youth Club', await checks() + ' | ' + await text('#sqLeft'));
    await p.click('#sqCheck [data-pick="Testa Ecco"]'); check('squad: tapping the similar name uses those results', /Testa Eccoresults of Testa Echo, \d+ routines found/.test(await checks()), await checks());
    await p.click('#btnSave'); await p.waitForSelector('#tableCard:not(.hidden)'); await settled();
    const kept = JSON.parse(qualifyKV['squad:data']);
    check('squad: saved on the proxy, with the record picked', kept.title === '2027 Test Squad' && kept.by === 'Ed' && kept.athletes.map(x => x.n + x.g).join() === 'Testa BravoM,Testa CharlieM,Testa DeltaM,Testa EccoF,Testa KiloF,Nobody KnownF' && /echo/.test(kept.athletes[3].k), qualifyKV['squad:data']);
    const men = await rows(0), women = await rows(1);
    check('squad: a row per athlete in the list\'s order, usual score and best against Worlds 2026', men.join('; ') === 'Athlete Usual Best To semi To final Done; Testa Bravo 59.17\u22120.71 61.31 +0.20 \u22123.54 67%8/12; Testa Charlie 57.70* 58.83 \u22121.28 \u22125.01 40%2/5; Testa Delta - - - - 0%0/2' && women.length === 4 && /^Nobody Known - - - - -$/.test(women[3]) && await count('#athletes td.se-up') === 2 && await fits(), JSON.stringify([men, women]));
    check('squad: how many are at the semi-final and final scores', /Men1 of 3 at the semi-final score0 of 3 at the final score.*58\.97.*62\.70.*No complete routine yet1/.test(await text('#now')) && /Women0 of 3/.test(await text('#now')), await text('#now'));
    // Each athlete's row in words, and WRONG when a number isn't on its line, or a gap doesn't match the side of the S line it is on.
    const people = () => p.$$eval('#spread .an-chart', l => l.map(b => [...b.querySelectorAll('.an-person')].map(v => { const t = s => [...v.querySelectorAll(s)], S = v.querySelector('line.an-lv.semi'), at = e => e.getBoundingClientRect(), mids = t('.an-mid'), gaps = t('.an-gap'), name = v.querySelector('.an-name');
      const bad = t('.an-row-value').some((n, k) => Math.abs(at(n).left + at(n).width / 2 - at(mids[k]).left) > 12 || at(n).bottom > at(mids[k]).top + 2 || at(n).top < at(name).bottom - 4 || (S && (at(mids[k]).left < at(S).left - 0.5) !== /^\u2212/.test(gaps[k].textContent)));
      return [name.textContent].concat(t('.an-row-value').map((n, k) => n.textContent + ' ' + gaps[k].textContent), t('.an-part').map(x => x.textContent), t('.an-tick').filter(x => /^No /.test(x.textContent)).map(x => x.textContent), bad ? 'WRONG' : []).join(' | '); }).join('; ')));
    const simple = await people();
    check('squad: opens simple: one number for each athlete, and the gap on each part', simple.length === 2 && /^Testa Bravo \| Usual 59\.17 \+0\.20 \| DD [+\u2212]\d\.\d\d \| ToF [+\u2212]\d\.\d\d \| E [+\u2212]\d\.\d\d \| HD [+\u2212]\d\.\d\d; Testa Charlie \| 57\.70\* \u22121\.28 \| DD \u2212.* \| HD \S+; Testa Delta \| No complete routine in this period$/.test(simple[0]) && /Nobody Known \| No results found under this name$/.test(simple[1]) && !/WRONG/.test(simple.join()) &&
      await count('#spread line.an-lv.fin') === 4 && await count('#spread .an-dot') === 0 && /58\.97.*62\.70/.test(await text('#spread')) && !/m=/.test(p.url()) && /\* fewer than three complete routines/.test(await text('#spreadKey')) && await fits(), JSON.stringify(simple));
    check('squad: the table is closed until it is wanted', !(await p.$eval('#tableCard', d => d.open)) && await p.isHidden('#athletes'));
    await p.click('#tableCard summary'); check('squad: and fits the phone when open', await p.isVisible('#athletes') && await fits()); await p.click('#tableCard summary');
    await p.click('[data-open="Testa Charlie"]'); await settled(); const opened = (await people())[0].split('; ')[1];
    check('squad: tapping an athlete adds their DD and ToF graphs', /^Testa Charlie \| 57\.70\* \u22121\.28 \| \d\d\.\d\d\* [+\u2212]\S+ \| \d\d\.\d\d\* [+\u2212]\S+$/.test(opened) && await p.getAttribute('[data-open="Testa Charlie"]', 'aria-expanded') === 'true' && await count('#spread .an-person') === 6, opened);
    check('squad: and where they would have placed, GA\'s scores and every event, as facts and not advice', /Lowest total 5\d\.\d\d, highest 58\.83\. 2 of 5 routines complete\..*Against Worlds 2026.*would have been 35th of 90 in qualification\./.test(await text('.sq-card')) && !/Furthest/.test(await text('#spread')) && /Team: [ABC]\./.test(await text('.sq-card')) && /Arosa World Cup 2026.*2 of 3 complete.*Alkmaar World Cup 2026/.test(await text('.sq-card')) && await fits(), await text('.sq-card').catch(() => 'no card'));
    check('squad: the Athlete Dashboard link is the first thing on the card', await p.$eval('.sq-card', c => c.firstElementChild.querySelector('a') && c.querySelectorAll('a').length === 1 && /^athlete\.html\?athlete=.*&disc=TRP$/.test(c.querySelector('a').getAttribute('href'))), await text('.sq-card'));
    const where = sel => p.$eval(sel, e => e.getBoundingClientRect().top); await p.$eval('#spread [data-open="Testa Kilo"]', e => e.scrollIntoView({ block: 'center' })); const before = await where('[data-open="Testa Kilo"]');
    await p.click('[data-open="Testa Kilo"]'); await settled(); check('squad: opening another closes the first, and the one tapped stays where it was', await count('.sq-card') === 1 && Math.abs(await where('[data-open="Testa Kilo"]') - before) < 2, before + ' ' + await where('[data-open="Testa Kilo"]'));
    await p.click('[data-open="Testa Kilo"]'); await settled(); check('squad: tapping again closes it', await count('.sq-card') === 0);
    await p.click('[data-open="Testa Delta"]'); await settled(); check('squad: an athlete with nothing complete still opens, with their events', /2 complete|0 of \d complete/.test(await text('.sq-card')) && !/Lowest total/.test(await text('.sq-card')), await text('.sq-card')); await p.click('[data-open="Testa Delta"]'); await settled();
    await p.click('[data-mark="semi"]'); await settled(); check('squad: with the semi-final off, the gaps are to the final', await count('#spread line.an-lv.semi') === 0 && /To final/.test(await text('#spread')) && /\u22123\.54/.test((await people())[0]), (await people())[0]);
    await p.click('[data-mark="semi"]'); await settled(); await p.click('[data-m="all"]'); await settled(); const three = await people();
    check('squad: Total, DD and ToF for everyone at once', /^Testa Bravo \| Usual 59\.17 \+0\.20 \| \d\d\.\d\d [+\u2212]\S+ \| \d\d\.\d\d [+\u2212]\S+; Testa Charlie \| 57\.70\* /.test(three[0]) && !/WRONG/.test(three.join()) && await count('#spread .an-mid') === 12 && await count('#markChips [data-mark="ga"]') === 0 && /Total 58\.97 \u00b7 DD 18\.50 \u00b7 ToF 16\.98/.test(await text('#spread')) && /m=all/.test(p.url()) && await fits(), JSON.stringify(three));
    await p.selectOption('#vsSel', { label: 'Arosa World Cup 2026' }); await settled(); await p.click('[data-m="dd"]'); await settled(); await p.click('[data-mark="ga"]'); await settled(); await p.click('[data-sex="M"]'); await settled();
    check('squad: compare with another event, DD, GA scores, men only', (await rows(0))[1] !== men[1] && /^Testa Bravo 59\.17/.test((await rows(0))[1]) && await count('#spread .an-guide') === 9 && await count('#spread .an-guide-text') === 3 && await count('#athletes > .an-table') === 1 && await fits(), JSON.stringify(await rows(0)));
    check('squad: the address keeps the view but never a name', /vs=/.test(p.url()) && /m=dd/.test(p.url()) && !/testa|bravo|charlie|nobody/i.test(p.url()), p.url());
    await p.selectOption('#spanSel', 'cycle'); await settled(); await p.selectOption('#fromSel', 'intl'); await settled();
    check('squad: this Olympic cycle has more routines and no change on the year before', /^Testa Bravo \d\d\.\d\d \d\d\.\d\d [+\u2212]\S+ [+\u2212]\S+ 72%13\/18$/.test((await rows(0))[1]), (await rows(0))[1]);
    // double mini: both passes added. Testa Bravo is in both squads.
    await p.selectOption('#spanSel', '12m'); await p.selectOption('#fromSel', 'all'); await p.click('[data-sex=""]'); await settled();
    await p.evaluate(() => { document.getElementById('listCard').open = true; });
    check('squad: the saved list comes back with a heading for each discipline', /^TRP\n\nMen\nTesta Bravo\n[^]*\n\nDMT\n\nMen\n\nWomen\n\nTUM\n\nMen\n\nWomen$/.test(await p.inputValue('#sqText')), await p.inputValue('#sqText'));
    await p.click('[data-disc="DMT"]'); await settled(); check('squad: a discipline with no squad yet says so', await text('#emptyTitle') === 'No DMT squad yet' && await p.isVisible('#discSeg') && await p.isHidden('#tableCard') && await p.isHidden('#filters'), await text('#emptyCard'));
    await p.fill('#sqText', (await p.inputValue('#sqText')).replace('DMT\n\nMen\n\nWomen', 'DMT\nMen\nTesta Charlie\nMinny Golf\nTesta Hotel\nWomen\nMinny Charlie\nMinny Echo\nMinny Foxtrot')); await p.waitForTimeout(450);
    check('squad: names under DMT are checked against double mini rounds', /; DMT; Testa Charlie3 rounds found; Minny Golf2 rounds found; Testa Hotel3 rounds found; Minny Charlie3 rounds found; Minny Echo2 rounds found; Minny Foxtrot2 rounds found$/.test(await checks()) && /^TRP; Testa Bravo18 routines found/.test(await checks()), await checks());
    await p.click('#btnSave'); await p.waitForSelector('#tableCard:not(.hidden)'); await settled(); await p.click('[data-m="all"]'); await settled(); const now2 = JSON.parse(qualifyKV['squad:data']);
    check('squad: saved with their discipline, one athlete in both', now2.athletes.filter(x => x.n === 'Testa Charlie').map(x => x.d + x.g).join() === 'TRPM,DMTM' && now2.athletes.length === 12, qualifyKV['squad:data']);
    const dm = await rows(0), dw = await rows(1);
    check('squad: double mini: both passes added, against Worlds 2026', dm.join('; ') === 'Athlete Usual Best To semi To final Done; Testa Charlie 50.30* 50.30 \u22121.70 \u22124.65 100%1/1; Minny Golf 52.90* 52.90 +0.90 \u22122.05 100%1/1; Testa Hotel 50.40* 50.40 \u22121.60 \u22124.55 50%1/2' &&
      dw.slice(1).join('; ') === 'Minny Charlie 48.05* 48.20 \u22120.95 \u22123.08 100%2/2; Minny Echo 50.90* 50.90 +1.90 \u22120.23 100%1/1; Minny Foxtrot 49.00* 49.00 0.00 \u22122.13 100%1/1' && await fits(), JSON.stringify([dm, dw]));
    check('squad: double mini: two graphs each, total and DD', await count('#spread .an-mid') === 12 && /Total 52\.00 \u00b7 DD 17\.60/.test(await text('#spread')) && /One round \(both passes\)/.test(await text('#spreadLegend')) && (await text('#measureSeg')) === 'TotalDDETotal \u00b7 DD' && /Semi-final cut-off52\.00.*Final level54\.95/.test(await text('#now')), await text('#spread'));
    await p.click('[data-open="Testa Hotel"]'); await settled(); check('squad: double mini card: DD and E, GA\'s scores, one-pass finals, the dashboard on double mini', /would have been \d+\w\w of 50 in qualification/.test(await text('.sq-card')) && /Worlds 2026.*a pass not complete.*Alkmaar World Cup 2026.*both passes complete/.test(await text('.sq-card')) && /Team: /.test(await text('.sq-card')) && /disc=DMT/.test(await p.getAttribute('.sq-card a', 'href')) && !/ToF|HD/.test(await text('.sq-card')) && await fits(), await text('.sq-card')); await p.click('[data-open="Testa Hotel"]');
    await p.selectOption('#vsSel', { label: 'Alkmaar World Cup 2026' }); await settled(); check('squad: a World Cup that went straight to a double mini final', /no semi-final was held/.test(await text('#now')) && /Final cut-off49\.10/.test(await text('#now')) && /To final/.test(await text('#spread')) && await count('#spread line.an-lv.semi') === 0 && /disc=DMT/.test(p.url()) && !/testa|minny/i.test(p.url()) && (await p.$$eval('#vsSel option', l => l.map(x => x.textContent))).join() === 'Worlds 2026,Alkmaar World Cup 2026,Worlds 2025,Riccione World Cup 2025', await text('#now'));

    // the selectors' password: made on the page, shown once, opens the page on another phone but changes nothing
    await p.click('#passCard summary'); await p.click('#btnNewPass'); await p.waitForSelector('#newPass:not(.hidden)'); const code = await text('#newPassText'); await p.click('#btnCopyPass'); await p.waitForTimeout(150);
    check('squad: a selectors\' password is made and can be copied', /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code) && await p.evaluate(() => navigator.clipboard.readText()) === code && /On since \d+ \w+ 20\d\d, made by Ed/.test(await text('#passText')) && !JSON.stringify(qualifyKV).includes(code.replace(/-/g, '')), code + ' ' + await text('#passText'));
    const two = await open(), q = two.p;
    await q.fill('#pw', code.toLowerCase()); await q.fill('#who', 'Sel'); await q.click('#signinForm [type=submit]'); await q.waitForSelector('#tableCard:not(.hidden)'); await settled(q);
    check('squad: a selector sees the athletes and can\'t edit', /Testa Bravo/.test(await text('#athletes', q)) && await text('#discSeg', q) === 'TRPDMT' && await q.isHidden('#listCard') && await q.isHidden('#passCard') && /Signed in as Sel \u00b7/.test(await text('#signedIn', q)), await text('#signedIn', q));
    const held = await q.evaluate(() => JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)));
    check('squad: no names and no password kept on the phone', !/testa|minny|bravo/i.test(held) && !held.includes(code) && !held.toUpperCase().includes(code), held);
    await q.click('#btnSignOut'); check('squad: signing out takes the names off the page', await q.isVisible('#signinCard') && !/Testa/.test(await q.evaluate(() => document.body.innerHTML)));
    await q.fill('#pw', code); await q.click('#signinForm [type=submit]'); await q.waitForSelector('#app:not(.hidden)');
    await p.click('#btnPassOff'); await p.waitForTimeout(300); await q.reload(); await q.waitForSelector('#signinCard:not(.hidden)');
    check('squad: turning the password off signs selectors out', /no selectors' password yet|ended/.test(await text('#signinError', q)) && await q.isHidden('#app'), await text('#signinError', q));
    await two.nc.close();
    // another device saved first
    qualifyKV['squad:data'] = JSON.stringify(Object.assign({}, kept, { rev: JSON.parse(qualifyKV['squad:data']).rev + 1, title: 'Changed elsewhere', athletes: kept.athletes.slice(0, 2) }));
    await p.evaluate(() => { document.getElementById('listCard').open = true; }); await p.fill('#sqTitle', 'Mine'); await p.click('#btnSave'); await p.waitForTimeout(500); await settled();
    check('squad: a save over someone else\'s change loads theirs instead', await p.inputValue('#sqTitle') === 'Changed elsewhere' && JSON.parse(qualifyKV['squad:data']).title === 'Changed elsewhere' && /Changed elsewhere/.test(await text('#headSub')), await text('#headSub'));
    delete qualifyKV['squad:data']; delete qualifyKV['squad:password'];
    await nc.close(); }

  // 3e. Judge assessment: GA admin builds an exam pack and a course, a judge sits it, the admin sees the results.
  if (want('assess')) { const ac = await browser.newContext({ viewport: { width: 1100, height: 900 }, acceptDownloads: true });
    await ac.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ assess: 1, assessAdmin: 1 })); } catch (e) {} });
    await ac.route(/drive\.google\.com/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>video</p>' }));
    const p = await ac.newPage(); watch(p);
    p.on('dialog', d => d.accept());
    await p.goto(base + 'assess-admin.html');
    await p.fill('#adminPassword', 'wrong'); await p.click('#btnSignIn'); await p.waitForTimeout(300);
    check('assess admin: wrong password refused', /not right/.test(await p.textContent('#message')) && await p.isHidden('#app'), await p.textContent('#message'));
    await p.fill('#adminPassword', 'tuck'); await p.fill('#adminName', 'GA Ed'); await p.click('#btnSignIn');
    await p.waitForSelector('#app:not(.hidden)', { timeout: 5000 });
    check('assess admin: signs in', true);
    const kept = await p.evaluate(() => ({ tab: JSON.parse(sessionStorage.getItem('judgle_assess_admin') || 'null'), device: localStorage.getItem('judgle_assess_admin') }));
    check('assess admin: not ticked: a 12-hour sign-in kept for this tab only, never the password', !!kept.tab && /^\d{13}\./.test(kept.tab.token) && kept.tab.name === 'GA Ed' &&
      kept.device === null && !JSON.stringify(kept).includes('tuck') && Math.round((kept.tab.expires - Date.now()) / 36e5) === 12, JSON.stringify(kept));
    await p.reload(); await p.waitForSelector('#app:not(.hidden)', { timeout: 5000 }).catch(() => {});
    check('assess admin: still signed in after reloading the tab', await p.isVisible('#app') && /Signed in as GA Ed/.test(await p.textContent('#statusText')));
    { const p2 = await ac.newPage(); watch(p2); await p2.goto(base + 'assess-admin.html'); await p2.waitForTimeout(400);
      check('assess admin: not ticked: another tab asks to sign in', await p2.isHidden('#app') && !(await p2.isChecked('#rememberMe')));
      await p2.fill('#adminPassword', 'tuck'); await p2.fill('#adminName', 'GA Ed'); await p2.check('#rememberMe'); await p2.click('#btnSignIn');
      await p2.waitForSelector('#app:not(.hidden)', { timeout: 5000 });
      const dev = await p2.evaluate(() => JSON.parse(localStorage.getItem('judgle_assess_admin') || 'null'));
      check('assess admin: "Keep me signed in" keeps a 30-day sign-in on the device', !!dev && dev.remember === true && Math.round((dev.expires - Date.now()) / 864e5) === 30 && !JSON.stringify(dev).includes('tuck'), JSON.stringify(dev));
      const p3 = await ac.newPage(); watch(p3); await p3.goto(base + 'assess-admin.html');
      await p3.waitForSelector('#app:not(.hidden)', { timeout: 5000 }).catch(() => {});
      check('assess admin: kept: a new tab is already signed in', await p3.isVisible('#app'));
      await p3.click('#btnSignOut');
      check('assess admin: signing out forgets it on the device', await p3.evaluate(() => localStorage.getItem('judgle_assess_admin') === null && sessionStorage.getItem('judgle_assess_admin') === null));
      await p3.close(); await p2.close(); }
    await p.click('[data-tab="packs"]'); await p.click('#btnNewPack');
    await p.fill('#pName', 'Demo pack');
    await p.fill('[data-f="stitle"][data-s="0"]', 'A TRP Execution');
    const vsel = '[data-f="video"][data-s="0"][data-r="0"]';
    await p.fill(vsel, 'not a link'); await p.dispatchEvent(vsel, 'change');
    check('assess admin: bad video link explained', /doesn't look like/.test(await p.textContent('#vn-0-0')));
    await p.fill(vsel, 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view?usp=sharing'); await p.dispatchEvent(vsel, 'change');
    check('assess admin: Drive link read', /Video set/.test(await p.textContent('#vn-0-0')) && await p.$('#rt-0-0 [data-act="showVideo"]') !== null);
    await p.click('#rt-0-0 [data-act="showVideo"]');
    check('assess admin: Check the video shows the Drive preview player', await p.$eval('#mv-0-0 iframe', f => f.src) === 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/preview');
    check('assess admin: tabs start with Exam packs', (await p.$$eval('.aa-tabs [data-tab]', b => b.map(x => x.getAttribute('data-tab')).join())) === 'packs,courses,results,log');
    await p.fill('#rt-0-0 [data-f="fast"]', '2 1 3');
    check('assess admin: fast entry fills the boxes as you type', (await p.$$eval('#rt-0-0 [data-f="ded"]', e => e.map(x => x.value).join(' '))) === '2 1 3       ' && /3 blank|8 blank/.test(await p.textContent('#sum-0-0')), await p.textContent('#sum-0-0'));
    await p.fill('#rt-0-0 [data-f="fast"]', '2 1 9');
    check('assess admin: fast entry explains a bad number and keeps the box', /Skill 3: "9"/.test(await p.textContent('#fn-0-0')) && await p.inputValue('#rt-0-0 [data-f="ded"][data-k="2"]') === '3');
    await p.fill('#rt-0-0 [data-f="fast"]', '2 1 3 2 2 1 1 2 3 2 / 1');
    const ded = await p.$$eval('#rt-0-0 [data-f="ded"]', e => e.map(x => x.value).join(' '));
    check('assess admin: fast entry fills the panel row and landing', ded === '2 1 3 2 2 1 1 2 3 2' && await p.inputValue('#rt-0-0 [data-f="land"]') === '1', ded);
    check('assess admin: panel E-Score shown', /Panel deductions 2\.0 · panel E-Score 8\.0/.test(await p.textContent('#es-0-0')), await p.textContent('#es-0-0'));
    check('assess admin: folded line shows the answers are complete', /Routine 1[^]*10 skills · video ✓ · answers ✓/.test(await p.textContent('#sum-0-0')), await p.textContent('#sum-0-0'));
    await p.fill('#rt-0-0 [data-f="ded"][data-k="3"]', '4');
    check('assess admin: changing a box changes the fast entry line', await p.inputValue('#rt-0-0 [data-f="fast"]') === '2 1 3 4 2 1 1 2 3 2 / 1');
    await p.fill('#rt-0-0 [data-f="ded"][data-k="3"]', '2');
    await p.fill('#rt-0-0 [data-f="tolk"][data-k="9"]', '0');
    await p.click('[data-act="addRoutine"][data-s="0"]');
    await p.selectOption('#rt-0-1 [data-f="copy"]', '0.0');
    check('assess admin: copy the video from another routine', /Video set/.test(await p.textContent('#vn-0-1')));
    await p.selectOption('#rt-0-1 [data-f="skills"]', '7');
    check('assess admin: interrupted routine has no landing', await p.$('#rt-0-1 [data-f="land"]') === null && (await p.$$('#rt-0-1 [data-f="ded"]')).length === 7);
    await p.fill('#rt-0-1 [data-f="fast"]', '1 1 1 1 1 1 1');
    await p.click('[data-add-section="DD"]');
    await p.selectOption('[data-f="disc"][data-s="1"]', 'DMT');
    await p.fill('[data-f="stitle"][data-s="1"]', 'B DMT DD');
    await p.fill('#rt-1-0 [data-f="code"][data-k="0"]', '801<');
    await p.fill('#rt-1-0 [data-f="code"][data-k="1"]', '42/');
    check('assess admin: DD fills in from the code, and the total', [await p.inputValue('#rt-1-0 [data-f="dd"][data-k="0"]'), await p.inputValue('#rt-1-0 [data-f="dd"][data-k="1"]'), await p.inputValue('#rt-1-0 [data-f="total"]')].join() === '2.8,0.9,3.7');
    const [pv] = await Promise.all([ac.waitForEvent('page'), p.click('#rt-0-0 [data-act="preview"]')]);
    await pv.waitForSelector('#routineView:not(.hidden)', { timeout: 5000 });
    check('assess preview: opens that routine as a judge sees it', await pv.isVisible('#previewBanner') && /Routine 1/.test(await pv.textContent('#rvTitle')) && await pv.isVisible('#btnCheck'));
    await pv.click('#rvBoxes input[data-i="0"]'); await pv.keyboard.type('2132211232'); await pv.keyboard.type('1');
    await pv.click('#btnCheck');
    check('assess preview: Check marks against the unsaved answers', /11 of 11 right · panel E-Score 8\.0, yours 8\.0/.test(await pv.textContent('#rvCheck')), await pv.textContent('#rvCheck'));
    check('assess preview: section letter, discipline, E or DD, routine number', await pv.textContent('#rvSection') === 'Section A · TRP · Execution' && await pv.textContent('#rvTitle') === 'Routine 1 of 2',
      await pv.textContent('#rvSection') + ' / ' + await pv.textContent('#rvTitle'));
    check('assess preview: panel answer and green on each row', (await pv.$$('#rows .as-row.as-hit')).length === 11 && /0\.2±0\.1/.test(await pv.textContent('#rows .as-row[data-item="Skill 1"]')),
      await pv.textContent('#rows .as-row[data-item="Skill 1"]'));
    await pv.fill('#rvBoxes input[data-i="1"]', '4');
    check('assess preview: changing a box re-marks the row (red, too much)', await pv.$eval('#rows .as-row[data-item="Skill 2"]', e => e.classList.contains('as-miss') && /▲/.test(e.textContent)));
    await pv.close();
    await p.click('#btnSavePack'); await p.waitForTimeout(400);
    check('assess admin: exam pack saved', /Saved Demo pack/.test(await p.textContent('#message')), await p.textContent('#message'));
    check('assess admin: routines stay open after saving', await p.isVisible('#rt-0-0 [data-f="fast"]'));
    await p.click('#btnCancelPack'); await p.click('[data-pack="edit"]');
    check('assess admin: a saved exam pack opens folded, one line per routine', await p.isHidden('#rt-0-0 [data-f="fast"]') && /Routine 2[^]*7 skills \(interrupted\) · video ✓ · answers ✓/.test(await p.textContent('#sum-0-1')), await p.textContent('#sum-0-1'));
    await p.click('#rt-0-0 [data-act="fold"]');
    check('assess admin: tap the line to open it; fast entry shows the saved answers', await p.inputValue('#rt-0-0 [data-f="fast"]') === '2 1 3 2 2 1 1 2 3 2 / 1');
    await p.click('#rt-0-0 [data-act="fold"]');
    check('assess admin: icons for move up and delete', await p.isVisible('#rt-0-1 [data-act="rtUp"] .fa-arrow-up') && await p.isVisible('#rt-0-1 .aa-x[data-act="rtDel"]') && await p.isVisible('.aa-section .aa-x[data-act="secDel"]'));
    await p.click('#btnCancelPack');
    const stored = JSON.parse(assessKV.config).packs[0];
    check('assess admin: stored as typed (tolerances filled from the section default)', JSON.stringify(stored.sections[0].routines[0].panel.tol) === '[1,1,1,1,1,1,1,1,1,0]' &&
      stored.sections[0].routines[1].video.id === '1AbCdEfGhIjKlMnOpQrSt' && stored.sections[1].routines[0].panel.total === 37, JSON.stringify(stored.sections[0].routines[0].panel));
    await p.click('[data-tab="courses"]'); await p.click('#btnNewCourse');
    await p.fill('#cName', 'NSW Advanced Silver May 2026'); await p.selectOption('#cFeedback', 'full'); await p.fill('#cPass', '70');
    await p.click('#btnSaveCourse'); await p.waitForTimeout(400);
    const code = (await p.textContent('.aa-code')).trim();
    check('assess admin: course made with a code', /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code) && (await p.textContent('#message')).includes(code), code);

    // Judge, on a phone
    const jc = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await jc.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ assess: 1 })); } catch (e) {} });
    await jc.route(/drive\.google\.com/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>video</p>' }));
    const j = await jc.newPage(); watch(j);
    const bodies = []; j.on('response', async r => { if (/\/assess\//.test(r.url())) bodies.push(await r.text().catch(() => '')); });
    await j.goto(base + 'assess.html?code=' + code);
    check('assess: link fills in the course code', await j.inputValue('#code') === code);
    check('assess: the sign-in form has "Keep me signed in", unticked', await j.$eval('#rememberMe', e => !e.checked));
    await j.fill('#judgeName', 'Jo Judge'); await j.fill('#gaNo', '12345'); await j.click('#btnJoin');
    await j.waitForSelector('#overview:not(.hidden)', { timeout: 5000 });
    check('assess: not ticked: the judge is kept for this tab only', await j.evaluate(() => !!JSON.parse(sessionStorage.getItem('judgle_assess_judge') || 'null') && localStorage.getItem('judgle_assess_judge') === null));
    check('assess: lists the sections and routines', (await j.$$('.as-routine')).length === 3 && /NSW Advanced Silver May 2026/.test(await j.textContent('#courseName')));
    check('assess: the panel\'s answers and the titles are not sent to the judge', bodies.length && !bodies.some(b => /"ded"|801<|"total"|A TRP Execution|"title"/.test(b)), bodies[0] && bodies[0].slice(0, 200));
    check('assess: list shows Section A / B by discipline and type, routines by number', /Section A[^]*TRP · Execution[^]*Routine 1[^]*Routine 2[^]*Section B[^]*DMT · DD[^]*Routine 1/.test(await j.textContent('#sectionList')), await j.textContent('#sectionList'));
    await j.click('.as-routine[data-i="0"]');
    check('assess: routine shows the Drive player', /\/preview$/.test(await j.$eval('#rvVideo iframe', f => f.src)));
    await j.click('#rvBoxes input[data-i="0"]'); await j.keyboard.type('2132211232');
    check('assess: typing a digit moves to the next box', await j.evaluate(() => document.activeElement.getAttribute('data-k')) === 'land');
    await j.click('#rvBoxes input[data-i="0"]'); await j.keyboard.type('0.20.1320.2110.20.30.2'); await j.keyboard.type('0.1');
    const typed = await j.$$eval('#rvBoxes input', e => e.map(x => x.value).join(' '));
    check('assess: 0.2 typed out is 0.2 in its own box, mixed with plain tenths', typed === '0.2 0.1 3 2 0.2 1 1 0.2 0.3 0.2 0.1' && /your E-Score 8\.0/.test(await j.textContent('#scoreLine')), typed + ' | ' + await j.textContent('#scoreLine'));
    await j.click('#rvBoxes input[data-i="0"]'); await j.keyboard.type('01'); const zero = await j.$$eval('#rvBoxes input', e => e.slice(0, 2).map(x => x.value).join(' '));
    check('assess: a plain 0 still moves on', zero === '0 1', zero);
    await j.click('#rvBoxes input[data-i="0"]'); await j.keyboard.type('2132211232');
    await j.keyboard.type('4');
    check('assess: landing 0.4 is refused', await j.$eval('#rvBoxes input[data-k="land"]', e => e.classList.contains('as-bad')));
    await j.fill('#rvBoxes input[data-k="land"]', '1');
    check('assess: E-Score once every box is filled', /your E-Score 8\.0/.test(await j.textContent('#scoreLine')), await j.textContent('#scoreLine'));
    await j.click('#btnNext');
    check('assess: interrupted routine, no landing box', (await j.$$('#rvBoxes input')).length === 7 && /Interrupted/.test(await j.textContent('#rvBoxes')));
    check('assess: one row per skill, numbered within the section', (await j.$$('#rows .as-row[data-item]')).length === 7 && await j.textContent('#rvTitle') === 'Routine 2 of 2');
    await j.click('#rvBoxes input[data-i="0"]'); await j.keyboard.type('1111111');
    await j.click('#btnNext');
    check('assess: DD section heading', await j.textContent('#rvSection') === 'Section B · DMT · DD' && await j.textContent('#rvTitle') === 'Routine 1 of 1');
    await j.fill('#rvBoxes input[data-k="code"][data-i="0"]', '8-1<'); await j.fill('#rvBoxes input[data-k="dd"][data-i="0"]', '2.8');
    await j.fill('#rvBoxes input[data-k="code"][data-i="1"]', '42'); await j.fill('#rvBoxes input[data-k="dd"][data-i="1"]', '0.8');
    await j.fill('#rvBoxes input[data-k="total"]', '3.6');
    check('assess: Check is not offered outside practice', await j.isHidden('#btnCheck'));
    await j.waitForFunction(() => /Saved/.test(document.getElementById('saveText').textContent), null, { timeout: 11000 }).catch(() => {});
    check('assess: answers autosave to the server', /Saved/.test(await j.textContent('#saveText')) && Object.keys(assessKV).some(k => k.startsWith('sub:')), await j.textContent('#saveText'));
    await j.reload(); await j.waitForSelector('#overview:not(.hidden)', { timeout: 5000 });
    check('assess: coming back resumes with the answers', (await j.$$eval('.as-done', e => e.length)) === 3, await j.textContent('#sectionList'));
    // Submitting on a slow signal: it waits for the autosave on its way, and no other autosave starts
    const hide = () => j.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; });
    const calls = []; let letSave, letSubmit;
    const saveGate = new Promise(r => { letSave = r; }), submitGate = new Promise(r => { letSubmit = r; });
    await j.route(/\/assess\/(save|submit)$/, async r => {
      const what = r.request().url().split('/').pop(); calls.push(what);
      if (what === 'save' && calls.length === 1) await saveGate;
      if (what === 'submit') { await submitGate; return r.abort(); }
      return r.continue();
    });
    await j.click('.as-routine[data-i="0"]'); await j.fill('#rvBoxes input[data-k="land"]', '2'); await j.fill('#rvBoxes input[data-k="land"]', '1');
    await j.click('#btnList');
    await j.click('#btnSubmit'); await j.click('#btnConfirmSubmit'); await j.waitForTimeout(500);
    check('assess: submitting waits for the autosave on its way', calls.join() === 'save' && /Submitting/.test(await j.textContent('#saveText')), calls.join() + ' ' + await j.textContent('#saveText'));
    check('assess: nothing else can be tapped while submitting', await j.isDisabled('#btnSubmit') && await j.isDisabled('#btnSignOut') && await j.isDisabled('.as-routine[data-i="0"]'));
    letSave(); for (let i = 0; i < 30 && calls.length < 2; i++) await j.waitForTimeout(100);
    await hide(); await j.waitForTimeout(300);
    check('assess: then submits, with no autosave alongside (even when the phone is locked)', calls.join() === 'save,submit' && /Submitting/.test(await j.textContent('#saveText')), calls.join() + ' ' + await j.textContent('#saveText'));
    letSubmit(); await j.waitForSelector('#message.as-err', { timeout: 5000 });
    check('assess: submit failed: says so, answers kept on the phone, can try again', /kept on this phone/.test(await j.textContent('#message')) && !(await j.isDisabled('#btnSubmit')) && !(await j.isDisabled('.as-routine[data-i="0"]')) &&
      await j.evaluate(() => Object.values(JSON.parse(localStorage.getItem(window.JudgleStorage.KEYS.assessDrafts) || '{}')).some(d => Object.values(d.answers).some(a => a.land === 1))), await j.textContent('#message'));
    await hide(); await j.waitForFunction(() => /Saved/.test(document.getElementById('saveText').textContent), null, { timeout: 5000 }).catch(() => {});
    check('assess: submit failed: autosave works again', calls.join() === 'save,submit,save' && /Saved/.test(await j.textContent('#saveText')), calls.join() + ' ' + await j.textContent('#saveText'));
    // An autosave that never comes back holds the submission up for 5 seconds at most
    await j.unroute(/\/assess\/(save|submit)$/);
    let hung = 0; await j.route(/\/assess\/save$/, () => { hung++; });
    await j.click('.as-routine[data-i="0"]'); await j.fill('#rvBoxes input[data-k="land"]', '2'); await j.fill('#rvBoxes input[data-k="land"]', '1'); await j.click('#btnList');
    await j.click('#btnSubmit'); await j.click('#btnConfirmSubmit');
    await j.waitForSelector('#resultView:not(.hidden)', { timeout: 9000 });
    check('assess: a hung autosave does not stop the submission', hung === 1, hung);
    await j.unroute(/\/assess\/save$/);
    const held = await j.textContent('#resultCard');
    check('assess: results held back until released', /once they are released/.test(held) && !/%/.test(held), held.slice(0, 200));
    check('assess admin: course shows results not released', /results not released \(released when the course closes\)/.test(await p.textContent('#courseList')), await p.textContent('#courseList'));
    await p.click('[data-course="release"]'); await p.waitForTimeout(400);
    check('assess admin: Release results', /results released/.test(await p.textContent('#courseList')) && await p.$('[data-course="withdraw"]') !== null);
    await j.reload(); await j.waitForSelector('#resultView:not(.hidden)', { timeout: 5000 });
    // 11 + 7 execution boxes right; DD: both codes and the first DD right, second DD and total wrong: 21 of 23
    const rt = await j.textContent('#resultCard');
    check('assess: full feedback after submitting (91.3%, pass)', /91\.3%/.test(rt) && /21 of 23 right/.test(rt) && /Pass/.test(rt), rt.slice(0, 200));
    check('assess: feedback rows coloured, named as the judge saw them', (await j.$$('.as-result-rows .as-row.as-miss')).length === 2 && (await j.$$('.as-result-rows .as-row.as-hit')).length === 21 &&
      /Section B · DMT · DD/.test(rt) && /Routine 2 — 7 of 7/.test(rt), rt.slice(0, 400));
    const over = await j.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check('assess: result fits a 390px phone', over <= 1, over + 'px over');
    await jc.close();

    // Admin results
    await p.click('[data-tab="results"]');
    await p.waitForSelector('#resultsTable table', { timeout: 5000 });
    check('assess admin: results load when the tab opens (no Show button)', true);
    check('assess admin: column explanations hidden behind the ?', await p.isHidden('#resultsHelp') && await p.isHidden('#itemsHelp') && /1 submitted, 0 not yet\. Pass mark 70%\.$/.test((await p.textContent('#resultsNote')).trim()), await p.textContent('#resultsNote'));
    await p.click('[data-info="resultsHelp"]'); await p.click('[data-info="itemsHelp"]');
    check('assess admin: ? shows the explanation', await p.isVisible('#resultsHelp') && /Average off/.test(await p.textContent('#resultsHelp')) && await p.isVisible('#itemsHelp') && await p.getAttribute('[data-info="resultsHelp"]', 'aria-expanded') === 'true');
    await p.click('[data-info="resultsHelp"]'); await p.click('[data-info="itemsHelp"]');
    check('assess admin: tapping ? again hides it', await p.isHidden('#resultsHelp') && await p.isHidden('#itemsHelp'));
    const row = await p.textContent('#resultsTable tbody tr');
    check('assess admin: results list the judge with score and place', /Jo Judge/.test(row) && /91\.3%/.test(row) && /^1/.test(row.trim()), row);
    check('assess admin: item analysis shown', (await p.$$('#itemsTable tbody tr')).length === 23);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#btnCsv')]);
    const csvText = fs.readFileSync(await dl.path(), 'utf8');
    check('assess admin: CSV download', /NSW Advanced Silver May 2026,1,Jo Judge,12345,Submitted/.test(csvText), csvText.slice(0, 300));
    const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#btnCsvDetail')]);
    check('assess admin: Answers CSV (one line per answer)', fs.readFileSync(await dl2.path(), 'utf8').trim().split('\n').length === 24);
    await p.click('.aa-judge summary');
    check('assess admin: open judge card has the X to delete and the text button to reopen', await p.isVisible('.aa-judge[open] > .aa-x') && await p.isVisible('.aa-judge[open] [data-judge="reopen"]'));
    // Copy the course for another state
    await p.click('[data-tab="courses"]'); await p.click('[data-course="copy"]');
    check('assess admin: Copy fills in the course as a copy (dates cleared)', await p.inputValue('#cName') === 'NSW Advanced Silver May 2026 (copy)' && await p.inputValue('#cCloses') === '' &&
      await p.inputValue('#cFeedback') === 'full' && await p.inputValue('#cPass') === '70' && await p.isVisible('#copyNote'));
    await p.fill('#cName', 'QLD Advanced Silver June 2026'); await p.click('#btnSaveCourse'); await p.waitForTimeout(400);
    const codes = await p.$$eval('.aa-code', e => e.map(x => x.textContent));
    const qld = await p.textContent('.aa-item:has-text("QLD Advanced Silver June 2026")');
    check('assess admin: copy is its own course, new code, results not released', codes.length === 2 && codes[0] !== codes[1] && /results not released/.test(qld) && /Demo pack/.test(qld), qld);
    await p.click('[data-tab="results"]'); await p.selectOption('#rCourse', { label: 'QLD Advanced Silver June 2026' }); await p.waitForTimeout(400);
    check('assess admin: the copy starts with no judges', /No judge has signed in/.test(await p.textContent('#resultsTable')), await p.textContent('#resultsTable'));
    // Restrict the QLD course to a list of judges
    await p.click('[data-tab="courses"]'); await p.click('.aa-item:has-text("QLD Advanced Silver June 2026") [data-course="edit"]');
    check('assess admin: anyone with the code by default; the list box hidden', await p.inputValue('#cWho') === 'open' && await p.isHidden('#rosterBox'));
    await p.selectOption('#cWho', 'list');
    await p.fill('#cRoster', 'Name\tGA number\tEmail\nAva List\t55555\nBen Mail\t\tben@club.org.au\nNo Id Here');
    check('assess admin: the list is read as you paste, problems shown', /2 judges: 1 with a number, 1 with an email only\. Not read[^]*No Id Here/.test(await p.textContent('#rosterNote')), await p.textContent('#rosterNote'));
    await p.click('#btnSaveCourse'); await p.waitForTimeout(400);
    const qldItem = await p.textContent('.aa-item:has-text("QLD Advanced Silver June 2026")');
    check('assess admin: course shows how many judges are on its list', /2 judges on the list/.test(qldItem) && /Anyone with the code/.test(await p.textContent('.aa-item:has-text("NSW Advanced Silver May 2026")')), qldItem);
    const qldCode = (await p.textContent('.aa-item:has-text("QLD Advanced Silver June 2026") .aa-code')).trim();
    await p.click('.aa-item:has-text("QLD Advanced Silver June 2026") [data-course="copy"]');
    check('assess admin: a copy keeps the setting but starts with an empty list', await p.inputValue('#cWho') === 'list' && await p.inputValue('#cRoster') === '');
    await p.click('#btnCancelCourse');
    await p.click('.aa-item:has-text("QLD Advanced Silver June 2026") [data-course="edit"]');
    check('assess admin: editing shows the saved list, one judge per line', await p.inputValue('#cRoster') === 'Ava List, 55555\nBen Mail, ben@club.org.au');
    await p.click('#btnCancelCourse');
    const lc = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await lc.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ assess: 1 })); } catch (e) {} });
    await lc.route(/drive\.google\.com/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>video</p>' }));
    const lj = await lc.newPage(); watch(lj);
    await lj.goto(base + 'assess.html?code=' + qldCode);
    await lj.fill('#judgeName', 'Someone'); await lj.fill('#gaNo', '12345'); await lj.click('#btnJoin'); await lj.waitForTimeout(400);
    check('assess: a judge not on the list is refused', /not on the list for this course/.test(await lj.textContent('#message')) && await lj.isVisible('#signIn'), await lj.textContent('#message'));
    await lj.fill('#judgeName', 'ben'); await lj.fill('#gaNo', 'Ben@Club.org.au'); await lj.click('#btnJoin');
    await lj.waitForSelector('#overview:not(.hidden)', { timeout: 5000 });
    check('assess: on the list, signs in by email; the name comes from the list', /Ben Mail/.test(await lj.textContent('body')));
    // Signed in but nothing saved yet still counts as not started.
    await lc.close();
    await p.click('[data-tab="results"]'); await p.selectOption('#rCourse', { label: 'NSW Advanced Silver May 2026' }); await p.waitForTimeout(300);
    await p.selectOption('#rCourse', { label: 'QLD Advanced Silver June 2026' }); await p.waitForTimeout(400);
    const lres = await p.textContent('#resultsTable');
    check('assess admin: results list who on the list has not started', /Ava List[^]*Not started[^]*Ben Mail[^]*Not started/.test(lres) && /0 submitted, 0 not yet, 2 not started/.test(await p.textContent('#resultsNote')), lres.slice(0, 300));
    const [dl3] = await Promise.all([p.waitForEvent('download'), p.click('#btnCsv')]);
    check('assess admin: Summary CSV includes the judges not started', /QLD Advanced Silver June 2026,,Ava List,55555,Not started/.test(fs.readFileSync(await dl3.path(), 'utf8')));
    await p.click('[data-tab="log"]');
    check('assess admin: change log', /Added course NSW Advanced Silver May 2026/.test(await p.textContent('#logList')) && /GA Ed/.test(await p.textContent('#logList')) &&
      /Released results for NSW/.test(await p.textContent('#logList')) && /Copied NSW Advanced Silver May 2026 to course QLD/.test(await p.textContent('#logList')));
    await ac.close(); }

  // 3f. Assessment pages' Content-Security-Policy: a ?proxy= link can't send the admin password to another server,
  //     and a sign-in kept by an older version (the password itself) is forgotten.
  if (want('assess')) { const xc = await browser.newContext();
    await xc.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ assessAdmin: 1 })); } catch (e) {} });
    const xp = await xc.newPage(); const blocked = [], leaked = [];
    xp.on('console', m => { if (/Content Security Policy/i.test(m.text())) blocked.push(m.text()); });
    await xc.route('https://evil.example/**', r => { leaked.push(r.request().headers()['x-admin-password'] || ''); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"token":"x"}' }); });
    await xp.goto(base + 'assess-admin.html?proxy=https://evil.example');
    await xp.fill('#adminPassword', 'tuck'); await xp.click('#btnSignIn'); await xp.waitForTimeout(500);
    check('assess CSP: a ?proxy= link to another server is blocked, so the password never leaves', leaked.length === 0 && blocked.length > 0 && await xp.isHidden('#app'), JSON.stringify([leaked, blocked.slice(0, 1)]));
    await xp.evaluate(() => { localStorage.removeItem('judgle_integrity_proxy'); localStorage.setItem('judgle_assess_admin', JSON.stringify({ password: 'tuck', name: 'Old' })); });
    await xp.goto(base + 'assess-admin.html'); await xp.waitForTimeout(400);
    check('assess admin: a password kept by an older version is forgotten', await xp.evaluate(() => localStorage.getItem('judgle_assess_admin')) === null && await xp.isHidden('#app'));
    await xc.close(); }

  // 4. Position Analyser
  if (want('position')) {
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
  const miss = await pos.evaluate(() => { const W = poseCanvas.width, H = poseCanvas.height, P = k => ({ x: joints[k].x * W, y: joints[k].y * H });
    const right = JudgleRules.classifyPosition(calculateAngleDegrees(P('shoulder'), P('hip'), P('knee')), calculateAngleDegrees(P('hip'), P('knee'), P('ankle')));
    const chose = right === 'pike' ? 'Tuck' : 'Pike';
    [...document.querySelectorAll('.quiz-guess-btn')].find(b => b.textContent.trim() === chose).click();
    return { right, chose, said: document.getElementById('quizPromptText').textContent, answer: document.getElementById('quizFeedbackPill').textContent }; });
  check('position: a wrong answer names what was chosen, and ticks the right one', miss.said === '✕ You chose ' + miss.chose && miss.answer.toLowerCase().startsWith('✓ ' + miss.right), JSON.stringify(miss));
    await ctx2.close(); }

  // 3f. Judge History: editor sign-in, import pasted rows (made-up judges only), merge two names, open the judge.
  if (want('events')) { const jc = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await jc.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ judgeHistory: 1 })); } catch (e) {} });
    const p = await jc.newPage(); watch(p);
    await p.goto(base + 'judge-history.html'); await p.waitForTimeout(300);
    check('judge history: asks for the editor sign-in first', await p.isVisible('#signinCard') && !(await p.isVisible('#app')), 'sign-in card not shown');
    await p.click('#btnSignIn'); await p.fill('#editorPassword', 'jump'); await p.fill('#editorName', 'Tester'); await p.click('#editorForm button[type=submit]');
    await p.waitForSelector('#app:not(.hidden)', { timeout: 5000 }).catch(() => {});
    await p.waitForFunction(() => !/Loading/.test(document.getElementById('agcList').textContent), null, { timeout: 5000 }).catch(() => {});
    check('judge history: AGC qualifying events listed under the judges', await p.evaluate(() => { const j = document.getElementById('judgesCard'), a = document.getElementById('agcCard'); return j.open && !!(j.compareDocumentPosition(a) & 4) && document.getElementById('agcList').children.length > 0 && !/Loading/.test(a.textContent); }), await p.textContent('#agcList'));
    // A state AGC event for the envelope (National Clubs has none: the owner is the national coordinator); put the list back after.
    const lib0 = await p.evaluate(async () => (await (await fetch('/sporttech/qualify/decisions')).json()).eventLibrary);
    const setLib = evs => p.evaluate(async b => (await fetch('/sporttech/qualify/decisions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Editor-Password': 'jump' }, body: JSON.stringify(b) })).status, { op: 'eventLibrary', agcYear: lib0.agcYear, events: evs });
    await setLib(lib0.events.concat([{ id: 'cccccccc-0000-4000-8000-000000002030', name: 'VIC Test Cup 2030', begin: '2030-03-01', host: 'VIC', uses: { dash: false, agc: 'scores' } }]));
    await p.reload(); await p.waitForSelector('#agcList [data-mailset]', { timeout: 5000 }).catch(() => {});
    check('judge history: no envelope for National Clubs, the AGC or events with panels', await p.evaluate(() => [...document.querySelectorAll('#agcList > li')].every(li => !(/National Clubs/.test(li.textContent) || li.querySelector('.jh-agc-tick.on')) || !li.querySelector('.jh-agc-mail'))), 'shown');
    await p.click('#agcList [data-mailset]'); await p.waitForSelector('#contactDialog[open]', { timeout: 3000 }).catch(() => {});
    await p.evaluate(() => { window.__opened = []; window.open = u => (window.__opened.push(u), {}); });
    await p.fill('#contactName', 'Kim Test'); await p.fill('#contactEmail', 'kim@example.org'); await p.click('#contactForm button[type=submit]');
    await p.waitForSelector('#agcList a[href*="to=kim%40example.org"]', { timeout: 5000 }).catch(() => {});
    const mail = await p.evaluate(() => { const a = document.querySelector('#agcList .jh-agc-mail a'); return a ? decodeURIComponent(a.getAttribute('href')) + '|' + a.target : ''; });
    check('judge history: envelope drafts a friendly email to the saved coordinator', /^https:\/\/mail\.google\.com\/mail\/\?view=cm&fs=1&to=kim@example\.org&su=Judging panels - /.test(mail) && /Hey Kim,/.test(mail) && /records and sanctioning/.test(mail) && /Cheers,\nTester\|_blank$/.test(mail), mail);
    check('judge history: saving a coordinator opens the Gmail draft', await p.evaluate(() => window.__opened.length === 1 && /^https:\/\/mail\.google\.com\/mail\/\?view=cm/.test(window.__opened[0])), 'not opened');
    await setLib(lib0.events);
    check('judge history: import tools hidden at first', !(await p.isVisible('#importCard')) && !(await p.isVisible('#keyCard')), 'shown');
    await p.click('#btnTools');
    await p.click('#importCard summary');
    await p.click('.jh-paste summary');
    await p.fill('#impPaste', ['Judge\tState\tEvent\tDate\tApparatus\tRole\tPosition\tSession',
      'Zed\tVIC\tTest Qualifier\t2025-03-01\tTRP\tChair (CJP)\tCJP\tS1', 'Zed Quill\tNSW\tTest Champs\t2026-05-02\tDMT\tExecution\tE1\tS1',
      'Ann Test\tNSW\tTest Champs\t2026-05-02\tDMT\tDifficulty\tD1\tS1'].join('\n'));
    await p.click('#btnPaste');
    const sum = await p.textContent('#impPreview');
    check('judge history: import summary', /3 panel spots in 2 events \(2 new, 0 replace/.test(sum), sum);
    await p.click('#btnImport'); await p.waitForFunction(() => /Imported/.test(document.getElementById('impPreview').textContent), null, { timeout: 5000 }).catch(() => {});
    const names = await p.$$eval('#rows .jh-name', b => b.map(x => x.textContent));
    check('judge history: judges listed', JSON.stringify(names.slice().sort()) === '["Ann Test","Zed (VIC)","Zed Quill"]', JSON.stringify(names));
    const zedRow = (await p.textContent('#rows tr:has(.jh-name:text-is("Zed (VIC)"))')).replace(/\s+/g, ' ');
    check('judge history: discipline column shows spots, role and time since', /1C1\d+ (mo|yr)/.test(zedRow), zedRow);
    await p.click('th[data-sort="TRP"]'); await p.click('th[data-sort="TRP"]');
    check('judge history: tapping a discipline twice sorts by most recent', /recent/.test(await p.textContent('th[data-sort="TRP"]')), await p.textContent('th[data-sort="TRP"]'));
    check('judge history: suggested merges', /No suggestions/.test(await p.textContent('#sugList')), await p.textContent('#sugList'));
    await p.check('#rows input[aria-label="Tick Zed (VIC) to merge"]'); await p.check('#rows input[aria-label="Tick Zed Quill to merge"]');
    check('judge history: merge bar shows', await p.isVisible('#mergeBar') && /2 names ticked/.test(await p.textContent('#mergeText')), await p.textContent('#mergeText'));
    await p.click('#btnMerge');
    check('judge history: merge suggests the full name', await p.inputValue('#mergeName') === 'Zed Quill', await p.inputValue('#mergeName'));
    await p.click('#mergeForm button[type=submit]');
    await p.waitForFunction(() => document.querySelectorAll('#rows .jh-name').length === 2, null, { timeout: 5000 }).catch(() => {});
    await p.click('#rows .jh-name:has-text("Zed Quill")'); await p.waitForTimeout(200);
    const card = (await p.textContent('#judgeCard')).replace(/\s+/g, ' ');
    check('judge history: merged judge card', /Merged from Zed \(VIC\), Zed Quill/.test(card) && /2\s*Events/.test(card) && /VIC 1/.test(card) && /NSW 1/.test(card), card.slice(0, 240));
    await p.click('#filters [data-f="roles"][data-v="CJP"]'); await p.waitForTimeout(100);
    check('judge history: role filter narrows the list and the card', (await p.$$('#rows .jh-name')).length === 1 && /1 of 2 events/.test(await p.textContent('#judgeCard')), await p.textContent('#count'));
    check('judge history: no sideways scrolling on a phone', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'scrolls sideways');
    p.on('dialog', d => d.accept());
    await p.click('#keyCard summary');
    await p.click('#btnKeyNew'); await p.waitForSelector('#keyShow:not(.hidden)', { timeout: 5000 }).catch(() => {});
    const key = await p.inputValue('#keyValue');
    check('judge history: import key made and shown once', /^jhk_[0-9a-f]{64}$/.test(key) && /On/.test(await p.textContent('#keyState')), key.slice(0, 8));
    check('judge history: import key not kept on the device', await p.evaluate(k => { const all = []; for (const st of [localStorage, sessionStorage]) for (let i = 0; i < st.length; i++) all.push(st.getItem(st.key(i)) || ''); return !all.some(v => v.includes(k.slice(4))); }, key), 'key in storage');
    await p.click('#btnKeyOff');
    await p.waitForFunction(() => /Off/.test(document.getElementById('keyState').textContent), null, { timeout: 5000 }).catch(() => {});
    check('judge history: import key turned off', /Off/.test(await p.textContent('#keyState')) && await p.isHidden('#keyShow'), await p.textContent('#keyState'));
    await p.click('#filters [data-f="roles"][data-v="CJP"]'); await p.waitForTimeout(100);
    await p.fill('#impPaste', 'Judge\tState\tEvent\tDate\tApparatus\tRole\nAnn Tests\tNSW\tTest Cup\t2026-06-01\tTUM\tExecution\nBo Quill\tNSW\tTest Cup\t2026-06-01\tTUM\tExecution\nBob Quill\tNSW\tTest Cup\t2026-06-01\tTUM\tExecution');
    await p.click('#btnPaste'); await p.click('#btnImport'); await p.waitForFunction(() => /Imported/.test(document.getElementById('impPreview').textContent), null, { timeout: 5000 }).catch(() => {});
    await p.click('#sugCard summary');
    check('judge history: suggestions with tick boxes, says which name is kept', (await p.$$('#sugList .jh-sug-tick')).length === 2 && /keeps Ann Tests/.test(await p.textContent('#sugList')), await p.textContent('#sugList'));
    await p.check('#sugAll');
    check('judge history: tick all, merge selected counts', /Merge selected \(2\)/.test(await p.textContent('#btnSugMerge')), await p.textContent('#btnSugMerge'));
    await p.click('#btnSugMerge');
    await p.waitForFunction(() => /No suggestions/.test(document.getElementById('sugList').textContent), null, { timeout: 5000 }).catch(() => {});
    check('judge history: merge selected merges every ticked pair', /No suggestions/.test(await p.textContent('#sugList')) && /Merged 2 names into Bob Quill/.test(await p.textContent('#logList')) && /Merged 2 names into Ann Tests/.test(await p.textContent('#logList')), await p.textContent('#logList'));
    // Backups: the one made before today's first change to a history with something in it (the merge above), then back again.
    const backupRows = () => p.$$eval('#backupList li', l => l.map(x => x.textContent));
    await p.click('#backupCard summary'); await p.waitForSelector('#backupList [data-restore]', { timeout: 5000 }).catch(() => {});
    const b1 = await backupRows();
    check('judge history: backups listed when opened', b1.length === 1 && /Before changes that day · 2 events, 3 spots/.test(b1[0]), JSON.stringify(b1));
    check('judge history: backups fit a phone', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'scrolls sideways');
    await p.click('#backupList [data-restore]');
    await p.waitForFunction(() => document.querySelectorAll('#backupList li').length === 2, null, { timeout: 5000 }).catch(() => {});
    const undone = await p.$$eval('#rows .jh-name', b => b.map(x => x.textContent).sort());
    check('judge history: restore puts the judges back as they were', JSON.stringify(undone) === '["Ann Test","Zed (VIC)","Zed Quill"]' && /Restored the backup from/.test(await p.textContent('#logList')), JSON.stringify(undone));
    check('judge history: what was there is backed up first', /Before a restore · 3 events, 6 spots/.test((await backupRows()).join()), JSON.stringify(await backupRows()));
    check('judge history: no judge names kept on the device', await p.evaluate(() => {
      const all = []; for (const st of [localStorage, sessionStorage]) for (let i = 0; i < st.length; i++) all.push(st.getItem(st.key(i)) || '');
      return !all.some(v => /Quill/.test(v)); }), 'judge names in storage');
    await jc.close(); }

  // 5. Offline: warm the cache, then reload every page with the network off
  if (want('offline')) {
  const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  await ctx2.addInitScript(() => { try { localStorage.setItem('judgle_help_seen_v1', JSON.stringify({ position: 1 })); } catch (e) {} });
  const warm = await ctx2.newPage(); await warm.goto(base + 'index.html'); await warm.evaluate(() => navigator.serviceWorker.ready); await warm.waitForTimeout(1500);
  for (const pg of PAGES) { await warm.goto(base + pg + '.html'); await warm.waitForTimeout(250); }
  await ctx2.setOffline(true);
  for (const pg of PAGES) { const p = await ctx2.newPage(); const e = []; p.on('pageerror', x => e.push(x.message));
    try { await p.goto(base + pg + '.html', { waitUntil: 'load', timeout: 15000 }); await p.waitForTimeout(400);
      check('offline: ' + pg + ' opens', (await p.title()).length > 0 && e.length === 0, e.join('|')); } catch (x) { check('offline: ' + pg + ' opens', false, x.message); }
    await p.close(); }
  const off = await ctx2.newPage(); await off.goto(base + 'position.html'); let ms = '';
  for (let i = 0; i < 60; i++) { ms = await off.textContent('#modelStatus'); if (!/Load|Init/i.test(ms)) break; await off.waitForTimeout(1000); }
  check('offline: position pose model still loads', /Ready/i.test(ms), ms);
  }

  // @every group
  check('no page errors anywhere', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  const failed = results.filter(r => !r).length; console.log(failed ? failed + ' browser test(s) failed' : results.length + ' browser tests passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('SCRIPT ERROR', e.message); process.exit(1); });
