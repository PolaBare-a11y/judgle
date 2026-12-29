/* Made-up handwriting for the DD reading tests: curves of its own rather than the reader's patterns, then wobbled, leaned and
   stretched. It can't show how well a real hand is read. The same seed always gives the same writing. */
'use strict';
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const wob = () => (rnd() + rnd() + rnd() + rnd() - 2) * Math.sqrt(3);
const HAND = {
  '-': [[[[0, .5], [.5, .48], [1, .5]]]],
  '0': [[[[.6, .05], [.2, .2], [.05, .6], [.3, .95], [.75, .85], [.9, .45], [.65, .08], [.5, .1]]], [[[.4, .02], [.8, .2], [.8, .7], [.45, 1], [.1, .7], [.15, .25], [.4, 0]]]],
  '1': [[[[.5, 0], [.48, .5], [.5, 1]]], [[[.55, 0], [.42, 1]]]],
  '2': [[[[.1, .3], [.4, 0], [.8, .2], [.6, .6], [.1, .95], [.5, .93], [.95, 1]]]],
  '3': [[[[.15, .15], [.5, 0], [.8, .2], [.45, .45], [.85, .7], [.5, 1], [.1, .85]]]],
  '4': [[[[.55, 0], [.35, .35], [.1, .6], [.5, .6], [.95, .58]], [[.7, .2], [.65, .6], [.6, 1]]], [[[.2, .05], [.1, .55], [.8, .5]], [[.75, 0], [.7, 1]]]],
  '5': [[[[.3, 0], [.22, .4], [.6, .38], [.85, .7], [.5, 1], [.1, .9]], [[.3, .02], [.9, 0]]], [[[.85, .03], [.3, 0], [.22, .42], [.65, .42], [.8, .75], [.45, 1], [.1, .88]]]],
  '7': [[[[.1, .05], [.5, .03], [.85, .04], [.6, .45], [.42, 1]]]],
  '<': [[[[.95, .05], [.5, .28], [.05, .5], [.5, .75], [1, .95]]], [[[.9, .1], [.05, .45], [.85, .95]]]],
  '/': [[[[.8, 0], [.5, .5], [.15, 1]]]],
  '^': [[[[.08, 1], [.3, .5], [.5, .02], [.7, .5], [.95, .97]]], [[[.15, .9], [.52, 0], [.9, .95]]]],
  '(': [[[[.62, 0], [.42, .2], [.35, .5], [.42, .8], [.6, 1]]]],
  f: [[[[.78, .12], [.6, .02], [.45, .2], [.42, 1]], [[.15, .42], [.72, .4]]]],
  '.': [[[[.5, .5], [.52, .52]]]]
};
HAND.o = HAND['0'];
function curve(p) {
  const out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < 8; k++) { const t = k / 8; out.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
  }
  out.push(p[p.length - 1]); return out;
}
function mark(name, mess, t) {
  const v = HAND[name][Math.floor(rnd() * HAND[name].length)];
  if (name === '.') return [{ t0: t, t1: t + 60, pts: [[200, 160], [201, 162]] }];
  const turn = wob() * .13 * mess, sx = 1 + wob() * .18 * mess, sy = 1 + wob() * .18 * mess, lean = wob() * .15 * mess, big = 110 + rnd() * 60;
  return v.map((st, i) => ({ t0: t + i * 210, t1: t + i * 210 + 110, pts: curve(st.map(q => [q[0] + wob() * .055 * mess, q[1] + wob() * .055 * mess])).map(([x, y]) => {
    x = (x - .5) * sx - (y - .5) * lean; y = (y - .5) * sy;
    return [(x * Math.cos(turn) - y * Math.sin(turn)) * big + 180, (x * Math.sin(turn) + y * Math.cos(turn)) * big + 150];
  }) }));
}
// A code as strokes. 0 is written as a dash except where it is the last mark. at: when it starts (ms)
function write(code, mess, at) {
  let t = at || 0, out = [];
  [...code].forEach((c, i) => { const m = mark(c === '0' ? '-' : c, mess, t); out = out.concat(m); t = m[m.length - 1].t1 + 130; });
  return out;
}
module.exports = { write, mark, seed: x => { seed = x; } };
