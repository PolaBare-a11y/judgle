/* DD Trainer tumbling model (js/dd-viewer.js) in Node: three.js runs without a page. Checks that the figure moves like
   a real pass: hands stay put on the track through a handspring, feet stay put through each rebound, the hips never
   drop to the track, and nothing jumps from one moment to the next. Then the same figure on all three apparatus: feet
   don't slide or sink, nobody goes through the bed, kick-outs aren't a snap and the hands don't cross overhead. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const D = require('../js/dd-rules.js');
const ctx = { console: console }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'vendor/three/three.min.js'), 'utf8'), ctx);
ctx.atob = atob;
['js/dd-outfit.js', 'data/dd-body.js', 'js/dd-hair.js', 'js/dd-body.js', 'js/dd-ground.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx));
vm.runInContext(fs.readFileSync(path.join(root, 'js/dd-viewer.js'), 'utf8'), ctx);
const THREE = ctx.THREE, T = ctx.DDViewer._tum, TR = T.track;
let fail = 0, n = 0;
function check(name, ok, detail) { n++; if (!ok) { fail++; console.log('FAIL', name, detail || ''); } }

const passes = D.REAL_TUM.concat(['( F F F F F F 2/', '( ^ ^ F 22/', 'H H .1', '( F F 2-o']);
['female', 'male'].forEach(sex => passes.forEach(code => {
  const els = code.split(' ').map(D.parseTUM), tl = T.timeline(els, sex);
  let handDrift = 0, handLift = 0, footDrift = 0, minHip = 9, maxStep = 0, maxTurn = 0, prev = null, whereS = '', whereT = '';
  const world = (f, local) => local.clone().applyQuaternion(f.q).add(new THREE.Vector3(f.x, f.y + (f.give || 0), 0));   // from the surface, which gives a little
  tl.segs.forEach(s => {
    const N = Math.max(20, Math.round(s.dur * 1000));
    let hand0 = null, foot0 = null;
    const sp = s.sp;
    for (let i = 0; i <= N; i++) {
      const u = i / N, f = s.at(u);
      if (s.kind === 'contact') {
        const a = world(f, T.ankleLocal(f.pose, sex));
        // (pushing off, the heels come up and the toes stay: only upwards, less than 10 cm, in the last half)
        if (!foot0) foot0 = a; else { const up = a.y - foot0.y; footDrift = Math.max(footDrift, Math.abs(a.x - foot0.x), u > 0.55 && up > 0 ? Math.max(0, up - 0.095) : Math.abs(up)); }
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
  check('feet stay put through each rebound: ' + tag, footDrift < 0.015, footDrift.toFixed(3));
  check('hips stay off the track: ' + tag, minHip > 0.45, minHip.toFixed(2));
  check('no jumps (speed under 15 m/s, turn under 4500 deg/s): ' + tag, maxStep < 15 && maxTurn < 4500, maxStep.toFixed(1) + ' m/s (' + whereS + '), ' + maxTurn.toFixed(0) + ' deg/s (' + whereT + ')');
}));

/* ---------- The whole figure, on every apparatus ---------- */
const F = ctx.DDViewer._fig, body = {};
['female', 'male'].forEach(sex => { body[sex] = F.build({ sex, skin: 1, leotard: 2, hair: 3, sleeves: 'long' }); });
function points(p, f) {
  p.root.position.set(f.x || 0, f.y + (f.give || 0), f.z || 0); p.root.quaternion.copy(f.q); F.applyPose(p, f.pose); p.root.updateMatrixWorld(true);   // give: how far the track or mat is down here
  const at = (o, x, y) => new THREE.Vector3(x, y, 0).applyMatrix4(o.matrixWorld);
  return { head: at(p.neck, 0, p.B.headR + 0.09), knee: at(p.legs[0].knee, 0, 0), ankle: at(p.legs[0].ankle, 0, 0), heel: at(p.legs[0].ankle, -0.03, -0.03),
    hand: at(p.arms[0].el, 0, -p.B.fore), hand2: at(p.arms[1].el, 0, -p.B.fore) };
}
const E = (q, tw, dir, shape, from, to) => ({ q, tw, dir, shape, from: from || 'feet', to: to || 'feet' });
const runs = [['TRA', 'drops and seat skills', [E(3, [0], 'F', '/', 'feet', 'back'), E(5, [1], 'F', '<', 'back'), E(1, [0], 'F', '/', 'feet', 'front'), E(5, [0], 'B', '<', 'front'),
  E(0, [0], 'N', '/', 'feet', 'seat'), E(0, [1], 'N', '/', 'seat', 'seat'), E(0, [1], 'N', '/', 'seat'), E(1, [0], 'B', '/', 'feet', 'back'), E(2, [1], 'F', '/', 'back', 'back'), E(1, [0], 'F', '/', 'back')]]];
[['TRA', { min: 5, max: 8 }], ['TRA', { min: 13, max: 17 }], ['TRA', { level: 5, routine: 1 }], ['DMT', { min: 2.5, max: 4.5 }], ['DMT', { min: 7, max: 11 }], ['DMT', { level: 1 }], ['TUM', { min: 3.5, max: 6 }], ['TUM', { min: 9, max: 12.5 }]]
  .forEach(([d, o]) => { for (let seed = 1; seed <= 4; seed++) { const m = D.generate(Object.assign({ disc: d, seed: seed * 101 }, o)); runs.push([d, JSON.stringify(o) + ' #' + m.seed, m.passes[0]]); } });
// Levels 1 to 3 with their small, medium and large faults: the same checks as every other routine, then the shapes themselves
const faulty = []; [[1, 1], [1, 2], [2, 1], [2, 2], [3, 1], [3, 2]].forEach(([level, routine]) => Object.keys(D.FORM).forEach((form, k) => { const seed = level * 100 + routine * 10 + k, els = D.generate({ disc: 'TRA', level, routine, seed }).passes[0], x = D.levelFaults(els, seed, form);
  const e = els.map((el, i) => Object.assign({}, el, x[i])); runs.push(['TRA', 'Level ' + level + '/' + routine + ' ' + form + ' faults', e]); faulty.push([level + '/' + routine + ' ' + form, form, e, els]); }));
{ const bad = [], worst = { small: 0, medium: 0, large: 0 }, low = { small: 0, medium: 0, large: 0 };
  faulty.forEach(([name, form, e, clean]) => { const tl = T.traTimeline(e, 'female'), tc = T.traTimeline(clean, 'female');
    tl.segs.filter(s => s.kind === 'flight' && s.el).forEach((s, i) => { const el = s.el, a = [], N = 100; for (let j = 0; j <= N; j++) a.push(s.at(j / N)); const top = a.reduce((m, f) => f.pose.hip > m.pose.hip ? f : m), say = t => bad.push(name + ' ' + D.code('TRA', el) + ' ' + t);
      if (el.q === 0 || el.q >= 4) {
        if ((el.shape === '<' || el.shape === '^') && !(el.q && el.tw[0] > 1) && 180 - top.pose.knee <= 145) say('knees ' + top.pose.knee.toFixed(0));
        if (el.shape === 'o' && !(el.q && el.tw[0] > 1) && (top.pose.knee < 85 || top.pose.hip < 78)) say('open tuck ' + top.pose.knee.toFixed(0) + '/' + top.pose.hip.toFixed(0));
        if ((el.shape === '/' || !el.shape) && el.q === 0 && el.to === 'feet' && el.from === 'feet' && Math.max(...a.slice(10, 80).map(f => Math.max(f.pose.knee, f.pose.hip))) > 40) say('not straight');
        if (el.shape !== '^' && Math.max(...a.map(f => f.pose.hipAbd)) > 12) say('legs apart like a straddle');
      }
      if (Math.abs(a[N].tw - tc.segs.filter(x => x.kind === 'flight' && x.el)[i].at(1).tw) > 1e-6) say('twist not finished');
      worst[form] += a.reduce((m, f) => m + f.pose.hipAbd + (f.pose.apart || 0) + f.pose.abd / 10, 0) / N;
      if (el.to === 'feet' && el.q >= 4) low[form] = Math.max(low[form], Math.acos(Math.min(1, new THREE.Vector3(0, 1, 0).applyQuaternion(a[N].q).y)) * 180 / Math.PI); }); });
  check('Levels 1 to 3: faults never change the shape or the twist', !bad.length, bad.slice(0, 6).join(' | '));
  check('Levels 1 to 3: large faults are bigger than small ones', worst.large > worst.medium && worst.medium > worst.small, JSON.stringify(worst));
  check('Levels 1 to 3: the chest is low on a poor landing, 12 to 30 degrees, and nearly up on a good one', low.large > 12 && low.large < 30 && low.small < 9, JSON.stringify(low)); }
runs.push(['TRA', 'progression', D.labList(D.PROGRESSION).els]);
{ const l = D.labList(D.PROGRESSION), s = T.traTimeline(l.els, 'female').segs.filter(x => x.kind === 'flight' && x.el);
  check('progression: 35 skills, every one plays as written', l.els.length === 35 && l.els.map(e => D.code('TRA', e)).join(' ') === '40o 40< 40/ 41o 41< 41/ 42/ 43/ 44/ ' + D.PROGRESSION.split(' ').slice(9).join(' '), l.bad || l.els.map(e => D.code('TRA', e)).join(' '));
  check('progression: the last skill flies as high as the first', Math.abs(s[0].dur - s[34].dur) < 1e-6, s[0].dur + ' ' + s[34].dur); }
{ const r = D.progressionRound(7), s = D.scoreRound(r)[0].rows;
  check('progression: a round of 35 with no repeats, the same athlete for a number', s.length === 35 && s.every(x => !x.repeatOf && x.dd > 0) && D.progressionRound(7).athlete === r.athlete, s.filter(x => x.repeatOf).map(x => x.code).join()); }
{ const e = (q, tw, dir) => ({ q, tw, dir, shape: 'o', from: 'feet', to: 'feet' });      // the link between two double mini skills is quick, and the body is ahead of the feet as it leaves
  [[e(8, [0, 1], 'F'), 0], [e(8, [0, 0], 'B'), 1]].forEach(([a, sp]) => { const tl = T.dmtTimeline([a, sp ? e(8, [0, 1], 'F') : e(8, [0, 0], 'B')], 'female', [2], [!!sp]), c = tl.segs.find(s => s.kind === 'contact' && Math.abs(s.t0 - tl.skills[0].end) < 1e-6), p = points(body.female, c.at(1));
    check('double mini: a quick link that keeps travelling (' + (sp ? 'spotter' : 'mount') + ')', c.dur <= 0.16 && (p.head.x - p.ankle.x) > 0.05, c.dur + ' s, head ' + (p.head.x - p.ankle.x).toFixed(2) + ' m ahead'); }); }
