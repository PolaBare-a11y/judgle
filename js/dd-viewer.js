/* ==========================================================================
   DIFFICULTY TRAINER 3D VIEWER (dd.html)
   A jointed mannequin on a trampoline, animated procedurally from each element's
   FIG data { q, tw, dir, shape, from, to }:
     - somersault: rotation about the body's side-to-side axis, q x 90°
     - twist: rotation about the body's long axis, placed in the somersault it belongs to
     - shape: hip and knee angles (tuck, pike, straight), held through the middle of the flight
   Elements chain: each one starts in the position and facing the last one landed in.
   World: Y up, trampoline long axis along X, the athlete faces +X at the start,
   the judges' camera sits at +Z so somersaults are seen side-on.
   Needs vendor/three/three.min.js (classic build, window.THREE).
   ========================================================================== */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var DEG = Math.PI / 180, G = 9.81;

  /* ---------- Small maths helpers ---------- */
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpPose(a, b, t) { var o = {}; for (var k in a) o[k] = lerp(a[k], b[k], t); return o; }
  function range(u, a, b) { return smooth((u - a) / (b - a)); }

  /* ---------- Poses (degrees). hip/sh/el: flexion forward; knee: flexion back; abd: arms out to the side;
     ankle: 0 flat foot, -80 pointed toes. ---------- */
  var P = {
    stand:    { hip: 0,   knee: 0,   sh: 6,   el: 8,   abd: 6,  ankle: 0,   spine: 0, hipAbd: 0 },
    crouch:   { hip: 38,  knee: 62,  sh: 35,  el: 15,  abd: 4,  ankle: 0,   spine: 8, hipAbd: 0 },
    takeoff:  { hip: -4,  knee: 0,   sh: 172, el: 0,   abd: 6,  ankle: -70, spine: -4, hipAbd: 0 },
    tuck:     { hip: 140, knee: 150, sh: 42,  el: 118, abd: 48, ankle: -75, spine: 26, hipAbd: 0 },
    pike:     { hip: 132, knee: 0,   sh: 68,  el: 0,   abd: 4,  ankle: -80, spine: 14, hipAbd: 0 },
    straight: { hip: -6,  knee: 0,   sh: 12,  el: 0,   abd: 28, ankle: -80, spine: -6, hipAbd: 0 },
    twist:    { hip: 0,   knee: 0,   sh: 18,  el: 125, abd: 0,  ankle: -80, spine: 0, hipAbd: 0 },
    open:     { hip: 14,  knee: 0,   sh: 150, el: 0,   abd: 22, ankle: -70, spine: 0, hipAbd: 0 },
    landFeet: { hip: 18,  knee: 12,  sh: 95,  el: 0,   abd: 10, ankle: -20, spine: 4, hipAbd: 0 },
    lieBack:  { hip: 40,  knee: 18,  sh: 30,  el: 10,  abd: 25, ankle: -40, spine: 0, hipAbd: 0 },
    lieFront: { hip: -8,  knee: 25,  sh: 115, el: 70,  abd: 35, ankle: -60, spine: -8, hipAbd: 0 },
    seat:     { hip: 88,  knee: 0,   sh: -32, el: 4,   abd: 12, ankle: -60, spine: 4, hipAbd: 0 },
    // shape jumps: up, shape at the top, out of it to land
    tuckJump: { hip: 118, knee: 135, sh: 45,  el: 40,  abd: 10, ankle: -70, spine: 10, hipAbd: 0 },
    pikeJump: { hip: 100, knee: 0,   sh: 85,  el: 0,   abd: 6,  ankle: -80, spine: 18, hipAbd: 0 },
    straddle: { hip: 95,  knee: 0,   sh: 88,  el: 0,   abd: 40, ankle: -80, spine: 16, hipAbd: 42 }
  };
  var LIE = { back: P.lieBack, front: P.lieFront, seat: P.seat };

  /* ---------- Body ---------- */
  var BODY = {
    male:   { thigh: 0.43, shin: 0.43, hipW: 0.09, shW: 0.2, torso: 0.5, upper: 0.3, fore: 0.37, headR: 0.11, limbR: 0.058, torsoR: 0.14 },
    female: { thigh: 0.41, shin: 0.41, hipW: 0.095, shW: 0.17, torso: 0.47, upper: 0.28, fore: 0.35, headR: 0.105, limbR: 0.052, torsoR: 0.125 }
  };
  var LEOTARDS = [0x7d2ae8, 0xd81b60, 0x1565c0, 0x00897b, 0xef6c00, 0x283593, 0xc62828, 0x2e7d32, 0x6a1b9a, 0x00838f, 0xad1457, 0x37474f];
  var SKINS = [0xf1c7a6, 0xe0ac86, 0xc68863, 0x9a6544, 0x6f4430, 0xf5d5bd];
  var HAIR = [0x2b1d14, 0x5a3a22, 0x8d6a3f, 0x1a1a1a, 0xc9a25e, 0x7a2e1a];

  function mat(c) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, metalness: 0.02 }); }
  function capsule(r, len, m) {
    var g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 6, 12);
    var mesh = new THREE.Mesh(g, m); mesh.castShadow = true; return mesh;
  }
  // A joint: a group at the joint, with the limb hanging down (-Y) from it.
  function limb(len, r, m) {
    var j = new THREE.Group(), c = capsule(r, len + r, m);
    c.position.y = -len / 2; j.add(c); j.userData.len = len; return j;
  }

  function buildAthlete(look) {
    var B = BODY[look.sex] || BODY.female;
    var skin = mat(look.skin), suit = mat(look.leotard), dark = mat(0x15151c);
    var front = mat(look.easy ? 0xfff3a0 : look.leotard), back = mat(look.easy ? 0x101018 : look.leotard);
    var bottoms = look.sex === 'male' ? mat(0x1b1f2a) : suit;
    var root = new THREE.Group(), pelvis = new THREE.Group(), spine = new THREE.Group();
    root.add(pelvis); pelvis.position.y = -0.07;
    pelvis.add(spine);
    // hips block
    var hips = capsule(B.torsoR * 0.95, B.hipW * 2 + 0.16, bottoms); hips.rotation.x = Math.PI / 2; pelvis.add(hips);
    // torso, with a front panel and a back panel (the easy-mode twist aid)
    var torso = capsule(B.torsoR, B.torso, suit); torso.position.y = B.torso / 2; spine.add(torso);
    var panelF = new THREE.Mesh(new THREE.BoxGeometry(0.02, B.torso * 0.62, B.shW * 1.05), front);
    panelF.position.set(B.torsoR * 0.93, B.torso * 0.55, 0); spine.add(panelF);
    var panelB = new THREE.Mesh(new THREE.BoxGeometry(0.02, B.torso * 0.62, B.shW * 1.05), back);
    panelB.position.set(-B.torsoR * 0.93, B.torso * 0.55, 0); spine.add(panelB);
    var shoulders = capsule(0.07, B.shW * 2 + 0.08, suit); shoulders.rotation.x = Math.PI / 2; shoulders.position.y = B.torso - 0.06; spine.add(shoulders);
    // head with a nose so the facing is readable; bun for female figures
    var neck = new THREE.Group(); neck.position.y = B.torso - 0.04; spine.add(neck);
    var neckM = capsule(0.045, 0.14, skin); neckM.position.y = 0.06; neck.add(neckM);
    var head = new THREE.Mesh(new THREE.SphereGeometry(B.headR, 20, 16), skin); head.position.y = B.headR + 0.08; head.castShadow = true; neck.add(head);
    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 8), skin); nose.rotation.z = -Math.PI / 2; nose.position.set(B.headR + 0.015, B.headR + 0.07, 0); neck.add(nose);
    var hairM = mat(look.hair);
    var hair = new THREE.Mesh(new THREE.SphereGeometry(B.headR * 1.04, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM);
    hair.position.y = B.headR + 0.085; hair.rotation.z = 0.35; neck.add(hair);
    if (look.sex === 'female') {
      var bun = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), hairM); bun.position.set(-B.headR * 0.95, B.headR * 1.45 + 0.02, 0); neck.add(bun);
    }
    var parts = { root: root, spine: spine, legs: [], arms: [] };
    [-1, 1].forEach(function (side) {
      var hip = limb(B.thigh, B.limbR * 1.25, bottoms); hip.position.set(0, 0, side * B.hipW); pelvis.add(hip);
      if (look.sex === 'female') hip.children[0].material = skin;      // leotard cut: bare legs
      var thighTop = capsule(B.limbR * 1.32, 0.16, bottoms); thighTop.position.y = -0.05; hip.add(thighTop);
      var knee = limb(B.shin, B.limbR, skin); knee.position.y = -B.thigh; hip.add(knee);
      var ankle = new THREE.Group(); ankle.position.y = -B.shin; knee.add(ankle);
      var foot = capsule(0.04, 0.22, skin); foot.rotation.z = Math.PI / 2; foot.position.set(0.07, -0.02, 0); ankle.add(foot);
      parts.legs.push({ hip: hip, knee: knee, ankle: ankle, side: side });
      var sh = limb(B.upper, B.limbR * 0.95, look.sex === 'male' ? skin : suit); sh.position.set(0, B.torso - 0.06, side * (B.shW + 0.02)); spine.add(sh);
      var el = limb(B.fore, B.limbR * 0.8, skin); el.position.y = -B.upper; sh.add(el);
      parts.arms.push({ sh: sh, el: el, side: side });
    });
    parts.B = B;
    return parts;
  }

  function applyPose(parts, p) {
    parts.spine.rotation.z = -p.spine * DEG * 0.5;           // a little forward curl in tuck/pike
    parts.legs.forEach(function (L) {
      L.hip.rotation.set(-L.side * p.hipAbd * DEG, 0, p.hip * DEG);
      L.knee.rotation.set(0, 0, -p.knee * DEG);
      L.ankle.rotation.set(0, 0, p.ankle * DEG);
    });
    parts.arms.forEach(function (A) {
      A.sh.rotation.set(-A.side * p.abd * DEG, 0, p.sh * DEG);
      A.el.rotation.set(0, 0, p.el * DEG);
    });
  }
  // Height of the hip-centre root above the feet for a pose (keeps the feet on the bed while crouching).
  function standHeight(parts, p) {
    var B = parts.B;
    return 0.07 + B.thigh * Math.cos(p.hip * DEG) + B.shin * Math.cos((p.hip - p.knee) * DEG) + 0.045;
  }

  /* ---------- Trampoline ---------- */
  function buildTrampoline(scene) {
    var g = new THREE.Group();
    var bed = new THREE.Mesh(new THREE.BoxGeometry(4.28, 0.01, 2.14), new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.95 }));
    bed.receiveShadow = true; g.add(bed);
    var cross = new THREE.MeshBasicMaterial({ color: 0xd32f2f });
    var c1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.012, 0.05), cross), c2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.6), cross);
    g.add(c1); g.add(c2);
    // the bed's centre zone lines (2.15 m x 1.08 m)
    var zone = new THREE.MeshBasicMaterial({ color: 0x9e9e9e });
    [0.54, -0.54].forEach(function (z) { var l = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.011, 0.03), zone); l.position.set(0, 0, z); g.add(l); });
    [1.075, -1.075].forEach(function (x) { var l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.011, 1.08), zone); l.position.set(x, 0, 0); g.add(l); });
    // frame pads
    var pad = new THREE.MeshStandardMaterial({ color: 0x1f5fbf, roughness: 0.7 });
    [1.27, -1.27].forEach(function (z) { var m = new THREE.Mesh(new THREE.BoxGeometry(5.05, 0.08, 0.38), pad); m.position.set(0, -0.02, z); m.receiveShadow = true; g.add(m); });
    [2.335, -2.335].forEach(function (x) { var m = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 2.16), pad); m.position.set(x, -0.02, 0); m.receiveShadow = true; g.add(m); });
    var steel = new THREE.MeshStandardMaterial({ color: 0x8a9099, metalness: 0.6, roughness: 0.4 });
    [[2.4, 1.4], [2.4, -1.4], [-2.4, 1.4], [-2.4, -1.4], [0, 1.4], [0, -1.4]].forEach(function (p) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 8), steel); leg.position.set(p[0], -0.6, p[1]); g.add(leg);
    });
    scene.add(g);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x17181d, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1.16; floor.receiveShadow = true; scene.add(floor);
    var grid = new THREE.GridHelper(40, 40, 0x2c2f38, 0x272a32); grid.position.y = -1.155; scene.add(grid);
  }

  /* ---------- Orientation ---------- */
  var AX_Y = new THREE.Vector3(0, 1, 0), AX_Z = new THREE.Vector3(0, 0, 1);
  function orient(yaw, theta, psi) {
    var q = new THREE.Quaternion().setFromAxisAngle(AX_Y, yaw * DEG);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(AX_Z, theta * DEG));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(AX_Y, psi * DEG));
    return q;
  }
  var POS_ANGLE = { feet: 0, back: 90, front: -90, seat: 0 };
  // After landing, find the facing (yaw) that describes the same orientation from the landing position.
  function solveYaw(qEnd, pos) {
    var best = 0, bestD = 9;
    for (var y = 0; y < 360; y += 1) {
      var d = 1 - Math.abs(orient(y, POS_ANGLE[pos], 0).dot(qEnd));
      if (d < bestD) { bestD = d; best = y; }
    }
    return best;
  }

  /* ---------- Timeline ---------- */
  function flightTime(el) { return el.q === 0 ? 1.15 : el.q < 4 ? 1.05 : el.q >= 12 ? 1.75 : 1.6; }
  var COMPACT = { o: 1.9, '<': 1.2, '/': 0.25 };

  function makeFlight(el, yaw, parts) {
    var T = flightTime(el), H = G * T * T / 8, total = el.q * 90, sgn = el.dir === 'B' ? 1 : -1;
    var halfs = el.tw.reduce(function (a, b) { return a + b; }, 0);
    var n = el.q >= 8 ? Math.floor(el.q / 4) : 1;
    var short = el.q < 4;
    var jump = el.q === 0;
    var holdA = jump ? 0.38 : short ? 0.18 : 0.2, relA = jump ? 0.56 : short ? 0.62 : 0.8, relB = jump ? 0.8 : short ? 0.82 : 0.93;
    var shapeP = jump ? ({ o: P.tuckJump, '<': P.pikeJump, '^': P.straddle }[el.shape] || P.straight)
      : el.shape === 'o' ? P.tuck : el.shape === '<' ? P.pike : P.straight;
    var twistySingle = el.q < 8 && halfs >= 2;
    if (twistySingle) shapeP = P.straight;
    var compact = twistySingle ? 0.25 : COMPACT[el.shape] || 0.3;
    var straightish = el.shape === '/' || twistySingle;
    // Tucked and piked skills twist in a straight body: multiples do the "in" twist early in the 1st
    // somersault and the "out" twist late in the last, shaped between; singles (barani tuck) shape
    // first and open to twist. el.open (0..1, default 1) is how far the athlete opens to twist:
    // real athletes range from fully straight to staying close to the shape.
    var openToTwist = !straightish && !short && halfs > 0;
    var openAmt = el.open == null ? 1 : el.open;
    function env(u) { return range(u, 0.04, holdA) * (1 - range(u, relA, relB)); }

    /* Twist windows, in each somersault's own progress (0..1). */
    var wins = [];
    el.tw.forEach(function (t, k) {
      if (!(t > 0)) return;
      var prevTw = k > 0 && el.tw[k - 1] > 0, nextTw = k < n - 1 && el.tw[k + 1] > 0, a, b, rin = 0.12, rout = 0.12;
      if (n === 1) { if (short) { a = 0.2; b = 0.8; } else if (straightish) { a = 0.06; b = 0.9; } else { a = 0.42; b = 0.9; } }
      else if (straightish) {
        a = prevTw ? 0 : (k === 0 ? 0.05 : 0.12); b = nextTw ? 1 : (k === n - 1 ? 0.92 : 0.88);
        if (prevTw) rin = 0; if (nextTw) rout = 0;
      } else if (k === 0) { a = 0.02; b = 0.45; }
      else if (k === n - 1) { a = 0.5; b = 0.95; }
      else { a = 0.28; b = 0.72; }
      wins.push({ k: k, t: t, a: a, b: b, rin: rin, rout: rout });
    });
    function trap(w, local, pad) {                            // 0..1 inside a window, ramped at the ends
      var rin = w.rin ? w.rin + pad : 0, rout = w.rout ? w.rout + pad : 0;
      if (local < w.a - pad || local > w.b + pad) return 0;
      var up = rin ? clamp01((local - (w.a - pad)) / rin) : 1, down = rout ? clamp01(((w.b + pad) - local) / rout) : 1;
      return Math.min(up, down);
    }
    // Twist angle against somersault progress r: a steady rate inside each window, so twisting flows.
    var NS = 400, psi = [0], areas = wins.map(function (w) {
      var s = 0; for (var i = 0; i < NS; i++) { var r = (i + 0.5) / NS, k = Math.min(n - 1, Math.floor(r * n)); if (k === w.k) s += trap(w, r * n - k, 0); } return s;
    });
    for (var i = 0; i < NS; i++) {
      var r = (i + 0.5) / NS, k = Math.min(n - 1, Math.floor(r * n)), d = 0;
      wins.forEach(function (w, j) { if (w.k === k && areas[j]) d += w.t * trap(w, r * n - k, 0) / areas[j]; });
      psi.push(psi[i] + 180 * d);
    }
    function twistAt(r) { var x = clamp01(r) * NS, k = Math.min(NS - 1, Math.floor(x)); return lerp(psi[k], psi[k + 1], x - k); }
    // How open-and-twisting the body is at r (0..1), with a little lead and lag for the shape change.
    function twisting(r) {
      var k = Math.min(n - 1, Math.floor(clamp01(r) * n)), local = clamp01(r) * n - k, g = 0;
      wins.forEach(function (w) { if (w.k === k) g = Math.max(g, trap(w, local, 0.06)); });
      return smooth(g);
    }

    // Somersault progress: faster while the body is compact (a second pass uses the opened-up shape).
    var N = 200, cum, rot;
    function buildRot(openAt) {
      var c = [0];
      for (var i = 1; i <= N; i++) { var u = (i - 0.5) / N, e = env(u) * (openAt ? 1 - openAt(u) : 1); c.push(c[i - 1] + 1 + compact * e * (short ? 0.4 : 1)); }
      for (i = 0; i <= N; i++) c[i] /= c[N];
      return function (u) { var x = clamp01(u) * N, k = Math.min(N - 1, Math.floor(x)); return lerp(c[k], c[k + 1], x - k); };
    }
    rot = buildRot(null);
    if (openToTwist) { var first = rot; rot = buildRot(function (u) { return openAmt * twisting(first(u)); }); }
    var theta0 = POS_ANGLE[el.from], h0 = el.from === 'feet' ? standHeight(parts, P.takeoff) : 0.14;
    var landP = el.to === 'feet' ? P.landFeet : LIE[el.to];
    var startP = el.from === 'feet' ? P.takeoff : LIE[el.from];   // from the bed, the body opens out of the landing shape
    var h1 = el.to === 'feet' ? standHeight(parts, landP) : 0.14;
    var qEnd = orient(yaw, theta0 + sgn * total, 180 * halfs);
    return {
      kind: 'flight', dur: T, el: el, endYaw: solveYaw(qEnd, el.to), endPose: landP, endH: h1,
      at: function (u) {
        var r = rot(u), twAng = twistAt(r), e = env(u);
        var mid = shapeP;
        if (halfs && !short && (straightish || openToTwist)) mid = lerpPose(shapeP, P.twist, twisting(r) * (straightish ? 1 : openAmt));
        var pose;
        if (u < holdA) pose = lerpPose(startP, mid, range(u, 0, holdA));
        else if (u < relA) pose = mid;
        else if (u < relB) pose = lerpPose(mid, P.open, range(u, relA, relB));
        else pose = lerpPose(P.open, landP, range(u, relB, 1));
        return {
          y: lerp(h0, h1, u) + 4 * H * u * (1 - u),
          q: orient(yaw, theta0 + sgn * total * r, twAng),
          pose: pose, shapeAmount: e
        };
      }
    };
  }

  function makeContact(fromPose, pos, yaw, toFeetTakeoff, parts, dur, settle) {
    var theta = POS_ANGLE[pos], q = orient(yaw, theta, 0), lying = pos !== 'feet';
    return {
      kind: 'contact', dur: dur, pos: pos,
      at: function (s) {
        var pose;
        if (settle) pose = s < 0.45 ? lerpPose(fromPose, P.crouch, range(s, 0, 0.45)) : lerpPose(P.crouch, P.stand, range(s, 0.45, 1));
        else if (lying) pose = lerpPose(fromPose, LIE[pos], range(s, 0, 0.5));
        else pose = s < 0.5 ? lerpPose(fromPose, P.crouch, range(s, 0, 0.5)) : lerpPose(P.crouch, P.takeoff, range(s, 0.5, 1));
        var dip = (lying ? 0.12 : 0.28) * Math.sin(Math.PI * clamp01(settle ? s / 0.6 : s));
        var y = lying ? 0.14 - dip : standHeight(parts, pose) - dip;
        return { y: y, q: q, pose: pose, shapeAmount: 0 };
      }
    };
  }

  function buildTimeline(elements, parts) {
    var segs = [], t = 0, yaw = 0, pose = P.stand, skills = [];
    function push(s) { s.t0 = t; t += s.dur; s.t1 = t; segs.push(s); return s; }
    push(makeContact(P.stand, 'feet', 0, false, parts, 0.5, true)).at = (function () {
      var q = orient(0, 0, 0); return function () { return { y: standHeight(parts, P.stand), q: q, pose: P.stand, shapeAmount: 0 }; };
    })();
    elements.forEach(function (el, i) {
      var c = push(makeContact(pose, el.from, yaw, true, parts, el.from === 'feet' ? 0.55 : 0.4, false));
      var f = push(makeFlight(el, yaw, parts));
      skills.push({ start: c.t0, end: f.t1, el: el });
      yaw = f.endYaw; pose = f.endPose;
    });
    var last = elements.length ? elements[elements.length - 1].to : 'feet';
    if (last === 'feet') push(makeContact(pose, 'feet', yaw, false, parts, 1.0, true));
    else push(makeContact(pose, last, yaw, false, parts, 0.8, false));
    return { segs: segs, total: t, skills: skills };
  }

  /* ---------- Viewer ---------- */
  function hasWebGL() {
    try { var c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); }
    catch (e) { return false; }
  }

  function create(container, opts) {
    opts = opts || {};
    if (!THREE || !hasWebGL()) {
      container.innerHTML = '<p class="dd-viewer-fallback">3D needs WebGL, which this browser has turned off. The skills are still described in words below.</p>';
      return null;
    }
    var wrap = document.createElement('div'); wrap.className = 'dd-viewer';
    container.appendChild(wrap);
    var renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    wrap.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b1d24);
    scene.fog = new THREE.Fog(0x1b1d24, 18, 40);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x30333c, 0.85));
    var sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(3, 9, 5); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    var sc = sun.shadow.camera; sc.left = -4; sc.right = 4; sc.top = 4; sc.bottom = -4; sc.near = 1; sc.far = 25;
    scene.add(sun);
    buildTrampoline(scene);

    var camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 100);
    var view = { target: new THREE.Vector3(0, 1.8, 0), az: 0, el: 5, dist: 8.2, follow: true };
    var VIEWS = { judges: { az: 0, el: 5, dist: 8.2 }, end: { az: 90, el: 5, dist: 8.2 }, high: { az: 35, el: 26, dist: 9 }, close: { az: 0, el: 3, dist: 4.6 } };
    function placeCamera() {
      var a = view.az * DEG, e = view.el * DEG;
      camera.position.set(view.target.x + view.dist * Math.cos(e) * Math.sin(a), view.target.y + view.dist * Math.sin(e), view.target.z + view.dist * Math.cos(e) * Math.cos(a));
      camera.lookAt(view.target);
    }

    var look = { sex: 'female', leotard: LEOTARDS[0], skin: SKINS[0], hair: HAIR[0], easy: true };
    var parts = null, timeline = null, elements = [];
    var state = { t: 0, playing: false, speed: 0.5, stopAt: null, from: 0, skill: -1 };
    var listeners = [];

    function setAthlete(l) {
      for (var k in l) look[k] = l[k];
      if (parts) scene.remove(parts.root);
      parts = buildAthlete(look);
      scene.add(parts.root);
      if (elements.length) timeline = buildTimeline(elements, parts);
      render();
    }
    function randomLook(seed, sex) {
      var r = root.DDRules ? root.DDRules.rng(seed * 7919 + 13) : Math.random;
      return { sex: sex || (r() < 0.5 ? 'female' : 'male'), leotard: LEOTARDS[Math.floor(r() * LEOTARDS.length)],
        skin: SKINS[Math.floor(r() * SKINS.length)], hair: HAIR[Math.floor(r() * HAIR.length)] };
    }

    function frameAt(t) {
      if (!timeline) return;
      var segs = timeline.segs, s = segs[segs.length - 1];
      for (var i = 0; i < segs.length; i++) if (t < segs[i].t1) { s = segs[i]; break; }
      var f = s.at(clamp01((t - s.t0) / s.dur));
      parts.root.position.set(0, f.y, 0);
      parts.root.quaternion.copy(f.q);
      applyPose(parts, f.pose);
      if (view.follow) view.target.y = lerp(view.target.y, view.dist < 6 ? f.y : Math.max(1.2, Math.min(3.0, 0.55 * f.y + 0.9)), 0.1);
      var k = -1;
      timeline.skills.forEach(function (sk, j) { if (t >= sk.start && t < sk.end) k = j; });
      if (k !== state.skill) { state.skill = k; emit('skill', k); }
    }
    function render() { placeCamera(); renderer.render(scene, camera); }
    function emit(name, v) { listeners.forEach(function (l) { if (l.name === name) l.fn(v); }); }

    var last = 0;
    function loop(now) {
      requestAnimationFrame(loop);
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
      if (state.playing && timeline) {
        state.t += dt * state.speed;
        var end = state.stopAt != null ? state.stopAt : timeline.total;
        if (state.t >= end) { state.t = end; state.playing = false; emit('state', false); }
        frameAt(state.t); emit('time', state.t);
      } else if (timeline && view.follow) frameAt(state.t);
      if (wrap.offsetParent !== null) render();
    }

    function resize() {
      var w = wrap.clientWidth || 600, h = Math.round(Math.min(window.innerHeight * 0.55, Math.max(260, w * 0.56)));
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); render();
    }
    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(function () { resize(); }).observe(wrap);

    // Drag to orbit, wheel or pinch to zoom.
    var drag = null, pinch = null, cvs = renderer.domElement;
    cvs.style.touchAction = 'none';
    cvs.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, az: view.az, el: view.el }; cvs.setPointerCapture(e.pointerId); });
    cvs.addEventListener('pointermove', function (e) {
      if (!drag || pinch) return;
      view.az = drag.az - (e.clientX - drag.x) * 0.4;
      view.el = Math.max(-5, Math.min(80, drag.el + (e.clientY - drag.y) * 0.3));
      emit('view', 'free');
    });
    cvs.addEventListener('pointerup', function () { drag = null; });
    cvs.addEventListener('wheel', function (e) { e.preventDefault(); view.dist = Math.max(4, Math.min(22, view.dist * (1 + e.deltaY * 0.001))); }, { passive: false });
    cvs.addEventListener('touchstart', function (e) { if (e.touches.length === 2) pinch = { d: tdist(e), dist: view.dist }; }, { passive: true });
    cvs.addEventListener('touchmove', function (e) { if (pinch && e.touches.length === 2) view.dist = Math.max(4, Math.min(22, pinch.dist * pinch.d / tdist(e))); }, { passive: true });
    cvs.addEventListener('touchend', function () { pinch = null; });
    function tdist(e) { var a = e.touches[0], b = e.touches[1]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }

    var api = {
      load: function (els, lookOpts) {
        elements = els.slice();
        if (lookOpts) setAthlete(lookOpts); else if (!parts) setAthlete({});
        timeline = buildTimeline(elements, parts);
        state.t = 0; state.playing = false; state.stopAt = null; state.skill = -2;
        frameAt(0); emit('time', 0); emit('state', false); render();
      },
      play: function () {
        if (!timeline) return;
        if (state.stopAt != null && state.t >= state.stopAt - 1e-6) state.stopAt = null;
        if (state.t >= timeline.total - 1e-6) state.t = 0;
        state.playing = true; emit('state', true);
      },
      pause: function () { state.playing = false; emit('state', false); },
      toggle: function () { if (state.playing) api.pause(); else api.play(); },
      playAll: function () { state.t = 0; state.stopAt = null; api.play(); },
      playSkill: function (i) {
        var sk = timeline && timeline.skills[i]; if (!sk) return;
        state.t = sk.start; state.stopAt = Math.min(timeline.total, sk.end + 0.3); state.playing = true; emit('state', true);
      },
      seek: function (t) { state.t = Math.max(0, Math.min(timeline ? timeline.total : 0, t)); state.stopAt = null; for (var i = 0; i < 30; i++) frameAt(state.t); emit('time', state.t); render(); },
      setSpeed: function (s) { state.speed = s; },
      setView: function (name) { var v = VIEWS[name]; if (v) { view.az = v.az; view.el = v.el; view.dist = v.dist; } },
      _view: function (az, el) { view.az = az; view.el = el; },
      setEasy: function (on) { setAthlete({ easy: !!on }); frameAt(state.t); },
      setAthlete: function (l) { setAthlete(l); frameAt(state.t); },
      randomLook: randomLook,
      get total() { return timeline ? timeline.total : 0; },
      get time() { return state.t; },
      get skills() { return timeline ? timeline.skills : []; },
      on: function (name, fn) { listeners.push({ name: name, fn: fn }); },
      resize: resize
    };
    setAthlete({});
    resize();
    requestAnimationFrame(loop);
    return api;
  }

  root.DDViewer = { create: create, _poses: P };
})(this);
