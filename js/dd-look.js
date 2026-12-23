/* ==========================================================================
   DIFFICULTY TRAINER LOOK (dd.html, used by js/dd-viewer.js)
   What makes the 3D view look like a real arena: the light bouncing round the hall, the surfaces (woven bed, vinyl pads and
   mats, the drape behind the stands) and the spectators. Everything is drawn here by code: no picture files to download.
   Nothing in this file moves the athlete.
   ========================================================================== */
(function (root) {
  'use strict';

  function canvasTex(THREE, w, h, draw, rx, ry, plain) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c); if (!plain) t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    if (rx) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
    return t;
  }

  // The Judgle logo, drawn as strokes (a picture file can't be used when the page is opened from disk). x, y: its middle, h: its height.
  function logo(c, x, y, h, color) {
    var k = h / 152, P = Math.PI; c.save(); c.translate(x, y); c.scale(k, k); c.translate(-390, -184); c.strokeStyle = color; c.lineWidth = 17.5; c.lineCap = 'butt'; c.lineJoin = 'round';
    function path(f) { c.beginPath(); f(); c.stroke(); }
    function stem(sx, a, b) { path(function () { c.moveTo(sx, a); c.lineTo(sx, b); }); }
    path(function () { c.moveTo(202, 108); c.lineTo(202, 206); c.quadraticCurveTo(202, 241, 169, 241); });              // J
    path(function () { c.moveTo(237, 145); c.lineTo(237, 187); c.arc(264.5, 187, 27.5, P, 0, true); }); stem(292, 145, 222);   // u
    path(function () { c.arc(352, 184, 31.5, 0, 2 * P); }); stem(386, 108, 222);                                          // d
    path(function () { c.arc(446, 184, 31.5, 0, 2 * P); });                                                                // g
    path(function () { c.moveTo(478, 145); c.lineTo(478, 218); c.arc(446, 218, 32, 0, 0.8 * P); }); stem(512, 108, 222);    // and l
    path(function () { c.arc(573, 184, 31.5, 0.24 * P, 2 * P); c.lineTo(604.5, 190); c.lineTo(543, 190); });                // e
    c.restore();
  }

  /* The hall as the surfaces see it: a dim room with rows of bright roof lights, worked out once into a small picture that
     lights and reflects in everything. Gives soft shading under the body and highlights on fabric, vinyl and steel. */
  function environment(THREE, renderer) {
    var s = new THREE.Scene(), made = [];
    function box(w, h, d, x, y, z, r, g, b, side) {
      var m = new THREE.MeshBasicMaterial({ side: side || THREE.FrontSide }); m.color.setRGB(r, g, b);
      var o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); s.add(o); made.push(o);
    }
    box(40, 14, 30, 0, 5, 0, 0.1, 0.115, 0.145, THREE.BackSide);
    box(39, 0.2, 29, 0, -1.8, 0, 0.15, 0.115, 0.09);               // the floor's warm bounce
    [-12, -4, 4, 12].forEach(function (x) { [-9, 0, 9].forEach(function (z) { box(4, 0.2, 1.4, x, 11.4, z, 6.5, 6.3, 5.9); }); });
    box(0.2, 4, 12, -19.5, 6, 2, 1.1, 1.2, 1.45); box(0.2, 4, 12, 19.5, 6, 2, 1.1, 1.2, 1.45);
    var gen = new THREE.PMREMGenerator(renderer), target = gen.fromScene(s, 0.03);
    gen.dispose(); made.forEach(function (o) { o.geometry.dispose(); o.material.dispose(); });
    return target.texture;
  }

  // The bed's webbing, drawn over a plain bed: flat tapes woven over and under with small gaps. px: pixels to a tape.
  function weave(x, w, h, px) {
    for (var i = 0; i * px < w; i++) { x.fillStyle = 'rgba(30,36,44,0.2)'; x.fillRect(i * px, 0, 1.5, h); }
    for (var j = 0; j * px < h; j++) { x.fillStyle = 'rgba(30,36,44,0.2)'; x.fillRect(0, j * px, w, 1.5); }
    x.fillStyle = 'rgba(30,36,44,0.055)';
    for (i = 0; i * px < w; i++) for (j = i % 2; j * px < h; j += 2) x.fillRect(i * px, j * px, px, px);
  }
  // The same as a small repeating tile (double mini, whose markings are coloured another way).
  function weaveTile(THREE, rx, ry) {
    return canvasTex(THREE, 128, 128, function (x, w, h) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); weave(x, w, h, 16); }, rx, ry);
  }

  // Vinyl for pads and mats: a fine grain and a soft shine. One tile to a metre.
  var grain = null;
  function vinyl(THREE, color, rough) {
    if (!grain) {
      grain = canvasTex(THREE, 256, 256, function (x, w, h) {
        var d = x.createImageData(w, h), s = 7; for (var i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; d.data[i] = d.data[i + 1] = d.data[i + 2] = 110 + s % 90; d.data[i + 3] = 255; }
        x.putImageData(d, 0, 0);
      }, 1, 1, true);
    }
    return new THREE.MeshStandardMaterial({ color: color, roughness: rough || 0.72, bumpMap: grain, bumpScale: 0.0007 });
  }
  // A box with rounded edges, so pads and mats catch the light along their edges like foam does.
  function softBox(THREE, w, h, d, r) {
    var s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.lineTo(-a, -b);
    var g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 1 });
    g.translate(0, 0, -(d - 2 * r) / 2); return g;
  }
  // The soft darkness on the floor under something big. w, d: its size.
  function groundShade(THREE, w, d, strength) {
    var pad = 0.9, t = canvasTex(THREE, 128, 128, function (x, cw, ch) {
      var im = x.createImageData(cw, ch), ex = pad / (w + 2 * pad), ez = pad / (d + 2 * pad);
      function side(u, e) { var k = Math.min(1, Math.min(u, 1 - u) / (2 * e)); return k * k * (3 - 2 * k); }
      for (var j = 0; j < ch; j++) for (var i = 0; i < cw; i++) im.data[(j * cw + i) * 4 + 3] = 255 * strength * side((i + 0.5) / cw, ex) * side((j + 0.5) / ch, ez);
      x.putImageData(im, 0, 0);
    });
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * pad, d + 2 * pad), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; return m;
  }

  /* The drape behind the stands: soft folds, evenly lit over the heights the athlete flies through and darker up in the roof, so
     the hall looks deep but the athlete always has a calm, mid-toned background. */
  function drape(THREE, tiles) {
    return canvasTex(THREE, 512, 256, function (x, w, h) {
      var g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#17181b'); g.addColorStop(0.2, '#212327'); g.addColorStop(0.45, '#2c2e33'); g.addColorStop(0.8, '#2f3136'); g.addColorStop(1, '#26282c');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (var i = 0; i < w; i++) {
        var u = i / w * 2 * Math.PI, f = 0.5 * Math.sin(u * 14 + 1.4 * Math.sin(u * 3)) + 0.5 * Math.sin(u * 9 + 2);
        x.fillStyle = f > 0 ? 'rgba(255,255,255,' + 0.02 * f + ')' : 'rgba(0,0,0,' + -0.045 * f + ')'; x.fillRect(i, 0, 1, h);
      }
    }, tiles, 1);
  }

  /* ---------- Spectators ---------- */
  // Joins simple shapes into one, each given as [geometry, position, rotation about x, about z, scale].
  function join(THREE, list) {
    var pos = [], nor = [], idx = [], n = 0, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach(function (p) {
      var g = p[0].clone(); m.compose(new THREE.Vector3().fromArray(p[1]), q.setFromEuler(e.set(p[2] || 0, 0, p[3] || 0)), new THREE.Vector3().fromArray(p[4] || [1, 1, 1])); g.applyMatrix4(m);
      var a = g.attributes.position, b = g.attributes.normal, k;
      for (k = 0; k < a.count * 3; k++) { pos.push(a.array[k]); nor.push(b.array[k]); }
      for (k = 0; k < g.index.count; k++) idx.push(g.index.array[k] + n);
      n += a.count;
    });
    var o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setIndex(idx); return o;
  }
  // Kept light (no shins: the row in front hides them): there are hundreds of them, and they are far away.
  // A seated person facing +z, y 0 at the feet: { shirt, legs, skin, hair, long } (long: hair to the shoulders). up: hands clapping, not in the lap.
  function person(THREE, up) {
    function cap(r, l, n) { return new THREE.CapsuleGeometry(r, l, 1, n || 4); }
    var ball = new THREE.SphereGeometry(0.1, 8, 6), hand = new THREE.SphereGeometry(0.1, 4, 3), shirt = [[cap(0.15, 0.3, 7), [0, 0.735, 0], 0, 0, [1.12, 1.04, 0.72]], [cap(0.075, 0.24, 5), [0, 0.92, 0], 0, Math.PI / 2, [1, 1, 0.95]]], skin = [];
    [-1, 1].forEach(function (s) {
      shirt.push([cap(0.05, 0.22), [s * 0.215, 0.79, 0.03], -0.25, s * 0.16]);
      if (up) { shirt.push([cap(0.042, 0.2), [s * 0.14, 0.76, 0.17], -2.2, -s * 0.5]); skin.push([hand, [s * 0.035, 0.87, 0.27], 0, 0, [0.4, 0.6, 0.4]]); }
      else { shirt.push([cap(0.042, 0.2), [s * 0.18, 0.62, 0.17], -1.35, -s * 0.3]); skin.push([hand, [s * 0.12, 0.6, 0.31], 0, 0, [0.45, 0.35, 0.55]]); }
    });
    skin.push([ball, [0, 1.12, 0.02], 0, 0, [0.88, 1.18, 1]]);
    var top = new THREE.SphereGeometry(0.1, 8, 3, 0, Math.PI * 2, 0, Math.PI * 0.55);
    return { shirt: join(THREE, shirt), skin: join(THREE, skin),
      legs: join(THREE, [-1, 1].reduce(function (a, s) { return a.concat([[cap(0.072, 0.32), [s * 0.1, 0.5, 0.2], Math.PI / 2, 0]]); }, [])),
      hair: join(THREE, [[top, [0, 1.13, 0.013], -0.7, 0, [1.05, 1.27, 1.22]]]),
      long: join(THREE, [[top, [0, 1.13, 0.013], -0.7, 0, [1.05, 1.27, 1.22]], [cap(0.075, 0.13, 5), [0, 1.03, -0.05], 0, 0, [1.25, 1, 0.65]]]) };
  }
  /* people: [{ x, y, z, s (size), turn, up, long, shirt, legs, skin, hair }] with the last four as ready colours.
     Split into lengths of the stand, so the parts out of the picture aren't drawn. Returns the meshes. */
  function crowd(THREE, people, sectionLen) {
    var shapes = [person(THREE, false), person(THREE, true)], groups = {}, out = [];
    people.forEach(function (p) {
      var k = Math.floor(p.x / sectionLen), u = p.up ? 1 : 0;
      ['shirt', 'legs', 'skin', p.long ? 'long' : 'hair'].forEach(function (part) { var key = [k, u, part].join(); (groups[key] = groups[key] || { geo: shapes[u][part], part: part, list: [] }).list.push(p); });
    });
    var m = { shirt: 0.95, legs: 0.95, skin: 0.7, hair: 0.75, long: 0.75 }, mats = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    Object.keys(groups).forEach(function (key) {
      var G = groups[key], g = new THREE.BufferGeometry(), box = new THREE.Box3();
      g.setAttribute('position', G.geo.attributes.position); g.setAttribute('normal', G.geo.attributes.normal); g.setIndex(G.geo.index);
      var o = new THREE.InstancedMesh(g, mats[G.part] || (mats[G.part] = new THREE.MeshStandardMaterial({ roughness: m[G.part] })), G.list.length);
      G.list.forEach(function (p, i) {
        o.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(Y, p.turn), new THREE.Vector3(p.s, p.s, p.s)));
        o.setColorAt(i, p[G.part === 'long' ? 'hair' : G.part]); box.expandByPoint(new THREE.Vector3(p.x, p.y + 0.6, p.z));
      });
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 1;
      out.push(o);
    });
    return out;
  }

  root.DDLook = { canvasTex: canvasTex, logo: logo, environment: environment, weave: weave, weaveTile: weaveTile, vinyl: vinyl, softBox: softBox, groundShade: groundShade, drape: drape, crowd: crowd };
})(typeof window !== 'undefined' ? window : this);