// tumbling speeds, against elite passes timed frame by frame (Dec 2026): a whip takes a little longer than a flic, and nothing stalls on the track
{ const tl = T.timeline('( ^ ^ F ^ F 2.'.split(' ').map(c => D.parseTUM(c)), 'female'), k = {};
  tl.skills.forEach((s, i) => { const at = tl.segs.findIndex(g => Math.abs(g.t0 - s.start) < 1e-6), c = tl.segs[at], f = tl.segs[at + 1]; k[i] = { c, f, bed: c.dur, all: c.dur + f.dur, v: (c.at(1).x - c.at(0).x) / c.dur }; });
  check('tumbling: a whip takes a little longer than a flic', k[2].all > k[3].all + 0.02 && k[2].all < k[3].all + 0.12, k[2].all.toFixed(3) + ' and ' + k[3].all.toFixed(3) + ' s');
  check('tumbling: feet on the track 0.11 to 0.15 s between skills', [1, 2, 3, 4, 5].every(i => k[i].bed > 0.11 && k[i].bed < 0.15), k[2].bed + ' s');
  check('tumbling: the hips keep travelling through a rebound (4.2 to 6.5 m/s)', [2, 3, 4, 5].every(i => k[i].v > 4.2 && k[i].v < 6.5), [2, 3, 4, 5].map(i => k[i].v.toFixed(1)).join(' '));
  const knees = [2, 3, 4, 5].map(i => { let m = 0; for (let u = 0; u <= 1; u += 0.01) m = Math.max(m, k[i].c.at(u).pose.knee); return m; });
  check('tumbling: nearly straight legs on the rebound', Math.max(...knees) < 50, knees.map(Math.round).join(' ') + ' deg');
  let dip = 0; for (let u = 0.01; u <= 1; u += 0.01) dip = Math.max(dip, k[2].c.at(u - 0.01).pose.sh - k[2].c.at(u).pose.sh); check('tumbling: the arms only swing up on the track', dip < 0.5, dip.toFixed(1)); }
// trampoline height goes with the DD, as in real results; double mini flights go with the size of the skill (timed from video, Dec 2026)
{ [[8.5, 'female', 13.8], [15, 'female', 15.5], [8.5, 'male', 14.0], [15, 'male', 16.1]].forEach(([dd, sex, tof]) => check('time of flight for DD ' + dd + ' (' + sex + ')', Math.abs(D.airTime(dd * 10, sex) * 10 - tof) < 0.3, (D.airTime(dd * 10, sex) * 10).toFixed(1)));
  const e = (q, tw) => ({ q, tw, dir: 'B', shape: q ? 'o' : '', from: 'feet', to: 'feet' }), ten = Array.from({ length: 10 }, () => Object.assign(e(8, [0, 0]), { air: 1.4 }));
  const tl = T.traTimeline(ten, 'female'), air = tl.segs.filter(s => s.kind === 'flight').slice(1).map(s => s.dur), bed = tl.segs.filter(s => s.kind === 'contact').slice(1, 10).map(s => s.dur);
  check('ten skills add up to the time of flight, highest first', Math.abs(air.reduce((a, b) => a + b, 0) - 14) < 0.01 && air[0] / air[9] > 1.07 && air[0] / air[9] < 1.13, air.map(x => x.toFixed(2)).join(' '));
  check('0.27 to 0.31 s on the bed off the feet', bed.every(x => x > 0.27 && x < 0.31), bed.map(x => x.toFixed(2)).join(' '));
  const fly = (a, b) => T.dmtTimeline([a, b], 'female', [2], [true]).segs.filter(s => s.kind === 'flight' && s.el).map(s => s.dur), j = fly(e(0, [0]), e(0, [0])).slice(-2), o = fly(e(4, [0]), e(4, [0])).slice(-2), d = fly(e(8, [0, 0]), e(8, [0, 0])).slice(-2);
  check('double mini: bigger skills fly longer', j[0] < 0.75 && j[1] < 0.85 && o[0] > 0.9 && o[0] < 1.05 && d[0] > 1.15 && d[1] < 1.35 && [j, o, d].every(x => x[1] > x[0]), [j, o, d].map(x => x.map(y => y.toFixed(2))).join(' | ')); }
// Windows gets very slow with measuring (fwidth, dFdx) inside an if or a function, and a PC browser then stops the 3D (Dec 2026).
{ const code = ctx.DDOutfit.GLSL.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n'), src = fs.readFileSync(path.join(root, 'js/dd-outfit.js'), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
  check('athlete drawing code: nothing measured inside a function or an if', !/fwidth|dFd[xy]/.test(code) && !/fwidth/.test(src) && (src.match(/dFd[xy]/g) || []).length === 6, (src.match(/dFd[xy]/g) || []).length);
  check('athlete drawing code: random speckle is looked up, not worked out', /textureLod\(uNoise/.test(code) && !/hash3/.test(code)); }
// Drops (seat, front, back): the height eases down into them and back up (owner, Dec 2026; Level 3, routine 1, #449205).
{ const steps = (els, sex) => { const f = T.traTimeline(els, sex).segs.filter(s => s.kind === 'flight' && s.el).map(s => { let m = 0; for (let i = 0; i <= 100; i++) m = Math.max(m, s.at(i / 100).y); return m; }); let w = 1; f.forEach((y, i) => { if (i) w = Math.max(w, y / f[i - 1], f[i - 1] / y); }); return { w, f }; };
  const real = []; [1, 2, 3, 4, 5, 6].forEach(level => [1, 2].forEach(routine => [449205, 11, 5021].forEach(seed => { const r = D.generate({ disc: 'TRA', seed, level, routine, athlete: seed % 2 ? 'male' : 'female' }), air = D.airTime(D.score('TRA', r.passes[0]).total, r.athlete);
    real.push([level + '/' + routine + '/' + seed, steps(r.passes[0].map(e => Object.assign({}, e, { air })), r.athlete)]); })));
  const bad = real.filter(x => x[1].w > 1.3); check('no big jumps in height between skills on the lower levels', !bad.length, bad.map(x => x[0] + ' ' + x[1].f.map(y => y.toFixed(1)).join(' ')).join(' | '));
  // measured between the legs themselves, hip to ankle (the raised legs used to be only about 30 degrees apart)
  const F = ctx.DDViewer._fig, apart = pose => { const p = F.build({ sex: 'female' }); F.applyPose(p, pose); p.root.updateMatrixWorld(true); const v = p.legs.map(L => L.ankle.getWorldPosition(new THREE.Vector3()).sub(L.hip.getWorldPosition(new THREE.Vector3()))); return v[0].angleTo(v[1]) * 180 / Math.PI; };
  const st = ctx.DDViewer._poses, open = [apart(st.straddleLoose), apart(st.straddle), apart(st.pikeJump)]; check('a straddle is clearly open, 85 degrees at least, and a pike is not', open[0] >= 85 && open[1] >= 110 && open[2] < 12, open.map(Math.round).join(' ')); if (process.env.T) console.log('straddle', open.map(Math.round).join(' ')); }
// one straight bounce in, then the ten skills, then a lower outbounce and a still finish on the feet
runs.filter(r => r[0] === 'TRA' && /#/.test(r[1]) && r[2][0].from === 'feet').forEach(([d, name, els]) => { const air = D.airTime(D.score('TRA', els).total, 'female'), e = els.map(x => Object.assign({}, x, { air }));
  const a = T.traTimeline(e, 'female'), b = T.traTimeline(e, 'female', true), f = b.segs.filter(s => s.kind === 'flight'), out = f[f.length - 1], end = b.segs[b.segs.length - 1], s0 = b.skills[0], n = els.length;
  check('one bounce in and an outbounce: ' + name, f.length === n + 3 && b.segs.length === a.segs.length + 4 && b.skills.length === n && f[1].el.q === 0 && f[1].t1 <= s0.start + 1e-6 && out.t0 > b.skills[n - 1].end && end.kind === 'contact' && end.dur >= 1, f.length);
  check('the outbounce is lower than the skills, the first bounce as high: ' + name, out.dur < 0.75 * Math.max(...f.slice(2, -1).map(s => s.dur)) && f[1].dur >= f[2].dur - 1e-6, [f[1].dur, f[2].dur, out.dur].map(x => x.toFixed(2)).join(' '));
  [f[1], out].forEach((s, k) => { let up = 0, was = null; for (let u = 0.45; u <= 1; u += 0.01) { const sh = s.at(u).pose.sh; up = Math.max(up, sh); if (was !== null) check('no arm jump in a bounce: ' + name, Math.abs(sh - was) < 12, sh + ' ' + was); was = sh; }
    check('arms stay down on the way down in a bounce: ' + name, up < 45, up.toFixed(0)); });
  check('the skills themselves are the same with the bounces: ' + name, a.skills.every((s, i) => Math.abs((s.end - s.start) - (b.skills[i].end - b.skills[i].start)) < 0.06), ''); });
