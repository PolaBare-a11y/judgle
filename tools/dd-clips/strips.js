/* Makes strips of still pictures from routine videos, so skills can be read (codes) and timed by eye.
   The videos are only read. The page they open in can be reached only from this computer (127.0.0.1) and nothing is uploaded.
   How to use it and how to read the strips: .claude/skills/read-routine-videos/SKILL.md

   node strips.js sheet <minutes> <video or folder> [more] [options]   whole picture, evenly spaced
   node strips.js track <minutes> <video> [options]                    close-up that follows the athlete (still camera only)

   Options:  from= to= (seconds)   tag= (added to the file name, so strips don't overwrite each other)
     sheet:  cols=12 (how many pictures)   zoom=1   xa=0.5 xb=0.5 y=0.5 (middle of the zoom: across at the start, at the end, and down)
     track:  fps=15   box=0.12 (close-up size, share of the width)   x0=0 x1=1 y0=0 y1=1 (only look for the athlete in here)
   Strips go in an "out" folder beside this file. Needs Node 18+ and Edge or Chrome (or set BROWSER to its path). */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const args = process.argv.slice(2), mode = args.shift(), minutes = +args.shift(), inputs = [];
const opt = { from: 0, to: 1e6, tag: '', cols: 12, zoom: 1, xa: 0.5, xb: 0.5, y: 0.5, fps: 15, box: 0.12, x0: 0, x1: 1, y0: 0, y1: 1 };
args.forEach(a => { const m = /^(\w+)=([\w.]+)$/.exec(a); if (m && m[1] in opt) opt[m[1]] = m[1] === 'tag' ? m[2] : +m[2]; else inputs.push(a); });
if (!/^(sheet|track)$/.test(mode) || !(minutes > 0) || !inputs.length) { console.log('node strips.js sheet|track <minutes> <video or folder> [options]: see the top of this file'); process.exit(1); }
const out = path.join(__dirname, 'out'), isVideo = f => /\.(mp4|mov|webm)$/i.test(f), files = [];
inputs.forEach(i => { if (fs.statSync(i).isDirectory()) fs.readdirSync(i).filter(isVideo).sort().forEach(f => files.push(path.resolve(i, f))); else files.push(path.resolve(i)); });
fs.mkdirSync(out, { recursive: true });
const nameOf = f => (path.basename(path.dirname(f)) + '_' + path.basename(f).replace(/\.[^.]+$/, '')).replace(/[^\w]+/g, '_') + (opt.tag ? '_' + opt.tag : '') + (mode === 'track' ? '_track' : '');
const browser = [process.env.BROWSER, 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/opt/pw-browsers/chromium', '/usr/bin/google-chrome'].find(b => b && fs.existsSync(b));
if (!browser) { console.log('No Edge or Chrome found: set BROWSER to its path'); process.exit(1); }

// Runs in the browser page
async function work(opt, mode, names) {
  const say = t => fetch('say', { method: 'POST', body: t }), save = (n, b) => fetch('save?n=' + encodeURIComponent(n), { method: 'POST', body: b });
  const seek = (v, t) => new Promise((ok, bad) => { const to = setTimeout(() => bad(new Error('stuck at ' + t)), 15000); v.onseeked = () => { clearTimeout(to); ok(); }; v.currentTime = t; });
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const between = (v, a, b) => Math.max(a, Math.min(b, v));
  // the strip: pictures of w x h with the time above each
  function strip(n, per, w, h) {
    const c = canvas(w * per, (h + 14) * Math.ceil(n / per)), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000'; x.font = '12px sans-serif';
    return { add(i, t, draw) { const X = w * (i % per), Y = (h + 14) * Math.floor(i / per); draw(x, X, Y + 14); x.fillText(t.toFixed(2), X + 3, Y + 11); }, jpg: () => new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85)) };
  }
  async function sheet(v, a, b) {
    const n = opt.cols, w = 300, h = Math.round(w * v.videoHeight / v.videoWidth), s = strip(n, Math.min(n, 6), w, h), cw = v.videoWidth / opt.zoom, ch = v.videoHeight / opt.zoom;
    for (let i = 0; i < n; i++) {
      const t = a + (b - a) * (i + 0.5) / n, px = opt.xa + (opt.xb - opt.xa) * i / Math.max(1, n - 1); await seek(v, t);
      s.add(i, t, (x, X, Y) => x.drawImage(v, between(px * v.videoWidth - cw / 2, 0, v.videoWidth - cw), between(opt.y * v.videoHeight - ch / 2, 0, v.videoHeight - ch), cw, ch, X, Y, w, h));
    }
    return s;
  }
  async function track(v, a, b) {
    const W = 480, H = Math.round(W * v.videoHeight / v.videoWidth), g = canvas(W, H), gx = g.getContext('2d', { willReadFrequently: true });
    const grab = () => { gx.drawImage(v, 0, 0, W, H); return gx.getImageData(0, 0, W, H).data; };
    // the empty hall: the middle value of nine moments
    const looks = []; for (let i = 0; i < 9; i++) { await seek(v, a + (b - a) * (i + 0.5) / 9); looks.push(grab()); }
    const bg = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < bg.length; i++) bg[i] = looks.map(q => q[i]).sort((p, q) => p - q)[4];
    const n = Math.round((b - a) * opt.fps), size = 180, s = strip(n, 10, size, size), C = 6, cw = Math.ceil(W / C), ch = Math.ceil(H / C), z = opt.box * v.videoWidth; let at = null;
    for (let i = 0; i < n; i++) {
      const t = a + i / opt.fps; await seek(v, t); const d = grab(), cell = new Uint8Array(cw * ch), seen = new Uint8Array(cw * ch); let best = null;
      for (let y = Math.floor(opt.y0 * H); y < opt.y1 * H; y++) for (let x = Math.floor(opt.x0 * W); x < opt.x1 * W; x++) { const k = (y * W + x) * 4; if (Math.abs(d[k] - bg[k]) + Math.abs(d[k + 1] - bg[k + 1]) + Math.abs(d[k + 2] - bg[k + 2]) > 60) cell[Math.floor(y / C) * cw + Math.floor(x / C)]++; }
      // the biggest moving patch, near the last one
      for (let k = 0; k < cell.length; k++) if (cell[k] > 4 && !seen[k]) {
        const todo = [k]; seen[k] = 1; let m = 0, sx = 0, sy = 0;
        while (todo.length) { const q = todo.pop(), qx = q % cw, qy = (q - qx) / cw; m += cell[q]; sx += cell[q] * qx; sy += cell[q] * qy;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = qx + dx, ny = qy + dy, r = ny * cw + nx; if (nx >= 0 && ny >= 0 && nx < cw && ny < ch && !seen[r] && cell[r] > 4) { seen[r] = 1; todo.push(r); } } }
        const o = { x: (sx / m + 0.5) * C / W, y: (sy / m + 0.5) * C / H }; o.score = m * (at ? Math.exp(-8 * Math.hypot(o.x - at.x, (o.y - at.y) * H / W)) : 1); if (!best || o.score > best.score) best = o;
      }
      at = best || at;
      s.add(i, t, (x, X, Y) => { if (at) x.drawImage(v, at.x * v.videoWidth - z / 2, at.y * v.videoHeight - z / 2, z, z, X, Y, size, size); });
    }
    return s;
  }
  for (let j = 0; j < names.length; j++) {
    try {
      const v = document.createElement('video'); v.muted = true; v.preload = 'auto';
      await new Promise((ok, bad) => { v.onloadeddata = ok; v.onerror = () => bad(new Error('this browser cannot play it')); v.src = 'video/' + j; });
      const s = await (mode === 'track' ? track : sheet)(v, opt.from, Math.min(opt.to, v.duration));
      await save(names[j] + '.jpg', await s.jpg()); await say(names[j] + '.jpg | ' + v.videoWidth + 'x' + v.videoHeight + ' | ' + v.duration.toFixed(2) + ' s');
      v.removeAttribute('src'); v.load();
    } catch (e) { await say(names[j] + ' | FAILED ' + e.message); }
  }
  await fetch('done', { method: 'POST' });
}

