/* ==========================================================================
   DIFFICULTY TRAINER OUTFITS (dd.html, used by js/dd-viewer.js)
   Competition leotards and singlets with a clearly different front and back and a stripe down each side, so a judge can see
   the twist. The design is worked out for every point of the fabric in the shader (from where that point sits on the
   standing body), so edges stay clean at any size and there are no picture files to download.
   - choose(): the colours and design for a routine number. Shorts never match the top, front or back (owner's rule).
   - material(), shortsMaterial(), hairMaterial(): three.js materials that draw the skin, face, fabric, shorts and hair.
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

  // White foot covering: a must on trampoline and double mini (dress rules); tumblers go barefoot. How far up the leg from the ankle
  // joint it comes (metres), 0 for bare feet. pick: 0..1, about half low trampoline shoes and half ankle socks.
  function footCover(disc, pick) { return disc === 'TUM' ? 0 : pick < 0.5 ? 0.045 : 0.095; }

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

  /* Points are in the star pose of js/dd-body.js: metres from the hip root, x forward, y up, z to the side. sArm runs along the
     arm from the shoulder joint, sLeg down the leg from the hip joint. */
  var GLSL = [
    'uniform vec3 uFront; uniform vec3 uBack; uniform vec3 uStripe; uniform vec3 uSkin; uniform vec3 uHair; uniform float uDesign; uniform float uAid; uniform float uKnee; uniform float uSleeve; uniform vec2 uTie; uniform float uBuzz; uniform float uBeard;',    // (uMale and uPart: see patched)
    'uniform vec4 uDim; uniform vec4 uDim2;',                    // shoulder height, shoulder side, trunk top, hip side; head height, head size, upper arm, wrist
    // dPix: the size of a dot on the athlete in metres, measured once at the start. Never measure (fwidth, dFdx) inside an if or a
    // function: Windows then works through every branch, and the page can take so long to start that the browser stops the 3D.
    'float edge(float a, float x) { float w = max(dPix, 0.0006); return smoothstep(a - w, a + w, x); }',
    'float within(float a, float b, float x) { return edge(a, x) * (1.0 - edge(b, x)); }',
    'float oval(vec2 p, vec2 r) { return length(p / r) - 1.0; }',
    'float armAt(vec3 p) { return -(p.y - uDim.x) * 0.642788 + (abs(p.z) - uDim.y) * 0.766044; }',
    'float armOff(vec3 p) { return length(vec2(p.x, (p.y - uDim.x) * 0.766044 + (abs(p.z) - uDim.y) * 0.642788)); }',
    'float legAt(vec3 p) { return -(p.y + 0.07) * 0.984808 + (abs(p.z) - uDim.w) * 0.173648; }',
    // the fabric colour: front and back panels, a stripe down each side, and the design on the chest
    'vec3 suitColour(vec3 p, float arm) {',
    '  float h = (p.y + 0.07) / (uDim.z + 0.07), s = abs(p.z), onArm = step(0.02, arm) * step(uDim.y - 0.03, s);',      // the sleeve starts at the armhole, not on the ribs
    '  vec3 front = uFront;',
    '  if (uDesign > 0.5 && uDesign < 1.5) { float v = h - 0.42 - s * 1.7; front = mix(front, uStripe, within(0.0, 0.05, v)); front = mix(front, uBack, within(0.085, 0.135, v)); }',
    '  else if (uDesign > 1.5 && uDesign < 2.5) { float y = h - 0.72 + s * 0.5; front = mix(front, uStripe, within(0.0, 0.03, y)); }',
    '  else if (uDesign > 2.5 && uDesign < 3.5) { float d = h - 0.5 - p.z * 1.5; front = mix(front, uStripe, within(-0.05, 0.05, d)); }',
    '  else if (uDesign > 3.5) front = mix(mix(uFront, uBack, 0.75), uFront, smoothstep(0.1, 0.62, h));',
    '  if (onArm > 0.5) front = uFront;',
    '  float side = -0.004 * onArm;',                             // the side line
    '  vec3 c = mix(uBack, front, edge(side, p.x));',
    '  c = mix(c, uStripe, within(side - mix(0.013, 0.008, onArm), side + mix(0.013, 0.008, onArm), p.x));',
    // twist aid (Easy mode, Twist help): a pale chest and a near-black back on the trunk
    '  if (uAid > 0.5 && onArm < 0.5) {',
    '    float band = edge(0.16, h);',
    '    c = mix(uFront, vec3(1.0, 0.86, 0.33), band * edge(0.022, p.x)); c = mix(c, vec3(0.004, 0.004, 0.009), band * (1.0 - edge(-0.022, p.x)));',
    '  }',
    '  return c;',
    '}',
    // how far inside the fabric a point is (metres; negative: bare skin)
    'float suitCover(vec3 p, float arm, float off) {',
    '  float s = abs(p.z), d = 1.0;',
    '  float nw = mix(0.082, 0.098, uMale), nf = mix(0.1, 0.115, uMale), nb = mix(0.055, 0.045, uMale), ny = uDim.z + 0.03;',
    '  float dy = ny - p.y, depth = p.x > 0.0 ? nf : nb;',
    '  d = min(d, dy > 0.0 ? oval(vec2(s, dy), vec2(nw, depth)) * min(nw, depth) : s - nw);',
    '  if (uMale > 0.5) { float c = off < 0.13 ? arm + 0.045 : -1.0; d = min(d, -c); d = min(d, p.y + 0.16); }',
    '  else {',
    '    d = min(d, (uSleeve > 0.5 ? uDim2.z + uDim2.w - 0.012 : 0.115) - (off < 0.12 || arm > 0.2 ? arm : -1.0));',
    '    float cut = -0.215 + 0.075 * smoothstep(0.0, 0.05, s) + max(0.0, s - 0.04) * (p.x > 0.0 ? 1.2 : 0.75);',   // high-cut leg
    '    if (arm < 0.0 || off > 0.13) d = min(d, (p.y - cut) * 0.7);',
    '  }',
    '  d = min(d, uDim.z + 0.04 - p.y);',                          // nothing on the head (the ears stick out as far as the collar)
    '  return d;',
    '}',
    // soft patches, for skin that isn't one flat colour
    // (looked up in a small block of random numbers, noise() below: working them out for each dot was too much for some PCs)
    '#ifdef NOISE',
    'uniform highp sampler3D uNoise;',
    'float patches(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 32.0, 0.0).r; }',
    '#else',
    'float patches(vec3 p) { return 0.5; }',
    '#endif',
    // skin tone at a point: slightly uneven, a little redder at the knees, elbows and hands
    'vec3 skinTone(vec3 p, float arm, float off, float legJoint) {',
    '  float n = patches(p * 23.0) * 0.6 + patches(p * 61.0) * 0.4 - 0.5, red = 0.0;',
    '  if (off < 0.13 && arm > 0.0) red = (1.0 - smoothstep(0.02, 0.06, abs(arm - uDim2.z))) * 0.6 + smoothstep(uDim2.z + uDim2.w - 0.02, uDim2.z + uDim2.w + 0.05, arm);',
    '  else red = 1.0 - smoothstep(0.02, 0.07, abs(legAt(p) - legJoint));',
    '  return uSkin * (1.0 + 0.16 * n) * mix(vec3(1.0), vec3(1.02, 0.92, 0.9), clamp(red * 0.8 + n * 0.5, 0.0, 1.0));',
    '}',
    'float bump(float x, float w) { return exp(-(x * x) / (w * w)); }',
    // where the hair stops, as a height for each distance forward (the same curve as LINE in tools/dd-body/build.js)
    'float seg(float a, float b, float x) { return clamp((x - a) / (b - a), 0.0, 1.0); }',
    'float hairline(float x) {',
    '  if (uMale > 0.5) return -0.06 + 0.008 * seg(-0.12, -0.075, x) + 0.032 * seg(-0.075, -0.045, x) + 0.042 * seg(-0.045, -0.02, x) + 0.004 * seg(-0.02, 0.002, x) - 0.032 * seg(0.002, 0.018, x) + 0.01 * seg(0.018, 0.032, x) + 0.032 * seg(0.032, 0.044, x) + 0.016 * seg(0.044, 0.062, x) + 0.016 * seg(0.062, 0.084, x);',
    '  return -0.05 + 0.004 * seg(-0.12, -0.08, x) + 0.034 * seg(-0.08, -0.045, x) + 0.034 * seg(-0.045, -0.02, x) + 0.006 * seg(-0.02, 0.01, x) + 0.002 * seg(0.01, 0.032, x) + 0.02 * seg(0.032, 0.048, x) + 0.018 * seg(0.048, 0.066, x) + 0.011 * seg(0.066, 0.082, x);',
    '}',
    // (men: a little further back at the temples and not a ruler-straight line)
    'float hairEdge(vec3 q) {',
    '  float up = 0.0; if (uMale > 0.5 && q.x > 0.03) up = 0.013 * bump(abs(q.z) - 0.043, 0.014) + 0.007 * (patches(vec3(q.z * 75.0, 4.0, 2.0)) - 0.5);',
    '  return q.y - hairline(q.x) - up;',
    '}',
    // the face: eyes with lids and lashes, brows, nostrils, lips, and fine hair at the hairline
    // (q: from the centre of the head, as a share of the head size)
    'vec3 face(vec3 q, vec3 skin) {',
    '  vec3 c = skin; float z = abs(q.z);',
    '  float n = patches(vec3(q.x * 90.0, q.y * 90.0, q.z * 90.0)), edgeY = hairEdge(q);',
    '  bool ear = length(vec2((q.x + 0.006) / 0.02, (q.y + 0.006) / 0.033)) < 1.0 && z > 0.066;',
    '  if (!ear) c = mix(c, uHair * (uBuzz > 0.5 ? 0.42 : 0.9), smoothstep(-0.009, 0.006, edgeY + (n - 0.5) * 0.012) * (uBuzz > 0.5 ? 0.74 + 0.16 * patches(q * 330.0) - 0.22 * (1.0 - smoothstep(-0.03, 0.045, q.y)) : uMale > 0.5 ? 0.92 : 0.8));',
    // stubble or a short beard: from the sideburns along the jaw, and over the lip
    '  if (uMale > 0.5 && !ear) {',
    '    float top = mix(-0.012, -0.043, smoothstep(0.01, 0.062, q.x)), hairy = smoothstep(0.0, 0.014, top - q.y + (n - 0.5) * 0.008) * smoothstep(-0.012, 0.006, q.x);',
    '    hairy = max(hairy, step(0.07, q.x) * smoothstep(-0.036, -0.039, q.y) * (1.0 - smoothstep(0.022, 0.03, z)));',
    '    c = mix(c, uHair * 0.7 + skin * 0.12, uBeard * hairy * smoothstep(-0.128, -0.104, q.y) * (0.6 + 0.4 * patches(q * 300.0)));',
    '  }',
    '  if (ear) c *= mix(vec3(0.72, 0.55, 0.52), vec3(1.0, 0.93, 0.91), smoothstep(0.4, 1.0, length(vec2((q.x - 0.001) / 0.0095, (q.y + 0.003) / 0.017))));',
    '  if (q.x < 0.03) return c;',
    '  vec2 e = vec2(z - 0.031, q.y - 0.0085) / (uMale > 0.5 ? 1.0 : 1.13); float lid = 1.0 - 0.2 * smoothstep(0.0, 0.013, abs(e.x));',
    '  c = mix(c, skin * vec3(1.02, 0.8, 0.77), 0.2 * (1.0 - smoothstep(0.0, 0.026, length(vec2(z - 0.043, q.y + 0.022)))));',               // cheeks
    '  c = mix(c, skin * vec3(0.76, 0.64, 0.61), 0.32 * (1.0 - smoothstep(0.75, 1.7, length(e / vec2(0.0165, 0.0095)))));',                     // round the eye
    '  vec2 a = vec2(e.x, e.y - 0.0012 + 26.0 * e.x * e.x * sign(e.y));',                                                                      // the eye's opening
    '  float open = 1.0 - edge(0.0, oval(a, vec2(0.0135, 0.0056)) * 0.0056);',
    '  vec3 iris = mix(vec3(0.075, 0.032, 0.014), vec3(0.09, 0.16, 0.2), step(0.32, uHair.r)); float ir = length(e - vec2(0.0, 0.0008));',
    '  vec3 eye = mix(vec3(0.62, 0.58, 0.55), iris, 1.0 - edge(0.0054, ir)); eye = mix(eye, vec3(0.008), 1.0 - edge(0.0024, ir));',
    '  eye *= 0.62 + 0.38 * smoothstep(0.0055, -0.001, e.y); eye += 0.75 * (1.0 - edge(0.0011, length(e - vec2(0.002, 0.0032))));',
    '  c = mix(c, eye, open);',
    '  c = mix(c, uHair * 0.18 + 0.004, 0.9 * lid * (1.0 - edge(0.0, oval(e - vec2(0.0005, 0.0062 - 24.0 * e.x * e.x), vec2(0.0158, 0.0013)) * 0.0013)));',    // lashes
    '  c = mix(c, uHair * 0.6 + skin * 0.06, 0.82 * (0.75 + 0.5 * n) * (1.0 - smoothstep(-0.25, 0.35, oval(e - vec2(0.002, 0.0205 - 9.0 * (e.x - 0.003) * (e.x - 0.003)), vec2(0.0185, uMale > 0.5 ? 0.0036 : 0.0026)))));',
    '  c *= 1.0 - 0.6 * (1.0 - smoothstep(0.4, 1.1, length(vec2((z - 0.0075) / 0.0042, (q.y + 0.0315) / 0.0026)))) * step(0.082, q.x);',       // nostrils
    '  float my = q.y + 0.0517 - 5.0 * z * z, w = uMale > 0.5 ? 0.0215 : 0.019;',
    '  float lips = 1.0 - smoothstep(0.75, 1.15, length(vec2(z / w, (my + 0.0008) / (my > 0.0 ? 0.0068 - 0.002 * bump(z, 0.003) : 0.0086))));',
    '  c = mix(c, skin * (uMale > 0.5 ? vec3(0.82, 0.58, 0.56) : vec3(0.86, 0.5, 0.5)), 0.8 * lips);',
    '  c *= 1.0 - 0.55 * bump(my, 0.0011) * (1.0 - smoothstep(0.018, 0.024, z));',                                                             // between the lips
    '  return c;',
    '}',
    /* Muscle and bone under the skin, as a height in metres at each point of the star pose. Drawn as light and shade only, so
       the outline and the movement don't change, and it costs no download. */
    'float relief(vec3 p, float arm, float off) {',
    '  float s = abs(p.z), h = 0.0, str = mix(0.6, 1.0, uMale), top = uDim.z;',
    '  if (off < 0.13 && arm > 0.03) {',
    '    float a = (p.y - uDim.x) * 0.766044 + (s - uDim.y) * 0.642788, U = uDim2.z;',
    '    h -= 0.0022 * bump(p.x + 0.004, 0.007) * smoothstep(0.08, 0.13, arm) * (1.0 - smoothstep(U - 0.09, U - 0.04, arm));',                  // between biceps and triceps
    '    h -= 0.0024 * bump(arm - 0.115 - 0.9 * abs(p.x), 0.012) * smoothstep(-0.01, 0.02, a);',                                               // the end of the shoulder muscle
    '    h -= 0.0016 * bump(a + 0.004, 0.006) * step(0.0, p.x) * smoothstep(U + 0.01, U + 0.05, arm) * (1.0 - smoothstep(U + 0.12, U + 0.18, arm));',
    '    float k = arm - U - uDim2.w; if (k > 0.05) h -= 0.0016 * smoothstep(0.35, 0.9, abs(fract(a / 0.0185) - 0.5) * 2.0) * smoothstep(0.055, 0.075, k);',   // fingers
    '    return h * mix(0.75, 1.0, uMale);',
    '  }',
    '  if (p.y > -0.07 && p.y < top + 0.05) {',
    '    if (p.x > 0.0) {',
    '      float belly = smoothstep(-0.03, 0.02, p.y) * (1.0 - smoothstep(top * 0.5, top * 0.62, p.y));',
    '      h -= 0.0026 * bump(s, 0.007) * smoothstep(0.0, 0.04, p.y) * (1.0 - smoothstep(top * 0.86, top * 0.95, p.y));',                      // middle line
    '      h -= 0.0028 * bump(s - 0.066 - 0.12 * max(0.0, p.y - 0.08), 0.012) * belly;',                                                       // sides of the stomach
    '      float rows = bump(p.y - 0.075, 0.007) + bump(p.y - 0.125, 0.007) + bump(p.y - 0.175, 0.008);',
    '      h -= 0.0014 * rows * (1.0 - smoothstep(0.045, 0.065, s));',
    '      if (uMale > 0.5) h -= 0.002 * bump(p.y - 0.25 - 1.5 * (s - 0.075) * (s - 0.075) - 0.25 * max(0.0, s - 0.1), 0.011) * smoothstep(0.012, 0.035, s) * (1.0 - smoothstep(0.15, 0.17, s));',    // under the chest
    '      h += 0.0034 * bump(p.y - uDim.x - 0.012 - 0.12 * s, 0.0075) * smoothstep(0.012, 0.035, s) * (1.0 - smoothstep(uDim.y - 0.05, uDim.y - 0.02, s));',   // collarbone
    '    } else {',
    '      h -= 0.0052 * bump(s, 0.011) * smoothstep(-0.03, 0.03, p.y) * (1.0 - smoothstep(top * 0.9, top, p.y));',                             // spine
    '      h += 0.0022 * bump(s - 0.034, 0.014) * (1.0 - smoothstep(top * 0.45, top * 0.75, p.y));',
    '      h -= 0.003 * bump(s - 0.062 - 0.35 * (top * 0.72 - p.y), 0.011) * smoothstep(top * 0.42, top * 0.55, p.y) * (1.0 - smoothstep(top * 0.78, top * 0.9, p.y));',  // shoulder blades
    '    }',
    '    return h * str;',
    '  }',
    '  float l = legAt(p), a = (p.y + 0.07) * 0.173648 + (s - uDim.w) * 0.984808, K = uKnee;',
    '  if (l > 0.03 && l < K + 0.4) {',
    '    float th = smoothstep(0.08, 0.16, l) * (1.0 - smoothstep(K - 0.07, K - 0.03, l));',
    '    if (p.x > 0.0) {',
    '      h -= 0.0026 * bump(a - 0.026 + 0.03 * (l - 0.2), 0.009) * th; h -= 0.0022 * bump(a + 0.024 - 0.05 * (l - 0.2), 0.009) * smoothstep(K - 0.22, K - 0.12, l) * (1.0 - smoothstep(K - 0.06, K - 0.03, l));',
    '      h -= 0.0013 * bump(length(vec2(a, (l - K) * 0.8)) - 0.024, 0.007); h += 0.0014 * bump(a + 0.006, 0.006) * smoothstep(K + 0.06, K + 0.1, l) * (1.0 - smoothstep(K + 0.28, K + 0.34, l));',   // kneecap, shin
    '    } else {',
    '      h -= 0.002 * bump(a, 0.01) * th;',
    '      h -= 0.0024 * bump(a, 0.007) * smoothstep(K + 0.05, K + 0.09, l) * (1.0 - smoothstep(K + 0.17, K + 0.21, l));',                     // the two halves of the calf
    '      h -= 0.0012 * bump(l - K - 0.205 + 0.9 * abs(a + 0.008), 0.02); h += 0.002 * bump(a, 0.008) * smoothstep(K + 0.24, K + 0.3, l);',   // its lower edge, and the tendon
    '    }',
    '    h -= 0.003 * bump(p.x + 0.004, 0.009) * th * 0.6;',
    '  }',
    '  return h * str;',
    '}',
    // small folds where the fabric bends: waist, hips and armpits
    'float folds(vec3 p) {',
    '  float w = bump(p.y - 0.01, 0.045) + 0.8 * bump(p.y + 0.1, 0.05) * step(0.0, p.x);',
    '  return 0.0022 * w * (patches(vec3(p.x * 9.0 + 3.0, p.y * 75.0 + 14.0 * p.z, p.z * 9.0)) - 0.5);',
    '}',
    // strands along the hair: slicked back to the tie, round a bun, down a tail or plait (women), from the crown outwards (men)
    'float strands(vec3 p) {',
    '  vec2 d; float along;',
    '  if (uPart > 2.5 && uPart < 3.5) { float k = (-p.y + abs(p.z) * 0.9) / 0.024; d = vec2(p.x * 60.0 + floor(k) * 3.0, (abs(p.z) + p.y * 0.7) * 95.0) / 26.0; along = floor(k); }',
    '  else if (uPart > 1.5 && uPart < 2.5) { d = normalize(p.xz + 1e-4) * 0.8; along = p.y * 9.0; }',
    '  else if (uPart > 0.5 && uPart < 1.5) { float r = length(p.zy); d = vec2(r * 7.0, p.x * 7.0); along = atan(p.z, p.y) * 1.6; }',
    '  else if (uMale > 0.5) { vec3 c = p - vec3(-0.045, 0.0, 0.0); d = normalize(c.xz + 1e-4); along = length(c.xz) * 60.0 + c.y * 60.0; }',
    '  else { vec3 c = p - vec3(uTie, 0.0); d = normalize(c.zy - vec2(0.0, 0.35) * c.x + 1e-4); along = length(c) * 16.0; }',
    '  return 0.6 * patches(vec3(d * 26.0, along)) + 0.4 * patches(vec3(d * 62.0 + 7.0, along * 1.7));',
    '}'
  ].join('\n');

  // fit (from js/dd-body.js): { B: joint lengths, male, headY: height of the head's centre }
  function uniforms(THREE, look, fit) {
    var o = look.outfit || { front: look.leotard, back: look.leotard, stripe: look.leotard, design: 0 }, B = fit.B;
    function c(h) { return { value: new THREE.Color(h).convertSRGBToLinear() }; }
    var F = look.face || [0, 0, 0, 0], male = fit.male;
    return { uFace: { value: new THREE.Vector4(F[0], F[1], F[2], F[3]) }, uLook: { value: new THREE.Vector2(F[4] || 0, look.build || 0) }, uPart: { value: 0 }, uTie: { value: new THREE.Vector2() },
      uBuzz: { value: male && look.hairStyle === 'buzz' ? 1 : 0 }, uBeard: { value: male ? (look.beard == null ? 0.14 : look.beard) : 0 }, uFront: c(o.front), uBack: c(o.back), uStripe: c(o.stripe), uSkin: c(look.skin), uHair: c(look.hair), uDesign: { value: o.design }, uAid: { value: look.easy || look.aid ? 1 : 0 },
      uMale: { value: fit.male ? 1 : 0 }, uSleeve: { value: look.sleeves === 'long' ? 1 : 0 }, uShorts: c(look.shortsColor != null ? look.shortsColor : 0x111111), uHem: { value: fit.male ? 0.2 : 0.12 }, uCovered: { value: fit.male || look.shorts ? 1 : 0 },
      uKnee: { value: B.thigh }, uSock: { value: look.footCover ? B.thigh + B.shin - look.footCover : 99 },
      uDim: { value: new THREE.Vector4(B.torso - 0.13, B.shW + 0.02, B.torso - 0.07, B.hipW) }, uDim2: { value: new THREE.Vector4(fit.headY, B.headR / 0.1, B.upper, B.fore - 0.055) } };
  }
  /* No two athletes alike: the same shapes, moved a little on the graphics chip. uFace: jaw width, face length, nose, cheeks;
     uLook: head width, build (metres of muscle). Each about -1 to 1. The picture on the skin is drawn first, so it moves along. */
  var WARP = [
    'uniform vec4 uFace; uniform vec2 uLook;',
    'float wbump(vec3 d, vec3 r) { d /= r; return exp(-dot(d, d)); }',
    'vec3 faceWarp(vec3 q) {',
    '  float front = smoothstep(-0.03, 0.03, q.x), chin = smoothstep(-0.135, -0.105, q.y), low = smoothstep(0.005, -0.075, q.y) * chin; vec3 o = vec3(0.0);',
    '  o.z += q.z * (0.048 * uLook.x * smoothstep(-0.13, -0.07, q.y) + 0.12 * uFace.x * low);',
    '  o.y -= 0.009 * uFace.y * front * smoothstep(-0.01, -0.09, q.y) * chin;',
    '  float nose = wbump(q - vec3(0.098, -0.014, 0.0), vec3(0.016, 0.017, 0.016)); o.x += 0.006 * uFace.z * nose; o.z += q.z * 0.28 * uFace.z * nose;',
    '  o.z += sign(q.z) * 0.0055 * uFace.w * wbump(vec3(q.x, q.y, abs(q.z)) - vec3(0.048, -0.032, 0.046), vec3(0.03, 0.026, 0.024));',
    '  return o;',
    '}',
    ''].join('\n');
  var WARP_HEAD = '\n{ vec3 wq = (position - vec3(0.0, uDim2.x, 0.0)) / uDim2.y; if (wq.y > -0.14) transformed += faceWarp(wq) * uDim2.y; }';
  // build: thicker or slimmer limbs and trunk; the joints, hands, feet and head stay as they are
  var WARP_BUILD = ['',
    '{',
    '  vec2 ws = vec2(position.y - uDim.x, abs(position.z) - uDim.y); float wa = -ws.x * 0.642788 + ws.y * 0.766044, wo = length(vec2(position.x, ws.x * 0.766044 + ws.y * 0.642788));',
    '  float wl = -(position.y + 0.07) * 0.984808 + (abs(position.z) - uDim.w) * 0.173648;',
    '  float wk = wo < 0.13 && wa > 0.0 ? 1.0 - smoothstep(uDim2.z + uDim2.w - 0.12, uDim2.z + uDim2.w - 0.03, wa) : (1.0 - smoothstep(uDim.z - 0.04, uDim.z + 0.02, position.y)) * (1.0 - smoothstep(0.6, 0.74, wl));',
    '  transformed += objectNormal * uLook.y * wk;',
    '}'].join('\n');
  // Turns the normal by the slope of dHeight (metres), and lets go of it where a pixel is too big to show it.
  var RELIEF = [
    '{',
    '  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float hx = dFdx(dHeight), hy = dFdy(dHeight), size = max(length(px), length(py));',
    '  vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * (gl_FrontFacing ? 1.0 : -1.0);',
    '  vec3 g = sign(det) * (hx * r1 + hy * r2) * (1.0 - smoothstep(0.005, 0.016, size));',
    '  if (abs(det) > 1e-12 && abs(hx) + abs(hy) < 0.004) normal = normalize(abs(det) * normal - g);',
    '}'
  ].join('\n');
  // How light behaves on the athlete (added to three.js's own lighting). dSkin: 1 on skin, 0 on fabric.
  // Skin: light soaks in and comes out warm where the light side turns to shade. Fabric: a soft sheen where it curves away.
  var SURFACE = [
    '{',
    '  #ifdef SHADE',
    '  reflectedLight.indirectDiffuse *= vShade.x; reflectedLight.indirectSpecular *= vShade.x; reflectedLight.directDiffuse *= mix(1.0, vShade.x, 0.55);',
    '  reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce.rgb * vShade.y;',
    '  #endif',
    '  float rimF = pow(1.0 - saturate(dot(normal, geometry.viewDir)), 3.0);',
    '  reflectedLight.indirectDiffuse += (diffuseColor.rgb * 0.8 + 0.03) * rimF * mix(0.4, 0.12, dSkin);',
    '  #if NUM_DIR_LIGHTS > 0',
    '  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {',
    '    float nl = dot(normal, directionalLights[i].direction), wrapped = max(0.0, (nl + 0.4) / 1.4) - max(0.0, nl);',
    '    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.36, 0.2) * directionalLights[i].color * max(0.0, wrapped) * 0.28 * dSkin;',
    '  }',
    '  #endif',
    '}'
  ].join('\n');
  /* Shade where the body is close to itself, and under it on the bed (owner, 29 Dec 2026: more like a real human). Real light can't get into the fold of a pike,
     behind a knee or between an arm and the ribs. The athlete is stood in for by thirteen rounded bars (js/dd-viewer.js sets them each picture) and each
     point works out how much of its own sky they block. Worked out per point, not per pixel, so it costs a phone next to nothing.
     bounce: light coming back up off the bed or track (its colour, and how high up it is). */
  var BARS = 13, shade = { bars: { value: null }, bounce: { value: null } };
  function shadeUniforms(THREE) {
    if (!shade.bars.value) { shade.bars.value = []; for (var i = 0; i < BARS * 2; i++) shade.bars.value.push(new THREE.Vector4(0, -99, 0, 0.01)); shade.bounce.value = new THREE.Vector4(0, 0, 0, 0); }
    return shade;
  }
  var OPEN_SKY = ['uniform vec4 uBars[' + BARS * 2 + '];',
    'float openSky(vec3 p, vec3 n) {',
    '  float sky = 1.0;',
    '  for (int i = 0; i < ' + BARS + '; i++) {',
    '    vec3 a = uBars[i * 2].xyz, b = uBars[i * 2 + 1].xyz - a, d = p - a; d -= b * clamp(dot(d, b) / dot(b, b), 0.0, 1.0);',
    '    float r = uBars[i * 2].w, l = max(length(d), r * 1.15), k = min(1.0, r / l); sky *= 1.0 - k * max(0.0, -dot(d, n) / l);',
    '  }',
    '  return sky;',
    '}'].join('\n');
  // The shade under the athlete on a bed, track or mat.
  function underShade(THREE, m) {
    var u = shadeUniforms(THREE);
    m.onBeforeCompile = function (sh) {
      if (simple) return;
      sh.uniforms.uBars = u.bars;
      sh.vertexShader = OPEN_SKY + '\nvarying float vSky;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvSky = openSky((modelMatrix * vec4(transformed, 1.0)).xyz, vec3(0.0, 1.0, 0.0));');
      sh.fragmentShader = 'varying float vSky;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(1.0, vSky, 0.8);');
    };
    m.customProgramCacheKey = function () { return 'dd-under' + (simple ? '-simple' : ''); }; return m;
  }
  // x: how much open sky a point sees; y: how much light comes back up to it from the bed (points facing down, near the bed)
  var SHADE_AT = ['#include <project_vertex>',
    '{ vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz, wn = normalize(mat3(modelMatrix) * objectNormal);',
    '  float sky = openSky(wp, wn); vShade = vec2(mix(0.12, 1.0, sky), (0.5 - 0.5 * wn.y) * exp(-max(0.0, wp.y - uBounce.w) / 1.1) * sky); }'].join('\n');
  var noiseTex = null;
  function noise(THREE) {
    if (noiseTex) return noiseTex;
    var d = new Uint8Array(32 * 32 * 32), n = 12345; for (var i = 0; i < d.length; i++) { n = (n * 1103515245 + 12345) % 2147483648; d[i] = n / 8388608; }
    var t = noiseTex = new THREE.Data3DTexture(d, 32, 32, 32); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  }
  /* Materials are used again for the next athlete instead of thrown away: getting one ready is slow (seconds on some PCs).
     simple: no fine detail, for a computer whose 3D stopped once (js/dd-viewer.js). */
  var spare = {}, simple = false;
  // uMale and uPart are written into the code as plain numbers, so men, women and each kind of hair get their own short version. One long
  // version for everything crashed Microsoft's shader compiler, and with it the 3D on every Windows PC (Dec 2026).
  function patched(THREE, u, key, vert, frag) {
    var fixed = '#define uMale ' + u.uMale.value.toFixed(1) + '\n#define uPart ' + u.uPart.value.toFixed(1) + '\n';
    key += '-' + u.uMale.value + u.uPart.value; if (simple) key += '-simple';
    var list = spare[key] || (spare[key] = []), m = list.pop(), plain = simple;
    if (m) {
      var old = m.userData.uniforms; for (var n in u) old[n].value = u[n].value;           // (the shade's own are shared by all)
      m.color.setRGB(1, 1, 1); m.userData.spare = false; return m;
    }
    u.uNoise = { value: noise(THREE) }; if (!plain) { shadeUniforms(THREE); u.uBars = shade.bars; u.uBounce = shade.bounce; }
    m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0 });
    m.dispose = function () { if (!m.userData.spare) { m.userData.spare = true; list.push(m); } };
    m.onBeforeCompile = function (sh, renderer) {
      var fine = !plain && renderer.capabilities.isWebGL2;
      for (var k in u) sh.uniforms[k] = u[k];
      sh.vertexShader = 'varying vec3 vStar;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStar = position;' + vert.main).replace('void main', vert.head + (plain ? '' : OPEN_SKY + '\nuniform vec4 uBounce; varying vec2 vShade;') + '\nvoid main');
      if (!plain) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', SHADE_AT);
      sh.fragmentShader = (fine ? '#define NOISE\n' : '') + (plain ? '' : '#define SHADE\nvarying vec2 vShade; uniform vec4 uBounce;\n') + fixed + 'varying vec3 vStar; float dPix; float dRough; float dSkin = 0.0; float dHeight = 0.0;\n' + GLSL + '\n' + (frag.head || '') + '\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndPix = max(length(dFdx(vStar)), length(dFdy(vStar)));\n' + frag.main)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = dRough;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (fine ? RELIEF : ''))
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + SURFACE);
    };
    m.customProgramCacheKey = function () { return key; };
    m.userData.uniforms = u;
    return m;
  }
  // The body: skin with a face, and the leotard or singlet on it.
  function material(THREE, look, fit) {
    return patched(THREE, uniforms(THREE, look, fit), 'dd-body', { head: WARP + 'uniform vec4 uDim; uniform vec4 uDim2; uniform float uSock;',        // the sock or shoe stands 2 mm off the foot
      main: '\nfloat legV = -(position.y + 0.07) * 0.984808 + (abs(position.z) - uDim.w) * 0.173648;\ntransformed += objectNormal * 0.002 * smoothstep(uSock - 0.004, uSock + 0.004, legV);' + WARP_HEAD + WARP_BUILD },
    { head: 'uniform float uHem; uniform float uCovered; uniform float uSock;', main: [
      'float arm = armAt(vStar), off = armOff(vStar), cover = suitCover(vStar, arm, off);',
      'if (uCovered > 0.5 && vStar.y < 0.008 && legAt(vStar) < uHem - 0.075 && off > 0.1) discard;',          // under the shorts: nothing to poke through in a deep fold
      'if (off > 0.13 && arm < 0.25) arm = 0.0;',
      'vec3 skin = skinTone(vStar, arm, off, uKnee); vec3 q = (vStar - vec3(0.0, uDim2.x, 0.0)) / uDim2.y;',
      'if (q.y > -0.12) skin = face(q, skin);',
      'float on = edge(0.0, cover);',
      'vec3 cloth = suitColour(vStar, arm) * mix(0.62, 1.0, smoothstep(0.0015, 0.004, cover));',      // a stitched edge
      'skin *= mix(1.0, 0.8, on < 0.5 ? smoothstep(-0.006, 0.0, cover) : 0.0);',                        // and its little shadow
      'diffuseColor.rgb = mix(skin, cloth, on); dRough = mix(0.74, 0.62, on); dSkin = 1.0 - on;',
      'if (q.y < -0.12) { float hh = relief(vStar, arm, off); dHeight = hh * mix(1.0, 0.75, on) + folds(vStar) * on; diffuseColor.rgb *= clamp(1.0 + 45.0 * hh, 0.78, 1.06); }',
      // white socks or trampoline shoes: a cuff at the top with a little shadow under it
      'float leg = legAt(vStar), sock = off > 0.13 || arm < 0.02 ? edge(uSock, leg) : 0.0;',
      'diffuseColor.rgb *= 1.0 - 0.2 * smoothstep(uSock - 0.008, uSock, leg) * (1.0 - sock);',
      'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.87, 0.88) * mix(1.0, 0.72, within(uSock + 0.012, uSock + 0.0145, leg)), sock); dRough = mix(dRough, 0.85, sock); dSkin *= 1.0 - sock; dHeight *= 1.0 - sock;'
    ].join('\n') });
  }
  // Shorts: a layer standing a little off the body, looser towards the hem, cut clean at the waist and hems.
  function shortsMaterial(THREE, look, fit) {
    var m = patched(THREE, uniforms(THREE, look, fit), 'dd-shorts', {
      head: WARP + 'uniform vec4 uDim; uniform vec4 uDim2; uniform float uHem;',
      main: '\nfloat legV = -(position.y + 0.07) * 0.984808 + (abs(position.z) - uDim.w) * 0.173648;\ntransformed += objectNormal * (0.0045 + 0.005 * smoothstep(0.03, uHem, legV));' + WARP_BUILD
    }, { head: 'uniform vec3 uShorts; uniform float uHem;', main: [
      'float leg = legAt(vStar); if (vStar.y > 0.02 || leg > uHem || (armOff(vStar) < 0.1 && armAt(vStar) > 0.0)) discard;',
      'float trim = max(smoothstep(uHem - 0.006, uHem - 0.004, leg), smoothstep(0.004, 0.006, vStar.y));',
      'diffuseColor.rgb = uShorts * mix(1.0, 0.72, trim) + 0.012; dRough = 0.8;',
      'dHeight = 0.005 * (patches(vec3(vStar.x * 14.0, vStar.y * 34.0 + 22.0 * abs(vStar.z), vStar.z * 14.0)) - 0.5) + 0.0012 * trim;'
    ].join('\n') });
    m.side = THREE.DoubleSide; return m;
  }
  // The coach's tracksuit: jacket and trousers standing off the body, a white stripe down the arms and legs, a zip, a collar, and shoes.
  function tracksuitMaterial(THREE, look, fit) {
    var u = uniforms(THREE, look, fit); u.uLegLen = { value: fit.B.thigh + fit.B.shin };
    return patched(THREE, u, 'dd-tracksuit', { head: WARP + 'uniform vec4 uDim; uniform vec4 uDim2; uniform float uLegLen;', main: [
      '\nvec2 sh = vec2(position.y - uDim.x, abs(position.z) - uDim.y); float aV = -sh.x * 0.642788 + sh.y * 0.766044, aO = length(vec2(position.x, sh.x * 0.766044 + sh.y * 0.642788));',
      'float lV = -(position.y + 0.07) * 0.984808 + (abs(position.z) - uDim.w) * 0.173648, onA = step(aO, 0.13) * step(0.0, aV);',
      'float loose = mix(1.0 - smoothstep(uDim.z - 0.02, uDim.z + 0.05, position.y), 1.0 - smoothstep(uDim2.z + uDim2.w - 0.05, uDim2.z + uDim2.w, aV), onA);',
      'loose *= mix(1.0 - smoothstep(uLegLen - 0.03, uLegLen + 0.005, lV), 1.0, onA);',
      'transformed += objectNormal * loose * (position.y > -0.085 || onA > 0.5 ? 0.017 : 0.013);' + WARP_HEAD].join('\n') },
    { head: 'uniform float uLegLen;', main: [
      'float arm = armAt(vStar), off = armOff(vStar), leg = legAt(vStar), onArm = step(off, 0.13) * step(0.0, arm), s = abs(vStar.z);',
      'vec3 q = (vStar - vec3(0.0, uDim2.x, 0.0)) / uDim2.y, skin = q.y > -0.12 ? face(q, uSkin) : uSkin;',
      'float jacket = onArm > 0.5 ? 1.0 : edge(-0.085, vStar.y);',
      'vec3 c = mix(uBack, uFront, jacket);',
      'float side = onArm > 0.5 ? within(-0.012, 0.012, vStar.x) : (vStar.y < -0.085 ? within(-0.014, 0.014, vStar.x) * step(uDim.w, s) : 0.0);',
      'c = mix(c, uStripe, side);',
      'if (onArm < 0.5 && vStar.x > 0.0 && vStar.y > -0.085) c = mix(c, uStripe * 0.7, within(-0.004, 0.004, vStar.z));',     // zip
      'c *= mix(0.7, 1.0, smoothstep(0.0, 0.01, abs(vStar.y + 0.085) + onArm));',                                              // the jacket's hem
      'float bare = onArm > 0.5 ? edge(uDim2.z + uDim2.w - 0.004, arm) : edge(uDim.z + 0.045, vStar.y);',
      'c = mix(c, skin, bare); dRough = mix(0.8, 0.55, bare); dSkin = bare;',
      'if (onArm < 0.5 && leg > uLegLen) c = mix(c, vec3(0.5), edge(uLegLen, leg));',                                         // shoes
      'diffuseColor.rgb = c;'
    ].join('\n') });
  }
  // part: 0 the hair on the head, 1 a bun, 2 a ponytail, 3 a plait, 4 curls; tie: where the hair is drawn back to
  function hairMaterial(THREE, look, part, tie) {
    var male = look.sex === 'male', hr = male ? 1.05 : 1, u = uniforms(THREE, look, { B: { torso: 0, shW: 0, hipW: 0, headR: male ? 0.105 : 0.1, upper: 0, fore: 0, thigh: 0, shin: 0 }, male: male, headY: 0 }), onHead = !part || part === 4;
    u.uPart.value = part || 0; if (tie) u.uTie.value.set(tie[0] * hr, tie[1] * hr);
    return patched(THREE, u, onHead ? 'dd-hair' : 'dd-tail', onHead ? { head: WARP + 'uniform vec4 uDim2;', main: WARP_HEAD } : { head: '', main: '' }, { main: simple ? 'diffuseColor.rgb = uHair * 0.95; dRough = 0.7;' : [
      'float st = strands(vStar), root0 = patches(vStar * 30.0);',
      'if (uPart > 3.5) st = patches(vStar * 210.0) * 0.6 + patches(vStar * 95.0) * 0.4;',
      'diffuseColor.rgb = uHair * (0.55 + 0.8 * st) * (0.88 + 0.24 * root0); dRough = mix(0.78, 0.58, st);',
      'dHeight = (uPart > 3.5 ? 0.0022 : uMale > 0.5 ? 0.0013 : 0.0007) * st;',
      // a plait: dark where one strand goes under the next; a band in the leotard's colour round a tail
      'if (uPart > 2.5 && uPart < 3.5 && vStar.y < -0.012 && vStar.y > -0.216) diffuseColor.rgb *= 0.42 + 0.75 * abs(sin(3.14159 * (-vStar.y + abs(vStar.z) * 0.9) / 0.024));',
      'if (uPart > 1.5 && uPart < 3.5) { float band = within(0.0, 0.011, -vStar.y); if (uPart > 2.5) band = max(band, within(0.217, 0.226, -vStar.y)); diffuseColor.rgb = mix(diffuseColor.rgb, uFront * 0.8, band); }',
      // women: fine hair at the edge instead of a hard line
      'if (uMale < 0.5 && uPart < 0.5) { float e = hairEdge(vStar) + (patches(vStar * vec3(60.0, 60.0, 230.0)) - 0.5) * 0.012, thin = 0.6 * (1.0 - smoothstep(0.0, 0.011, e)); diffuseColor.rgb = mix(diffuseColor.rgb, uSkin * 0.75, thin); dSkin = thin * 0.5; }',
      // men: skin shows through at the edge and down the short sides (a fade), and the top is cut into rough pieces
      'if (uMale > 0.5 && uPart < 0.5) {',
      '  vec3 q = vStar / uDim2.y; float grain = patches(vStar * 420.0), e = hairEdge(q) + (patches(q * 85.0) - 0.5) * 0.014;',
      '  float thin = max(1.0 - smoothstep(0.0, 0.016, e), 0.55 * (1.0 - smoothstep(-0.03, 0.045, q.y)));',
      '  diffuseColor.rgb = mix(diffuseColor.rgb, uSkin * 0.8, thin * (0.45 + 0.4 * grain)); dSkin = thin * 0.5; dRough = 0.82;',
      '  float piece = patches(vec3(q.x * 34.0, q.y * 20.0, q.z * 62.0)); dHeight += 0.0055 * piece * smoothstep(0.045, 0.075, q.y); diffuseColor.rgb *= mix(1.0, 0.68 + 0.6 * piece, smoothstep(0.045, 0.075, q.y));',
      '}'
    ].join('\n') });
  }

  root.DDOutfit = { shade: shadeUniforms, underShade: underShade, setSimple: function (on) { simple = !!on; }, choose: choose, shortsFor: shortsFor, footCover: footCover, material: material, shortsMaterial: shortsMaterial, hairMaterial: hairMaterial, tracksuitMaterial: tracksuitMaterial, uniforms: uniforms, GLSL: GLSL, apart: apart, light: light, BACKS: BACKS, DESIGNS: DESIGNS };
})(typeof window !== 'undefined' ? window : this);