check('a typed list refuses what it cannot play', D.labList('41 499').bad === '499' && D.labList('41 30o').bad === '30o' && D.labList('41, 803o').els.map(e => e.dir).join('') === 'FF');
// the same trampoline routines at their real height (the page sets it from the DD)
runs.filter(r => r[0] === 'TRA').forEach(([d, name, els]) => runs.push([d, name + ' at its real height', els.map(e => Object.assign({}, e, { air: D.airTime(D.score('TRA', els).total, 'female') }))]));
runs.forEach(([d, name, els]) => ['female', 'male'].forEach(sex => {
  const p = body[sex], tag = d + ' ' + name + ' (' + sex + ')';
  const tl = d === 'TRA' ? T.traTimeline(els, sex, /real height/.test(name)) : d === 'DMT' ? T.dmtTimeline(els, sex, [2], [els[0].dir !== 'F']) : T.timeline(els, sex);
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

/* ---------- Level 1 to 3 tumbling: rolls, handstand, cartwheel, step-in round-off, jumps (js/dd-ground.js) ----------
   Whatever is on the track stays put, nobody goes through it, nothing jumps, and the times match the reference videos. */
[1, 2, 3].forEach(level => [1, 2].forEach(pass => ['female', 'male'].forEach(sex => {
  const els = D.alpPass(level, pass), tl = T.timeline(els, sex), p = body[sex], tag = 'Level ' + level + ' pass ' + pass + ' (' + sex + ')';
  const on = {}; let slide = 0, slideAt = '', sunk = 0, sunkAt = '', fast = 0, fastAt = 0, x0 = 9, x1 = 0, prev = null, up = 0; const dt = 1 / 240;
  for (let t = 0; t <= tl.total; t += dt) {
    const s = tl.segs.find(g => t < g.t1) || tl.segs[tl.segs.length - 1], f = s.at((t - s.t0) / s.dur), j = points(p, f);
    p.legs.forEach((l, i) => { j['a' + i] = new THREE.Vector3().setFromMatrixPosition(l.ankle.matrixWorld); j['k' + i] = new THREE.Vector3().setFromMatrixPosition(l.knee.matrixWorld); });
    p.arms.forEach((a, i) => { j['w' + i] = new THREE.Vector3().setFromMatrixPosition(a.hand.matrixWorld); j['e' + i] = new THREE.Vector3().setFromMatrixPosition(a.el.matrixWorld); });
    ['a0', 'a1', 'k0', 'k1', 'w0', 'w1', 'e0', 'e1'].forEach(k => { const d = 0.02 - j[k].y; if (d > sunk) { sunk = d; sunkAt = k + ' ' + t.toFixed(2); } });
    if (j.head.y - 0.02 < 0 && 0.02 - j.head.y > sunk) { sunk = 0.02 - j.head.y; sunkAt = 'head ' + t.toFixed(2); }
    x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x);
    const inAir = tl.fly.some(a => t > a[0] - 0.03 && t < a[1] + 0.03); if (inAir) up = Math.max(up, Math.min(j.a0.y, j.a1.y));
    if (prev) {
      // from touching the track to leaving it, a hand or foot stays where it was put
      ['a0', 'a1', 'w0', 'w1'].forEach(k => {
        if (j[k].y > (k[0] === 'a' ? 0.057 : 0.047)) { delete on[k]; return; }
        if (!on[k]) on[k] = j[k].clone();
        const d = Math.hypot(j[k].x - on[k].x, j[k].z - on[k].z); if (d > slide) { slide = d; slideAt = k + ' ' + t.toFixed(2); }
      });
      Object.keys(j).forEach(k => { const v = j[k].distanceTo(prev[k]) / dt; if (v > fast) { fast = v; fastAt = k + ' ' + t.toFixed(2); } });
    }
    prev = j;
  }
  if (process.env.G) console.log(tag, 'slide', slide.toFixed(2), slideAt, '| sunk', sunk.toFixed(3), sunkAt, '| fast', fast.toFixed(1), fastAt, '| x', x0.toFixed(1), x1.toFixed(1), '| up', up.toFixed(2), '|', tl.skills.map(s => (s.end - s.start).toFixed(2)).join(' '));
  check('floor skills: hands and feet stay put: ' + tag, slide < 0.13, slide.toFixed(2) + ' m ' + slideAt);
  check('floor skills: nobody goes through the track: ' + tag, sunk < 0.03, sunk.toFixed(3) + ' ' + sunkAt);
  check('floor skills: nothing jumps: ' + tag, fast < 19, fast.toFixed(1) + ' m/s ' + fastAt);
  check('floor skills: the pass stays on the track: ' + tag, x0 > 0.5 && x1 < TR.len - 0.5, x0.toFixed(1) + ' to ' + x1.toFixed(1));
  check('floor skills: five skills in order, all watched in turn: ' + tag, tl.skills.length === 5 && tl.skills.every((s, i) => s.el === els[i] && s.end > s.start && (!i || Math.abs(s.start - tl.skills[i - 1].end) < 1e-6)));
})));

/* ---------- Folding at the hips to land and to leave (elite clips, STS, Dec 2026) ---------- */
['female', 'male'].forEach(sex => {
  const tilt = f => new THREE.Vector3(0, 1, 0).applyQuaternion(f.q), trunk = f => Math.acos(Math.max(-1, Math.min(1, tilt(f).y))) * 180 / Math.PI;
  const legs = f => { const p = points(body[sex], f), hip = new THREE.Vector3().setFromMatrixPosition(body[sex].legs[0].hip.matrixWorld); return Math.atan2(Math.hypot(p.ankle.x - hip.x, 0), hip.y - p.ankle.y) * 180 / Math.PI; };
  const els = [E(8, [0, 1], 'F', 'o'), E(8, [0, 0], 'B', '<'), E(8, [1, 0], 'F', '<'), E(8, [1, 1], 'F', '/'), E(4, [0], 'B', '/'), E(5, [1], 'F', '/')].slice(0, 5);
  [['trampoline', T.traTimeline(els, sex)], ['double mini', T.dmtTimeline(els.slice(0, 2), sex, [2], [false])]].forEach(([name, tl]) => {
    const fl = tl.segs.filter(s => s.kind === 'flight' && s.el && s.el.q >= 4), tag = ' (' + name + ', ' + sex + ')';
    const sees = s => (s.el.dir === 'B') === (s.el.tw.reduce((a, b) => a + b, 0) % 2 === 0), at1 = fl.map(s => trunk(s.at(1))), at0 = fl.map(s => trunk(s.at(0)));
    const range = s => name !== 'trampoline' ? [35, 60] : s.el.shape === '/' ? [20, 36] : [35, 52];      // trampoline: straight skills fold less than tucked and piked ones (owner, 30 Dec 2026)
    check('fold: chest forward at touchdown when the bed is in sight, by the right amount, legs under it' + tag, fl.every((s, i) => sees(s) ? at1[i] > range(s)[0] && at1[i] < range(s)[1] && legs(s.at(1)) < 14 : at1[i] < 12), at1.map(Math.round).join() + ' legs ' + fl.map(s => Math.round(legs(s.at(1)))).join());
    check('fold: leaves folded for a forward skill, upright for a backward one' + tag, fl.every((s, i) => s.el.dir === 'F' ? at0[i] > 25 && at0[i] < 62 : at0[i] < 14), at0.map(Math.round).join());
    // the turn carries on over the lean: the body never tips back the wrong way, and the facing is what the skill says
    check('fold: takes off and lands without a jolt' + tag, tl.segs.every((s, i) => !i || (() => { const a = tl.segs[i - 1].at(1), b = s.at(0); return Math.hypot(a.x - b.x, a.y - b.y) < 0.03 && 2 * Math.acos(Math.min(1, Math.abs(a.q.dot(b.q)))) < 0.03; })()));
  });
  // up again fast: nearly upright 0.13 s after touching the bed, and still straight at 3 o'clock, so it never looks like piking down
  { const tl = T.traTimeline([E(8, [0, 0], 'B', '<'), E(8, [2, 2], 'B', '/'), E(8, [0, 0], 'B', 'o')].map(e => Object.assign(e, { air: 1.7 })), sex), fl = tl.segs.map((s, i) => [s, tl.segs[i + 1]]).filter(([s, b]) => s.el && b), up = fl.slice(0, -1).map(([s, b]) => trunk(b.at(0.13 / b.dur)));
    check('fold: nearly upright again within 0.13 s (' + sex + ')', up.every(a => a < 10), up.map(Math.round).join());
    const three = fl.map(([s]) => { let u = 1; while (u > 0.5 && s.at(u).turn > 720 - 90) u -= 0.004; return s.at(u).pose.hip; }); check('fold: hips still straight at 3 o\'clock (' + sex + ')', three.every(h => h < 14), three.map(Math.round).join()); }
  const low = T.traTimeline(els.map(e => Object.assign({ club: true }, e)), sex).segs.filter(s => s.kind === 'flight' && s.el); check('fold: not for Levels 1 to 3 (' + sex + ')', low.every(s => trunk(s.at(1)) < 3 && trunk(s.at(0)) < 3));
  const tu = T.timeline('( F 22o'.split(' ').map(c => D.parseTUM(c) || D.parseTUM('--')), sex), ls = tu.segs.filter(s => s.kind === 'flight' && s.el).pop(); if (ls) check('fold: tumbling dismount lands chest forward (' + sex + ')', trunk(ls.at(1)) > 38 && trunk(ls.at(1)) < 62, trunk(ls.at(1)).toFixed(0));
});

/* ---------- Double mini: the leap on, one arm swing in each jump, arms up at the finish (club passes, Dec 2026) ---------- */
['female', 'male'].forEach(sex => {
  const p = body[sex], jumps = [[E(0, [0], 'N', '<'), E(0, [1], 'N', '/')], [E(0, [2], 'N', '/'), E(0, [0], 'N', 'o')], [E(0, [0], 'N', '^'), E(4, [0], 'F', 'o')], [E(4, [0], 'F', 'o'), E(4, [1], 'F', '/')]];
  jumps.forEach((els, n) => {
    const tl = T.dmtTimeline(els, sex, [2], [els[0].dir !== 'F']), hop = tl.segs[0], tag = '#' + (n + 1) + ' (' + sex + ')';
    const feet = u => { points(p, hop.at(u)); return p.legs.map(l => new THREE.Vector3().setFromMatrixPosition(l.ankle.matrixWorld)); };
    const off = feet(0), on = feet(1), low = Math.min(off[0].y, off[1].y) + 0.7;            // the run-up is 70 cm below the bed
    check('double mini leap: off one foot from the run-up, onto both ' + tag, low > 0.08 && low < 0.2 && Math.abs(off[0].x - off[1].x) > 0.5 && Math.abs(on[0].x - on[1].x) < 0.02, low.toFixed(2) + ' ' + Math.abs(off[0].x - off[1].x).toFixed(2));
    check('double mini leap: 0.33 to 0.45 s, low and quick ' + tag, hop.dur > 0.33 && hop.dur < 0.45, hop.dur.toFixed(2));
    const flights = tl.segs.filter(s => s.kind === 'flight').slice(1), touch = flights.map(s => s.at(1).pose.sh), folded = flights.map(s => s.foldLand > 0);
    check('double mini: arms forward as the feet touch down ' + tag, touch.every((a, i) => folded[i] ? a > 60 && a < 85 : a > 85 && a < 105), touch.map(a => a.toFixed(0)).join());
    const over = flights.filter(s => s.el.q === 0).map(s => { let m = 0; for (let u = 0.72; u <= 1; u += 0.02) m = Math.max(m, s.at(u).pose.sh); return m; });
    check('double mini jumps: arms do not go back overhead on the way down ' + tag, over.every(a => a < 145), over.map(a => a.toFixed(0)).join());
    const end = tl.segs[tl.segs.length - 1].at(1).pose;
    check('double mini: finishes standing tall with the arms overhead ' + tag, end.sh > 155 && Math.abs(end.hip) < 2 && Math.abs(end.knee) < 2, JSON.stringify(end));
  });
});

/* ---------- Double mini mount: sinks into the bed and pushes out, no sudden rebound (owner, 24 Dec 2026) ---------- */
['female', 'male'].forEach(sex => [['821<', E(8, [2, 1], 'F', '<')], ['801<', E(8, [0, 1], 'F', '<')], ['41/', E(4, [1], 'F', '/')], ['12001<', E(12, [0, 0, 1], 'F', '<')], ['straight jump', null]].forEach(([name, el]) => {
  const tl = T.dmtTimeline([el || E(8, [0, 0], 'B', 'o'), E(8, [0, 0], 'B', 'o')], sex, [2], [!el]), c = tl.segs[1], f = tl.segs[2], tag = name + ' (' + sex + ')';
  let deep = 0, low = 0, knee = 0, back = 0, was = null; for (let i = 0; i <= 100; i++) { const g = c.at(i / 100); if (g.dip > deep) { deep = g.dip; low = i / 100; } knee = Math.max(knee, g.pose.knee); if (was !== null && i / 100 < low) back = Math.max(back, was - g.dip); was = g.dip; }
  const v = (c.at(1).dip - c.at(0.98).dip) / (0.02 * c.dur);
  check('mount: 0.16 to 0.18 s on the bed, a real dip, lowest past half way: ' + tag, c.dur > 0.16 && c.dur < 0.18 && deep > 0.09 && deep < 0.32 && low > 0.5 && low < 0.7 && back < 1e-6, c.dur.toFixed(2) + ' s ' + deep.toFixed(2) + ' m at ' + low);
  check('mount: the knees give with the bed, and it lets go at the speed of the skill: ' + tag, knee > 45 && knee < 60 && Math.abs(v + f.v0) < 0.4, knee.toFixed(0) + ' ' + v.toFixed(1) + ' ' + f.v0.toFixed(1));
  if (!el) return;
  const tip = g => { const u = new THREE.Vector3(0, 1, 0).applyQuaternion(g.q); return Math.atan2(u.x, u.y) * 180 / Math.PI; }; let peak = 0, keep = 1, a0 = null; const dt = 0.01;
  for (let t = c.t0 + c.dur / 2; t < f.t0 + 0.25; t += dt) { const a = tip(t < f.t0 ? c.at((t - c.t0) / c.dur) : f.at((t - f.t0) / f.dur)); if (a0 !== null) { let w = a - a0; while (w < -180) w += 360; w /= dt; peak = Math.max(peak, w); keep = Math.min(keep, w / peak); } a0 = a; }
  // before, it whipped over at 1000-1500 degrees a second as the feet left and fell to 140-290 (0.1-0.3)
  check('mount: one smooth turn off the bed into the skill: ' + tag, keep > 0.67, keep.toFixed(2));
}));

/* ---------- Landing zones (double mini and tumbling) ----------
   Both feet, heel to toe, in the zone the spot was picked for and clear of the lines; the pass still moves as it should. */
{ const seen = {}, inBox = (q, x0, x1, half) => q.x >= x0 && q.x <= x1 && Math.abs(q.z) <= half;
  ['DMT', 'TUM'].forEach(d => { for (let seed = 1; seed <= 150; seed++) {
    const top = seed % 3, m = D.generate({ disc: d, seed, min: d === 'DMT' ? [1, 4.5, 7][top] : [1.5, 6, 9][top], max: d === 'DMT' ? [2.5, 7, 11][top] : [3.5, 9, 12.5][top] });
    const els = m.passes[0].map(e => Object.assign({}, e)), last = els.length - 1, land = els[last].land = D.landingSpot(d, seed, 0, els[last]), sex = seed % 2 ? 'female' : 'male', p = body[sex];
    const tl = d === 'DMT' ? T.dmtTimeline(els, sex, [els.length], [els[0].dir !== 'F']) : T.timeline(els, sex), mat0 = d === 'DMT' ? T.dmt.mat0 : TR.mat0, tag = d + ' #' + seed + ' ' + land.zone + ' ' + land.way;
    const key = d + ' ' + land.zone; seen[key] = (seen[key] || 0) + 1;
    points(p, tl.segs[tl.segs.length - 1].at(1));
    const feet = []; p.legs.forEach(l => [[-0.07, -0.05], [0.18, -0.05], [-0.07, 0.05], [0.18, 0.05]].forEach(c => { const q = new THREE.Vector3(c[0], 0, c[1]).applyMatrix4(l.ankle.matrixWorld); q.x -= mat0; feet.push(q); }));
    const A = q => d === 'DMT' && inBox(q, 0.7, 3.2, 0.5), B = q => inBox(q, 0, 4, 1), C = q => inBox(q, 0, 6, 1.5), track = q => q.x < 0 && Math.abs(q.z) < TR.halfW;
    const ok = { A: A, B: q => B(q) && !A(q), C: q => C(q) && !B(q), zone: B, area: q => C(q) && !B(q), track: track }[land.zone];
    check('lands with both feet in its zone: ' + tag, feet.every(ok), feet.map(q => q.x.toFixed(2) + ',' + q.z.toFixed(2)).join(' '));
    let slide = 0, join = 0, off = 0, fast = 0, prev = null;
    tl.segs.forEach((s, si) => { let foot = null; const N = 30;
      for (let i = 0; i <= N; i++) { const f = s.at(i / N), j = points(p, f);
        if (prev && i === 0) Object.keys(j).forEach(k => { join = Math.max(join, j[k].distanceTo(prev[k])); }); prev = j;
        if (s.kind === 'contact') { if (!foot) foot = j.ankle; slide = Math.max(slide, Math.hypot(j.ankle.x - foot.x, j.ankle.z - foot.z));
          if (si < tl.segs.length - 2 && (d === 'DMT' ? j.ankle.x > T.dmt.bedX1 || Math.abs(j.ankle.z) > T.dmt.halfW - 0.08 : j.ankle.x > mat0 || Math.abs(j.ankle.z) > TR.halfW - 0.1)) off++; } }
      if (s.kind === 'flight') { const a = s.at(0), b = s.at(1); fast = Math.max(fast, Math.hypot(b.x - a.x, (b.z || 0) - (a.z || 0)) / s.dur); } });
    check('landing zones: feet do not slide and nothing jumps: ' + tag, slide < 0.01 && join < 0.035, slide.toFixed(3) + ' / ' + join.toFixed(3));
    check('landing zones: every take-off is from the track or bed: ' + tag, off === 0, off);
    check('landing zones: nobody flies faster than 6.8 m/s along: ' + tag, fast < 6.8, fast.toFixed(1));
  } });
  check('landing zones: some in every zone, most in the best one', ['DMT A', 'DMT B', 'DMT C', 'TUM zone', 'TUM area', 'TUM track'].every(k => seen[k] >= 15) && seen['DMT A'] > 60 && seen['TUM zone'] > 70, JSON.stringify(seen));
  const e = E(8, [0, 1], 'F', 'o'); check('landing zones: the same spot for the same number, none on trampoline', JSON.stringify(D.landingSpot('DMT', 77, 1, e)) === JSON.stringify(D.landingSpot('DMT', 77, 1, e)) && D.landingSpot('TRA', 77, 0, e) === null);
  console.log('landings', JSON.stringify(seen)); }

/* ---------- One smooth turn into a forward skill, and a round-off that drives over the hands (owner, 24 Dec 2026) ---------- */
['female', 'male'].forEach(sex => {
  const tip = f => { const v = new THREE.Vector3(0, 1, 0).applyQuaternion(f.q); return Math.atan2(v.x, v.y) * 180 / Math.PI; };
  [['801o', E(8, [0, 1], 'F', 'o'), 0.95], ['801<', E(8, [0, 1], 'F', '<'), 0.95], ['803<', E(8, [0, 3], 'F', '<'), 0.95], ['12001o', E(12, [0, 0, 1], 'F', 'o'), 0.95], ['821<', E(8, [2, 1], 'F', '<'), 0.85], ['41/', E(4, [1], 'F', '/'), 0.88]].forEach(([name, el, least]) => {
    const tl = T.traTimeline([E(4, [0], 'B', '/'), el], sex), f = tl.segs.find(s => s.kind === 'flight' && s.t0 > tl.skills[1].start), c = tl.segs[tl.segs.indexOf(f) - 1];
    let peak = 0, drop = 1, was = null; const dt = 0.01;
    for (let t = c.t0 + c.dur / 2; t < f.t0 + 0.4; t += dt) { const a = tip(t < f.t0 ? c.at((t - c.t0) / c.dur) : f.at((t - f.t0) / f.dur)); if (was !== null) { let v = a - was; while (v < -180) v += 360; v /= dt; peak = Math.max(peak, v); if (peak > 150) drop = Math.min(drop, v / peak); } was = a; }
    check('forward take-off: the turn never pauses between the bed and the shape: ' + name + ' (' + sex + ')', drop > least, drop.toFixed(2));
  });
  // 801, 803 and 12001: the chest goes on speeding up as the feet leave (before, it stood still for 0.08 s, a slight hitch), and the pike closes without waiting (owner, 29 Dec 2026)
  [['801o', [0, 1], 'o'], ['801<', [0, 1], '<'], ['803o', [0, 3], 'o'], ['803<', [0, 3], '<'], ['12001<', [0, 0, 1], '<']].forEach(([name, tw, shape]) => [1.45, 1.6, 1.8].forEach(air => {
    const tl = T.traTimeline([E(4, [0], 'B', '/'), E(4 * tw.length, tw, 'F', shape)].map(e => Object.assign(e, { air })), sex), f = tl.segs.find(s => s.kind === 'flight' && s.t0 > tl.skills[1].start), b = tl.segs[tl.segs.indexOf(f) - 1];
    const at = t => tip(t < 0 ? b.at(1 + t / b.dur) : f.at(t / f.dur)), speed = t => { let v = at(t + 0.005) - at(t - 0.005); while (v < -180) v += 360; return v / 0.01; }, v = []; for (let t = -0.06; t < 0.1; t += 0.01) v.push(speed(t));
    let dip = 0, top = 0; v.forEach(x => { top = Math.max(top, x); dip = Math.max(dip, top - x); }); const bent = f.at(0.2 / f.dur).pose.hip;
    check('take-off: the chest keeps speeding up as the feet leave: ' + name + ' ' + air + ' s (' + sex + ')', dip < 8 && speed(0.08) > speed(0) + (shape === '<' ? 20 : 4), dip.toFixed(0) + ' lost, ' + speed(0).toFixed(0) + ' to ' + speed(0.08).toFixed(0) + ' degrees a second');
    check('take-off: well into the shape after 0.2 s: ' + name + ' ' + air + ' s (' + sex + ')', bent > 78, bent.toFixed(0));
  }));
  // 801 and 803: the hips keep driving up into the shape (never slower than the middle of the body, which only gravity slows) and the legs sweep up behind without stopping (owner, 24 Dec 2026)
  [['801o', [0, 1], 'o'], ['801<', [0, 1], '<'], ['803o', [0, 3], 'o'], ['803<', [0, 3], '<']].forEach(([name, tw, shape]) => [1.45, 1.7, 1.9].forEach(air => {
    const tl = T.traTimeline([E(4, [0], 'B', '/'), E(8, tw, 'F', shape)].map(e => Object.assign(e, { air })), sex), f = tl.segs.find(s => s.kind === 'flight' && s.t0 > tl.skills[1].start); let slow = 9999, vy = 99, was = null, y = 0; const mid = u => { const g = f.at(u); return g.y + F.middle(body[sex].B, g).y; }, v0 = (mid(0.002) - mid(0)) / 0.002 / f.dur;
    for (let t = 0; t <= 0.38; t += 0.02) { const g = f.at(t / f.dur); points(body[sex], g); const w = o => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), h = w(body[sex].legs[0].hip), a = w(body[sex].legs[0].ankle);
      const leg = Math.atan2(h.x - a.x, h.y - a.y) * 180 / Math.PI; if (was !== null) { let d = leg - was; while (d < -180) d += 360; slow = Math.min(slow, d / 0.02); if (t <= 0.181) vy = Math.min(vy, (g.y - y) / 0.02 - (v0 - 9.81 * (t - 0.01))); } was = leg; y = g.y; }
    check('take-off: the legs keep sweeping and the hips keep driving up: ' + name + ' ' + air + ' s (' + sex + ')', slow > 78 && vy > 0, slow.toFixed(0) + ' deg/s, ' + vy.toFixed(1) + ' m/s quicker than the middle');
  }));
  const ro = T.timeline('( F F 22/'.split(' ').map(D.parseTUM), sex).segs.find(s => s.sp), on = (ro.sp.off - ro.sp.on) * ro.dur; let lo = 99, hi = -99, p = null;
  for (let u = 0; u <= 1.0001; u += 0.02) { const x = ro.at(Math.min(1, u)).x; if (p !== null) { const v = (x - p) / (0.02 * ro.dur); lo = Math.min(lo, v); hi = Math.max(hi, v); } p = x; }
  check('round-off: a quick punch off the hands, the hips always driving forward (' + sex + ')', on > 0.09 && on < 0.14 && lo > 2 && hi < 8.5, on.toFixed(2) + ' s, ' + lo.toFixed(1) + ' to ' + hi.toFixed(1) + ' m/s');
});

/* ---------- True to physics in the air (owner, 29 Dec 2026) ----------
   Measured on the figure's own bones, not on the sums that made the movement. In the air: the middle of the body flies one smooth curve, the
   turn it left the bed with stays the same whatever the arms and legs do, and a twisting body leans out of the somersault's plane. */
{ const w = (o, x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0).applyMatrix4(o.matrixWorld);
  const parts = (p, f) => { points(p, f); const L = [], add = (m, a, b, q, k) => L.push({ m, c: a.clone().lerp(b, q), d: b.clone().sub(a), k }), nk = w(p.neck);
    add(0.067, nk, w(p.neck, 0, 0.3), 0.5, 0.27); add(0.19, w(p.pelvis), w(p.chest), 0.45, 0.45); add(0.236, w(p.chest), nk, 0.45, 0.42);
    p.arms.forEach(A => { add(0.0255, w(A.sh), w(A.el), 0.57, 0.28); add(0.0138, w(A.el), w(A.hand), 0.455, 0.28); add(0.0056, w(A.hand), w(A.fingers, 0, -0.07), 0.5, 0.3); });
    p.legs.forEach(G => { add(0.1478, w(G.hip), w(G.knee), 0.39, 0.32); add(0.0481, w(G.knee), w(G.ankle), 0.44, 0.27); add(0.0129, w(G.ankle), w(G.toes, 0.05), 0.45, 0.3); });
    return { L, c: L.reduce((a, g) => a.addScaledVector(g.c, g.m), new THREE.Vector3()) }; };
  const air = (s, p) => { const N = 90, dt = s.dur / N, B = []; for (let i = 0; i <= N; i++) B.push(parts(p, s.at(i / N))); const a = B[0].c, b = B[N].c, H = []; let off = 0, lean = 0;
    B.forEach((x, i) => { const u = i / N, d = b.clone().sub(a).multiplyScalar(u).add(a); d.y += 4.905 * s.dur * s.dur * u * (1 - u); off = Math.max(off, d.distanceTo(x.c)); lean = Math.max(lean, Math.asin(Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(s.at(u).q).z)) * 180 / Math.PI); });
    for (let i = 1; i < N; i++) { const P = B[i - 1], Q = B[i + 1], C = B[i]; let h = 0; C.L.forEach((g, k) => { const r = g.c.clone().sub(C.c), v = Q.L[k].c.clone().sub(Q.c).sub(P.L[k].c.clone().sub(P.c)).multiplyScalar(0.5 / dt), A = P.L[k].d, Z = Q.L[k].d;
      h += g.m * (r.x * v.y - r.y * v.x) + g.m * g.k * g.k * Math.hypot(g.d.x, g.d.y) ** 2 * Math.atan2(A.x * Z.y - A.y * Z.x, A.x * Z.x + A.y * Z.y) / (2 * dt); }); H.push(h); }
    const mean = H.reduce((x, y) => x + y, 0) / H.length; return { off, lean, even: H.filter(h => Math.abs(h / mean - 1) < 0.2).length / H.length, worst: Math.max(...H.map(h => Math.abs(h / mean - 1))) }; };
  // [codes, direction, how much of the time the turn is within 20% of its average, the least and most lean]
  [['800o 800< 800/ 40o 40< 40/ 12000o 12000<', 'B', 0.97, 0, 0.1], ['801o 801< 801/ 41o 41< 41/ 12001o 12001<', 'F', 0.94, 4, 15], ['803o 803< 805o 12003<', 'F', 0.9, 11, 23], ['42/ 822/ 802/ 844/', 'B', 0.94, 5, 20], ['821< 823< 43/', 'F', 0.7, 14, 23], ['811o 811< 813< 831< 822o', 'B', 0.6, 14, 23]].forEach(([codes, dir, steady, lo, hi]) => codes.split(' ').forEach(code => ['female', 'male'].forEach(sex => {
    const c = D.parseCode(code), s = T.traTimeline([Object.assign(E(c.q, c.tw, dir, c.shape), { air: 1.6 })], sex).segs[2], r = air(s, body[sex]), tag = code + ' (' + sex + ')';
    if (process.env.T) console.log(tag, 'off', (r.off * 100).toFixed(1), 'cm, steady', r.even.toFixed(2), 'worst', r.worst.toFixed(2), 'lean', r.lean.toFixed(0));
    check('air: the middle of the body flies one smooth curve, within 3 cm: ' + tag, r.off < 0.03, (r.off * 100).toFixed(1) + ' cm');
    check('air: the turn stays steady while the arms and legs move: ' + tag, r.even >= steady, r.even.toFixed(2));
    check('air: leans to twist, ' + lo + ' to ' + hi + ' degrees: ' + tag, r.lean >= lo - 1e-6 && r.lean <= hi, r.lean.toFixed(1));
    check('air: the sums settle: ' + tag, s.off < 1, s.off);
  })));
  // the same on double mini and tumbling, whips included (they are all in the air); and through every touch between skills the trunk keeps its turn and the
  // hips keep their speed, so only the legs change what they are doing
  const el = (c, dir) => { const q = D.parseCode(c); return E(q.q, q.tw, dir, q.shape); }, spin = (s, u, e) => { const t = f => { const v = new THREE.Vector3(0, 1, 0).applyQuaternion(f.q); return Math.atan2(v.x, v.y); }, d = t(s.at(u + e)) - t(s.at(u)); return Math.atan2(Math.sin(d), Math.cos(d)) / (e * s.dur) * 180 / Math.PI; };
  [['DMT', '821<F 802oB'], ['DMT', '801<F 800oB'], ['DMT', '41/F 822/B'], ['DMT', '800oB 803<F'], ['DMT', '822/B 801oF'], ['DMT', '40/F 41<F'], ['DMT', '12001<F 800<B'], ['TUM', '( F F 22/'], ['TUM', '( ^ ^ F 2.'], ['TUM', '( F ^ F 2-o'], ['TUM', '( ^ F --/ ^ ^ F ---o'], ['TUM', 'H H .1']].forEach(([disc, codes]) => ['female', 'male'].forEach(sex => {
    const els = codes.split(' ').map(c => disc === 'TUM' ? D.parseTUM(c) : el(c.slice(0, -1), c.slice(-1))), tl = disc === 'TUM' ? T.timeline(els, sex) : T.dmtTimeline(els, sex, [2], [els[0].dir !== 'F']), tag = disc + ' ' + codes + ' (' + sex + ')';
    let off = 0, even = 1, turn = 0, run = 0, settle = 0, lean = 9, knee = 0; const S = tl.segs;
    S.forEach((s, i) => {
      const whip = s.sp && s.sp.on == null; if (s.kind === 'flight' && (whip || s.el && s.el.q >= 4)) { const r = air(s, body[sex]); off = Math.max(off, r.off); even = Math.min(even, r.even); if (!whip) { settle = Math.max(settle, s.off); if (s.el.tw.some(Boolean)) lean = Math.min(lean, r.lean); } }
      if (i > 1 && i < S.length - 1 && S[i - 1].kind !== s.kind) { turn = Math.max(turn, Math.abs(spin(s, 0, 0.001) - spin(S[i - 1], 1, -0.001))); ['x', 'y'].forEach(k => { run = Math.max(run, Math.abs((s.at(0.001)[k] - s.at(0)[k]) / 0.001 / s.dur - (S[i - 1].at(1)[k] - S[i - 1].at(0.999)[k]) / 0.001 / S[i - 1].dur)); }); }
    });
    const land = S[S.length - 2]; knee = land.at(0.0167 / land.dur).pose.knee - land.at(0).pose.knee;
    if (process.env.T) console.log(tag, 'off', (off * 100).toFixed(1), 'steady', even.toFixed(2), 'turn', turn.toFixed(0), 'run', run.toFixed(2), 'settle', settle, 'lean', lean.toFixed(1), 'knee', knee.toFixed(0));
    check('air: the middle of the body flies one smooth curve, within 4 cm: ' + tag, off < 0.04, (off * 100).toFixed(1) + ' cm');
    check('air: the turn stays steady while the arms and legs move: ' + tag, even >= 0.9, even.toFixed(2)); check('air: the sums settle: ' + tag, settle < 1, settle); check('air: leans to twist: ' + tag, lean > 4, lean.toFixed(1));
    check('touch: the trunk keeps turning and the hips keep their speed as the feet land and leave: ' + tag, turn < 60 && run < 0.7, turn.toFixed(0) + ' degrees a second, ' + run.toFixed(2) + ' m/s');
    check('landing: the mat takes the first of the fall, so the knees do not snap (under 40 degrees in a sixtieth of a second): ' + tag, knee > 5 && knee < 40, knee.toFixed(0));
  }));
  // on the bed: as deep as a spring lets a real athlete go, and nothing switches on or off as the feet touch or leave
  const m = D.generate({ disc: 'TRA', min: 10, max: 13, seed: 77 }), tl = T.traTimeline(m.passes[0].map(e => Object.assign({}, e, { air: 1.6 })), 'female'), tip = f => { const v = new THREE.Vector3(0, 1, 0).applyQuaternion(f.q); return Math.atan2(v.x, v.y); }, turn = (s, u, e) => { let d = tip(s.at(u + e)) - tip(s.at(u)); d = Math.atan2(Math.sin(d), Math.cos(d)); return d / (e * s.dur) * 180 / Math.PI; };
  let jolt = 0, kick = 0; tl.segs.slice(2, -1).forEach((s, i) => { const b = tl.segs[i + 1]; if (b.kind === s.kind) return; jolt = Math.max(jolt, Math.abs(turn(s, 0, 0.002) - turn(b, 1, -0.002))); kick = Math.max(kick, Math.abs((s.at(0.002).y - s.at(0).y) / 0.002 / s.dur - (b.at(1).y - b.at(0.998).y) / 0.002 / b.dur)); });
  check('bed: the turn is the same just before and just after the feet touch or leave', jolt < 25, jolt.toFixed(0) + ' degrees a second'); check('bed: and so is the speed up and down', kick < 0.4, kick.toFixed(2) + ' m/s');
  const deep = tl.segs.filter(s => s.kind === 'contact').slice(2, 8).map(s => { let d = 0; for (let u = 0; u <= 1; u += 0.02) d = Math.max(d, s.at(u).dip); return d; }); check('bed: 65 to 85 cm deep for 1.6 s in the air (measured: 84 cm at 1.66 s)', deep.every(d => d > 0.65 && d < 0.85), deep.map(d => d.toFixed(2)).join(' '));
  // nobody holds a shape like a statue: every joint still at once for less than a fifth of the routine (it was nearly a third)
  const K = ['hip', 'knee', 'sh', 'el', 'spine', 'head', 'abd', 'ankle'], pose = t => { const s = tl.segs.find(g => t < g.t1); return s.at((t - s.t0) / s.dur).pose; }; let run = 0, still = 0; const t0 = tl.skills[0].start, t1 = tl.skills[9].end;
  for (let t = t0; t < t1; t += 1 / 240) { const a = pose(t - 1 / 240), b = pose(t + 1 / 240 < t1 ? t + 1 / 240 : t); if (Math.max(...K.map(k => Math.abs((b[k] || 0) - (a[k] || 0)) * 120)) < 25) run += 1 / 240; else { if (run >= 0.06) still += run; run = 0; } }
  check('air: small movements all the time, not a statue', still / (t1 - t0) < 0.2, (still / (t1 - t0)).toFixed(2)); }

