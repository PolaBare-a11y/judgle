/* Makes the Difficulty Trainer's athletes (data/dd-body.js): one smooth body each for a man and a woman, and their hair.
     node tools/dd-body/build.js
   The body is described here as rounded shapes (lofts and ellipsoids) blended together, in a relaxed star pose (arms out
   50 degrees, legs out 10) so that nothing touches. A "surface nets" pass turns the description into triangles, finer at
   the head, hands and feet. Only the left half is stored; js/dd-body.js mirrors it, and works out how the skin follows the bones.
   Everything is in metres from the hip root (hip joints 7 cm below it), x forward, y up, z to the side.
   Joint lengths must match BODY in js/dd-body.js. No downloaded models. */
const fs = require('fs'), path = require('path');
const { BODY, BIND } = require('../../js/dd-body.js');
const DEG = Math.PI / 180;

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, c, r) => { const X = (x - c[0]) / r[0], Y = (y - c[1]) / r[1], Z = (z - c[2]) / r[2], n = Math.hypot(X, Y, Z);
  if (n < 1e-6) return -Math.min(...r); const g = Math.hypot(X / r[0], Y / r[1], Z / r[2]); return n * (n - 1) / g; };
const cone = (x, y, z, a, b, ra, rb) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy, z - a[2] - t * dz) - (ra + (rb - ra) * t); };
/* A loft: ellipse-like slices along an axis. Stations: [position, front, back, side, centre x], joined by smooth curves. */
function loft(st, e) {
  e = e || 2; const n = st.length, m = [];
  for (let i = 0; i < n; i++) m.push(st[0].map((_, c) => { const a = st[Math.max(0, i - 1)], b = st[Math.min(n - 1, i + 1)]; return (b[c] - a[c]) / (b[0] - a[0]); }));
  return (s, x, z) => {
    const c0 = Math.max(st[0][0], Math.min(st[n - 1][0], s)); let i = 0; while (i < n - 2 && c0 > st[i + 1][0]) i++;
    const h = st[i + 1][0] - st[i][0], t = (c0 - st[i][0]) / h, t2 = t * t, t3 = t2 * t, A = 2 * t3 - 3 * t2 + 1, B = (t3 - 2 * t2 + t) * h, C = -2 * t3 + 3 * t2, D = (t3 - t2) * h;
    const v = k => A * st[i][k] + B * m[i][k] + C * st[i + 1][k] + D * m[i + 1][k];
    const X = x - (st[0].length > 4 ? v(4) : 0), rx = Math.max(0.004, X > 0 ? v(1) : v(2)), rz = Math.max(0.004, v(3));
    const nn = Math.pow(Math.pow(Math.abs(X) / rx, e) + Math.pow(Math.abs(z) / rz, e), 1 / e), len = Math.hypot(X, z);
    let d = nn < 0.05 ? -Math.min(rx, rz) : len * (1 - 1 / nn);
    const over = Math.abs(s - c0); if (over > 0) d = d > 0 ? Math.hypot(d, over) : Math.max(d, over);
    return d;
  };
}

