/* Difficulty Trainer: the floor skills of ALP tumbling Levels 1 to 3 (rolls, handstand, cartwheel, step-in round-off, jumps).
   Each skill is a list of body positions and times, read by eye from the Level 1-3 tumbling reference videos (Dec 2026). Where the
   body goes is worked out, not typed in: the part touching the track (feet, seat, back, hands) is the lowest part and stays
   where it is while the body turns over it, so rolls roll and nothing slides. Jumps follow a free fall.
   tip: how far the body has gone over towards the end of the track (degrees: 0 upright, 180 upside down, 360 once over).
   face: 0 facing the way the pass goes, -90 facing the judges, -180 facing back. The rest are pose angles (js/dd-viewer.js), plus
   kd: one knee more bent than the other (degrees either side); give: 1 when the weight is on the shoulders and back and the arms only
   rest on the track, 0 when they hold the body up. */
(function (root) {
  'use strict';
  var DEG = Math.PI / 180, G = 9.81, STEP = 1 / 240;
  var REST = { hip: 0, knee: 0, kd: 0, scissor: 0, hipAbd: 0, sh: 6, el: 8, abd: 6, spine: 0, head: 0, give: 0, ankle: -70 };
  // Body positions used more than once
  var STAND = { hip: 0, knee: 0, kd: 0, scissor: 0, hipAbd: 0, sh: 6, el: 8, abd: 6, spine: 0, head: 0 };
  var TALL = { hip: 0, knee: 0, kd: 0, scissor: 0, hipAbd: 0, sh: 172, el: 0, abd: 8, spine: 0, head: 0 };
  var SQUAT = { hip: 118, knee: 130, kd: 0, scissor: 0, hipAbd: 0, sh: 105, el: 0, abd: 6, spine: 14, head: 0 };
  var HALF = { hip: 62, knee: 64, kd: 0, scissor: 0, hipAbd: 0, sh: 88, el: 0, abd: 6, spine: 6, head: 0 };
  var LUNGE = { hip: 20, knee: 21, kd: -19, scissor: -38, hipAbd: 0, sh: 165, el: 0, abd: 8, spine: 0, head: 0 };
  var STAR = { hip: 0, knee: 0, kd: 0, scissor: 0, hipAbd: 24, sh: 180, el: 0, abd: 88, spine: 0, head: 0 };

  // over the back and up to a squat: the end of both forward rolls. t0: when the back is flat on the track
  function rollUp(t0) {
    return [[t0, 262, { hip: 90, knee: 16, sh: 165, el: 12, abd: 10, spine: 40, head: 40, give: 1 }], [t0 + 0.12, 300, { hip: 97, knee: 48, sh: 130, el: 0, spine: 40, head: 35 }],
      [t0 + 0.22, 325, { hip: 106, knee: 88, sh: 112, spine: 36, head: 20, give: 0 }], [t0 + 0.33, 347, { hip: 114, knee: 112, sh: 104, spine: 26, head: 5 }],
      [t0 + 0.45, 372, { hip: 122, knee: 132, sh: 105, spine: 18, head: 0 }], [t0 + 0.57, 382, SQUAT]];
  }
  /* A skill: from (the position it starts in), keys [time, tip, pose, face], end (how it finishes), fly [[off, down, metres along], ...]
     tip and face count from where the skill starts. */
  var MOVES = {
    FR: { from: 'squat', end: 'squat', dur: 1.35, keys: [
      [0.18, 62, { hip: 124, knee: 108, sh: 78, spine: 24, head: 15 }], [0.32, 94, { hip: 128, knee: 84, sh: 88, el: 6, spine: 30, head: 35 }],
      [0.46, 132, { hip: 126, knee: 40, sh: 100, el: 62, abd: 14, spine: 42, head: 55 }], [0.57, 170, { hip: 110, knee: 10, sh: 128, el: 84, spine: 46, head: 58, give: 0.6 }],
      [0.67, 208, { hip: 98, knee: 5, sh: 155, el: 40, spine: 46, head: 55, give: 1 }]].concat(rollUp(0.78)) },
    HR: { from: 'lunge', end: 'squat', dur: 2.44, keys: [
      [0.2, 62, { hip: 25, scissor: -45, knee: 14, kd: -12, sh: 160 }], [0.4, 116, { hip: 50, scissor: -60, knee: 8, kd: -8, sh: 138, head: -10 }],
      [0.6, 150, { hip: 37, scissor: -47, knee: 2, kd: -2, sh: 162, abd: 6, head: -15 }], [0.8, 171, { hip: 24, scissor: -32, knee: 0, kd: 0, sh: 176 }],
      [1.02, 181, { hip: 0, scissor: 0, sh: 181, spine: -2 }], [1.32, 184, { hip: 0, sh: 181 }], [1.48, 189, { hip: 4, sh: 168, el: 34, abd: 14, spine: 14, head: 35 }],
      [1.62, 202, { hip: 14, sh: 146, el: 92, spine: 38, head: 58, give: 0.6 }], [1.75, 230, { hip: 38, sh: 160, el: 46, spine: 46, head: 55, give: 1 }]].concat(rollUp(1.87)) },
    BR: { from: 'half', end: 'half', dur: 1.75, keys: [
      [0.28, -20, SQUAT], [0.42, 6, { hip: 124, knee: 124, sh: 115, spine: 26, head: 15 }], [0.57, 42, { hip: 116, knee: 98, sh: 148, spine: 38, head: 35 }],
      [0.7, 80, { hip: 122, knee: 74, sh: 172, el: 40, abd: 12, spine: 46, head: 50, give: 1 }], [0.83, 114, { hip: 130, knee: 48, sh: 172, el: 82, spine: 48, head: 58 }],
      [0.98, 150, { hip: 130, knee: 48, sh: 168, el: 100, spine: 48, head: 58, give: 1 }], [1.11, 194, { hip: 126, knee: 46, sh: 160, el: 58, spine: 44, head: 45, give: 0 }],
      [1.23, 236, { hip: 126, knee: 46, sh: 128, el: 14, abd: 8, spine: 36, head: 20 }], [1.34, 264, { hip: 125, knee: 72, sh: 96, el: 4, spine: 26, head: 5 }],
      [1.46, 287, { hip: 126, knee: 100, sh: 88, el: 0, spine: 18 }], [1.6, 316, { hip: 112, knee: 108, sh: 92, spine: 12, head: 0 }], [1.75, 340, HALF]] },
    CW: { from: 'lunge', end: 'star', dur: 1.5, keys: [
      [0.18, 66, { hip: 30, scissor: -46, knee: 14, kd: -14, sh: 162 }, -10], [0.35, 118, { hip: 46, scissor: -58, hipAbd: 4, knee: 8, kd: -8, sh: 142 }, -34],
      [0.49, 150, { hip: 20, scissor: -30, hipAbd: 32, knee: 0, kd: 0, sh: 168, abd: 10 }, -72], [0.64, 180, { hip: 0, scissor: 0, hipAbd: 58, sh: 180, abd: 10 }, -92],
      [0.78, 208, { hip: 22, scissor: 28, hipAbd: 36, sh: 172 }, -114], [0.92, 236, { hip: 48, scissor: 56, hipAbd: 8, sh: 146, abd: 12 }, -138],
      [1.06, 268, { hip: 40, scissor: 48, hipAbd: 10, sh: 140, abd: 30 }, -134], [1.21, 312, { hip: 18, scissor: 22, hipAbd: 18, sh: 162, abd: 60 }, -114],
      [1.36, 346, { hip: 3, scissor: 4, hipAbd: 24, sh: 178, abd: 82 }, -96], [1.5, 360, STAR, -90]] },
    '(': { from: 'lunge', end: 'snap', dur: 0.86, fly: [[0.72, 0.86, 0.42]], keys: [
      [0.15, 66, { hip: 30, scissor: -46, knee: 14, kd: -14, sh: 162 }, -12], [0.29, 118, { hip: 46, scissor: -56, hipAbd: 4, knee: 8, kd: -8, sh: 142 }, -40],
      [0.4, 148, { hip: 20, scissor: -30, hipAbd: 26, knee: 0, kd: 0, sh: 168, abd: 8 }, -88], [0.51, 176, { hip: 2, scissor: -4, hipAbd: 12, sh: 180, abd: 8 }, -142],
      [0.61, 206, { hip: 14, scissor: 0, hipAbd: 2, sh: 178, abd: 6 }, -176], [0.72, 240, { hip: 48, knee: 4, sh: 166, spine: 6 }, -180],
      [0.86, 316, { hip: 40, knee: 14, sh: 112, el: 6, spine: 14, head: 10 }, -180]] },
    F: { from: 'snap', end: 'snap', dur: 0.84, fly: [[0.3, 0.39, 0.4], [0.7, 0.84, 0.42]], keys: [
      [0.1, 0, { hip: 58, knee: 70, sh: 112, el: 6, spine: 8, head: 4 }], [0.19, 18, { hip: 36, knee: 60, sh: 158, el: 2, spine: -4, head: -8 }],
      [0.3, 72, { hip: -10, knee: 40, sh: 180, el: 0, spine: -30, head: -28 }], [0.39, 132, { hip: -22, knee: 42, sh: 182, spine: -36, head: -28 }],
      [0.48, 164, { hip: -14, knee: 14, sh: 182, spine: -24, head: -22 }], [0.58, 190, { hip: 2, knee: 3, sh: 180, spine: -10, head: -14 }],
      [0.7, 234, { hip: 48, knee: 5, sh: 166, spine: 6, head: 0 }], [0.84, 316, { hip: 40, knee: 14, sh: 112, el: 6, spine: 14, head: 10 }]] },
    JT: { from: 'half', end: 'half', turn: 1 }, JO: { from: 'half', end: 'lunge', turn: 1 }, JS: { from: 'half', end: 'stand' }
  };
  // What a pass can start a skill in: [seconds to get there, tip, pose]. Leaning forward is tip + facing the way of the pass, - facing back.
  var READY = { squat: [0.42, 22, SQUAT], half: [0.3, 22, HALF], lunge: [0.42, 25, LUNGE], snap: [0.1, 316, null] };

  // The track of every joint angle through the pass: an easy curve through its values that never overshoots them.
  function channel(ts, vs) {
    var n = ts.length, m = [], d = [], i;
    for (i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
    for (i = 0; i < n; i++) m.push(i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    return function (t, k) {
      if (t >= ts[n - 1]) return vs[n - 1];
      var h = ts[k + 1] - ts[k], s = Math.max(0, (t - ts[k]) / h), s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * vs[k] + (s3 - 2 * s2 + s) * h * m[k] + (3 * s2 - 2 * s3) * vs[k + 1] + (s3 - s2) * h * m[k + 1];
    };
  }

  /* The whole pass as positions and times. Every skill starts where the one before finished: the time between them (standing up from a
     squat, stepping into a lunge) is in the skill it leads to. */
  function plan(elements) {
    var keys = [], fly = [], skills = [], t = 0, tip = 0, face = 0, pose = Object.assign({}, REST), state = 'stand', hold;
    function key(at, tp, p, fc) { pose = Object.assign({}, pose, p || {}); t = at; keys.push({ t: at, tip: tp, face: fc, pose: pose }); }
    function back() { return Math.abs(Math.round(face / 180)) % 2 === 1; }
    function lean(d) { return tip + (back() ? -d : d); }
    key(0, 0, STAND, 0); key(0.45, 0, TALL, 0); key(0.6, 0, TALL, 0);
    elements.forEach(function (el, n) {
      var name = el.g || el.sp, M = MOVES[name], start = n ? t : 0.3, jump = M.turn || name === 'JS', b, take, air, down, along, ff;
      if (jump) {
        // a jump: out of a squat, or straight off the feet from a round-off or flic (higher, and still travelling)
        var bound = state === 'snap', first = elements[n + 1], out = name === 'JO', D = name === 'JS' ? 1 : 0;
        if (bound) { tip = Math.round((tip - 316) / 360) * 360 + 360; key(t + 0.1, tip - 12, { hip: 26, knee: 26, sh: 130, el: 4, spine: 6, head: 0 }, face); take = t + 0.1; air = D ? 0.62 : 0.46; along = D ? 0.5 : 0.7; }
        else {
          if (state === 'squat') key(t + 0.18, lean(26), { hip: 114, knee: 124, sh: 50, spine: 12 }, face);
          else if (state !== 'half') key(t + READY.half[0], lean(22), HALF, face);
          key(t + 0.17, lean(9), { hip: 42, knee: 52, sh: 118, spine: 4 }, face); take = t + 0.12; air = D ? 0.4 : 0.36; along = 0.12;
        }
        key(take, tip, Object.assign({}, TALL, { head: -4 }), face); down = take + air; fly.push([take, down, along]);
        ff = M.turn ? face - 180 : face;
        if (out) {                                            // half turn, step out: one leg lands, the other steps through to a lunge
          key(take + air * 0.55, tip, { scissor: -8, hip: 2 }, face - 120); face = ff;
          key(down, tip + 2, { hip: 14, scissor: -24, knee: 4, kd: -4, sh: 172 }, face); key(down + 0.2, tip + 25, LUNGE, face); state = 'lunge';
        } else {
          if (M.turn) key(take + air * 0.6, tip, { hip: 0 }, face - 115);
          face = ff; key(down, lean(4), { hip: 16, knee: 20, sh: D ? 120 : 150, el: 4, head: 0 }, face);
          key(down + 0.22, lean(24), Object.assign({}, HALF, D ? { hip: 70, knee: 72 } : {}), face); state = 'half';
        }
      } else {
        b = tip;
        if (M.from !== state) {
          if (M.from === 'lunge') {
            if (state === 'star') { face = Math.round(face / 360) * 360; key(t + 0.2, tip + 6, { hip: 8, scissor: -16, hipAbd: 8, knee: 4, kd: -4, sh: 172, abd: 30 }, face - 35); }
            else if (state === 'squat') key(t + 0.3, tip + 14, { hip: 50, knee: 60, kd: -8, scissor: -16, sh: 140, spine: 4 }, face);
            else key(t + 0.2, tip + 4, { hip: 16, scissor: -22, knee: 20, kd: -18, sh: 172 }, face);
            key(t + 0.24, tip + 25, LUNGE, face);
          } else key(t + (state === 'stand' ? 0.55 : READY[M.from][0]), M.from === 'squat' && !back() ? tip + 22 : lean(22), READY[M.from][2], face);
          state = M.from;
        }
        if (M.from === 'snap') b = Math.round((tip - 316) / 360) * 360 + 360;
        var t0 = t, f0 = face;
        M.keys.forEach(function (k) { key(t0 + k[0], b + k[1], k[2], f0 + (k[3] || 0)); });
        (M.fly || []).forEach(function (f) { fly.push([t0 + f[0], t0 + f[1], f[2]]); });
        face = keys[keys.length - 1].face; state = M.end;
        tip = b + (state === 'snap' ? 316 : 360);
      }
      skills.push({ start: start, end: t, el: el });
    });
    // the finish: hold the landing, then stand up straight (arms up first, as every level pass is finished)
    var up = state === 'snap' ? Math.round((tip - 316) / 360) * 360 + 360 : tip, end = keys[keys.length - 1];
    if (state === 'star') { hold = 0.7; key(t + hold, tip, STAR, face); key(t + 0.2, tip, { hipAbd: 8, knee: 24, kd: 24, hip: 12, scissor: 12, abd: 40 }, face); key(t + 0.2, up, TALL, face); }
    else {
      if (state === 'snap') key(t + 0.25, up - 22, HALF, face);
      end = keys[keys.length - 1]; key(t + 0.45, end.tip, null, face); key(t + 0.45, up, TALL, face);
    }
    key(t + 0.4, up, STAND, face); key(t + 0.3, up, STAND, face);
    return { keys: keys, fly: fly, skills: skills, total: t };
  }

  /* The pass for the viewer. H: { THREE, B (body sizes), SPINE_MID, SPINE_K, applies to one body }, midX: where along the track its middle is. */
  function timeline(elements, H, midX) {
    var THREE = H.THREE, B = H.B, plan1 = plan(elements), keys = plan1.keys, fly = plan1.fly, T = plan1.total, ts = keys.map(function (k) { return k.t; });
    var AZ = new THREE.Vector3(0, 0, 1), AY = new THREE.Vector3(0, 1, 0), E = new THREE.Euler(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
    var tipAt = channel(ts, keys.map(function (k) { return k.tip; })), faceAt = channel(ts, keys.map(function (k) { return k.face; })), poseAt = {};
    Object.keys(REST).forEach(function (c) { poseAt[c] = channel(ts, keys.map(function (k) { return k.pose[c]; })); });
    function keyAt(t) { var k = 0; while (k < ts.length - 2 && t > ts[k + 1]) k++; return k; }
    function shape(t) {
      var k = keyAt(t);
      var p = {}; for (var c in poseAt) p[c] = poseAt[c](t, k);
      return { pose: p, q: new THREE.Quaternion().setFromAxisAngle(AZ, -tipAt(t, k) * DEG).multiply(q2.setFromAxisAngle(AY, faceAt(t, k) * DEG)) };
    }
    // The parts that can touch the track, turned the way the body is turned, measured from the hips: [x, y, z, half thickness]
    function touch(s) {
      var p = s.pose, out = [], v = new THREE.Vector3(), mid = B.torso * H.SPINE_MID, sp = -p.spine * DEG * H.SPINE_K;
      function add(x, y, z, r) { v.set(x, y, z).applyQuaternion(s.q); out.push([v.x, v.y, v.z, r]); }
      function rz(x, y) { return [x * Math.cos(sp) - y * Math.sin(sp), x * Math.sin(sp) + y * Math.cos(sp)]; }
      function trunk(x, y, z, r) { var a = rz(x, y); a = rz(a[0], a[1] + mid); add(a[0], a[1] - 0.07, z, r); }        // a point on the upper back
      var a = rz(-0.01, mid * 0.6);
      add(-0.035, -0.085, 0, 0.1); add(a[0], a[1] - 0.07, 0, 0.095);
      trunk(0, 0.03, 0, 0.095); trunk(-0.015, B.torso - 0.1 - mid, 0, 0.09);
      [-1, 1].forEach(function (side) {
        q1.setFromEuler(E.set(-side * p.hipAbd * DEG, 0, (p.hip + side * p.scissor) * DEG));
        var kn = Math.max(0, p.knee + side * p.kd), w = new THREE.Vector3(0, -B.thigh, 0).applyQuaternion(q1);
        add(w.x, w.y - 0.07, w.z + side * B.hipW, 0.05);
        w.add(new THREE.Vector3(-Math.sin(kn * DEG) * B.shin, -Math.cos(kn * DEG) * B.shin, 0).applyQuaternion(q1));
        add(w.x, w.y - 0.07, w.z + side * B.hipW, 0.045);
        q1.setFromEuler(E.set(-side * p.abd * Math.max(-1, Math.min(1, 4 * Math.cos(p.sh * DEG))) * DEG, 0, p.sh * DEG));
        var lift = H.shrug(p), hs = B.torso - 0.06 - mid + lift[0], zs = side * (B.shW - lift[1]);        // the shoulders lift with the arms overhead
        w.set(0, -B.upper, 0).applyQuaternion(q1); trunk(0, hs, zs, 0.05); s.shoulder = v.clone(); trunk(w.x, w.y + hs, w.z + zs, 0.04);
        var f = B.fore - 0.055; w.add(new THREE.Vector3(Math.sin(p.el * DEG) * f, -Math.cos(p.el * DEG) * f, 0).applyQuaternion(q1));
        trunk(w.x, w.y + hs, w.z + zs, 0.035);
      });
      return out;
    }
    var LEG = [5, 10], ARM = { 7: 1, 8: 1, 12: 1, 13: 1 }, HAND = [8, 13], N = Math.ceil(T / STEP), X = [0], Y = [], Z = [0], pts = [], give = [], i;
    for (i = 0; i <= N; i++) {
      var s0 = shape(i * STEP), all = -9, body = -9; pts.push(touch(s0)); give.push(s0.pose.give);
      pts[i].forEach(function (p, j) { all = Math.max(all, p[3] - p[1]); if (!ARM[j]) body = Math.max(body, p[3] - p[1]); });
      Y.push(all + (body - all) * give[i]);
    }
    function flight(t) { for (var j = 0; j < fly.length; j++) if (t > fly[j][0] && t < fly[j][1]) return fly[j]; return null; }
    fly.forEach(function (f) {                                 // free fall between the heights of take-off and landing
      var a = Math.round(f[0] / STEP), b = Math.round(f[1] / STEP), ya = Y[a], yb = Y[b], L = (b - a) * STEP;
      for (var j = a + 1; j < b; j++) { var u = (j - a) * STEP; Y[j] = Math.max(Y[j] + 0.002, ya + (yb - ya) * u / L + G / 2 * u * (L - u)); }
    });
    for (i = 1; i <= N; i++) {
      var f = flight((i - 0.5) * STEP), dx = 0, dz = 0, sum = 0;
      if (f) dx = f[2] / (f[1] - f[0]) * STEP;
      else {
        pts[i].forEach(function (p, j) {                       // whatever carries the body keeps its place
          var o = pts[i - 1][j], w = Math.exp(-(p[1] - p[3] + Y[i]) / 0.008) * (ARM[j] ? 1 - give[i] : 1); if (p[1] - p[3] + Y[i] < 0) w = Math.min(w, 1); sum += w; dx -= w * (p[0] - o[0]); dz -= w * (p[2] - o[2]);
        });
        dx /= sum; dz /= sum;
      }
      X.push(X[i - 1] + dx); Z.push(Z[i - 1] + dz);
    }
    function soft(a, w) { return a.map(function (v, k) { var s = 0, n = 0; for (var j = -w; j <= w; j++) { var c = w + 1 - Math.abs(j); s += c * a[Math.max(0, Math.min(N, k + j))]; n += c; } return s / n; }); }
    // Drifting off the middle line is put right in the air, never while something is on the track
    var air = 0, sofar = 0, endZ = Z[N]; for (i = 1; i <= N; i++) if (flight((i - 0.5) * STEP)) air++;
    for (i = 1; i <= N; i++) { if (flight((i - 0.5) * STEP)) sofar++; Z[i] -= air ? endZ * sofar / air : 0; }
    X = soft(X, 5); Y = soft(Y, 3); Z = soft(Z, 5);
    var midNow = (Math.min.apply(null, X) + Math.max.apply(null, X)) / 2;
    X = X.map(function (x) { return x - midNow + midX; });

    // When both hands are flat on the track in a roll, handstand or flic: [from, to] and the place they are kept (the middle of where they would drift)
    var EASE = 0.07, pins = [], run = null;
    for (i = 0; i <= N; i++) {
      var hs = pts[i][HAND[0]], side = Math.abs(Math.sin(faceAt(i * STEP, keyAt(i * STEP)) * DEG)) < 0.05 && Math.abs(hs[0] - pts[i][HAND[1]][0]) < 0.03;
      if (side && hs[1] + Y[i] < 0.045) { if (!run) run = { a: i * STEP, xs: [] }; run.b = i * STEP; run.xs.push(X[i] + hs[0]); }
      else if (run) { if (run.b - run.a > 0.05) pins.push(run); run = null; }
    }
    pins.forEach(function (h) { h.x = (Math.min.apply(null, h.xs) + Math.max.apply(null, h.xs)) / 2; });

    var ax = new THREE.Vector3(), ay = new THREE.Vector3(), inv = new THREE.Quaternion();
    function at(t) {
      t = Math.max(0, Math.min(T, t));
      var s = shape(t), k = Math.min(N - 1, Math.floor(t / STEP)), u = t / STEP - k, p = s.pose, y = Y[k] + (Y[k + 1] - Y[k]) * u, c = touch(s);
      // The hands keep their place on the track (the elbows bend to allow it), and rolling over the shoulders they rest on it, not through it.
      var pin = null; pins.forEach(function (h) { if (t > h.a - EASE && t < h.b + EASE) pin = h; });
      var hold = pin ? Math.min(1, (t - pin.a + EASE) / EASE, (pin.b + EASE - t) / EASE) : 0, under = p.give > 0 && Math.min(y + c[HAND[0]][1] - 0.035, y + c[HAND[0] - 1][1] - 0.04) < 0;
      if (hold || under) {
        hold = hold * hold * (3 - 2 * hold);
        var S = s.shoulder, wx = c[HAND[0]][0] - S.x, wy = y + c[HAND[0]][1], U = B.upper, F = B.fore - 0.055;
        if (pin) { wx += (pin.x - X[k] - (X[k + 1] - X[k]) * u - S.x - wx) * hold; wy += (0.035 - wy) * hold; }
        wy = Math.max(0.035, wy) - y - S.y;
        inv.copy(s.q).multiply(q1.setFromAxisAngle(AZ, -2 * p.spine * DEG * H.SPINE_K)).invert(); ax.set(wx, wy, 0).applyQuaternion(inv);
        var D = Math.max(0.12, Math.min(U + F - 0.001, Math.hypot(ax.x, ax.y))), to = Math.atan2(ax.x, -ax.y) / DEG; if (to < -30) to += 360;
        var sh = to - Math.acos((U * U + D * D - F * F) / (2 * U * D)) / DEG, el = 180 - Math.acos((U * U + F * F - D * D) / (2 * U * F)) / DEG, g = Math.max(hold, under ? Math.min(1, p.give * 3) : 0);
        p.sh += (sh - p.sh) * g; p.el += (el - p.el) * g; c = touch(s);
      }
      // Feet: pointed in the air; as the ankle comes down the toes rest on the track and the foot settles flat. Hands: flat under the wrist.
      [-1, 1].forEach(function (side, j) {
        q1.setFromEuler(E.set(-side * p.hipAbd * DEG, 0, (p.hip + side * p.scissor - Math.max(0, p.knee + side * p.kd)) * DEG));
        ax.set(1, 0, 0).applyQuaternion(q1).applyQuaternion(s.q); ay.set(0, 1, 0).applyQuaternion(q1).applyQuaternion(s.q);
        var room = Math.max(0, y + c[LEG[j]][1] - 0.02), R = Math.hypot(ax.y, ay.y), tilt = Math.atan2(ax.y, ay.y) / DEG + p.ankle, least = -Math.asin(Math.min(1, room / 0.17 / Math.max(R, 0.01))) / DEG;
        tilt -= 360 * Math.round(tilt / 360);
        p[side < 0 ? 'ankleN' : 'ankleP'] = room < 0.17 && tilt < least && tilt > -150 ? Math.min(42, p.ankle + least - tilt) : p.ankle;
        var low = y + c[HAND[j]][1], near = Math.max(0, Math.min(1, (0.16 - low) / 0.11));
        p[side < 0 ? 'wristN' : 'wristP'] = 80 * near * near * (3 - 2 * near) * (p.sh > 60 ? 1 : 0);
      });
      p.ankle = Math.max(p.ankleN, p.ankleP);
      return { x: X[k] + (X[k + 1] - X[k]) * u, y: y, z: Z[k] + (Z[k + 1] - Z[k]) * u, q: s.q, pose: p, shapeAmount: 0, dip: 0 };
    }
    var cuts = [0].concat(plan1.skills.slice(1).map(function (s) { return s.start; }), [T]), segs = [];
    for (i = 0; i < cuts.length - 1; i++) (function (a, b) { segs.push({ kind: 'ground', t0: a, t1: b, dur: b - a, at: function (u) { return at(a + (b - a) * u); } }); })(cuts[i], cuts[i + 1]);
    return { segs: segs, total: T, skills: plan1.skills, breaks: [], fly: fly, touch: function (t) { return touch(shape(t)); } };
  }

  root.DDGround = { timeline: timeline, plan: plan, MOVES: MOVES };
})(typeof window !== 'undefined' ? window : globalThis);