/* ---------- The tumbling track and the landing mats give under the feet and hands ---------- */
{ const W = ctx.DDViewer._give, C = code => code.split(' ').map(D.parseTUM), near = (a, b, m) => Math.abs(a - b) < m;
  [['tumbling', T.timeline(C('( F F ^ F 22/'), 'female')], ['double mini', T.dmtTimeline([E(8, [0, 0], 'B', 'o'), E(8, [0, 1], 'F', '<')], 'male', [2], [true])], ['Level 3', T.timeline(D.alpPass(3, 1), 'female')]].forEach(([name, tl]) => {
    let miss = 0, kink = 0, on = 0, deep = 0, prev = null, vy = null; const dt = 1 / 500;
    for (let t = 0; t < tl.total; t += dt) {
      const s = tl.segs.find(g => t < g.t1), f = s.at((t - s.t0) / s.dur), g = f.give || 0;
      // the drawn surface at the touch is as far down as the body was moved
      const k = tl.touches.find(q => t >= q.t0 && t <= q.t1); if (k) { on++; const down = tl.touches.filter(q => !!q.mat === !!k.mat).reduce((a, q) => a + W.at(q, t) * W.shape(k.x - q.x, k.z - q.z, !!k.mat), 0); miss = Math.max(miss, Math.abs(down - g)); }
      if (prev !== null) { const v = (g - prev) / dt; if (vy !== null && !(k && k.mat && t - k.t0 < 0.004)) kink = Math.max(kink, Math.abs(v - vy)); vy = v; } prev = g; deep = Math.max(deep, g);
    }
    check('give: the surface goes down with the feet and hands (' + name + ')', on > 50 && miss < 0.004, miss.toFixed(4));
    check('give: comes and goes smoothly (' + name + ')', kink < 0.17, kink.toFixed(3) + ' m/s');
    check('give: small on the track, deeper on the mat (' + name + ')', name === 'Level 3' ? deep > 0.01 && deep < 0.03 : deep > 0.08 && deep < 0.12, deep.toFixed(3));
  });
  const tu = T.timeline(C('( F F ^ F 22/'), 'female'); check('give: one for every landing of feet or hands', tu.touches.length === 6 + 4 + 1 && tu.touches.filter(k => k.mat).length === 1, tu.touches.length);
  const short = C('( F 22/'); short[2] = Object.assign({}, short[2], { land: { x: -0.5, z: 0 } }); check('give: short of the mat, the track gives instead', !T.timeline(short, 'male').touches.some(k => k.mat));
  // the drawn surface: down under the feet, untouched further away, level again afterwards
  const geo = new THREE.BoxGeometry(6, 0.3, 2, 60, 1, 14), P0 = geo.attributes.position, up = i => P0.array[i * 3 + 1], soft = W.soft([geo], false), k = [{ x: 0, z: 0, t0: 1, t1: 1.13, d: 0.04 }]; let mid = 0, far = 0;
  for (let i = 0; i < P0.count; i++) if (P0.getY(i) > 0) { if (Math.hypot(P0.getX(i), P0.getZ(i)) < 0.11) mid = i; if (near(P0.getX(i), 3, 0.01)) far = i; }
  soft(k, 1.065); const d1 = up(mid), d2 = up(far); soft(k, 3); check('give: the drawn track dips under the feet only, and is level again', near(d1, 0.11, 0.002) && near(d2, 0.15, 0.0005) && near(up(mid), 0.15, 1e-6), [d1, d2, up(mid)].join()); }

