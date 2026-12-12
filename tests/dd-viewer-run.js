/* DD Trainer tumbling model (js/dd-viewer.js) in Node: three.js runs without a page. Checks that the figure moves like
   a real pass: hands stay put on the track through a handspring, feet stay put through each rebound, the hips never
   drop to the track, and nothing jumps from one moment to the next. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const D = require('../js/dd-rules.js');
const ctx = { console: console }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'vendor/three/three.min.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'js/dd-viewer.js'), 'utf8'), ctx);
const THREE = ctx.THREE, T = ctx.DDViewer._tum, TR = T.track;
let fail = 0, n = 0;
function check(name, ok, detail) { n++; if (!ok) { fail++; console.log('FAIL', name, detail || ''); } }

const passes = D.REAL_TUM.concat(['( F F F F F F 2/', '( ^ ^ F 22/', 'H H .1', '( F F 2-o']);
['female', 'male'].forEach(sex => passes.forEach(code => {
  const els = code.split(' ').map(D.parseTUM), tl = T.timeline(els, sex);
  let handDrift = 0, handLift = 0, footDrift = 0, minHip = 9, maxStep = 0, maxTurn = 0, prev = null, whereS = '', whereT = '';
  const world = (f, local) => local.clone().applyQuaternion(f.q).add(new THREE.Vector3(f.x, f.y, 0));
  tl.segs.forEach(s => {
    const N = Math.max(20, Math.round(s.dur * 1000));
    let hand0 = null, foot0 = null;
    const sp = s.sp;
    for (let i = 0; i <= N; i++) {
      const u = i / N, f = s.at(u);
      if (s.kind === 'contact') {
        const a = world(f, T.ankleLocal(f.pose, sex));
        if (!foot0) foot0 = a; else footDrift = Math.max(footDrift, Math.abs(a.x - foot0.x), Math.abs(a.y - foot0.y));
      }
      if (sp && sp.on != null && u >= sp.on + 1e-6 && u <= sp.off - 1e-6) {
        const h = world(f, T.handLocal(f.pose, sex));
        if (!hand0) hand0 = h; else handDrift = Math.max(handDrift, Math.abs(h.x - hand0.x));
        handLift = Math.max(handLift, Math.abs(h.y - TR.handY));
      }
      minHip = Math.min(minHip, f.y);
      if (prev) {
        const dt = s.dur / N;
        const v = Math.hypot(f.x - prev.x, f.y - prev.y) / dt, w = 2 * Math.acos(Math.min(1, Math.abs(f.q.dot(prev.q)))) / Math.PI * 180 / dt;
        if (v > maxStep) { maxStep = v; whereS = s.kind + (sp ? ' ' + sp.dur : '') + ' at ' + (s.t0 + u * s.dur).toFixed(2) + 's'; }
        if (w > maxTurn) { maxTurn = w; whereT = s.kind + (sp ? ' ' + sp.dur : '') + ' at ' + (s.t0 + u * s.dur).toFixed(2) + 's'; }
      }
      prev = f;
    }
  });
  const tag = code + ' (' + sex + ')';
  check('hands stay put on the track: ' + tag, handDrift < 0.01 && handLift < 0.01, handDrift.toFixed(3) + ' / ' + handLift.toFixed(3));
  check('feet stay put through each rebound: ' + tag, footDrift < 0.01, footDrift.toFixed(3));
  check('hips stay off the track: ' + tag, minHip > 0.45, minHip.toFixed(2));
  check('no jumps (speed under 15 m/s, turn under 4500 deg/s): ' + tag, maxStep < 15 && maxTurn < 4500, maxStep.toFixed(1) + ' m/s (' + whereS + '), ' + maxTurn.toFixed(0) + ' deg/s (' + whereT + ')');
}));
console.log(n - fail + '/' + n + ' tumbling model tests passed');
process.exit(fail ? 1 : 0);
