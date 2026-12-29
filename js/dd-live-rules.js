/* ==========================================================================
   LIVE DD RULES - reads a judge's handwritten DD codes for any routine: trampoline (every landing), double mini and tumbling.
   Used by the Electronic Judging Interface (js/rtinput-dd.js). No page code: tests/dd-live-run.js checks it.
   Needs js/ddpad-rules.js (the marks and how well ink fits them) and js/dd-rules.js (DD, codes, repeats).

   What the judge writes
     TRP, DMT  feet to feet: the somersault count is left off, --1< is 12001<, -1< is 801<, 1/ is 41/.
               landing on or leaving the back or front: as the code is, 30/ (3/4), 10/ (drop), 50o, 51< (1 1/4), 70< (1 3/4).
               jumps: o < ^. Seat drop, and seat to feet: -- . Half twist jump 01 looks like 0/, so that one is typed on Review.
     TUM       ( round-off, f flic-flac, ^ whipback, then somersaults: --/ 22/ 2. .1 (a dot in front: forward). No pause between elements.

   The same marks can mean two skills: 30/ is a 3/4 or 830/, 51< a 1 1/4 or 851<. What was landed on before, and what comes after,
   decides (resolve): the whole routine is read again after every skill, and the likeliest way through it wins.
   ========================================================================== */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var P = node ? require('./ddpad-rules.js') : root.DDPadRules, D = node ? require('./dd-rules.js') : root.DDRules, T = P.TUNING;

  var SKILLS = { TRA: 10, DMT: 2, TUM: 8 };
  var EXTRA = ['7', '^', '(', 'f'];
  var TEACH = { TRA: P.TEACH, DMT: P.TEACH, TUM: P.TEACH.concat(['(', 'f', '^']) };
  // Costs of reading a code one way rather than another (the scale of js/ddpad-rules.js: a neat mark costs about 0.3)
  var DROP = 0.3, DROP_TWIST = 1.1, JUMP = 0.4, ODD = 1.6, LOST = 2.5;    // from the feet: 30/ or 10/; 31/ or 11/; a jump; not in the tables; doesn't follow the landing before
  var TWICE = 1.5;
  var END_DOWN = 0.7;                    // a routine ends on the feet
  var FREE_TRIPLES = { female: 2, male: 5 }, TRIPLE_BONUS = 3;             // TRA 17.1.7
  var MAX_MARKS = 4, MAX_STROKES = 8, DOT = 9, DOT_MS = 260, BEAM = 60, CROSSBAR = 0.4, JUMP_FIT = 1.5;

  /* ---------- Codes ---------- */
  function parity(tw) { return tw.reduce(function (a, b) { return a + b; }, 0) % 2 ? 'F' : 'B'; }
  function skill(q, tw, shape, from, to) { return { q: q, tw: tw, dir: q >= 4 && from === 'feet' && to === 'feet' ? parity(tw) : 'N', shape: shape, from: from, to: to }; }
  function show(el) { return el.q ? el.q + el.tw.join('') + el.shape : el.name; }
  var known = null;                      // quarter-somersault codes in the tables, by where they start: known.feet['30/'], known.down['51<']
  function table() {
    if (known) return known;
    known = { feet: {}, down: {} };
    D.library('TRA').forEach(function (el) { if (el.q % 4) known[el.from === 'feet' ? 'feet' : 'down'][D.code('TRA', el).split(' ')[0]] = true; });
    return known;
  }
  var dmt = null;
  function common(disc, short) {         // 0: real routines have it, LIKELY: something close, NEVER: nobody does it
    var f = P.familiar(short);
    if (disc !== 'DMT' || !f) return f;
    if (!dmt) { dmt = {}; D.REAL_DMT.join(' ').split(' ').forEach(function (c) { dmt[c] = 0; }); D.library('DMT').forEach(function (el) { var s = P.short(el); if (s && dmt[s] === undefined) dmt[s] = T.LIKELY; }); }
    return dmt[short] === undefined ? f : dmt[short];
  }

  /* Every way to take a code when the last landing was `at` ('feet', 'down' = back or front, 'seat').
     typed: typed on Review, so 41/ is the single it says; written by hand it is the shorthand for 841/. -> [{ el, cost }] */
  function ways(disc, text, at, typed) {
    var m = D.normCode(text).match(/^(.*?)(?:\(([a-z]*)\))?$/), t = m[1], note = m[2] || '', out = [];
    function add(el, cost) {
      if (note && note !== el.to && !(el.to === 'down' && /^(back|front)$/.test(note)) && !(note === 'swivel' && el.from === 'seat' && el.to === 'seat')) return;
      out.push({ el: el, cost: cost });
    }
    if (/^[o<^]$/.test(t)) { var j = skill(0, [0], t, 'feet', 'feet'); j.name = t; add(j, at === 'feet' ? 0 : LOST); return out; }
    if (/^0[0-4]$/.test(t)) {
      var tw = +t.charAt(1), seat = function (from, to, cost) { var s = skill(0, [tw], '/', from, to); s.name = t; add(s, cost); };
      if (at === 'seat') { seat('seat', 'feet', 0); if (tw === 1) seat('seat', 'seat', 0.6); return out; }
      if (tw < 2) seat('feet', 'seat', (tw ? 0.3 : 0) + (at === 'down' ? LOST : 0));
      if (tw) seat('feet', 'feet', 0.2 + (at === 'down' ? LOST : 0));
      return out;
    }
    var c = t.match(/^(\d+)([o<\/]?)$/); if (!c) return out;
    var digits = c[1], shape = c[2] || (/^(8|12|16)/.test(digits) ? 'o' : '/'), n = digits.length, off = at === 'feet' ? 0 : LOST;
    var single = typed && /^4/.test(digits) && (n === 2 || digits === '410'), whole = /^8\d\d$|^12\d{3}$|^16\d{4}$/.test(digits);
    if (n <= 3 && !single && !whole && (c[2] || n > 1)) add(skill(4 * n, digits.split('').map(Number), shape, 'feet', 'feet'), off + common(disc, digits + shape));
    if (single) add(skill(4, [+digits.slice(1)], shape, 'feet', 'feet'), off);
    if (whole) { var q = +digits.slice(0, digits.charAt(0) === '8' ? 1 : 2); add(skill(q, digits.slice(String(q).length).split('').map(Number), shape, 'feet', 'feet'), off); }
    if (n >= 2 && n <= 3 && /^[12357]/.test(digits) && (n === 2 || digits.charAt(0) === '7')) {
      var a = +digits.charAt(0), rest = digits.slice(1).split('').map(Number), code = a + (rest.join('') === '00' ? '0' : rest.join('')) + shape, k = table();
      var up = a % 2 === 1, twist = rest.some(function (x) { return x; });
      if (rest.join('') === '00') rest = [0];
      if (at === 'down') add(skill(a, rest, shape, 'down', up ? 'feet' : 'down'), k.down[code] ? 0 : a === 7 ? ODD : 0.4);
      else if (a !== 5 && a !== 2) add(skill(a, rest, shape, 'feet', 'down'), (k.feet[code] ? twist ? DROP_TWIST : DROP : ODD + (twist ? 1 : 0)) + off);
    }
    return out;
  }

  /* The routine as skills. entries: [{ code, typed }] in order; a blank code can be anything. -> [{ el, at }] (el null when blank or unreadable) */
  function resolve(disc, entries) {
    var spots = ['feet', 'down', 'seat'], now = { feet: { cost: 0, path: [] } };
    entries.forEach(function (e) {
      var next = {};
      function go(to, cost, path) { if (!next[to] || cost < next[to].cost - 1e-9) next[to] = { cost: cost, path: path }; }
      var any = false;
      spots.forEach(function (at) {
        if (!now[at] || !e.code) return;
        ways(disc, e.code, at, e.typed).forEach(function (w) { any = true; go(w.el.to, now[at].cost + w.cost + (twice(now[at].path[now[at].path.length - 1], w.el) ? TWICE : 0), now[at].path.concat([w.el])); });
      });
      if (!any) spots.forEach(function (at) { if (now[at]) spots.forEach(function (to) { go(to, now[at].cost + (to === 'feet' ? 0 : 1), now[at].path.concat([null])); }); });
      now = next;
    });
    var best = null;
    spots.forEach(function (at) { if (now[at]) { var c = now[at].cost + (at === 'feet' ? 0 : END_DOWN); if (!best || c < best.cost) best = { cost: c, path: now[at].path, at: at }; } });
    return best;
  }
  // The same somersault twice in a row is never a routine: 11/ 11/ is a half twist to the front, then a half twist up again
  function twice(a, b) { return a && a.q > 4 && b.q > 4 && show(a) === show(b) && a.from === 'feet' && a.to === 'feet' && b.from === 'feet'; }
  // Where the athlete has landed after these skills
  function landed(disc, entries) { var r = disc === 'TUM' ? null : resolveOpen(disc, entries); return r ? r : 'feet'; }
  function resolveOpen(disc, entries) {
    // mid-routine, a drop is as likely as not to have just happened: don't count ending on the back against it
    var r = resolve(disc, entries.concat([{ code: '' }])), last = r.path.length > 1 ? r.path[r.path.length - 2] : null;
    var alone = entries.length ? resolve(disc, entries) : null, el = alone && alone.path[alone.path.length - 1];
    return el ? el.to : last ? last.to : 'feet';
  }

  /* ---------- Totals ----------
     entries: [{ code, typed, notRepeat }]. athlete: 'female' / 'male' for the bonus (TRP: extra triples; TUM: extra big elements).
     -> { rows: [{ full: the whole code, own: its DD, dd: what counts, repeatOf: index or -1, bonus, sum }], total, bonus, missing: codes blank or not read } (tenths) */
  function totals(disc, entries, athlete) {
    var rows, sum = 0, missing = 0, bonus = 0;
    if (disc === 'TUM') {
      var els = entries.map(function (e) { return tumbling(e.code); }), good = els.filter(Boolean), at = [];
      els.forEach(function (el, i) { if (el) at.push(i); });
      var s = D.scoreTUM ? D.scoreTUM(good, { athlete: athlete }) : D.score('TUM', good, { athlete: athlete }), g = 0;
      rows = els.map(function (el, i) {
        if (!el) { missing++; return { full: entries[i].code, own: null, dd: null, repeatOf: -1, bonus: 0, sum: sum }; }
        var r = s.rows[g++]; sum += r.dd;
        return { full: r.code, own: r.full, dd: r.dd, repeatOf: r.repeatOf ? at[r.repeatOf - 1] : -1, bonus: 0, sum: sum };
      });
      bonus = s.bonus;
    } else {
      var path = resolve(disc, entries).path, first = {}, big = 0;
      rows = path.map(function (el, i) {
        if (!el) { missing++; return { full: entries[i].code, own: null, dd: null, repeatOf: -1, bonus: 0, sum: sum }; }
        var k = D.repKey(el), v = D.dd(disc, el), rep = first[k] !== undefined && !entries[i].notRepeat ? first[k] : -1, b = 0;
        if (first[k] === undefined) first[k] = i;
        if (rep < 0) { if (disc === 'TRA' && el.q >= 12 && athlete && ++big > FREE_TRIPLES[athlete]) b = TRIPLE_BONUS; sum += v + b; bonus += b; }
        return { full: show(el), own: v, dd: rep < 0 ? v : 0, repeatOf: rep, bonus: b, sum: sum };
      });
    }
    return { rows: rows, bonus: bonus, total: sum + (disc === 'TUM' ? bonus : 0), missing: missing };
  }
  // A tumbling element from its code. 822/ and 12000o, written out like trampoline codes, are understood too.
  function tumbling(text) {
    var t = String(text || '').replace(/\s+/g, ''); if (!t) return null;
    if (/^ro$/i.test(t)) t = '(';
    t = t.replace(/^(\.?)(?:8([\d-]{2})|12([\d-]{3}))(?=[o<\/]?$)/i, function (a, dot, two, three) { return dot + (two || three); });
    var el = D.parseTUM(t);
    return el && (el.sp || el.tw.length <= 4) ? el : null;
  }

  /* ---------- Reading ink ----------
     reader(marks) -> { skill(strokes, disc, at, only), pass(strokes, only) } . strokes: [{ pts, t0, t1 }] */
  function reader(marks) {
    var rd = P.reader(marks, EXTRA), pairs = new Map();
    function pair(a, b) {
      if (b.t0 - a.t1 > T.JOIN_MS) return null;
      var c = pairs.get(a); if (!c || c.b !== b) { c = { b: b, cost: rd.cost([a, b]) }; pairs.set(a, c); }
      return c.cost;
    }
    return {
      skill: function (strokes, disc, at, only) { return readSkill(rd.seen, pair, strokes, disc, at || 'feet', only); },
      pass: function (strokes, only) { return readPass(rd.seen, pair, strokes, only); },
      cost: rd.cost
    };
  }
  function pick(order, byInk) {
    var a = order[0], b = order[1], clear = !b || b.total - a.total > T.UNSURE_GAP;
    return { code: a.code, fit: a.fit, total: a.total, clear: clear, parts: a.parts, next: b ? b.code : null, sure: clear && a.fit < T.UNSURE_FIT && byInk === a.code };
  }

  // One trampoline or double mini skill
  function readSkill(one, pair, strokes, disc, at, only) {
    var n = strokes.length, best = {}, ink = null;
    if (!n || n > MAX_STROKES) return null;
    var twists = ['-', '0', '1', '2', '3', '4', '5'];
    function done(code, name, total, bad, parts, c) {
      if (only && only !== code) return;
      // one mark alone is a jump only if it's written clearly and isn't more like a digit: half a skill isn't a jump
      if (code.length === 1 && (bad > JUMP_FIT || c && ['1', '2', '3', '4', '5'].some(function (d) { return c[d] < c[name]; }))) return;
      if (!ink || total < ink.total) ink = { code: code, total: total };
      var w = ways(disc, code, at, false), extra = w.length ? Math.min.apply(null, w.map(function (x) { return x.cost; })) : T.NEVER + 1;
      total += extra + (/^[o<^]$/.test(code) ? JUMP : 0);
      if (!best[code] || total < best[code].total) best[code] = { code: code, total: total, fit: bad, parts: parts };
    }
    (function walk(i, code, sum, worst, parts) {
      [1, 2].forEach(function (len) {
        if (i + len > n) return;
        var c = len === 1 ? one([strokes[i]]) : pair(strokes[i], strokes[i + 1]), end = i + len === n, k = parts.length; if (!c) return;
        function step(name, as, last) {
          if (c[name] === undefined) return;
          var next = code + as, total = sum + c[name] + (len === 2 ? T.JOIN_COST : 0), bad = Math.max(worst, c[name]), used = parts.concat([{ name: name, strokes: strokes.slice(i, i + len) }]);
          if (only && only.slice(0, next.length) !== next) return;
          if (last) done(next, name, total, bad, used, c); else walk(i + len, next, total, bad, used);
        }
        if (end) {
          ['o', '<'].concat(k ? ['/'] : ['^']).forEach(function (s) { step(s, s, true); });
          if (k === 1 && code === '0') { step('-', '0', true); step('2', '2', true); }        // seat drop --, full twist jump -2
        } else if (k < MAX_MARKS - 1) {
          twists.forEach(function (t) { step(t, t === '-' ? '0' : t, false); });
          if (!k) step('7', '7', false);
        }
      });
    })(0, '', 0, 0, []);
    var order = Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) { return a.total - b.total; });
    return order.length ? pick(order, ink.code) : null;
  }

  /* A whole tumbling pass, however far it has got. -> { elements: [{ code, strokes, fit, sure, parts }], open: strokes of an element not finished yet } */
  var tum = null;
  function tumCost(code) {
    if (!tum) { tum = {}; D.library('TUM').forEach(function (el) { tum[plainTum(D.code('TUM', el))] = 0.2; }); D.REAL_TUM.join(' ').split(' ').forEach(function (c) { tum[plainTum(c)] = 0; }); }
    var c = plainTum(code); if (tum[c] !== undefined) return tum[c];
    return tum[c.replace(/^(\d)\/$/, '$1.')] !== undefined ? 0.2 : 1.4;       // 2/ is the full 2.
  }
  function plainTum(c) { return c.replace(/-/g, '0'); }
  function isDot(s) { return P.size(s) < DOT && s.t1 - s.t0 < DOT_MS; }
  function readPass(one, pair, strokes, only) {
    var n = strokes.length, at = [], i;
    for (i = 0; i <= n; i++) at.push([]);
    at[0].push({ cost: 0, els: [], cur: '', parts: [], fit: 0, from: 0, text: '' });
    function put(j, h) { if (!only || only.slice(0, h.text.length) === h.text) at[j].push(h); }
    function close(h, j, code, cost, parts, fit) {
      var k = h.els.length, first = !k, extra = 0;
      if (code === '(') extra = first ? 0 : 3; else if (first && !/^\./.test(code)) extra = 1.5;
      if (/^[(f^]$/.test(code) === false) extra += tumCost(code);
      if (k >= SKILLS.TUM) extra += 1.5;
      put(j, { cost: cost + extra, els: h.els.concat([{ code: code, strokes: strokes.slice(h.from, j), fit: fit, cost: cost + extra - (h.base || 0), parts: parts }]), cur: '', parts: [], fit: 0, from: j, base: cost + extra, text: h.text + code.slice(h.cur.length) });
    }
    for (i = 0; i < n; i++) {
      at[i].sort(function (a, b) { return a.cost - b.cost; });
      var kept = {}; at[i] = at[i].filter(function (h) { var key = h.cur + '|' + h.els.length + '|' + h.els.map(function (e) { return e.code; }).join(' '); if (kept[key]) return false; kept[key] = 1; return true; }).slice(0, BEAM);
      at[i].forEach(function (h) {
        var dot = isDot(strokes[i]);
        [1, 2].forEach(function (len) {
          if (i + len > n) return;
          if (dot) {
            if (len === 2) return;
            var p = h.parts.concat([{ name: '.', strokes: [strokes[i]] }]);
            if (!h.cur) put(i + 1, { cost: h.cost, els: h.els, cur: '.', parts: p, fit: h.fit, from: h.from, base: h.base, text: h.text + '.' });
            else if (/^[1-5]$/.test(h.cur)) close(h, i + 1, h.cur + '.', h.cost, p, h.fit);
            else put(i + 1, { cost: h.cost + 1, els: h.els, cur: h.cur, parts: h.parts, fit: h.fit, from: h.from, base: h.base, text: h.text });     // a speck: ignored
            return;
          }
          var c = len === 1 ? one([strokes[i]]) : pair(strokes[i], strokes[i + 1]); if (!c) return;
          var join = len === 2 ? T.JOIN_COST : 0, digits = h.cur.replace('.', '');
          function mark(name) { return h.parts.concat([{ name: name, strokes: strokes.slice(i, i + len) }]); }
          // an f in two strokes needs its crossbar: two quick whips aren't one
          function add(name) { return h.cost + c[name] + (name === 'f' && len === 2 ? CROSSBAR * Math.min(one([strokes[i]])['-'], one([strokes[i + 1]])['-']) : join); }
          function bad(name) { return Math.max(h.fit, c[name]); }
          if (!h.cur) ['(', 'f', '^'].forEach(function (s) { if (c[s] !== undefined) close(h, i + len, s, add(s), mark(s), bad(s)); });
          if (digits.length < 3) ['-', '0', '1', '2', '3', '4', '5'].forEach(function (t) {
            if (c[t] === undefined) return;
            var d = t === '-' ? '0' : t;
            put(i + len, { cost: add(t), els: h.els, cur: h.cur + d, parts: mark(t), fit: bad(t), from: h.from, base: h.base, text: h.text + d });
            if (h.cur === '.' && /[135]/.test(t)) close(h, i + len, '.' + d, add(t), mark(t), bad(t));       // barani .1 needs no shape
          });
          if (digits) ['o', '<', '/'].forEach(function (s) { if (c[s] !== undefined) close(h, i + len, h.cur + s, add(s), mark(s), bad(s)); });
        });
      });
    }
    var best = null;
    at[n].forEach(function (h) {
      var last = h.els[h.els.length - 1], c = h.cost + (h.cur ? 1.2 : last && /^[(f^]$/.test(last.code) ? 0.3 : 0);
      if (only && (h.cur || h.text !== only)) return;
      if (!best || c < best.cost) best = { cost: c, h: h };
    });
    if (!best) return { elements: [], open: strokes.slice() };
    return { elements: best.h.els.map(function (e) { return { code: e.code, strokes: e.strokes, fit: e.fit, sure: e.fit < 1.6, parts: e.parts }; }), open: strokes.slice(best.h.from) };
  }

  /* Is what the judge wrote this skill? For practice, where the answer is known. e: { code, typed }. */
  function fits(disc, el, e) {
    if (!e || !e.code) return false;
    if (disc === 'TUM') { var t = tumbling(e.code); return D.codeMatches('TUM', el, e.code) || !!t && D.codeMatches('TUM', el, D.code('TUM', t)); }
    if (e.typed && D.codeMatches(disc, el, e.code)) return true;
    if (!e.typed && e.code === '0/' && el.q === 0 && el.tw[0] === 1) return true;               // by hand a half twist jump, 01, is the same two strokes
    function spot(x) { return x === 'front' || x === 'back' ? 'down' : x; }
    return ways(disc, e.code, spot(el.from), e.typed).some(function (w) { return spot(w.el.to) === spot(el.to) && D.codeMatches(disc, el, show(w.el)); });
  }

  /* The marks in some ink, once the judge says what it was (Misread): examples of their own writing to read by next time. */
  // careful: nobody has said so, it only matches the answer. A slip can be misread as the right code, so skip a mark that looks much more like another.
  function marksOf(rd, strokes, disc, code, careful) {
    var parts;
    if (disc === 'TUM') { var el = rd.pass(strokes, plainTum(code).replace(/^F$/, 'f')).elements; parts = el.length === 1 && el[0].fit < T.LEARN_FIT ? el[0].parts : null; }
    else { var r = rd.skill(strokes, disc, 'feet', asWritten(code)) || rd.skill(strokes, disc, 'down', D.normCode(code)); parts = r && r.fit < T.LEARN_FIT ? r.parts : null; }
    return (parts || []).filter(function (p) {
      if (p.name === '.' || !careful) return p.name !== '.';
      var c = rd.cost(p.strokes), kin = 'o</'.indexOf(p.name) >= 0 ? ['o', '<', '/'] : ['-', '0', '1', '2', '3', '4', '5'];
      return !kin.some(function (k) { return c[k] < c[p.name] - T.CLEARLY; });
    }).map(function (p) { return { name: p.name, learnt: true, strokes: p.strokes.map(function (s) { return s.pts; }) }; });
  }
  // 12001< -> 001<, 801< -> 01<, 41/ -> 1/; other codes are written in full
  function asWritten(code) {
    var t = D.normCode(code).replace(/\(.*$/, '');
    return t.replace(/^(?:12(?=\d{3}[o<\/]?$)|8(?=\d\d[o<\/]?$)|4(?=\d[o<\/]?$))/, '');
  }
  // Newest first, a few of each mark. The ones the judge told Judgle about (told) have their own places, so everyday ones don't push them out.
  function keepMarks(old, add) {
    var n = {};
    return add.concat(old || []).filter(function (m) { var k = m.name + (m.told ? '!' : ''); return (n[k] = (n[k] || 0) + 1) <= T.LEARN_EACH; });
  }

  /* More skills than the routine can have: a pause split one. Joins the pair that reads best together. entries: [{ strokes, code, ... }] */
  function rejoin(rd, disc, entries) {
    var list = entries.slice();
    while (list.length > SKILLS[disc]) {
      var best = null;
      for (var i = 0; i < list.length - 1; i++) {
        if (list[i].typed || list[i + 1].typed) continue;
        var s = list[i].strokes.concat(list[i + 1].strokes), r = rd.skill(s, disc, landed(disc, list.slice(0, i)));
        if (!r || r.fit >= T.UNSURE_FIT) continue;
        // a fragment is more likely to be half a skill than two whole ones are to be one
        var cost = r.total + (list[i + 1].strokes[0].t0 - list[i].strokes[list[i].strokes.length - 1].t1) / 1000 + (whole(list[i]) && whole(list[i + 1]) ? 1.5 : 0);
        if (!best || cost < best.cost) best = { at: i, cost: cost, r: r, s: s };
      }
      if (!best) break;
      list.splice(best.at, 2, entry(best.r, best.s));
    }
    return list;
  }
  function whole(e) { return e.code.length > 1; }
  function entry(r, strokes) { var c = P.codeFor(r); return { code: c, first: c, sure: !!r && r.sure, strokes: strokes }; }

  var API = { SKILLS: SKILLS, TEACH: TEACH, reader: reader, ways: ways, resolve: resolve, landed: landed, totals: totals, tumbling: tumbling, fits: fits, marksOf: marksOf, keepMarks: keepMarks,
    asWritten: asWritten, rejoin: rejoin, entry: entry, isDot: isDot };
  if (node) module.exports = API; else root.DDLive = API;
})(this);