/* ---------- The bed: springs and ripple ---------- */
{ let top = 0, end = 0, start = 0, chase = -9; [2, 4, 6, 8].forEach(v => { const T0 = 2 * v / 9.81; for (let t = 0; t <= T0; t += 0.002) { const r = F.ring(t, T0 - t, v), h = Math.abs(r.a) + Math.abs(r.b); top = Math.max(top, h);
    if (t === 0) start = Math.max(start, h); if (T0 - t < 0.02) end = Math.max(end, h); if (t < 0.12) chase = Math.max(chase, r.a + r.b - (v * t - 4.9 * t * t)); } });
  check('the bed ripples after a take-off, from level, and is still for the next landing', top > 0.04 && top < 0.13 && start < 1e-9 && end < 1e-6, [top, start, end].map(x => x.toFixed(4)).join(' '));
  check('the bed never catches up with the feet as they leave', chase < 0.005, chase.toFixed(3) + ' m');
  const B = F.bed, side = F.pull(0, B.hz, 0, 0, 0.8, B.hx, B.hz), endP = F.pull(B.hx, 0, 1.5, 0, 0.8, B.hx, B.hz), mid = F.pull(0.1, 0.1, 0, 0, 0.8, B.hx, B.hz), none = F.pull(0, B.hz, 0, 0, 0, B.hx, B.hz);
  check('the edge pulls in to show the springs, the middle does not move', side.z < -0.08 && side.z > -0.2 && endP.x < -0.03 && Math.hypot(mid.x, mid.z) < 0.002 && none.z === 0, JSON.stringify([side, endP, mid])); }

