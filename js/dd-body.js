/* ==========================================================================
   DIFFICULTY TRAINER ATHLETE (dd.html, used by js/dd-viewer.js)
   One smooth body that bends at the ankles, toes, knees, hips, back, neck, shoulders, elbows, wrists and fingers.
   - The shape comes from data/dd-body.js (made by tools/dd-body/build.js): the left half of a man and a woman standing in
     a star pose. Here it is mirrored and tied to the bones ("skinning"), so the graphics chip bends it.
   - Big joints have in-between bones that turn part of the way (a quarter, a half ...), so a deep tuck or arms overhead bend
     in a curve and don't pinch.
   - The leotard, singlet and face are drawn on the skin by js/dd-outfit.js; shorts are a second, slightly larger layer.
   - build() returns the parts js/dd-viewer.js moves (applyPose). Joint lengths (BODY) decide all the movement: don't
     change them without changing the shape tool too.
   ========================================================================== */
(function (root) {
  'use strict';
  var DEG = Math.PI / 180;
  var BODY = {
    male:   { thigh: 0.43, shin: 0.43, hipW: 0.09, shW: 0.205, torso: 0.5, upper: 0.3, fore: 0.37, headR: 0.105 },
    female: { thigh: 0.41, shin: 0.41, hipW: 0.095, shW: 0.17, torso: 0.47, upper: 0.28, fore: 0.35, headR: 0.1 }
  };
  var BIND = { abd: 50, hipAbd: 10 };                            // the star pose the shape is made in: arms and legs out (degrees)
  var SPINE_MID = 0.45;                                          // where the upper back bends, as a share of the trunk
  var PALM = 0.085, WRIST = 0.055;                               // the wrist is 5.5 cm up from the end of `fore` (the middle of the palm)
  var SH = [0.25, 0.5, 0.75], HIP = [0.25, 0.5, 0.75], KNEE = [1 / 3, 2 / 3], ELBOW = [1 / 3, 2 / 3];

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  function bytes(b64) {
    if (typeof atob === 'function') { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
    var b = Buffer.from(b64, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  }

  // The shapes are stored as steps from the point before, low bytes first then high bytes (tools/dd-body/build.js, pack).
  function unstep(b64, gap) {
    var b = new Uint8Array(bytes(b64)), n = b.length / 2, o = new Uint16Array(n);
    for (var i = 0; i < n; i++) { var q = b[i] | b[n + i] << 8; o[i] = (q >> 1 ^ -(q & 1)) + (i < gap ? 0 : o[i - gap]); }
    return o;
  }

  /* ---------- Bones ----------
     Order: pelvis, spine, chest, half neck, neck, then for each side (-1, +1): 3 part-way shoulders, upper arm, 2 part-way
     elbows, forearm, hand, fingers, 3 part-way hips, thigh, 2 part-way knees, shin, foot, toes. */
  var CORE = 5, SIDE = 18, IX = { sh: 0, arm: 3, el: 4, fore: 6, hand: 7, fing: 8, hip: 9, thigh: 12, kn: 13, shin: 15, foot: 16, toe: 17 };
  function skeleton(THREE, B) {
    var bones = [];
    function bone(parent, x, y, z) { var b = new THREE.Bone(); b.position.set(x, y, z); if (parent) parent.add(b); bones.push(b); return b; }
    function set(fr, parent, x, y, z) { return fr.map(function () { return bone(parent, x, y, z); }); }
    var pelvis = bone(null, 0, -0.07, 0), spine = bone(pelvis, 0, 0, 0), mid = B.torso * SPINE_MID, chest = bone(spine, 0, mid, 0);
    var nk = B.torso - 0.04 - mid, neckHalf = bone(chest, 0, nk, 0), neck = bone(chest, 0, nk, 0);
    var arms = [], legs = [];
    [-1, 1].forEach(function (side) {
      var sy = B.torso - 0.06 - mid, sz = side * (B.shW + 0.02);
      var shPart = set(SH, chest, 0, sy, sz), sh = bone(chest, 0, sy, sz);
      var elPart = set(ELBOW, sh, 0, -B.upper, 0), el = bone(sh, 0, -B.upper, 0);
      var hand = bone(el, 0, -B.fore + WRIST, 0), fing = bone(hand, 0, -PALM, 0);
      arms.push({ sh: sh, el: el, hand: hand, fingers: fing, shPart: shPart, elPart: elPart, side: side });
      var hz = side * B.hipW, hipPart = set(HIP, pelvis, 0, 0, hz), hip = bone(pelvis, 0, 0, hz);
      var knPart = set(KNEE, hip, 0, -B.thigh, 0), knee = bone(hip, 0, -B.thigh, 0);
      var ankle = bone(knee, 0, -B.shin, 0), toes = bone(ankle, 0.112, -0.028, 0);
      legs.push({ hip: hip, knee: knee, ankle: ankle, toes: toes, hipPart: hipPart, knPart: knPart, side: side });
    });
    return { bones: bones, pelvis: pelvis, spine: spine, chest: chest, neckHalf: neckHalf, neck: neck, arms: arms, legs: legs };
  }
  // The star pose.
  function bindPose(sk) {
    sk.arms.forEach(function (A) { SH.forEach(function (f, i) { A.shPart[i].rotation.set(-A.side * BIND.abd * f * DEG, 0, 0); }); A.sh.rotation.set(-A.side * BIND.abd * DEG, 0, 0); });
    sk.legs.forEach(function (L) { HIP.forEach(function (f, i) { L.hipPart[i].rotation.set(-L.side * BIND.hipAbd * f * DEG, 0, 0); }); L.hip.rotation.set(-L.side * BIND.hipAbd * DEG, 0, 0); });
  }

  /* ---------- How the skin follows the bones ----------
     For a point of the left half (z >= 0) in the star pose: up to four [bone, share]. Along a joint the share passes from one
     bone to the next through the part-way bones. */
  function chain(list, t, share, out) {
    var x = clamp01(t) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(x)), f = x - i;
    if (1 - f > 0.002) out.push([list[i], share * (1 - f)]); if (f > 0.002) out.push([list[i + 1], share * f]);
  }
  var CA = Math.cos(BIND.abd * DEG), SA = Math.sin(BIND.abd * DEG), CL = Math.cos(BIND.hipAbd * DEG), SL = Math.sin(BIND.hipAbd * DEG);
  function weights(B, x, y, z) {
    var o = CORE + SIDE, out = [], sy = B.torso - 0.13, sz = B.shW + 0.02;         // the +1 side's bones
    // arm: s along it from the shoulder, r away from its middle line
    var dy = y - sy, dz = z - sz, s = -dy * CA + dz * SA, a = dy * SA + dz * CA, r = Math.hypot(x, a);
    var near = 1 - smooth((r - (s > 0.2 ? 0.085 : 0.062)) / 0.045), t = smooth((s + 0.06) / 0.09) * near;
    var W = B.fore - WRIST, male = B === BODY.male;
    if (t > 0.002 && (y > 0 || s > 0.25)) {
      if (s < B.upper - 0.055) chain([2, o + IX.sh, o + IX.sh + 1, o + IX.sh + 2, o + IX.arm], t, 1, out);
      else if (s < B.upper + 0.1) chain([o + IX.arm, o + IX.el, o + IX.el + 1, o + IX.fore], smooth((s - B.upper + 0.05) / 0.1), 1, out);
      else {
        var h = s - B.upper - W, k = male ? 1.1 : 1, thumb = a < -0.034 * k;
        if (h < 0.05) chain([o + IX.fore, o + IX.hand], smooth((h + 0.03) / 0.05), 1, out);
        else chain([o + IX.hand, o + IX.fing], thumb ? 0 : smooth((h - PALM + 0.016) / 0.032), 1, out);
      }
      return out;
    }
    if (y > B.torso - 0.12) {                                      // neck and head (the shoulders' slope stays with the chest)
      var up = smooth((y - (B.torso - 0.12)) / 0.09) * (1 - smooth((Math.hypot(x, z) - 0.06) / 0.05) * (1 - smooth((y - B.torso + 0.03) / 0.04)));
      chain([2, 3, 4], up, 1, out); return out;
    }
    // trunk: pelvis, lower back, chest
    var t1 = smooth((y + 0.05) / 0.12), t2 = smooth((y - 0.05) / 0.17), hipShare = 1 - t1;
    if (t1 * t2 > 0.002) out.push([2, t1 * t2]); if (t1 * (1 - t2) > 0.002) out.push([1, t1 * (1 - t2)]);
    if (hipShare > 0.002) {
      var ly = y + 0.07, lz = z - B.hipW, ls = -ly * CL + lz * SL, H = B.thigh, K = B.shin;
      if (ls < 0.16) {
        // the crease runs higher at the front than under the seat; the middle (crotch) stays with the pelvis
        var th = smooth((ls + 0.3 * x + 0.055) / 0.15) * smooth((z + (ls > 0.1 ? (ls - 0.1) : 0)) / 0.05);
        chain([0, o + IX.hip, o + IX.hip + 1, o + IX.hip + 2, o + IX.thigh], th, hipShare, out);
      } else if (ls < H + 0.12) chain([o + IX.thigh, o + IX.kn, o + IX.kn + 1, o + IX.shin], smooth((ls - H + 0.055) / 0.11), hipShare, out);
      else {
        var f = ls - H - K, toe = f > -0.005 ? smooth((x - 0.095) / 0.035) : 0;
        if (toe > 0.002) chain([o + IX.foot, o + IX.toe], toe, hipShare, out);
        else chain([o + IX.shin, o + IX.foot], smooth((f + 0.045) / 0.05 + (x > 0.03 ? (x - 0.03) * 20 : 0)), hipShare, out);
      }
    }
    return out;
  }

  /* ---------- Shapes ---------- */
  var cache = {};
  // A whole shape from its stored left half: the middle points come first and are shared.
  function whole(THREE, d) {
    var p = new Int16Array(unstep(d.pos, 3).buffer), t = unstep(d.idx, 3), n = p.length / 3, m = d.mid, all = n * 2 - m, pos = new Float32Array(all * 3), idx = new Uint16Array(t.length * 2), i;
    for (i = 0; i < n * 3; i++) pos[i] = p[i] / 20000;
    for (i = m; i < n; i++) { var q = (n + i - m) * 3; pos[q] = pos[i * 3]; pos[q + 1] = pos[i * 3 + 1]; pos[q + 2] = -pos[i * 3 + 2]; }
    function flip(v) { return v < m ? v : n + v - m; }
    for (i = 0; i < t.length; i += 3) { idx[i] = t[i]; idx[i + 1] = t[i + 1]; idx[i + 2] = t[i + 2]; var j = t.length + i; idx[j] = flip(t[i]); idx[j + 1] = flip(t[i + 2]); idx[j + 2] = flip(t[i + 1]); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals(); g.userData.half = n; g.userData.mid = m; return g;
  }
  function shape(THREE, sex, name) {
    var key = sex + name; if (cache[key]) return cache[key];
    var g = whole(THREE, root.DDBodyData[sex][name]);
    if (name === 'body') {
      var B = BODY[sex], pos = g.attributes.position, all = pos.count, n = g.userData.half, si = new Uint8Array(all * 4), sw = new Float32Array(all * 4);
      for (var i = 0; i < all; i++) {
        var w = weights(B, pos.getX(i), pos.getY(i), Math.abs(pos.getZ(i))).sort(function (p, q) { return q[1] - p[1]; }).slice(0, 4), sum = 0;
        w.forEach(function (e) { sum += e[1]; });
        w.forEach(function (e, k) { si[i * 4 + k] = i >= n && e[0] >= CORE ? e[0] - SIDE : e[0]; sw[i * 4 + k] = e[1] / sum; });
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
    cache[key] = g; return g;
  }

  /* Hair styles. tie: where the hair is drawn back to; bun: the bun's middle; out: the way a tail leaves the head (all from the
     head's centre, as a share of the head size). A buzz cut has no shape of its own: it is drawn on the skin (js/dd-outfit.js). */
  var HAIR = {
    bun: { male: false, cap: 'hairCap', tie: [-0.098, 0.07], bun: [-0.1, 0.074] },
    bunLow: { male: false, cap: 'hairCap', tie: [-0.113, 0.02], bun: [-0.119, 0.018] },
    pony: { male: false, cap: 'hairCap', tie: [-0.114, 0.045], tail: 'tail', out: [-1, 0.1] },
    ponyHigh: { male: false, cap: 'hairCap', tie: [-0.086, 0.09], tail: 'tail', out: [-0.8, 0.6] },
    plait: { male: false, cap: 'hairCap', tie: [-0.113, 0.008], tail: 'plait', out: [-0.8, -0.7] },
    crop: { male: true, cap: 'hairCap', tie: [0, 0] }, curls: { male: true, cap: 'hairCurls', part: 4, tie: [0, 0] }, buzz: { male: true, cap: null, tie: [0, 0] }
  };
  function build(THREE, look) {
    var sex = look.sex === 'male' ? 'male' : 'female', B = BODY[sex], sk = skeleton(THREE, B), rig = new THREE.Group(), O = root.DDOutfit;
    rig.add(sk.pelvis); bindPose(sk); rig.updateMatrixWorld(true);
    var skel = new THREE.Skeleton(sk.bones);                      // remembers the star pose
    var fit = { B: B, male: sex === 'male', headY: B.torso - 0.04 - 0.07 + B.headR + 0.09 };
    function skinned(m, cast) {
      var o = new THREE.SkinnedMesh(shape(THREE, sex, 'body'), m); o.bind(skel, new THREE.Matrix4()); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = cast; rig.add(o); return o;
    }
    var bodyM = skinned(look.tracksuit ? O.tracksuitMaterial(THREE, look, fit) : O.material(THREE, look, fit), !look.tracksuit);
    if (!look.tracksuit && (look.sex === 'male' || look.shorts)) skinned(O.shortsMaterial(THREE, look, fit), false);
    // hair moves with the head; a ponytail or plait swings from its tie (js/dd-hair.js)
    var hr = B.headR / 0.1, headY = B.headR + 0.09, style = HAIR[look.hairStyle] && (HAIR[look.hairStyle].male === (sex === 'male')) ? look.hairStyle : sex === 'male' ? 'crop' : 'bun', h = HAIR[style], tail = null;
    function put(name, part, at) {
      var m = new THREE.Mesh(shape(THREE, sex, name), O.hairMaterial(THREE, look, part, h.tie)); m.position.set(at ? at[0] * hr : 0, headY + (at ? at[1] * hr : 0), 0); m.castShadow = true; sk.neck.add(m);
    }
    if (h.cap) put(h.cap, h.part || 0);
    if (h.bun) put('bun', 1, h.bun);
    if (h.tail) {
      var n = new THREE.Vector3(h.out[0], h.out[1], 0).normalize();
      tail = root.DDHair.tail(THREE, shape(THREE, sex, h.tail), O.hairMaterial(THREE, look, h.tail === 'plait' ? 3 : 2, h.tie), { neck: sk.neck, chest: sk.chest, tie: new THREE.Vector3(h.tie[0] * hr, headY + h.tie[1] * hr, 0), out: n,
        len: 0.27, stiff: h.tail === 'plait' ? 110 : 330, bend: h.tail === 'plait' ? 110 : 70, head: { x: -0.012 * hr, y: headY + 0.02 * hr, r: 0.112 * hr }, back: { y: B.torso * (1 - SPINE_MID) - 0.09, z: B.shW * 0.6, r: 0.1 } });
    }
    return { root: rig, pelvis: sk.pelvis, spine: sk.spine, chest: sk.chest, neck: sk.neck, neckHalf: sk.neckHalf, arms: sk.arms, legs: sk.legs, tail: tail, B: B, mesh: bodyM, skeleton: skel,
      dispose: function () { rig.traverse(function (o) { if (o.isMesh) o.material.dispose(); }); skel.dispose(); if (tail) tail.dispose(); } };
  }
  // Turns the part-way bones once the real joints are set. rx out, rz forward, ry across the body, in radians; elbow, knee: radians.
  function partWay(A, frs, list, rx, rz, ry) { for (var i = 0; i < frs.length; i++) list[i].rotation.set(rx * frs[i], (ry || 0) * frs[i], rz * frs[i]); }

  // Where the body reaches to (world), for the camera: the joints and tips, with room for the flesh.
  function extent(THREE, parts, box) {
    var v = new THREE.Vector3(); box.makeEmpty(); parts.root.updateMatrixWorld(true);
    function add(o, x, y, z, r) { v.set(x, y, z).applyMatrix4(o.matrixWorld); box.min.set(Math.min(box.min.x, v.x - r), Math.min(box.min.y, v.y - r), Math.min(box.min.z, v.z - r)); box.max.set(Math.max(box.max.x, v.x + r), Math.max(box.max.y, v.y + r), Math.max(box.max.z, v.z + r)); }
    add(parts.neck, 0, parts.B.headR + 0.09, 0, 0.13); add(parts.pelvis, 0, 0, 0, 0.13); add(parts.chest, 0, 0.1, 0, 0.13);
    parts.arms.forEach(function (A) { add(A.el, 0, 0, 0, 0.04); add(A.fingers, 0, -0.07, 0, 0.02); });
    parts.legs.forEach(function (L) { add(L.knee, 0, 0, 0, 0.055); add(L.ankle, 0, -0.01, 0, 0.035); add(L.toes, 0.05, 0, 0, 0.02); });
    return box;
  }

  var api = { BODY: BODY, HAIR: HAIR, BIND: BIND, SPINE_MID: SPINE_MID, SH: SH, HIP: HIP, KNEE: KNEE, ELBOW: ELBOW, build: build, partWay: partWay, extent: extent, weights: weights };
  root.DDBody = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