function figure(sex) {
  const B = BODY[sex], M = sex === 'male', T = B.torso - 0.07, sy = T - 0.06, sz = B.shW + 0.02;      // shoulder joint height and side
  const k = B.thigh / 0.41;
  const torso = loft(M ? [[-0.17, 0.04, 0.05, 0.05, 0], [-0.12, 0.088, 0.1, 0.13, 0], [-0.05, 0.094, 0.105, 0.156, 0], [0.03, 0.092, 0.088, 0.146, 0], [0.11, 0.097, 0.08, 0.137, 0], [0.19, 0.106, 0.09, 0.152, 0],
      [0.27, 0.113, 0.105, 0.176, 0], [0.34, 0.114, 0.108, 0.186, -0.004], [0.385, 0.08, 0.092, 0.17, -0.01], [0.42, 0.045, 0.06, 0.1, -0.014]]
    : [[-0.17, 0.035, 0.045, 0.045, 0], [-0.12, 0.08, 0.098, 0.13, 0], [-0.05, 0.085, 0.1, 0.157, 0], [0.03, 0.08, 0.08, 0.142, 0], [0.105, 0.077, 0.07, 0.119, 0], [0.18, 0.083, 0.076, 0.126, 0],
      [0.25, 0.092, 0.086, 0.143, 0], [0.31, 0.09, 0.09, 0.151, -0.004], [0.355, 0.066, 0.076, 0.136, -0.01], [0.39, 0.038, 0.05, 0.08, -0.014]], 2.25);
  const thigh = loft(M ? [[-0.03, 0.08, 0.085, 0.078, 0], [0.06, 0.094, 0.09, 0.088, 0], [0.15, 0.092, 0.084, 0.084, 0.004], [0.25, 0.08, 0.072, 0.073, 0.006], [0.34, 0.062, 0.058, 0.058, 0.004], [0.43, 0.047, 0.044, 0.046, 0]]
    : [[-0.03, 0.078, 0.082, 0.078, 0], [0.06, 0.086, 0.086, 0.085, 0], [0.14, 0.083, 0.079, 0.079, 0.004], [0.24, 0.071, 0.066, 0.066, 0.005], [0.33, 0.055, 0.052, 0.052, 0.003], [0.41, 0.042, 0.039, 0.041, 0]]);
  const sw = M ? 1.08 : 1;
  const shin = loft([[0, 0.042, 0.039, 0.041, 0], [0.05, 0.044, 0.05, 0.046, 0], [0.11, 0.041, 0.062, 0.05, -0.002], [0.17, 0.038, 0.058, 0.046, -0.002], [0.25, 0.033, 0.04, 0.036, 0], [0.33, 0.029, 0.03, 0.028, 0], [0.385, 0.029, 0.03, 0.029, 0], [0.42, 0.029, 0.03, 0.03, 0]]
    .map(s => [s[0] * k, s[1] * sw, s[2] * sw, s[3] * sw, s[4]]));
  const aw = M ? 1.2 : 1, U = B.upper, W = B.fore - 0.055;                                             // W: elbow to wrist
  const upper = loft([[-0.02, 0.04, 0.042, 0.036, 0], [0.03, 0.047, 0.046, 0.043, 0], [0.09, 0.043, 0.042, 0.038, 0], [0.15, 0.04, 0.037, 0.034, 0.002], [0.22, 0.033, 0.031, 0.03, 0.001], [U, 0.027, 0.027, 0.028, 0]].map(s => [s[0], s[1] * aw, s[2] * aw, s[3] * aw, s[4]]));
  const fore = loft([[0, 0.027, 0.027, 0.028, 0], [0.06, 0.036, 0.032, 0.036, 0.002], [0.12, 0.033, 0.029, 0.034, 0.002], [0.2, 0.025, 0.023, 0.028, 0], [W - 0.02, 0.018, 0.018, 0.025, 0], [W + 0.015, 0.016, 0.016, 0.026, 0]].map(s => [s[0], s[1] * (M ? 1.16 : 1), s[2] * (M ? 1.16 : 1), s[3] * (M ? 1.14 : 1), s[4]]));
  const hs = M ? 1.1 : 1, hR = B.headR / 0.1, neckY = B.torso - 0.04 - 0.07, hc = neckY + B.headR + 0.09;  // head centre
  const neckR = M ? 0.056 : 0.045;
  const ca = Math.cos(BIND.abd * DEG), sa = Math.sin(BIND.abd * DEG), cl = Math.cos(BIND.hipAbd * DEG), sl = Math.sin(BIND.hipAbd * DEG);
  // hand, in its own frame: x palm to back, s along from the wrist, z across
  const fingers = [[-0.027, 0.068, 0.0078], [-0.009, 0.08, 0.0084], [0.009, 0.084, 0.0084], [0.027, 0.076, 0.0082]];
  function hand(x, s, z) {
    x /= hs; s /= hs; z /= hs;
    let d = ell(x, s, z, [0, 0.045, 0], [0.0145, 0.056, 0.04]);
    fingers.forEach(f => { d = smin(d, cone(x, s, z, [0, 0.07, f[0] * 0.95], [0.004, 0.09 + f[1], f[0] * 0.98], f[2] + 0.001, f[2] - 0.0015), 0.008); });
    d = smin(d, cone(x, s, z, [0.004, 0.02, -0.03], [0.014, 0.075, -0.052], 0.0125, 0.0085), 0.014);     // thumb, towards the body's middle when the arms hang
    return d * hs;
  }
  // foot, in the ankle's frame; the sole is 4.5 cm below the ankle
  function foot(x, y, z) {
    const f = M ? 1.06 : 1;
    let d = ell(x, y, z, [-0.012, -0.012, 0], [0.036 * f, 0.034, 0.031 * f]);
    d = smin(d, cone(x, y, z / 1.25, [0.012, -0.004, 0], [0.105 * f, -0.026, 0], 0.03, 0.0185), 0.02);
    d = smin(d, ell(x, y, z, [0.105 * f, -0.03, 0.002], [0.045, 0.0165, 0.041]), 0.018);
    d = smin(d, ell(x, y, z, [0.152 * f, -0.0335, -0.002], [0.036, 0.0118, 0.036]), 0.012);
    return smax(d, -0.0455 - y, 0.008);
  }
  // head, as a share of the head size, from its centre: skull, forehead and brow, cheekbones, jaw and chin, nose, eyes, lips, ears
  function head(x, y, z) {
    x /= hR; y /= hR; z /= hR;
    let d = ell(x, y, z, [-0.012, 0.024, 0], [0.097, 0.09, 0.076]);
    d = smin(d, ell(x, y, z, [0.034, 0.04, 0], [0.052, 0.05, 0.06]), 0.03);                             // forehead
    d = smin(d, ell(x, y, z, [0.033, -0.028, 0], [0.051, 0.062, M ? 0.057 : 0.054]), 0.03);                           // middle of the face
    d = smin(d, ell(x, y, z, [M ? 0.028 : 0.025, -0.062, 0], [M ? 0.05 : 0.047, M ? 0.042 : 0.036, M ? 0.05 : 0.038]), 0.025);              // jaw
    d = smin(d, cone(x, y, z, [-0.008, M ? -0.045 : -0.036, M ? 0.05 : 0.044], [M ? 0.055 : 0.05, M ? -0.094 : -0.083, 0.01], M ? 0.0155 : 0.01, M ? 0.013 : 0.011), M ? 0.024 : 0.03);
    d = smin(d, ell(x, y, z, [M ? 0.066 : 0.0615, M ? -0.093 : -0.084, 0], [M ? 0.02 : 0.018, M ? 0.0155 : 0.014, M ? 0.022 : 0.0145]), 0.018);            // chin
    d = smin(d, ell(x, y, z, M ? [0.041, -0.018, 0.036] : [0.044, -0.024, 0.032], M ? [0.028, 0.026, 0.021] : [0.03, 0.029, 0.022]), 0.034);                       // cheekbone
    d = smin(d, cone(x, y, z, [0.078, 0.029, 0.01], [0.064, 0.03, 0.042], M ? 0.0095 : 0.0045, M ? 0.0085 : 0.005), M ? 0.016 : 0.02);   // brow
    d = smax(d, -ell(x, y, z, [0.099, 0.009, 0.031], [0.022, 0.0125, 0.02]), 0.013);                    // eye socket
    d = smin(d, ell(x, y, z, [0.0655, 0.0085, 0.031], [0.0145, 0.0125, 0.0155]), 0.005);                // eye and lids
    d = smin(d, cone(x, y, z, [0.08, 0.017, 0], [M ? 0.1 : 0.0955, M ? -0.02 : -0.0175, 0], M ? 0.0055 : 0.0046, M ? 0.0088 : 0.0063), 0.012);         // nose
    d = smin(d, ell(x, y, z, [M ? 0.088 : 0.086, M ? -0.0245 : -0.0225, M ? 0.009 : 0.0066], M ? [0.0105, 0.0066, 0.0056] : [0.0092, 0.0056, 0.0046]), 0.008);
    d = smin(d, ell(x, y, z, [0.066, -0.052, 0], [0.021, 0.02, 0.028]), 0.014);                         // mouth
    d = smin(d, ell(x, y, z, [0.0845, -0.0475, 0], [M ? 0.0062 : 0.0072, M ? 0.0047 : 0.0052, M ? 0.0185 : 0.0165]), 0.005);
    d = smin(d, ell(x, y, z, [0.0835, -0.0563, 0], [M ? 0.007 : 0.0088, M ? 0.0058 : 0.0066, M ? 0.0165 : 0.0145]), 0.004);
    d = smin(d, ell(x, y, z, [-0.006, -0.006, 0.075], [0.0175, 0.03, 0.0095]), 0.006);                  // ear
    d = smax(d, -ell(x, y, z, [0.0, -0.003, 0.0865], [0.0085, 0.016, 0.0055]), 0.005);
    return d * hR;
  }
  function body(x, y, z) {                                       // z >= 0
    let d = torso(y, x, z);
    d = smin(d, ell(x, y, z, [-0.05, -0.095, 0.075], [0.075, 0.08, 0.072]), 0.05);                      // glutes
    if (M) { d = smin(d, ell(x, y, z, [0.072, 0.305, 0.082], [0.036, 0.042, 0.066]), 0.055); d = smin(d, ell(x, y, z, [-0.03, 0.22, 0.135], [0.05, 0.1, 0.034]), 0.05); d = smin(d, ell(x, y, z, [-0.075, 0.27, 0.1], [0.045, 0.09, 0.07]), 0.05); }   // chest, upper back
    else { d = smin(d, ell(x, y, z, [0.066, 0.245, 0.062], [0.042, 0.046, 0.055]), 0.04); d = smin(d, ell(x, y, z, [-0.06, 0.25, 0.085], [0.038, 0.08, 0.06]), 0.05); }
    d = smin(d, cone(x, y, z, [-0.02, neckY + 0.035, 0.018], [-0.004, sy + (M ? 0.004 : 0.012), sz - 0.022], M ? 0.05 : 0.036, M ? 0.042 : 0.034), 0.05);     // trapezius
    d = smin(d, cone(x, y, z, [-0.016, sy + 0.01, 0], [0.004, hc - 0.05, 0], neckR + 0.004, neckR), 0.035);          // neck
    // arm: out from the shoulder joint
    { const dy = y - sy, dz = z - sz, s = -dy * ca + dz * sa, a = dy * sa + dz * ca;
      if (s > -0.12) { let q = upper(s, x, a); q = smin(q, ell(x, s, a, [0, 0.03, -0.002], [M ? 0.06 : 0.048, M ? 0.08 : 0.068, M ? 0.05 : 0.04]), 0.03);     // deltoid
        const f = s - U; if (f > -0.05) q = smin(q, fore(f, x, a), 0.03); if (f > W - 0.06) q = smin(q, hand(x, f - W, a), 0.014); d = smin(d, q, M ? 0.04 : 0.034); } }
    // leg: down from the hip joint
    { const dy = y + 0.07, dz = z - B.hipW, s = -dy * cl + dz * sl, a = dy * sl + dz * cl;
      if (s > -0.12) { let q = thigh(s, x, a); const f = s - B.thigh;
        if (f > -0.08) { q = smin(q, shin(f, x, a), 0.035); q = smin(q, ell(x, f, a, [0.03, 0, 0], [0.0145, 0.025, 0.021]), 0.025);                    // kneecap, and the thigh muscle just above it on the inside
          q = smin(q, ell(x, s, a, [0.024, B.thigh - 0.095, -0.024], [0.028, 0.055, 0.022]), 0.04); }
        if (f > B.shin - 0.1) q = smin(q, foot(x, -(f - B.shin), a), 0.022);
        d = smin(d, q, 0.04); } }
    if (y > hc - 0.18) d = smin(d, head(x, y - hc, z), 0.022);
    return d;
  }
  /* Hair, in the head's own frame (metres from its centre). Where it stops, as a height for each distance forward: forehead,
     temple, over the ear, nape (men: a sideburn too). The same curve is in js/dd-outfit.js (hairline), which shades the skin there. */
  const LINE = M ? [[-0.12, -0.06], [-0.075, -0.052], [-0.045, -0.02], [-0.02, 0.022], [0.002, 0.026], [0.018, -0.006], [0.032, 0.004], [0.044, 0.036], [0.062, 0.052], [0.084, 0.068], [0.12, 0.074]]
    : [[-0.12, -0.05], [-0.08, -0.046], [-0.045, -0.012], [-0.02, 0.022], [0.01, 0.028], [0.032, 0.03], [0.048, 0.05], [0.066, 0.068], [0.082, 0.079], [0.12, 0.084]];
  const hairline = X => { let i = 0; while (i < LINE.length - 2 && X > LINE[i + 1][0]) i++; const t = Math.max(0, Math.min(1, (X - LINE[i][0]) / (LINE[i + 1][0] - LINE[i][0]))); return LINE[i][1] + (LINE[i + 1][1] - LINE[i][1]) * t; };
  function hairCap(x, y, z) {
    const X = x / hR, Y = y / hR, Z = Math.abs(z) / hR;
    const skull = smin(ell(X, Y, Z, [-0.012, 0.024, 0], [0.097, 0.09, 0.076]), smin(ell(X, Y, Z, [0.034, 0.04, 0], [0.052, 0.05, 0.06]), ell(X, Y, Z, [-0.03, -0.022, 0], [0.066, 0.05, 0.056]), 0.03), 0.03) * hR;
    const temple = M && X > 0.03 ? 0.013 * Math.exp(-(((Z - 0.043) / 0.014) ** 2)) : 0;               // men: further back at the temples
    const over = (Y - hairline(X) - temple) * hR * 0.75;          // thin at the edge, fuller towards the top
    // men: a short crop. Close at the sides and back, longer and uneven on top, lifted a little at the front.
    const up = Math.max(0, Math.min(1, (Y - 0.045) / 0.045)), lump = Math.sin(X * 95 + 2 * Math.sin(Z * 70)) * Math.sin(Z * 120 + X * 40 + 1);
    const full = M ? 0.0028 + up * up * (3 - 2 * up) * (0.0115 + 0.0028 * lump + 0.0065 * Math.max(0, Math.min(1, (X - 0.01) / 0.05))) : 0.0085;
    return smax(skull - Math.min(full, 0.0016 + (M ? 0.5 : 0.32) * Math.max(0, over)), -over, 0.003);
  }
  // men: tight curls, close at the sides and fuller on top
  function hairCurls(x, y, z) {
    const X = x / hR, Y = y / hR, Z = Math.abs(z) / hR, over = Math.max(0, (Y - hairline(X)) * hR), up = Math.max(0, Math.min(1, (Y - 0.01) / 0.08));
    const curl = Math.sin(X * 210 + 1.5 * Math.sin(Z * 90)) * Math.sin(Y * 200 + 1.2 * Math.sin(X * 80)) * Math.sin(Z * 215 + 0.6);
    return hairCap(x, y, z) - Math.min(1, over / 0.012) * (0.001 + 0.0075 * up + (0.0012 + 0.003 * up) * curl);
  }
  // Each has its own origin: the bun its middle; the ponytail and the plait where they are tied, hanging straight down (js/dd-hair.js bends them).
  const bun = (x, y, z) => { const r = Math.hypot(x * 1.12, y, z), a = Math.atan2(z, y); return (r - 0.039 - 0.002 * Math.sin(a * 3 + r * 160)) * 0.8; };
  const pony = loft([[-0.012, 0.01, 0.01, 0.01, 0], [0, 0.015, 0.015, 0.015, 0], [0.012, 0.015, 0.015, 0.016, 0], [0.045, 0.023, 0.023, 0.027, 0], [0.11, 0.025, 0.025, 0.031, 0], [0.18, 0.02, 0.02, 0.026, 0], [0.235, 0.012, 0.012, 0.016, 0], [0.27, 0.004, 0.004, 0.006, 0]]);
  const rope = loft([[-0.012, 0.01, 0.01, 0.01, 0], [0, 0.014, 0.014, 0.015, 0], [0.03, 0.014, 0.014, 0.02, 0], [0.15, 0.012, 0.012, 0.0175, 0], [0.212, 0.009, 0.009, 0.013, 0], [0.222, 0.0065, 0.0065, 0.008, 0], [0.245, 0.0095, 0.0095, 0.012, 0], [0.275, 0.004, 0.004, 0.005, 0]]);
  const tail = (x, y, z) => pony(-y, x, z);
  const plait = (x, y, z) => { const s = -y, on = Math.max(0, Math.min(1, (s - 0.012) / 0.01)) * Math.max(0, Math.min(1, (0.216 - s) / 0.01)); return (rope(s, x, z) - on * 0.0042 * (Math.abs(Math.sin(Math.PI * (s + Math.abs(z) * 0.9) / 0.024)) - 0.55)) * 0.8; };
  return { body, hairCap, hairCurls, bun, tail, plait,
    hc, W, sy, sz, U, height: B.thigh + B.shin };
}

