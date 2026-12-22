/* ==========================================================================
   DIFFICULTY TRAINER OUTFITS (dd.html, used by js/dd-viewer.js)
   Competition leotards and singlets with a clearly different front and back and a stripe down each side, so a judge can see
   the twist. The design is worked out for every point of the fabric in the shader (from where that point sits on the
   standing body), so edges stay clean at any size and there are no picture files to download.
   - choose(): the colours and design for a routine number. Shorts never match the top, front or back (owner's rule).
   - material(): a three.js material that draws the design. It needs the vertex attribute aFit: x (front +), y (up), z (side)
     on the standing body with the arms hanging, in metres, and the distance along the arm (0 on the trunk).
   No page needed: tests load this file in Node.
   ========================================================================== */
(function (root) {
  'use strict';
  // Colours for the back (and the stripe), tried in a seeded order until one stands clear of the front, the shorts and the skin.
  var BACKS = [0x111827, 0x0b1f4d, 0x3b0a45, 0x4a0d18, 0x06382f, 0xf4f4f0, 0xffc93c, 0x8fd3ff, 0xff9f7a, 0x9be8c4];
  var STRIPES = [0xffffff, 0xffd166, 0xc9ced6, 0x0d1220];
  var DESIGNS = 5;                                               // 0 plain panels, 1 chevron, 2 yoke, 3 sash, 4 lower fade

  function rgb(hex) { return [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]; }
  function lin(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  // Lightness 0..100 and the two colour directions (CIE Lab), so "different" means different to the eye.
  function lab(hex) {
    var c = rgb(hex).map(lin), f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    var x = f((0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.9505), y = f(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]), z = f((0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.089);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  function apart(a, b) { var p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
  function light(hex) { return lab(hex)[0]; }

  // Shorts: white, navy or black (women black or white), never the colour of the top; a dark top always gets white. pick: 0..1.
  function shortsFor(top, male, pick) {
    var c = rgb(top), dark = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 0.2;
    var s = male ? (pick < 0.4 ? 0xf2f2f2 : pick < 0.7 ? 0x1b1f2a : 0x111111) : (pick < 0.75 ? 0x111111 : 0xf2f2f2);
    return dark || apart(top, s) < 35 ? 0xf2f2f2 : s;
  }

  // look: { leotard (the front), shorts, shortsColor, skin }; r: the routine's seeded random numbers.
  function choose(look, r) {
    var start = Math.floor(r() * BACKS.length), front = look.leotard, best = null, i, c;
    for (i = 0; i < BACKS.length; i++) {
      c = BACKS[(start + i) % BACKS.length];
      var ok = Math.abs(light(c) - light(front)) >= 28 && (!look.shorts || apart(c, look.shortsColor) >= 25) && apart(c, look.skin) >= 38;
      if (ok) { best = c; break; }
    }
    if (best == null) best = light(front) > 50 ? 0x3b0a45 : 0xffc93c;
    // the stripe stands clear of both
    var s0 = Math.floor(r() * 2), stripe = STRIPES[0], top = -1;
    for (i = 0; i < STRIPES.length; i++) {
      c = STRIPES[(s0 + i) % STRIPES.length]; var d = Math.min(apart(c, front), apart(c, best));
      if (d > top + 8) { top = d; stripe = c; }
    }
    return { front: front, back: best, stripe: stripe, design: Math.floor(r() * DESIGNS) };
  }

  var GLSL = [
    'uniform vec3 uFront; uniform vec3 uBack; uniform vec3 uStripe; uniform float uDesign; uniform float uAid; uniform vec2 uTrunk;',
    'float edge(float a, float x) { float w = max(fwidth(x), 0.0008); return smoothstep(a - w, a + w, x); }',
    // the fabric colour at a point: p on the standing body (metres), arm: distance along the arm (0 on the trunk)
    'vec3 suitColour(vec3 p, float arm) {',
    '  float h = (p.y - uTrunk.x) / (uTrunk.y - uTrunk.x), s = abs(p.z), onArm = step(0.001, arm);',
    '  vec3 front = uFront;',
    '  if (onArm < 0.5) {',
    '    if (uDesign > 0.5 && uDesign < 1.5) { float v = h - 0.42 - s * 1.7; front = mix(front, uStripe, edge(0.0, v) * (1.0 - edge(0.055, v))); front = mix(front, uBack, edge(0.09, v) * (1.0 - edge(0.145, v))); }',
    '    else if (uDesign < 2.5 && uDesign > 1.5) { float y = h - 0.74 + s * 0.5; front = mix(front, uStripe, edge(0.0, y) * (1.0 - edge(0.03, y))); }',
    '    else if (uDesign < 3.5 && uDesign > 2.5) { float d = h - 0.5 - p.z * 1.5; front = mix(front, uStripe, edge(-0.05, d) * (1.0 - edge(0.05, d))); }',
    '    else if (uDesign > 3.5) { front = mix(mix(uFront, uStripe, 0.55), front, smoothstep(0.05, 0.6, h)); }',
    '  }',
    '  vec3 c = mix(uBack, front, edge(0.0, p.x));',
    '  float w = onArm > 0.5 ? 0.009 : 0.014;',
    '  float line = edge(-w, p.x) * (1.0 - edge(w, p.x));',
    '  c = mix(c, uStripe, line);',
    // twist aid (Easy mode, Twist help): a pale chest and a near-black back on the trunk
    '  if (uAid > 0.5 && onArm < 0.5) {',
    '    float band = edge(0.2, h) * (1.0 - edge(0.93, h));',
    '    c = mix(uFront, vec3(1.0, 0.89, 0.36), band * edge(0.02, p.x)); c = mix(c, vec3(0.004, 0.004, 0.008), band * (1.0 - edge(-0.02, p.x)));',
    '  }',
    '  return c;',
    '}'
  ].join('\n');

  // trunk: [hip height, shoulder height] on the standing body (metres).
  function uniforms(THREE, look, trunk) {
    var o = look.outfit || { front: look.leotard, back: look.leotard, stripe: look.leotard, design: 0 };
    function c(h) { return { value: new THREE.Color(h).convertSRGBToLinear() }; }
    return { uFront: c(o.front), uBack: c(o.back), uStripe: c(o.stripe), uDesign: { value: o.design }, uAid: { value: look.easy || look.aid ? 1 : 0 }, uTrunk: { value: new THREE.Vector2(trunk[0], trunk[1]) } };
  }
  function material(THREE, look, trunk) {
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.02 }), u = uniforms(THREE, look, trunk);
    m.onBeforeCompile = function (sh) {
      for (var k in u) sh.uniforms[k] = u[k];
      sh.vertexShader = 'attribute vec4 aFit; varying vec4 vFit;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFit = aFit;');
      sh.fragmentShader = 'varying vec4 vFit;\n' + GLSL + '\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = suitColour(vFit.xyz, vFit.w);');
    };
    m.customProgramCacheKey = function () { return 'dd-suit'; };
    return m;
  }

  root.DDOutfit = { choose: choose, shortsFor: shortsFor, material: material, uniforms: uniforms, GLSL: GLSL, apart: apart, light: light, BACKS: BACKS, DESIGNS: DESIGNS };
})(typeof window !== 'undefined' ? window : this);
