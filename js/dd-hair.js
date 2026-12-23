/* Difficulty Trainer: a ponytail or plait that moves by itself.
   A short chain of points hangs from its tie on the head. Each step it feels gravity, the air it moves through, and the pull of
   the tie, and it can't go through the head, neck or shoulders. Time is the routine's own time, so slow motion slows it too.
   Steps are at fixed moments. After a jump (seek, loop, a frame back) it is run again from a little earlier, so the same moment
   always looks (nearly) the same. */
(function (root) {
  'use strict';
  var STEP = 1 / 120, WARM = 240, N = 5;                          // seconds a step; steps run before a jump's moment; pieces in the chain
  var AIR = 0.2, SLOW = 3.5;                                      // air: 0.2 = it falls at about 7 m/s at most; SLOW: loses speed gently

  /* o: { neck, chest: bones; tie: where it is tied, out: the way it leaves the head (both in the neck's frame); len: metres;
          head: { x, y, r }: a ball for the head in the neck's frame; back: { y, z, r }: the shoulders in the chest's frame;
          stiff: how firmly the tie holds the first piece out from the head; bend: how firmly the rest stays straight } */
  function chain(THREE, o) {
    var V = THREE.Vector3, seg = o.len / N, p = [], old = [], now = [], was = [], n = null, i;
    for (i = 0; i <= N; i++) { p.push(new V()); old.push(new V()); now.push(new V()); was.push(new V()); }
    var a = new V(), dir = new V(), head = new V(), s1 = new V(), s2 = new V(), nk = new V(), v = new V(), w = new V(), inv = new THREE.Matrix4(), last = new V(), was0 = new V();

    function place() {                                            // where the head and shoulders are now
      o.neck.updateWorldMatrix(true, false); o.chest.updateWorldMatrix(true, false);
      var m = o.neck.matrixWorld;
      a.copy(o.tie).applyMatrix4(m); dir.copy(o.out).transformDirection(m); head.set(o.head.x, o.head.y, 0).applyMatrix4(m); nk.set(0, 0, 0).applyMatrix4(m);
      s1.set(-0.01, o.back.y, -o.back.z).applyMatrix4(o.chest.matrixWorld); s2.set(-0.01, o.back.y, o.back.z).applyMatrix4(o.chest.matrixWorld);
    }
    function push(q, c, r) { v.subVectors(q, c); var d = v.length(); if (d < r && d > 1e-6) q.addScaledVector(v, (r - d) / d); }
    function pushLine(q, b, c, r) {
      w.subVectors(c, b); var t = v.subVectors(q, b).dot(w) / Math.max(1e-9, w.lengthSq()); w.multiplyScalar(Math.max(0, Math.min(1, t))).add(b); push(q, w, r);
    }
    function solve() {
      for (var k = 0; k < 5; k++) {
        p[0].copy(a);
        for (i = 1; i <= N; i++) { push(p[i], head, o.head.r); pushLine(p[i], s1, s2, o.back.r); pushLine(p[i], nk, head, 0.07); }
        for (i = 1; i <= N; i++) { v.subVectors(p[i], p[i - 1]); var d = v.length() || 1e-6; p[i].copy(p[i - 1]).addScaledVector(v, seg / d); }
      }
    }
    function step() {
      place();
      if (a.distanceTo(last) > 0.5) { v.subVectors(a, last); for (i = 0; i <= N; i++) { p[i].add(v); old[i].add(v); } }   // put somewhere else (the next pass)
      last.copy(a); was0.copy(p[0]);
      for (i = 1; i <= N; i++) {
        v.subVectors(p[i], old[i]).divideScalar(STEP); old[i].copy(p[i]);
        var drag = Math.min(1 / STEP, SLOW + AIR * v.length());
        v.multiplyScalar(1 - drag * STEP); v.y -= 9.81 * STEP;
        if (i === 1) w.copy(a).addScaledVector(dir, seg).sub(old[1]).multiplyScalar(o.stiff * STEP);        // the tie holds the first piece out from the head
        else w.copy(old[i - 1]).multiplyScalar(2).sub(i === 2 ? was0 : old[i - 2]).sub(old[i]).multiplyScalar(o.bend * STEP);
        v.add(w); p[i].addScaledVector(v, STEP);
      }
      solve();
    }
    function keep() { inv.copy(o.neck.matrixWorld).invert(); for (i = 0; i <= N; i++) { was[i].copy(now[i]); now[i].copy(p[i]).applyMatrix4(inv); } }
    function start(at, k) {                                       // hanging loosely, moving with the head
      at((k - 1) * STEP); place(); w.copy(a); at(k * STEP); place(); last.copy(a); var mv = a.clone().sub(w); if (mv.length() > 0.5) mv.set(0, 0, 0);
      for (i = 0; i <= N; i++) { p[i].copy(a).addScaledVector(dir, Math.min(i, 1) * seg); p[i].y -= Math.max(0, i - 1) * seg; }
      solve(); for (i = 0; i <= N; i++) old[i].copy(p[i]).sub(mv);
      n = k;
    }
    /* t: the moment; at(t): puts the body in its place for a moment. Afterwards out[] holds the points in the neck's frame. */
    function run(t, at, out) {
      var want = Math.ceil(t / STEP - 1e-6);
      if (n === null || want < n || want - n > WARM) start(at, want < WARM ? -WARM : want - WARM);   // (near the start: always settled from the same moment)
      while (n < want) { n++; at(n * STEP); step(); keep(); }
      var f = Math.max(0, Math.min(1, t / STEP - (want - 1)));
      for (i = 0; i <= N; i++) out[i].lerpVectors(was[i], now[i], f);
    }
    return { run: run, reset: function () { n = null; } };
  }

  /* The mesh: a shape made hanging straight down from (0, 0, 0), bent along the chain by one bone for each piece. */
  function tail(THREE, geo, material, o) {
    var seg = o.len / N, g = new THREE.Group(), bones = [], pts = [], i;
    for (i = 0; i <= N; i++) pts.push(new THREE.Vector3());
    if (!geo.attributes.skinIndex) {
      var pos = geo.attributes.position, si = new Uint8Array(pos.count * 4), sw = new Float32Array(pos.count * 4);
      for (i = 0; i < pos.count; i++) {
        var c = Math.max(0, Math.min(N - 1, -pos.getY(i) / seg - 0.5)), lo = Math.min(N - 2, Math.floor(c));
        si[i * 4] = lo; si[i * 4 + 1] = lo + 1; sw[i * 4] = 1 - (c - lo); sw[i * 4 + 1] = c - lo;
      }
      geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
    for (i = 0; i < N; i++) { var b = new THREE.Bone(); b.position.y = -i * seg; g.add(b); bones.push(b); }
    g.updateMatrixWorld(true);
    var skel = new THREE.Skeleton(bones), mesh = new THREE.SkinnedMesh(geo, material);
    mesh.bind(skel, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = true; g.add(mesh); o.neck.add(g);
    var sim = chain(THREE, o), d0 = new THREE.Vector3(), d1 = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0);
    function bend() {                                             // each piece turns on from the one before, so the hair never spins on itself
      d0.copy(o.out); q.setFromUnitVectors(DOWN, d0);
      for (var j = 0; j < N; j++) {
        d1.subVectors(pts[j + 1], pts[j]).normalize(); turn.setFromUnitVectors(d0, d1); q.premultiply(turn).normalize();
        bones[j].position.copy(pts[j]); bones[j].quaternion.copy(q); d0.copy(d1);
      }
    }
    return { group: g, points: pts, update: function (t, at) { sim.run(t, at, pts); bend(); }, reset: sim.reset,
      settle: function () { sim.reset(); sim.run(0, function () {}, pts); bend(); }, dispose: function () { skel.dispose(); } };
  }

  root.DDHair = { tail: tail, chain: chain, STEP: STEP, PIECES: N };
})(typeof window !== 'undefined' ? window : this);