/* ---------- Surface nets on a grid whose lines can be closer together where detail is needed ---------- */
function lines(a, b, size) { const o = [a]; while (o[o.length - 1] < b) { const x = o[o.length - 1]; o.push(x + size(x)); } return o; }
function nets(f, xs, ys, zs) {                                   // zs[0] = -zs[1]: the first cells straddle the middle
  const nx = xs.length, ny = ys.length, nz = zs.length, V = new Float32Array(nx * ny * nz), I = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[I(i, j, k)] = f(xs[i], ys[j], Math.abs(zs[k]));
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], mid = [], F = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], EG = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = C.map(c => V[I(i + c[0], j + c[1], k + c[2])]); let neg = 0; v.forEach(x => { if (x < 0) neg++; }); if (!neg || neg === 8) continue;
    const s = [0, 0, 0]; let n = 0;
    EG.forEach(([a, b]) => { if ((v[a] < 0) === (v[b] < 0)) return; const t = v[a] / (v[a] - v[b]); n++;
      s[0] += xs[i + C[a][0]] + t * (xs[i + C[b][0]] - xs[i + C[a][0]]); s[1] += ys[j + C[a][1]] + t * (ys[j + C[b][1]] - ys[j + C[a][1]]); s[2] += zs[k + C[a][2]] + t * (zs[k + C[b][2]] - zs[k + C[a][2]]); });
    let p = s.map(x => x / n);
    for (let it = 0; it < 3; it++) {                              // pull onto the true surface
      const e = 0.0015, z = Math.abs(p[2]), d = f(p[0], p[1], z), g = [f(p[0] + e, p[1], z) - f(p[0] - e, p[1], z), f(p[0], p[1] + e, z) - f(p[0], p[1] - e, z), k ? f(p[0], p[1], z + e) - f(p[0], p[1], Math.abs(z - e)) : 0].map(x => x / 2 / e);
      const q = Math.max(0.3, g[0] * g[0] + g[1] * g[1] + g[2] * g[2]), st = Math.max(-0.004, Math.min(0.004, d / q)) * 0.8; p = p.map((x, a) => x - g[a] * st);
    }
    if (k === 0) p[2] = 0;
    id[I(i, j, k)] = P.length; P.push(p); mid.push(k === 0);
  }
  const quad = (a, b, c, d, flip) => { if (Math.min(a, b, c, d) < 0) return;
    if (flip) { const t = b; b = d; d = t; }
    const L = (p, q) => Math.hypot(P[p][0] - P[q][0], P[p][1] - P[q][1], P[p][2] - P[q][2]);
    if (L(a, c) <= L(b, d)) F.push([a, b, c], [a, c, d]); else F.push([a, b, d], [b, c, d]); };
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = V[I(i, j, k)] < 0;
    if (k > 0) { if (v !== V[I(i + 1, j, k)] < 0) quad(id[I(i, j - 1, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i, j - 1, k)], !v);
      if (v !== V[I(i, j + 1, k)] < 0) quad(id[I(i - 1, j, k - 1)], id[I(i - 1, j, k)], id[I(i, j, k)], id[I(i, j, k - 1)], !v); }
    if (k > 0 && v !== V[I(i, j, k + 1)] < 0) quad(id[I(i - 1, j - 1, k)], id[I(i, j - 1, k)], id[I(i, j, k)], id[I(i - 1, j, k)], !v);
  }
  return { P, mid, F };
}
function pack(m) {                                                // middle points first (they are shared by both halves)
  const order = m.P.map((_, i) => i).sort((a, b) => (m.mid[b] - m.mid[a]) || a - b), back = []; order.forEach((o, i) => { back[o] = i; });
  const pos = new Int16Array(order.length * 3), idx = new Uint16Array(m.F.length * 3);
  order.forEach((o, i) => m.P[o].forEach((x, a) => { pos[i * 3 + a] = Math.round(x * 20000); }));
  m.F.forEach((t, i) => t.forEach((v, a) => { idx[i * 3 + a] = back[v]; }));
  // stored as steps from the point before, low bytes then high bytes: it packs far smaller for the download
  const steps = (v, gap) => { const n = v.length, o = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) { let q = (v[i] - (i < gap ? 0 : v[i - gap])) << 16 >> 16; q = (q << 1 ^ q >> 15) & 65535; o[i] = q & 255; o[n + i] = q >> 8; } return o.toString('base64'); };
  return { mid: m.mid.filter(Boolean).length, pos: steps(pos, 3), idx: steps(idx, 3), n: order.length, t: m.F.length };
}
const zline = (b, size) => { const h = size(0) / 2, o = [-h, h]; while (o[o.length - 1] < b) o.push(o[o.length - 1] + size(o[o.length - 1])); return o; };

