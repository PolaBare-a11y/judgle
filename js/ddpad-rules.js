/* ==========================================================================
   DD PAD - reads a judge's handwritten DD shorthand (ddpad.html). No page code, so tests/ddpad-run.js can check it.
   Needs js/judgle-recognizer.js and js/dd-rules.js.

   The shorthand (owner, Dec 2026): the somersault count is left off, so the number of marks says single, double or triple.
     --1<  or 001<  is 12001<      -1<  is 801<      1/  is 41/
   Marks: a dash or 0, then 1 to 5 for the half twists, and last the shape: o tuck, < pike, / straight.

   How a skill is read: strokes are grouped into marks every way that makes sense (a 4 or a 5 can be two strokes), and the
   grouping whose marks fit best wins. The last mark is ALWAYS the shape and the others are ALWAYS twists, so a last circle is
   a tuck and never a 0, and a last upright line is straight and never a 1.
   Feet-to-feet somersaults only for now: no landings on the back, front or seat, and no jumps.
   ========================================================================== */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  if (node) { global.window = global.window || global; require('./judgle-recognizer.js'); }
  var Rec = node ? global.window.JudgleRecognizer : root.JudgleRecognizer;
  var DD = node ? require('./dd-rules.js') : root.DDRules;

  var TWISTS = ['-', '0', '1', '2', '3', '4', '5'], SHAPES = ['o', '<', '/'];
  var TEACH = ['-', '1', '2', '3', '4', '5', 'o', '<', '/'];   // the marks a judge can teach (0 is the same circle as o)
  var MAX_MARKS = 4, MAX_STROKES = 8;    // a triple: three twists and a shape
  var SPREAD = 1.6;                      // how far a mark can be from its pattern before it costs a full point
  var JOIN_MS = 450, JOIN_COST = 0.8;    // two strokes make one mark only when written quickly one after the other
  var SEEN = 0, RARE = 0.5, NEVER = 1.6; // cost for how often the skill turns up in real routines
  var UNSURE_GAP = 0.6, UNSURE_FIT = 2.6;// unsure: the next best reading is this close, or one mark fits this badly (then the skill is left blank)
  var CLOSED = 0.3, OPEN = 0.5, GAP_COST = 5; // a circle's ends meet and a pike's don't: gap between the ends, as a share of the mark's size
  var PIKE_MS = 350, CLEAR_FIT = 0.8, MAX_SKILLS = 10;
  var MIN_SIZE = 9;                      // smaller than this (pixels) is a palm or a slip, not a mark

  /* ---------- The patterns ---------- */
  function line(pts, id) {
    var out = [];
    for (var i = 0; i < pts.length - 1; i++) for (var s = 0; s < 10; s++) out.push(new Rec.Point(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * s / 10, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * s / 10, id || 1));
    out.push(new Rec.Point(pts[pts.length - 1][0], pts[pts.length - 1][1], id || 1));
    return out;
  }
  function ring(w) {
    var p = [];
    for (var i = 0; i <= 24; i++) { var a = i / 24 * 2 * Math.PI; p.push([0.5 + w * Math.sin(a), 0.5 - 0.45 * Math.cos(a)]); }
    return line(p);
  }
  var SHAPES_DRAWN = {
    '-': [line([[0, 0.5], [1, 0.5]]), line([[0, 0.6], [1, 0.4]]), line([[0, 0.4], [1, 0.6]])],
    '0': [ring(0.45), ring(0.3)],
    '1': [line([[0.5, 0], [0.5, 1]]), line([[0.65, 0], [0.35, 1]]), line([[0.25, 0.25], [0.5, 0], [0.5, 1]])],
    '2': [line([[0.15, 0.25], [0.3, 0.05], [0.6, 0.02], [0.8, 0.25], [0.6, 0.55], [0.1, 1], [0.9, 1]]), line([[0.15, 0.2], [0.5, 0], [0.8, 0.25], [0.15, 0.95], [0.35, 0.85], [0.9, 1]])],
    '3': [line([[0.2, 0.1], [0.55, 0], [0.75, 0.2], [0.4, 0.45], [0.8, 0.7], [0.5, 1], [0.15, 0.9]]), line([[0.2, 0], [0.8, 0], [0.45, 0.4], [0.8, 0.7], [0.5, 1], [0.15, 0.9]])],
    '4': [line([[0.6, 0], [0.1, 0.65], [0.9, 0.65]]).concat(line([[0.65, 0.35], [0.65, 1]], 2)), line([[0.2, 0], [0.15, 0.5], [0.85, 0.5]]).concat(line([[0.7, 0], [0.7, 1]], 2)),
      line([[0.2, 0], [0.15, 0.55], [0.8, 0.5], [0.75, 0], [0.7, 1]]), line([[0.7, 1], [0.7, 0], [0.1, 0.65], [0.95, 0.65]])],
    '5': [line([[0.8, 0], [0.25, 0], [0.2, 0.45], [0.6, 0.4], [0.8, 0.7], [0.55, 1], [0.15, 0.92]]), line([[0.25, 0], [0.2, 0.45], [0.6, 0.4], [0.8, 0.7], [0.55, 1], [0.15, 0.92]]).concat(line([[0.25, 0], [0.85, 0]], 2))],
    'o': [ring(0.45), ring(0.3)],
    '<': [line([[0.9, 0], [0.1, 0.5], [0.9, 1]]), line([[0.8, 0.1], [0, 0.5], [0.8, 0.9]]), line([[0.85, 0.12], [0.45, 0], [0.12, 0.3], [0.12, 0.7], [0.45, 1], [0.85, 0.88]])],   // also a c
    '/': [line([[0.8, 0], [0.2, 1]]), line([[0.5, 0], [0.5, 1]]), line([[1, 0], [0, 1]])]
  };
  function strokesIn(points) { return points.length && points[points.length - 1].strokeId !== points[0].strokeId ? 2 : 1; }
  function pattern(name, points, taught) { return { name: name, taught: !!taught, strokes: strokesIn(points), set: new Rec.PDollarPointSet(name, points) }; }

  /* taught: [{ name, strokes: [[ [x, y], ... ], ...] }]. A mark the judge has taught is read from their own writing only
     (some write pike like an "a", which the drawn patterns would take for a circle). */
  function reader(taught) {
    var own = {}, list = [];
    (taught || []).forEach(function (t) {
      var pts = toPoints(t.strokes || []); if (!pts.length || TEACH.indexOf(t.name) < 0) return;
      (own[t.name] = own[t.name] || []).push(pattern(t.name, pts, true));
      if (t.name === 'o') (own['0'] = own['0'] || []).push(pattern('0', pts, true));
    });
    TWISTS.concat(SHAPES).forEach(function (n) {
      (own[n] || SHAPES_DRAWN[n].map(function (p) { return pattern(n, p); })).forEach(function (p) { list.push(p); });
    });
    return { read: function (strokes) { return read(list, strokes); }, cost: function (strokes) { return costs(list, strokes); } };
  }
  function toPoints(strokes) {
    var out = [];
    strokes.forEach(function (s, k) { (s.pts || s).forEach(function (p) { out.push(new Rec.Point(p[0], p[1], k + 1)); }); });
    return out;
  }
  function size(stroke) {
    var x = stroke.pts.map(function (p) { return p[0]; }), y = stroke.pts.map(function (p) { return p[1]; });
    return Math.max(Math.max.apply(null, x) - Math.min.apply(null, x), Math.max.apply(null, y) - Math.min.apply(null, y));
  }
  function endGap(stroke) { var a = stroke.pts[0], b = stroke.pts[stroke.pts.length - 1]; return Math.sqrt(Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2)) / (size(stroke) || 1); }
  function isMark(stroke) { return stroke.pts.length > 1 && size(stroke) >= MIN_SIZE; }

  // How badly one or two strokes fit each mark: { '-': cost, '0': cost, ... }
  function costs(list, strokes) {
    var set = new Rec.PDollarPointSet('?', toPoints(strokes)), gap = strokes.length === 1 ? endGap(strokes[0]) : null, out = {};
    list.forEach(function (p) {
      if (strokes.length > 1 && p.strokes !== strokes.length) return;      // two strokes only fit a mark written in two
      var d = Rec.distance(set, p.set) / SPREAD, c = d * d + (p.strokes !== strokes.length ? 1 : 0);
      if (gap !== null && !p.taught) c += GAP_COST * (p.name === 'o' || p.name === '0' ? Math.max(0, gap - CLOSED) : p.name === '<' ? Math.max(0, OPEN - gap) : 0);
      if (out[p.name] === undefined || c < out[p.name]) out[p.name] = c;
    });
    return out;
  }

  /* ---------- Reading a skill ----------
     strokes: [{ pts: [[x, y], ...], t0, t1 }] (times in ms). Gives null when they can't be a whole skill yet, else
     { code: '001<', full: '12001<', sure: true / false, next: the second best code, fit: the worst mark's cost }. */
  function read(list, strokes) {
    var n = strokes.length;
    if (n < 2 || n > MAX_STROKES) return null;
    var one = strokes.map(function (s) { return costs(list, [s]); }), two = [];
    for (var i = 0; i < n - 1; i++) {
      var gap = strokes[i + 1].t0 - strokes[i].t1;
      two.push(gap > JOIN_MS ? null : costs(list, [strokes[i], strokes[i + 1]]));
    }
    var best = {};
    (function walk(at, code, sum, worst, marks) {
      if (at === n) return;
      [1, 2].forEach(function (len) {
        var c = len === 1 ? one[at] : two[at], end = at + len === n;
        if (at + len > n || !c || (end ? marks < 1 : marks >= MAX_MARKS - 1)) return;
        (end ? SHAPES : TWISTS).forEach(function (name) {
          if (c[name] === undefined) return;
          var total = sum + c[name] + (len === 2 ? JOIN_COST : 0), bad = Math.max(worst, c[name]), next = code + (name === '-' ? '0' : name);
          if (!end) { walk(at + len, next, total, bad, marks + 1); return; }
          total += familiar(next);
          if (!best[next] || total < best[next].total) best[next] = { code: next, total: total, fit: bad };
        });
      });
    })(0, '', 0, 0, 0);
    var order = Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) { return a.total - b.total; });
    if (!order.length) return null;
    var a = order[0], b = order[1];
    return { code: a.code, full: fullCode(a.code), fit: a.fit, total: a.total, next: b ? b.code : null, sure: a.fit < UNSURE_FIT && (!b || b.total - a.total > UNSURE_GAP) };
  }

  /* Is the skill finished? Asked while the finger is up, with how long that has been (ms) and the judge's own pause setting.
     The pause ALWAYS ends the skill, read or not (owner, Dec 2026): the next skill is already coming.
     A clear pike can only come last, so it can end a little sooner. */
  function finished(reading, quietMs, pauseMs) {
    var pike = reading && reading.sure && reading.fit < CLEAR_FIT && /<$/.test(reading.code);
    return quietMs >= (pike ? Math.min(PIKE_MS, pauseMs) : pauseMs);
  }
  // The code to keep for a skill: blank when the marks don't fit any code well enough.
  function codeFor(reading) { return reading && reading.fit < UNSURE_FIT ? reading.code : ''; }

  /* A routine has ten skills at most, so an eleventh means a pause split one in two (11 then < was read as 1/ and <).
     Joins the neighbours that read best together (closer in time counts too) until there are ten.
     entries: [{ strokes, code, sure, ... }] in order. Gives a new list; joined ones have joined: true. */
  function rejoin(entries, rd) {
    var list = entries.slice();
    while (list.length > MAX_SKILLS) {
      var best = null;
      for (var i = 0; i < list.length - 1; i++) {
        var strokes = list[i].strokes.concat(list[i + 1].strokes), r = rd.read(strokes);
        if (!r || r.fit >= UNSURE_FIT) continue;
        var gap = list[i + 1].strokes[0].t0 - list[i].strokes[list[i].strokes.length - 1].t1;
        var cost = r.total + gap / 1000;
        if (!best || cost < best.cost) best = { at: i, cost: cost, r: r };
      }
      if (!best) break;
      list.splice(best.at, 2, joined(list[best.at], list[best.at + 1], best.r));
    }
    return list;
  }
  // Two entries as one; the time written is the second one's.
  function joined(a, b, r) {
    var out = {}; for (var k in b) out[k] = b[k];
    out.strokes = a.strokes.concat(b.strokes); out.code = out.first = codeFor(r); out.sure = !!r && r.sure; out.joined = true;
    return out;
  }

  var often = null;
  // Skills that turn up in real routines are a little easier to read as; the ink still decides.
  function familiar(code) {
    if (!often) {
      often = {};
      DD.realPool().forEach(function (r) { (r.els || r).forEach(function (el) { var s = short(el); if (s) often[s] = (often[s] || 0) + 1; }); });
    }
    return often[code] >= 3 ? SEEN : often[code] ? RARE : NEVER;
  }

  /* ---------- Codes ---------- */
  var SOMERSAULTS = { 1: '4', 2: '8', 3: '12' };
  // '001<', '--1<' or '12001<' -> '12001<'. Always read as the shorthand first: 31< is 831<, never a 3/4 somersault.
  function fullCode(text) {
    var s = DD.normCode(text), m = s.match(/^(\d*?)([0-5]{1,3})([o<\/])$/);
    if (/^12[0-5]{3}[o<\/]$/.test(s) || /^[48]/.test(s) && /^(4[0-5]|8[0-5]{2})[o<\/]$/.test(s) && !/^4[0-5][o<\/]$/.test(s)) return s;
    return m && !m[1] ? SOMERSAULTS[m[2].length] + m[2] + m[3] : null;
  }
  function plain(el) { return el.from === 'feet' && el.to === 'feet' && (el.q === 4 || el.q === 8 || el.q === 12); }
  function short(el) {
    if (!plain(el)) return null;
    var m = DD.code('TRA', el).match(/^(?:12(?=\d{3}\D)|8(?=\d{2}\D)|4(?=\d\D))([0-5]+[o<\/])$/);
    return m ? m[1] : null;
  }
  function same(el, text) { var f = fullCode(text); return !!f && DD.codeMatches('TRA', el, f); }

  /* ---------- Marking ----------
     Lines up what was written with the routine, so one missed skill doesn't make every later one wrong.
     codes: what was read, in order. els: the routine. late (optional): late(i, j) = seconds from skill j's landing to when code i was
     written, so a code goes with the skill it was written after. -> [{ got: index or -1, want: index or -1, ok }] */
  function lineUp(codes, els, late) {
    function swap(i, j) { return (same(els[j], codes[i]) ? 0 : 1) + (late ? Math.min(0.6, 0.12 * Math.abs(late(i, j))) : 0); }
    var n = codes.length, m = els.length, c = [], i, j;
    for (i = 0; i <= n; i++) { c.push([]); for (j = 0; j <= m; j++) c[i][j] = i && j ? Math.min(c[i - 1][j - 1] + swap(i - 1, j - 1), c[i - 1][j] + 0.9, c[i][j - 1] + 0.9) : 0.9 * (i + j); }
    var out = []; i = n; j = m;
    while (i || j) {
      var ok = i && j && same(els[j - 1], codes[i - 1]);
      if (i && j && Math.abs(c[i][j] - c[i - 1][j - 1] - swap(i - 1, j - 1)) < 1e-9) out.unshift({ got: --i, want: --j, ok: !!ok });
      else if (j && Math.abs(c[i][j] - c[i][j - 1] - 0.9) < 1e-9) out.unshift({ got: -1, want: --j, ok: false });
      else out.unshift({ got: --i, want: -1, ok: false });
    }
    return out;
  }

  /* The routines to practise with: ten feet-to-feet somersaults. Gives indexes for DDRules.realRoutine / realClub. */
  function pool(level) {
    var club = level === 'club', src = club ? DD.REAL_CLUB : DD.REAL_TRA, out = [];
    src.forEach(function (x, i) { var els = club ? DD.realClub(i) : DD.realRoutine(i); if (els.length === 10 && els.every(short)) out.push(i); });
    return out;
  }

  var API = { TEACH: TEACH, reader: reader, isMark: isMark, fullCode: fullCode, short: short, same: same, finished: finished, codeFor: codeFor, rejoin: rejoin, joined: joined, lineUp: lineUp, pool: pool, DRAWN: SHAPES_DRAWN };
  if (node) module.exports = API; else root.DDPadRules = API;
})(this);
