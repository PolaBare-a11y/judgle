/* DD Trainer tumbling model (js/dd-viewer.js) in Node: three.js runs without a page. Checks that the figure moves like
   a real pass: hands stay put on the track through a handspring, feet stay put through each rebound, the hips never
   drop to the track, and nothing jumps from one moment to the next. Then the same figure on all three apparatus: feet
   don't slide or sink, nobody goes through the bed, kick-outs aren't a snap and the hands don't cross overhead. */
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

/* ---------- The whole figure, on every apparatus ---------- */
const F = ctx.DDViewer._fig, body = {};
['female', 'male'].forEach(sex => { body[sex] = F.build({ sex, skin: 1, leotard: 2, hair: 3, sleeves: 'long' }); });
function points(p, f) {
  p.root.position.set(f.x || 0, f.y, f.z || 0); p.root.quaternion.copy(f.q); F.applyPose(p, f.pose); p.root.updateMatrixWorld(true);
  const at = (o, x, y) => new THREE.Vector3(x, y, 0).applyMatrix4(o.matrixWorld);
  return { head: at(p.neck, 0, p.B.headR + 0.09), knee: at(p.legs[0].knee, 0, 0), ankle: at(p.legs[0].ankle, 0, 0), heel: at(p.legs[0].ankle, -0.03, -0.03),
    hand: at(p.arms[0].el, 0, -p.B.fore), hand2: at(p.arms[1].el, 0, -p.B.fore) };
}
const E = (q, tw, dir, shape, from, to) => ({ q, tw, dir, shape, from: from || 'feet', to: to || 'feet' });
const runs = [['TRA', 'drops and seat skills', [E(3, [0], 'F', '/', 'feet', 'back'), E(5, [1], 'F', '<', 'back'), E(1, [0], 'F', '/', 'feet', 'front'), E(5, [0], 'B', '<', 'front'),
  E(0, [0], 'N', '/', 'feet', 'seat'), E(0, [1], 'N', '/', 'seat', 'seat'), E(0, [1], 'N', '/', 'seat'), E(1, [0], 'B', '/', 'feet', 'back'), E(2, [1], 'F', '/', 'back', 'back'), E(1, [0], 'F', '/', 'back')]]];
[['TRA', { min: 5, max: 8 }], ['TRA', { min: 13, max: 17 }], ['TRA', { level: 5, routine: 1 }], ['DMT', { min: 2.5, max: 4.5 }], ['DMT', { min: 7, max: 11 }], ['DMT', { level: 1 }], ['TUM', { min: 3.5, max: 6 }], ['TUM', { min: 9, max: 12.5 }]]
  .forEach(([d, o]) => { for (let seed = 1; seed <= 4; seed++) { const m = D.generate(Object.assign({ disc: d, seed: seed * 101 }, o)); runs.push([d, JSON.stringify(o) + ' #' + m.seed, m.passes[0]]); } });
runs.forEach(([d, name, els]) => ['female', 'male'].forEach(sex => {
  const p = body[sex], tag = d + ' ' + name + ' (' + sex + ')';
  const tl = d === 'TRA' ? T.traTimeline(els, sex) : d === 'DMT' ? T.dmtTimeline(els, sex, [2], [els[0].dir !== 'F']) : T.timeline(els, sex);
  let slide = 0, sunk = 0, through = 0, join = 0, joinAt = '', cross = 9, quick = 9, prev = null;
  tl.segs.forEach(s => {
    const N = Math.ceil(s.dur * 500), hips = []; let foot = null;
    const sk = tl.skills.find(k => s.t0 >= k.start - 1e-6 && s.t0 < k.end - 1e-6), el = sk && sk.el;
    for (let i = 0; i <= N; i++) {
      const f = s.at(i / N), j = points(p, f), lying = f.span > 0; hips.push(f.pose.hip);
      if (prev && i === 0) { let w = 0; Object.keys(j).forEach(k => { w = Math.max(w, j[k].distanceTo(prev[k])); }); if (w > join) { join = w; joinAt = 't=' + s.t0.toFixed(2); } }
      prev = j;
      if (s.kind === 'contact' && !lying) { if (!foot) foot = j.ankle; else slide = Math.max(slide, Math.hypot(j.ankle.x - foot.x, j.ankle.z - foot.z)); }
      if (lying) ['head', 'knee', 'heel', 'hand', 'hand2'].forEach(k => { through = Math.max(through, -f.dip * F.bedProfile(j[k].x, j[k].z, f.footX, f.footZ, 1) - j[k].y); });
      if (d === 'TUM' && s.kind === 'flight') sunk = Math.max(sunk, 0.045 - j.ankle.y);
      if (f.pose.sh > 140 && !f.pose.asym && !(s.sp)) cross = Math.min(cross, j.hand.distanceTo(j.hand2));
    }
    if (s.kind === 'flight' && el && !el.sp && el.q >= 8 && el.shape !== '/') {      // from the shape to straight
      const top = Math.max(...hips); let a = hips.length - 1; while (a > 0 && hips[a] < 0.9 * top) a--; let b = a; while (b < hips.length && hips[b] > 0.1 * top + 6) b++;
      quick = Math.min(quick, (b - a) / N * s.dur);
    }
  });
  check('feet do not slide while they are down: ' + tag, slide < 0.01, slide.toFixed(3) + ' m');
  check('nobody goes through the bed or track: ' + tag, through < 0.02 && sunk < 0.09, through.toFixed(3) + ' m, feet ' + sunk.toFixed(3) + ' m');
  check('no jump where one part of the movement joins the next: ' + tag, join < 0.035, join.toFixed(3) + ' m at ' + joinAt);
  check('hands stay apart overhead: ' + tag, cross > 0.1, cross.toFixed(2) + ' m');
  check('kick-outs take time (over 0.05 s): ' + tag, quick > 0.05, quick.toFixed(3) + ' s');
}));
console.log(n - fail + '/' + n + ' movement tests passed');
process.exit(fail ? 1 : 0);