const out = {};
['female', 'male'].forEach(sex => {
  const G = figure(sex), foot = -0.07 - (G.height + 0.06), handZ = G.sz + Math.sin(BIND.abd * DEG) * (G.U + G.W - 0.03), handLo = G.sy - Math.cos(BIND.abd * DEG) * (G.U + G.W + 0.2), handHi = G.sy - Math.cos(BIND.abd * DEG) * (G.U + G.W - 0.03);
  const ys = lines(foot, G.hc + 0.14, y => y < foot + 0.11 ? 0.0075 : y > G.hc - 0.115 && y < G.hc + 0.045 ? 0.0052 : y > G.hc - 0.12 ? 0.009 : y > handLo && y < handHi ? 0.0095 : y > -0.2 ? 0.012 : 0.017);
  const zs = zline(handZ + 0.22, z => z > handZ ? 0.0062 : z < 0.05 ? 0.0066 : z < 0.09 ? 0.0085 : 0.0115), xs = lines(-0.2, 0.24, x => x > 0.055 && x < 0.112 ? 0.0056 : Math.abs(x) < 0.03 ? 0.0082 : 0.0105);
  const o = { body: pack(nets(G.body, xs, ys, zs)) };
  const hx = lines(-0.2, 0.14, () => 0.0068), hy = lines(-0.14, 0.15, () => 0.0068), hz = zline(0.13, () => 0.0068);
  (sex === 'male' ? ['hairCap', 'hairCurls'] : ['hairCap']).forEach(h => { o[h] = pack(nets(G[h], hx, hy, hz)); });
  if (sex === 'female') {
    const w = 0.0068, t = 0.0062; o.bun = pack(nets(G.bun, lines(-0.055, 0.055, () => w), lines(-0.06, 0.06, () => w), zline(0.06, () => w)));
    o.tail = pack(nets(G.tail, lines(-0.04, 0.04, () => t), lines(-0.29, 0.03, () => 0.009), zline(0.045, () => t)));
    o.plait = pack(nets(G.plait, lines(-0.03, 0.03, () => 0.0045), lines(-0.29, 0.03, () => 0.0045), zline(0.035, () => 0.0045)));
  }
  Object.keys(o).forEach(k => console.log(sex, k, o[k].n * 2, 'points,', o[k].t * 2, 'triangles'));
  out[sex] = o;
});
const js = '/* Difficulty Trainer athletes, made by tools/dd-body/build.js (don\'t edit by hand). Left half of each body: points in 1/20000 m. */\n(function (root) { root.DDBodyData = ' + JSON.stringify(out) + '; })(typeof window !== \'undefined\' ? window : this);\n';
fs.writeFileSync(path.join(__dirname, '../../data/dd-body.js'), js); console.log((js.length / 1024).toFixed(0) + ' KB,', (require('zlib').gzipSync(js).length / 1024).toFixed(0) + ' KB sent');