/* ---------- Twists: speed, start and finish ----------
   Clock positions are for the last somersault: 6 o'clock is its start, 12 upside down, 3 three quarters round.
   [code, direction, fastest allowed (twists a second), start between, finish between] for a trampoline skill on its own. */
[['801o', 'F', 3.1, 11, 12, 1.5, 3], ['801<', 'F', 2.4, 10.7, 12, 1.5, 3], ['802o', 'B', 3.9, 11, 12, 2, 3.2], ['803o', 'F', 2.4, 5.3, 6.3, 1.5, 2.3], ['803<', 'F', 2.4, 4.8, 5.7, 1.5, 2.3],
  ['813o', 'B', 3.2, 5.3, 6.8, 1.5, 2.3], ['813<', 'B', 3.2, 4.8, 6.4, 1.5, 2.3], ['821o', 'F', 4, 11, 12, 1.5, 3], ['823o', 'F', 3.9, 9.8, 11, 2.3, 3], ['823<', 'F', 4, 9.8, 11, 2.3, 3],
  ['805o', 'F', 3.2, 5.3, 6.3, 2.2, 3.1], ['825o', 'F', 4.9, 8.8, 10.2, 3, 3.6], ['825<', 'F', 5, 8.8, 10.2, 3, 3.6], ['12001o', 'F', 3.9, 11, 12, 1.5, 3], ['12003o', 'F', 3, 5.2, 6.3, 1.5, 2.3], ['12003<', 'F', 3, 4.6, 5.7, 1.5, 2.3],
  ['822/', 'B', 2.2, 6, 7, 1.5, 3], ['43/', 'F', 1.9, 7, 8.5, 2, 3.6], ['45/', 'F', 2.6, 7, 8.5, 2.5, 3.3]]
  .forEach(([code, dir, top, sa, sb, ea, eb]) => [1, 0.4].forEach(open => {
    const c = D.parseCode(code), nS = c.q >= 8 ? c.q / 4 : 1, el = Object.assign(E(c.q, c.tw, dir, c.shape), { open, tight: open });
    ['never', 11, 3].forEach(kick => {
      const s = T.traTimeline([Object.assign({ exec: { kick } }, el)], 'female').segs[2], N = 1000, f = []; for (let i = 0; i <= N; i++) f.push(s.at(i / N));
      const total = f[N].tw, last = 180 * c.tw[nS - 1], big = c.shape !== '/' && nS > 1 && c.tw[nS - 1] >= 3; let peak = 0, a = null, b = null, held = 0, loose = 0;
      for (let i = 5; i <= N; i++) {
        peak = Math.max(peak, Math.abs(f[i].tw - f[i - 5].tw) / 360 / (5 * s.dur / N));
        const p = f[i].turn / 360 - (nS - 1);
        if (a === null && f[i].tw > total - last + 0.03 * last) a = p; if (b === null && f[i].tw > total - 0.03 * last) b = p;
        if (f[i].pose.hip > 80) held += s.dur / N;
        if (a !== null && p > a + 0.12 && p < 0.9) loose = Math.max(loose, f[i].pose.hip);
      }
      const hour = p => { const h = 6 + 12 * p; return h > 12 ? h - 12 : h; }, tag = code + ' (open ' + open + ', kick ' + kick + ')';
      check('twist speed at most ' + top + ' a second: ' + tag, peak <= top, peak.toFixed(2));
      check('twist starts between ' + sa + " and " + sb + " o'clock: " + tag, 6 + 12 * a >= sa - 0.02 && 6 + 12 * a <= sb, hour(a).toFixed(2));
      check('twist done between ' + ea + ' and ' + eb + " o'clock: " + tag, 6 + 12 * b - 12 >= ea && 6 + 12 * b - 12 <= eb, hour(b).toFixed(2));
      if (c.shape !== '/' && nS > 1) check('the tuck or pike is held long enough to see: ' + tag, held >= 0.2, held.toFixed(2) + ' s');
      if (big && !(open === 0.4 && c.shape === 'o' && c.tw[nS - 2] > 0)) check('straight while a big twist out turns, whatever the kick-out: ' + tag, loose < 30, loose.toFixed(0) + ' deg');
    });
  }));

// 802/ is done almost as 8 (0.5) (1.5) (owner, Dec 2026): a quarter turn by the end of the first somersault, then straight on, no pause.
['female', 'male'].forEach(sex => {
  const s = T.traTimeline([E(8, [0, 2], 'B', '/')], sex).segs[2], N = 1000, f = []; for (let i = 0; i <= N; i++) f.push(s.at(i / N));
  const at = turn => f.find(x => x.turn >= turn).tw, first = f.find(x => x.tw > 5).turn / 360, done = f.find(x => x.tw > 355).turn / 360 - 1; let peak = 0, slow = 9;
  for (let i = 5; i <= N; i++) { const v = (f[i].tw - f[i - 5].tw) / 360 / (5 * s.dur / N); peak = Math.max(peak, v); if (f[i].turn > 330 && f[i].turn < 540) slow = Math.min(slow, v); }
  check('802/ starts to twist in the first somersault (' + sex + ')', first > 0.5 && first < 0.75, first.toFixed(2));
  check('802/ is a quarter turn round after one somersault (' + sex + ')', Math.abs(at(360) - 90) < 6, at(360).toFixed(0));
  check('802/ flows on without a pause, at most 2.4 twists a second (' + sex + ')', slow > 0.8 && peak <= 2.4, slow.toFixed(2) + ' ' + peak.toFixed(2));
  check('802/ finishes by about 3 o\'clock with one whole twist (' + sex + ')', done < 0.78 && Math.abs(f[N].tw - 360) < 0.5, done.toFixed(2));
});

