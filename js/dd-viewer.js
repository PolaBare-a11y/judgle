/* ==========================================================================
   DIFFICULTY TRAINER 3D VIEWER (dd.html)
   A jointed mannequin on a trampoline, animated procedurally from each element's
   WGYM data { q, tw, dir, shape, from, to }:
     - somersault: rotation about the body's side-to-side axis, q x 90°
     - twist: rotation about the body's long axis, placed in the somersault it belongs to
     - shape: hip and knee angles (tuck, pike, straight), held through the middle of the flight
     - on trampoline the rest follows from physics: the middle of the body flies the curve, the turn speeds up and slows down
       with the shape, and a twisting body leans (solve, truePath)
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
  // Pose keys beyond the joint angles default to 0: grab (hands to the legs in tuck/pike, 0-1), asym (twisting
  // arms, one high across the chest), head (chin in +, head back -), scissor (one leg leads, degrees), prone (upper arms
  // out to the sides and forearms folded in, flat on the bed: a front drop, 0-1), in (arms held forward come in towards the
  // middle, degrees), roll (upper arms turn in, so a bent forearm lies across the chest), palm (0 palms back, 90 facing each
  // other), look (the head turns to the side), curl (fingers and wrist bend towards the palm; minus: bent back, as on the floor), toes.
  function shapeOf(loose, full, t) { var o = lerpPose(loose, full, t); o.flat = [lerp(loose.flat[0], full.flat[0], t), lerp(loose.flat[1], full.flat[1], t)]; return o; }
  function lerpPose(a, b, t) {
    var o = {}, k;
    for (k in a) if (k !== 'flat') o[k] = lerp(a[k], b[k] || 0, t);
    for (k in b) if (!(k in a) && k !== 'flat') o[k] = lerp(0, b[k], t);
    return o;
  }
  // As lerpPose, but the arms (and what the hands do) go at their own pace: ta.
  var ARM_KEYS = { sh: 1, el: 1, abd: 1, grab: 1, asym: 1, in: 1, roll: 1, palm: 1, curl: 1 };
  function lerpParts(a, b, t, ta) {
    var o = lerpPose(a, b, t); for (var k in ARM_KEYS) if (k in a || k in b) o[k] = lerp(a[k] || 0, b[k] || 0, ta);
    // Arms going in to wrap for a twist, or coming out again: the elbows bend first and straighten last, and the arms go by the side, not
    // straight down in front (real twisters, Dec 2026)
    var fold = (b.el || 0) - (a.el || 0); if (Math.abs(fold) > 60 && !(a.grab > 0.1) && !(b.grab > 0.1)) {
      o.el = lerp(a.el, b.el, fold > 0 ? 1 - Math.pow(1 - ta, 2) : ta * ta); o.in = (o.in || 0) - 34 * Math.sin(Math.PI * ta);
    }
    return o;
  }
  function range(u, a, b) { return smooth((u - a) / (b - a)); }
  function bendKnees(p, k) { return Object.assign({}, p, { knee: p.knee + 28 * k, hip: p.hip + 10 * k }); }   // bent knees 0.1-0.2
  function pikeBy(p, k) { return Object.assign({}, p, { hip: p.hip + 55 * k }); }                                // pike down after opening

  /* ---------- Poses (degrees). hip/sh/el: flexion forward; knee: flexion back; abd: arms out to the side;
     ankle: 0 flat foot, -80 pointed toes. ---------- */
  var P = {
    stand:    { hip: 0,   knee: 0,   sh: 6,   el: 8,   abd: 6,  ankle: 0,   spine: 0, hipAbd: 0 },
    crouch:   { hip: 38,  knee: 62,  sh: 35,  el: 15,  abd: 4,  ankle: 24,  spine: 8, hipAbd: 0, head: 10 },
    takeoff:  { hip: -4,  knee: 0,   sh: 172, el: 0,   abd: 6,  ankle: -70, spine: -4, hipAbd: 0, head: -8 },
    tuck:     { hip: 120, knee: 150, sh: 42,  el: 118, abd: 48, ankle: -75, spine: 74, hipAbd: 0, grab: 1, head: 25 },
    pike:     { hip: 114, knee: 0,   sh: 68,  el: 0,   abd: 4,  ankle: -80, spine: 64, hipAbd: 0, grab: 1, head: 20 },
    straight: { hip: -6,  knee: 0,   sh: 12,  el: 0,   abd: 28, ankle: -80, spine: -6, hipAbd: 0, head: 0 },
    twist:    { hip: 0,   knee: 0,   sh: 12,  el: 106, abd: 0,  ankle: -80, spine: 0, hipAbd: 0, asym: 1 },
    twistDown: { hip: 0,  knee: 0,   sh: 6,   el: 6,   abd: -4, ankle: -80, spine: 0, hipAbd: 0 },   // arms down, hands against the thighs
    open:     { hip: 14,  knee: 0,   sh: 150, el: 0,   abd: 22, ankle: -70, spine: 0, hipAbd: 0, head: -6 },
    landFeet: { hip: 18,  knee: 12,  sh: 95,  el: 0,   abd: 10, ankle: -20, spine: 4, hipAbd: 0, head: 10 },
    // From real Level 1-3 clips (tools/dd-clips): after a jump the arms come all the way down by touchdown; after a
    // somersault they hang by the sides once open, then lift for the landing; a rebound bends the knees only a little
    // while the arms swing back up (elbows bent).
    landJump:  { hip: 14, knee: 14, sh: 25,  el: 35,  abd: 8,  ankle: -30, spine: 2, hipAbd: 0, head: 4 },
    landSault: { hip: 24, knee: 9, sh: 98, el: 10,  abd: 10, ankle: -20, spine: 4, hipAbd: 0, head: 8 },
    // From elite trampoline, double mini and tumbling (STS, Dec 2026): an athlete who can see the bed meets it folded at the hips, chest well
    // forward over straight legs, arms hanging in front. Hip angles here are for a fold of 0: foldPose adds the trunk's lean.
    landFold:  { hip: 5, knee: 9, sh: 72, el: 8,  abd: 8,  ankle: -20, spine: 10, hipAbd: 0, head: 8 },
    bounce:    { hip: 22, knee: 28, sh: 22,  el: 70,  abd: 8,  ankle: 6,   spine: 6, hipAbd: 0, head: 4 },
    lieBack:  { hip: 65,  knee: 18,  sh: 80,  el: 10,  abd: 20, ankle: -40, spine: 0, hipAbd: 0 },   // legs up, arms forward (clips)
    lieFront: { hip: -4,  knee: 14,  sh: 115, el: 70,  abd: 35, ankle: -60, spine: -6, hipAbd: 0, prone: 1, head: -12 },   // forearms flat on the bed in front of the face
    // the loosest a shape still gets called that shape: open tuck, open pike, low straddle
    tuckLoose: { hip: 86, knee: 92, sh: 55,  el: 55,  abd: 30, ankle: -60, spine: 30, hipAbd: 0, grab: 0.7, head: 15 },
    pikeLoose: { hip: 91, knee: 0,  sh: 60,  el: 10,  abd: 14, ankle: -70, spine: 26, hipAbd: 0, grab: 0.6, head: 14 },
    tuckJumpLoose: { hip: 80, knee: 90, sh: 60, el: 25, abd: 12, ankle: -60, spine: 4, hipAbd: 0, grab: 0.6, head: 10 },
    pikeJumpLoose: { hip: 68, knee: 0,  sh: 75, el: 0,  abd: 8,  ankle: -70, spine: 8, hipAbd: 0, grab: 0.6, head: 12 },
    straddleLoose: { hip: 72, knee: 0,  sh: 80, el: 0,  abd: 40, ankle: -70, spine: 8, hipAbd: 8, open: 46, in: -26 },
    dropBent: { hip: 28,  knee: 50,  sh: 30,  el: 20,  abd: 30, ankle: -45, spine: 2, hipAbd: 0 },   // poor form: legs bent into a drop
    seat:     { hip: 90,  knee: 0,   sh: -50, el: 4,   abd: 12, ankle: -60, spine: 4, hipAbd: 0 },
    // shape jumps: up, shape at the top, out of it to land
    tuckJump: { hip: 112, knee: 135, sh: 45,  el: 40,  abd: 10, ankle: -70, spine: 28, hipAbd: 0, grab: 1, head: 15 },
    pikeJump: { hip: 96, knee: 0,   sh: 85,  el: 0,   abd: 6,  ankle: -80, spine: 30, hipAbd: 0, grab: 1, head: 18 },
    straddle: { hip: 95,  knee: 0,   sh: 88,  el: 0,   abd: 50, ankle: -80, spine: 16, hipAbd: 0, open: 60, in: -34 },
    // twisting in an open tuck: hips and knees about 90-100 degrees, arms pulled in across the chest
    twistTuck: { hip: 90, knee: 104, sh: 14, el: 112, abd: 0, ankle: -75, spine: 26, hipAbd: 0, asym: 0.8, head: 12 }
  };
  // Hands: relaxed and facing in by the sides, long overhead, flat on the bed or track where they take weight.
  (function () {
    var H = { stand: [65, 22], crouch: [60, 20], takeoff: [40, 0], straight: [70, 6], twist: [60, 30], twistDown: [75, 6], open: [50, 0], landFeet: [55, 8], landJump: [65, 18], landSault: [55, 8], landFold: [55, 8], bounce: [65, 20], lieBack: [60, 10],
      dropBent: [60, 20], seat: [-25, -62], straddle: [30, 0], straddleLoose: [30, 0], twistTuck: [60, 30], lieFront: [0, 0] };
    for (var k in H) { P[k].palm = H[k][0]; P[k].curl = H[k][1]; }
    P.twist.roll = 62; P.twistTuck.roll = 55; P.twist.in = 6;      // forearms across the chest
    P.twistTuckDown = Object.assign({}, P.twistTuck, { sh: 20, el: 20, abd: 14, asym: 0, roll: 0, palm: 70 });   // a half out in an open tuck
  })();
  P.lieBack.shut = P.lieFront.shut = P.seat.shut = 0.9;
  // How far the hips fold and the back bends as the legs come up, before the back has rounded over them (roundUp in makeFlight)
  P.tuck.flat = [140, 26]; P.pike.flat = [132, 14]; P.tuckLoose.flat = [92, 12]; P.pikeLoose.flat = [98, 6];
  var LIE = { back: P.lieBack, front: P.lieFront, seat: P.seat };

  /* ---------- Body (js/dd-body.js) ---------- */
  var BODY = root.DDBody.BODY;
  var LEOTARDS = [0x7d2ae8, 0xd81b60, 0x1565c0, 0x00897b, 0xef6c00, 0x283593, 0xc62828, 0x2e7d32, 0x6a1b9a, 0x00838f, 0xad1457, 0x37474f];
  var SKINS = [0xf1c7a6, 0xe0ac86, 0xc68863, 0x9a6544, 0x6f4430, 0xf5d5bd];
  var HAIR = [0x2b1d14, 0x5a3a22, 0x8d6a3f, 0x1a1a1a, 0xc9a25e, 0x7a2e1a];

  function buildAthlete(look) { return root.DDBody.build(THREE, look); }

  // The back bends at two points (lower and upper back), so arches and hollows curve.
  var SPINE_MID = root.DDBody.SPINE_MID, SPINE_K = 0.3;
  // Two-joint arm reach (shoulder, elbow) to a point in the chest's frame, relative to the shoulder: [sh, el] degrees.
  function armReach(B, dx, dy) {
    var U = B.upper, F = B.fore + 0.04, D = Math.max(Math.abs(U - F) + 0.01, Math.min(U + F - 0.005, Math.hypot(dx, dy)));
    var to = Math.atan2(dx, -dy), a = Math.acos(Math.max(-1, Math.min(1, (U * U + D * D - F * F) / (2 * U * D))));
    var e = Math.PI - Math.acos(Math.max(-1, Math.min(1, (U * U + F * F - D * D) / (2 * U * F))));
    return [(to - a) / DEG, e / DEG];
  }
  /* Tuck and pike: the arm that puts the hand on the leg (the shin in a tuck, the lower leg in a pike), CoP TRA 13.5. Shoulders are wider than shins, so
     the arm also comes in (before, the hands were 8 to 16 cm out to the side; owner, 29 Dec 2026: hands on the legs). GRIP: how far the palm sits from the
     middle of the shin (m), to the front of it in a tuck and the back in a pike (front) and to the outside (out); how far the elbows swing out (degrees);
     how far down the shin (at). In a loose shape the arms can't get that far, so the hands hold on nearer the knee.
     Gives [sh, el] degrees in the arm's own plane; GRIP_Q then turns that plane in to the leg. */
  var GRIP = { tuck: { off: 0.098, front: 0.8, out: 0.6, elbow: 27, at: 0.45, palm: 110, curl: 75 }, pike: { off: 0.068, front: -0.55, out: 0.85, elbow: 24, at: 0.6, palm: 125, curl: 75 } };
  var GRIP_Q = new THREE.Quaternion(), GRIP_E = new THREE.Quaternion(), GRIP_A = new THREE.Vector3(), GRIP_B = new THREE.Vector3(), NO_Q = new THREE.Quaternion();
  function gripReach(B, p, side) {
    var s = p.spine * SPINE_K, g = p.knee > 60 ? GRIP.tuck : GRIP.pike, h = p.hip * DEG, kn = (p.hip - p.knee) * DEG, o = g.off * g.front, mid = B.torso * SPINE_MID, x, y, z, flat, L;
    for (var f = g.at; ; f -= 0.06) {
      var r1 = rotZ(B.thigh * Math.sin(h) + f * B.shin * Math.sin(kn) + o * Math.cos(kn), -B.thigh * Math.cos(h) - f * B.shin * Math.cos(kn) + o * Math.sin(kn), s), r2 = rotZ(r1[0], r1[1] - mid, s);
      x = r2[0]; y = r2[1] - (B.torso - 0.06 - mid); z = side * (lerp(B.hipW, lerp(TOGETHER.knee, TOGETHER.ankle, f), shutBy(p)) + g.off * g.out + Math.sin(((p.hipAbd || 0) + (p.apart || 0)) * DEG) * (B.thigh + f * B.shin) - B.shW - 0.02);
      flat = Math.hypot(x, y); L = Math.hypot(flat, z); if (L < B.upper + B.fore + 0.02 || f < 0.1) break;
    }
    var r = armReach(B, x / flat * L, y / flat * L); GRIP_A.set(x / flat, y / flat, 0); GRIP_B.set(x / L, y / L, z / L); GRIP_Q.setFromUnitVectors(GRIP_A, GRIP_B);
    var over = -GRIP_A.x * Math.cos(r[0] * DEG) - GRIP_A.y * Math.sin(r[0] * DEG);             // which side of the reach the elbow is on
    GRIP_Q.premultiply(GRIP_E.setFromAxisAngle(GRIP_B, side * g.elbow * (over < 0 ? -1 : 1) * DEG)); return r;
  }
  function holding(p) { return smooth((p.grab || 0) / 0.6); }     // 0 to 1: how much the hands are on the legs (a loose shape, grab 0.6 to 0.7, still holds on)
  /* Legs together (owner, 30 Dec 2026; CoP: legs and feet together): the hips are wider than the feet, so legs hanging straight down were 18 cm apart at the ankles.
     pose.shut (0 to 1, airborne() below) brings the knees, then the ankles, in to these distances from the middle (m). A straddle and a split undo it, and so does pose.apart: feet apart
     as a fault, in degrees for each leg (it opens the legs however far the hips are bent; before, in a pike it brought the feet closer together). */
  var TOGETHER = { knee: 0.054, ankle: 0.034 };
  function shutBy(p) { return (p.shut || 0) * clamp01(1 - ((p.hipAbd || 0) + (p.apart || 0)) / 4) * clamp01(1 - (p.open || 0) / 12) * clamp01(1 - Math.abs(p.scissor || 0) / 12); }
  // How far off the bed the athlete is in time, 0 to 1: the legs close as the feet leave and open again to land. t: seconds into the flight, T: the whole flight.
  // (a, b: how closed they are at take-off and landing: apart on the feet, nearly together sitting or lying)
  function airborne(t, T, a, b) { var e = Math.min(0.17, 0.3 * T); return lerp(a || 0, 1, range(t, 0, e)) * lerp(1, b || 0, range(t, T - e, T)); }
  // With the arms overhead the shoulders lift towards the ears and come in a little (m): [up, in].
  function shrug(p, grab) { var k = smooth((p.sh - 75) / 95) * (1 - (grab || 0)); return [0.045 * k, 0.018 * k]; }
  var LEG_Q = new THREE.Quaternion(), LEG_R = new THREE.Quaternion();
  function applyPose(parts, p) {
    var B = parts.B, s = -p.spine * DEG * SPINE_K, scis = p.scissor || 0;
    parts.spine.rotation.z = s; parts.chest.rotation.z = s;
    var BD = root.DDBody, nod = -(p.head || 0) * DEG;
    var look = (p.look || 0) * DEG;
    parts.neck.rotation.set(0, look, nod); parts.neckHalf.rotation.set(0, look / 2, nod / 2);
    parts.legs.forEach(function (L) {
      var rx = -L.side * p.hipAbd * DEG, rz = (p.hip + L.side * scis) * DEG;
      var ry = -L.side * (p.open || 0) * DEG;                       // a straddle: the raised legs open round the body's upright axis
      L.hip.rotation.set(rx, ry, rz); BD.partWay(L, BD.HIP, L.hipPart, rx, rz, ry);
      var shut = shutBy(p), wide = (p.apart || 0) * DEG, in1 = L.side * (shut * Math.asin((B.hipW - TOGETHER.knee) / B.thigh) - wide), in2 = L.side * (shut * Math.asin((TOGETHER.knee - TOGETHER.ankle) / B.shin) - wide);
      if (shut || wide) { L.hip.quaternion.multiply(LEG_Q.setFromAxisAngle(AX_X, in1)); L.hipPart.forEach(function (o, i) { o.quaternion.multiply(LEG_Q.setFromAxisAngle(AX_X, in1 * BD.HIP[i])); }); }
      var kn = p.kd ? Math.max(0, p.knee + L.side * p.kd) : p.knee, an = p.ankleP == null ? p.ankle : L.side > 0 ? p.ankleP : p.ankleN;   // each leg on its own (js/dd-ground.js)
      L.knee.rotation.set(0, 0, -kn * DEG); BD.partWay(L, BD.KNEE, L.knPart, 0, -kn * DEG);
      if (shut || wide) [L.knee].concat(L.knPart).forEach(function (o, i) {        // the thigh leans in; the shin, however bent the knee, leans in by its own amount
        var f = i ? BD.KNEE[i - 1] : 1; o.quaternion.setFromAxisAngle(AX_X, -in1 * f).multiply(LEG_Q.setFromAxisAngle(AX_W, -kn * f * DEG)).multiply(LEG_R.setFromAxisAngle(AX_X, in2 * f));
      });
      L.ankle.rotation.set(0, 0, an * DEG);
      L.toes.rotation.set(0, 0, -(p.toes != null ? p.toes : 26 * clamp01((-an - 25) / 50)) * DEG);   // the toes curl as the foot points
    });
    var grab = holding(p);
    var both = p;
    parts.arms.forEach(function (A) {
      if (both.arms) { p = both.arms[A.side > 0 ? 0 : 1]; grab = holding(p); }       // each arm on its own while a twist starts or stops (armsToTwist)
      var asym = p.asym || 0, sh = p.sh, el = p.el, abd = p.abd, rise = shrug(p, grab), sy = B.torso * (1 - SPINE_MID) - 0.06 + rise[0], sz = A.side * (B.shW + 0.02 - rise[1]);
      A.sh.position.y = sy; A.sh.position.z = sz; A.shPart.forEach(function (o) { o.position.y = sy; o.position.z = sz; });
      var reach = grab > 0.01 ? gripReach(B, p, A.side) : null;
      if (reach) { sh = lerp(sh, reach[0], grab); el = lerp(el, reach[1], grab); abd = lerp(abd, 0, grab) + 32 * Math.sin(Math.PI * grab); }
      // twisting: one arm wraps high across the chest, the other lower and tighter
      if (asym) {
        var wrap = asym * clamp01((el - 35) / 40);                  // only once the arms are folded in
        if (A.side > 0) { sh += 27 * wrap; abd -= 6 * wrap; el -= 2 * wrap; } else { sh -= 6 * wrap; abd -= 4 * wrap; el -= 6 * wrap; }
      }
      // abd always takes the hands outwards: an arm above the shoulder has to tilt the other way (or the hands cross overhead)
      var ax = -A.side * abd * Math.max(-1, Math.min(1, 4 * Math.cos(sh * DEG))) * DEG;
      var ay = A.side * lerp(p.in || 0, 0, grab) * DEG;
      A.sh.rotation.set(ax, ay, sh * DEG); BD.partWay(A, BD.SH, A.shPart, ax, sh * DEG, ay);
      if (reach) {                                                  // and in to the leg
        A.sh.quaternion.premultiply(ROLL_Q.copy(NO_Q).slerp(GRIP_Q, grab));
        A.shPart.forEach(function (o, i) { o.quaternion.premultiply(ROLL_Q.copy(NO_Q).slerp(GRIP_Q, grab * BD.SH[i])); });
      }
      if (p.roll) {                                                 // the upper arm turns in about its own length (the higher arm a little less)
        var turnIn = A.side * p.roll * (A.side > 0 ? 0.8 : 1) * DEG;
        A.sh.quaternion.multiply(ROLL_Q.setFromAxisAngle(AX_Y, turnIn));
        A.shPart.forEach(function (o, i) { o.quaternion.multiply(ROLL_Q.setFromAxisAngle(AX_Y, turnIn * BD.SH[i])); });
      }
      A.el.rotation.set(0, 0, el * DEG); BD.partWay(A, BD.ELBOW, A.elPart, 0, el * DEG);
      var hold = p.knee > 60 ? GRIP.tuck : GRIP.pike, curl = lerp(p.curl || 0, hold.curl, grab), palm = lerp(p.palm || 0, hold.palm, grab);
      A.hand.rotation.set(0, -A.side * palm * DEG, -curl * 0.35 * DEG, 'YZX'); A.fingers.rotation.set(0, 0, -curl * 0.65 * DEG);
      if (p.wristP) A.hand.rotation.z = (A.side > 0 ? p.wristP : p.wristN) * DEG;   // the palm flat on the track (js/dd-ground.js)
      if (p.prone) {
        A.sh.quaternion.slerp(PRONE_Q.setFromAxisAngle(AX_X, -A.side * 100 * DEG), p.prone);
        A.el.quaternion.slerp(PRONE_Q.setFromAxisAngle(AX_X, -A.side * 115 * DEG), p.prone);
        A.shPart.forEach(function (o, i) { o.quaternion.identity().slerp(A.sh.quaternion, BD.SH[i]); });
        A.elPart.forEach(function (o, i) { o.quaternion.identity().slerp(A.el.quaternion, BD.ELBOW[i]); });
      }
    });
  }
  /* Where the weight is (owner, 29 Dec 2026: more like a real body in the air). Nine parts, seen from the side in the body's own frame
     (x forward, y up from the hips): m share of the body's weight (de Leva 1996), x and y, a which way the part points (degrees), k how
     spread out it is (metres). */
  var WEIGHT = { m: [0.19, 0.236, 0.067, 0.051, 0.0276, 0.0112, 0.2956, 0.0962, 0.0254], k: [0.1, 0.115, 0.08, 0.08, 0.075, 0.03, 0.12, 0.11, 0.05] };
  function weigh(B, p) {
    var a1 = -p.spine * SPINE_K, a2 = 2 * a1, m1 = B.torso * SPINE_MID, m2 = B.torso - m1, x = [], y = [], a = [], abd = lerp(p.abd, 0, holding(p));
    function put(px, py, deg) { x.push(px); y.push(py); a.push(deg); }
    function up(d) { return [-Math.sin(d * DEG), Math.cos(d * DEG)]; }
    function turnedIn(d, on) { GRIP_A.set(Math.sin(d * DEG), -Math.cos(d * DEG), 0).applyQuaternion(ROLL_Q); return rotZ(GRIP_A.x, GRIP_A.y, on); }   // an arm turned in to the leg, seen from the side
    var u1 = up(a1), u2 = up(a2), hd = a2 - (p.head || 0), u3 = up(hd), cx = u1[0] * m1, cy = -0.07 + u1[1] * m1, nx = cx + u2[0] * m2, ny = cy + u2[1] * m2;
    put(u1[0] * m1 * 0.45, -0.07 + u1[1] * m1 * 0.45, a1); put(cx + u2[0] * m2 * 0.45, cy + u2[1] * m2 * 0.45, a2); put(nx + u3[0] * 0.15, ny + u3[1] * 0.15, hd);
    function arm(p) {                                             // [x, y, angle] of the upper arm, forearm and hand
      var grab = holding(p), sh = p.sh, el = p.el, grip = null, side = Math.cos(lerp(p.abd, 0, grab) * DEG) * (1 - (1 - Math.cos((p.in || 0) * DEG)) * Math.abs(Math.sin(p.sh * DEG)));
      if (grab > 0.01) { grip = gripReach(B, p, 1); sh = lerp(sh, grip[0], grab); el = lerp(el, grip[1], grab); }
      var d1 = up(sh + a2 + 180), d2 = up(sh + el + a2 + 180), low = 0.06 - shrug(p, grab)[0];
      if (grip) { ROLL_Q.copy(NO_Q).slerp(GRIP_Q, grab); d1 = turnedIn(sh, a2); d2 = turnedIn(sh + el, a2); }
      var sx = nx - u2[0] * low, sy = ny - u2[1] * low, ex = sx + d1[0] * B.upper * side, ey = sy + d1[1] * B.upper * side;
      return [sx + d1[0] * B.upper * 0.57 * side, sy + d1[1] * B.upper * 0.57 * side, sh + a2, ex + d2[0] * B.fore * 0.38 * side, ey + d2[1] * B.fore * 0.38 * side, sh + el + a2, ex + d2[0] * B.fore * side, ey + d2[1] * B.fore * side, sh + el + a2];
    }
    var A1 = arm(p.arms ? p.arms[0] : p), A2 = p.arms ? arm(p.arms[1]) : A1; for (var j = 0; j < 9; j += 3) put((A1[j] + A2[j]) / 2, (A1[j + 1] + A2[j + 1]) / 2, (A1[j + 2] + A2[j + 2]) / 2);
    var spread = Math.cos((p.open || 0) * DEG), t = up(p.hip + 180), s = up(p.hip - p.knee + 180), kx = t[0] * B.thigh * spread, ky = -0.07 + t[1] * B.thigh;
    put(kx * 0.38, -0.07 + (ky + 0.07) * 0.38, p.hip); put(kx + s[0] * B.shin * 0.44 * spread, ky + s[1] * B.shin * 0.44, p.hip - p.knee); put(kx + s[0] * (B.shin + 0.04) * spread, ky + s[1] * (B.shin + 0.04), p.hip - p.knee);
    var M = WEIGHT.m, mx = 0, my = 0, I = 0, thin = 0.0086, i;
    for (i = 0; i < 9; i++) { mx += M[i] * x[i]; my += M[i] * y[i]; }
    for (i = 0; i < 9; i++) { x[i] -= mx; y[i] -= my; I += M[i] * (x[i] * x[i] + y[i] * y[i] + WEIGHT.k[i] * WEIGHT.k[i]); thin += M[i] * x[i] * x[i]; }
    // I: how hard it is to somersault, thin: how hard it is to twist (both for each kilogram); the parts are now measured from the middle (mx, my)
    return { mx: mx, my: my, x: x, y: y, a: a, I: I, thin: thin + 0.09 * Math.pow(B.shW + 0.02 + 0.2 * Math.sin(Math.abs(abd) * DEG), 2) };
  }
  // The middle of the weight, from the hips, for a figure as posed and turned.
  // How much the arms and legs turn on their own (c: now; a, b: just before and after, gap seconds apart), as angular momentum.
  function limbTurn(a, b, c, gap) {
    var h = 0; for (var k = 0; k < 9; k++) h += WEIGHT.m[k] * (c.x[k] * (b.y[k] - a.y[k]) - c.y[k] * (b.x[k] - a.x[k]) + WEIGHT.k[k] * WEIGHT.k[k] * (b.a[k] - a.a[k]) * DEG) / gap; return h;
  }
  function middleOf(B, f) { var w = weigh(B, f.pose); return new THREE.Vector3(w.mx, w.my, 0).applyQuaternion(f.q); }
  var AX_X = new THREE.Vector3(1, 0, 0), PRONE_Q = new THREE.Quaternion(), ROLL_Q = new THREE.Quaternion(), AX_Y = new THREE.Vector3(0, 1, 0);
  // How high the ankle sits over the bed: flat on the sole, or higher when the toes point (up on the ball of the foot).
  var FOOT = { len: 0.17, sole: 0.045, toe: 0.02 };
  function ankleHeight(p) { return Math.max(FOOT.sole, FOOT.toe - FOOT.len * Math.sin((p.hip - p.knee + p.ankle) * DEG)); }
  // Height of the hip-centre root above the feet for a pose (keeps the feet on the bed while crouching).
  function standHeight(parts, p) {
    var B = parts.B;
    return 0.07 + B.thigh * Math.cos(p.hip * DEG) + B.shin * Math.cos((p.hip - p.knee) * DEG) + ankleHeight(p);
  }

  // How far the feet are in front of the hips for a pose, as a step along x and z for a facing (yaw).
  function footStep(parts, p, yaw) {
    var d = parts.B.thigh * Math.sin(p.hip * DEG) + parts.B.shin * Math.sin((p.hip - p.knee) * DEG);
    return { x: d * Math.cos(yaw * DEG), z: -d * Math.sin(yaw * DEG) };
  }

  /* ---------- Trampoline ---------- */
  var BED = { hx: 2.14, hz: 1.07 }, PAD = 0x1d55a8;               // PAD: the blue of the pads and mats
  var RUN = { w: 1.2, red: 0x8e2b2b };                            // the run-up: the same narrow red strip on double mini and tumbling
  function bedTexture() {
    var c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
    var x = c.getContext('2d'), sx = 1024 / 4.28, sz = 512 / 2.14; x.scale(2, 2);
    x.fillStyle = '#cfd1d0'; x.fillRect(0, 0, 1024, 512);       // off-white, so skin and white shorts show against it
    // Red markings (WGYM Apparatus Norms TRA 1): area A 215 x 108 cm, area B 108 x 108 cm in its middle,
    // a 70 cm centre cross; lines about 2 cm wide.
    x.strokeStyle = '#d32f2f'; x.lineWidth = 0.025 * sx;
    x.beginPath(); x.moveTo(512 - 0.35 * sx, 256); x.lineTo(512 + 0.35 * sx, 256); x.moveTo(512, 256 - 0.35 * sz); x.lineTo(512, 256 + 0.35 * sz); x.stroke();
    x.strokeRect(512 - 1.075 * sx, 256 - 0.54 * sz, 2.15 * sx, 1.08 * sz);
    x.beginPath(); [-0.54, 0.54].forEach(function (bx) { x.moveTo(512 + bx * sx, 256 - 0.54 * sz); x.lineTo(512 + bx * sx, 256 + 0.54 * sz); }); x.stroke();
    x.setTransform(1, 0, 0, 1, 0, 0); root.DDLook.weave(x, 2048, 1024, 8);
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
  }
  // How much of the dip each point of the bed takes: all of it under the feet, none at the frame.
  // cx, cz: where the athlete is on the bed (the deepest point).
  // span: 0 on the feet, 1 lying or sitting: the hollow is then as long as the body, so no part of it goes through the bed.
  // Under the feet the bed is flat for the length of a foot.
  var LIE_X = 1.0, LIE_Z = 0.42, FOOT_X = 0.2, FOOT_Z = 0.14;
  function bedProfile(x, z, cx, cz, span) {
    var fx = 1 - (x / BED.hx) * (x / BED.hx), fz = 1 - (z / BED.hz) * (z / BED.hz);
    if (fx <= 0 || fz <= 0) return 0;
    span = span || 0;
    var dx = Math.max(0, Math.abs(x - (cx || 0)) - lerp(FOOT_X, LIE_X, span)), dz = Math.max(0, Math.abs(z - (cz || 0)) - lerp(FOOT_Z, LIE_Z, span));
    var cxw = 1 - Math.pow((cx || 0) / BED.hx, 2), czw = 1 - Math.pow((cz || 0) / BED.hz, 2);   // shallower off-centre
    var edge = Math.sqrt(fx * fz) * (1 + 0.6 * span);              // a long hollow stays deep nearer the frame
    return Math.min(1, edge * (0.4 + 0.6 * Math.exp(-(dx * dx + dz * dz) / 0.3)) / Math.sqrt(Math.max(0.3, cxw * czw)));
  }
  /* The bed is alive (owner, Dec 2026): as it goes down its edge is pulled in from the frame, so the springs show between the bed and
     the pads, and after a take-off it springs up past level and ripples until it is still. The spot under the athlete isn't changed. */
  var RING = { amp: 0.0145, max: 0.1, hz: 4.2, hz2: 7.4, fade: 3.6 };   // metres of ripple for each m/s of take-off speed; swings a second; how fast it dies away
  // t: seconds since the feet left, left: seconds until the next landing, v: take-off speed. a: the whole bed, b: the ripple across it.
  function bedRing(t, left, v) {
    var A = Math.min(RING.max, RING.amp * v) * Math.exp(-RING.fade * t) * range(left, 0.02, 0.15);
    return { a: A * Math.sin(2 * Math.PI * RING.hz * t), b: 0.45 * A * Math.sin(2 * Math.PI * RING.hz2 * t) };
  }
  // How far a point is pulled in (x and z) and down (y) by a dip of d metres under (cx, cz). hx, hz: half the bed's length and width.
  function edgePull(x, z, cx, cz, d, hx, hz) {
    var ex = Math.min(1, Math.abs(x) / hx), ez = Math.min(1, Math.abs(z) / hz);
    var side = d * Math.pow(ez, 4) * Math.exp(-Math.pow((x - cx) / 1.1, 2)), end = d * Math.pow(ex, 8) * Math.exp(-Math.pow((z - cz) / 0.8, 2)) * Math.exp(-Math.abs(hx - Math.abs(cx)) * 0.25);
    return { x: -Math.sign(x) * 0.1 * end, z: -Math.sign(z) * 0.21 * side, y: -0.16 * side - 0.08 * end };
  }
  // A row of springs: at(i) gives [bed end, frame end] as [x, y, z] pairs. Under the pads until the bed pulls them out.
  function springRow(g, n) {
    var m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.022, 0.026), new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.32, metalness: 0.85 }), n);
    var a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(1, 0, 0), m4 = new THREE.Matrix4();
    m.frustumCulled = false; g.add(m);
    return function (at) {
      for (var i = 0; i < n; i++) {
        var e = at(i); a.fromArray(e[0]); b.fromArray(e[1]); s.x = a.distanceTo(b); b.sub(a); q.setFromUnitVectors(X, b.clone().normalize());
        m.setMatrixAt(i, m4.compose(a.addScaledVector(b, 0.5), q, s));
      }
      m.instanceMatrix.needsUpdate = true;
    };
  }
  function buildTrampoline(scene) {
    var g = new THREE.Group(), frame = new THREE.Group(), L = root.DDLook; g.add(frame);
    var geo = new THREE.PlaneGeometry(BED.hx * 2, BED.hz * 2, 48, 24); geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position, prof = new Float32Array(pos.count);
    for (var i = 0; i < pos.count; i++) prof[i] = bedProfile(pos.getX(i), pos.getZ(i));
    var bed = new THREE.Mesh(geo, root.DDOutfit.underShade(THREE, new THREE.MeshStandardMaterial({ map: bedTexture(), roughness: 0.8, side: THREE.DoubleSide })));
    bed.receiveShadow = bed.castShadow = true; g.add(bed);
    var lastDip = 0, pcx = 0, pcz = 0, psp = 0, lastA = 0, lastB = 0, rest = new Float32Array(pos.array), wave = new Float32Array(pos.count);
    // springs: 38 along each side and 20 at each end, from the edge of the bed to the frame
    var ends = [], sideN = 38, endN = 20;
    [1, -1].forEach(function (k) {
      for (var i = 0; i < sideN; i++) { var x = lerp(-BED.hx + 0.06, BED.hx - 0.06, i / (sideN - 1)); ends.push([x, k * BED.hz, x * 1.02, k * 1.4]); }
      for (i = 0; i < endN; i++) { var z = lerp(-BED.hz + 0.06, BED.hz - 0.06, i / (endN - 1)); ends.push([k * BED.hx, z, k * 2.52, z * 1.04]); }
    });
    var springs = springRow(g, ends.length);
    function setSprings(d, cx, cz) { springs(function (i) { var e = ends[i], p = edgePull(e[0], e[1], cx, cz, d, BED.hx, BED.hz); return [[e[0] + p.x, p.y - 0.005, e[1] + p.z], [e[2], -0.035, e[3]]]; }); }
    function setWave() { for (var i = 0; i < pos.count; i++) { var x = rest[i * 3], z = rest[i * 3 + 2]; wave[i] = prof[i] * Math.cos(Math.min(4.5, 3.2 * Math.hypot(x - pcx, (z - pcz) * 1.4))); } }
    setSprings(0, 0, 0); setWave();
    g.userData.setDip = function (d, cx, cz, span, ring) {         // d: metres the bed is pushed down under the athlete at (cx, cz)
      cx = cx || 0; cz = cz || 0; span = span || 0;
      if (Math.abs(cx - pcx) > 0.01 || Math.abs(cz - pcz) > 0.01 || span !== psp) {
        pcx = cx; pcz = cz; psp = span; lastDip = -1;
        for (var j = 0; j < pos.count; j++) prof[j] = bedProfile(rest[j * 3], rest[j * 3 + 2], cx, cz, span);
        setWave();
      }
      var ra = ring ? ring.a : 0, rb = ring ? ring.b : 0;
      if (Math.abs(ra) + Math.abs(rb) < 0.001) ra = rb = 0;
      if (Math.abs(d - lastDip) < 0.002 && Math.abs(ra - lastA) < 0.001 && Math.abs(rb - lastB) < 0.001 && !(ra === 0 && lastA !== 0)) return;
      if (d !== lastDip) { setSprings(d, cx, cz); frame.position.y = -0.02 * d; }      // the frame gives a little too
      lastDip = d; lastA = ra; lastB = rb;
      for (var i = 0; i < pos.count; i++) {
        var x = rest[i * 3], z = rest[i * 3 + 2], e = d > 0 ? edgePull(x, z, cx, cz, d, BED.hx, BED.hz) : null;
        pos.setXYZ(i, e ? x + e.x : x, -d * prof[i] + (e ? e.y * (1 - prof[i]) : 0) + ra * prof[i] + rb * wave[i], e ? z + e.z : z);
      }
      pos.needsUpdate = true; geo.computeVertexNormals();
    };
    // frame pads
    var pad = L.vinyl(THREE, PAD, 0.6);
    [1.27, -1.27].forEach(function (z) { var m = new THREE.Mesh(L.softBox(THREE, 5.05, 0.05, 0.38, 0.018), pad); m.position.set(0, 0.005, z); m.receiveShadow = true; frame.add(m); });
    [2.335, -2.335].forEach(function (x) { var m = new THREE.Mesh(L.softBox(THREE, 0.38, 0.05, 2.16, 0.018), pad); m.position.set(x, 0.005, 0); m.receiveShadow = true; frame.add(m); });
    // the steel frame under the pads, on folding legs (frame inside 505 x 291 cm, bed 115.5 cm high)
    var steel = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.38, metalness: 0.8 });
    [1.4, -1.4].forEach(function (z) { var r = new THREE.Mesh(new THREE.BoxGeometry(5.15, 0.1, 0.08), steel); r.position.set(0, -0.07, z); frame.add(r); });
    [2.56, -2.56].forEach(function (x) { var r = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 2.9), steel); r.position.set(x, -0.07, 0); frame.add(r); });
    [-1.7, 1.7].forEach(function (x) { [1.4, -1.4].forEach(function (z) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.12, 0.06), steel); leg.position.set(x + Math.sign(x) * 0.12, -0.72, z); leg.rotation.z = -Math.sign(x) * 0.2; g.add(leg);
    }); var foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 2.9), steel); foot.position.set(x + Math.sign(x) * 0.23, -1.13, 0); g.add(foot); });
    // end decks (TRA 1): a platform with a mat 300 cm wide and 240 cm long, wedged from 7.5 cm at the bed side to 20 cm
    var deckMat = L.vinyl(THREE, PAD), base = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.8 });
    var wedge = new THREE.Shape(); wedge.moveTo(0, 0); wedge.lineTo(0.4, 0); wedge.lineTo(0.4, 0.2); wedge.lineTo(0, 0.075); wedge.lineTo(0, 0);
    var wedgeG = new THREE.ExtrudeGeometry(wedge, { depth: 3, bevelEnabled: false }); wedgeG.translate(0, 0, -1.5);
    [1, -1].forEach(function (sgn) {
      var x0 = 2.21, top = 0.03;                                  // the mat starts over the frame pad, 6.5 cm from its inner edge
      var w = new THREE.Mesh(wedgeG, deckMat); w.scale.x = sgn; w.position.set(sgn * x0, top, 0); w.castShadow = w.receiveShadow = true; g.add(w);
      var mat = new THREE.Mesh(L.softBox(THREE, 2.0, 0.2, 3, 0.02), deckMat); mat.position.set(sgn * (x0 + 0.4 + 1.0), top + 0.1, 0); mat.receiveShadow = true; mat.castShadow = true; g.add(mat);
      var plat = new THREE.Mesh(new THREE.BoxGeometry(2.05, top + 1.16, 3), base); plat.position.set(sgn * (x0 + 0.4 + 1.0 - 0.025), (top - 1.16) / 2, 0); g.add(plat);
    });
    // safety mats on the floor along both sides: 20 cm high, 200 cm wide
    [1, -1].forEach(function (sz) { var m = new THREE.Mesh(L.softBox(THREE, 5.2, 0.2, 2.0, 0.03), deckMat); m.position.set(0, -1.06, sz * 2.5); m.receiveShadow = true; g.add(m); });
    var under = L.groundShade(THREE, 9, 3.2, 0.55); under.position.y = -1.146; g.add(under);
    scene.add(g);
    return g;
  }

  /* A coach on the far side (owner, Dec 2026): a woman or a man, by routine number, in a tracksuit on the safety mat, holding a throw-in
     mat that rests on the frame pads. In the middle of the trampoline, or beside the spotter bed on double mini; none on tumbling. In
     muted colours so the athlete stays the focus. Doesn't move. */
  var DMT = { floor: -0.7, bedX1: 1.25, halfW: 0.46, mount: -1.2, spot: 0.55, spotIn: 0.3, spotOut: 0.75, mat: -0.4 };
  var MAT = { w: 1.5, len: 0.95, thick: 0.12 };
  // x, z, floor: where the coach stands; z0, y0: the mat's edge on the pads; rise: how much higher the coach holds the other edge
  var COACH = { TRA: { x: 0, z: -2.6, floor: -0.96, z0: -1.3, y0: 0.03, rise: 0.1 },
    DMT: { x: DMT.spot, z: -1.77, floor: DMT.floor + 0.2, z0: -0.52, y0: 0.03, rise: 0.3 } };
  function buildCoach(scene) {
    var g = new THREE.Group(), at = COACH.TRA, who = null, now = '';
    // (written as plain colours: the viewer converts the equipment's colours with the rest of the trampoline)
    var cover = root.DDLook.vinyl(THREE, 0x4a6a9c), seam = new THREE.MeshStandardMaterial({ color: 0xaeb6c2, roughness: 0.85 });
    var mat = new THREE.Group();
    var slab = new THREE.Mesh(new THREE.BoxGeometry(MAT.w, MAT.thick, MAT.len), cover); slab.position.set(0, MAT.thick / 2, -MAT.len / 2); slab.castShadow = true; mat.add(slab);
    var line = new THREE.Mesh(new THREE.BoxGeometry(MAT.w + 0.004, 0.014, MAT.len + 0.004), seam); line.position.copy(slab.position); mat.add(line);
    g.add(mat); scene.add(g);
    function stand() {
      var run = Math.sqrt(MAT.len * MAT.len - at.rise * at.rise), tilt = Math.atan2(at.rise, run);
      mat.position.set(at.x, at.y0, at.z0); mat.rotation.x = tilt;
      slab.receiveShadow = at === COACH.TRA;                         // on the tilted mat the athlete's shadow would sit behind their legs
      if (!who) return;
      // the hands on the raised edge of the mat
      var B = who.B, pose = Object.assign({}, P.stand, { spine: 6, head: -20, abd: 8, palm: 0, curl: 12 }), up = standHeight(who, pose);
      var reach = armReach(B, (at.z0 - run) - at.z + 0.05, (at.y0 + at.rise + MAT.thick * Math.cos(tilt) + 0.045) - (at.floor + up - 0.07 + B.torso - 0.06));
      pose.sh = reach[0]; pose.el = reach[1];
      applyPose(who, pose);
      who.root.position.set(at.x, at.floor + up, at.z); who.root.rotation.y = -Math.PI / 2;
      if (who.tail) who.tail.settle();
    }
    g.userData.set = function (l) {                                // l: { sex, skin, hair, hairStyle }
      var key = JSON.stringify(l); if (key === now) return; now = key;
      if (who) { g.remove(who.root); who.dispose(); }
      who = buildAthlete(Object.assign({ tracksuit: true, outfit: { front: 0x2f4468, back: 0x272d38, stripe: 0xc9ced6, design: 0 } }, l));
      who.mesh.material.color.setScalar(0.8);
      stand(); g.add(who.root);
      g.userData.sex = l.sex;
    };
    g.userData.redo = function () { var l = now; now = ''; if (l) g.userData.set(JSON.parse(l)); };
    g.userData.place = function (disc, apparatus) { if (COACH[disc] !== at) { at = COACH[disc]; apparatus.add(g); stand(); } };
    stand();
    return g;
  }

  /* ---------- Orientation ---------- */
  var AX_Z = new THREE.Vector3(0, 0, 1);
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
  function flightTime(el) { return (el.q === 0 ? 1.15 : el.q < 4 ? 1.05 : el.q >= 12 ? 1.75 : 1.6) * (el.tScale || 1); }
  var COMPACT = { o: 1.9, '<': 1.2, '/': 0.25 };

  var SHAPE_EASE = 0.1;                                          // how gradually the shape changes either side of a twist (share of a somersault)
  var KICK_T = 0.2;                                              // seconds from shape to straight at the kick-out...
  var KICK_SHARE = 0.15;                                         // ...or this share of a short flight, so the shape is still held long enough to see
  /* A big twist out of a double or triple. Clock positions are for the last somersault: its progress is (hour - 6) / 12, so
     9 o'clock is 0.25, 10 is 0.33, 12 (upside down) 0.5 and 3 is 0.75; under 0 is before it starts. When the twist starts: bigOutStart. */
  var CLOSE_T = 0.17;                                            // seconds from a straight twist into the shape
  var LIVE = { size: 1, hug: 5 };                                // small movements in the air: size of the corrections, degrees a tuck or pike is squeezed in
  var BIG_OUT = { ramp: 0.07, lead: 0.03, open: 0.11, compact: { o: 2.2, '<': 1.8 }, start: { o: -0.08, '<': -0.12 }, end: 0.07 };
  /* Trampoline 803, 805, 813 and 12003: the body opens as it comes upright at the end of the somersault before, so the first quarter of the twist is done
     by about 6 o'clock (nearer 7 from a tuck or after a half in) and the last by about 2. Set from sixteen 1 1/2 twists out by nine athletes on video (owner, 30 Dec 2026: 803
     should twist earlier, especially piked). They started near 10 o'clock, as these still do: 823 and 825, or the tuck or pike couldn't be seen between the
     twists, and double mini and tumbling, where there was no 803 to look at. */
  function bigOutStart(el) {
    var n = el.tw.length, t = el.tw[n - 1]; if (!el.quick && !(el.tw[n - 2] >= 2)) return BIG_OUT.start[el.shape] + (el.tw[n - 2] ? 0.04 : 0);
    return t === 3 ? 0.295 : Math.max(0.2, 0.333 - 0.0415 * (t - 3));
  }
  /* Where the arms go in a straight-body twist: the share of athletes who keep them by the sides in this skill (owner, Dec 2026).
     The rest have them on the chest. most: the most half twists in any one somersault. */
  function armsDownShare(el) {
    var halfs = el.tw.reduce(function (a, b) { return a + b; }, 0), most = Math.max.apply(null, el.tw);
    if (halfs <= 1) return 1;                                     // a barani or half out: always
    if (most > 3) return 0.05;                                    // 844/, 825/, 805, a double full
    if (el.q >= 8 && el.shape === '/' && halfs > 3) return most <= 2 ? 0.98 : 0.75;   // 822/, then 823/ and 833/
    return 0.95;                                                  // up to 1 1/2 twists, 803; tucked and piked skills with up to 1 1/2 at a time (831<)
  }
  // habit (el.style.twist, 0..1, the athlete's own): the higher, the more skills they do with the arms on the chest. 0.5 is what most do.
  function armsDown(el, habit) { return habit < armsDownShare(el); }
  /* Folding at the hips to land and to leave (degrees the trunk leans forward; the legs stay under it). Read by eye from five elite trampoline
     routines, four double mini passes and tumbling passes (STS, Dec 2026): 40-60 at touchdown when the athlete sees the bed; leaving the bed 45-75 for a
     forward skill that goes straight into its shape, 30-45 for one that twists first; none for a backward skill. A little under the middle of each, so
     every shape and landing stays easy to read. bed: trampoline landings: a straight skill folds less than a tucked or piked
     one, as in eight landings on video (owner, 30 Dec 2026, picked from three side by side; it was 10 for all from 24 Dec, when 42 for all looked too far down). el.fold: { off, land }, set by each apparatus. */
  var FOLD = { bed: { straight: 25, shaped: 40 }, land: 42, off: 38, offTwist: 28, tum: 48, vary: 5 };
  function foldPose(p, k) { return Object.assign({}, p, { hip: p.hip + k }); }
  function straightIn(el) { return el.shape !== '/' && !(el.tw[0] > 0); }          // goes straight into its tuck or pike
  /* A forward skill that goes straight into its tuck or pike (801, 803; owner, 24 Dec 2026: a small hitch, the hips need to drive up harder until
     the shape). The hips closed faster than the body turned, so the legs stopped and swung back for a moment. Now a pike closes (by when, how
     gently it starts) no faster than the turn, so the legs keep sweeping up behind (in a tuck the bending knees do that, so it closes sooner). The hips
     are thrown up over the falling chest because the body turns about its middle (truePath).
     Owner, 29 Dec 2026: 801< still had a slight hitch into take-off and the pike was a bit slow. The chest had stopped speeding up for 0.08 s as the feet left, waiting
     for the hips. Now the hips fold at full pace from the bed and ease into the last of the shape (foldIn), so the chest speeds up all the way. [by when, how early] */
  var DRIVE = { pike: [0.3, 1.9], tuck: [0.22, 2.2] };
  function foldIn(x, b) { x = clamp01(x); return 1 - Math.pow(1 - x, b + 1) * (1 + (b + 1) * x); }   // 0 to 1: quick at the start, a long soft end
  // How fast (degrees a second) the trunk tips along the bed as a flight starts (or ends: from 1).
  function tipSpeed(f, from) {
    var v = new THREE.Vector3(), d = from ? -0.004 : 0.004; from = from || 0; function tip(u) { v.set(0, 1, 0).applyQuaternion(f.at(u).q); return Math.atan2(v.x, v.y) / DEG; }
    return (tip(from + d) - tip(from)) / (d * f.dur);
  }
  /* ---------- A flight, true to physics (owner, 29 Dec 2026) ----------
     Gravity pulls on the middle of the body, not the hips: that is what flies the smooth curve, and the hips, head and feet go round it
     (before, the body turned round the hips as if on a pin, up to 25 cm out). A twisting body also leans out of the somersault's plane:
     that lean is what turns the somersault into twist (Yeadon 1993), and it goes again as the twist stops.
     TILT.most: the most it can lean (as a sine); the hardest twisting doubles need 19 to 24 degrees (Yeadon and Hiley 2017). */
  var TILT = { most: 0.36, soft: 0.05 };
  /* The arms that start and stop a twist (owner, 30 Dec 2026). In the air the body can only tip into a twist, and out of it again, by moving the arms
     unevenly: one goes down while the other is still up (Yeadon 1993). So wherever the body tips, the arm on the side it tips towards is the higher one: it
     comes down later, goes up sooner, and is held further out. most: how fast the body tips for the full effect (radians a second); lag: how far one
     arm is ahead of the other (seconds each way; more in a single, which twists slowly); in degrees, out: how far the higher arm lifts out from the side, drop: how far the lower arm comes
     down and out from overhead, up and side: how far an arm in between goes up or down, and out to the side. Set from six athletes on video (Dec 2026).
     Gives a function that puts the two arms, right then left, on a pose as pose.arms. */
  var UNEVEN = { most: 1.3, lag: 0.09, out: 80, drop: 34, up: 22, side: 46, soft: 0.05 };
  function armsToTwist(at, leaning, tilt, T, N1, lag) {
    var i, j, raw = [], R = Math.max(1, Math.round(UNEVEN.soft / T * N1)), right = new THREE.Vector3();
    for (i = 0; i <= N1; i++) {
      var a = Math.max(0, i - 1), b = Math.min(N1, i + 1); right.set(0, 0, 1).applyQuaternion(leaning(i / N1).q);
      raw.push(Math.tanh((tilt[b] - tilt[a]) / ((b - a) * T / N1) * right.z / UNEVEN.most));
    }
    var lead = raw.map(function (x, k) { var sum = 0, n = 0; for (j = -2 * R; j <= 2 * R; j++) { var c = Math.exp(-j * j / (2 * R * R)); sum += c * (raw[k + j] || 0); n += c; } return sum / n * range(k / N1 * T, 0, 0.12) * (1 - range(k / N1 * T, T - 0.16, T)); });
    return function (pose, s) {
      var x = clamp01(s) * N1, k = Math.min(N1 - 1, Math.floor(x)), e = lerp(lead[k], lead[k + 1], x - k); if (Math.abs(e) < 0.004) return pose;
      var d = lag / T, up = at(clamp01(s + d)).pose, was = at(clamp01(s - d)).pose, rising = Math.max(-1, Math.min(1, ((up.sh + up.el * 0.3) - (was.sh + was.el * 0.3)) / 25));
      return Object.assign({}, pose, { arms: [1, -1].map(function (side) {
        var n = side * e, from = n * rising > 0 ? up : was, o = Object.assign({}, pose), key;
        var w = clamp01(Math.abs(n * rising)) * (1 - clamp01(Math.abs((from.grab || 0) - (pose.grab || 0)) / 0.35));      // never reaching for legs that aren't there
        for (key in ARM_KEYS) if (from[key] != null || o[key] != null) o[key] = lerp(o[key] || 0, from[key] || 0, w);
        // an arm by the side goes up and out, an arm overhead comes down and out, and one in front goes up or down
        var free = 1 - holding(o), high = range(o.sh, 110, 160), low = 1 - range(o.sh, 40, 80), folded = clamp01((o.el || 0) / 100);
        o.abd = (o.abd || 0) + free * (1 - 0.65 * folded) * (UNEVEN.out * low * Math.max(0, n) + UNEVEN.drop * high * Math.max(0, -n));
        o.in = (o.in || 0) - free * UNEVEN.side * Math.abs(n) * (1 - high) * (1 - low); o.el = (o.el || 0) + free * 22 * Math.max(0, n) * low * (1 - folded);
        o.sh += free * UNEVEN.up * n * (1 - high) * (1 - 0.6 * low) * (1 - folded); return o;
      }) });
    };
  }
  function truePath(f, B, from, to) {
    var at = f.at, T = f.dur, N1 = 120, tilt = null, i, j, side = new THREE.Vector3(), turn = new THREE.Quaternion();
    if (f.L && f.at(1).tw) {
      var raw = [], tw = [], w = [], R = Math.max(1, Math.round(TILT.soft / T * N1));
      for (i = 0; i <= N1; i++) { var g = at(i / N1); tw.push(g.tw * DEG); w.push(weigh(B, g.pose)); }
      for (i = 0; i <= N1; i++) {
        var a = Math.max(0, i - 1), b = Math.min(N1, i + 1), need = (tw[b] - tw[a]) / ((b - a) * T / N1) / (f.L / w[i].I) / Math.max(1, w[i].I / w[i].thin - 1);
        raw.push(TILT.most * Math.tanh(need / TILT.most));
      }
      tilt = raw.map(function (x, k) { var sum = 0, n = 0; for (j = -2 * R; j <= 2 * R; j++) { var c = Math.exp(-j * j / (2 * R * R)); sum += c * raw[Math.max(0, Math.min(N1, k + j))]; n += c; } return Math.asin(sum / n) * range(k / N1, 0, 0.07) * (1 - range(k / N1, 0.9, 1)); });
    }
    function leaning(s) {
      var g = at(s); if (!tilt) return g;
      var x = clamp01(s) * N1, k = Math.min(N1 - 1, Math.floor(x)); side.set(0, 1, 0).applyQuaternion(g.q); side.set(side.y, -side.x, 0).normalize();
      g.q = turn.setFromAxisAngle(side, lerp(tilt[k], tilt[k + 1], x - k)).clone().multiply(g.q); if (reachOut) g.pose = reachOut(g.pose, s); return g;
    }
    var reachOut = tilt ? armsToTwist(at, leaning, tilt, T, N1, UNEVEN.lag * (f.el && f.el.q < 8 ? 1.6 : 1)) : null;
    var p0 = leaning(0), p1 = leaning(1), m0 = middleOf(B, p0), m1 = middleOf(B, p1), up = G * T * T / 2;
    m0.x += p0.x || 0; m0.y += p0.y; m0.z += p0.z || 0; m1.x += p1.x || 0; m1.y += p1.y; m1.z += p1.z || 0;
    f.at = function (s) {
      var g = leaning(s), m = middleOf(B, g); s = clamp01(s);
      g.x = lerp(m0.x, m1.x, s) - m.x; g.y = lerp(m0.y, m1.y, s) + up * s * (1 - s) - m.y; g.z = lerp(m0.z, m1.z, s) - m.z; return g;
    };
    // how fast whatever is on the bed (the feet, or the hips sitting or lying) leaves it and meets it again: the bed moves at the same speed
    function touch(s, pos) { var g = f.at(s); return pos === 'feet' ? g.y + ankleLocal(B, g.pose).applyQuaternion(g.q).y : g.y; }
    var d = 0.002; f.v0 = (touch(d, from) - touch(0, from)) / d / T; f.v1 = (touch(1 - d, to) - touch(1, to)) / d / T; f.tilt = tilt;
    return f;
  }
  var BACK_OFF = 6;                                              // degrees a backward skill leans back as the feet leave
  // The lean along the bed in a flight: what is left of the take-off lean goes in the first third, the landing lean comes at the end.
  function flightLean(off, land) { return function (u) { return off * (1 - range(u, 0, 0.35)) + land * range(u, 0.8, 1); }; }
  /* On the bed the turn is never switched on or off: the body is still turning as the feet land (in: degrees a second) and is stopped as the
     bed goes down, then starts into the next skill (out) before the feet leave. */
  function bedLean(from, vIn, to, vOut, dur, soft) {                 // soft: into a tuck or pike, the push eases off as the feet leave (rollSoft)
    var w = 0.55, mi = vIn * dur * w, share = Math.max(to ? 0.45 : 0.3, Math.min(0.85, 2 * Math.abs(to) / Math.max(1, Math.abs(vOut)) / dur)), roll = (soft ? rollSoft : rollIn)(to, vOut, dur, 1 - share);   // share: just long enough to speed up steadily
    return function (s) { var k = clamp01(s / w); return from * (1 - k * k * (3 - 2 * k)) + mi * k * (1 - k) * (1 - k) + roll(s); };
  }
  // The turn starting on the bed (from: share of the contact), at `speed` as the feet leave.
  function rollIn(to, speed, dur, from) {
    var w = 1 - from, m = speed * dur * w;
    return function (s) { var k = clamp01((s - from) / w); return to * k * k * (3 - 2 * k) + m * k * k * (k - 1); };
  }
  // The same, but up to its full speed just before the end, so there is no sudden stop in the speeding up.
  function rollSoft(to, speed, dur, from) {
    var w = 1 - from, m = speed * dur * w; return function (s) { var k = clamp01((s - from) / w); return k * k * (6 * to - 3 * m + k * (5 * m - 8 * to + k * (3 * to - 2 * m))); };
  }
  /* Backward somersaults leave the bed arched (every double and triple backward on the owner's videos, Dec 2026): the hips push forward, the back
     bends and the knees give for a moment, then the body straightens or folds. A single has about half of it. Degrees, and seconds after the feet leave. */
  var ARCH = { hip: 9, spine: 30, knee: 30, head: 6, by: 0.085, gone: 0.27 };
  function makeFlight(el, yaw, parts) {
    var T = flightTime(el), H = G * T * T / 8, total = el.q * 90, sgn = el.dir === 'B' ? 1 : -1;
    var halfs = el.tw.reduce(function (a, b) { return a + b; }, 0);
    var n = el.q >= 8 ? Math.floor(el.q / 4) : 1;
    var short = el.q < 4, free = !short;                          // free: a somersault, true to physics (solve)
    var jump = el.q === 0;
    var holdA = jump ? 0.38 : short ? 0.18 : 0.175, relA = jump ? 0.56 : short ? 0.62 : 0.8, relB = jump ? 0.8 : short ? 0.82 : 0.93;
    if (free && n === 1 && el.shape === '<' && !(el.tw[0] >= 2)) holdA = 0.24;   // the long legs of a single pike come up without a rush: they'd push the chest the other way
    // el.tight (0..1, default 1): how tight the shape is, from the loosest that still counts to fully closed.
    var tight = el.tight == null ? 1 : clamp01(el.tight);
    if (free && n >= 2 && el.tw[n - 1] >= 3) tight = Math.max(tight, n > 2 ? 0.95 : 0.75);   // nobody does 1 1/2 twists out of a loose tuck: there is no time
    var shapeP = jump ? ({ o: lerpPose(P.tuckJumpLoose, P.tuckJump, tight), '<': lerpPose(P.pikeJumpLoose, P.pikeJump, tight),
        '^': lerpPose(P.straddleLoose, P.straddle, tight) }[el.shape] || P.straight)
      : el.shape === 'o' ? shapeOf(P.tuckLoose, P.tuck, tight) : el.shape === '<' ? shapeOf(P.pikeLoose, P.pike, tight) : P.straight;
    // The legs come up first, then the back rounds over them: the same closed shape, reached the way people do it
    var flat = shapeP.flat, ROUND = [0.1, 0.36];
    function roundUp(u) { return !free || !flat ? shapeP : Object.assign({}, shapeP, { hip: lerp(flat[0], shapeP.hip, range(u * T, ROUND[0], ROUND[1])), spine: lerp(flat[1], shapeP.spine, range(u * T, ROUND[0], ROUND[1])) }); }
    // Drops to the back or front and returns to the feet go in straight; el.bend (0..1) bends the legs (poor form).
    var drop = el.q > 0 && el.q < 3 && (el.from === 'back' || el.from === 'front' || el.to === 'back' || el.to === 'front');
    // a back drop from the feet (clips): the arms stay up and come down slowly while the hips fold towards the landing
    var backDrop = drop && el.from === 'feet' && el.to === 'back';
    if (drop) shapeP = lerpPose(backDrop ? lerpPose(P.straight, P.open, 0.8) : P.straight, P.dropBent, el.bend || 0);
    var twistySingle = el.q < 8 && halfs >= 2;
    if (twistySingle) shapeP = P.straight;
    var compact = twistySingle ? 0.25 : (COMPACT[el.shape] || 0.3) * (el.shape === '/' ? 1 : 0.55 + 0.45 * tight);
    var straightish = el.shape === '/' || twistySingle;
    // Tucked and piked skills twist in a straight body: multiples do the "in" twist early in the 1st
    // somersault and the "out" twist late in the last, shaped between; singles (barani tuck) shape
    // first and open to twist. el.open (0..1, default 1) is how far the athlete opens to twist:
    // real athletes range from fully straight to staying close to the shape.
    var openToTwist = !straightish && !short && halfs > 0;
    var openAmt = el.open == null ? 1 : el.open;
    // Piked multiple twisters (831<, 813<): the twisting is done fully straight, then the pike (user, Dec 2026).
    if (el.shape === '<' && n >= 2) openAmt = 1;
    /* Tucked multiple twisters (user, Dec 2026):
       - backward with a full twist or more in every somersault (822o, 833o, 12222o): one continuous twist in an
         open tuck with the arms in; nobody does 824o and the like.
       - backward 831o (and 813o): straight for the twist-in, then the tuck (the usual shaped model below).
       - forward (821o, 823o, 825o): either straight into the tuck, or an open tuck the whole way (athletes who
         stay closer to the shape: el.open under 0.6); with 3 or more halves out (823o, 825o) the tuck kicks to
         straight for the last part of the twist. */
    var contTuck = el.shape === 'o' && n >= 2 && el.dir === 'B' && el.tw.every(function (t) { return t >= 2; });
    // Big twist out (user, Dec 2026): 1 1/2 twists or more in the last somersault of a tucked or piked multiple (803, 813,
    // 823, 805, 825, 12003). The twist starts well before 12 o'clock, with the body opening as it starts, and turns at a
    // steady speed. 803o and 805o always open straight for it; 823o and 825o keep the open tuck option above.
    var bigOut = n >= 2 && !straightish && !contTuck && el.tw[n - 1] >= 3, noTwistIn = !(el.tw[n - 2] > 0);
    var fwdTuck = el.shape === 'o' && n >= 2 && el.dir === 'F' && halfs > 0 && openAmt < 0.6 && !(bigOut && noTwistIn);
    var tuckTwist = contTuck || fwdTuck, kickLate = fwdTuck && bigOut;
    if (bigOut) compact = BIG_OUT.compact[el.shape] * (0.85 + 0.15 * tight);   // quicker in the shape, so there is time to twist straight
    // How this athlete moves (el.style, fixed by the routine number; js/dd.js): lag (how far the arms follow the legs), arch (how
    // hollow or arched the straight body is), head (how much the head leads and spots), arms (how close they are carried).
    var ST = Object.assign({ lag: 1, arch: 0, head: 1, arms: 0, twist: 0.5 }, el.style || {});
    var twistP = armsDown(el, ST.twist) ? P.twistDown : P.twist;
    // the half out after a shape (831o, 811<) is a barani: arms by the sides, whatever the twist in was
    if (el.exec && el.exec.hold && jump) { relA += 0.13 * el.exec.hold; relB += 0.1 * el.exec.hold; }      // out of the shape late
    var halfOut = n >= 2 && !straightish && el.tw[n - 1] === 1;
    function twistPose(r) { return halfOut && r * n >= n - 1 ? P.twistDown : twistP; }
    function env(u) { return range(u, 0.04, holdA) * (1 - range(u, relA, relB)); }

    /* Twist windows, in each somersault's own progress (0..1). */
    // The twist is generally finished by 3 o'clock (about 3/4 through the last somersault); bigger twists
    // finish later, and el.late (0..1) lets an athlete finish late now and then.
    // 802/ is done almost as 8 (0.5) (1.5) (owner, Dec 2026): the twist starts before the first somersault is finished.
    var wins = [], late = (el.late || 0) * 0.05, soft02 = n === 2 && el.shape === '/' && !(el.tw[0] > 0) && el.tw[1] === 2;
    function twistEnd(t) { return Math.min(0.9, 0.695 + 0.026 * t + late); }
    el.tw.forEach(function (t, k) {
      if (!(t > 0)) return;
      var prevTw = k > 0 && el.tw[k - 1] > 0, nextTw = k < n - 1 && el.tw[k + 1] > 0, a, b, rin = 0.12, rout = 0.12;
      if (n === 1) { if (short) { a = 0.2; b = 0.8; } else if (straightish) { a = 0.05; b = twistEnd(t); } else { a = 0.32; b = twistEnd(t); } }
      else if (soft02) {                                          // half of the first half twist is in the first somersault, the rest flows on
        wins.push({ k: 0, t: 0.5, a: 0.5, b: 1, rin: 0.4, rout: 0 }); a = 0; b = twistEnd(t); rin = 0; t = 1.5;
      } else if (straightish || contTuck) {
        a = prevTw ? 0 : (k === 0 ? 0.05 : 0.1); b = nextTw ? 1 : (k === n - 1 ? twistEnd(t) : 0.85);
        if (prevTw) rin = 0; if (nextTw) rout = 0;
      // a half in (811, 813, 815) is turned quickly off the bed, then straight into the shape (owner, Dec 2026); bigger twist-ins take
      // longer, so they can be read
      } else if (k === 0) { a = 0.02; b = t === 1 ? 0.33 + (free ? 0.02 : 0.13) * (1 - openAmt) : Math.min(0.72, 0.4 + 0.09 * t); }
      else if (bigOut && k === n - 1) {
        a = bigOutStart(el) - (free && n > 2 ? 0.01 : 0); b = twistEnd(t) - (a < 0.1 ? BIG_OUT.end : 0); rin = rout = BIG_OUT.ramp;
        if (a < 0) { var part = t * -a / (b - a); wins.push({ k: k - 1, t: part, a: 1 + a, b: 1, rin: rin, rout: 0 }); t -= part; a = 0; rin = 0; }      // it starts before the last somersault does, and flows on
      }
      else if (k === n - 1) { a = 0.4; b = twistEnd(t); if (free) { a = 0.405; rin = 0.1; } }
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
    function twistNow(u, r) { return K && K.tw ? K.tw(u) : twistAt(r); }                // K.tw: twists that run at a steady speed in time (timed, below)
    var arch = free && el.dir === 'B' && el.from === 'feet' ? (n >= 2 ? 1 : 0.5) * (el.exec ? 1 + 0.25 * ST.arch : 1) : 0;
    // How open-and-twisting the body is at r (0..1), with a little lead and lag for the shape change.
    function twisting(r) {
      var k = Math.min(n - 1, Math.floor(clamp01(r) * n)), local = clamp01(r) * n - k, g = 0;
      if (bigOut && clamp01(r) * n > n - 1.5) return Math.max(outOpen(clamp01(r) * n - (n - 1)), k === n - 1 ? 0 : twistIn(r));   // opens as the twist starts, then stays open
      return twistIn(r);
    }
    function twistIn(r) {
      var k = Math.min(n - 1, Math.floor(clamp01(r) * n)), local = clamp01(r) * n - k, g = 0;
      wins.forEach(function (w) { if (w.k === k) g = Math.max(g, trap(w, local, SHAPE_EASE)); });
      return smooth(g);
    }

    var outFrom = bigOut ? bigOutStart(el) - BIG_OUT.lead : 0;       // where the opening starts (moved earlier below so it takes KICK_T)
    function outOpen(local) { return range(local, outFrom, bigOutStart(el) + BIG_OUT.open); }

    // Somersault progress: faster while the body is compact (a second pass uses the opened-up shape).
    var N = 200, cum, rot;
    function buildRot(openAt) {
      var c = [0];
      for (var i = 1; i <= N; i++) { var u = (i - 0.5) / N, e = env(u) * (openAt ? 1 - openAt(u) : 1); c.push(c[i - 1] + 1 + compact * e * (short ? 0.4 : 1)); }
      for (i = 0; i <= N; i++) c[i] /= c[N];
      return function (u) { var x = clamp01(u) * N, k = Math.min(N - 1, Math.floor(x)); return lerp(c[k], c[k + 1], x - k); };
    }
    rot = buildRot(null);
    // The out twist of a multiple is a kick out of the shape: the body opens nearly straight whatever el.open says.
    function openFor(r) { return n > 1 && r * n >= n - 1 ? Math.max(openAmt, 0.9) : openAmt; }
    if (openToTwist) { var first = rot; rot = buildRot(function (u) { var r0 = first(u); return (tuckTwist ? 0.5 : openFor(r0)) * twisting(r0); }); }
    // Does the athlete see the bed on the way down? Backward with whole twists, or forward with a half (barani, rudi, half out).
    var sees = el.to === 'feet' && el.q >= 4 && (el.dir === 'B') === (halfs % 2 === 0);
    var theta0 = POS_ANGLE[el.from];
    var landP = el.to === 'feet' ? (jump ? P.landJump : P.landSault) : LIE[el.to];
    if (el.exec && el.exec.chest && el.to === 'feet') landP = Object.assign({}, landP, { hip: landP.hip + 0.9 * el.exec.chest, knee: landP.knee + 0.35 * el.exec.chest });   // chest low: the body leans over legs that stay under it (buildTimeline tilts it)
    // folds (FOLD): each athlete's own amount, and only where they can see the bed to fold towards it
    var fold = el.fold && el.q >= 4 && el.from === 'feet' ? el.fold : {}, twistFirst = wins.length > 0 && wins[0].k === 0 && wins[0].a < 0.15;
    var foldLand = fold.land && sees ? fold.land + FOLD.vary * ST.arch : 0, foldOff = fold.off && el.dir === 'F' ? (twistFirst ? fold.first || FOLD.offTwist : FOLD.off) + FOLD.vary * ST.arch : 0;
    if (foldLand) landP = Object.assign(foldPose(P.landFold, foldLand - (fold.ahead || 0)), { sh: P.landFold.sh + 0.6 * Math.max(0, FOLD.land - foldLand), spine: lerp(4, P.landFold.spine, clamp01((foldLand - 15) / 15)) });   // the more upright, the higher the arms
    var startP = el.from === 'feet' ? P.takeoff : LIE[el.from];   // from the bed, the body opens out of the landing shape
    var drive = foldOff && straightIn(el) ? el.shape === '<' ? DRIVE.pike : DRIVE.tuck : null;
    if (foldOff) startP = Object.assign(foldPose(P.takeoff, foldOff + 4), { sh: twistFirst ? 160 : 122, spine: 6, head: 4 });
    var h0 = el.from === 'feet' ? standHeight(parts, startP) : 0.14, h1 = el.to === 'feet' ? standHeight(parts, landP) : 0.14;
    var qEnd = orient(yaw, theta0 + sgn * total, 180 * halfs);
    // Execution (el.exec, outside easy mode): kick-out clock, bent knees, pike down, arms out, feet, toes.
    // On Levels 1 to 3 (X.low) each is an amount, 0 to about 1, and jumps and drops have them too (DDRules.levelFaults).
    var X = el.exec || {}, legsToo = X.low || (!drop && !jump);
    // Tucked and piked somersaults open by the clock (see at below).
    var byClock = !straightish && !short && !jump && !drop && el.q >= 4;
    var CLOCK = { 11: 0.42, 12: 0.5, 1: 0.58, 2: 0.66, 3: 0.74 };
    var pOpen = X.kick === 'never' ? 0.62 : CLOCK[X.kick] || 0.5, openMax = X.kick === 'never' ? 0.55 : 1;
    // The kick-out takes KICK_T seconds from shape to straight. It still finishes at its place on the clock, so it starts as
    // early as it needs to, and the somersault slows as the body opens (long body, slow turn).
    var kickW = 0.13;
    // A big twist out opens to twist, before the usual 12 o'clock kick-out. That is how the skill is done, not a fault, so the
    // kick-out clock (early, late, never open) isn't used for it. 823o and 825o in an open tuck are straight by their late kick.
    if (bigOut) { pOpen = kickLate ? 0.58 : bigOutStart(el) + BIG_OUT.open; openMax = 1; kickW = BIG_OUT.lead + BIG_OUT.open; }
    function kicked(r) { return range(r * n - (n - 1), pOpen - kickW, pOpen) * openMax; }
    if (bigOut) {
      // once the body opens it stays long to the landing, so the somersault is slower from there
      for (var pb = 0; pb < 10; pb++) {
        var oEnd = whenRot((n - 1 + pOpen) / n), oStart = Math.max(0, oEnd - Math.min(KICK_T, KICK_SHARE * T) / T), from = rot(oStart) * n - (n - 1);
        kickW = Math.max(0.1, pOpen - from); if (!kickLate) outFrom = pOpen - kickW;
        rot = (function (was) { return buildRot(function (u) {
          var r0 = was(u), tk = tuckTwist ? 0.5 * twisting(r0) : openFor(r0) * twisting(r0); return Math.max(tk, kicked(r0)); }); })(rot);
      }
    } else if (byClock) {
      for (var pass = 0; pass < 8; pass++) {
        var was = rot, uEnd = whenRot((n - 1 + pOpen) / n), uStart = Math.max(0, uEnd - Math.min(KICK_T, KICK_SHARE * T) / T);
        kickW = Math.max(0.1, Math.min(pOpen - 0.02, pOpen - (rot(uStart) * n - (n - 1))));
        // (how open the body is goes by where the somersault has really got to: with a late kick-out it used to be out of step, and an
        // 802 could spin at 7 twists a second)
        rot = buildRot(function (u) { var r0 = was(u); return Math.max(openToTwist ? (tuckTwist ? 0.5 : openFor(r0)) * twisting(r0) : 0, kicked(r0)); });
      }
    }
    function whenRot(r) { var lo = 0, hi = 1; for (var i = 0; i < 24; i++) { var m = (lo + hi) / 2; if (rot(m) < r) lo = m; else hi = m; } return (lo + hi) / 2; }
    var openP = Object.assign(lerpPose(P.open, P.straight, 0.92), { sh: 13, abd: 13 });   // straight body, arms down close to the thighs (clips)
    var lastWin = wins.length ? wins[wins.length - 1] : null, rTwEnd = lastWin ? (lastWin.k + lastWin.b) / n : null;
    // The living details in the air: the head turns ahead of the twist and then spots the bed, and the straight body is a little
    // arched or hollow, the athlete's own way. All of it is gone again at take-off and landing.
    function alive(pose, u, r, turning, quick) {
      var o = Object.assign({}, pose), air = range(u, 0.02, 0.12) * (1 - range(u, 0.88, 1)), Lq = r * n - (n - 1), long = clamp01(1 - pose.hip / 40);
      if (halfs && !quick) {
        var du = 0.05 / T, turn = twistNow(Math.min(1, u + du), rot(Math.min(1, u + du))) - twistNow(Math.max(0, u - du), rot(Math.max(0, u - du)));
        o.look = Math.min(30, 0.42 * turn) * ST.head * air;
      }
      var spot = sees ? range(Lq, 0.5, 0.66) * (1 - range(Lq, 0.82, 1)) : 0;
      o.head = (o.head || 0) - 20 * spot * ST.head;
      o.spine = pose.spine + (-5 * spot + 7 * ST.arch) * long * air; o.hip = pose.hip - 3 * spot * long;
      if (!(pose.grab > 0.05)) {
        var tight = halfs ? turning : 0, sway = pose.asym ? 0.3 * ST.arms : lerp(ST.arms, 0.3 * Math.max(0, ST.arms), tight);   // never into the thighs
        o.abd = pose.abd + sway * long * air;
      }
      // Nobody holds a shape like a statue (owner, 29 Dec 2026): a tuck or pike is squeezed in and let go, and a straight body makes small corrections.
      if (free) {
        var ph = 1.7 * (el.n || 0) + 9 * ST.lag, t = u * T, amp = LIVE.size * (el.exec ? 1 : 0.6), s1 = Math.sin(t * 9.1 + ph) + 0.6 * Math.sin(t * 15.3 + 2 * ph), s2 = Math.sin(t * 7.7 + 2.1 * ph) + 0.6 * Math.sin(t * 13.1 + ph), s3 = Math.sin(t * 11.3 + 0.7 * ph);
        var g = pose.grab || 0, hug = g > 0.3 ? Math.sin(Math.PI * clamp01((u - 0.1) / ((K && K.k0 || 0.7) - 0.1))) : 0; hug *= hug > 0 ? LIVE.hug * g : 0;
        o.hip += air * (amp * 1.4 * s1 + hug * 0.8); if (pose.knee > 40) o.knee = pose.knee + air * (amp * 1.2 * s2 + hug); o.spine += air * (amp * 1.7 * s2 + hug * 1.3); o.head += air * (amp * 2 * s3 + hug);
        if (g < 0.05) { o.sh = pose.sh + air * amp * 2.2 * s2 * (halfs ? 1 - 0.7 * turning : 1); o.abd = (o.abd || 0) + air * amp * 1.2 * (1.6 + s1) * (halfs ? 1 - turning : 1); }
      }
      return o;
    }
    /* ---------- The turn as physics has it (every somersault, on all three apparatus; owner, 29 Dec 2026) ----------
       In the air nothing outside can change how much turn the athlete has. Pulling in makes it quicker, opening makes it slower, and while
       the legs are thrown out the rest of the body reacts: at an 800's kick-out the legs hang at the ceiling as the chest swings through, and
       in an 801 it is the other way round. So the poses are given and the turn is worked out from them. The poses go by the clock (where the
       turn has got to), so the two are worked out in rounds until they agree: the kick-out and the twists stay at their places on the clock. */
    var go = !free || !foldOff ? null : twistFirst || straightish ? { sh: -260 } : { hip: 130, sh: -120 };
    // (on double mini and tumbling, el.quick, straight doubles as well: there is less time, so an uneven twist would spin too fast to count)
    var steady = wins.length > 0 && (openToTwist || n === 1 || el.quick);
    // (a single turns slowly: thrown open as fast as a double, the body would stop turning while the legs swing)
    var K = null, OPEN_D = n === 1 ? (el.shape === '<' ? 0.25 : 0.2) : Math.min(KICK_T, KICK_SHARE * T) / T;
    // When things happen (shares of the flight), from where they are on the clock. Between those moments they run at a steady pace in time.
    function timed() {
      var o = {};
      function when(k, local) { return k === 0 && local <= 0 ? 0 : whenRot((k + local) / n); }
      if (byClock) { o.k1 = when(n - 1, pOpen); o.k0 = Math.max(0.02, o.k1 - OPEN_D); }
      if (kickLate) { o.w1 = when(n - 1, bigOutStart(el) + BIG_OUT.open); o.w0 = Math.max(0.02, o.w1 - OPEN_D); }
      if (steady) {
        var list = [];
        wins.forEach(function (w) {
          var last = list[list.length - 1];
          if (last && last.rout === 0 && w.rin === 0 && (!el.quick || last.t === w.t * (last.kb - last.ka + 1))) { last.t += w.t; last.kb = w.k; last.b = w.b; last.rout = w.rout; }      // one twist that flows on through both somersaults
          else list.push({ ka: w.k, kb: w.k, a: w.a, b: w.b, rin: w.rin, rout: w.rout, t: w.t });
        });
        list = list.map(function (w) {
          var a0 = when(w.ka, w.a), a1 = when(w.ka, w.a + w.rin), b1 = when(w.kb, w.b), b0 = when(w.kb, w.b - w.rout); a1 = Math.max(a0 + 1e-4, Math.min(a1, (a0 + b1) / 2)); b0 = Math.min(b1 - 1e-4, Math.max(b0, (a0 + b1) / 2));
          return { a0: a0, a1: a1, b0: b0, b1: b1, t: w.t, all: (b0 + b1 - a0 - a1) / 2, first: w.ka === 0 && w.a < 0.15, out: bigOut && w.kb === n - 1 };
        });
        o.tw = function (u) {
          var sum = 0; list.forEach(function (w) {
            var x = Math.max(w.a0, Math.min(w.b1, u)), up = Math.min(x, w.a1) - w.a0, done = up * up / 2 / (w.a1 - w.a0); if (x > w.a1) done += Math.min(x, w.b0) - w.a1;
            if (x > w.b0) { var d = x - w.b0, len = w.b1 - w.b0; done += d - d * d / 2 / len; }
            sum += 180 * w.t * done / w.all;
          }); return sum;
        };
        if (openToTwist) o.open = function (u) {                                     // how open (and twisting) the body is
          var g = 0; list.forEach(function (w) {
            if (w.out) { g = Math.max(g, kickLate ? range(u, o.w0, o.w1) : range(u, o.k0, o.k1)); return; }
            g = Math.max(g, (w.first ? 1 : range(u, w.a1 - OPEN_D, w.a1)) * (1 - range(u, w.b0, w.b0 + CLOSE_T / T)));
          }); return g;
        };
      }
      return o;
    }
    if (steady || byClock) K = timed();
    // lean(u): how far the body tips along the bed on top of its turn (degrees), from the lean it leaves the bed with to the one it lands with.
    function solve(lean) {
      var B = parts.B, N1 = 64, way = sgn * Math.round(Math.cos(yaw * DEG)), all = way * total * DEG, base = lean(0), i, j, tab = [], slope = [], W = [], rate = [], Ls = 0, off = 0;
      for (i = 0; i <= N1; i++) tab.push(rot(i / N1));
      function use() {                                              // a smooth curve through the table (its slope is known at every point)
        for (i = 0; i <= N1; i++) slope[i] = (tab[Math.min(N1, i + 1)] - tab[Math.max(0, i - 1)]) / (Math.min(N1, i + 1) - Math.max(0, i - 1));
        var y = tab.slice(), m = slope.slice();
        rot = function (u) { var x = clamp01(u) * N1, c = Math.min(N1 - 1, Math.floor(x)), t = x - c, t2 = t * t, t3 = t2 * t; return clamp01((2 * t3 - 3 * t2 + 1) * y[c] + (t3 - 2 * t2 + t) * m[c] + (3 * t2 - 2 * t3) * y[c + 1] + (t3 - t2) * m[c + 1]); };
      }
      use();
      for (var round = 0; round < 40; round++) {
        if (steady || byClock) K = timed();
        for (i = 0; i <= N1; i++) { var fig = figure(i / N1, true), w = W[i] = weigh(B, fig.pose); w.face = way * sgn * Math.cos(fig.tw * DEG); }
        var top = 0, low = 0;
        for (i = 0; i <= N1; i++) {
          var lo = Math.max(0, i - 1), hi = Math.min(N1, i + 1), c = W[i]; c.h = limbTurn(W[lo], W[hi], c, (hi - lo) * T / N1) * c.face; j = (i === 0 || i === N1 ? 0.5 : 1) * T / N1; top += j * c.h / c.I; low += j / c.I;
        }
        Ls = (all - (lean(1) - base) * DEG + top) / low;            // the turn the athlete leaves the bed with (angular momentum)
        var turned = 0; off = 0; for (i = 0; i <= N1; i++) rate[i] = (Ls - W[i].h) / W[i].I;
        for (i = 0; i <= N1; i++) {
          if (i) turned += (rate[i - 1] + rate[i]) / 2 * T / N1;
          var r = (turned + (lean(i / N1) - base) * DEG) / all; off = Math.max(off, Math.abs(r - tab[i]) * total); tab[i] += (round === 0 ? 1 : round < 6 ? 0.6 : round < 16 ? 0.6 * Math.pow(0.85, round - 5) : 0.15) * (r - tab[i]);
        }
        tab[0] = 0; tab[N1] = 1; use();
        if (off < 0.25 || round > 14 && off < 0.6) break;                    // the rare one that goes back and forth takes small steps
      }
      if (steady || byClock) K = timed();
      flight.L = Ls; flight.rounds = round; flight.off = off;
    }
    var flight = {
      kind: 'flight', dur: T, el: el, endYaw: solveYaw(qEnd, el.to), endPose: landP, endH: h1, startPose: startP, foldOff: foldOff, foldLand: foldLand,
      v0: (h1 - h0 + 4 * H) / T, v1: (4 * H - (h1 - h0)) / T,          // take-off and landing speeds (m/s)
      solve: solve, go: go, at: function (u) { return figure(u); }
    };
    return flight;
    function figure(u, quick) {
        var r = rot(u), twAng = twistNow(u, r), e = env(u), turning = K && K.open ? K.open(u) : twisting(r), late = kickLate ? range(u, K.k0, K.k1) : 0;
        var mid = roundUp(u);
        if (halfs && !short && tuckTwist) mid = lerpPose(lerpPose(mid, halfs === 1 ? P.twistTuckDown : P.twistTuck, turning), twistPose(r), late * turning);
        else if (halfs && !short && (straightish || openToTwist)) mid = lerpPose(mid, twistPose(r), turning * (straightish ? 1 : openFor(r)));
        else if (halfs && jump && shapeP === P.straight) mid = lerpPose(shapeP, P.twistDown, turning);   // a jump with a half or full twist
        if (X.knees && (el.shape === '<' || straightish) && !jump && !drop) mid = bendKnees(mid, X.knees * range(u, 0.05, 0.25));
        var pose;
        if (free && !byClock) {                                 // straight body: the arms come down and the fold opens out without a hurry
          pose = lerpParts(startP, mid, range(u, 0, foldOff ? 0.52 : 0.3), range(u, 0, foldOff ? 0.29 : halfs ? n === 1 && halfs < 3 ? 0.23 : 0.2 : 0.25));
          if (u > relA) pose = lerpPose(lerpPose(pose, P.open, range(u, relA, relB)), landP, range(u, relB, 1));
        }
        else if (byClock) {
          // the legs come up to the shape first and the arms, still overhead, follow and take hold (real clips); a twist that starts
          // straight away needs the arms in at once
          var early = wins.length && wins[0].k === 0 && wins[0].a < 0.1, wait = early ? 0 : 0.028 * ST.lag;
          mid = lerpParts(startP, mid, drive ? foldIn(u / drive[0], drive[1]) : range(u, early ? 0 : arch ? 0.03 : 0.008, free && early && foldOff ? 0.3 : holdA + (arch && n === 2 ? 0.012 : 0)), range(u, wait, holdA + wait + (free && early && foldOff ? 0.06 : 0)));
          // while a big twist out is still turning, the arms stay wrapped: the opening pose (arms down) waits for its end
          // Tucked and piked somersaults open by the clock (CoP 20.2.1.3): straight (180 deg) at 12 o'clock is
          // on time; 1, 2 or 3 o'clock is late; never fully open is the worst. Then stay straight to 3 o'clock
          // (unless piking down, 20.2.1.5) and get ready to land.
          var Lp = r * n - (n - 1), openK = range(u, K.k0, K.k1) * openMax;
          if (bigOut) openK = range(Lp, lastWin.b - 0.06, lastWin.b + 0.04);
          // the legs kick out and the hands slide off them down to the sides
          var openArms = bigOut ? openK : range(u, K.k0 + 0.2 * OPEN_D, K.k1 + 0.05 * ST.lag / T) * openMax;
          pose = lerpParts(mid, openP, openK, openArms);
          if (X.pikeDown) pose = pikeBy(pose, X.pikeDown * (bigOut ? range(Lp, lastWin.b, lastWin.b + 0.1) : range(Lp, Math.min(0.62, pOpen + 0.02), 0.76)) * openK);
          pose = lerpPose(pose, landP, range(Lp, bigOut ? Math.max(0.8, lastWin.b) : Math.max(0.8, pOpen + 0.05), 1));
        }
        else if (u < holdA) pose = lerpPose(startP, mid, range(u, 0, holdA));
        else if (u < (backDrop ? 0.3 : relA)) pose = mid;
        else if (drop) pose = lerpPose(mid, landP, range(u, backDrop ? 0.3 : relA, 1));
        else if (u < relB) pose = lerpPose(mid, P.open, range(u, relA, relB));
        else pose = lerpPose(P.open, landP, range(u, relB, 1));
        if (X.arms && halfs && rTwEnd != null) {                  // arms out to stop the twist (20.2.1.1)
          var bump = Math.exp(-Math.pow((r - rTwEnd) / 0.05, 2)) * (1 - range(u, 0.86, 0.97)); pose = Object.assign({}, pose, { abd: pose.abd + 60 * bump * X.arms, sh: pose.sh + 20 * bump * X.arms });
        }
        if (legsToo && (X.feet || X.toes || (X.low && jump))) {                 // legs (20.2.1.2): feet apart, toes not pointed; eased in and out
          var legs = range(u, 0.03, 0.13) * (1 - range(u, 0.86, 0.97));
          if (X.feet) pose = Object.assign({}, pose, { apart: 6 * X.feet * legs * (el.shape === '^' ? 0 : 1), abd: pose.abd + (X.low && !(pose.grab > 0.05) ? 4 * X.feet * legs : 0) });   // arms make room for the thighs
          if (X.knees && jump && el.shape !== 'o') pose = bendKnees(pose, X.knees * legs);
          if (X.arms && jump && !(pose.grab > 0.05)) pose = Object.assign({}, pose, { abd: pose.abd + 38 * X.arms * legs });   // arms away from the body
          if (X.toes) pose = Object.assign({}, pose, { ankle: lerp(pose.ankle, Math.max(pose.ankle, -15), legs * X.toes) });
        }
        if (go) pose = carry(pose, go, u * T);
        if (arch) {                                               // hips forward, back arched and knees giving as the feet leave
          var tk = u * T, bow = range(tk, 0, ARCH.by) * (1 - range(tk, ARCH.by, ARCH.gone)) * arch;
          pose = Object.assign({}, pose, { hip: pose.hip - ARCH.hip * bow, spine: pose.spine - ARCH.spine * bow, knee: pose.knee + ARCH.knee * bow, head: (pose.head || 0) - ARCH.head * bow });
        }
        if (!drop && !jump) pose = alive(pose, u, r, turning, quick);
        pose = Object.assign({}, pose, { shut: airborne(u * T, T, startP.shut, landP.shut) });
        return {
          y: lerp(h0, h1, u) + 4 * H * u * (1 - u),
          q: orient(yaw, theta0 + sgn * total * r, twAng),
          pose: pose, shapeAmount: e, tw: twAng, turn: total * r
        };
    }
  }

  /* The bed: the athlete lands at vIn, the bed slows them evenly to the bottom of the dip and throws them
     back up at vOut, so speed carries smoothly from flight into the bed and out again. From rest (vIn 0)
     the dip eases in; settling at the end eases back out. Returns metres below the bed's rest level. */
  function bedDip(t, dur, vIn, vOut, settle, spring) {
    if (settle) {
      var hs = Math.max(0.05, Math.min(0.3 * dur, 1.4 / Math.max(vIn, 0.1))), Ds = vIn * hs / 2;
      return t < hs ? vIn * t - vIn * t * t / (2 * hs) : Ds * (1 - smooth((t - hs) / (dur - hs)));
    }
    var hIn, hOut, D;
    if (vIn < 0.5) { hIn = hOut = dur / 2; D = vOut * hOut / 2; if (t < hIn) return D * smooth(t / hIn); }
    else {
      // spring (trampoline, 29 Dec 2026): the bed pushes harder the deeper it is, so the athlete goes further in before being turned round. Real: 0.84 m at
      // 1.66 s in the air, 0.33 s on the bed (Matsushima 2023, ten athletes); ours is a little less for our 0.29 s.
      if (spring) { D = 2 * dur / Math.PI / (1 / vIn + 1 / vOut); hIn = Math.PI * D / 2 / vIn; return D * Math.cos(Math.PI / 2 * (t < hIn ? 1 - t / hIn : (t - hIn) / (dur - hIn))); }
      D = dur / (2 / vIn + 2 / vOut); hIn = 2 * D / vIn; hOut = dur - hIn;
      if (t < hIn) return vIn * t - vIn * t * t / (2 * hIn);
    }
    var u = t - hIn; return D - vOut * u * u / (2 * hOut);
  }
  /* Finding balance after the last landing: small sways that die away, with the arms helping. legs: the hips sway too (trampoline;
     on a mat the legs are worked out from the hips). Everything is still by the end. */
  function balance(pose, t, dur, legs) {
    var w = range(t, 0.1, 0.35) * (1 - range(t, dur * 0.65, dur)), a = Math.sin(t * 10.5) * Math.exp(-1.6 * t) * w, b = Math.sin(t * 7.3 + 1) * Math.exp(-1.2 * t) * w;
    var o = Object.assign({}, pose, { sh: pose.sh + 22 * w * Math.exp(-1.5 * t) + 16 * a, abd: pose.abd + 24 * w * Math.exp(-0.9 * t) + 8 * b, spine: pose.spine + 9 * a, head: (pose.head || 0) - 5 * a });
    if (legs) { o.hip = pose.hip + 7 * a; o.knee = pose.knee + 7 * Math.abs(b); }
    return o;
  }
  // The hips and arms are already moving as the feet leave the bed (go: degrees a second, t: seconds from then), so nothing stops and starts again there.
  function carry(p, go, t) {
    var w = t < 0 ? 0.13 : 0.2, x = Math.abs(t) / w; if (x >= 1) return p;
    var o = Object.assign({}, p), k = t * (1 - x) * (1 - x); for (var key in go) o[key] += go[key] * k; return o;
  }
  function makeContact(fromPose, pos, yaw, toFeetTakeoff, parts, dur, settle, vIn, vOut, toPose, sink, spring, go) {
    var theta = POS_ANGLE[pos], q = orient(yaw, theta, 0), lying = pos !== 'feet';
    vIn = vIn || 0; vOut = vOut || 0;
    var turn = vIn < 0.5 || settle ? 0.5 : (1 / vIn) / (1 / vIn + 1 / vOut);   // when the bed is lowest
    if (sink) turn = 1 - 2 * sink / vOut / dur;                 // pressed down by the legs: it leaves at the take-off speed, and has the rest of the time to go down
    // A very quick contact (double mini jump on): no time to swing the arms down and back, so they carry straight on up.
    // Otherwise the arms, forward as the feet touch, carry on up: they are nearly overhead by the time the bed is lowest (clips).
    var low = Object.assign({}, P.bounce, dur < 0.12 && !lying ? { sh: lerp(fromPose.sh, P.takeoff.sh, 0.4), el: 15 } : { sh: lerp(fromPose.sh, P.takeoff.sh, 0.68), el: 14, palm: 45, curl: 6 });
    if (sink) Object.assign(low, { hip: 40, knee: 52 });          // sinking onto the mount bed: the knees give with it
    return {
      kind: 'contact', dur: dur, pos: pos,
      at: function (s) {
        var pose;
        if (lying) pose = lerpPose(fromPose, LIE[pos], range(s, 0, 0.5));
        else if (settle) pose = balance(s < 0.4 ? lerpPose(fromPose, P.crouch, range(s, 0, 0.4)) : lerpPose(P.crouch, P.stand, range(s, 0.4, 0.85)), s * dur, dur, true);
        else pose = s < turn ? lerpPose(fromPose, low, range(s, 0, turn)) : lerpPose(low, toPose || P.takeoff, range(s, turn, 1));
        if (go) pose = carry(pose, go, (s - 1) * dur);
        var dip = !sink ? bedDip(clamp01(s) * dur, dur, vIn, vOut, settle, spring) : s < turn ? hermite({ x: 0, y: 0 }, { x: vIn, y: 0 }, { x: sink, y: 0 }, { x: 0, y: 0 }, turn * dur, clamp01(s) / turn).x
          : sink - vOut * Math.pow((clamp01(s) - turn) * dur, 2) / (2 * (1 - turn) * dur);
        var y = (lying ? 0.14 : standHeight(parts, pose)) - dip;
        return { y: y, q: q, pose: pose, shapeAmount: 0, dip: dip, span: lying ? 1 : 0 };
      }
    };
  }

  /* A landing mat's top: zones as coloured areas, measured from the end nearest the apparatus (WGYM Apparatus Norms
     TRA 2 / TRA 3; colours as in the Landings tool: Zone A red, Zone B / landing zone yellow, Zone C blue). */
  var ZONE_COL = { A: '#d93a36', B: '#f2c12e', C: '#4a8fd6' };   // C matches the mat sides as drawn
  function zoneMatTex(L, W, zones) {
    var c = document.createElement('canvas'), k = 100; c.width = L * k; c.height = W * k;
    var x = c.getContext('2d');
    zones.forEach(function (z) { x.fillStyle = ZONE_COL[z.c]; x.fillRect(z.x0 * k, (W / 2 - z.w / 2) * k, (z.x1 - z.x0) * k, z.w * k); });
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  }
  /* The tumbling track and the landing mats give under the athlete (owner, 24 Dec 2026). A "touch" is one landing of the feet or hands:
     { x, z: where, t0, t1: when (seconds), d: how deep (metres), mat }. The track dips a few centimetres, springs back and shivers; a mat
     dents deeper and stays pressed in while the athlete stands on it. The body goes down with the surface, so feet and hands stay on it. */
  var GIVE = { salto: 0.04, flic: 0.028, hands: 0.024, jump: 0.018, mat: 0.1, press: 0.055, soft: 0.05, shiver: 0.3, hz: 8, fade: 9 };
  function giveAt(k, t) {                                     // metres down at the touch itself (below 0: sprung up past level)
    if (t <= k.t0) return 0;
    // a mat is soft: the feet push into it at nearly the speed they land with, and it stops them within `soft` seconds
    if (k.mat) { var q = clamp01(1 - (t - k.t0) / GIVE.soft); return t > k.t1 + 1e-6 ? 0 : k.d * (1 - q * q) - (k.d - GIVE.press) * range(t, k.t0 + 0.16, k.t0 + 0.7); }
    if (t < k.t1) return k.d * Math.pow(Math.sin(Math.PI * (t - k.t0) / (k.t1 - k.t0)), 2);
    var s = t - k.t1; return s > 0.6 ? 0 : -k.d * GIVE.shiver * Math.exp(-GIVE.fade * s) * Math.sin(2 * Math.PI * GIVE.hz * s);
  }
  // How much of the give a point dx, dz away takes: the track bends across most of its width, a mat only close to the feet.
  function giveShape(dx, dz, mat) {
    dx = Math.max(0, Math.abs(dx) - (mat ? FOOT_X : 0.15)); dz = Math.max(0, Math.abs(dz) - 0.15);
    return mat ? 0.85 * Math.exp(-(dx * dx + dz * dz) / 0.045) + 0.15 * Math.exp(-(dx * dx + dz * dz) / 0.4) : Math.exp(-dx * dx / 0.22 - dz * dz / 0.9);
  }
  // The body goes down with the surface while segment s is on it. f.give: how far, for the tests.
  function giveSeg(s, k) {
    var at = s.at; s.at = function (u) { var f = at(u), t = s.t0 + u * s.dur, d = t <= k.t1 + 1e-6 ? giveAt(k, t) : 0; f.y -= d; f.give = (f.give || 0) + d; return f; };
    return k;
  }
  // Moves the top of the given flat-topped shapes (their points in the apparatus's own space) for the touches at time t.
  function softTop(geos, mat) {
    var REACH = 1.4, was = '', lo = 0, hi = -1, list = geos.map(function (g) {
      var p = g.attributes.position, top = []; g.computeBoundingBox();
      for (var i = 0; i < p.count; i++) if (p.getY(i) > g.boundingBox.max.y - 1e-4) top.push(i);
      return { p: p, n: g.attributes.normal, c: g.attributes.color, rest: new Float32Array(p.array), flat: new Float32Array(g.attributes.normal.array), top: top };
    });
    return function (touches, t) {
      var on = (touches || []).map(function (k) { return { x: k.x, z: k.z, d: giveAt(k, t), k: k }; }).filter(function (o) { return !!o.k.mat === mat && Math.abs(o.d) > 0.0005; });
      var key = on.map(function (o) { return o.x.toFixed(2) + ' ' + o.z.toFixed(2) + ' ' + o.d.toFixed(4); }).join(); if (key === was) return; was = key;
      var a = Infinity, b = -Infinity; on.forEach(function (o) { a = Math.min(a, o.x - REACH); b = Math.max(b, o.x + REACH); });
      var from = Math.min(a, lo), to = Math.max(b, hi); lo = a; hi = b;     // also where the last picture's dip was, to put it back
      function down(x, z) { var s = 0; for (var i = 0; i < on.length; i++) if (Math.abs(x - on[i].x) < REACH) s += on[i].d * giveShape(x - on[i].x, z - on[i].z, mat); return s; }
      list.forEach(function (g) {
        for (var j = 0; j < g.top.length; j++) {
          var i = g.top[j], x = g.rest[i * 3], z = g.rest[i * 3 + 2]; if (x < from || x > to) continue;
          var d = down(x, z); g.p.array[i * 3 + 1] = g.rest[i * 3 + 1] - d;
          if (g.c) g.c.array.fill(1 - 3.5 * Math.max(0, d), i * 3, i * 3 + 3);   // a hollow in a mat is a little darker, or it can't be seen
          if (g.flat[i * 3 + 1] > 0.9) {                         // the light follows the slope
            var sx = (down(x + 0.01, z) - d) / 0.01, sz = (down(x, z + 0.01) - d) / 0.01, l = Math.sqrt(1 + sx * sx + sz * sz);
            g.n.array[i * 3] = sx / l; g.n.array[i * 3 + 1] = 1 / l; g.n.array[i * 3 + 2] = sz / l;
          }
        }
        g.p.needsUpdate = g.n.needsUpdate = true; if (g.c) g.c.needsUpdate = true;
      });
    };
  }
  // A landing mat L x W x 30 cm with its zones on top; x0 is the near end, top the height of its upper surface.
  function landingMat(g, x0, top, L, W, zones) {
    var side = root.DDLook.vinyl(THREE, PAD);
    var nx = Math.round(L / 0.08), nz = Math.round(W / 0.08), box = new THREE.BoxGeometry(L, 0.3, W, nx, 1, nz), up = box.groups[2], ix = Array.from(box.index.array);
    ix.splice(up.start, up.count); box.setIndex(ix); box.clearGroups(); box.translate(x0 + L / 2, top - 0.15, 0);   // no top of its own: the zones are the top
    var m = new THREE.Mesh(box, side); m.receiveShadow = true; m.castShadow = true; g.add(m);
    var face = new THREE.Mesh(new THREE.PlaneGeometry(L, W, nx, nz), root.DDOutfit.underShade(THREE, new THREE.MeshStandardMaterial({ map: zoneMatTex(L, W, zones), vertexColors: true, color: 0xe4e4e4, roughness: 0.95 })));
    face.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(face.geometry.attributes.position.count * 3).fill(1), 3));
    face.geometry.rotateX(-Math.PI / 2); face.geometry.translate(x0 + L / 2, top + 0.002, 0); face.receiveShadow = true; g.add(face);
    return softTop([box, face.geometry], true);
  }

  /* ---------- Double mini ----------
     Travel is along +x. Run-up floor, a sloped mounting zone, the flat spotter zone, then the landing mat. */
  /* WGYM Apparatus Norms TRA 2: bed 285 x 92 cm, 45 cm high at the mounting end and 70 cm at the dismount end;
     red end markers 13 cm and a 39 cm centre zone centred 90 cm from the mounting end. The mounting zone slopes up
     to the centre zone (about 15 degrees); the spotter zone is flat. Landing mat 600 x 300 x 30 cm behind a 30 cm
     wedge, Zone B 400 x 200 cm and Zone A 250 x 100 cm (70 cm in). Run-up 25 m. */
  DMT.bedX0 = DMT.bedX1 - 2.85; DMT.slopeEnd = DMT.bedX0 + 0.9;
  DMT.red = [[DMT.bedX0, DMT.bedX0 + 0.13], [DMT.slopeEnd - 0.195, DMT.slopeEnd + 0.195], [DMT.bedX1 - 0.13, DMT.bedX1]];
  DMT.mat0 = DMT.bedX1 + 0.3; DMT.land = DMT.mat0 + 1.95;            // aim for the middle of Zone A
  var SLOPE = 0.25 / 0.9;
  function dmtBedY(x) { return x < DMT.slopeEnd ? -(DMT.slopeEnd - x) * SLOPE : 0; }
  function buildDMT(scene) {
    var g = new THREE.Group(), L = DMT.bedX1 - DMT.bedX0, mid = (DMT.bedX0 + DMT.bedX1) / 2;
    var geo = new THREE.PlaneGeometry(L, DMT.halfW * 2, 64, 10); geo.rotateX(-Math.PI / 2); geo.translate(mid, 0, 0);
    var pos = geo.attributes.position, base = new Float32Array(pos.count), col = [];
    var white = new THREE.Color(0xcfd1d0).convertSRGBToLinear(), red = new THREE.Color(0xd32f2f).convertSRGBToLinear();
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i); base[i] = dmtBedY(x); pos.setY(i, base[i]);
      var c = DMT.red.some(function (r) { return x >= r[0] - 0.005 && x <= r[1] + 0.005; }) ? red : white; col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    var bed = new THREE.Mesh(geo, root.DDOutfit.underShade(THREE, new THREE.MeshStandardMaterial({ vertexColors: true, map: root.DDLook.weaveTile(THREE, 24, 8), roughness: 0.8, side: THREE.DoubleSide })));
    bed.receiveShadow = bed.castShadow = true; g.add(bed);
    var last = { d: 0, x: 0, a: 0, b: 0 }, rest = new Float32Array(pos.array), sideN = 26;
    // springs along both sides, as on the trampoline
    var springs = springRow(g, sideN * 2);
    function setSprings(d, cx) {
      springs(function (i) {
        var k = i < sideN ? 1 : -1, x = lerp(DMT.bedX0 + 0.06, DMT.bedX1 - 0.06, (i % sideN) / (sideN - 1)), p = edgePull(x - mid, k * DMT.halfW, cx - mid, 0, d, L / 2 + 1, DMT.halfW), y = dmtBedY(x);
        return [[x, y + p.y - 0.005, k * DMT.halfW + p.z], [x, y - 0.05, k * (DMT.halfW + 0.27)]];
      });
    }
    setSprings(0, mid);
    g.userData.setDip = function (d, cx, ring) {
      var ra = ring ? ring.a : 0, rb = ring ? ring.b : 0;
      if (Math.abs(ra) + Math.abs(rb) < 0.001) ra = rb = 0;
      if (Math.abs(d - last.d) < 0.002 && Math.abs(cx - last.x) < 0.01 && Math.abs(ra - last.a) < 0.001 && Math.abs(rb - last.b) < 0.001 && !(ra === 0 && last.a !== 0)) return;
      if (d !== last.d) setSprings(d, cx);
      last.d = d; last.x = cx; last.a = ra; last.b = rb;
      for (var i = 0; i < pos.count; i++) {
        var x = rest[i * 3], z = rest[i * 3 + 2], fx = 1 - Math.pow((x - mid) / (L / 2), 2), fz = 1 - Math.pow(z / DMT.halfW, 2);
        var dx = Math.max(0, Math.abs(x - cx) - FOOT_X);             // flat under the feet
        var pr = fx > 0 && fz > 0 ? Math.min(1, 1.15 * Math.sqrt(fx * fz)) * Math.exp(-dx * dx / 0.35) : 0;
        var e = edgePull(x - mid, z, cx - mid, 0, d, L / 2 + 1, DMT.halfW);
        pos.setXYZ(i, x, base[i] - d * pr + e.y * (1 - pr) + ra * pr + rb * pr * Math.cos(Math.min(4.5, 3.2 * Math.abs(x - cx))), z + e.z);
      }
      pos.needsUpdate = true; geo.computeVertexNormals();
    };
    var pad = root.DDLook.vinyl(THREE, PAD, 0.6), frame = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.8 });
    var flatL = DMT.bedX1 - DMT.slopeEnd, flatMid = (DMT.bedX1 + DMT.slopeEnd) / 2 + 0.12;
    [1, -1].forEach(function (sz) {
      var m = new THREE.Mesh(root.DDLook.softBox(THREE, flatL + 0.24, 0.08, 0.3, 0.02), pad); m.position.set(flatMid, -0.02, sz * (DMT.halfW + 0.15)); g.add(m);
      var ang = Math.atan(SLOPE), sl = (DMT.slopeEnd - DMT.bedX0) / Math.cos(ang), ms = new THREE.Mesh(root.DDLook.softBox(THREE, sl, 0.08, 0.3, 0.02), pad);
      ms.position.set((DMT.slopeEnd + DMT.bedX0) / 2, dmtBedY((DMT.slopeEnd + DMT.bedX0) / 2) - 0.02, sz * (DMT.halfW + 0.15));
      ms.rotation.z = ang; g.add(ms);
    });
    // frame: a box under the bed and a wedge under the mounting zone
    // (one each side under the pads, open in the middle, so the bed can dip without the frame showing through it)
    var sh = new THREE.Shape(), y0 = dmtBedY(DMT.bedX0) - 0.06;
    sh.moveTo(DMT.bedX0, Math.max(DMT.floor, y0)); sh.lineTo(DMT.slopeEnd, -0.06); sh.lineTo(DMT.slopeEnd, DMT.floor); sh.lineTo(DMT.bedX0, DMT.floor);
    [1, -1].forEach(function (sz) {
      var body = new THREE.Mesh(new THREE.BoxGeometry(flatL + 0.24, -DMT.floor - 0.06, 0.3), frame);
      body.position.set(flatMid, (DMT.floor - 0.06) / 2, sz * (DMT.halfW + 0.15)); g.add(body);
      var wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }), frame);
      wedge.position.z = sz > 0 ? DMT.halfW : -(DMT.halfW + 0.3); g.add(wedge);
    });
    // the 30 cm wedge from the frame down to the landing mat, the landing mat with Zones A, B and C, and the
    // additional safety mat behind it
    var matM = root.DDLook.vinyl(THREE, PAD);
    var ws = new THREE.Shape(); ws.moveTo(DMT.bedX1, DMT.floor); ws.lineTo(DMT.bedX1, -0.06); ws.lineTo(DMT.mat0, DMT.mat); ws.lineTo(DMT.mat0, DMT.floor);
    var wm = new THREE.Mesh(new THREE.ExtrudeGeometry(ws, { depth: 1.2, bevelEnabled: false }), matM); wm.position.z = -0.6; wm.receiveShadow = true; g.add(wm);
    g.userData.setMat = landingMat(g, DMT.mat0, DMT.mat, 6, 3, [{ c: 'C', x0: 0, x1: 6, w: 3 }, { c: 'B', x0: 0, x1: 4, w: 2 }, { c: 'A', x0: 0.7, x1: 3.2, w: 1 }]);
    var extra = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 3), matM); extra.position.set(DMT.mat0 + 7, DMT.floor + 0.1, 0); extra.receiveShadow = true; g.add(extra);
    // safety mats beside the double mini (20 cm, 300 x 200 cm) and the 25 m run-up
    [1, -1].forEach(function (sz) { var sm = new THREE.Mesh(new THREE.BoxGeometry(3, 0.2, 2), matM); sm.position.set((DMT.bedX0 + DMT.bedX1) / 2, DMT.floor + 0.1, sz * (DMT.halfW + 0.3 + 1.05)); sm.receiveShadow = true; g.add(sm); });
    var run = new THREE.Mesh(new THREE.BoxGeometry(25, 0.025, RUN.w), new THREE.MeshStandardMaterial({ color: RUN.red, roughness: 0.9 }));
    run.position.set(DMT.bedX0 - 12.5, DMT.floor + 0.0125, 0); run.receiveShadow = true; g.add(run);
    var under = root.DDLook.groundShade(THREE, 11, 3.4, 0.5); under.position.set(4.6, DMT.floor + 0.008, 0); g.add(under);
    g.visible = false; scene.add(g);
    return g;
  }
  // Moves a segment along the track: x from x0 to x1, and its heights by y0 to y1.
  // The x spots are where the feet are: steps are how far they sit in front of the hips (footStep) at each end of a flight.
  function placeSeg(seg, x0, x1, y0, y1, dipX, parts, yaw0, yaw1) {
    var at = seg.at, contact = seg.kind === 'contact';
    var h0 = x0 - footStep(parts, at(0).pose, yaw0).x, h1 = x1 - footStep(parts, at(1).pose, yaw1).x;
    seg.at = function (s) {
      var f = at(s); f.x = contact ? x0 - footStep(parts, f.pose, yaw0).x : lerp(h0, h1, s);
      f.y += lerp(y0, y1, s); f.dipX = dipX; return f;
    };
    if (seg.v0 != null) { seg.v0 += (y1 - y0) / seg.dur; seg.v1 -= (y1 - y0) / seg.dur; }
    return seg;
  }
  // Moves a segment across the apparatus, z from z0 to z1 (off the centre line). While the hands are on the track it holds still.
  function driftSeg(seg, z0, z1) {
    var at = seg.at, sp = seg.sp, hands = sp && sp.off != null, air = hands ? 1 - (sp.off - sp.on) : 1;
    seg.at = function (s) { var f = at(s), k = !hands ? s : (Math.min(s, sp.on) + Math.max(0, s - sp.off)) / air; f.z = (f.z || 0) + lerp(z0, z1, k); return f; };
    return seg;
  }
  /* Double mini poses, from club passes (Dec 2026): the leap off one foot onto the bed, legs apart then together with the arms coming
     up in front, and the finish on the mat: chest down with the arms forward, then up with the arms overhead, and held. */
  P.hurdleOff = { hip: 22, scissor: 44, knee: 34, kd: 26, sh: 28, el: 35, abd: 12, ankle: -60, spine: 4, hipAbd: 0, head: 0 };
  P.hurdle    = { hip: 44, scissor: 14, knee: 36, kd: 6, sh: 62, el: 20, abd: 12, ankle: -45, spine: 8, hipAbd: 0, head: 4 };
  P.hurdleLand = { hip: 50, knee: 34, sh: 118, el: 10, abd: 12, ankle: 0, spine: 6, hipAbd: 0, head: 6 };   // onto the bed sitting back, feet well ahead of the hips
  P.matCrouch = { hip: 58, knee: 66, sh: 92, el: 6, abd: 8, ankle: 18, spine: 12, hipAbd: 0, head: 6 };
  var MAT_LEAN = 34;                                             // how far forward the trunk still is half way through the landing on the mat
  P.matFold   = Object.assign({}, P.matCrouch, { sh: 126 });      // the same out of a fold: the trunk is lower, the arms still point ahead
  P.finish    = { hip: 0, knee: 0, sh: 166, el: 0, abd: 9, ankle: 0, spine: -2, hipAbd: 0, head: -4 };
  // Jump on: off one foot at the end of the run-up, up and forward, and down onto the mounting zone with both feet.
  // Low, long and quick, with the speed of the run: 0.35-0.4 s in elite passes (STS), about 5.5 m/s.
  var HURDLE = { rise: 0.06, len: 2.3 };
  function makeJumpOn(parts, yaw1) {
    var B = parts.B, o = P.hurdleOff, back = (o.hip - o.scissor) * DEG, bk = back - (o.knee - o.kd) * DEG;
    var y0 = DMT.floor + 0.14 + 0.07 + B.thigh * Math.cos(back) + B.shin * Math.cos(bk);       // the pushing foot's toes just leaving the run-up
    var y1 = standHeight(parts, P.hurdleLand) + dmtBedY(DMT.mount), top = Math.max(y0, y1) + HURDLE.rise, tu = Math.sqrt(2 * (top - y0) / G), td = Math.sqrt(2 * (top - y1) / G), dur = tu + td;
    var xEnd = DMT.mount - footStep(parts, P.hurdleLand, yaw1).x;
    return {
      kind: 'flight', dur: dur, v1: G * td,
      at: function (u) {
        var t = u * dur - tu;
        return { y: top - G * t * t / 2, q: orient(lerp(0, yaw1, smooth(u)), 0, 0), pose: poseAt([[0, P.hurdleOff], [0.55, P.hurdle], [1, P.hurdleLand]], u),
          shapeAmount: 0, x: lerp(xEnd - HURDLE.len, xEnd, u), dip: 0 };
      }
    };
  }
  // Arms in a double mini jump: there is only just time for one swing. They stay up through a straight jump, go to the legs or the
  // sides for a shape or a twist, then come forward for the bed or the mat (never back overhead or down behind on the way down).
  function dmtJumpArms(f, straight) {
    var at = f.at, A0 = P.takeoff;
    f.endPose = Object.assign({}, f.endPose, { sh: 95, el: 6 });
    f.at = function (u) {
      var o = at(u), p = Object.assign({}, o.pose), k = range(u, 0.6, 1);
      if (straight) { p.sh = lerp(A0.sh, 150, range(u, 0, 0.5)); p.el = 0; p.abd = lerp(A0.abd, 16, Math.sin(Math.PI * clamp01(u))); }
      else if (u > 0.4) p.sh = Math.min(p.sh, 100);
      p.sh = lerp(p.sh, 95, k); p.el = lerp(p.el, 6, k); o.pose = p; return o;
    };
    return f;
  }
  // A pass: jump on, (a straight spotter jump), each element (the last lands on the mat), then the landing.
  /* Tilts a segment along the travel (degrees, + towards the landing mat) about the feet, so the body keeps moving over them on the
     bed instead of stopping dead. In a flight only the two ends matter, so the correction runs evenly from one to the other. */
  function leanSeg(seg, lean, parts) {
    var at = seg.at, a = new THREE.Vector3(), b = new THREE.Vector3(), flight = seg.kind === 'flight', c0 = null, c1 = null;
    function shift(f, q) { a.copy(ankleLocal(parts.B, f.pose)); b.copy(a).applyQuaternion(q); a.applyQuaternion(f.q); return { x: a.x - b.x, y: a.y - b.y }; }
    function tilt(f, s) { return new THREE.Quaternion().setFromAxisAngle(AX_W, -lean(s) * DEG).multiply(f.q); }
    if (flight) { var f0 = at(0), f1 = at(1); c0 = shift(f0, tilt(f0, 0)); c1 = shift(f1, tilt(f1, 1)); }
    seg.at = function (s) {
      var f = at(s), q = tilt(f, s), c = flight ? { x: lerp(c0.x, c1.x, s), y: lerp(c0.y, c1.y, s) } : shift(f, q);
      f.x += c.x; f.y += c.y; f.q = q; return f;
    };
    return seg;
  }
  // On the bed the hips carry on from the speed they land with (v0) to the speed they leave with (v1), and the legs reach from there
  // to the feet, which stay put. So the hips and the trunk move on smoothly, and only the legs change what they are doing.
  function hipsCarry(seg, B, footX, v0, v1) {
    var at = seg.at, a = at(0), b = at(1), d0 = v0.y - segVel(seg, false).y, d1 = v1.y - segVel(seg, true).y, v = new THREE.Vector3(), inv = new THREE.Quaternion(), e0 = [0, 0], e1 = [0, 0], up0 = 0, up1 = 0, over = 0;
    function place(s) {
      var f = at(s), p = f.pose, footY = f.y + v.copy(ankleLocal(B, p)).applyQuaternion(f.q).y;
      f.x = hermite({ x: a.x, y: 0 }, { x: v0.x, y: 0 }, { x: b.x, y: 0 }, { x: v1.x, y: 0 }, seg.dur, s).x;
      var k = clamp01(2 * s), j = clamp01(2 * s - 1); f.y += seg.dur / 2 * (d0 * k * (1 - k) * (1 - k) + d1 * j * j * (j - 1));
      // never further from the feet than the legs can reach: the heels come up a touch (4 cm at most), then the hips come down
      v.set(0, -0.07, 0).applyQuaternion(f.q); var ax = footX - f.x - v.x, most = (B.thigh + B.shin - 0.0025) * Math.cos(p.hipAbd * DEG), over = f.y + v.y - footY - Math.sqrt(Math.max(0.01, most * most - ax * ax)); var short = Math.max(0, over - lerp(up0, up1, s)), heel = Math.min(0.04, short); f.y -= short - heel; footY += heel;
      v.set(footX - f.x, footY - f.y, 0).applyQuaternion(inv.copy(f.q).invert()); var r = legReach(B, v.x, (v.y + 0.07) / Math.cos(p.hipAbd * DEG)), hip = r[0] - lerp(e0[0], e1[0], s), knee = r[1] - lerp(e0[1], e1[1], s);
      f.pose = Object.assign({}, p, { hip: hip, knee: knee, ankle: p.ankle + p.hip - p.knee - hip + knee - heel / FOOT.len / DEG }); return f;
    }
    place(0); var top = Math.max(0, over); place(1); up1 = Math.max(0, over); up0 = top;
    e0 = [0, 1].map(function (s) { var p = at(s).pose, r = place(s).pose; return [r.hip - p.hip, r.knee - p.knee]; }); e1 = e0[1]; e0 = e0[0];
    seg.at = place; return seg;
  }
  // Seconds on the double mini: straight off the jump on, and between the two skills (0.2 s in the clip, but it looked like a pause:
  // owner, Dec 2026).
  // How long a double mini skill is in the air (s), from elite and club passes in the judge course packs (50 pictures a second, Dec 2026):
  // jumps 0.6-0.75, singles 0.93-1.0, doubles 1.18-1.3 on the mount and 1.13-1.33 on the dismount; triples from an elite pass (NSW 2026).
  // In that order: jump, single, double, triple.
  var DMT_AIR = { mount: [0.65, 1.0, 1.23, 1.35], dismount: [0.78, 1.08, 1.28, 1.43], spotter: [0.65, 0.72, 0.8, 0.8] };
  function dmtScale(h, i, hops) {
    var n = function (el) { return Math.min(3, Math.floor(el.q / 4)); };
    return DMT_AIR[!h.skill ? 'spotter' : i === hops.length - 1 ? 'dismount' : 'mount'][n(h.skill ? h.el : hops[i + 1].el)] / flightTime(Object.assign({}, h.el, { tScale: 1 }));
  }
  // on: the mount (owner, 24 Dec 2026: a tad longer sinking in and out; at 0.1 s with a 5 cm dip it rebounded very suddenly). push: the
  // share of that time coming back up; the bed goes down as far as it takes to leave at the skill's speed (20 cm for a double). reach: how far ahead of the hips the feet land (as seconds of run). fold: when the chest starts to fold for a forward skill (share of the time on the bed).
  var DMT_BED = { on: 0.17, link: 0.15, push: 0.4, reach: 0.1, fold: 0.1 };
  function buildDMTTimeline(elements, parts, passLens, spotters) {
    var segs = [], t = 0, skills = [], breaks = [], touches = [];
    function push(s) { s.t0 = t; t += s.dur; s.t1 = t; segs.push(s); return s; }
    function still(x, y, yaw, pose, dur) {
      var q = orient(yaw, 0, 0);
      return push({ kind: 'contact', dur: dur, at: function () { return { y: y, q: q, pose: pose, shapeAmount: 0, x: x, dip: 0 }; } });
    }
    var k = 0;
    (passLens && passLens.length ? passLens : [elements.length]).forEach(function (n, pi) {
      var pass = elements.slice(k, k + n); k += n;
      if (!pass.length) return;
      // The athlete always faces the double mini to mount. A backward first element is a spotter element:
      // a straight spotter jump (no turn: on double mini a half turn is a skill) into the spotter zone comes first.
      // Travel is always along the track; the facing comes only from the skills' own twists.
      var spot = pass[0].dir !== 'F', yaw = 0;      // backward or a jump: spotter element
      var j = push(makeJumpOn(parts, yaw)), vIn = j.v1, vLand, pose = P.hurdleLand, x = DMT.mount;
      // where it lands (DDRules.landingSpot), the middle of Zone A if it isn't given; a landing off to the side starts to drift on the bed
      var spotAt = pass[pass.length - 1].land, landX = spotAt ? DMT.mat0 + spotAt.x : DMT.land, landZ = spotAt ? spotAt.z : 0, z = 0;
      // a backward spotter element is done on the spot in the spotter zone (no reverse travel); only the dismount travels
      var hops = pass.map(function (el, i) { return { el: el, skill: true, x1: i === pass.length - 1 ? landX : spot ? DMT.spotIn + 0.05 : DMT.spot }; });
      if (spot) hops.unshift({ el: { q: 0, tw: [0], dir: 'N', shape: '', from: 'feet', to: 'feet' }, skill: false, x1: DMT.spotIn });
      var foldIn = 0, spin = 0, run = null, legs = parts.B.thigh + parts.B.shin + 0.07, vx = 0;          // vx: speed along the track (m/s) as the feet touch
      vx = HURDLE.len / j.dur;                                 // the run carries on over the feet: they land ahead of the hips
      leanSeg(j, (function (p) { return function (s) { return p * s; }; })(-vx * DMT_BED.reach / 2 / legs / DEG), parts); run = segVel(j, true);
      function hopTime(h, i) { return flightTime(Object.assign({}, h.el, { tScale: dmtScale(h, i, hops) })); }
      hops.forEach(function (h, i) {
        var el = h.el, lastEl = i === hops.length - 1, x1 = h.x1;
        var yb0 = dmtBedY(x), yb1 = lastEl ? DMT.mat : dmtBedY(x1);
        var fe = {}; for (var key in el) fe[key] = el[key];
        fe.tScale = dmtScale(h, i, hops);
        if (h.skill) { fe.fold = { off: true, first: 20, land: FOLD.land }; fe.n = i + 1; fe.quick = true; }
        var f = makeFlight(fe, yaw, parts), turns = el.q >= 4, way = Math.cos(yaw * DEG);
        if (el.q === 0) dmtJumpArms(f, !h.skill);
        placeSeg(f, x, x1, yb0, yb1, x, parts, yaw, f.endYaw);
        // the hips carry on over the feet: behind them at touchdown, ahead at take-off, at the speed of the flights either side; and the trunk is
        // folded over them where it can see the bed, or to leave forwards (FOLD)
        var bed = i === 0 ? DMT_BED.on : DMT_BED.link, vNext = (x1 - x) / hopTime(h, i), tip = bed / 2 / legs / DEG;
        var inA = (i === 0 ? -vx * DMT_BED.reach / 2 / legs / DEG : -vx * tip) + foldIn, outA = vNext * tip;
        if (turns) outA = el.dir === 'F' ? outA + f.foldOff * way : way * Math.min(-BACK_OFF, way * outA);
        var folded = f.foldLand * Math.cos(f.endYaw * DEG), landA = (lastEl ? 0 : -vNext * DMT_BED.link / 2 / legs / DEG) + folded, lean = flightLean(outA, landA);
        if (turns) f.solve(lean); leanSeg(f, lean, parts); truePath(f, parts.B, 'feet', 'feet');
        var c = placeSeg(makeContact(pose, 'feet', yaw, true, parts, bed, false, vIn, f.v0, f.startPose, i === 0 ? DMT_BED.push * bed * f.v0 / 2 : 0, false, f.go), x, x, yb0, yb0, x, parts, yaw, yaw);
        // one turn through the bed: at the speed it lands with, to the speed it leaves with (the contact is too short to stop and start again)
        leanSeg(c, (function (p0, m0, p1, m1) { return function (s) { return hermite({ x: p0, y: 0 }, { x: m0, y: 0 }, { x: p1, y: 0 }, { x: m1, y: 0 }, 1, s).x; }; })(inA, i === 0 ? -3 * inA : spin * bed, outA, tipSpeed(f) * bed), parts);
        spin = tipSpeed(f, 1); hipsCarry(c, parts.B, x, run, segVel(f, false)); run = segVel(f, true);
        var zNext = lastEl ? landZ : Math.max(-0.15, Math.min(0.15, landZ * 0.25)) * (i + 1) / (hops.length - 1);
        push(driftSeg(c, z, z)); vx = vNext;
        push(driftSeg(f, z, zNext)); z = zNext;
        if (h.skill) skills.push({ start: c.t0, end: f.t1, el: el });
        foldIn = folded; yaw = f.endYaw; pose = f.endPose; vIn = f.v1; x = x1; vLand = segVel(f, true);
      });
      // landing on the mat: the feet stay on top of it and the legs take the landing (the same model as tumbling)
      var land = makeTumContact(parts, x, DMT.mat, yaw, { lean: foldIn, pose: pose, spin: spin }, { lean: 0, midLean: MAT_LEAN * Math.cos(yaw * DEG), pose: P.finish, mid: foldIn ? P.matFold : P.matCrouch, armsBy: 0.17 }, 1.2, ankleHeight(pose));
      land.vIn = vLand; land.vOut = { x: 0, y: 0 }; land.absorb = 0.22; land.sink = 0.22; keepToesUp(land, parts.B, DMT.mat);
      push(driftSeg(land, z, z));
      var stood = driftSeg(still(x - footStep(parts, P.finish, yaw).x, standHeight(parts, P.finish) + DMT.mat, yaw, P.finish, 0.7), z, z);
      var press = { x: x, z: z, t0: land.t0, t1: stood.t1, d: GIVE.mat, mat: true }; land.press = press; giveSeg(land, press); touches.push(giveSeg(stood, press));
      breaks.push(t - 0.02);                                  // pause while still standing on the mat
    });
    breaks.pop();                                            // no stop after the last pass
    return { segs: segs, total: t, skills: skills, breaks: breaks, touches: touches };
  }


  /* ---------- Tumbling ----------
     Travel is along +x down a 25 m track (x 0 to 25, surface y 0), into a landing mat (x 25 to 31). The judges
     sit side-on. Modelled from side-on video of a good pass (round-off, flic-flacs, full back, Dec 2026):
     - Every take-off leaves leaning into the travel and every landing arrives with the feet ahead of the hips,
       so the rebounds link: lean is the body's tilt from upright towards the travel (+) or away from it (-).
     - Speeds (elite passes in the judge course packs, frame by frame, Dec 2026): 0.13 s on the feet between skills, a whip 0.38-0.48 s in
       the air, a flic 0.34-0.38 s, so a whip takes a little longer than a flic; hips travel at a steady 5-6 m/s all the way.
     - Round-off, flic-flac and front handspring go through the hands: a short flight onto the hands, about
       0.2 s on them (the hands stay put and the body swings over them), then a quick snap-down to the feet.
     - A flic-flac leaves from a sit-back with the body laid right back and arched, arms overhead; the snap-down
       lands chest forward, hips piked, feet ahead. A whip is the same shape with no hands, and snaps its legs down first,
       landing with the chest nearly level. On the track the arms sweep up once, from under the chest to overhead.
     - Feet stay planted on the track through each rebound, and the body pivots over them. */
  // WGYM Apparatus Norms TRA 3: track 25 m x 2 m, 30 cm high; edge lines 150 cm apart (outside to outside) and a centre
  // line, all 5 cm; landing mat 600 x 300 cm level with the track, landing zone 400 x 200 cm; run-up 10 m.
  var TUMT = { len: 25, halfW: 1.0, lineHalf: 0.75, mat0: 25, mat1: 31, matH: 0, floor: -0.3, footY: 0.045, handY: 0.085 };   // handY: wrist height with the palm flat on the track
  P.hands     = { hip: -12, knee: 0,  sh: 182, el: 0,  abd: 6,  ankle: -70, spine: -26, hipAbd: 0, head: -25 };   // arched over the hands
  P.flicOff   = { hip: -18, knee: 8,  sh: 172, el: 0,  abd: 8,  ankle: -70, spine: -32, hipAbd: 0, head: -15 };   // toe-off: laid back, arched
  P.flicOn    = { hip: -30, knee: 34, sh: 182, el: 0,  abd: 6,  ankle: -70, spine: -38, hipAbd: 0, head: -30 };   // hands down in a big arch, knees soft and trailing (clips)
  P.flicReach = { hip: -30, knee: 26, sh: 180, el: 0,  abd: 8,  ankle: -65, spine: -46, hipAbd: 0, head: -35 };   // reaching back for the track
  P.flicSit   = { hip: 38, knee: 42,  sh: 132, el: 8,  abd: 8,  ankle: 0,   spine: 4,   hipAbd: 0, head: 8 };   // a quick sit back before a flic
  P.push      = { hip: 38, knee: 2,  sh: 170, el: 0,  abd: 6,  ankle: -60, spine: -10, hipAbd: 0, head: -10 };   // shoulders push off the track
  P.snap      = { hip: 70, knee: 8,  sh: 150, el: 0,  abd: 8,  ankle: -30, spine: 16,  hipAbd: 0, head: 18 };   // snap-down: piked, legs driven under
  P.snapLand  = { hip: 38, knee: 12, sh: 98,  el: 10, abd: 10, ankle: 0,   spine: 14,  hipAbd: 0, head: 15 };   // feet down, chest forward
  P.whipLand  = Object.assign({}, P.snapLand, { hip: 46, sh: 88 });   // a whip lands with the chest nearly level
  P.block     = { hip: 26, knee: 30, sh: 132, el: 10, abd: 8,  ankle: 0,   spine: 6,   hipAbd: 0, head: 5 };   // rebound into a somersault
  P.whipSnap  = { hip: 88, knee: 8,  sh: 78,  el: 6,  abd: 12, ankle: -30, spine: 16,  hipAbd: 0, head: 12 };   // the same out of a whip: the arms come down past the chest
  P.whip      = { hip: -28, knee: 6, sh: 92,  el: 10, abd: 14, ankle: -60, spine: -36, hipAbd: 0, head: -30 };
  P.reachFwd  = { hip: 46, knee: 10, sh: 176, el: 0,  abd: 6,  ankle: -40, spine: 8,   hipAbd: 0, head: -10 };   // reaching forward for the track
  P.archLand  = { hip: 8,  knee: 18, sh: 172, el: 0,  abd: 8,  ankle: 0,   spine: -14, hipAbd: 0, head: -12 };   // front handspring lands arched, arms up
  P.roundOn   = { hip: 0, knee: 0, sh: 176, el: 0, abd: 6, ankle: -70, spine: -4, hipAbd: 0, head: -18 };   // round-off: a long, straight body over the hands
  [P.hands, P.push, P.flicOn, P.roundOn].forEach(function (p) { p.curl = -95; }); P.flicReach.curl = -70; P.reachFwd.curl = -60;   // palms on the track, fingers back
  [P.snapLand, P.block, P.flicSit, P.whip, P.whipSnap, P.whipLand].forEach(function (p) { p.palm = 55; p.curl = 10; });
  var LEAN = { salto: { off: 12, land: -22 }, last: -14 };

  function buildTUM(scene) {
    var g = new THREE.Group();
    var trackM = root.DDOutfit.underShade(THREE, new THREE.MeshStandardMaterial({ color: PAD, roughness: 0.8 })), lineM = root.DDOutfit.underShade(THREE, new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.8 }));
    var track = new THREE.Mesh(new THREE.BoxGeometry(TUMT.len, -TUMT.floor, TUMT.halfW * 2, 250, 1, 14), trackM), soft = [track.geometry];
    track.geometry.translate(TUMT.len / 2, TUMT.floor / 2, 0); track.receiveShadow = true; g.add(track);
    // markings: the centre line, and the two edge lines that mark the outer edge of the performing area
    [-1, 0, 1].forEach(function (sz) {
      var l = new THREE.Mesh(new THREE.PlaneGeometry(TUMT.len, 0.05, 250, 1), lineM); l.geometry.rotateX(-Math.PI / 2);
      l.geometry.translate(TUMT.len / 2, 0.004, sz * (TUMT.lineHalf - 0.025)); soft.push(l.geometry); g.add(l);
    });
    g.userData.setTrack = softTop(soft, false);
    var run = new THREE.Mesh(new THREE.BoxGeometry(10, -TUMT.floor, RUN.w), new THREE.MeshStandardMaterial({ color: RUN.red, roughness: 0.9 }));
    run.position.set(-5, TUMT.floor / 2, 0); run.receiveShadow = true; g.add(run);
    // side matting (thin, 1 m wide) along the track and run-up
    var sideM = new THREE.MeshStandardMaterial({ color: 0x26354d, roughness: 0.95 });
    [1, -1].forEach(function (sz) { [[0, TUMT.len, TUMT.halfW], [-10, 0, RUN.w / 2]].forEach(function (m) {
      var sm = new THREE.Mesh(new THREE.BoxGeometry(m[1] - m[0], 0.04, 1), sideM); sm.position.set((m[0] + m[1]) / 2, TUMT.floor + 0.02, sz * (m[2] + 0.5)); sm.receiveShadow = true; g.add(sm);
    }); });
    // the landing mat (level with the track) with its 400 x 200 cm landing zone, and the additional safety mat behind
    g.userData.setMat = landingMat(g, TUMT.mat0, TUMT.matH, TUMT.mat1 - TUMT.mat0, 3, [{ c: 'C', x0: 0, x1: 6, w: 3 }, { c: 'B', x0: 0, x1: 4, w: 2 }]);
    var under = new THREE.Mesh(new THREE.BoxGeometry(TUMT.mat1 - TUMT.mat0, -TUMT.floor - 0.3 + 0.001, 3), sideM);
    if (-TUMT.floor > 0.3) { under.position.set((TUMT.mat0 + TUMT.mat1) / 2, (TUMT.floor + TUMT.matH - 0.3) / 2, 0); g.add(under); }
    var extra = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 3), root.DDLook.vinyl(THREE, PAD));
    extra.position.set(TUMT.mat1 + 1, TUMT.floor + 0.1, 0); extra.receiveShadow = true; g.add(extra);
    var shade = root.DDLook.groundShade(THREE, TUMT.mat1 + 12, 3.6, 0.5); shade.position.set((TUMT.mat1 - 8) / 2, TUMT.floor + 0.008, 0); g.add(shade);
    g.visible = false; scene.add(g);
    return g;
  }
  // Where the hand and the ankle sit from the hip root for a pose (root frame, metres): the same chain as applyPose.
  function rotZ(x, y, a) { var c = Math.cos(a * DEG), s = Math.sin(a * DEG); return [x * c - y * s, x * s + y * c]; }
  function ankleLocal(B, p) {
    var ca = Math.cos(p.hipAbd * DEG), a = (p.hip - p.knee) * DEG;
    return new THREE.Vector3(B.thigh * Math.sin(p.hip * DEG) + B.shin * Math.sin(a), -0.07 - (B.thigh * Math.cos(p.hip * DEG) + B.shin * Math.cos(a)) * ca, 0);
  }
  function handLocal(B, p) {
    var mid = B.torso * SPINE_MID, ca = Math.cos(p.abd * DEG), x = B.upper * Math.sin(p.sh * DEG) + B.fore * Math.sin((p.sh + p.el) * DEG);
    var y = B.torso - 0.06 - mid + shrug(p, 0)[0] - (B.upper * Math.cos(p.sh * DEG) + B.fore * Math.cos((p.sh + p.el) * DEG)) * ca;
    var r = rotZ(x, y, -p.spine * SPINE_K);                         // the upper back bends...
    r = rotZ(r[0], r[1] + mid, -p.spine * SPINE_K);                  // ...on the lower back
    return new THREE.Vector3(r[0], r[1] - 0.07, 0);
  }
  var AX_W = new THREE.Vector3(0, 0, 1);
  // The orientation for a facing (yaw 0: towards the travel) with the body tilted by lean degrees.
  function leanQ(yaw, lean) { return new THREE.Quaternion().setFromAxisAngle(AX_W, -lean * DEG).multiply(orient(yaw, 0, 0)); }
  // Hip root that puts a body point (local vector) on a world spot.
  function rootFor(spotX, spotY, local, q) { var v = local.clone().applyQuaternion(q); return { x: spotX - v.x, y: spotY - v.y }; }
  function poseAt(keys, u) {                                // keys: [[u, pose], ...], eased between
    for (var i = 1; i < keys.length; i++) if (u <= keys[i][0]) return lerpPose(keys[i - 1][1], keys[i][1], range(u, keys[i - 1][0], keys[i][0]));
    return keys[keys.length - 1][1];
  }
  // A smooth path from p0 to p1 over T seconds that leaves at velocity v0 and arrives at v1 (cubic Hermite), so
  // speed and direction carry across from one phase to the next with no jolt.
  function hermite(p0, v0, p1, v1, T, s) {
    var s2 = s * s, s3 = s2 * s, a = 2 * s3 - 3 * s2 + 1, b = s3 - 2 * s2 + s, c = -2 * s3 + 3 * s2, d = s3 - s2;
    return { x: a * p0.x + b * T * v0.x + c * p1.x + d * T * v1.x, y: a * p0.y + b * T * v0.y + c * p1.y + d * T * v1.y };
  }
  // A segment's velocity (m/s, x and y) as it starts (end false) or finishes (end true), from its own path.
  function segVel(seg, end) {
    var e = 0.002, a = seg.at(end ? 1 - e : 0), b = seg.at(end ? 1 : e);
    return { x: (b.x - a.x) / (e * seg.dur), y: (b.y - a.y) / (e * seg.dur) };
  }
  // Legs reaching a foot spot (root frame, metres) for a hip-root pose: [hip, knee] degrees (two-joint reach).
  function legReach(B, dx, dy) {
    var Tt = B.thigh, Sh = B.shin, D = Math.max(Math.abs(Tt - Sh) + 0.01, Math.min(Tt + Sh - 0.002, Math.hypot(dx, dy)));
    var to = Math.atan2(dx, -dy), a = Math.acos(Math.max(-1, Math.min(1, (Tt * Tt + D * D - Sh * Sh) / (2 * Tt * D))));
    var k = Math.PI - Math.acos(Math.max(-1, Math.min(1, (Tt * Tt + Sh * Sh - D * D) / (2 * Tt * Sh))));
    return [(to + a) / DEG, k / DEG];
  }
  function curveAt(keys, u) {                               // keys: [[u, value], ...], smooth (cubic) through them
    var n = keys.length, i = 1; while (i < n - 1 && u > keys[i][0]) i++;
    var a = keys[i - 1], b = keys[i], h = b[0] - a[0], t = clamp01((u - a[0]) / h);
    function slope(k) {
      var s1 = k > 0 ? (keys[k][1] - keys[k - 1][1]) / (keys[k][0] - keys[k - 1][0]) : null;
      var s2 = k < n - 1 ? (keys[k + 1][1] - keys[k][1]) / (keys[k + 1][0] - keys[k][0]) : null;
      return s1 == null ? s2 : s2 == null ? s1 : (s1 + s2) / 2;
    }
    var m0 = slope(i - 1) * h, m1 = slope(i) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * m1;
  }

  /* The special elements. rot: body angle keys (degrees of the turn over, start = take-off lean, 360 less the
     landing lean at the end); hand / land: where the hands and feet come down, metres along from the take-off;
     the hands are on the track from u = on to u = off. */
  var TUM_SP = {
    F: { dur: 0.37, on: 0.28, off: 0.73, hand: 1.28, land: 2.45, off0: 44, land0: -42,
      rot: [[0, 44], [0.14, 94], [0.28, 134], [0.5, 168], [0.73, 206], [1, 318]],
      poses: function () { return [[0, P.flicOff], [0.19, P.flicReach], [0.28, P.flicOn], [0.38, P.flicOn], [0.6, P.hands], [0.76, P.push], [0.88, P.snap], [1, P.snapLand]]; } },
    // hands on for about 0.12 s, a quick punch (owner, 24 Dec 2026: they looked stuck to the track)
    '(': { dur: 0.43, on: 0.32, off: 0.6, hand: 1.2, lunge: true, land: 2.4, off0: 40, land0: -42,
      rot: [[0, 40], [0.32, 150], [0.46, 178], [0.6, 198], [1, 318]],
      poses: function () { return [[0, P.reachFwd], [0.32, P.roundOn], [0.48, P.roundOn], [0.62, P.push], [0.8, P.snap], [1, P.snapLand]]; } },
    H: { dur: 0.46, on: 0.22, off: 0.54, hand: 1.45, land: 2.75, off0: 22, land0: -26,
      rot: [[0, 22], [0.22, 132], [0.42, 180], [0.54, 205], [1, 334]],
      poses: function () { return [[0, P.takeoff], [0.18, P.reachFwd], [0.26, P.hands], [0.46, P.hands], [0.62, P.archLand], [1, P.archLand]]; } },
    '^': { dur: 0.44, land: 3.1, off0: 44, land0: -50,
      rot: [[0, 44], [0.3, 122], [0.52, 178], [0.72, 226], [1, 310]],
      poses: function () { return [[0, P.flicOff], [0.38, P.whip], [0.52, P.whip], [0.82, P.whipSnap], [1, P.whipLand]]; } }
  };
  function tumTravel(el, last) {
    if (el.sp) return TUM_SP[el.sp].land;
    var n = Math.floor(el.q / 4);
    return (n === 1 ? 2.3 : 2.9) + (last ? 0.4 : 0);
  }
  // A special element as a flight segment, with x and y set for take-off feet at (x0, 0) and landing feet at (x0 + land, y1).
  function makeTumSpecial(el, yaw, parts, x0, y1) {
    var S = TUM_SP[el.sp], B = parts.B, sp = el.sp, fwd = sp === '(' || sp === 'H', sg = fwd ? -1 : 1, whip = sp === '^';
    var keys = S.poses(), endYaw = sp === '(' ? (yaw + 180) % 360 : yaw, D = S.dur, rot = S.rot, hand = S.hand;
    function turned(u) { return sp === '(' ? 180 * range(u, S.on - 0.08, S.off + 0.08) : 0; }
    // A whip is all in the air, so its turn is worked out like a somersault's: quicker or slower as the arms and legs move, never by itself.
    if (whip) {
      var NW = 48, Wt = [], turnL = 0, thin = 0, cumT = [0], wi; for (wi = 0; wi <= NW; wi++) Wt.push(weigh(B, poseAt(keys, wi / NW)));
      for (wi = 0; wi <= NW; wi++) { var lo = Math.max(0, wi - 1), hi = Math.min(NW, wi + 1), step = (wi === 0 || wi === NW ? 0.5 : 1) * D / NW; Wt[wi].h = limbTurn(Wt[lo], Wt[hi], Wt[wi], (hi - lo) * D / NW); turnL += step * Wt[wi].h / Wt[wi].I; thin += step / Wt[wi].I; }
      var Lw = ((rot[rot.length - 1][1] - rot[0][1]) * DEG + turnL) / thin, rate = Wt.map(function (w) { return (Lw - w.h) / w.I / DEG; });
      for (wi = 1; wi <= NW; wi++) cumT.push(cumT[wi - 1] + (rate[wi - 1] + rate[wi]) / 2 * D / NW);
      rot = cumT.map(function (x, k) { return [k / NW, S.rot[0][1] + x]; });
    }
    var steady = null;                                         // flic and round-off: the turn over the hands, set so the hips cross at a steady speed
    function q(u) {
      var psi = turned(u);
      if (steady && u > S.on && u < S.off) return orient(yaw, sg * steady(u), psi);
      return orient(yaw, sg * curveAt(rot, u), psi);
    }
    function pose(u) {
      var p = poseAt(keys, u);
      if (sp === '(') {
        // legs stay under the body while it tips onto the hands (hips bend as the chest goes down), then kick over
        var kick = range(u, S.on, S.on + 0.16), down = P.reachFwd.hip + 0.6 * (curveAt(rot, Math.min(u, S.on)) - rot[0][1]);
        // one leg leads over the hands (from hand contact); the feet are back together before the snap-down
        p = Object.assign({}, p, { hip: lerp(down, p.hip, kick), scissor: 34 * Math.sin(Math.PI * range(u, S.on, S.off - 0.04)),   // together before the hands leave
          abd: p.abd * (1 - 2 * range(u, 0.05, S.on) * (1 - range(u, S.off, 0.95))) });   // hands close together on the track, so both stay on it as the body turns
      }
      return Object.assign({}, p, { shut: S.lunge ? range(u, S.on, S.off) * airborne(u * D, D) : airborne(u * D, D) });
    }
    var footY = TUMT.footY, xL = x0 + S.land;
    // A round-off is a lunge: the feet stay down while the body tips over until the hands reach the track.
    function feetDown(u) { return rootFor(x0, footY, ankleLocal(B, pose(u)), q(u)); }
    if (sp === 'F' || sp === '(') {
      var hipX = function (ang, u) { return x0 + hand - handLocal(B, pose(u)).applyQuaternion(orient(yaw, sg * ang, turned(u))).x; };
      var aOn = curveAt(rot, S.on), aOff = curveAt(rot, S.off), xa = hipX(aOn, S.on), xb = hipX(aOff, S.off);
      steady = function (u) {
        var want = lerp(xa, xb, (u - S.on) / (S.off - S.on)), lo = aOn - 20, hi = aOff + 20;
        for (var it = 0; it < 22; it++) { var m = (lo + hi) / 2; if (hipX(m, u) < want) lo = m; else hi = m; }
        return (lo + hi) / 2;
      };
    }
    var r0 = rootFor(x0, footY + (S.lunge ? 0 : HEEL.up), ankleLocal(B, pose(0)), q(0)), r1 = rootFor(xL, y1 + footY, ankleLocal(B, pose(1)), q(1));
    function onHands(u) { return rootFor(x0 + hand, TUMT.handY, handLocal(B, pose(u)), q(u)); }
    function flightY(a, b, u0, u1, u) {                       // a ballistic arc between two roots
      var T = (u1 - u0) * D, t = (u - u0) * D, s = T > 0 ? t / T : 1;
      return { x: lerp(a.x, b.x, s), y: lerp(a.y, b.y, s) + G / 2 * t * (T - t) };
    }
    var rA = whip ? null : onHands(S.on), rB = whip ? null : onHands(S.off), e = 0.004, vA, vB, vT, vL, vLu;
    if (!whip) {
      // speeds on the hands as they land and as they leave; the flights onto and off the hands are smooth paths
      // that join those speeds, so there is no jolt at hand contact or release
      var a1 = onHands(S.on + e), b0 = onHands(S.off - e);
      vA = { x: (a1.x - rA.x) / (e * D), y: (a1.y - rA.y) / (e * D) }; vB = { x: (rB.x - b0.x) / (e * D), y: (rB.y - b0.y) / (e * D) };
      var T1 = S.on * D, T2 = (1 - S.off) * D;
      vT = { x: (rA.x - r0.x) / T1 * 1.4 - vA.x * 0.4, y: (rA.y - r0.y) / T1 + G * T1 / 2 };      // take-off speed
      vL = { x: (r1.x - rB.x) / T2 * 1.15, y: (r1.y - rB.y) / T2 - G * T2 / 2 };      // landing speed
      if (S.lunge) { var f1 = feetDown(e); vLu = { x: (f1.x - r0.x) / (e * D), y: (f1.y - r0.y) / (e * D) }; }
    }
    var flight = {
      kind: 'flight', dur: D, endYaw: endYaw, endPose: keys[keys.length - 1][1], endLean: S.land0, absX: true, sp: S,
      at: function (u) {
        var r;
        if (whip) r = { x: lerp(r0.x, r1.x, u), y: lerp(r0.y, r1.y, u) };   // and gravity's curve from truePath
        else if (u < S.on && S.lunge) {                       // the lunge: feet down, easing into the speed on the hands
          var fd = feetDown(u), hm = hermite(r0, vLu, rA, vA, S.on * D, u / S.on), w = range(u, S.on * 0.45, S.on);
          r = { x: lerp(fd.x, hm.x, w), y: lerp(fd.y, hm.y, w) };
        }
        else if (u < S.on) r = hermite(r0, vT, rA, vA, S.on * D, u / S.on);
        else if (u <= S.off) r = onHands(u);
        else r = hermite(rB, vB, r1, vL, (1 - S.off) * D, (u - S.off) / (1 - S.off));
        return { x: r.x, y: r.y, q: q(u), pose: pose(u), shapeAmount: 0, dip: 0 };
      }
    };
    return whip ? truePath(flight, B, 'feet', 'feet') : flight;
  }
  // A somersault: the trampoline flight, laid on a lean from take-off to landing and placed between the feet spots.
  function makeTumSalto(el, yaw, parts, x0, x1, y1, lean0, lean1, last) {
    var fe = {}; for (var k in el) fe[k] = el[k];
    var n = Math.floor(el.q / 4);
    // Tumbling is lower and quicker than trampoline: singles about 0.65 s in the air (longer with more twist), doubles about 1 s. A tucked
    // or piked single gets a little longer than in the clips (0.55-0.6 s), so its shape can be judged.
    var ht = 0; (el.tw || []).forEach(function (w) { ht += w; });
    fe.tScale = n === 1 ? (el.shape === '/' || ht >= 2 ? 0.41 : 0.47) + 0.02 * Math.max(0, ht - 2) : n === 2 ? 0.62 : 0.68;
    fe.quick = true; if (last) fe.fold = { land: FOLD.tum, ahead: 12 };          // the feet come down ahead of the hips, which carry on over them
    var f = makeFlight(fe, yaw, parts), at = f.at, B = parts.B;
    if (f.foldLand) lean1 = f.foldLand * Math.cos(f.endYaw * DEG);
    var tip = flightLean(lean0, lean1), lean = function (u) { return new THREE.Quaternion().setFromAxisAngle(AX_W, -tip(u) * DEG); };
    f.solve(tip);
    var a0 = at(0), a1 = at(1), q0 = lean(0).multiply(a0.q), q1 = lean(1).multiply(a1.q);
    var r0 = rootFor(x0, TUMT.footY + HEEL.up, ankleLocal(B, a0.pose), q0), r1 = rootFor(x1, y1 + TUMT.footY, ankleLocal(B, a1.pose), q1);
    f.absX = true; f.endLean = lean1;
    f.at = function (u) {
      var a = at(u); a.x = lerp(r0.x, r1.x, u); a.y = lerp(r0.y, r1.y, u); a.q = lean(u).multiply(a.q); a.dip = 0; return a;
    };
    return truePath(f, B, 'feet', 'feet');
  }
  // One turn from p0 to p1 degrees, starting at v0 and ending at v1 (degrees a second): it eases from the first speed (over wIn seconds) to one steady
  // speed and up again to the last (over wOut), so it never stops half way.
  function turnThrough(p0, v0, p1, v1, dur, wIn, wOut) {
    var v = (p1 - p0 - v0 * wIn / 3 - v1 * wOut / 3) / (dur - wIn / 3 - wOut / 3);
    return function (t) { var k = clamp01(1 - t / wIn), j = clamp01(1 - (dur - t) / wOut); return p0 + v * t + (v0 - v) * wIn / 3 * (1 - k * k * k) + (v1 - v) * wOut / 3 * j * j * j; };
  }
  var HEEL = { up: 0.09, share: 0.45 };                        // pushing off the track the heels come up, so the last touch is the toes: how far (m), over how much of the contact
  // The rebound between elements: feet planted at x, the body swinging from the landing lean to the take-off lean.
  // h0: how high the ankles are as the feet touch down (they settle flat), when that differs from flat feet.
  function makeTumContact(parts, x, y, yaw, from, to, dur, h0) {
    var B = parts.B, fy = y + TUMT.footY, fy0 = y + (h0 || TUMT.footY);
    var leans = [[0, from.lean], [0.5, to.midLean == null ? lerp(from.lean, to.lean, 0.45) : to.midLean], [1, to.lean]], wIn = Math.min(0.15, 0.3 * dur);
    var way0 = (curveAt(leans, 0.01) - from.lean) / 0.01 / dur;
    var through = to.spin != null ? turnThrough(from.lean, from.spin == null ? (to.lean - from.lean) / dur : from.spin, to.lean, to.spin, dur, 0.04, 0.06) : null, rise = to.heel || 0;
    function ground(s) { var k = clamp01((s - 1 + HEEL.share) / HEEL.share); return lerp(fy0, fy, range(s, 0, 0.2)) + rise * k * k; }   // how high the ankles are
    function base(s) {
      var pose = s < 0.5 ? lerpParts(from.pose, to.mid, range(s, 0, 0.5), range(s, 0, to.armsBy || 0.5)) : lerpPose(to.mid, to.pose, range(s, 0.5, 1));
      // the body lands still turning and leaves already turning (spin: degrees a second), so nothing stops or starts at the joins
      var lean = through ? through(s * dur) : curveAt(leans, s), k = clamp01(s * dur / wIn);
      if (!through && from.spin != null) lean += (from.spin - way0) * wIn * k * (1 - k) * (1 - k);
      return { pose: pose, q: leanQ(yaw, lean) };
    }
    var b0 = base(0), b1 = base(1), p0 = rootFor(x, fy0, ankleLocal(B, b0.pose), b0.q), p1 = rootFor(x, fy + rise, ankleLocal(B, b1.pose), b1.q);
    var inv = new THREE.Quaternion(), v = new THREE.Vector3(), push = null;
    // tumblers rebound off nearly straight legs: the hips ride high enough that the knees never bend past `bend`
    function ride(s) {
      var r = hermite(p0, seg.vIn, p1, seg.vOut, dur, s); if (!seg.bend) return r;
      var K = seg.bend + 8, ky = B.thigh * B.thigh + B.shin * B.shin + 2 * B.thigh * B.shin * Math.cos(K * DEG), at = new THREE.Vector3(0, -0.07, 0).applyQuaternion(base(s).q);   // ky: hip to ankle, squared
      var jx = r.x + at.x - x, up = ground(s) + Math.sqrt(Math.max(0.01, ky - jx * jx)) - at.y - r.y;
      var soft = 0.06 * 4 * s * (1 - s) + 1e-6; r.y += up > soft ? up : up < -soft ? 0 : (up + soft) * (up + soft) / (4 * soft); return r;   // eased in: no corner in the path
    }
    var seg = { kind: 'contact', dur: dur, absX: true, at: function (s) {
      var b = base(s), pose = b.pose;
      if (seg.vIn && seg.vOut) {
        // the hips carry on from the landing speed to the take-off speed; the knees and hips bend to keep the feet put
        var r;
        if (seg.absorb) {                                     // landing: sink into the mat with the landing speed, then stand
          var ta = seg.absorb, pa = { x: p0.x + seg.vIn.x * ta * 0.3, y: Math.max(p1.y - (seg.sink || 0.32), p0.y + seg.vIn.y * ta * 0.3) };
          // on a mat (seg.press) the first of the fall goes into the mat, so the legs don't have to fold all at once
          var dent = seg.press ? giveAt(seg.press, seg.t0 + s * dur) : 0, end = p1; if (seg.press) { pa.y -= seg.press.d; end = { x: p1.x, y: p1.y - GIVE.press }; }
          r = s * dur < ta ? hermite(p0, seg.vIn, pa, { x: 0, y: 0 }, ta, s * dur / ta) : hermite(pa, { x: 0, y: 0 }, end, seg.vOut, dur - ta, (s * dur - ta) / (dur - ta)); r.y += dent;
        } else {
          r = ride(s);
          if (s > 0.6 && seg.bend) {                           // then one push off the track, up to the speed of the flight
            push = push || [ride(0.6).y, (ride(0.6).y - ride(0.59).y) / 0.01 / dur]; r.y = hermite({ x: 0, y: push[0] }, { x: 0, y: push[1] }, { x: 0, y: p1.y }, { x: 0, y: seg.vOut.y }, 0.4 * dur, (s - 0.6) / 0.4).y;
          }
        }
        inv.copy(b.q).invert(); v.set(x - r.x, ground(s) - r.y, 0).applyQuaternion(inv);
        var lr = legReach(B, v.x, v.y + 0.07);
        pose = Object.assign({}, pose, { hip: lr[0], knee: lr[1] });
        if (seg.absorb) pose = balance(pose, s * dur, dur, false);
        return { x: r.x, y: r.y, q: b.q, pose: pose, shapeAmount: 0, dip: 0 };
      }
      var rr = rootFor(x, ground(s), ankleLocal(B, pose), b.q);
      return { x: rr.x, y: rr.y, q: b.q, pose: pose, shapeAmount: 0, dip: 0 };
    } };
    return seg;
  }
  // In flight the feet never pass through the track or bed (a snap-down, a cody or a swivel swings them close to it): the
  // body rides a little higher there. The extra height is worked out for the whole flight first (the most needed nearby,
  // then averaged), so it comes and goes smoothly. None while the hands are on the track, or at take-off and landing.
  function keepFeetUp(seg, B) {
    var at = seg.at, sp = seg.sp, N = 100, W = 8, need = [], lift = [], any = false, i, j;
    var hands = sp && sp.off != null;
    function free(u) {                                        // 0 at take-off, landing and while the hands are down, 1 between
      var ends = range(u, 0, 0.1) * (1 - range(u, 0.88, 1));
      return !hands ? ends : u < sp.on ? ends * (1 - range(u, sp.on - 0.08, sp.on)) : u > sp.off ? ends * range(u, sp.off, sp.off + 0.1) : 0;
    }
    for (i = 0; i <= N; i++) {
      var u = i / N, f = at(u), low = TUMT.footY - (f.y + ankleLocal(B, f.pose).applyQuaternion(f.q).y);
      need.push(hands && u > sp.on - 0.02 && u < sp.off ? 0 : Math.max(0, low)); if (need[i] > 0.005) any = true;
    }
    if (!any) return;
    var most = need.map(function (x, k) { var m = 0; for (j = Math.max(0, k - W); j <= Math.min(N, k + W); j++) m = Math.max(m, need[j]); return m; });
    lift = most.map(function (x, k) { var t = 0; for (j = k - W; j <= k + W; j++) t += most[Math.max(0, Math.min(N, j))]; return t / (2 * W + 1); });
    seg.at = function (s) {
      var f = at(s), x = clamp01(s) * N, k = Math.min(N - 1, Math.floor(x));
      f.y += lerp(lift[k], lift[k + 1], x - k) * free(s);
      return f;
    };
  }
  // Near the track the foot bends at the ankle so the toes rest on the surface instead of going through it.
  function keepToesUp(seg, B, surface) {
    var at = seg.at, ax = new THREE.Vector3(), ay = new THREE.Vector3();
    seg.at = function (s) {
      var f = at(s), p = f.pose, a = f.y + ankleLocal(B, p).applyQuaternion(f.q).y - (surface || 0) - FOOT.toe;   // room under the ankle
      if (a > FOOT.len) return f;
      ax.set(1, 0, 0).applyQuaternion(f.q); ay.set(0, 1, 0).applyQuaternion(f.q);
      // the foot's tilt in the world (0 level, minus toes down), and the most it can point down in that room
      var R = Math.hypot(ax.y, ay.y), tilt = p.hip - p.knee + p.ankle + Math.atan2(ax.y, ay.y) / DEG;
      tilt -= 360 * Math.round(tilt / 360);
      var least = -Math.asin(Math.min(1, Math.max(0, a) / FOOT.len / Math.max(R, 0.01))) / DEG;
      if (tilt < least && tilt > -120) f.pose = Object.assign({}, p, { ankle: Math.min(45, p.ankle + least - tilt) });
      return f;
    };
  }
  // How an element wants to leave the track: the take-off lean and pose, and the rebound pose between.
  function tumTakeoff(el, prevPose) {
    if (el.sp) {
      var S = TUM_SP[el.sp];
      if (el.sp === 'F' || el.sp === '^') return { lean: S.off0, pose: S.poses()[0][1], mid: P.flicSit };
      return { lean: S.off0, pose: S.poses()[0][1], mid: P.takeoff };
    }
    return { lean: LEAN.salto.off, pose: P.takeoff, mid: P.block };
  }
  var TUM_BED = { link: 0.125, block: 0.165 };                // seconds on the track
  // The track gives a little as the feet land from each jump in the Level 1-3 passes.
  function jumpGive(tl, parts) {
    tl.touches = (tl.fly || []).map(function (a) {
      var s = tl.segs[tl.segs.length - 1]; tl.segs.some(function (g) { if (a[1] < g.t1) { s = g; return true; } return false; });
      var f = s.at(clamp01((a[1] - s.t0) / s.dur));
      return { x: f.x + ankleLocal(parts.B, f.pose).applyQuaternion(f.q).x, z: f.z || 0, t0: a[1], t1: a[1] + 0.24, d: GIVE.jump };
    });
    tl.segs.forEach(function (s) { tl.touches.forEach(function (k) { if (k.t0 < s.t1 && k.t1 > s.t0) giveSeg(s, k); }); });
    return tl;
  }
  function buildTUMTimeline(elements, parts) {
    // Level 1-3 passes: rolls, handstands, cartwheels and jumps have their own movements
    if (elements.some(function (el) { return el.g; })) return jumpGive(root.DDGround.timeline(elements, { THREE: THREE, B: parts.B, SPINE_MID: SPINE_MID, SPINE_K: SPINE_K, shrug: shrug }, TUMT.len / 2), parts);
    var segs = [], t = 0, skills = [];
    function push(s) { s.t0 = t; t += s.dur; s.t1 = t; segs.push(s); return s; }
    var travel = elements.map(function (el, i) { return tumTravel(el, i === elements.length - 1); });
    // where the pass lands (DDRules.landingSpot), the middle of the landing zone if it isn't given: short on the track, the whole pass is
    // further back; long, the last skill carries further, because it still has to leave from the track
    var lastI = elements.length - 1, spotAt = elements.length ? elements[lastI].land : null, xEnd = TUMT.mat0 + (spotAt ? spotAt.x : 2), zEnd = spotAt ? spotAt.z : 0;
    if (spotAt && !elements[lastI].sp) travel[lastI] = Math.max(travel[lastI], xEnd - (TUMT.mat0 - 0.15));
    function zAt(i) { return i > lastI ? zEnd : Math.max(-0.35, Math.min(0.35, zEnd * 0.4)) * i / Math.max(1, lastI); }   // feet at the start of element i
    var total = travel.reduce(function (a, b) { return a + b; }, 0), x = xEnd - total, yaw = 0;
    var prev = { lean: -4, pose: P.landFeet }, vPrev = { x: 1.4 / 0.3, y: -0.7 / 0.3 };   // coming down out of the hurdle
    elements.forEach(function (el, i) {
      var lastEl = i === elements.length - 1, x1 = x + travel[i], yEnd = lastEl ? TUMT.matH : 0, f;
      var to = tumTakeoff(el, prev.pose);
      // on the track between skills, timed from elite passes in the judge course packs: about 0.13 s, and 0.17 s before a somersault
      if (el.sp) f = makeTumSpecial(el, yaw, parts, x, yEnd);
      else f = makeTumSalto(el, yaw, parts, x, x1, yEnd, to.lean, lastEl ? LEAN.last : LEAN.salto.land, lastEl);
      to.spin = tipSpeed(f); to.heel = el.sp && f.sp.lunge ? 0 : HEEL.up; var c = makeTumContact(parts, x, 0, yaw, prev, to, i === 0 ? 0.14 : el.sp ? TUM_BED.link : TUM_BED.block);
      c.vIn = vPrev; c.vOut = segVel(f, false); if (i) c.bend = 30;
      if (i === 0) {                                          // the hurdle: coming down out of the run into the first element
        var h = c.at(0), hq = orient(0, 0, 0);
        var hurdleEnd = prev.pose;                             // kept here: prev moves on before the hurdle is played
        push({ kind: 'flight', dur: 0.3, absX: true, at: function (u) {
          return { y: h.y + 0.35 * (1 - u * u), q: hq.clone().slerp(h.q, u), pose: lerpPose(P.open, hurdleEnd, range(u, 0.3, 1)), shapeAmount: 0, x: lerp(h.x - 1.4, h.x, u), dip: 0 };
        } });
      }
      push(c);
      push(f);
      vPrev = segVel(f, true);
      skills.push({ start: c.t0, end: f.t1, el: el });
      yaw = f.endYaw; prev = { lean: f.endLean, pose: f.endPose, spin: tipSpeed(f, 1) }; x = x1;
    });
    // the landing on the mat: absorb, then stand up straight
    var y = TUMT.matH, xs = x;
    var landC = makeTumContact(parts, x, y, yaw, prev, { lean: 0, pose: P.stand, midLean: MAT_LEAN * Math.cos(yaw * DEG), mid: P.matFold, armsBy: 0.2 }, 0.95);
    landC.vIn = vPrev; landC.vOut = { x: 0, y: 0 }; landC.absorb = 0.22; push(landC);
    var qS = leanQ(yaw, 0), rS = rootFor(xs, y + TUMT.footY, ankleLocal(parts.B, P.stand), qS);
    push({ kind: 'contact', dur: 0.4, absX: true, at: function () { return { y: rS.y, q: qS, pose: P.stand, shapeAmount: 0, x: rS.x, dip: 0 }; } });
    var k = -1;                                              // the hurdle, then contact and flight for each element, then the landing
    segs.forEach(function (s, i) {
      if (s.kind === 'flight') keepFeetUp(s, parts.B); keepToesUp(s, parts.B);
      if (s.kind === 'contact' && k <= lastI) k++;
      driftSeg(s, zAt(Math.max(0, k)), zAt(i && s.kind === 'flight' ? k + 1 : Math.max(0, k)));
    });
    // where the track and the mat give: under the feet between skills, under the hands, and at the landing
    var touches = [], nC = 0, still = segs[segs.length - 1];
    segs.slice(0, -1).forEach(function (s) {
      var f = s.at(0.5), sp = s.sp;
      if (s === landC) {
        var onMat = xs > TUMT.mat0, k = { x: xs, z: f.z || 0, t0: s.t0, t1: onMat ? t : s.t0 + 0.3, d: onMat ? GIVE.mat : GIVE.salto, mat: onMat }; if (onMat) s.press = k;
        touches.push(giveSeg(s, k)); if (onMat) giveSeg(still, k);
      } else if (s.kind === 'contact') {
        var next = elements[nC++];
        touches.push(giveSeg(s, { x: f.x + ankleLocal(parts.B, f.pose).applyQuaternion(f.q).x, z: f.z || 0, t0: s.t0, t1: s.t1, d: next.sp && nC > 1 ? GIVE.flic : GIVE.salto }));
      } else if (sp && sp.off != null) {
        f = s.at((sp.on + sp.off) / 2);
        touches.push(giveSeg(s, { x: f.x + handLocal(parts.B, f.pose).applyQuaternion(f.q).x, z: f.z || 0, t0: s.t0 + sp.on * s.dur, t1: s.t0 + sp.off * s.dur, d: GIVE.hands }));
      }
    });
    return { segs: segs, total: t, skills: skills, breaks: [], touches: touches };
  }

  /* A trampoline routine starts at full height (the athlete has bounced up before skill 1) and loses height
     slowly: every skill from feet to feet flies about as long as the routine's biggest skill, less a little
     each skill; drops and other low skills fly lower.
     bounces: a routine starts with one straight bounce and finishes with a lower outbounce before the athlete stands still (owner, Dec 2026). */
  var OUTBOUNCE = 0.68;                                        // its time in the air, as a share of the last skill's
  function buildTimeline(elements, parts, bounces) {
    var segs = [], t = 0, yaw = 0, pose = P.landJump, skills = [];
    function push(s) { s.t0 = t; t += s.dur; s.t1 = t; segs.push(s); return s; }
    var base = 1.35;
    elements.forEach(function (el) { if (el.from === 'feet' && el.to === 'feet' && el.q >= 4) base = Math.max(base, flightTime(el)); });
    // A routine's height goes with its DD (el.air, seconds a skill on average: DDRules.airTime). It is highest at the start and loses about a
    // tenth by skill 10 (four routines timed bounce by bounce, Dec 2026).
    var air = elements.length && elements[0].air, drop = air ? 0.01 : 0.006;
    if (air) base = air / (1 - drop * (elements.length - 1) / 2);
    function fade(el, i) { return el.level ? 1 : 1 - drop * i; }
    function low(el) { return el.from !== 'feet' || el.to !== 'feet'; }
    var times = elements.map(function (el, i) { return (low(el) ? Math.min(flightTime(el), base * 0.75) : base) * fade(el, i); });
    // Skills to and from the seat, front or back are a little lower, and the height eases down into them and back up again (owner, Dec 2026:
    // a jump used to rise three times as high as the drop after it). The time in the air saved on the drops goes to all the skills
    // (halfway to the routine's full time of flight), and no skill is higher than the jumps were.
    if (elements.some(low)) {
      var UP = standHeight(parts, P.takeoff), DOWN = standHeight(parts, P.landJump), LIE = 0.14, sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
      var airFor = function (H) {                              // H: the hips' highest point over the bed in the biggest skill
        return elements.map(function (el, i) {
          var share = !low(el) ? 1 : el.from === 'feet' ? 0.86 : el.to === 'feet' ? 0.88 : 0.77, top = DOWN * 0.9 + 0.1 + (H * share - DOWN * 0.9 - 0.1) * fade(el, i) * fade(el, i);
          return Math.sqrt(2 * Math.max(0.12, top - (el.from === 'feet' ? UP : LIE)) / G) + Math.sqrt(2 * Math.max(0.12, top - (el.to === 'feet' ? DOWN : LIE)) / G);
        });
      };
      var want = air ? (sum(times) + air * elements.length) / 2 : sum(times), lo = 1, hi = UP + G * base * base / 8; for (var n = 0; n < 30; n++) { var mid = (lo + hi) / 2; if (sum(airFor(mid)) < want) lo = mid; else hi = mid; }
      times = airFor(lo); base = Math.sqrt(2 * (lo - UP) / G) + Math.sqrt(2 * (lo - DOWN) / G);
    }
    var els = elements.map(function (el, i) {
      var c = {}; for (var k in el) c[k] = el[k];
      var T = times[i];
      c.tScale = T / flightTime(el); c.n = i + 1;
      if (!el.club && !(el.exec && el.exec.low)) c.fold = { off: true, land: el.shape === '/' ? FOLD.bed.straight : FOLD.bed.shaped };   // Levels 1 to 3 land as in their own clips
      return c;
    });
    // coming down from the build-up bounce into skill 1
    // A straight bounce: the arms come down to the sides on the way up and stay there, then swing up once, through the bed.
    function straightBounce(T) {
      var f = makeFlight({ q: 0, tw: [0], dir: 'N', shape: '', from: 'feet', to: 'feet', tScale: T / flightTime({ q: 0 }), style: els[0].style }, yaw, parts), a = f.at;
      f.at = function (u) {
        var o = a(u); if (u < 0.45) return o;
        o.pose = Object.assign({}, o.pose, { sh: Math.min(o.pose.sh, lerp(P.straight.sh + 6, P.landJump.sh, range(u, 0.6, 1))) }); return o;
      };
      return truePath(f, parts.B, 'feet', 'feet');
    }
    bounces = bounces && els.length > 0;
    var T0 = bounces ? base * (air ? 1.05 : 1) : els.length ? flightTime(els[0]) * (air ? 1.05 : 1) : 1.2, Hd = G * T0 * T0 / 8, hStand = standHeight(parts, P.landJump), q0 = orient(0, 0, 0);
    push({ kind: 'flight', dur: T0 / 2, at: function (u) {
      return { y: hStand + Hd * (1 - u * u), q: q0, pose: lerpPose(bounces ? P.straight : P.open, P.landJump, range(u, 0.2, 1)), shapeAmount: 0, x: -footStep(parts, P.landJump, 0).x };
    } });
    var vIn = G * T0 / 2, px = 0, pz = 0;
    // Travel: contacts stay where the athlete landed; each flight drifts to the next landing spot.
    // The spots are where the feet come down (or the hips, sitting or lying): on the bed the feet stay put and the hips
    // move over them.
    function at(seg, x0, z0, x1, z1, yaw0, pos0, yaw1, pos1) {
      var a = seg.at, none = { x: 0, z: 0 };
      function step(s, y, pos) { return pos === 'feet' ? footStep(parts, a(s).pose, y) : none; }
      if (seg.kind === 'contact') seg.at = function (s) { var f = a(s), st = pos0 === 'feet' ? footStep(parts, f.pose, yaw0) : none; f.x = x0 - st.x; f.z = z0 - st.z; f.footX = x0; f.footZ = z0; return f; };
      else {
        var s0 = step(0, yaw0, pos0), s1 = step(1, yaw1, pos1);
        seg.at = function (s) { var f = a(s); f.x = lerp(x0 - s0.x, x1 - s1.x, s); f.z = lerp(z0 - s0.z, z1 - s1.z, s); return f; };
      }
      return seg;
    }
    if (bounces) {                                             // the last bounce before skill 1
      var b0 = straightBounce(T0);
      push(at(makeContact(pose, 'feet', yaw, true, parts, 0.29, false, vIn, b0.v0, null, null, true), 0, 0, 0, 0, yaw, 'feet'));
      push(at(b0, 0, 0, 0, 0, yaw, 'feet', yaw, 'feet')); keepToesUp(b0, parts.B);
      pose = b0.endPose; vIn = b0.v1;
    }
    // chest: how far the body leans along the bed as the feet land (degrees; chest low on landing, X.chest); tip: how fast it is still turning then
    var chest = 0, tip = 0;
    function onBed(c, to, vOut, soft) { return chest || tip || to || vOut ? leanSeg(c, bedLean(chest, tip, to || 0, vOut || 0, c.dur, soft), parts) : c; }
    els.forEach(function (el, i) {
      var f = makeFlight(el, yaw, parts), tv = el.travel || [0, 0], feet0 = el.from === 'feet', turns = el.q >= 4, way = Math.cos(yaw * DEG), out = Math.cos(f.endYaw * DEG);
      var off = !turns || !feet0 ? 0 : (el.dir === 'F' ? f.foldOff : el.club ? -BACK_OFF / 3 : -BACK_OFF) * way, land = turns ? (f.foldLand || (el.to === 'feet' && el.exec && el.exec.chest) || 0) * out : 0;
      at(f, px, pz, px + tv[0], pz + tv[1], yaw, el.from, f.endYaw, el.to);
      if (turns) { var lean = flightLean(off, land); f.solve(lean); if (off || land) leanSeg(f, lean, parts); }
      truePath(f, parts.B, el.from, el.to);
      // time on the bed: 0.27-0.3 s off the feet whatever the height (elite and club routines, Dec 2026), longer only for low bounces and
      // for landings on the seat, back or front (those spread the weight and go in less deep: dip ~ time x speed / 4)
      var vAvg = vIn < 0.5 ? f.v0 : (vIn + f.v0) / 2, cdur = feet0 ? Math.min(0.4, 0.29 + 0.05 * Math.max(0, 6 - vAvg)) : Math.min(0.4, 2.5 / vAvg);
      var c = push(at(makeContact(pose, el.from, yaw, true, parts, cdur, false, vIn, f.v0, f.startPose, null, feet0, f.go), px, pz, px, pz, yaw, el.from));
      if (feet0) onBed(c, off, turns ? tipSpeed(f) : 0, f.go && f.go.hip);
      push(f); keepFeetUp(f, parts.B); keepToesUp(f, parts.B);
      chest = land; tip = turns && el.to === 'feet' ? tipSpeed(f, 1) : 0;
      px += tv[0]; pz += tv[1];
      skills.push({ start: c.t0, end: f.t1, el: elements[i] });
      yaw = f.endYaw; pose = f.endPose; vIn = f.v1;
    });
    var last = elements.length ? elements[elements.length - 1].to : 'feet';
    if (bounces && last === 'feet') {                            // the outbounce: lower, and drifting a little back towards the middle
      var b1 = straightBounce(flightTime(els[els.length - 1]) * OUTBOUNCE), bx = px * 0.85, bz = pz * 0.85;
      push(onBed(at(makeContact(pose, 'feet', yaw, true, parts, 0.31, false, vIn, b1.v0, null, null, true), px, pz, px, pz, yaw, 'feet'))); chest = tip = 0;
      push(at(b1, px, pz, bx, bz, yaw, 'feet', yaw, 'feet')); keepToesUp(b1, parts.B);
      px = bx; pz = bz; pose = b1.endPose; vIn = b1.v1;
    }
    var end = push(at(makeContact(pose, last, yaw, false, parts, last === 'feet' ? 1.0 : 0.9, true, vIn, 0), px, pz, px, pz, yaw, last)); if (last === 'feet') onBed(end);
    return { segs: segs, total: t, skills: skills };
  }

  /* ---------- The hall ----------
     A bright competition hall shared by all three apparatus, built from simple shapes so it stays quick on phones:
     a timber floor with a blue competition area, a barrier of banners with stands and spectators behind it, roof
     trusses with light panels, and the judges' table at the front. Floor level is y 0 inside the group; the group is
     moved to each apparatus's floor. The judges' camera looks from +z towards the back wall at -z. */
  // The wall is a plain mid grey-blue, so dark and light outfits, hair and skin all stand out against it; everything behind the
  // athlete is close to it in colour and lightness (quiet()), so the hall stays quieter than the athlete.
  var WALL = 0x26282d, QUIET = 0.72;
  /* The stands, walls and roof are drawn on their own (this layer), a little out of focus as through a camera, so the athlete stands out. The picture is kept
     and used again until the camera moves: the crowd is three quarters of all the triangles in the view (owner, 29 Dec 2026). */
  var FAR = 1;
  var HALL = { x0: -28, x1: 46, z0: -15, z1: 15, h: 12, barrier: -8.5 };
  function canvasTex(w, h, draw, rx, ry) { return root.DDLook.canvasTex(THREE, w, h, draw, rx, ry); }
  function buildHall(scene) {
    var g = new THREE.Group(), W = HALL.x1 - HALL.x0, D = HALL.z1 - HALL.z0, cx = (HALL.x0 + HALL.x1) / 2;
    var rnd = root.DDRules ? root.DDRules.rng(4242) : Math.random;
    function box(w, h, d, m, x, y, z) { var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; }
    // three.js (legacy colour mode) treats hex colours as linear, which brightens them: convert so they show as written
    function lin(c) { return new THREE.Color(c).convertSRGBToLinear(); }
    function mat(c, r) { return new THREE.MeshStandardMaterial({ color: lin(c), roughness: r == null ? 0.85 : r }); }
    // timber floor: planks 4 m to a tile
    var wood = canvasTex(512, 512, function (x, w, h) {
      for (var i = 0; i < 32; i++) {
        var l = 0.44 + rnd() * 0.09;
        x.fillStyle = 'rgb(' + Math.round(196 * l + 30) + ',' + Math.round(142 * l + 22) + ',' + Math.round(88 * l + 14) + ')';
        x.fillRect(0, i * 16, w, 16);
        x.fillStyle = 'rgba(60,35,15,0.35)'; x.fillRect(0, i * 16, w, 1);
        var cut = rnd() * w; x.fillRect(cut, i * 16, 1, 16);
      }
    }, W / 4, D / 4);
    // (only as far as the barrier: everything behind that is drawn on its own, see FAR)
    var floorD = HALL.z1 - HALL.barrier; wood.repeat.set(W / 4, floorD / 4);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(W, floorD), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.75 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, (HALL.z1 + HALL.barrier) / 2); floor.receiveShadow = true; g.add(floor);
    // the competition area: blue carpet under the apparatus
    var area = new THREE.Mesh(new THREE.PlaneGeometry(62, 11), mat(0x26354d, 0.95));
    area.rotation.x = -Math.PI / 2; area.position.set(9, 0.004, -0.5); area.receiveShadow = true; g.add(area);
    var near = [floor, area];
    // walls (a light concrete colour), with a darker skirting band
    var wallM = mat(WALL, 1), bandM = mat(0x2b2d32, 0.95);
    box(W, HALL.h, 0.3, new THREE.MeshStandardMaterial({ map: root.DDLook.drape(THREE, W / 12), roughness: 1 }), cx, HALL.h / 2, HALL.z0);
    box(W, HALL.h, 0.3, wallM, cx, HALL.h / 2, HALL.z1);
    box(0.3, HALL.h, D, wallM, HALL.x0, HALL.h / 2, 0);
    box(0.3, HALL.h, D, wallM, HALL.x1, HALL.h / 2, 0);
    box(W, 1.2, 0.32, bandM, cx, 0.6, HALL.z0 + 0.01);
    // stands behind the barrier: stepped tiers of seats, with stairs every 9 m, and spectators in most of the seats
    var tiers = 6, tierD = (HALL.barrier - 0.6 - HALL.z0) / tiers, standM = mat(0x2b2d32, 0.95), noseM = mat(0x4a4c51, 0.9), t;
    for (t = 0; t < tiers; t++) {
      box(W - 2, 0.45 * (t + 1), tierD, standM, cx, 0.225 * (t + 1), HALL.barrier - 0.6 - tierD * (t + 0.5));
      box(W - 2, 0.03, 0.05, noseM, cx, 0.45 * (t + 1) - 0.01, HALL.barrier - 0.6 - tierD * t + 0.01);
    }
    var STAIRS = 9, people = [], seats = [], stairs = [], shirts = [0x2b3550, 0x6a3036, 0x34483a, 0xa9aeb5, 0x3a3f47, 0x7b5638, 0x4c3d66, 0x2f5a62, 0x6d5548, 0x22272e, 0x8a7840, 0x3f5f8a], trousers = [0x1d2433, 0x23262c, 0x39424f, 0x4a4238];   // muted, so the athlete stands out
    var m4 = new THREE.Matrix4(), dim = 0.8, back = lin(0x45464b);
    function quiet(c) { return new THREE.Color(c).convertSRGBToLinear().lerp(back, QUIET).multiplyScalar(dim); }    // the stands are darker than the competition area
    for (t = 0; t < tiers; t++) for (var px = HALL.x0 + 2; px < HALL.x1 - 2; px += 0.55) {
      var off = (px - HALL.x0) % STAIRS, at = { x: px, y: 0.45 * (t + 1), z: HALL.barrier - 0.6 - tierD * (t + 0.62) };
      if (off < 1.1) { if (off < 0.55) stairs.push({ x: px + 0.27, y: at.y, z: HALL.barrier - 0.6 - tierD * t + 0.18 }); continue; }
      seats.push(at);
      if (rnd() < 0.24) continue;
      people.push({ x: px + (rnd() - 0.5) * 0.08, y: at.y, z: at.z + 0.02, s: 0.9 + rnd() * 0.16, turn: (rnd() - 0.5) * 0.7, up: rnd() < 0.2, long: rnd() < 0.42,
        shirt: quiet(shirts[Math.floor(rnd() * shirts.length)]), legs: quiet(trousers[Math.floor(rnd() * trousers.length)]), skin: quiet(SKINS[Math.floor(rnd() * SKINS.length)]).multiplyScalar(1.15), hair: quiet(HAIR[Math.floor(rnd() * HAIR.length)]) });
    }
    var seatM = mat(0x32343b, 0.8), backs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.4, 0.05), seatM, seats.length), pans = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.05, 0.4), seatM, seats.length);
    seats.forEach(function (p, i) { m4.makeTranslation(p.x, p.y + 0.66, p.z - 0.2); backs.setMatrixAt(i, m4); m4.makeTranslation(p.x, p.y + 0.4, p.z + 0.02); pans.setMatrixAt(i, m4); });
    var steps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.225, 0.36), noseM, stairs.length);
    stairs.forEach(function (p, i) { m4.makeTranslation(p.x, p.y - 0.34, p.z); steps.setMatrixAt(i, m4); });
    [backs, pans, steps].forEach(function (o) { o.frustumCulled = false; g.add(o); });
    var crowd = root.DDLook.crowd(THREE, people, 8); crowd.forEach(function (o) { g.add(o); });
    // the barrier: plain navy boards, every other one with the Judgle logo
    function board(logo) {
      return canvasTex(1024, 256, function (x, w, h) {
        var gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1b2148'); gr.addColorStop(1, '#12163a'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
        x.fillStyle = '#39427a'; x.fillRect(0, h - 10, w, 10);
        if (logo) root.DDLook.logo(x, w / 2, h / 2 - 6, 118, '#d3d8e8');
      });
    }
    var banA = board(true), banB = board(false);
    var banW = 4, banMs = [new THREE.MeshStandardMaterial({ map: banA, roughness: 0.8 }), new THREE.MeshStandardMaterial({ map: banB, roughness: 0.8 })];
    for (var bx = HALL.x0 + 1 + banW / 2, k2 = 0; bx < HALL.x1 - 1; bx += banW + 0.05, k2++) {
      var b = new THREE.Mesh(new THREE.BoxGeometry(banW, 1, 0.06), [mat(0x1b2b5e), mat(0x1b2b5e), mat(0x1b2b5e), mat(0x1b2b5e), banMs[k2 % 2], mat(0x1b2b5e)]);
      b.position.set(bx, 0.5, HALL.barrier); g.add(b); near.push(b);
    }
    // roof: steel trusses across the hall with rows of light panels between them
    var steel = new THREE.MeshStandardMaterial({ color: lin(0x55606e), roughness: 0.8, metalness: 0.3 });
    var trussX = []; for (var tx = HALL.x0 + 4; tx < HALL.x1; tx += 7) trussX.push(tx);
    var chords = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, D), steel, trussX.length * 2);
    var webN = Math.floor(D / 1.2), webs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1.3, 0.06), steel, trussX.length * webN);
    var q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), wi = 0;
    trussX.forEach(function (x, i) {
      m4.makeTranslation(x, HALL.h - 1.6, 0); chords.setMatrixAt(i * 2, m4);
      m4.makeTranslation(x, HALL.h - 0.4, 0); chords.setMatrixAt(i * 2 + 1, m4);
      for (var j = 0; j < webN; j++) {
        q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (j % 2 ? 1 : -1) * 0.75);
        m4.compose(pos.set(x, HALL.h - 1.0, HALL.z0 + 0.6 + j * 1.2), q, one); webs.setMatrixAt(wi++, m4);
      }
    });
    g.add(chords); g.add(webs);
    var lampM = new THREE.MeshBasicMaterial({ color: 0xfffaf0 }), lampXs = [];
    trussX.forEach(function (x, i) { if (i < trussX.length - 1) lampXs.push(x + 3.5); });
    var lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.08, 0.6), lampM, lampXs.length * 4);
    lampXs.forEach(function (x, i) { [-9, -3, 3, 9].forEach(function (z, j) { m4.makeTranslation(x, HALL.h - 1.7, z); lamps.setMatrixAt(i * 4 + j, m4); }); });
    g.add(lamps);
    box(W, 0.2, D, mat(0x2a303a, 1), cx, HALL.h, 0);                          // the roof
    // the judges' table: a skirted table with screens, moved in front of each apparatus
    var judges = new THREE.Group(), skirt = mat(0x1b2b5e, 0.9), top = mat(0xf0f0f0, 0.7), screenM = mat(0x22252b, 0.4);
    var tableW = 6;
    var tb = new THREE.Mesh(new THREE.BoxGeometry(tableW, 0.74, 0.8), skirt); tb.position.y = 0.37; tb.receiveShadow = true; judges.add(tb);
    var tt = new THREE.Mesh(new THREE.BoxGeometry(tableW + 0.06, 0.03, 0.84), top); tt.position.y = 0.755; judges.add(tt);
    for (var sx = -tableW / 2 + 0.6; sx < tableW / 2; sx += 1.2) {
      var sc = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.03), screenM); sc.position.set(sx, 0.92, -0.15); sc.rotation.x = -0.25; judges.add(sc);
      var ps = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.005, 0.3), top); ps.position.set(sx + 0.35, 0.775, 0.05); judges.add(ps);
    }
    g.children.forEach(function (o) { if (near.indexOf(o) < 0) o.layers.set(FAR); });
    g.add(judges);
    g.userData.judges = judges; g.userData.crowd = crowd.concat([backs, pans, webs]);
    scene.add(g);
    return g;
  }
  // Where the judges' table sits for each apparatus (in front, towards the camera; tumbling: the middle of the track).
  var JUDGES_AT = { TRA: [0, 5.2], DMT: [2, 4.6], TUM: [12.5, 4.2] };

  /* ---------- Viewer ---------- */
  function hasWebGL() {
    try { var c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); }
    catch (e) { return false; }
  }

  /* The thirteen rounded bars that stand in for the athlete when working out the shade (DDOutfit.shade): from, to and radius (m). */
  function bodyShade(parts) {
    var B = parts.B, U = root.DDOutfit.shade(THREE).bars.value, n = 0, big = B.shW > 0.19 ? 1.08 : 1; parts.root.updateMatrixWorld(true);
    function bar(a, ay, b, by, r) { var p = U[n++], q = U[n++], m = a.matrixWorld.elements; p.set(m[4] * ay + m[12], m[5] * ay + m[13], m[6] * ay + m[14], r * big); m = b.matrixWorld.elements; q.set(m[4] * by + m[12], m[5] * by + m[13], m[6] * by + m[14], r * big); }
    bar(parts.pelvis, -0.03, parts.chest, 0, 0.1); bar(parts.chest, 0.02, parts.neck, -0.1, 0.105); bar(parts.neck, 0.07, parts.neck, 0.14, 0.09);
    parts.arms.forEach(function (A) { bar(A.sh, -0.04, A.el, 0, 0.04); bar(A.el, 0, A.hand, -0.06, 0.033); });
    parts.legs.forEach(function (L) { bar(L.hip, -0.06, L.knee, 0, 0.068); bar(L.knee, 0, L.ankle, 0, 0.044); bar(L.ankle, 0, L.toes, 0, 0.045); });
  }
  function bounceFrom(c) { root.DDOutfit.shade(THREE).bounce.value.set(c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0); }
  /* The far side of the hall (layer FAR) as a picture of its own, a little soft, drawn behind everything else. draw(camera, size): makes it again only if the camera has
     moved (size: its share of the screen's pixels). On a computer without the means, or after its 3D has stopped once, everything is drawn in one go as before. */
  function backdrop(renderer, scene, simple) {
    var on = renderer.capabilities.isWebGL2 && !simple;
    var target = null, was = [], size = new THREE.Vector2(), quad = null;
    if (on) {
      // (marked like a headset's picture: three.js then finishes the colours as for the screen, so the hall's materials need only one version of their drawing code)
      target = new THREE.WebGLRenderTarget(4, 4, { samples: 4, encoding: THREE.sRGBEncoding }); target.isXRRenderTarget = true; target.texture.internalFormat = 'RGBA8';
      quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ toneMapped: false, depthTest: false, depthWrite: false, uniforms: { map: { value: target.texture }, blur: { value: new THREE.Vector2() } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: ['varying vec2 vUv; uniform sampler2D map; uniform vec2 blur;', 'void main() {',
          'vec3 c = texture2D(map, vUv).rgb * 0.2;',
          'c += (texture2D(map, vUv + blur * vec2(1.0, 0.0)).rgb + texture2D(map, vUv - blur * vec2(1.0, 0.0)).rgb + texture2D(map, vUv + blur * vec2(0.0, 1.0)).rgb + texture2D(map, vUv - blur * vec2(0.0, 1.0)).rgb) * 0.12;',
          'c += (texture2D(map, vUv + blur * vec2(0.71, 0.71)).rgb + texture2D(map, vUv + blur * vec2(-0.71, 0.71)).rgb + texture2D(map, vUv + blur * vec2(0.71, -0.71)).rgb + texture2D(map, vUv - blur * vec2(0.71, 0.71)).rgb) * 0.08;',
          'gl_FragColor = vec4(c, 1.0);', '}'].join('\n') }));
      quad.frustumCulled = false; quad.renderOrder = -100; scene.add(quad);
    }
    return {
      stale: function () { was = []; },
      simple: function () { if (on) { on = false; quad.visible = false; } },
      draw: function (camera, share) {
        if (!on) { camera.layers.enable(FAR); return; }
        camera.updateMatrixWorld(); renderer.getDrawingBufferSize(size); var w = Math.max(4, Math.round(size.x * share)), h = Math.max(4, Math.round(size.y * share)), now = camera.matrixWorld.elements.concat(camera.aspect, w, h);
        if (was.length === now.length && now.every(function (x, i) { return Math.abs(x - was[i]) < 1e-4; })) return;
        was = now; if (target.width !== w || target.height !== h) target.setSize(w, h);
        quad.material.uniforms.blur.value.set(0.0034 / camera.aspect, 0.0034);            // the softness: a share of the picture's height, so it looks the same on every screen
        var shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; camera.layers.set(FAR); renderer.setRenderTarget(target); renderer.render(scene, camera);
        renderer.setRenderTarget(null); camera.layers.set(0); renderer.shadowMap.autoUpdate = shadows;
      }
    };
  }
  function create(container, opts) {
    opts = opts || {};
    if (!THREE || !hasWebGL()) {
      container.innerHTML = '<p class="dd-viewer-fallback">The browser has 3D (WebGL) turned off. If it worked before, close the browser completely and open it again. The skills are still described in words below.</p>';
      return null;
    }
    var wrap = document.createElement('div'); wrap.className = 'dd-viewer';
    container.appendChild(wrap);
    var renderer = new THREE.WebGLRenderer({ antialias: true });
    /* Detail, turned down by itself on a slow phone: 3 full, 2 fewer pixels, 1 also a small shadow and no crowd, 0 no shadow. */
    var DETAIL = [{ px: 1, shadow: 0 }, { px: 1.25, shadow: 512 }, { px: 1.5, shadow: 1024, crowd: true }, { px: 2.5, shadow: 1024, crowd: true }];
    var cores = navigator.hardwareConcurrency || 8, mem = navigator.deviceMemory || 8, detail = cores <= 4 || mem <= 3 ? 2 : 3;
    renderer.setPixelRatio(Math.min(DETAIL[detail].px, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;           // camera-like colour and contrast
    renderer.toneMappingExposure = 0.9;
    wrap.appendChild(renderer.domElement);
    /* If the computer stops the 3D (its graphics had too much to do), it comes back in a simpler version, and the page
       remembers that for next time (opts.onSimple). opts.simple: start with the simpler version. */
    var stops = 0, note = null, backBy = 0; root.DDOutfit.setSimple(opts.simple);
    if (opts.simple) detail = 1;
    function say(html) { if (!note && !html) return; if (!note) { note = document.createElement('p'); note.className = 'dd-viewer-fallback dd-viewer-note'; note.setAttribute('role', 'status'); wrap.appendChild(note); } note.innerHTML = html; note.classList.toggle('hidden', !html); }
    renderer.domElement.addEventListener('webglcontextlost', function (e) {
      e.preventDefault(); stops++; if (opts.onSimple) opts.onSimple();
      say('Restarting the 3D in a simpler version&hellip;'); clearTimeout(backBy);
      backBy = setTimeout(function () { say('The 3D view stopped. Reload the page to start a simpler version.'); }, 6000);
    });
    renderer.domElement.addEventListener('webglcontextrestored', function () {
      clearTimeout(backBy); if (stops > 3) { say('The 3D view keeps stopping on this computer. The skills are still described in words below.'); return; }
      root.DDOutfit.setSimple(true); behind.simple(); envLight = root.DDLook.environment(THREE, renderer); watch.done = true;
      coach.userData.redo(); setAthlete({}); setDetail(stops > 1 ? 0 : Math.min(detail, 1)); frameAt(state.t); say(''); dirty = true;
    });

    var scene = new THREE.Scene();
    // Arena lighting: soft light from the roof and a warm bounce off the timber floor, a main light from above
    // (casting the shadows, it follows the athlete), and a warm fill from the judges' side.
    scene.background = new THREE.Color(WALL).convertSRGBToLinear();
    scene.fog = new THREE.Fog(scene.background, 30, 85);
    // the soft light comes from the hall's own picture (DDLook.environment); on the slowest phones a plain soft light does it instead
    var envLight = root.DDLook.environment(THREE, renderer), soft = new THREE.HemisphereLight(0xfff6ec, 0x7d6a58, 0.12);
    scene.environment = envLight; scene.add(soft);
    // a light from behind and above puts a bright edge round the athlete, so the outline shows against the hall
    var rim = new THREE.DirectionalLight(0xe6ecff, 1.05); rim.position.set(-3, 6, -9); scene.add(rim);
    var fill = new THREE.DirectionalLight(0xffe2c2, 0.28); fill.position.set(-4, 5, 10); scene.add(fill);
    var sun = new THREE.DirectionalLight(0xfffaf2, 1.05);
    sun.position.set(2, 10, 5); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.02; sun.shadow.radius = 2;
    var sc = sun.shadow.camera; sc.left = -4; sc.right = 4; sc.top = 4; sc.bottom = -4; sc.near = 1; sc.far = 25;
    scene.add(sun);
    var tramp = buildTrampoline(scene), dmt = buildDMT(scene), tum = buildTUM(scene), hall = buildHall(scene), mode = { disc: 'TRA', passLens: null };
    var coach = buildCoach(tramp);                                // after the crowd: it goes with the apparatus, and with the crowd on a slow phone
    hall.userData.crowd.push(coach);
    // true colours on the equipment too (this version of three.js brightens plain colours)
    [tramp, dmt, tum].forEach(function (g) {
      var seen = []; g.traverse(function (o) { if (o.isMesh && !o.material.map && !o.material.vertexColors && seen.indexOf(o.material) < 0) { seen.push(o.material); o.material.color.convertSRGBToLinear().multiplyScalar(0.8); } });
    });
    scene.add(sun.target); [soft, rim, fill, sun].forEach(function (l) { l.layers.enable(FAR); });
    var behind = backdrop(renderer, scene, opts.simple);
    function makeTimeline() {
      return mode.disc === 'DMT' ? buildDMTTimeline(elements, parts, mode.passLens, mode.spotters) : mode.disc === 'TUM' ? buildTUMTimeline(elements, parts) : buildTimeline(elements, parts, mode.bounces);
    }
    function setApparatus() {
      var d = mode.disc === 'DMT', tu = mode.disc === 'TUM';
      tramp.visible = !d && !tu; dmt.visible = d; tum.visible = tu;
      if (!tu) coach.userData.place(mode.disc, d ? dmt : tramp);
      var fy = d ? DMT.floor - 0.005 : tu ? TUMT.floor - 0.005 : -1.16;
      if (!tu) { sun.position.x = 2; sun.target.position.x = 0; }
      hall.position.y = fy; behind.stale(); bounceFrom(d ? [0.62, 0.62, 0.6] : tu ? [0.1, 0.2, 0.42] : [0.66, 0.66, 0.64]);
      var ja = JUDGES_AT[mode.disc]; hall.userData.judges.position.set(ja[0], 0, ja[1]);
      if (!d) view.target.x = 0;
    }

    var camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 100);
    var view = { target: new THREE.Vector3(0, 1.8, 0), az: 0, el: 5, dist: 6.8, follow: true };
    var VIEWS = { judges: { az: 0, el: 5, dist: 6.8 }, end: { az: 90, el: 5, dist: 6.8 }, high: { az: 35, el: 26, dist: 9 }, close: { az: 0, el: 3, dist: 4.6 } };
    // The camera does not pan up and down: for each routine it aims at the middle of the athlete's whole height range
    // (the athlete measured from the lowest bed contact to the top of the highest flight) and stands back far enough to keep all of
    // it in frame, never closer than the chosen view.
    var fit = { y: 1.8, half: 0 };
    function fitRoutine() {
      if (!timeline || !parts) return;
      var lo = Infinity, hi = -Infinity, segs = timeline.segs, box = new THREE.Box3();
      for (var i = 0; i < segs.length; i++) for (var k = 0; k <= 12; k++) {
        var f = segs[i].at(k / 12);                       // pose the athlete there and measure it (arms, legs, bed dip)
        parts.root.position.set(f.x || 0, f.y, f.z || 0); parts.root.quaternion.copy(f.q); applyPose(parts, f.pose);
        root.DDBody.extent(THREE, parts, box);
        lo = Math.min(lo, box.min.y); hi = Math.max(hi, box.max.y);
      }
      fit.y = (lo + hi) / 2; fit.half = (hi - lo) / 2 + 0.05;
    }
    // never closer than the chosen view; far enough for the routine's height, and for 1.3 m either side on a narrow screen
    // Zoom (the zoom button): a close camera that follows the athlete up and down instead, for big routines.
    var ZOOM_DIST = 5.5, ZOOM_FLOOR = { TRA: 0.75, DMT: 0.9, TUM: 1 };
    function camDist() {
      if (view.near) return view.near;                              // close-up pictures in tests
      var tn = Math.tan(camera.fov / 2 * DEG), side = (view.zoom ? 1.75 : mode.disc === 'TUM' ? 1.36 : 1.3) / (tn * camera.aspect);      // tumblers reach out longest, hands to toes
      return view.zoom ? Math.max(ZOOM_DIST, side) : Math.max(view.dist, fit.half * 1.15 / tn, side);
    }
    function placeCamera() {
      var a = view.az * DEG, e = view.el * DEG, d = camDist();
      camera.position.set(view.target.x + d * Math.cos(e) * Math.sin(a), view.target.y + d * Math.sin(e), view.target.z + d * Math.cos(e) * Math.cos(a));
      camera.lookAt(view.target);
    }

    var look = { sex: 'female', leotard: LEOTARDS[0], skin: SKINS[0], hair: HAIR[0], easy: true };
    var parts = null, timeline = null, elements = [];
    var state = { t: 0, playing: false, speed: 0.5, stopAt: null, from: 0, skill: -1 };
    var listeners = [];

    function setAthlete(l) {
      for (var k in l) look[k] = l[k];
      look.footCover = root.DDOutfit.footCover(mode.disc, look.footPick || 0);
      if (parts) { scene.remove(parts.root); parts.dispose(); }
      parts = buildAthlete(look);
      coach.userData.set(look.coach || { sex: 'male', skin: SKINS[2], hair: HAIR[1] });
      scene.add(parts.root);
      if (elements.length) { timeline = makeTimeline(); fitRoutine(); }
      render();
    }
    function person(l, r) {
      var k = r(), b = r(); function u() { return (r() + r()) - 1; }     // mostly near the middle
      l.hairStyle = l.sex === 'male' ? (k < 0.5 ? 'crop' : k < 0.72 ? 'buzz' : 'curls') : l.hairStyle === 'bun' ? (k < 0.55 ? 'bun' : 'bunLow') : k < 0.4 ? 'pony' : k < 0.7 ? 'ponyHigh' : 'plait';
      l.face = [u(), u(), u(), u(), u()]; l.beard = l.sex !== 'male' ? 0 : b < 0.55 ? 0.05 : b < 0.82 ? 0.2 : 0.55;
      if (SKINS.indexOf(l.skin) === 3 || SKINS.indexOf(l.skin) === 4) l.hair = HAIR[HAIR.indexOf(l.hair) % 2 ? 3 : 0];
    }
    function randomLook(seed, sex) {
      var r = root.DDRules ? root.DDRules.rng(seed * 7919 + 13) : Math.random;
      var l = { sex: sex || (r() < 0.5 ? 'female' : 'male'), leotard: LEOTARDS[Math.floor(r() * LEOTARDS.length)],
        skin: SKINS[Math.floor(r() * SKINS.length)], hair: HAIR[Math.floor(r() * HAIR.length)] };
      // Uniform (drawn after the look above, so existing routine numbers keep their colours): women a leotard with
      // long or short sleeves, now and then shorts over it; men a singlet with shorts.
      l.sleeves = r() < 0.6 ? 'long' : 'short';
      var sh = r(); l.shorts = l.sex === 'male' || sh < 0.15;
      // shorts are never the colour of the singlet or leotard: white, navy or black (women: black or white)
      l.shortsColor = root.DDOutfit.shortsFor(l.leotard, l.sex === 'male', r());
      l.hairStyle = r() < 0.5 ? 'bun' : 'pony';                  // women: a bun or a ponytail
      l.outfit = root.DDOutfit.choose(l, r);                      // front, back, side stripe and design (drawn last, for the same reason)
      l.coach = { sex: r() < 0.5 ? 'female' : 'male', skin: SKINS[Math.floor(r() * SKINS.length)], hair: HAIR[Math.floor(r() * HAIR.length)], hairStyle: r() < 0.5 ? 'bun' : 'pony' };
      l.footPick = r();                                           // white trampoline shoes or ankle socks (DDOutfit.footCover)
      // No two alike (all drawn last): the hair style, the face, the build, a beard. Very dark skin goes with dark hair.
      person(l, r); person(l.coach, r); l.build = (l.sex === 'male' ? 0.0015 : 0.0005) + 0.0045 * (r() * 2 - 1);
      return l;
    }

    // Where a flight left the bed from (worked out once), or null when it didn't leave from the bed (the run-up to a double mini pass).
    function leftFrom(s, before) {
      if (s.left === undefined) {
        var c = before.kind === 'contact' ? before.at(1) : null, x = c && (mode.disc === 'DMT' ? c.dipX : c.footX);
        s.left = x == null ? null : { x: x, z: c.footZ || 0, span: c.span || 0 };
      }
      return s.left;
    }
    // double mini: the furthest a pass of this round lands, so the camera goes along to a long landing
    function landedX() { return elements.reduce(function (m, el) { return el.land ? Math.max(m, DMT.mat0 + el.land.x) : m; }, DMT.land); }
    function momentAt(t) {
      var segs = timeline.segs, s = segs[segs.length - 1];
      for (var i = 0; i < segs.length; i++) if (t < segs[i].t1) { s = segs[i]; break; }
      return s.at(clamp01((t - s.t0) / s.dur));
    }
    function bodyAt(t) { var f = momentAt(t); parts.root.position.set(f.x || 0, f.y, f.z || 0); parts.root.quaternion.copy(f.q); applyPose(parts, f.pose); }
    function frameAt(t) {
      if (!timeline) return;
      var segs = timeline.segs, s = segs[segs.length - 1];
      for (var i = 0; i < segs.length; i++) if (t < segs[i].t1) { s = segs[i]; break; }
      var f = s.at(clamp01((t - s.t0) / s.dur));
      var spring = mode.disc !== 'TUM' && s.kind === 'flight' && i > 0 ? leftFrom(s, segs[i - 1]) : null, ring = spring && bedRing(t - s.t0, s.t1 - t, s.v0 || 0);
      if (mode.disc === 'DMT') dmt.userData.setDip(f.dip || 0, spring ? spring.x : f.dipX || 0, ring);
      else if (mode.disc === 'TRA') tramp.userData.setDip(f.dip || 0, spring ? spring.x : f.footX != null ? f.footX : f.x || 0, spring ? spring.z : f.footZ != null ? f.footZ : f.z || 0, spring ? spring.span : f.span || 0, ring);
      if (mode.disc !== 'TRA') (mode.disc === 'DMT' ? dmt : tum).userData.setMat(timeline.touches, t);
      if (mode.disc === 'TUM') {                                    // the main light travels down the track with the athlete
        tum.userData.setTrack(timeline.touches, t); sun.position.x = (f.x || 0) + 2; sun.target.position.x = f.x || 0;
      }
      if (view.follow) view.target.x = mode.disc === 'DMT' ? lerp(view.target.x, Math.min(Math.max(-1.5, Math.min(Math.max(3, landedX() - 0.5), f.x || 0)), (f.x || 0) + camDist() * Math.tan(camera.fov / 2 * DEG) * camera.aspect - 1.25), 0.08) : mode.disc === 'TUM' ? (Math.abs((f.x || 0) - view.target.x) > 3 ? (f.x || 0) : lerp(view.target.x, f.x || 0, 0.12)) : view.zoom ? (camera.aspect > 1.3 ? 0.5 : 0.85) * (f.x || 0) : 0;   // trampoline zoom: half the travel (most of it on a phone's narrower picture)
      if (parts.tail) parts.tail.update(t, bodyAt);                 // a ponytail or plait swings (js/dd-hair.js)
      bodyAt(t); bodyShade(parts);
      // zoom: follow the hips, but never below standing height (the camera would look up under the bed)
      if (view.follow) view.target.y = view.zoom ? Math.max(f.y, ZOOM_FLOOR[mode.disc] || 1) : fit.y;
      var k = -1;
      timeline.skills.forEach(function (sk, j) { if (t >= sk.start && t < sk.end) k = j; });
      if (k !== state.skill) { state.skill = k; emit('skill', k); }
    }
    // Slow twists: normal speed, slowing only while the athlete is twisting (and just before, so the start isn't missed).
    var SLOW_TWIST = 0.25, slowNow = 1;
    function twistSpeed(t) {                                      // twists a second in the air at time t (0 on the bed or not twisting)
      var segs = timeline.segs, s = null;
      for (var i = 0; i < segs.length; i++) if (t < segs[i].t1) { s = segs[i]; break; }
      if (!s || s.kind !== 'flight' || !s.el) return 0;
      var u = (t - s.t0) / s.dur, d = 0.01 / s.dur, a = s.at(clamp01(u - d)), b = s.at(clamp01(u + d));
      return a.tw == null ? 0 : Math.abs(b.tw - a.tw) / 360 / ((clamp01(u + d) - clamp01(u - d)) * s.dur);
    }
    function pace(dt) {
      var want = state.slowTwists && Math.max(twistSpeed(state.t), twistSpeed(state.t + 0.05)) > 0.35 ? Math.min(1, SLOW_TWIST / state.speed) : 1;
      slowNow += (want - slowNow) * Math.min(1, dt * 14); return state.speed * slowNow;
    }
    function render() { if (!ready) return; placeCamera(); behind.draw(camera, detail > 2 ? 0.65 : 0.55); renderer.render(scene, camera); dirty = false; }
    /* Before the first picture: every piece of drawing code is started at once and the graphics driver prepares them side by side, while
       the page stays usable. One at a time (what drawing straight away does) froze a Windows PC for seconds. */
    var ready = false, started = 0;
    function prepare() {
      var gl = renderer.getContext(), ext = gl.getExtension('KHR_parallel_shader_compile'), progs = renderer.info.programs;
      if (!started) { started = performance.now(); renderer.debug.checkShaderErrors = false; renderer.compile(scene, camera); if (ext) return; }
      var took = performance.now() - started;
      if (ext && took < 20000 && progs.some(function (p) { return !gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR); })) { if (took > 400 && !stops) say('Getting the 3D ready&hellip;'); return; }
      progs.forEach(function (p) { if (!gl.isContextLost() && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) console.error('Drawing code failed: ' + p.name + ' ' + gl.getProgramInfoLog(p.program)); });
      renderer.debug.checkShaderErrors = true; ready = true; if (!stops) say(''); render();
    }
    // Paused, the picture is drawn again only when something has changed (saves the phone's battery).
    var dirty = true, onScreen = true;
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { onScreen = e[e.length - 1].isIntersecting; if (onScreen) dirty = true; }).observe(wrap);
    function emit(name, v) { listeners.forEach(function (l) { if (l.name === name) l.fn(v); }); }

    function setDetail(d) {
      detail = d; var q = DETAIL[d];
      renderer.setPixelRatio(Math.min(q.px, window.devicePixelRatio || 1));
      sun.castShadow = q.shadow > 0;
      scene.environment = d > 0 ? envLight : null; soft.intensity = d > 0 ? 0.12 : 0.6;
      if (q.shadow && sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
      hall.userData.crowd.forEach(function (o) { o.visible = !!q.crowd; }); behind.stale();
      resize();
    }
    // While playing, the time between pictures is watched: under about 45 a second for a second, the detail goes down a step. If
    // that doesn't help (a phone saving battery can be held at 30), it goes back and is left alone.
    var watch = { n: 0, sum: 0, before: 0, done: false };
    function watchSpeed(ms) {
      if (watch.done || ms > 250) return;                         // a pause (another app, a tab change) doesn't count
      watch.n++; watch.sum += ms; if (watch.n < 50) return;
      var avg = watch.sum / watch.n; watch.n = watch.sum = 0;
      if (watch.before) { if (avg > watch.before * 0.92) { watch.done = true; setDetail(watch.from); return; } watch.before = 0; }
      if (avg > 22 && detail > 0) { watch.before = avg; watch.from = detail; setDetail(detail - 1); }
    }

    var last = 0, still = 0;
    function loop(now) {
      requestAnimationFrame(loop);
      if (!ready) { prepare(); return; }
      var gap = last ? now - last : 0, dt = Math.min(0.05, gap / 1000); last = now;
      if (state.playing && timeline) {
        still = 0; if (onScreen) watchSpeed(gap);
        var tPrev = state.t;
        state.t += dt * pace(dt);
        var end = state.stopAt != null ? state.stopAt : timeline.total;
        // a double mini pair waits after each pass so the judge is ready for the next
        (timeline.breaks || []).forEach(function (b, i) {
          if (state.playing && tPrev < b - 1e-6 && state.t >= b - 1e-6 && b < end) {
            state.t = b; state.playing = false; emit('state', false); emit('break', i + 2);
          }
        });
        if (state.playing && state.t >= end && state.loop && state.stopAt != null) state.t = state.from;   // loop one skill
        else if (state.playing && state.t >= end) { state.t = end; state.playing = false; emit('state', false); }
        frameAt(state.t); emit('time', state.t);
        dirty = true;
      } else if (timeline && view.follow && still++ < 90) {                         // the camera may still be easing to its place
        var cx = view.target.x, cy = view.target.y; frameAt(state.t);
        if (Math.abs(view.target.x - cx) > 1e-4 || Math.abs(view.target.y - cy) > 1e-4) dirty = true;
      }
      if (dirty && onScreen && wrap.getClientRects().length) render();
    }

    function resize() {
      // the pinned video (dd-pinned, while a row's skill plays) is lower, to leave room for the answers
      var w = wrap.clientWidth || 600, pinned = wrap.closest('.dd-pinned'), h = pinned ? 190 : Math.round(Math.min(window.innerHeight * (w < 500 ? 0.54 : 0.6), Math.max(w < 500 ? w * 1.2 : 260, w * 0.6)));   // taller than wide on a phone, so the athlete is bigger
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
      hall.userData.judges.visible = camera.aspect > 1.3;          // on a phone the judges' table would sit across the bottom of the picture
      render();
    }
    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(function () { resize(); }).observe(wrap);

    // Drag to orbit. No wheel or pinch zoom: the view buttons set the distance, and the page never zooms by accident.
    var drag = null, pinch = null, cvs = renderer.domElement;
    cvs.style.touchAction = opts.fixedView ? 'pan-y' : 'none';     // fixed view: the page still scrolls over it
    if (opts.fixedView) cvs.style.cursor = 'default';
    cvs.addEventListener('pointerdown', function (e) { if (opts.fixedView) return; drag = { x: e.clientX, y: e.clientY, az: view.az, el: view.el }; cvs.setPointerCapture(e.pointerId); });
    cvs.addEventListener('pointermove', function (e) {
      if (!drag || pinch) return;
      view.az = drag.az - (e.clientX - drag.x) * 0.4;
      view.el = Math.max(-5, Math.min(80, drag.el + (e.clientY - drag.y) * 0.3));
      dirty = true; emit('view', 'free');
    });
    cvs.addEventListener('pointerup', function () { drag = null; });
    cvs.addEventListener('touchstart', function (e) { if (e.touches.length === 2) { pinch = true; drag = null; } }, { passive: true });
    cvs.addEventListener('touchend', function (e) { if (!e.touches.length) pinch = null; });

    var api = {
      load: function (els, lookOpts, m) {
        elements = els.slice();
        mode = { disc: m && (m.disc === 'DMT' || m.disc === 'TUM') ? m.disc : 'TRA', passLens: m && m.passLens || null, spotters: m && m.spotters || null, bounces: !!(m && m.bounces) };
        setApparatus();
        setAthlete(lookOpts || {});                                 // always: the feet are covered or bare by discipline
        if (!elements.length) { timeline = makeTimeline(); fitRoutine(); }   // (setAthlete has just made it otherwise)
        state.t = 0; state.playing = false; state.stopAt = null; state.skill = -2; still = 0; if (state.loop) { state.loop = false; emit('loop', false); }
        frameAt(0); emit('time', 0); emit('state', false); render();
      },
      play: function () {
        if (!timeline) return;
        if (state.stopAt != null && state.t >= state.stopAt - 1e-6) { if (state.loop) state.t = state.from; else state.stopAt = null; }
        if (state.t >= timeline.total - 1e-6) state.t = 0;
        state.playing = true; emit('state', true);
      },
      pause: function () { state.playing = false; emit('state', false); },
      toggle: function () { if (state.playing) api.pause(); else api.play(); },
      playAll: function () { if (state.loop) { state.loop = false; emit('loop', false); } state.t = 0; state.stopAt = null; api.play(); },
      playSkill: function (i) {
        var sk = timeline && timeline.skills[i]; if (!sk) return;
        state.t = state.from = sk.start; state.stopAt = Math.min(timeline.total, sk.end + 0.3); state.playing = true; emit('state', true);
      },
      // Loop one skill: on, it plays skill i over and over until it's turned off or the whole routine is played.
      setLoop: function (on, i) { state.loop = !!on; if (on) api.playSkill(i); else if (state.stopAt != null) state.stopAt = null; emit('loop', state.loop); },
      get loop() { return !!state.loop; },
      // One frame (a 30th of a second, as in the videos) forward (1) or back (-1).
      step: function (dir) {
        if (!timeline) return;
        if (state.playing) api.pause();
        state.t = Math.max(0, Math.min(timeline.total, state.t + dir / 30)); still = 0;
        for (var i = 0; i < 30; i++) frameAt(state.t); emit('time', state.t); dirty = true;
      },
      seek: function (t) { state.t = Math.max(0, Math.min(timeline ? timeline.total : 0, t)); if (!state.loop) state.stopAt = null; for (var i = 0; i < 30; i++) frameAt(state.t); emit('time', state.t); render(); },
      setSpeed: function (s) { state.speed = s; },
      setSlowTwists: function (on) { state.slowTwists = !!on; slowNow = 1; },
      get _detail() { return detail; }, get _ready() { return ready; }, get _programs() { return renderer.info.programs.length; }, _gl: function () { return renderer.getContext(); }, _setDetail: setDetail, _watch: watchSpeed,
      get _coach() { return coach.parent.visible && coach.visible ? coach.userData.sex : ''; },
      _twistSpeed: twistSpeed,                                   // for the tests
      setZoom: function (on) { view.zoom = !!on; frameAt(state.t); render(); },
      get zoom() { return !!view.zoom; },
      setView: function (name) { var v = VIEWS[name]; if (v) { view.az = v.az; view.el = v.el; view.dist = v.dist; dirty = true; } },
      _view: function (az, el) { view.az = az; view.el = el; dirty = true; },
      // for the tests: how much of the athlete is on screen (0..1 of the bounding box's corners) at the current time
      _inFrameAt: function (t, margin) { state.t = t; for (var i = 0; i < 30; i++) frameAt(t); return api._inFrame(margin); },   // no drawing: quick in tests
      _inFrame: function (margin) {   // margin: share of the frame to stay inside, e.g. 0.9
        placeCamera(); camera.updateMatrixWorld();
        var box = root.DDBody.extent(THREE, parts, new THREE.Box3()), inside = 0, c = new THREE.Vector3();
        for (var i = 0; i < 8; i++) {
          c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
          if (Math.abs(c.x) <= (margin || 1) && Math.abs(c.y) <= (margin || 1)) inside++;
        }
        return inside / 8;
      },
      _tail: function () { return parts.tail ? parts.tail.points.map(function (p) { return parts.neck.localToWorld(p.clone()); }) : null; },   // the ponytail's points in the hall
      _at: function (t) { var segs = timeline.segs, s = segs[segs.length - 1]; for (var i = 0; i < segs.length; i++) if (t < segs[i].t1) { s = segs[i]; break; } var f = s.at(clamp01((t - s.t0) / s.dur)); return { y: f.y, x: f.footX != null ? f.footX : f.x || 0, z: f.footZ != null ? f.footZ : f.z || 0, dip: f.dip || 0, kind: s.kind, pose: f.pose }; },   // x, z: where the feet are on the bed
      _frame: function (y, dist) { fit.y = y; fit.half = 0; view.near = dist; },          // for close-up pictures in tests: aim height, no fit
      _cam: function () { return { y: view.target.y, d: camDist() }; },   // for the tests: camera aim height and distance
      setEasy: function (on) { setAthlete({ easy: !!on }); frameAt(state.t); },
      setAthlete: function (l) { setAthlete(l); frameAt(state.t); },
      randomLook: randomLook,
      get total() { return timeline ? timeline.total : 0; },
      get time() { return state.t; },
      get skills() { return timeline ? timeline.skills : []; },
      get breaks() { return timeline ? timeline.breaks : []; },   // the stops between passes (seconds)
      on: function (name, fn) { listeners.push({ name: name, fn: fn }); },
      resize: resize
    };
    setAthlete({});
    if (opts.simple) { watch.done = true; setDetail(detail); } else resize();
    requestAnimationFrame(loop);
    return api;
  }

  root.DDViewer = { create: create, _poses: P, _grip: GRIP, _armsDown: armsDown,
    // for the tests: the figure and the bed's hollow, without a page or WebGL
    _give: { at: giveAt, shape: giveShape, sizes: GIVE, soft: softTop },
    _fig: { middle: middleOf, build: buildAthlete, applyPose: applyPose, bedProfile: bedProfile, bed: BED, ring: bedRing, pull: edgePull },
    // for the tests: a tumbling pass's timeline and the hand / ankle points, without a page or WebGL
    _tum: { timeline: function (els, sex) { return buildTUMTimeline(els, { B: BODY[sex] || BODY.female }); },
      handLocal: function (p, sex) { return handLocal(BODY[sex] || BODY.female, p); }, ankleLocal: function (p, sex) { return ankleLocal(BODY[sex] || BODY.female, p); },
      track: TUMT, dmt: DMT, specials: TUM_SP,
      traTimeline: function (els, sex, bounces) { return buildTimeline(els, { B: BODY[sex] || BODY.female }, bounces); },
      dmtTimeline: function (els, sex, passLens, spotters) { return buildDMTTimeline(els, { B: BODY[sex] || BODY.female }, passLens || null, spotters || null); } } };
})(this);