const key = crypto.randomBytes(12).toString('hex'), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'strips-')); let child, over = false;
function end(why) {
  if (over) return; over = true; console.log(why);
  try { if (process.platform === 'win32') cp.execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); else process.kill(-child.pid); } catch (e) {}
  setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} process.exit(0); }, 1200);
}
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), c = u.pathname.startsWith('/' + key + '/') ? u.pathname.slice(key.length + 2) : null;
  if (c === '') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!DOCTYPE html><meta charset="utf-8"><body><script>(' + work + ')(' + [opt, mode, files.map(nameOf)].map(x => JSON.stringify(x)).join() + ')</script>'); }
  const f = c && c.startsWith('video/') && files[+c.slice(6)];
  if (f) {
    const size = fs.statSync(f).size, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), s = m ? +m[1] : 0, e = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    r.writeHead(m ? 206 : 200, { 'Content-Type': /webm$/i.test(f) ? 'video/webm' : 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': e - s + 1, 'Content-Range': 'bytes ' + s + '-' + e + '/' + size });
    const st = fs.createReadStream(f, { start: s, end: e }); st.on('error', () => r.destroy()); r.on('close', () => st.destroy()); return st.pipe(r);
  }
  if (!/^(say|save|done)$/.test(c || '')) { r.writeHead(404); return r.end(); }
  const body = []; q.on('data', d => body.push(d)); q.on('end', () => {
    const b = Buffer.concat(body); if (c === 'say') console.log(b.toString()); if (c === 'save') fs.writeFileSync(path.join(out, path.basename(u.searchParams.get('n'))), b); r.end(); if (c === 'done') end('finished');
  });
});
server.listen(0, '127.0.0.1', () => {
  child = cp.spawn(browser, ['--headless=new', '--mute-audio', '--no-first-run', '--disable-extensions', '--user-data-dir=' + profile].concat(process.platform === 'linux' ? ['--no-sandbox'] : [], 'http://127.0.0.1:' + server.address().port + '/' + key + '/'), { stdio: 'ignore', detached: process.platform !== 'win32' });
  setTimeout(() => end('time is up: ask for a shorter piece, or more minutes'), minutes * 60000);
});
