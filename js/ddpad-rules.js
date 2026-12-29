/* ==========================================================================
   DD PAD - reads a judge's handwritten DD shorthand (ddpad.html). No page code, so tests/ddpad-run.js can check it.
   Needs js/judgle-recognizer.js, js/dd-rules.js and js/live-score-rules.js.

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
  var Live = node ? require('./live-score-rules.js') : root.LiveScore;

  var TWISTS = ['-', '0', '1', '2', '3', '4', '5'], SHAPES = ['o', '<', '/'];
  var TEACH = ['-', '1', '2', '3', '4', '5', 'o', '<', '/'];   // the marks a judge can teach (0 is the same circle as o)
  var MAX_MARKS = 4, MAX_STROKES = 8;    // a triple: three twists and a shape
  var SPREAD = 1.6;                      // how far a mark can be from its pattern before it costs a full point
  var JOIN_MS = 300, JOIN_COST = 0.8;    // two strokes make one mark only when written quickly one after the other
  // Cost for whether anyone does the skill, NOT for how popular it is: a judge's slip has to be read as the slip it is, never
  // put right (owner's 31o was read as the commoner 11o, Dec 2026). LIKELY: the same twists turn up in real routines, in any shape.
  var LIKELY = 0.15, NEVER = 1.6;
  var UNSURE_GAP = 0.6, UNSURE_FIT = 2.6;// unsure: the next best reading is this close, or one mark fits this badly. 
  var CLOSE_FIT = 3.5;                   // a mark that fits worse than this, with another code close behind: left blank (up to here the best guess was nearly always right)
  var ROUND = 220, BENT = 230, TURN_COST = 1 / 60;   // how far the finger turned in all, in degrees: a circle goes most of the way round, a pike bends once
  var LEFT = 0.25, RIGHT = 0.5, END_COST = 2; // a 3 ends at the left of the mark and a 2 at the right (as a share of its width)
  var HABIT = 4, HABIT_COST = 1;         // after this many dashes and no circles for "no twist", a circle there is less likely
  var BLANK_FIT = 5;                     // or one mark fits this badly, however far off the next best is
  var LEARN_EACH = 6, LEARN_FIT = 6, CLEARLY = 0.5;     // examples kept of each mark from the judge's own routines; worse fits than this aren't learnt from
  var CLOSED = 0.3, OPEN = 0.5, GAP_COST = 5, LINE = 0.7; // a circle's ends meet and a pike's don't: gap between the ends, as a share of the mark's size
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
    'o': [ring(0.45), ring(0.3), ring(0.1),
      // written fast with a thumb: a downstroke, then back up and over the top, never closed
      line([[0.85, 0.12], [0.9, 0.5], [0.92, 0.95], [1, 0.6], [0.95, 0.15], [0.6, 0], [0.25, 0.3], [0, 0.75]])],
    '<': [line([[0.9, 0], [0.1, 0.5], [0.9, 1]]), line([[0.8, 0.1], [0, 0.5], [0.8, 0.9]]), line([[0.85, 0.12], [0.45, 0], [0.12, 0.3], [0.12, 0.7], [0.45, 1], [0.85, 0.88]])],   // also a c
    '/': [line([[0.8, 0], [0.2, 1]]), line([[0.5, 0], [0.5, 1]]), line([[1, 0], [0, 1]])]
  };
  // Marks only some codes use (js/dd-live-rules.js asks for them): 7 for a 1 3/4 somersault, ^ straddle jump or whipback, ( round-off, f flic-flac.
  var EXTRA_DRAWN = {
    '7': [line([[0.1, 0.02], [0.85, 0], [0.4, 1]]), line([[0.1, 0.1], [0.8, 0], [0.55, 0.45], [0.35, 1]])],
    '^': [line([[0.05, 0.95], [0.5, 0], [0.95, 0.95]]), line([[0, 0.8], [0.5, 0], [1, 0.8]]), line([[0.2, 1], [0.5, 0], [0.8, 1]])],
    '(': [line([[0.6, 0], [0.4, 0.25], [0.33, 0.5], [0.4, 0.75], [0.6, 1]]), line([[0.75, 0], [0.42, 0.22], [0.3, 0.5], [0.42, 0.78], [0.75, 1]])],
    f: [line([[0.8, 0.1], [0.6, 0], [0.42, 0.15], [0.4, 1]]).concat(line([[0.12, 0.45], [0.75, 0.45]], 2)),
      line([[0.45, 0], [0.45, 1]]).concat(line([[0.1, 0.4], [0.8, 0.4]], 2)),
      line([[0.8, 0.08], [0.55, 0], [0.42, 0.2], [0.4, 1], [0.15, 0.75], [0.3, 0.45], [0.8, 0.42]])]
  };
  function strokesIn(points) { return points.length && points[points.length - 1].strokeId !== points[0].strokeId ? 2 : 1; }
  function pattern(name, points, taught) { return { name: name, taught: !!taught || name === 'o' && points === SHAPES_DRAWN.o[3], strokes: strokesIn(points), turn: strokesIn(points) === 1 ? turning({ pts: points.map(function (p) { return [p.X, p.Y]; }) }) : 0, set: new Rec.PDollarPointSet(name, points) }; }

  /* taught: [{ name, strokes: [[ [x, y], ... ], ...] }], from Teach my marks and from routines already written (learn).
     The judge's own marks are used beside the standard ones, except pike: a taught pike is read from their own only. */
  function reader(taught, extra) {                             // extra: marks from EXTRA_DRAWN to know as well
    var own = {}, list = [], seen = new Map();                 // seen: a stroke's costs, so each is worked out once
    (taught || []).forEach(function (t) {
      var pts = toPoints(t.strokes || []); if (!pts.length || TEACH.indexOf(t.name) < 0 && t.name !== '0' && (extra || []).indexOf(t.name) < 0) return;
      (own[t.name] = own[t.name] || []).push(pattern(t.name, pts, true));
      if (t.name === 'o' && !t.learnt) (own['0'] = own['0'] || []).push(pattern('0', pts, true));
    });
    TWISTS.concat(SHAPES, extra || []).forEach(function (n) {
      (n === '<' && own[n] || (SHAPES_DRAWN[n] || EXTRA_DRAWN[n]).map(function (p) { return pattern(n, p); }).concat(own[n] || [])).forEach(function (p) { list.push(p); });
    });
    var dashes = (taught || []).filter(function (t) { return t.learnt && t.name === '-'; }).length, circles = (taught || []).some(function (t) { return t.learnt && t.name === '0'; });
    if (dashes >= HABIT && !circles) list.forEach(function (p) { if (p.name === '0') p.extra = HABIT_COST; });
    function cost(strokes) {
      if (strokes.length > 1) return costs(list, strokes);
      if (!seen.has(strokes[0])) seen.set(strokes[0], costs(list, strokes));
      return seen.get(strokes[0]);
    }
    return { read: function (strokes, only) { return read(cost, strokes, only); }, cost: function (strokes) { return costs(list, strokes); }, seen: cost };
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
  // The way the finger moved, which the pattern match can't see (it only compares the finished shape).
  function wayCost(p, way) {
    if (p.name === 'o' || p.name === '0') return Math.max(0, ROUND - way.turn) * TURN_COST;
    if (p.name === '<') return p.turn > BENT ? 0 : Math.max(0, way.turn - BENT) * TURN_COST;      // a pike taught as an "a" goes round too
    if (p.name === '3') return way.end > RIGHT ? END_COST : 0;
    if (p.name === '2') return way.end < LEFT ? END_COST : 0;
    return 0;
  }
  function spaced(stroke, n) {                          // the stroke as n points the same distance apart
    var p = stroke.pts, len = [0], i, k = 1, out = [];
    for (i = 1; i < p.length; i++) len.push(len[i - 1] + Math.sqrt(Math.pow(p[i][0] - p[i - 1][0], 2) + Math.pow(p[i][1] - p[i - 1][1], 2)));
    for (i = 0; i < n; i++) {
      var at = len[p.length - 1] * i / (n - 1); while (k < p.length - 1 && len[k] < at) k++;
      var f = (at - len[k - 1]) / (len[k] - len[k - 1] || 1); out.push([p[k - 1][0] + (p[k][0] - p[k - 1][0]) * f, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * f]);
    }
    return out;
  }
  function turning(stroke) {
    var p = spaced(stroke, 14), sum = 0, last = null;
    for (var i = 1; i < p.length; i++) {
      var a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]);
      if (last !== null) sum += Math.atan2(Math.sin(a - last), Math.cos(a - last));
      last = a;
    }
    return Math.abs(sum) * 180 / Math.PI;
  }
  function endsAt(stroke) {                             // 0: the stroke ends at the mark's left edge, 1: at its right
    var x = stroke.pts.map(function (q) { return q[0]; }), lo = Math.min.apply(null, x), hi = Math.max.apply(null, x);
    return (x[x.length - 1] - lo) / (hi - lo || 1);
  }
  function endGap(stroke) { var a = stroke.pts[0], b = stroke.pts[stroke.pts.length - 1]; return Math.sqrt(Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2)) / (size(stroke) || 1); }
  function isMark(stroke) { return stroke.pts.length > 1 && size(stroke) >= MIN_SIZE; }

  // How badly one or two strokes fit each mark: { '-': cost, '0': cost, ... }
  function costs(list, strokes) {
    var set = new Rec.PDollarPointSet('?', toPoints(strokes)), gap = strokes.length === 1 ? endGap(strokes[0]) : null, out = {}, way = gap === null ? null : { turn: turning(strokes[0]), end: endsAt(strokes[0]) };
    list.forEach(function (p) {
      if (strokes.length > 1 && p.strokes !== strokes.length) return;      // two strokes only fit a mark written in two
      var d = Rec.distance(set, p.set) / SPREAD, c = d * d + (p.strokes !== strokes.length ? 1 : 0) + (p.extra || 0);
      if (gap !== null && !p.taught) c += GAP_COST * (p.name === 'o' || p.name === '0' ? Math.max(0, gap - CLOSED) : p.name === '<' ? Math.max(0, OPEN - gap) : p.name === '/' || p.name === '1' ? Math.max(0, LINE - gap) : 0);
      if (way) c += wayCost(p, way);
      if (out[p.name] === undefined || c < out[p.name]) out[p.name] = c;
    });
    return out;
  }

  /* ---------- Reading a skill ----------
     strokes: [{ pts: [[x, y], ...], t0, t1 }] (times in ms). Gives null when they can't be a whole skill yet, else
     { code: '001<', full: '12001<', sure: true / false, next: the second best code, fit: the worst mark's cost }. */
  function read(cost, strokes, only) {                 // only: work out how this code was written, instead of which code it is
    var n = strokes.length;
    if (n < 2 || n > MAX_STROKES) return null;
    var one = strokes.map(function (s) { return cost([s]); }), two = [];
    for (var i = 0; i < n - 1; i++) {
      var gap = strokes[i + 1].t0 - strokes[i].t1;
      two.push(gap > JOIN_MS ? null : cost([strokes[i], strokes[i + 1]]));
    }
    var best = {}, byInk = null;             // byInk: the best reading by the ink alone
    (function walk(at, code, sum, worst, marks, parts) {
      if (at === n) return;
      [1, 2].forEach(function (len) {
        var c = len === 1 ? one[at] : two[at], end = at + len === n;
        if (at + len > n || !c || (end ? marks < 1 : marks >= MAX_MARKS - 1)) return;
        (end ? SHAPES : TWISTS).forEach(function (name) {
          if (c[name] === undefined) return;
          var total = sum + c[name] + (len === 2 ? JOIN_COST : 0), bad = Math.max(worst, c[name]), next = code + (name === '-' ? '0' : name);
          if (only && only.slice(0, next.length) !== next) return;
          var used = parts.concat([{ name: name, strokes: strokes.slice(at, at + len) }]);
          if (!end) { walk(at + len, next, total, bad, marks + 1, used); return; }
          if (only && only !== next) return;
          var ink = total; total += familiar(next);
          if (!byInk || ink < byInk.ink) byInk = { code: next, ink: ink };
          if (!best[next] || total < best[next].total) best[next] = { code: next, total: total, fit: bad, parts: used };
        });
      });
    })(0, '', 0, 0, 0, []);
    var order = Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) { return a.total - b.total; });
    if (!order.length) return null;
    var a = order[0], b = order[1];
    return { code: a.code, full: fullCode(a.code), fit: a.fit, total: a.total, clear: !b || b.total - a.total > UNSURE_GAP, parts: a.parts, next: b ? b.code : null, sure: a.fit < UNSURE_FIT && byInk.code === a.code && (!b || b.total - a.total > UNSURE_GAP) };
  }

  /* Is the skill finished? Asked while the finger is up, with how long that has been (ms) and the judge's own pause setting.
     The pause ALWAYS ends the skill, read or not (owner, Dec 2026): the next skill is already coming.
     A clear pike can only come last, so it can end a little sooner. */
  function finished(reading, quietMs, pauseMs) {
    var pike = reading && reading.sure && reading.fit < CLEAR_FIT && /<$/.test(reading.code);
    return quietMs >= (pike ? Math.min(PIKE_MS, pauseMs) : pauseMs);
  }
  // The code to keep for a skill. Blank when the marks fit no code well. A poor fit is kept (as unsure) when no other code comes close:
  // a rushed circle fits badly, but it fits nothing else at all.
  function codeFor(reading) { return reading && (reading.fit < CLOSE_FIT || reading.clear && reading.fit < BLANK_FIT) ? reading.code : ''; }

  /* The judge's marks as they really write them mid-routine, from routines already written: skills whose code is one of the
     routine's, or that the judge corrected or marked as their own mistake (mine). Newest first, a few of each mark. tries: as saved by js/ddpad.js. */
  function learn(tries, taught) {
    var rd = reader(taught), out = [], n = {};
    (tries || []).slice().reverse().forEach(function (t) {
      t.entries.forEach(function (x) {
        var told = x.code !== x.first || x.mine;                 // the judge said what they wrote
        if (!x.code || !told && !(t.answer && t.answer.indexOf(x.code) >= 0)) return;
        var r = rd.read(x.strokes, x.code);
        if (!r || r.fit > LEARN_FIT) return;
        r.parts.forEach(function (p) {
          var name = p.name, c = rd.cost(p.strokes);
          // matching the answer isn't proof: a slip can be misread as the right code. Skip a mark that looks much more like another.
          if (!told && (SHAPES.indexOf(name) < 0 ? TWISTS : SHAPES).some(function (o) { return c[o] < c[name] - CLEARLY; })) return;
          if ((n[name] = (n[name] || 0) + 1) <= LEARN_EACH) out.push({ name: name, learnt: true, strokes: p.strokes.map(function (s) { return s.pts; }) });
        });
      });
    });
    return out;
  }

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
  // 0 for a skill in the real routines, a touch for the same twists in another shape, more for one nobody does (51<, 014/, a straight triple with twist).
  function familiar(code) {
    if (!often) {
      often = {};
      DD.realPool().forEach(function (r) { (r.els || r).forEach(function (el) { var s = short(el); if (s) often[s] = often[s.slice(0, -1)] = true; }); });
    }
    var twists = code.slice(0, -1);
    return often[code] ? 0 : often[twists] && !(twists.length === 3 && /\/$/.test(code)) ? LIKELY : NEVER;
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

  var FREE_TRIPLES = { female: 2, male: 5 }, TRIPLE_BONUS = 3, TRIPLE = /^12\d{3}/;

  /* ---------- DD ----------
     The DD of each skill as written, in order, and the running total (tenths). A repeat counts 0 (TRA 14.1).
     -> [{ dd: counted, full: its own DD, repeatOf: index of the first one or -1, sum }]. A code that can't be read has dd null and adds nothing.
     athlete: 'female' or 'male', for the bonus: 0.3 for each triple past the 2nd (women) or 5th (men), repeats aside (TRA 17.1.7).
     bonus is what that skill added, and is already in sum. */
  function totals(codes, athlete) {
    var first = {}, sum = 0, triples = 0, free = athlete ? FREE_TRIPLES[athlete] : Infinity;
    return codes.map(function (c, i) {
      var f = fullCode(c), d = f ? Live.readDD(f) : null;
      if (!d) return { dd: null, full: null, repeatOf: -1, bonus: 0, sum: sum };
      var rep = first[d.key] !== undefined ? first[d.key] : -1;
      var bonus = rep < 0 && TRIPLE.test(f) && ++triples > free ? TRIPLE_BONUS : 0;
      if (rep < 0) { first[d.key] = i; sum += d.v + bonus; }
      return { dd: rep < 0 ? d.v : 0, full: d.v, repeatOf: rep, bonus: bonus, sum: sum };
    });
  }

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

  // Shared with js/dd-live-rules.js, so both read alike
  var TUNING = { JOIN_MS: JOIN_MS, JOIN_COST: JOIN_COST, UNSURE_GAP: UNSURE_GAP, UNSURE_FIT: UNSURE_FIT, LEARN_FIT: LEARN_FIT, LEARN_EACH: LEARN_EACH, NEVER: NEVER, LIKELY: LIKELY };
  var API = { TUNING: TUNING, familiar: familiar, size: size, TEACH: TEACH, reader: reader, isMark: isMark, fullCode: fullCode, short: short, same: same, finished: finished, codeFor: codeFor, learn: learn, rejoin: rejoin, joined: joined, totals: totals, lineUp: lineUp, pool: pool, DRAWN: SHAPES_DRAWN };
  if (node) module.exports = API; else root.DDPadRules = API;
})(this);