// A ponytail or plait moves by itself (js/dd-hair.js): down at rest, up as the athlete drops, whipped down by the bed.
['pony', 'ponyHigh', 'plait'].forEach(style => {
  const F = ctx.DDViewer._fig, H = ctx.DDHair, tl = T.traTimeline([E(4, [0], 'B', '/'), E(8, [2, 2], 'B', '/')], 'female'), scene = new THREE.Scene();
  const make = () => { const p = F.build({ sex: 'female', hairStyle: style, skin: 0, hair: 0 }); scene.add(p.root); return p; };
  const play = p => t => { let s = tl.segs[tl.segs.length - 1]; for (const q of tl.segs) if (t < q.t1) { s = q; break; } const f = s.at(Math.max(0, Math.min(1, (t - s.t0) / s.dur))); p.root.position.set(f.x || 0, f.y, f.z || 0); p.root.quaternion.copy(f.q); F.applyPose(p, f.pose); };
  const show = (p, t) => { p.tail.update(t, play(p)); play(p)(t); p.root.updateMatrixWorld(true); return p.tail.points.map(q => p.neck.localToWorld(q.clone())); };
  const a = make(), b = make(), seg = 0.27 / H.PIECES; let len = 0, inside = 9, far = 0, jumpAt = 0, jump = 0, prev = null, up = -9, down = 9, bad = 0;
  const flight = tl.segs.filter(s => s.kind === 'flight' && s.el)[0], bed = tl.segs[tl.segs.indexOf(flight) + 1], t0 = Date.now(); let frames = 0;
  for (let t = 0; t < tl.total; t += 1 / 60) {
    const w = show(a, t); frames++; if (w.some(q => !(Math.abs(q.x) + Math.abs(q.y) + Math.abs(q.z) < 99))) bad++;
    for (let i = 1; i < w.length; i++) len = Math.max(len, Math.abs(w[i].distanceTo(w[i - 1]) - seg));
    const c = a.neck.localToWorld(new THREE.Vector3(-0.012, 0.21, 0)); w.slice(2).forEach(q => { inside = Math.min(inside, q.distanceTo(c)); });
    const local = a.tail.points[5].clone(); if (prev && local.distanceTo(prev) > jump) { jump = local.distanceTo(prev); jumpAt = t; } prev = local;
    if (Math.round(t * 60) % 9 === 4) { const d = show(b, t)[5].distanceTo(w[5]); far = Math.max(far, d); }
    if (t > flight.t1 - 0.12 && t < flight.t1) up = Math.max(up, w[5].y - w[0].y);
    if (t > bed.t0 && t < bed.t1) down = Math.min(down, w[5].y - w[0].y);
  }
  const cost = (Date.now() - t0) / frames;
  const c = make(); c.tail.settle(); c.root.updateMatrixWorld(true); const r = c.tail.points.map(q => c.neck.localToWorld(q.clone()));
  check(style + ': hangs down when standing still', r[5].y < r[0].y - 0.1, (r[5].y - r[0].y).toFixed(3));
  check(style + ': streams up as the athlete drops to the bed', up > 0.08, up.toFixed(3));
  // (a high ponytail is pressed flat over the crown instead)
  check(style + ': whipped down by the bed', style === 'ponyHigh' ? down < 0.05 : down < -0.09 && up - down > 0.28, down.toFixed(3) + ' from ' + up.toFixed(3));
  check(style + ': keeps its length and never breaks', len < 0.002 && !bad, len.toFixed(4) + ' ' + bad);
  check(style + ': stays outside the head', inside > 0.09, inside.toFixed(3));
  check(style + ': no quicker than the whip off the bed (about 11 m/s)', jump < 0.19, jump.toFixed(3));
  check(style + ': the same after a jump to that moment as when played', far < 0.03, far.toFixed(3));
  if (process.env.T) console.log(tl.segs.map(s => s.kind[0] + s.t0.toFixed(2)).join(' '), jumpAt.toFixed(2), style, 'up', up.toFixed(2), 'down', down.toFixed(2), 'rest', (r[5].y - r[0].y).toFixed(2), 'jump', jump.toFixed(3), 'far', far.toFixed(3), 'inside', inside.toFixed(3), cost.toFixed(2) + ' ms a picture');
});

// Into the shape without delay: the hips are folded within a quarter of a second of leaving the bed.
[['800o', E(8, [0, 0], 'B', 'o')], ['800<', E(8, [0, 0], 'B', '<')], ['803o', E(8, [0, 3], 'F', 'o')], ['40o', E(4, [0], 'B', 'o')]].forEach(([name, el]) => {
  const s = T.traTimeline([el], 'female').segs[2], hips = []; for (let i = 0; i <= 1000; i++) hips.push(s.at(i / 1000).pose.hip);
  const top = Math.max(...hips), t = hips.findIndex(h => h >= 0.9 * top) / 1000 * s.dur; check('in the shape within 0.25 s: ' + name, t <= 0.25, t.toFixed(3) + ' s');
});

// A half in (811, 813, 815) goes quickly into the tuck or pike, without the half twist becoming a snap.
D.labList('811o 811< 813o 813< 815o 815<').els.forEach(e => [1, 0.7, 0.4].forEach(open => {
  const s = T.traTimeline([Object.assign({}, e, { open })], 'female').segs[2], N = 1000, f = []; for (let i = 0; i <= N; i++) f.push(s.at(i / N));
  const top = Math.max(...f.map(x => x.pose.hip)), t = f.findIndex(x => x.pose.hip >= 0.9 * top) / N * s.dur; let peak = 0;
  for (let i = 5; i <= N && f[i].turn < 360; i++) peak = Math.max(peak, (f[i].tw - f[i - 5].tw) / 360 / (5 * s.dur / N));
  const tag = D.code('TRA', e) + ' (open ' + open + ')';
  check('half in: in the shape within 0.44 s: ' + tag, t <= 0.44, t.toFixed(2)); check('half in: at most 3.4 twists a second: ' + tag, peak <= 3.4, peak.toFixed(1));
}));

/* ---------- Outfits: front and back differ, and shorts never match the top ---------- */
{ const O = ctx.DDOutfit, tops = [0x7d2ae8, 0xd81b60, 0x1565c0, 0x00897b, 0xef6c00, 0x283593, 0xc62828, 0x2e7d32, 0x6a1b9a, 0x00838f, 0xad1457, 0x37474f], skins = [0xf1c7a6, 0xe0ac86, 0xc68863, 0x9a6544, 0x6f4430, 0xf5d5bd];
  let light = 99, short = 99, stripe = 99, used = {};
  tops.forEach(leotard => skins.forEach(skin => [0.1, 0.5, 0.9].forEach(pick => [true, false].forEach(male => { for (let k = 0; k < 40; k++) {
    const shortsColor = O.shortsFor(leotard, male, pick);
    const o = O.choose({ leotard, skin, shortsColor, shorts: true }, D.rng(k * 97 + 5)); used[o.design] = 1;
    light = Math.min(light, Math.abs(O.light(o.front) - O.light(o.back))); short = Math.min(short, O.apart(o.back, shortsColor), O.apart(o.front, shortsColor));
    stripe = Math.min(stripe, O.apart(o.stripe, o.front), O.apart(o.stripe, o.back));
  } }))));
  check('outfits: the back is clearly lighter or darker than the front', light >= 28, light.toFixed(0));
  check('outfits: shorts never match the front or the back', short >= 20, short.toFixed(0));
  check('outfits: the side stripe shows against both', stripe >= 15, stripe.toFixed(0));
  const cover = d => [0, 0.3, 0.7, 0.99].map(k => O.footCover(d, k));
  check('white foot covering on trampoline and double mini, bare feet on tumbling', cover('TRA').concat(cover('DMT')).every(h => h > 0.03 && h < 0.12) && cover('TUM').every(h => h === 0), [cover('TRA'), cover('DMT'), cover('TUM')].join(' | '));
  const sock = c => O.uniforms(THREE, { leotard: 0, skin: 0, hair: 0, footCover: c }, { B: body.female.B, male: false, headY: 0.6 }).uSock.value, leg = body.female.B.thigh + body.female.B.shin;
  check('the sock stops just above the ankle, and none is drawn on bare feet', sock(0.095) < leg && sock(0.095) > leg - 0.12 && sock(0) > 2, sock(0.095) + ' ' + sock(0));
  check('outfits: every design is used', Object.keys(used).length === O.DESIGNS, Object.keys(used).join());
}

/* ---------- Arms in a twist (owner, Dec 2026) ----------
   The share of athletes with the arms by the sides depends on the skill; a barani or half out is always by the sides.
   Measured on the figure half way through the twisting: hands by the hips, or up at the chest. */
{ const tw = (code, dir, habit) => { const [q, t, sh] = code, el = Object.assign(E(q, t, dir, sh), { style: { twist: habit } }), s = T.traTimeline([el], 'female').segs.find(x => x.kind === 'flight' && x.el), all = s.at(1).tw, p = body.female, v = new THREE.Vector3();
    let best = null; for (let u = 0; u <= 1; u += 0.005) { const f = s.at(u), last = t[t.length - 1] === 1 && t.length > 1 ? all - 90 : all / 2; if (!best || Math.abs(f.tw - last) < best[0]) best = [Math.abs(f.tw - last), f]; }
    points(p, best[1]); const y = p.arms.map(A => p.chest.worldToLocal(A.hand.getWorldPosition(v)).y); return Math.max(...y) < -0.12 ? 'down' : Math.min(...y) > -0.05 ? 'chest' : 'between ' + y.map(n => n.toFixed(2)); };
  const S = { 41: [4, [1], '/'], '41o': [4, [1], 'o'], 42: [4, [2], '/'], 43: [4, [3], '/'], 44: [4, [4], '/'], 45: [4, [5], '/'], 801: [8, [0, 1], '/'], '801o': [8, [0, 1], 'o'], '801<': [8, [0, 1], '<'], 802: [8, [0, 2], '/'], 811: [8, [1, 1], '/'], '803<': [8, [0, 3], '<'],
    822: [8, [2, 2], '/'], 823: [8, [2, 3], '/'], 833: [8, [3, 3], '/'], 844: [8, [4, 4], '/'], 825: [8, [2, 5], '/'], '831<': [8, [3, 1], '<'] };
  const share = { 41: 1, '41o': 1, 801: 1, '801o': 1, '801<': 1, 42: 0.95, 43: 0.95, 802: 0.95, 811: 0.95, '803<': 0.95, 822: 0.98, 823: 0.75, 833: 0.75, 844: 0.05, 825: 0.05, 44: 0.05, 45: 0.05 };
  for (const c in share) for (const h of [share[c] - 0.01, share[c] + 0.01]) { if (h > 1) continue;
    const want = h < share[c] ? 'down' : 'chest', odd = S[c][1].reduce((a, b) => a + b, 0) % 2, got = tw(S[c], odd ? 'F' : 'B', h); check('arms in a twist: ' + c + ', habit ' + h.toFixed(2) + ' ' + want, got === want, got); }
  check('arms in a twist: the half out of an 831< is by the sides for everyone', tw(S['831<'], 'B', 0.99) === 'down', '');
  for (const h of [0, 0.99]) runs.push(['TRA', 'twists, arms ' + (h ? 'on the chest' : 'down'), Object.keys(S).filter(c => c !== '45').map(c => Object.assign(E(S[c][0], S[c][1], S[c][1].reduce((a, b) => a + b, 0) % 2 ? 'F' : 'B', S[c][2]), { style: { twist: h } }))]); }

