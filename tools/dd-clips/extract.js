// Reads the body position in skill clips, frame by frame, with MediaPipe Pose (the same library position.html uses).
// Usage: node tools/dd-clips/extract.js <folder of videos> <output folder> [frames per second, default 30]
// Writes one JSON per clip: { name, fps, w, h, frames: [{ t, lm: [[x, y, visibility] x33], wl: [[x, y, z] x33], vis, flip } | null] }
// lm is 0..1 across and down the picture; wl is metres about the hips. Only body positions are kept: no pictures.
'use strict';
var fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
var { chromium } = require('playwright');
var inDir = process.argv[2], outDir = process.argv[3], fps = +(process.argv[4] || 30);
if (!inDir || !outDir) { console.error('usage: node extract.js <videos> <out> [fps]'); process.exit(1); }
var root = path.join(__dirname, '..', '..');
var TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.jpg': 'image/jpeg' };

function serve(frameDir) {
  return http.createServer(function (q, r) {
    var u = decodeURIComponent(q.url.split('?')[0]);
    var f = u.indexOf('/frames/') === 0 ? path.join(frameDir, u.slice(8)) : path.join(root, u);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  });
}

(async function () {
  fs.mkdirSync(outDir, { recursive: true });
  var clips = fs.readdirSync(inDir).filter(function (f) { return !f.startsWith('.'); }).sort();
  var frameDir = fs.mkdtempSync('/tmp/ddclip-');
  var srv = serve(frameDir); await new Promise(function (r) { srv.listen(0, r); });
  var base = 'http://localhost:' + srv.address().port;
  var browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  var page = await browser.newPage();
  page.on('pageerror', function (e) { console.log('page error:', e.message); });
  await page.goto(base + '/tools/dd-clips/pose.html');
  await page.waitForFunction('window.poseReady === true', null, { timeout: 180000 });
  for (var ci = 0; ci < clips.length; ci++) {
    var name = clips[ci], src = path.join(inDir, name);
    fs.readdirSync(frameDir).forEach(function (f) { fs.unlinkSync(path.join(frameDir, f)); });
    cp.execFileSync('ffmpeg', ['-v', 'error', '-i', src, '-vf', 'fps=' + fps + ',scale=720:-2', '-q:v', '3', path.join(frameDir, '%05d.jpg')]);
    var probe = JSON.parse(cp.execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', src]));
    var st = probe.streams[0], frames = fs.readdirSync(frameDir).sort(), out = [];
    for (var i = 0; i < frames.length; i++) {
      // a frame that takes over 20 seconds is skipped (the reader can stall on a rare frame)
      var p = await Promise.race([
        page.evaluate(function (u) { return window.readPose(u); }, base + '/frames/' + frames[i]),
        new Promise(function (r) { setTimeout(function () { r('slow'); }, 20000); })
      ]);
      if (p === 'slow') {
        console.log(name + ': frame ' + i + ' timed out, reloading the reader'); p = null;
        await page.goto(base + '/tools/dd-clips/pose.html');
        await page.waitForFunction('window.poseReady === true', null, { timeout: 180000 });
      }
      if (i % 50 === 0) console.log(name + ': frame ' + i + ' of ' + frames.length);
      if (p) p.t = +(i / fps).toFixed(3);
      out.push(p);
    }
    var found = out.filter(Boolean).length;
    fs.writeFileSync(path.join(outDir, name.replace(/\.[^.]+$/, '') + '.json'),
      JSON.stringify({ name: name, fps: fps, w: st.width, h: st.height, frames: out }));
    console.log(name + ': ' + found + ' of ' + out.length + ' frames read');
  }
  await browser.close(); srv.close();
})().catch(function (e) { console.error(e); process.exit(1); });