/* ---------- Limbs don't pass through the body ----------
   Points down each arm (elbow, mid forearm, wrist, knuckles) against the head, trunk, thighs and shins, and the other arm. in: how far
   inside the flesh a point is allowed (the hands press on the shins in a tuck). */
{ const inv = new THREE.Matrix4(), q = new THREE.Vector3(), seg = (a, b, c) => { const d = b.clone().sub(a), t = Math.max(0, Math.min(1, c.clone().sub(a).dot(d) / d.lengthSq())); return a.clone().addScaledVector(d, t).distanceTo(c); };
  runs.forEach(([d, name, els]) => ['female', 'male'].forEach(sex => {
    const p = body[sex], tl = d === 'TRA' ? T.traTimeline(els, sex, /real height/.test(name)) : d === 'DMT' ? T.dmtTimeline(els, sex, [2], [els[0].dir !== 'F']) : T.timeline(els, sex), worst = {}, k = sex === 'male' ? 1.12 : 1;
    const at = (o, x, y) => new THREE.Vector3(x, y, 0).applyMatrix4(o.matrixWorld), hit = (what, m, t) => { if (!(what in worst) || m > worst[what][0]) worst[what] = [m, t]; };
    tl.segs.forEach(s => { for (let i = 0; i <= 40; i++) {
      const f = s.at(i / 40), when = (s.t0 + s.dur * i / 40).toFixed(2); p.root.position.set(f.x || 0, f.y, f.z || 0); p.root.quaternion.copy(f.q); F.applyPose(p, f.pose); p.root.updateMatrixWorld(true);
      const arm = p.arms.map(A => [at(A.el, 0, 0), at(A.el, 0, -p.B.fore * 0.4), at(A.hand, 0, 0), at(A.fingers, 0, 0)]), head = at(p.neck, 0, p.B.headR + 0.09);
      arm.forEach((pts, j) => { const other = arm[1 - j]; pts.forEach((c, m) => {
        hit('head', 0.078 - c.distanceTo(head), when);
        q.copy(c).applyMatrix4(inv.copy(p.chest.matrixWorld).invert()); if (q.y > -0.1 && q.y < 0.2) hit('trunk', (1 - Math.hypot(q.x / (0.082 * k), q.z / (0.13 * k))) * 0.09, when);
        p.legs.forEach(L => { const h = at(L.hip, 0, 0), kn = at(L.knee, 0, 0), an = at(L.ankle, 0, 0); const on = m > 1 && f.pose.grab > 0.2 ? 0.015 : 0;            // hands that hold the leg may press in a little
          hit('thigh', 0.055 * k - seg(h, kn, c) - on, when); hit('shin', 0.038 * k - seg(kn, an, c) - on, when); });
        if (m) hit('other arm', 0.028 - seg(other[0], other[2], c), when); }); });
      const a0 = at(p.legs[0].ankle, 0, 0), a1 = at(p.legs[1].ankle, 0, 0); hit('other foot', 0.05 - a0.distanceTo(a1), when);
    } });
    Object.keys(worst).forEach(w => check('arms stay out of the ' + w + ': ' + d + ' ' + name + ' (' + sex + ')', worst[w][0] < 0.025, (worst[w][0] * 100).toFixed(1) + ' cm in at ' + worst[w][1] + ' s'));
  }));
}

/* ---------- Hands on the legs (owner, 29 Dec 2026) ----------
   In every tuck and pike, tight or loose, the palms rest on the shins: 4 to 7.5 cm from the middle of the bone (they were 8 to 21 cm, out to the side). */
['female', 'male'].forEach(sex => { const p = body[sex], w = (o, x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0).applyMatrix4(o.matrixWorld), gap = ps => { p.root.position.set(0, 0, 0); p.root.quaternion.identity(); F.applyPose(p, ps); p.root.updateMatrixWorld(true);
    return Math.max(...p.arms.map(A => { const L = p.legs.find(l => l.side === A.side), a = w(L.knee), d = w(L.ankle).sub(a), q = w(A.hand, 0, -0.05, 0), t = q.clone().sub(a).dot(d) / d.lengthSq(), g = q.distanceTo(a.clone().addScaledVector(d, t)); return t < 0.03 || t > 0.8 || g < 0.04 ? 9 : g; })); };
  ['tuck', 'tuckLoose', 'tuckJump', 'pike', 'pikeLoose', 'pikeJump'].forEach(n => { const g = gap(ctx.DDViewer._poses[n]); check('hands: on the legs in a ' + n + ' (' + sex + ')', g < 0.075, (g * 100).toFixed(1) + ' cm'); });
  [['o', 0], ['o', 0.5], ['<', 0], ['<', 0.5]].forEach(([shape, tight]) => { const f = T.traTimeline([Object.assign(E(8, [0, 0], 'B', shape), { air: 1.6, tight })], sex).segs[2], g = Math.max(...[0.3, 0.4, 0.5].map(u => gap(f.at(u).pose))); check('hands: held on through a double back, ' + shape + ' ' + tight + ' (' + sex + ')', g < 0.085, (g * 100).toFixed(1) + ' cm'); });
});

/* ---------- Like a person in the air (owner, 30 Dec 2026; checked against videos of six athletes) ----------
   Legs and feet together; one arm higher than the other while a twist starts and stops, on the side the body tips towards; a rounded back in a tuck or
   pike; hips forward, back arched and knees giving as the feet leave for a backward skill. */
['female', 'male'].forEach(sex => { const p = body[sex], w = o => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), up = new THREE.Vector3(0, 1, 0), dir = o => up.clone().transformDirection(o.matrixWorld);
  const put = f => { p.root.position.set(f.x || 0, f.y, f.z || 0); p.root.quaternion.copy(f.q); F.applyPose(p, f.pose); p.root.updateMatrixWorld(true); }, legs = b => w(p.legs[0][b]).distanceTo(w(p.legs[1][b])) * 100;
  const S = { '800o': [8, [0, 0], 'B', 'o'], '800<': [8, [0, 0], 'B', '<'], '41/': [4, [1], 'F', '/'], '42/': [4, [2], 'B', '/'], '822/': [8, [2, 2], 'B', '/'], '833/': [8, [3, 3], 'B', '/'], '831<': [8, [3, 1], 'B', '<'], '811o': [8, [1, 1], 'B', 'o'], '803<': [8, [0, 3], 'F', '<'] };
  const fly = (c, more) => T.traTimeline([Object.assign(E(...S[c]), { air: 1.7 }, more || {})], sex).segs[2];
  Object.keys(S).forEach(c => { const f = fly(c), knee = [], ankle = []; for (const u of [0.2, 0.35, 0.5, 0.65, 0.8]) { put(f.at(u)); knee.push(legs('knee')); ankle.push(legs('ankle')); }
    check('legs together in the air: ' + c + ' (' + sex + ')', Math.max(...knee) < 12 && Math.max(...ankle) < 8 && Math.min(...ankle) > 5, Math.max(...knee).toFixed(1) + ' ' + Math.max(...ankle).toFixed(1) + ' cm'); put(f.at(1)); check('feet apart again to land: ' + c + ' (' + sex + ')', legs('ankle') > 14, legs('ankle').toFixed(1)); });
  put(fly('800<', { exec: { feet: 1 } }).at(0.5)); check('feet apart still shows as a fault (' + sex + ')', legs('ankle') > 22, legs('ankle').toFixed(1) + ' cm');
  // hands: how much higher (towards the head) the right one is than the left, cm
  const lift = f => { put(f); return new THREE.Vector3().subVectors(w(p.arms.find(A => A.side > 0).hand), w(p.arms.find(A => A.side < 0).hand)).dot(dir(p.chest)) * 100; };
  Object.keys(S).forEach(c => { const f = fly(c), odd = [], N = 80; for (let i = 0; i <= N; i++) odd.push(lift(f.at(i / N))); const T0 = f.dur, early = odd.filter((x, i) => i / N * T0 < 0.5), most = a => Math.max(...a.map(Math.abs));
    if (!f.at(1).tw) { check('arms match without a twist: ' + c + ' (' + sex + ')', most(odd) < 1, most(odd).toFixed(1)); return; }
    check('arms level as the feet leave and land: ' + c + ' (' + sex + ')', Math.abs(odd[0]) < 1 && Math.abs(odd[N]) < 1, odd[0].toFixed(1) + ' ' + odd[N].toFixed(1));
    check('one arm higher to start or stop a twist: ' + c + ' (' + sex + ')', most(odd) > 25 && most(odd) < 110, most(odd).toFixed(0) + ' cm');
    if (S[c][1][0]) { let k = 0; early.forEach((x, i) => { if (Math.abs(x) > Math.abs(early[k])) k = i; });               // the high arm is on the side the head goes to
      const a = f.at(Math.max(0, k - 5) / N), b = f.at((k + 5) / N), side = new THREE.Vector3(0, 0, 1).applyQuaternion(f.at(k / N).q).z, go = (up.clone().applyQuaternion(b.q).z - up.clone().applyQuaternion(a.q).z) * side;
      check('the higher arm is the one the body tips towards: ' + c + ' (' + sex + ')', go * early[k] > 0, early[k].toFixed(0) + ' cm, ' + go.toFixed(2)); } });
  const bend = f => { put(f); return dir(p.pelvis).angleTo(dir(p.chest)) * 180 / Math.PI; };
  ['800o', '800<'].forEach(c => { const b = bend(fly(c).at(0.42)); check('a rounded back in the shape: ' + c + ' (' + sex + ')', b > 32 && b < 55, b.toFixed(0) + ' degrees'); });
  const bow = c => { const f = fly(c), g = f.at(0.085 / f.dur).pose; return { arch: -g.spine * 0.6 - g.hip, knee: g.knee }; };
  ['800o', '800<', '822/', '831<'].forEach(c => { const b = bow(c); check('hips forward, back arched off the bed: ' + c + ' (' + sex + ')', b.arch > 14 && b.arch < 42 && b.knee > 20 && b.knee < 48, JSON.stringify(b)); });
  check('less in a single (' + sex + ')', bow('42/').knee < 20 && bow('42/').arch > 8, JSON.stringify(bow('42/'))); check('no arch going forward (' + sex + ')', bow('803<').arch < 5 && bow('803<').knee < 5, JSON.stringify(bow('803<')));
});

/* ---------- The body: joint lengths, skin and shape angles ---------- */
['female', 'male'].forEach(sex => {
  const p = body[sex], g = p.mesh.geometry, pos = g.attributes.position, w = g.attributes.skinWeight, idx = g.index.array, P = ctx.DDViewer._poses, v = i => new THREE.Vector3().fromBufferAttribute(pos, i);
  let bad = 0; for (let i = 0; i < pos.count; i++) { const s = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i); if (!(Math.abs(s - 1) < 1e-4) || !isFinite(v(i).length())) bad++; }
  check('every point of the skin is tied to the bones (' + sex + ')', bad === 0, bad);
  // closed: no edge belongs to one triangle only, so there are no holes
  const edges = {}; for (let i = 0; i < idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const x = idx[i + a], y = idx[i + b], k = Math.min(x, y) + '_' + Math.max(x, y); edges[k] = (edges[k] || 0) + 1; }
  const open = Object.values(edges).filter(c => c === 1).length; check('the body has no gaps (' + sex + ')', open === 0, open + ' open edges');
  // bent hard, the skin stays in one piece: no point pulled far from its neighbours
  ['tuck', 'pike', 'takeoff', 'seat', 'twist', 'straddle', 'crouch', 'lieFront', 'hands'].forEach(name => {
    p.root.position.set(0, 0, 0); p.root.quaternion.set(0, 0, 0, 1); F.applyPose(p, P[name]); p.root.updateMatrixWorld(true); p.skeleton.update();
    const q = []; for (let i = 0; i < pos.count; i++) q.push(p.mesh.boneTransform(i, v(i)));
    let far = 0; for (let i = 0; i < idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) far = Math.max(far, q[idx[i + a]].distanceTo(q[idx[i + b]]));
    check('no torn or stretched skin: ' + name + ' (' + sex + ')', far < 0.115, far.toFixed(3) + ' m');
  });
});
{ const P = ctx.DDViewer._poses, hip = (n, ok) => check('shape angle: ' + n, ok(P[n]), JSON.stringify(P[n]));   // hip angle = 180 less the bend
  ['tuck', 'tuckLoose', 'tuckJump', 'tuckJumpLoose', 'twistTuck'].forEach(n => hip(n, p => 180 - p.hip <= 135 && 180 - p.knee <= 135));
  ['pike', 'pikeLoose', 'pikeJump', 'pikeJumpLoose'].forEach(n => hip(n, p => 180 - p.hip <= 135 && 180 - p.knee > 135));
  ['straight', 'twist'].forEach(n => hip(n, p => 180 - p.hip > 135)); }
console.log(n - fail + '/' + n + ' movement tests passed');
process.exit(fail ? 1 : 0);
