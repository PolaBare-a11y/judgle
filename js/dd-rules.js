/* ==========================================================================
   DIFFICULTY TRAINER RULES (dd.html)
   Difficulty (DD), DD code notation, repetition and routine generation for
   Trampoline (TRA) and Double Mini-Trampoline (DMT).
   Source: WGYM Trampoline Gymnastics Code of Points 2025-2028
     TRA: Part I §14 (repetition), §17.1 (difficulty), Part II B and C (principles, examples)
     DMT: Part I DMT §3.2 (exercise), §13 (repetition), §16.1 (difficulty), Part II I (examples)
   All maths is done in tenths (integers) so totals never drift (0.1 + 0.2 problems).
   Classic script: in a browser it sets window.DDRules; in node it is module.exports.
   Tests: node tests/dd-run.js
   ========================================================================== */
(function (root) {
  'use strict';

  /* ---------- An element ----------
     { q: quarter somersaults, tw: [half twists in each somersault phase], dir: 'F'|'B',
       shape: 'o'|'<'|'/', from: 'feet'|'back'|'front', to: 'feet'|'back'|'front' }
     Twist phases: one digit below 630° (q < 7), two for a twisting 1 3/4 (q 7), otherwise one per completed somersault. */

  function phases(q) { return q === 7 ? 2 : q < 8 ? 1 : Math.floor(q / 4); }   // §14.5.4: 630° has two phases
  function halfTwists(el) { return el.tw.reduce(function (a, b) { return a + b; }, 0); }

  /* ---------- TRA difficulty (§17.1, Part II B) ---------- */
  var TRA_SOMI = { 1: 5, 2: 10, 3: 16, 4: 22 };      // completed single/double/triple/quadruple, tenths
  function ddTRA(el) {
    var q = el.q, n = Math.floor(q / 4), T = halfTwists(el), d = 0;
    if (q === 0 && T === 0) return 1;                 // §17.1.2 jumps and seat drop: 0.1
    d += n ? TRA_SOMI[n] + (q - 4 * n) : q;           // 0.1 per quarter; completed somersaults by table
    d += T;                                           // 0.1 per half twist
    var shaped = el.shape === '<' || el.shape === '/';
    if (shaped && q >= 4 && q <= 7 && T === 0) d += 1;           // §17.1.4
    if (shaped && q >= 8) d += n;                                 // §17.1.5: 0.1 per somersault
    if (el.dir === 'B') d += q >= 16 ? 3 : q >= 12 ? 2 : q >= 8 ? 1 : 0;   // §17.1.6.1
    if (n === 2 && T > 4) d += (T - 4);               // §17.1.6.2: beyond 720° of twist, 0.1 per half
    if (n === 3 && T > 2) d += (T - 2) * 2;           // §17.1.6.3: beyond 360° of twist, 0.2 per half
    if (n === 4) d += T * 2;                          // §17.1.6.4: 0.2 per half
    return d;
  }

  /* ---------- DMT difficulty (§16.1) ---------- */
  function dmtSingleTwist(T) {                        // §16.1.3 and §16.1.5.2, tenths
    var d = 0;
    for (var i = 1; i <= T; i++) d += i <= 2 ? 2 : i <= 4 ? 3 : i <= 6 ? 4 : i <= 8 ? 5 : 6;
    return d;
  }
  var DMT_PIKE = { 2: 4, 3: 8, 4: 16 }, DMT_STRAIGHT = { 2: 8, 3: 16 };
  function ddDMT(el) {
    var n = Math.floor(el.q / 4), T = halfTwists(el);
    if (el.q % 4) return 0;                           // §16.1.1 only elements ending on the feet
    if (n === 0) return T ? T * 2 : 1;                // shaped jumps 0.1; twist jumps 0.2 per half
    if (n === 1) {
      var d = 5 + dmtSingleTwist(T);
      if (T === 0 && (el.shape === '<' || el.shape === '/')) d += 1;   // §16.1.5.1
      return d;
    }
    var v = (5 * n + 2 * T) * n;                      // §16.1.7.3-5: doubled, tripled, quadrupled
    if (el.shape === '<') v += DMT_PIKE[n] || 0;
    if (el.shape === '/') v += DMT_STRAIGHT[n] || 0;
    return v;
  }

  function dd(disc, el) { return disc === 'TUM' ? ddTUM(el) : disc === 'DMT' ? ddDMT(el) : ddTRA(el); }

  /* ---------- Shapes that count as different elements (TRA §14.5) ----------
     3 = tuck, pike and straight are three different elements; 1 = one element whatever the shape. */
  function positionsPossible(el) {
    if (el.q === 0) return 3;                         // tuck, pike and straddle jumps are different elements
    if (el.q >= 8) return 3;                          // multiple somersaults: one claimed shape each
    var T = halfTwists(el);
    if (T <= 1) return el.q >= 3 ? 3 : 1;             // §14.5.1 twist 0-180°: needs 270° somersault
    return el.q > 5 ? 3 : 1;                          // §14.5.2 twist 360°+: needs more than 450°
  }

  /* Straight twisting doubles: Judgle shows one code for each amount of twist, because without a shape
     there is no pause to show where the twist was (§14.5.4). One twist is the exception (owner, Dec 2026):
     820/ and 802/ are different skills, as the pause is clear; 811/ is given 802/. From two
     twists up the twist is shared, any odd half in the 2nd: 831/ and 804/ are 822/, 841/ is 823/,
     824/ is 833/. Tucked and piked twisters pause in the shape, so their twist placement counts.
     1 1/2 twists (803/, 812/) is 821/. */
  function oneCodeTwister(el) { var T = halfTwists(el); return el.q === 8 && el.shape === '/' && T >= 2; }
  function officialTw(el) {
    if (!oneCodeTwister(el)) return el.tw;
    var T = halfTwists(el);
    if (T === 2) return el.tw[0] === 2 ? [2, 0] : [0, 2];   // 820/, or 802/ (811/ is the same skill)
    if (T % 2) return [2, T - 2];  // forward: full in, the rest out: 821/, 823/, 825/ (803/, 812/ are 821/)
    return [Math.floor(T / 2), Math.ceil(T / 2)];
  }

  /* ---------- DD code notation ---------- */
  function code(disc, el) {
    if (disc === 'TUM') return codeTUM(el);
    var T = halfTwists(el);
    if (el.q === 0) {
      // Seat skills: 00 (seat) seat drop, 00 (feet) back to feet, 01 (seat) 1/2 twist to seat,
      // 01 (feet) seat 1/2 twist to feet, 01 (swivel) swivel hips.
      if (el.from === 'seat' || el.to === 'seat') return '0' + T + ' (' + (el.from === 'seat' && el.to === 'seat' ? 'swivel' : el.to) + ')';
      return T ? '0' + T : el.shape;                  // twist jumps 01, 02; shape jumps o < ^
    }
    // Drops that start on the front or back (back drop to feet, cradle...) say where they land.
    var note = el.q < 3 && el.from !== 'feet' ? ' (' + el.to + ')' : '';
    if (note) return el.q + el.tw.join('') + el.shape + note;
    if (disc === 'DMT') {
      var shp = el.q === 4 && T >= 2 ? '' : el.shape;   // DMT tables leave twisting singles blank
      return el.q + officialTw(el).join('') + shp;     // 0 for no twist, as in the 2025 tables (801o)
    }
    return el.q + officialTw(el).join('') + el.shape;   // TRA tables always show the shape (10o, 42/)
  }

  // Compare a typed code with the answer. Spaces, case and dashes vs 0 do not matter.
  // Where the shape does not make a different element (positionsPossible 1) the shape may be left off.
  function normCode(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, '').replace(/[–—−\-]/g, '0')
      .replace(/>/g, '<').replace(/\\/g, '/');
  }
  function splitNote(c) { var m = c.match(/^(.*?)(\([a-z]*\))?$/); return [m[1], m[2] || '']; }
  function codeMatches(disc, el, typed) {
    if (disc === 'TUM') return codeMatchesTUM(el, typed);
    var tt = splitNote(normCode(typed)), cc = splitNote(normCode(code(disc, el)));
    var t = tt[0], c = cc[0];
    if (!t) return false;
    if (tt[1] && tt[1] !== cc[1]) return false;      // a landing note, if given, must be right
    if (t === c) return true;
    if (el.q === 0 && (t === '0' + c || t === '00' + c)) return true;
    if (oneCodeTwister(el)) {
      var p = parseCode(typed);
      if (p && p.q === 8 && p.shape === '/' && p.tw[0] + p.tw[1] === halfTwists(el) &&
        officialTw(p).join() === officialTw(el).join()) return true;
    }
    var bare = c.replace(/[o<\/]$/, '');
    if (el.shape === 'o' && t === bare) return true;   // Part II J: no shape written means tuck (801 is 801o)
    if (positionsPossible(el) === 1 && (t === bare || t === bare + 'o' || t === bare + '<' || t === bare + '/')) return true;
    return false;
  }

  // Elements are the same (a repetition) when somersault, twist and phase match, and the shape matches
  // where the shape makes a different element. Direction is part of the element.
  function repKey(el) {
    return [el.q, officialTw(el).join('.'), el.dir, positionsPossible(el) === 3 ? el.shape : '*', el.from, el.to].join('|');
  }


  /* ---------- Tumbling (TUM CoP 2025-2028, Part I §13, §16.1; Part II D-H, K) ----------
     Elements: special elements { sp: '(' round-off, 'F' flic-flac, 'H' front handspring, '^' whipback } and
     somersaults { q: 4 x somersaults, tw: half twists in each somersault, shape, dir }. Symbols (Part II K):
     '0' (or '-') a somersault without twist, a digit the half twists in that somersault, '.' a forward element
     (front: .0o, .1 barani, .2; back twisting singles: 1. 2. 3.), shape o < / (Y split legs, valued as /). */
  function T_(sp) { return { sp: sp, q: 4, tw: [0], dir: sp === 'H' ? 'F' : 'B', shape: '', from: 'feet', to: 'feet' }; }
  /* Floor skills in the ALP Level 1-3 passes: no DD code and no difficulty value (ALP, Degree of Difficulty Table - Tumbling).
     yes: what a judge can type for them, once spaces, dashes and "1/2" are tidied (normGround). Drawn by js/dd-ground.js. */
  var GROUND = {
    FR: { name: 'Forward roll', yes: /^(fr|fwdroll|f(or)?wardroll|froll)$/ },
    HR: { name: 'Handstand forward roll', yes: /^(kickto)?(hs|handstand)((to)?(fr|f(or)?wardroll|fwdroll|roll))?$|^hr$/ },
    BR: { name: 'Backward roll', yes: /^(br|backwardsroll|backwardroll|backroll|bwdroll)$/ },
    CW: { name: 'Cartwheel', yes: /^(cw|cart|cartwheel)$/ },
    JS: { name: 'Straight jump', yes: /^(sj|js|straight|straightjump|jump)$/ },
    JT: { name: 'Jump half turn', yes: /^(jump)?half((turn|twist)(jump)?|jump)?$|^(jt|ht)$/ },
    JO: { name: 'Jump half turn step out', yes: /^(jump)?half((turn|twist)(jump)?|jump)?(stepout)?$|^(jo|hso|ht|hto)$/ }
  };
  var SAY_SP = { '(': /^(ro|roundoff)$/, F: /^(flic|flick|flip|flicflac|flickflack|backhandspring|bhs)$/ };
  function normGround(s) { return String(s || '').toLowerCase().replace(/1\/2|½/g, 'half').replace(/[^a-z]/g, ''); }
  // [pass 1, pass 2] for each level (GA TRP ALP 2025, Version 1, pages 36-37)
  var ALP_TUM = { 1: ['FR FR JT BR JS', 'HR JT BR JO CW'], 2: ['HR CW CW ( JS', 'CW CW CW ( JS'], 3: ['( JO CW ( JS', '( JO ( F JS'] };
  function G_(g) { return { g: g, q: 0, tw: [0], dir: 'N', shape: '', from: 'feet', to: 'feet' }; }
  function alpPass(level, pass) { return ALP_TUM[level][pass - 1].split(' ').map(function (c) { return GROUND[c] ? G_(c) : T_(c); }); }
  function ddTUM(el) {
    if (el.g) return 0;
    if (el.sp) return el.sp === '^' ? 2 : 1;                                  // §16.1.2-3
    var n = Math.floor(el.q / 4), T = halfTwists(el), front = el.dir === 'F', d, i;
    var shape = el.shape === 'Y' ? '/' : el.shape;
    if (n === 1) {                                                           // §16.1.4, §16.1.5.1
      d = 5 + (front ? 1 : 0) + (!T && (shape === '<' || shape === '/') ? 1 : 0);
      for (i = 1; i <= T; i++) d += i <= 4 ? 2 : i <= 6 ? 3 : 4;
      return d;
    }
    d = 5 * n + (front ? n : 0);                                             // each somersault 0.5, front +0.1 each
    for (i = 1; i <= T; i++) d += n === 2 ? (i <= 2 ? 1 : i <= 4 ? 2 : i <= 6 ? 3 : 4) : (i <= 2 ? 3 : 4);   // §16.1.5.2-3
    if (shape === '<') d += n === 2 ? 1 : n === 3 ? 2 : 3;                    // §16.1.6.1
    if (shape === '/') d += n === 2 ? 2 : 4;                                 // §16.1.6.2
    return d * n;                                                            // §16.1.6.3-6: doubled, tripled...
  }
  // Shown with 0 for a somersault without twist (2025 tables). tumKey is the same code with '-', used for comparing.
  function codeTUM(el) { return el.g ? tumKey(el) : tumKey(el).replace(/-/g, '0'); }
  function tumKey(el) {
    if (el.g) return GROUND[el.g].name;
    if (el.sp) return el.sp;
    var n = Math.floor(el.q / 4), T = halfTwists(el), f = el.dir === 'F' ? '.' : '';
    if (n === 1 && T) return el.dir === 'F' ? '.' + T : T + '.';
    var tw = n === 2 && T === 2 ? officialTw(el) : el.tw;                    // 11/ is given 02/; 20/ and 02/ differ
    return f + tw.map(function (t) { return t ? String(t) : '-'; }).join('') + el.shape;
  }
  function normTUM(s) {
    return String(s || '').replace(/\s+/g, '').replace(/[–—−]/g, '-').replace(/0/g, '-').replace(/>/g, '<').replace(/\\/g, '/')
      .replace(/^[fh]$/, function (c) { return c.toUpperCase(); }).replace(/O$/, 'o').replace(/y$/, 'Y');
  }
  function codeMatchesTUM(el, typed) {
    if (el.g) return GROUND[el.g].yes.test(normGround(typed));
    if (SAY_SP[el.sp] && SAY_SP[el.sp].test(normGround(typed))) return true;
    var t = normTUM(typed), c = tumKey(el);
    if (!t) return false;
    if (t === c) return true;
    if (c === '-2/' && t === '11/' || c === '.-2/' && t === '.11/') return true;
    if (el.sp) return el.sp === 'F' && t === 'f' || el.sp === 'H' && t === 'h';
    var n = Math.floor(el.q / 4), T = halfTwists(el);
    if (n === 1 && T) {                                   // twisting singles: shape optional; back may drop the dot
      var b = t.replace(/[o<\/]$/, '');
      return b === c || (el.dir === 'B' && b === String(T));
    }
    if (el.shape === 'o' && t + 'o' === c) return true;   // tuck may be left off
    return false;
  }
  // §13.1: round-offs, flic-flacs, front handsprings and whipbacks may repeat; §13.1.1: up to 3 back fulls.
  function repKeyTUM(el) { return el.sp || el.g ? null : tumKey(el).replace(/Y$/, '/Y'); }
  function scoreTUM(elements, opts) {
    opts = opts || {};
    var seen = {}, fulls = 0, rows = [], total = 0, big = 0, bonus = 0;
    var line = opts.athlete === 'male' ? 44 : 20;           // §16.1.7-8: 2nd, 3rd... element of 2.0 (women) / 4.4 (men)
    elements.forEach(function (el, i) {
      var k = repKeyTUM(el), full = ddTUM(el), rep = 0;
      if (k === '2.') { fulls++; if (fulls > 3) rep = seen[k]; }
      else if (k && seen[k]) rep = seen[k];
      if (k && !seen[k]) seen[k] = i + 1;
      var v = rep ? 0 : full;
      if (v >= line) { big++; if (big >= 2 && opts.athlete) bonus += 10; }
      rows.push({ el: el, code: codeTUM(el), dd: v, full: full, repeatOf: rep });
      total += v;
    });
    return { rows: rows, elementTotal: total, bonus: bonus, total: total + bonus };
  }
  // Read a tumbling code: '(', 'F', '^', '2.', '.1', '--/', '22/', '2--<', '.--o'.
  function parseTUM(str) {
    var t = normTUM(str);
    if (/^[(FH^]$/.test(t)) return T_(t);
    var front = t.charAt(0) === '.', back = /^\d+\.$/.test(t);
    if (back) return { q: 4, tw: [+t.slice(0, -1)], dir: 'B', shape: '/', from: 'feet', to: 'feet' };
    if (front) t = t.slice(1);
    var shape = /[o<\/Y]$/.test(t) ? t.slice(-1) : '';
    var body = shape ? t.slice(0, -1) : t;
    if (!/^[-\d]+$/.test(body)) return null;
    if (body.length === 1 && body !== '-') return { q: 4, tw: [+body], dir: front ? 'F' : 'B', shape: '/', from: 'feet', to: 'feet' };
    return { q: 4 * body.length, tw: body.split('').map(function (c) { return c === '-' ? 0 : +c; }), dir: front ? 'F' : 'B', shape: shape || 'o', from: 'feet', to: 'feet' };
  }
  // Real passes: WGYM judge course 2024 tumbling videos (tum-d-1..15; d-12 repeats d-9), codes and DDs as on screen.
  // The last five are from the course's execution videos (no codes on screen): read frame by frame from the movement.
  var REAL_TUM = ['( ^ ^ ^ ^ ^ F --/', '( 2. ^ ^ ^ ^ F -2/', '( ^ F --/ ^ ^ F -1/', '( ^ --/ ^ ^ ^ ^ --<',
    '( --/ ^ F --o ^ F --<', '( ^ F 22/ ^ ^ F 23o', '.1 ^ F --/ ^ ^ F ---o', '( F 22/ ^ ^ ^ F 33/',
    '( ^ 22/ ^ ^ ^ F ---<', '( 22/ ^ F --/ F F 2-o', '( ^ 22/ ^ ^ ^ F 2--<', '( 22/ ^ F --/ ^ F ---o',
    '( 22/ ^ F 2-/ ^ F ---o', '( F 22/ ^ ^ ^ F 2--<',
    '( ^ ^ ^ ^ ^ F --o', '( F --/ ^ ^ ^ F 2-o', '( F --/ ^ ^ ^ F 22o', '( F --/ ^ ^ ^ F 22/', '( F 22/ ^ ^ ^ F 42/'];
  function realTUM(i) { return REAL_TUM[i].split(' ').map(parseTUM); }
  /* Pass generator. Passes are backward after the round-off (or a barani start). Mid-pass somersaults keep the
     athlete facing back (no twist, or whole twists); the last element may twist an odd number of halves.
     Multiple somersaults follow a round-off or flic-flac (now and then a whip); a whip or flic follows them. */
  var TUM_PATTERNS = [
    ['(', '^', '^', '^', '^', '^', 'F', 'L'], ['(', 'S', '^', '^', '^', '^', 'F', 'L'], ['(', '^', 'F', 'M', '^', '^', 'F', 'L'],
    ['(', '^', 'M', '^', '^', '^', '^', 'L'], ['(', 'M', '^', 'F', 'M', '^', 'F', 'L'], ['B', '^', 'F', 'M', '^', '^', 'F', 'L'],
    ['(', 'F', 'M', '^', '^', '^', 'F', 'L'], ['(', '^', 'M', '^', '^', '^', 'F', 'L'], ['(', 'M', '^', 'F', 'M', 'F', 'F', 'L'],
    ['(', 'F', '^', '^', 'F', '^', 'F', 'L'], ['(', '^', '^', 'F', 'S', '^', 'F', 'L'], ['(', 'S', '^', 'F', 'M', '^', 'F', 'L']];
  function tumLibrary() {
    var mid = [], last = [], single = [];
    function add(list, s, w) { var e = parseTUM(s); e.w = w || 1; list.push(e); }
    ['-o', '-<', '-/', '2.', '4.'].forEach(function (s) { add(single, s); });
    ['--o', '--<', '--/', '2-o', '2-<', '2-/', '22o', '22/', '13o', '31<', '-2/', '24/', '33/', '44/', '---o', '---<', '2--o'].forEach(function (s) { add(mid, s, /---/.test(s) ? 0.3 : 1); });
    ['-o', '-/', '2.', '3.', '4.', '5.', '6.', '--o', '--<', '--/', '-1o', '-1/', '1-o', '1-<', '2-o', '2-<', '2-/', '-2/', '21/', '22o', '22/',
      '23o', '23/', '24/', '33/', '44/', '---o', '---<', '---/', '1--o', '1--<', '2--o', '2--<'].forEach(function (s) { add(last, s); });
    return { mid: mid, last: last, single: single };
  }
  function generateTUM(opts, r, meta) {
    var lo = Math.round(opts.min * 10), hi = Math.round(opts.max * 10), lib = tumLibrary(), best = null, bestGap = 1e9;
    for (var tries = 0; tries < 600 && bestGap > 0; tries++) {
      var pat = TUM_PATTERNS[Math.floor(r() * TUM_PATTERNS.length)], seq = [], used = {}, ok = true;
      // aim each somersault at a share of the target, so low ranges get easy passes and high ranges big ones
      var slots = pat.filter(function (x) { return 'SML'.indexOf(x) >= 0; }).length;
      var specials = pat.reduce(function (a, x) { return a + (x === '^' ? 2 : x === 'B' ? 8 : 'SML'.indexOf(x) >= 0 ? 0 : 1); }, 0);
      var aim = Math.max(5, ((lo + hi) / 2 - specials) / Math.max(1, slots));
      for (var i = 0; i < pat.length && ok; i++) {
        var x = pat[i];
        if (x === 'B') { seq.push(parseTUM('.1')); continue; }
        if ('SML'.indexOf(x) < 0) { seq.push(T_(x)); continue; }
        var pool = (x === 'S' ? lib.single : x === 'M' ? lib.mid : lib.last).filter(function (e) {
          var k = codeTUM(e); return !used[k] && (x !== 'M' || seq[i - 1].sp !== '^' || e.q < 12);
        });
        var weights = pool.map(function (e) { var g = Math.abs(ddTUM(e) - (x === 'L' ? aim * 1.3 : aim)); return e.w * Math.exp(-g / 6); });
        var pick = pickWeighted(pool, weights, r);
        if (!pick) { ok = false; break; }
        var c = clone(pick); c.sp = undefined; used[codeTUM(c)] = 1; seq.push(c);
      }
      if (!ok) continue;
      // the total shown to the judge, bonus included (§16.1.7-8), has to land in the range
      var tot = scoreTUM(seq, { athlete: meta.athlete }).total, gap = tot < lo ? lo - tot : tot > hi ? tot - hi : 0;
      if (gap < bestGap) { bestGap = gap; best = seq; }
    }
    best.forEach(function (e) { e.dd = ddTUM(e); });
    meta.passes = [best]; meta.inRange = bestGap === 0; meta.min = opts.min; meta.max = opts.max; meta.pair = false; meta.repeats = false;
    return meta;
  }

  /* ---------- Plain-English description (what the judge sees, in text mode) ---------- */
  var FRAC = ['', '¼', '½', '¾'];
  var MULT = ['', 'single', 'double', 'triple', 'quadruple'];
  function somiWords(q) {
    var n = Math.floor(q / 4), r = q % 4;
    if (q === 1) return 'drop';
    if (n === 0) return FRAC[r] + ' somersault';
    if (r === 0) return MULT[n] + ' somersault';
    return n + FRAC[r] + ' somersault';
  }
  function twistWords(h) {
    if (h === 0) return 'no twist';
    if (h === 1) return '½ twist';
    if (h === 2) return 'full twist';
    var w = Math.floor(h / 2), half = h % 2;
    return (half ? w + '½' : (w === 2 ? 'double' : w === 3 ? 'triple' : w === 4 ? 'quadruple' : w + '/1')) +
      (half ? ' twists' : ' twist');
  }
  // Basic skills by somersault quarters | half twists | from | to (ALP basic skills table)
  var LOW_NAMES = {
    '0|0|feet|seat': 'Seat drop', '0|0|seat|feet': 'Seat drop to feet', '0|1|feet|seat': '\u00bd twist to seat drop',
    '0|1|seat|feet': 'Seat drop \u00bd twist to feet', '0|1|seat|seat': 'Swivel hips',
    '0|1|feet|feet': '\u00bd twist jump', '0|2|feet|feet': 'Full twist jump',
    '1|0|back|feet': 'Back drop to feet', '1|0|front|feet': 'Front drop to feet',
    '1|1|back|feet': 'Back drop \u00bd turn to feet', '1|1|front|feet': 'Front drop \u00bd twist to feet',
    '1|1|feet|front': '\u00bd twist to front drop', '1|1|feet|back': '\u00bd twist to back drop',
    '2|0|back|front': 'Back drop to front drop', '2|1|back|back': 'Cradle'
  };
  var SHAPE_WORD = { o: 'tucked', '<': 'piked', '/': 'straight' };
  var ORD = ['1st', '2nd', '3rd', '4th'];
  function describe(disc, el) {
    var dirW = el.dir === 'F' ? 'Forward' : 'Backward';
    var T = halfTwists(el), parts = [];
    var low = LOW_NAMES[[el.q, T, el.from, el.to].join('|')];
    if (low) return low;
    if (el.q === 0) return { o: 'Tuck jump', '<': 'Pike jump', '^': 'Straddle jump' }[el.shape] || 'Jump';
    if (el.q === 1) {
      parts.push((el.dir === 'F' ? 'Front' : 'Back') + ' drop' + (T ? ' with ' + twistWords(T) : ''));
    } else {
      parts.push(dirW + ' ' + somiWords(el.q));
      if (el.tw.length === 1) parts.push(twistWords(T));
      else parts.push(el.tw.map(function (t, i) { return ORD[i] + ' somersault: ' + twistWords(t); }).join(' · '));
      if (!(positionsPossible(el) === 1 && T >= 2)) parts.push(SHAPE_WORD[el.shape]);
    }
    if (el.from !== 'feet' || el.to !== 'feet') parts.push(el.from + ' to ' + el.to);
    return parts.join(', ');
  }

  // Common names (shown only when the hint is on). Key: discipline-free code + direction.
  var NAMES = {
    '10B': 'Back drop', '10F': 'Front drop', '30B': '¾ back', '30F': '¾ front', '31F': 'Barani to front',
    '31B': 'Half in ¾ front', '32B': 'Back full to front', '70F': '1¾ front',
    '40B': 'Back somersault', '40F': 'Front somersault', '41F': 'Barani', '41B': 'Back with ½ twist',
    '42B': 'Back full', '43F': 'Rudy', '44B': 'Double full', '45F': 'Randy', '46B': 'Triple full', '47F': 'Adolph',
    '50B': 'Cody', '52B': 'Cody with full twist', '54B': 'Cody with double twist',
    '50F': 'Ballout', '51F': 'Barani ballout', '53F': 'Rudy ballout', '55F': 'Randy ballout',
    '800B': 'Double back', '800F': 'Double front', '801F': 'Half out', '803F': 'Rudy out', '805F': 'Randy out',
    '807F': '3½ out', '821F': 'Full half', '823F': 'Full rudy', '825F': 'Full randy',
    '811B': 'Half in half out', '802B': 'Full out (back in full out)', '820B': 'Full in', '822B': 'Full in full out',
    '813B': 'Half in rudy out', '831B': '1½ in half out', '833B': '1½ in 1½ out', '815B': 'Half in randy out',
    '844B': 'Double full in double full out', '824B': 'Full in double full out',
    '12000B': 'Triple back', '12001F': 'Front front half (half out triffis)', '12003F': 'Front front rudy',
    '12101B': 'Half front half', '12103B': 'Half front rudy', '12121B': 'Half full half (half in half out triffis)',
    '12201F': 'Full front half', '12021F': 'Front full half', '12222B': 'Full full full', '12200B': 'Full in triple'
  };
  function commonName(el) { return NAMES[el.q + el.tw.join('') + el.dir] || ''; }

  /* ---------- Skill library ---------- */
  function E(q, tw, dir, shape, from, to, weight) {
    return { q: q, tw: tw, dir: dir, shape: shape, from: from || 'feet', to: to || 'feet', w: weight || 1 };
  }
  var SHAPES = ['o', '<', '/'];
  function withShapes(q, tw, dir, from, to, w, shapes) {
    return (shapes || SHAPES).map(function (s) { return E(q, tw, dir, s, from, to, w); });
  }
  // Twisting direction rule used for generated skills: odd half twists = forward take-off,
  // even (non-zero) = backward, as in the CoP example tables.
  function twistDir(T) { return T % 2 ? 'F' : 'B'; }

  // Triples as competed (user). Forward: a half twist goes at the end (12001); with more, 12201 (full in,
  // half out) or 12003 (rudi out). Backward: 12101, 12301, 12103, 12222.
  var TRIPLES = [[0, 0, 0], [0, 0, 1], [2, 0, 1], [0, 0, 3], [1, 0, 1], [3, 0, 1], [1, 0, 3], [2, 2, 2]];

  function library(disc) {
    var L = [];
    // singles, feet to feet
    L = L.concat(withShapes(4, [0], 'B', 'feet', 'feet', 3), withShapes(4, [0], 'F', 'feet', 'feet', 2),
      withShapes(4, [1], 'F', 'feet', 'feet', 3));
    // Back somersault with 1/2 twist (41, backward) is left out: it shares the barani's code and the CoP
    // does not say plainly whether the two are a repetition.
    [2, 3, 4, 5, 6, 7].forEach(function (h) { L.push(E(4, [h], twistDir(h), '/', 'feet', 'feet', h <= 4 ? 3 : 1.5)); });
    if (disc === 'DMT') [8, 10].forEach(function (h) { L.push(E(4, [h], 'B', '/', 'feet', 'feet', 0.5)); });
    // doubles: twist in each somersault 0-4 halves, at most 8 in all
    for (var a = 0; a <= 4; a++) for (var b = 0; b <= 5; b++) {
      if (b === 5 && a !== 2) continue;                    // 825 only
      var T = a + b; if (T > 8) continue;
      // forward twisting doubles: full in, the rest out (821, 823, 825); senior routines also use 803 in tuck/pike
      if (T % 2 && T >= 3 && a !== 2 && !(a === 0 && b === 3)) continue;
      var common = (a <= 2 || b <= 1) ? 2 : 0.6;
      if (T % 2 && b === 0) common = 0.1;                  // forward doubles twist in the out (801, 803, 821), rarely only in
      if (T % 2 && a > b + 1) common *= 0.3;
      if (T >= 4 && (a === 0 || b === 0)) common *= 0.25;   // two twists or more all in one somersault: rare
      if (T === 0) { L = L.concat(withShapes(8, [0, 0], 'B', 'feet', 'feet', 3), withShapes(8, [0, 0], 'F', 'feet', 'feet', 0.8)); continue; }
      var off = officialTw({ q: 8, tw: [a, b], shape: '/' });
      var straightOk = T < 2 || (off[0] === a && off[1] === b && !(a === 2 && b === 0));   // straight: the shown spread only; 820/ is read but not made up
      // Backward, tucked/piked, two twists or more: 831 (all but the last half in) and 813, or 822o / 833o
      // twisted in an open tuck (user, Dec 2026: nobody does 824o, 842o, 844o and the like).
      var shaped = T < 4 || T % 2 ? ['o', '<'] : (a === 3 && b === 1) || (a === 1 && b === 3) ? ['o', '<'] : (a === 2 && b === 2) || (a === 3 && b === 3) ? ['o'] : [];   // 813 and 833o are in senior routines
      var shapes = shaped.concat(straightOk ? ['/'] : []);
      if (!shapes.length) continue;
      L = L.concat(withShapes(8, [a, b], twistDir(T), 'feet', 'feet', common, shapes));
    }
    // triples
    TRIPLES.forEach(function (t) {
      var T = t[0] + t[1] + t[2];
      L = L.concat(withShapes(12, t, T === 0 ? 'B' : twistDir(T), 'feet', 'feet', 1, ['o', '<']));
    });
    // DMT twist jumps (ALP basic skills: 1/2 twist jump 0.2, full 0.4)
    if (disc === 'DMT') L.push(E(0, [1], 'N', '/', 'feet', 'feet', 0.6), E(0, [2], 'N', '/', 'feet', 'feet', 0.5));
    // shape jumps (§17.1.2 / DMT §16.1.2): 0.1, no direction
    ['o', '<', '^'].forEach(function (sh) { L.push(E(0, [0], 'N', sh, 'feet', 'feet', disc === 'TRA' ? 1.2 : 0.4)); });
    if (disc === 'TRA') {
      // seat skills, twist jumps and drop returns (ALP basic skills)
      L.push(E(0, [0], 'N', '/', 'feet', 'seat', 1), E(0, [0], 'N', '/', 'seat', 'feet', 1), E(0, [1], 'N', '/', 'feet', 'seat', 0.8),
        E(0, [1], 'N', '/', 'seat', 'feet', 0.8), E(0, [1], 'N', '/', 'seat', 'seat', 0.6),
        E(0, [1], 'N', '/', 'feet', 'feet', 1), E(0, [2], 'N', '/', 'feet', 'feet', 0.8));
      L.push(E(1, [0], 'F', '/', 'back', 'feet', 1), E(1, [0], 'B', '/', 'front', 'feet', 1), E(1, [1], 'F', '/', 'back', 'feet', 0.7),
        E(1, [1], 'B', '/', 'front', 'feet', 0.7), E(1, [1], 'B', '/', 'feet', 'front', 0.6), E(1, [1], 'F', '/', 'feet', 'back', 0.5),
        E(2, [0], 'F', '/', 'back', 'front', 0.4), E(2, [1], 'F', '/', 'back', 'back', 0.3));
      // drops and their returns (Part II C), so lower ranges have something to use
      L.push(E(1, [0], 'B', '/', 'feet', 'back', 1.2), E(1, [0], 'F', '/', 'feet', 'front', 0.8));
      L = L.concat(withShapes(3, [0], 'B', 'feet', 'front', 0.8), withShapes(3, [0], 'F', 'feet', 'back', 0.5),
        withShapes(3, [1], 'F', 'feet', 'front', 0.5), withShapes(7, [0], 'F', 'feet', 'back', 0.5));
      L.push(E(3, [1], 'B', '/', 'feet', 'back', 0.4), E(3, [2], 'B', '/', 'feet', 'front', 0.4));
      L = L.concat(withShapes(5, [0], 'F', 'back', 'feet', 1), withShapes(5, [1], 'F', 'back', 'feet', 1),
        withShapes(5, [0], 'B', 'front', 'feet', 1));
      L.push(E(5, [3], 'F', '/', 'back', 'feet', 0.6), E(5, [2], 'B', '/', 'front', 'feet', 0.6), E(5, [4], 'B', '/', 'front', 'feet', 0.4));
    }
    L.forEach(function (el) { el.dd = dd(disc, el); });
    return L;
  }

  /* ---------- Seeded random numbers (shareable routines) ---------- */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pickWeighted(list, weights, r) {
    var sum = 0, i; for (i = 0; i < weights.length; i++) sum += weights[i];
    var x = r() * sum;
    for (i = 0; i < list.length; i++) { x -= weights[i]; if (x <= 0) return list[i]; }
    return list[list.length - 1];
  }
  function clone(el) { return { q: el.q, tw: el.tw.slice(), dir: el.dir, shape: el.shape, from: el.from, to: el.to, dd: el.dd }; }

  /* ---------- Scoring a routine or pass ----------
     Marks repetitions (difficulty not counted) and adds the TRA routine bonus (§17.1.7). */
  function score(disc, elements, opts) {
    if (disc === 'TUM') return scoreTUM(elements, opts);
    opts = opts || {};
    var seen = {}, rows = [], total = 0, bigSomis = 0;
    elements.forEach(function (el, i) {
      var k = repKey(el), rep = !!seen[k], v = rep ? 0 : dd(disc, el);
      if (!rep) seen[k] = i + 1;
      if (!rep && el.q >= 12) bigSomis++;
      rows.push({ el: el, code: code(disc, el), dd: v, full: dd(disc, el), repeatOf: rep ? seen[k] : 0 });
      total += v;
    });
    var bonus = 0;
    if (disc === 'TRA' && opts.athlete) {
      var limit = opts.athlete === 'female' ? 2 : 5;      // §17.1.7: 0.3 per extra element of 1080°+
      if (bigSomis > limit) bonus = (bigSomis - limit) * 3;
    }
    return { rows: rows, elementTotal: total, bonus: bonus, total: total + bonus };
  }

  /* ---------- Australian Levels Program (GA TRP ALP 2025, Version 1), trampoline ----------
     Levels 1-2: compulsory routines. Level 3: set 1st routine. Levels 4-7: 1st routine built to the
     level's requirements. 2nd routines (and both routines at 8-10): the level's 2nd voluntary DD,
     up to just under the next level's. Women's and men's figures differ from Level 7. */
  function S(q, tw, dir, shape, from, to) { return { q: q, tw: tw, dir: dir, shape: shape, from: from, to: to }; }
  var ALP_SET = {
    1: [S(0, [0], 'N', '/', 'feet', 'seat'), S(0, [0], 'N', '/', 'seat', 'feet'), S(0, [0], 'N', 'o', 'feet', 'feet'),
        S(0, [1], 'N', '/', 'feet', 'feet'), S(0, [0], 'N', '^', 'feet', 'feet')],
    2: [S(0, [0], 'N', '/', 'feet', 'seat'), S(0, [1], 'N', '/', 'seat', 'feet'), S(0, [0], 'N', 'o', 'feet', 'feet'),
        S(1, [0], 'F', '/', 'feet', 'front'), S(1, [0], 'B', '/', 'front', 'feet'), S(0, [0], 'N', '^', 'feet', 'feet'),
        S(1, [0], 'B', '/', 'feet', 'back'), S(1, [0], 'F', '/', 'back', 'feet')],
    3: [S(1, [1], 'B', '/', 'feet', 'front'), S(1, [0], 'B', '/', 'front', 'feet'), S(0, [2], 'N', '/', 'feet', 'feet'),
        S(0, [0], 'N', 'o', 'feet', 'feet'), S(0, [1], 'N', '/', 'feet', 'seat'), S(0, [1], 'N', '/', 'seat', 'seat'),
        S(0, [1], 'N', '/', 'seat', 'feet'), S(0, [0], 'N', '^', 'feet', 'feet'), S(1, [0], 'B', '/', 'feet', 'back'),
        S(1, [1], 'F', '/', 'back', 'feet')]
  };
  // 2nd voluntary DD [women, men]
  var ALP_DD = { 3: [1.7, 1.7], 4: [3.1, 3.1], 5: [4.5, 4.5], 6: [6.0, 6.0], 7: [7.2, 7.9], 8: [9.0, 10.3], 9: [10.7, 12.5], 10: [12.5, 14.5] };
  var ALP_REQ = {
    4: { list: ['One element landing on the front or back', 'At most 7 skills under 270\u00b0 of rotation', 'No repeats'], landFB: 1, maxLow: 7 },
    5: { list: ['One element landing on the front or back', 'At most 5 skills under 270\u00b0 of rotation', 'No repeats'], landFB: 1, maxLow: 5 },
    6: { list: ['One element landing on the front AND one on the back', 'At most 2 skills under 270\u00b0 of rotation',
      'One element with at least 360\u00b0 somersault and 360\u00b0 twist', 'No repeats'], landF: 1, landB: 1, maxLow: 2, twist360: 1 },
    7: { list: ['One element landing on the front or back', 'One element from the front or back', 'One element with at least 540\u00b0 twist and at most 450\u00b0 somersault',
      'One double front or double back, with or without twist', 'At most 1 skill under 270\u00b0 of rotation', 'No repeats; each requirement a different skill'],
      landFB: 1, fromFB: 1, twist540: 1, double: 1, maxLow: 1, distinct: true }
  };
  /* ALP double mini: 2 passes of 2 skills, minimum combined DD of the first 2 passes [women, men]. A level
     runs from its minimum to just under the next level's. Levels 1-2: spotter and dismount skills only. */
  var ALP_DMT = { 1: [0.4, 0.4], 2: [0.5, 0.5], 3: [1.1, 1.1], 4: [2.0, 2.0], 5: [2.9, 2.9], 6: [4.0, 4.0],
    7: [6.0, 6.7], 8: [8.0, 9.2], 9: [9.6, 11.6], 10: [10.8, 14.0] };
  function alpBandDMT(level, athlete) {
    var i = athlete === 'male' ? 1 : 0, lo = ALP_DMT[level][i], next = ALP_DMT[level + 1];
    // Level 1 is 0.4 exactly by the table; without repeats (Level 1 allows them, the trainer does not) four
    // skills cannot make 0.4, so it runs to 0.5.
    return [lo, next ? Math.max(lo + 0.1, Math.round(next[i] * 10 - 1) / 10) : lo + 2.5];
  }
  /* Real senior routines (from the user), written as twist digits and shape with the somersaults implied:
     "001<" is 12001<, "31<" is 831<, "1/" is 41/. Odd twist is forward, even backward; no-twist skills
     alternate with the skill before (a routine starts forward). "b" in front ("b0/") = backward although the skill before
     was backward too. */
  var REAL_TRA = [
    '001< 101o 001o 31< 21< 13< 03< 11o 01< 22/', '001< 101o 001o 31< 21< 13< 03< 11< 01< 22/',
    '001< 11< 21< 00o 03< 11o 01< 00< 01o 00/', '001< 11< 21< 00o 01< 11o 1/ 0/ 01o 22/',
    '001< 11< 21< 00o 03< 11o 01< 00< 01o 22/', '001< 11< 001o 31< 01< 13< 03< 11o 01o 22/',
    '003< 101o 001< 11< 001o 31< 21< 13o 23/ 33/', '001< 11o 001o 00o 21< 13< 01< 00< 03< 33/',
    '001< 11< 21< 11o 03< 00o 01< 00< 01o 22/', '001< 11< 21< 11o 03< 00o 01< 00< 01o 22o',
    '21< 11< 03< 11o 1/ 00< 01< 00o 01o 22/', '001< 11o 001o 13< 01< 11< 03< 00< 21< 000<',
    // WGYM judge course 2024 difficulty videos (JC24-tra-d-01..15), DD checked against the on-screen values
    '01< 0< 01o 0o 1o 2/ 3/ 0/ 1/ 00<', '21< 11o 03< 00o 03o 0< 01< 00< 01o 11<',
    '21< 0/ 03< 00o 01< 11o 03o 00< 01o 13<', '001< 0o 001o 11< 03< 11o 21< 31< 01< 33/',
    '001< 11o 001o 11< 21o 13< 03< 00o 03o 13o', '001< 11o 001o 11< 03< 13o 03o 00< 01< 22/',
    '001< 11< 001o 11o 21< 00< 03< 00o 01< 22/', '001< 101o 001o 31< 21< 11< 01< 11o 03< 33/',
    '001< 101o 001o 13< 21/ 11< 03< 11o 01< 33/', '001< 101o 001o 11< 21< 31< 03< 11o 01< 33/',
    '003< 11< 001< 101o 001o 13o 03< 00< 21/ 13<', '003< 11o 001< 31< 001o 13< 21< 11< 03< 33/',
    '003< 11< 001< 101o 001o 11o 03< 13< 01< 33/', '003< 11< 001< 101o 003o 31< 001o 13< 03< 33/',
    '201< 11< 001< 101o 001o 22o 21< 31< 21/ 33/',
    // WGYM judge course execution videos (no codes on screen): read frame by frame from the movement
    '001< 101o 001o 31< 21< 00< 03< 11< 01< 33/', '001< 11< 001o 00o 21< 00< 03< 11o 01< 22/',
    '21o 0o 01< 00o 01o 11o b0/ 1/ 0< 03o',
    'M 001< 11< 001o 11o 03< 00o 03o 00< 01< 33/', 'M 201< 101< 001< 11< 001o 31< 21< 13< 03< 33/',
    // World Cup men's qualification (owner's DD sheets, Dec 2026). "M " = a men's routine (men's triple bonus).
    // Each checked against the sheet: number of triples matches the bonus written (0.3 for each past five); the
    // Spanish routine matches the owner's sum (17.9). Interrupted routines (fewer than 10 skills) were left out.
    // The Japanese routine ends with two triple backs running, tuck then pike (owner, Dec 2026).
    // A routine with a repeat (NZL) stays here for the real-routine quiz but is never picked for a DD range.
    'M 201< 101< 003< 000o 001< 101o 001o 000< 23/ 44/', 'M 003< 101< 001< 101o 003o 31< 001o 13< 03< 44/',
    'M 003< 101< 003o 000o 001< 101o 001o 31< 03< 44/', 'M 003< 101< 001< 101o 001o 13< 21< 31< 03< 33/',
    'M 201< 101< 003< 31< 001< 101o 001o 11< 23/ 33/', 'M 003< 103o 001< 101< 003o 31< 001o 101o 21< 44/',
    'M 001< 101o 001o 000< 21< 31< 03< 13< 01< 44/', 'M 003< 101o 001< 11< 001o 11o 21< 31< 03< 000<',
    'M 201< 101< 201o 301o 001< 101o 001o 11< b000o b000<', 'M 001< 101o 003o 11< 001o 000o 03< 13< 21< 33/',
    'M 201< 11< 003< 101< 001< 33/ 001o 13< 03< 44/',
    'M 201< 101< 001< 31< 001o 11< 03< 13< 03< 33o'];   // NZL repeated 03< (confirmed by the owner)
  // Is real routine i a men's routine (so the men's bonus and a male figure)?
  function realMale(i) { return /^M /.test(REAL_TRA[i]); }
  // Real double mini passes (user, judge course videos): first element, second element. Mixed and matched two at a time.
  var REAL_DMT = ['01< 22/', '21/ 00o', '21o 22/', '21/ 22o', '01o 02/', '01< 00/', '01< 02/', '01o 22/', '01o 22o',
    '01< 22/', '21o 00o', '21o 02/', '21/ 000<', '23/ 33o', '01< 33/', '01o 000<', '01o 000o', '001< 000o', '001o 000<',
    // WGYM judge course 2024 difficulty videos (JC24-dmt-d-1..15)
    '2/ 01o', '1o 00<', '21< 31o', '01< 101o', '001o 31<', '001o 000o', '001< 33/', '001o 101o', '001o 44/',
    '23/ 000<', '23/ 33/', '25/ 22/', '25/ 33/',
    // Judge course execution videos, read frame by frame from the movement
    '21< 22/', '21< 31<', '21/ 22/'];
  function realPass(i) {
    var prev = 'B';
    return REAL_DMT[i].split(' ').map(function (c) { var el = readShort(c, prev); prev = el.dir; return el; });
  }
  function readShort(str, prevDir) {
    var back = str.charAt(0) === 'b'; if (back) str = str.slice(1);
    var shape = str.slice(-1), d = str.slice(0, -1).split('').map(Number), T = d.reduce(function (a, b) { return a + b; }, 0);
    var q = d.length === 1 ? 4 : 4 * d.length;
    var dir = T % 2 ? 'F' : T || back ? 'B' : (prevDir === 'F' ? 'B' : 'F');
    return E(q, d, dir, shape, 'feet', 'feet', 1);
  }
  function realRoutine(i) {
    var prev = 'B';
    return REAL_TRA[i].replace(/^M /, '').split(' ').map(function (c) { var el = readShort(c, prev); prev = el.dir; return el; });
  }
  /* Real club and national routines (the owner's routine log: National Clubs 2018, Nationals 2018, Vic Park Interclub
     2019, Levels 2-3 and up). Written as DD codes in order; ">back" / ">front" says where a drop lands when the code alone
     doesn't. DDs are worked out with today's Code (the log's were from an older Code). No names. */
  var REAL_CLUB = [
    "803< 800o 803o 800< 801< 811< 801o 811o 41< 813<",
    "12001< 811< 12001o 831< 801o 800< 803< 811o 821< 813<",
    "12001< 12101o 12001o 831< 823/ 813< 803< 811< 821< 833/",
    "12001< 811< 12001o 822/ 803< 813< 801o 811o 801o 813o",
    "12001< 811< 12001o 811o 821o 800o 803o 800< 821/ 822/",
    "803< 800o 801< 800< 41o 40o 41/ 40/ 801o 800/",
    "821< 40< 803< 800o 803o 800< 801< 811o 801o 820<",
    "12001o 811< 803< 800< 801< 811o 821o 800o 821< 822/",
    "821< 811< 801< 800< 801o 800o 41o 40/ 41/ 800/",
    "12001o 811< 41o 800< 803< 800o 801< 811o 821o 802/",
    "12001o 811< 801< 800o 821o 40< 801o 800< 41/ 822/",
    "12001o 40< 41o 40/ 41< 40o 41/ 800o 801o 813<",
    "800o o 40/ 41/ 42/ 43/ 40< 41< 40o 800o",
    "40< 40/ 41/ 42/ 43/ 44/ 41o 40o 41< 40<",
    "801o 40/ 41/ 800o 41o 40< 41< 42/ 43/ 44/",
    "801< 40/ 41o 40< 41< 42/ 43/ 40o 41o 44/",
    "801< 800o 41< 40o 43/ 40/ 41o 40< 801o 800<",
    "801< 40< 801o 800o 41< 42/ 43/ 40/ 41/ 800<",
    "801< 800< 801o 800o 41< 40/ 41/ 40o 41o 800/",
    "801< 800o 801o 40/ 44/ 41/ 43/ 40o 41o 811o",
    "801< 800o 801o 40/ 41/ 42/ 43/ 40o 41o 800<",
    "803o 800o 801< 800o 801o 40/ 43/ 42/ 41/ 800/",
    "801< 800o 801o 40/ 41/ 40< 41< 40o 41o 800<",
    "801< 40< 801o 40/ 41/ 42/ 41< 40o 41o 800o",
    "801< 40< 801o 40/ 41/ 42/ 41< 40o 41o 800<",
    "801< 800< 41/ 42/ 43/ 44/ 41o 800o 801o 800/",
    "801< 800< 801o 800o 41< 40/ 41/ 40o 41o 811o",
    "821/ 40o 801o 811o 801< 42/ 43/ 800o 41o 800<",
    "12001o 811< 803< 800< 801< 811o 801o 800o 803o 822/",
    "12001< 811< 12001o 800o 803< 811o 803o 800< 801< 820<",
    "12001o 800o 803< 811o 801< 40< 803o 800< 801o 800/",
    "12001< 811< 12001o 811o 821< 831< 801< 800< 801o 822/",
    "803< 800o 801< 811o 801o 40/ 41/ 40o 41o 811<",
    "801< 800o 801o 40/ 41/ 42/ 43/ 40< 41o 800<",
    "803< 800< 801< 800o 801o 40/ 43/ 42/ 41o 811o",
    "803< 40< 801< 800< 801o 800o 41< 40/ 41/ 811o",
    "803< 800o 801< 800< 801o 40/ 43/ 42/ 41/ 800/",
    "821< 40< 803< 811o 803o 800< 801< 800o 801o 800/",
    "40< 41< o 40o 41o o 40/ 41/ o 40<",
    "41/ 40/ ^ 41< 40< ^ 41o 40o ^ 43/",
    "40/ ^ 41o o 40o < 41< 02 o 40<",
    "41/ 40/ ^ 41< 40< ^ 41o 40o ^ 42/",
    "40/ 41/ 40o 41o o 01(seat) 01(feet) o 40< 41<",
    "41/ 40/ ^ 41< ^ 41o ^ 40o ^ 40<",
    "40/ 41/ o 40< 41< o 40o 41o o 40<",
    "40/ ^ 40< ^ 40o ^ 41o ^ ^ 41<",
    "11/>front 11/(feet) 02 o 01(seat) 01(swivel) 01(feet) ^ 10/>back 11/(feet)",
    "00(seat) 01(feet) o 10/>front 10/(feet) ^ 10/>back 10/(feet) 10/>back 11/(feet)",
    "11/>front 11/(feet) 02 o 01(seat) 01(swivel) 01(feet) ^ o 40o",
    "41< ^ 40/ ^ 41o ^ 40o o ^ 40o",
    "11/>front 11/(feet) ^ 01(seat) 01(feet) o 40o o ^ 40<",
    "40o o 01(seat) 01(feet) 02 o 40o o ^ 40<",
    "40/ ^ 41< ^ 40o o 41o o ^ 40<",
    "40/ o 01(seat) 01(feet) 02 o 41o o ^ 40<"
  ];
  // A routine written as DD codes -> elements: each code is found in the library from where the last skill landed;
  // feet-to-feet somersaults start forward and alternate (jumps, drops and seat skills fit anywhere).
  function readCodes(disc, str) {
    var lib = library(disc), pos = 'feet', last = null, out = [];
    var parts = str.split(' ');
    // A skill done only one way (odd twists forward, even backward) fixes the direction; one that can go either way
    // (40, 800, 12000...) goes opposite to the somersault before it, or the first time, opposite to the next fixed one.
    function fixedDir(tok) {
      var t = tok.split('>')[0], dirs = {};
      lib.forEach(function (el) { if (el.from === 'feet' && el.to === 'feet' && el.q >= 4 && code(disc, el).replace(/ /g, '') === t) dirs[el.dir] = 1; });
      var k = Object.keys(dirs); return k.length === 1 ? k[0] : null;
    }
    for (var i = 0; i < parts.length; i++) {
      var tk = parts[i].split('>'), want = last ? (last === 'F' ? 'B' : 'F') : null;
      if (!want) { for (var j = i + 1; j < parts.length && !want; j++) { var fd = fixedDir(parts[j]); if (fd) want = fd === 'F' ? 'B' : 'F'; } want = want || 'F'; }
      var c = lib.filter(function (el) { return el.from === pos && code(disc, el).replace(/ /g, '') === tk[0] && (!tk[1] || el.to === tk[1]); });
      if (!c.length) return null;
      // A plain somersault is a back, not a front (owner, Dec 2026). Only a first or last one that is in the routine twice keeps its direction.
      var inside = i > 0 && i < parts.length - 1, twice = parts.indexOf(parts[i]) !== parts.lastIndexOf(parts[i]);
      if ((inside || !twice) && c.some(isPlainFront) && c.some(function (el) { return el.dir === 'B'; })) want = 'B';
      var d = c.filter(function (el) { return el.dir === want || el.dir === 'N'; });
      var el = clone((d.length ? d : c)[0]); el.dd = dd(disc, el);
      out.push(el); pos = el.to;
      if (el.q >= 4 && el.from === 'feet' && el.to === 'feet') last = el.dir;
    }
    return pos === 'feet' ? out : null;
  }
  function realClub(i) { return readCodes('TRA', REAL_CLUB[i]); }
  // Every real trampoline routine (senior list and club log), with its DD, read once.
  var realPoolCache = null;
  function realPool() {
    if (realPoolCache) return realPoolCache;
    realPoolCache = REAL_TRA.map(function (x, i) { return realRoutine(i); }).concat(REAL_CLUB.map(function (x, i) { return realClub(i); }))
      .filter(Boolean).map(function (els) { els.forEach(function (e) { e.dd = dd('TRA', e); }); return els; });
    return realPoolCache;
  }
  // How often each skill turns up in real routines: the generator favours skills athletes actually do.
  var realFreqCache = null;
  function realFreq() {
    if (realFreqCache) return realFreqCache;
    var f = {};
    realPool().forEach(function (els) { els.forEach(function (e) { var k = freqKey(e); f[k] = (f[k] || 0) + 1; }); });
    realFreqCache = f; return f;
  }
  function freqKey(e) { return e.q + '|' + e.tw.join('') + '|' + e.shape + '|' + e.from + '|' + e.to; }
  // Weight for a skill from how often it is in real routines: never seen 0.15, a few times ~1, common up to ~2.
  var REAL_PRIOR_MIN = 0.15, REAL_PRIOR_SPAN = 1.8, REAL_PRIOR_HALF = 4;
  function realPrior(e) { var n = realFreq()[freqKey(e)] || 0; return REAL_PRIOR_MIN + REAL_PRIOR_SPAN * n / (n + REAL_PRIOR_HALF); }
  // Where the DD sits in a real routine (data/dd-real.json, Dec 2026: 2,341 trampoline routines and 3,788 double mini passes,
  // Level 5 to Senior): each skill's DD as a multiple of the routine's average skill. The first and last trampoline skills
  // are the biggest, the 3rd next, the 7th-9th the smallest; a double mini dismount carries about 60% of the pass.
  var POS_PROFILE = { TRA: [1.31, 0.93, 1.08, 1.00, 0.93, 0.90, 0.87, 0.81, 0.79, 1.39], DMT: [0.76, 1.24] };
  // Share of generated trampoline routines (DD range or 2nd routine) that are a real routine in that range: 4% for each
  // one that fits, up to half, so a range with only a few real routines doesn't keep showing the same ones.
  var REAL_SHARE = 0.5, REAL_SHARE_EACH = 0.04;

  /* ---------- Realistic made-up trampoline routines (generate opts.v 2, owner, Dec 2026) ----------
     What athletes do, from the real routines above and data/dd-real.json. v 1 (links made before) keeps the old rules, so
     an old link still gives its routine. DDs in tenths; "mid" is the middle of the DD range asked for.
       - No untwisted forward somersault, feet to feet, anywhere (single, double or triple).
       - Somersaults from feet to feet are ones found in the real routines.
       - Triples start at skill 1 and stay together, with at most one other skill between them; pike before tuck.
       - Straight doubles only as the last two skills.
       - A jump is never first or last. From DD 5: at most one jump (not after skill 7) and one landing on the front or back.
       - Big routines (from TRA_BIG): somersaults feet to feet only. From TRA_FIRST_BIG they start and finish with a
         skill real routines start and finish with, and no middle skill is more than 0.1 above the first.
       - From TRA_ELITE: at most one single somersault. */
  var TRA_MID = 50, TRA_BIG = 85, TRA_FIRST_BIG = 90, TRA_ELITE = 125;
  function feetToFeet(e) { return e.q >= 4 && e.from === 'feet' && e.to === 'feet'; }
  function isPlainFront(e) { return e.dir === 'F' && !halfTwists(e) && feetToFeet(e); }
  var realEndsCache = null;
  function realEnds() {                                           // skills that start, and finish, a real routine
    if (realEndsCache) return realEndsCache;
    var ends = [{}, {}];
    realPool().forEach(function (p) { if (p.length === 10) { ends[0][freqKey(p[0])] = 1; ends[1][freqKey(p[9])] = 1; } });
    realEndsCache = ends; return ends;
  }
  // Can this skill be number i (0 to 9) of a made-up routine?
  function realisticAt(el, i, mid) {
    var last = i === 9;
    if (isPlainFront(el)) return false;
    if (feetToFeet(el) && !realFreq()[freqKey(el)]) return false;
    if (last && el.q < 3) return false;
    if (el.q === 0 && el.from === 'feet' && el.to === 'feet' && i === 0) return false;
    if (el.q === 7 && el.shape === '/') return false;
    if (el.q === 8 && el.shape === '/' && i < 8) return false;
    if (mid >= TRA_MID && el.q === 0 && i > 6) return false;
    if (mid >= TRA_BIG && !feetToFeet(el)) return false;
    if (mid >= TRA_FIRST_BIG && (i === 0 || last) && !realEnds()[last ? 1 : 0][freqKey(el)]) return false;
    return true;
  }
  // Does the whole routine hang together? (order of triples, number of jumps and singles, size of the first skill)
  function realisticOrder(seq, mid) {
    var since = 0, jumps = 0, body = 0, singles = 0;
    for (var i = 0; i < seq.length; i++) {
      var e = seq[i];
      if (e.q === 12) { if (seq[0].q !== 12 || (since > 1 && i < 9)) return false; since = 0; } else since++;
      if (e.q === 0) jumps++;
      if (e.to === 'back' || e.to === 'front') body++;
      if (e.q === 4) singles++;
      if (mid >= TRA_FIRST_BIG && i > 0 && i < 9 && e.dd > seq[0].dd + 1) return false;
      if (e.q === 12 && e.shape === 'o' && seq.slice(i + 1).some(function (x) { return x.q === 12 && x.shape === '<' && x.tw.join() === e.tw.join(); })) return false;
    }
    if (body > (mid >= TRA_MID ? 1 : 2) || (mid >= TRA_MID && jumps > 1)) return false;
    return !(mid >= TRA_ELITE && singles > 1);
  }
  // How much more or less likely than the real-routine weight, to match how often real routines have them
  function realisticWeight(el, i, mid) {
    var w = 1;
    if (mid >= TRA_MID && (el.q === 0 || el.to !== 'feet')) w *= 0.14;
    if (mid >= TRA_ELITE && el.q === 4) w *= 0.03;
    if (mid >= TRA_ELITE && i === 0 && el.q < 12) w *= 0.3;
    if (el.q === 8 && el.shape === '/' && i === 8) w *= 0.3;
    return w;
  }

  /* ---------- Realistic made-up double mini and tumbling passes (generate opts.v 2, owner, Dec 2026) ----------
     Each pass takes its DD pattern from a real one, then skills athletes do are chosen to fit. The patterns are the DD of each skill
     (tenths) x times done, from data/dd-real.json (tools/dd-real/patterns.js). The passes in REAL_DMT and REAL_TUM count as well.
     Links without v keep the old rules. */
  var DMT_PATTERNS = ('7/20x325 7/24x243 5/7x213 24/28x197 7/9x179 24/20x177 28/28x145 6/7x136 28/36x128 28/44x126 24/24x118 24/36x118 6/28x118 ' +
    '7/28x106 6/12x104 28/20x101 12/24x99 7/6x97 12/20x93 20/28x84 28/24x84 5/12x81 5/24x80 9/12x77 7/15x76 24/44x69 9/28x66 ' +
    '20/24x63 6/24x61 9/24x60 40/44x57 5/28x53 24/32x51 28/32x45 28/52x43 32/36x34 7/36x32 24/45x31 5/9x31 12/9x30 32/28x28 7/5x26 ' +
    '36/44x24 40/52x24 32/44x22 36/52x21 7/12x20 36/40x18 40/36x18 36/36x16 12/28x15 7/32x15 12/15x14 36/28x14 40/28x14 28/40x13 ' +
    '36/32x13 51/45x13 6/9x13 36/45x12 28/45x11 32/45x11 7/7x10 32/20x9 7/45x9 20/32x8 24/5x8 24/6x8 36/20x8 48/44x8 5/20x8 5/5x8 ' +
    '6/6x8 24/40x7 48/52x7 24/53x6 40/20x6 20/7x5 24/52x5 40/45x5 48/45x5 5/32x5 7/44x5 15/24x4 28/51x4 28/53x4 5/6x4 51/36x4 ' +
    '59/45x4 6/5x4 12/6x3 15/28x3 20/36x3 20/51x3 32/24x3 32/52x3 40/24x3 40/53x3 51/57x3 9/7x3 12/12x2 20/20x2 36/24x2 36/53x2 ' +
    '40/6x2 40/7x2 48/20x2 48/28x2 48/36x2 51/52x2 6/15x2 6/18x2 7/40x2 9/19x2').split(' ');
  var TUM_PATTERNS_REAL = ('1/1/1/1/1/1/1/6x178 1/1/1/1/1/1/1/5x106 1/2/2/2/2/2/2/9x92 1/9/2/2/2/2/1/20x88 1/2/2/2/2/2/1/20x70 1/2/2/2/2/2/1/9x70 ' +
    '1/1/1/1/1/1/1/9x67 1/9/2/2/2/2/1/22x67 1/9/2/2/2/2/1/9x56 1/9/2/2/9/2/2/9x54 1/9/2/2/2/2/2/9x50 1/9/2/9/2/2/2/20x49 ' +
    '1/9/9/2/2/2/1/22x46 1/2/2/2/2/2/1/22x45 1/9/2/9/2/9/2/9x44 1/2/2/2/2/2/2/20x42 1/9/9/2/2/2/1/20x42 1/2/2/2/2/2/2/6x34 ' +
    '1/9/2/9/2/2/1/9x33 1/2/2/2/1/1/1/9x32 1/9/2/9/2/2/2/9x29 1/2/9/2/9/2/2/9x28 1/9/2/9/2/2/1/20x28 1/2/2/2/2/2/1/6x27 ' +
    '1/9/2/9/2/2/2/22x26 1/9/2/2/2/2/2/6x25 1/2/2/2/2/2/2/22x23 1/2/9/2/2/2/2/9x23 1/9/2/2/2/2/2/20x23 1/2/2/2/2/2/1/24x22 ' +
    '1/1/1/1/1/1/5/6x21 1/9/2/9/2/2/1/22x21 1/9/9/2/2/2/2/22x21 1/9/2/2/2/2/1/13x19 1/1/24/2/2/2/1/32x18 1/9/9/9/2/2/2/20x18 ' +
    '1/2/2/2/2/2/9/6x17 1/2/9/2/2/2/2/6x17 1/9/9/2/2/2/2/20x15 1/9/9/9/2/2/2/22x15 1/2/9/2/2/2/1/20x14 1/2/9/2/2/2/1/9x14 ' +
    '1/9/2/2/2/2/2/22x14 1/1/1/1/1/1/9/6x13 1/1/20/2/2/2/1/22x13 1/2/2/2/2/2/2/5x13 1/2/9/2/2/2/1/13x13 1/2/2/2/2/1/1/6x12 ' +
    '1/2/2/2/2/2/1/13x12 1/2/2/2/2/2/6/6x12 1/2/2/9/2/2/2/9x11 1/2/9/2/2/2/2/20x11 1/9/2/2/9/2/2/6x11 1/1/24/2/2/2/1/26x10 ' +
    '1/9/9/2/9/2/1/20x10 1/1/24/2/2/2/1/24x9 1/1/24/2/2/2/1/36x9 1/2/2/2/2/2/2/11x9 1/2/2/2/2/2/5/6x9 1/2/2/2/2/2/9/7x9 ' +
    '1/9/2/9/2/2/1/13x9 1/9/2/9/9/2/2/20x9 1/1/1/1/1/1/6/6x8 1/1/24/2/2/2/1/20x8 1/9/2/2/2/2/1/24x8 1/9/2/9/9/2/2/22x8 ' +
    '1/9/9/2/2/2/1/9x8 1/9/9/2/9/2/1/22x8 1/9/9/9/2/2/1/20x8 1/9/9/9/2/2/9/9x8 1/1/24/2/2/2/1/22x7 1/1/28/2/2/2/1/32x7 ' +
    '1/2/2/1/1/1/1/9x7 1/2/2/2/2/2/9/8x7 1/9/9/2/9/2/2/20x7 1/9/9/9/2/2/2/32x7 1/1/1/1/1/1/1/11x6 1/1/1/1/1/1/6/7x6 ' +
    '1/1/1/1/1/1/6/8x6 1/1/28/2/2/2/1/36x6 1/1/36/2/2/2/1/48x6 1/2/2/2/2/2/2/24x6 1/2/2/2/2/2/5/7x6 1/2/2/2/2/2/6/7x6 ' +
    '1/2/2/2/2/2/9/9x6 1/2/2/9/2/9/2/9x6 1/2/24/2/2/2/2/20x6 1/2/24/2/2/2/2/32x6 1/2/9/2/2/2/9/6x6 1/2/9/2/9/2/1/13x6 ' +
    '1/9/2/1/1/1/1/9x6 1/9/2/2/2/2/1/26x6 1/9/2/2/2/2/2/24x6 1/9/2/2/9/2/1/9x6 1/9/2/2/9/2/2/11x6 1/9/2/9/2/2/2/6x6 ' +
    '1/9/9/2/2/2/1/26x6 1/1/2/2/2/1/1/9x5 1/1/20/2/2/2/1/24x5 1/1/20/2/2/2/1/32x5 1/2/2/2/2/2/1/11x5 1/2/2/2/2/2/2/13x5 ' +
    '1/2/2/2/2/2/5/8x5 1/2/2/2/2/2/6/8x5 1/2/2/9/2/2/2/6x5 1/2/2/9/2/2/9/7x5 1/2/2/9/2/9/2/11x5 1/2/20/2/2/2/1/32x5 ' +
    '1/2/20/2/2/2/2/22x5 1/2/20/2/2/2/2/32x5 1/2/9/2/9/2/1/9x5 1/22/2/2/2/2/1/20x5 1/24/2/1/28/2/1/32x5 1/9/2/2/2/2/1/32x5 ' +
    '1/9/2/2/2/2/1/6x5 1/9/2/2/2/2/2/13x5 1/9/2/2/9/2/2/13x5 1/9/2/9/2/9/2/13x5 1/9/2/9/9/2/2/13x5 1/9/9/9/2/2/1/22x5 ' +
    '1/9/9/9/2/2/2/24x5 1/9/9/9/2/9/9/9x5 8/2/2/2/2/2/1/22x5 1/1/1/1/1/1/1/7x4 1/1/36/2/2/2/1/32x4 1/2/1/1/1/1/1/9x4 ' +
    '1/2/2/2/1/1/6/6x4 1/2/2/2/2/2/1/28x4 1/2/2/2/2/2/1/36x4 1/2/2/2/2/2/2/32x4 1/2/20/2/2/2/1/36x4 1/2/24/2/2/2/1/32x4 ' +
    '1/2/24/2/2/2/2/22x4 1/2/24/2/2/2/2/26x4 1/2/9/2/2/2/1/22x4 1/2/9/2/2/2/2/22x4 1/2/9/2/2/2/2/5x4 1/9/1/1/9/1/1/9x4 ' +
    '1/9/2/1/1/1/2/20x4 1/9/2/1/1/1/2/22x4 1/9/2/1/1/1/9/9x4 1/9/2/2/2/2/9/7x4 1/9/2/9/2/2/1/24x4 1/9/9/2/2/2/2/9x4 ' +
    '1/9/9/9/2/2/2/26x4 8/2/2/2/2/2/2/20x4 1/1/1/1/1/1/2/20x3 1/1/1/1/1/1/5/8x3 1/1/1/1/1/1/9/7x3 1/1/2/2/2/1/1/20x3 ' +
    '1/1/2/2/2/1/1/22x3 1/1/2/2/2/1/6/8x3 1/1/28/2/2/2/1/20x3 1/1/28/2/2/2/1/48x3 1/1/48/2/2/2/2/44x3 1/2/2/1/1/1/5/6x3 ' +
    '1/2/2/1/1/1/6/8x3 1/2/2/2/2/1/1/20x3 1/2/2/2/2/1/1/9x3 1/2/2/2/2/1/9/6x3 1/2/2/2/2/2/1/5x3 1/2/2/9/2/2/9/6x3 ' +
    '1/2/28/2/2/2/2/22x3 1/2/9/2/2/2/2/13x3 1/2/9/9/2/2/2/20x3 1/22/2/2/2/2/1/32x3 1/9/2/1/1/1/1/6x3 1/9/2/2/2/2/1/11x3 ' +
    '1/9/2/9/2/2/1/11x3 1/9/2/9/2/2/2/13x3 1/9/2/9/2/2/9/9x3 1/9/2/9/2/9/2/11x3 1/9/9/2/2/2/1/24x3 1/9/9/2/9/2/2/13x3 ' +
    '1/9/9/9/2/2/1/26x3 8/2/2/2/2/2/1/24x3 1/1/1/1/1/1/1/13x2 1/1/1/1/1/1/1/20x2 1/1/2/2/2/1/5/8x2 1/1/2/9/1/1/1/9x2 ' +
    '1/1/2/9/1/1/9/6x2 1/1/20/2/2/2/1/5x2 1/1/22/2/2/2/1/28x2 1/1/22/2/2/2/1/32x2 1/1/22/2/2/2/2/30x2 1/1/24/2/2/2/1/28x2 ' +
    '1/1/24/2/2/2/1/6x2 1/1/28/2/2/2/1/24x2 1/1/48/1/2/2/1/36x2 1/1/9/1/1/1/1/6x2 1/1/9/1/1/1/9/6x2 1/2/1/20/2/2/1/24x2 ' +
    '1/2/1/22/2/2/1/26x2 1/2/2/2/1/1/1/20x2 1/2/2/2/1/1/1/6x2 1/2/2/2/1/1/2/6x2 1/2/2/2/1/1/9/6x2 1/2/2/2/2/1/1/22x2 ' +
    '1/2/2/2/2/1/6/7x2 1/2/2/2/2/2/1/26x2 1/2/2/2/2/2/1/32x2 1/2/2/2/2/2/1/7x2 1/2/2/2/2/2/9/11x2 1/2/2/2/2/2/9/12x2 ' +
    '1/2/2/2/2/9/2/9x2 1/2/20/2/9/2/2/22x2 1/2/24/2/9/2/2/32x2 1/2/36/2/2/2/2/22x2 1/2/9/2/2/1/5/8x2 1/2/9/2/2/1/9/8x2 ' +
    '1/2/9/2/2/2/1/6x2 1/2/9/2/2/2/2/11x2 1/2/9/2/2/2/6/8x2 1/2/9/2/2/9/2/9x2 1/2/9/2/9/2/2/13x2 1/2/9/2/9/2/2/5x2 ' +
    '1/2/9/2/9/2/2/6x2 1/2/9/9/2/1/9/8x2 1/2/9/9/2/2/2/9x2 1/20/2/2/2/2/1/22x2 1/22/2/1/20/2/1/24x2 1/22/2/2/2/2/1/26x2 ' +
    '1/24/2/1/28/2/2/32x2 1/36/2/2/28/2/2/45x2 1/9/2/2/1/1/1/13x2 1/9/2/2/1/1/1/9x2 1/9/2/2/2/2/9/6x2 1/9/2/2/9/2/5/7x2 ' +
    '1/9/2/2/9/2/9/6x2 1/9/2/9/2/2/1/6x2 1/9/2/9/2/2/2/5x2 1/9/2/9/2/9/2/16x2 1/9/2/9/2/9/2/5x2 1/9/2/9/9/2/1/9x2 ' +
    '1/9/2/9/9/2/2/9x2 1/9/9/2/2/2/1/13x2 1/9/9/2/2/2/1/32x2 1/9/9/2/2/2/2/7x2 1/9/9/2/9/2/1/11x2 1/9/9/2/9/2/1/5x2 ' +
    '1/9/9/2/9/2/2/9x2 1/9/9/9/2/2/1/24x2 1/9/9/9/2/2/2/36x2 8/2/2/2/2/2/2/11x2 8/2/2/2/2/2/2/9x2 8/2/2/2/2/2/5/8x2 ' +
    '8/2/2/2/2/2/6/10x2 8/2/2/2/2/2/6/6x2 8/2/2/2/9/2/2/6x2 8/2/9/2/2/2/2/11x2 8/9/9/9/2/2/2/32x2').split(' ');
  // Skills to choose from [first skill, dismount]: weight, on top of how often each is in REAL_DMT. B backward, F forward.
  // Nobody mounts with an untwisted front somersault (owner), so a plain first skill is always a backward spotter skill.
  var DMT_SKILLS = [
    { '41oF': 3, '41<F': 3, '41/F': 2, '43F': 3, '40oB': 1, '40<B': 1, '40/B': 2, '42B': 1, '801oF': 2, '800oB': 0.5 },
    { '40oB': 1, '40<B': 1, '40/B': 2, '42B': 3, '44B': 2, '41oF': 2, '41<F': 2, '41/F': 2, '43F': 3, '800oB': 3, '800<B': 3, '802oB': 1, '801oF': 1, '801<F': 1 }];
  var TUM_SKILLS = {
    mid: { '-o': 2, '-<': 1, '-/': 3, '2.': 9, '4.': 1, '--o': 2, '--<': 1, '--/': 2, '2-o': 1, '2-/': 1, '-2/': 1, '22o': 1, '22/': 2, '24/': 0.3, '33/': 0.5, '44/': 0.3 },
    last: { '-o': 1, '-<': 1, '-/': 3, '1.': 1, '2.': 5, '3.': 2, '4.': 2, '--o': 3, '--<': 3, '--/': 3, '-1o': 1, '-1/': 1, '2-o': 2, '2-<': 1, '2-/': 1, '-2/': 1,
      '22o': 1, '22/': 3, '23o': 1, '23/': 0.5, '33/': 1, '42/': 1, '44/': 0.5, '---o': 2, '---<': 1, '2--o': 0.5, '2--<': 1 } };
  var REAL_PASS_WEIGHT = 3;                                       // how often a listed real pass comes up (a pattern done 9 times: 3)
  function pattern(s) { var x = s.split('x'); return { dd: x[0].split('/').map(Number), n: Math.sqrt(+x[1]) }; }   // square root: common ones come up more, but not over and over
  // A double mini pass travels one way: see dmtFlows in generate
  function dmtFollows(a, b) { return b.dir === (a.dir === 'F' && halfTwists(a) % 2 ? 'B' : 'F'); }
  var dmtPassCache = null;
  function dmtPasses() {                                          // every pass that can be made: { els, dd, w }
    if (dmtPassCache) return dmtPassCache;
    var key = function (e) { return code('DMT', e) + e.dir; }, w = [{}, {}], out = [], lib = {}, real = REAL_DMT.map(function (x, i) { return realPass(i); });
    DMT_SKILLS.forEach(function (o, k) { Object.keys(o).forEach(function (c) { w[k][c] = o[c]; }); });
    library('DMT').forEach(function (e) { lib[key(e)] = e; });
    real.forEach(function (p) { p.forEach(function (e, k) { w[k][key(e)] = (w[k][key(e)] || 0) + 1; e.dd = ddDMT(e); }); });
    DMT_PATTERNS.map(pattern).forEach(function (p) {
      var fits = [], sum = 0;
      Object.keys(w[0]).forEach(function (a) { Object.keys(w[1]).forEach(function (b) {
        var x = lib[a], y = lib[b];
        if (!x || !y || a === b || x.dd !== p.dd[0] || y.dd !== p.dd[1] || isPlainFront(x) || isPlainFront(y) || !dmtFollows(x, y)) return;
        var v = w[0][a] * w[1][b]; sum += v; fits.push({ els: [x, y], dd: x.dd + y.dd, w: v });
      }); });
      fits.forEach(function (f) { f.w *= p.n / sum; out.push(f); });
    });
    real.forEach(function (p) { out.push({ els: p, dd: p[0].dd + p[1].dd, w: REAL_PASS_WEIGHT }); });
    dmtPassCache = out; return out;
  }
  // The ones in the range; if none are, the ones nearest to it
  function nearest(list, total, lo, hi) {
    var best = Infinity, out = [];
    list.forEach(function (x) { var t = total(x), g = t < lo ? lo - t : t > hi ? t - hi : 0; if (g < best) { best = g; out = []; } if (g === best) out.push(x); });
    return { list: out, gap: best };
  }
  function weightOf(x) { return x.w; }
  /* One pass, or two. Two passes share no skill, or with repeats exactly one: the range is then for the pass before the repeat's
     DD is taken off, or only passes nobody does would fit. */
  function generateDMT2(opts, r, meta) {
    var lo = Math.round(opts.min * 10), hi = Math.round(opts.max * 10), got = [], inRange = true;
    for (var p = 0; p < (opts.pair ? 2 : 1); p++) {
      var pool = dmtPasses();
      if (p) pool = pool.filter(function (x) {
        var same = x.els.filter(function (e) { return got[0].some(function (g) { return repKey(g) === repKey(e); }); }).length;
        return same === (opts.repeats ? 1 : 0);
      });
      var near = nearest(pool, function (x) { return x.dd; }, lo, hi);
      if (near.gap) inRange = false;
      got.push(pickWeighted(near.list, near.list.map(weightOf), r).els.map(clone));
    }
    meta.passes = got; meta.inRange = inRange; meta.min = opts.min; meta.max = opts.max; meta.pair = got.length === 2; meta.requirements = null; meta.v = 2;
    return meta;
  }
  var tumPatternCache = null;
  function tumPatterns() {
    if (tumPatternCache) return tumPatternCache;
    var w = { mid: {}, last: {} }, els = { mid: [], last: [] };
    ['mid', 'last'].forEach(function (k) { Object.keys(TUM_SKILLS[k]).forEach(function (c) { w[k][c] = TUM_SKILLS[k][c]; }); });
    var list = TUM_PATTERNS_REAL.map(pattern);
    REAL_TUM.forEach(function (x) {
      var cs = x.split(' ');
      cs.forEach(function (c, i) { var k = i === 7 ? 'last' : 'mid'; if (i && w[k][c]) w[k][c] += 1; });
      var dds = cs.map(function (c) { return ddTUM(parseTUM(c)); }), had = list.filter(function (p) { return p.dd.join() === dds.join(); })[0];
      if (had) had.n = Math.max(had.n, REAL_PASS_WEIGHT); else list.push({ dd: dds, n: REAL_PASS_WEIGHT });   // each pattern counted once
    });
    ['mid', 'last'].forEach(function (k) { Object.keys(w[k]).forEach(function (c) { var e = parseTUM(c); e.dd = ddTUM(e); e.w = w[k][c]; els[k].push(e); }); });
    // each slot's skills; a pattern with a value none of them has is left out
    list.forEach(function (p) {
      p.w = p.n;
      p.slots = p.dd.map(function (v, i) {
        if (v <= 2) return [T_(v === 2 ? '^' : i ? 'F' : '(')];
        if (!i) return [parseTUM('.1')];
        return els[i === 7 ? 'last' : 'mid'].filter(function (e) { return e.dd === v; });
      });
    });
    tumPatternCache = list.filter(function (p) { return p.slots.every(function (s) { return s.length; }) && fillTUM(p, rng(1)); });
    return tumPatternCache;
  }
  // Skills for a pattern: nothing twice, except up to three back fulls (§13.1.1). Null if it can't be done.
  function fillTUM(p, r) {
    for (var tries = 0; tries < 60; tries++) {
      var used = {}, seq = [];
      for (var i = 0; i < 8; i++) {
        var s = p.slots[i];
        if (!s[0].sp) s = s.filter(function (e) { var k = codeTUM(e); return !used[k] || (k === '2.' && used[k] < 3); });
        if (!s.length) break;
        var e = s.length > 1 ? pickWeighted(s, s.map(weightOf), r) : s[0], c = e.sp ? T_(e.sp) : clone(e), k2 = codeTUM(c);
        used[k2] = (used[k2] || 0) + 1; c.dd = ddTUM(c); seq.push(c);
      }
      if (seq.length === 8) return seq;
    }
    return null;
  }
  function generateTUM2(opts, r, meta) {
    var line = meta.athlete === 'male' ? 44 : 20;                 // the range is for the total shown, bonus included (§16.1.7-8)
    var near = nearest(tumPatterns(), function (p) {
      var t = 0, big = 0; p.dd.forEach(function (v) { t += v; if (v >= line) big++; }); return t + 10 * Math.max(0, big - 1);
    }, Math.round(opts.min * 10), Math.round(opts.max * 10)), seq = null;
    while (!seq) seq = fillTUM(pickWeighted(near.list, near.list.map(weightOf), r), r);
    meta.passes = [seq]; meta.inRange = !near.gap; meta.min = opts.min; meta.max = opts.max; meta.pair = false; meta.repeats = false; meta.v = 2;
    return meta;
  }

  function noRepeatAcross(a, b) {
    var k = {}; a.forEach(function (e) { k[repKey(e)] = 1; });
    return !b.some(function (e) { return k[repKey(e)]; });
  }
  function alpBand(level, athlete) {
    var i = athlete === 'male' ? 1 : 0, lo = ALP_DD[level][i], next = ALP_DD[level + 1];
    return [lo, next ? Math.round(next[i] * 10 - 1) / 10 : lo + 2.5];
  }
  // Does a routine meet a level's 1st routine requirements?
  function meetsReq(seq, req) {
    if (!req) return true;
    var low = seq.filter(function (e) { return e.q < 3; }).length;
    if (low > req.maxLow) return false;
    var tests = [];
    if (req.landFB) tests.push(function (e) { return e.to === 'front' || e.to === 'back'; });
    if (req.landF) tests.push(function (e) { return e.to === 'front'; });
    if (req.landB) tests.push(function (e) { return e.to === 'back'; });
    if (req.fromFB) tests.push(function (e) { return e.from === 'front' || e.from === 'back'; });
    if (req.twist360) tests.push(function (e) { return e.q >= 4 && halfTwists(e) >= 2; });
    if (req.twist540) tests.push(function (e) { return halfTwists(e) >= 3 && e.q <= 5; });
    if (req.double) tests.push(function (e) { return e.q === 8; });
    if (!req.distinct) return tests.every(function (f) { return seq.some(f); });
    // each requirement met by a different element (small search)
    function assign(k, used) {
      if (k === tests.length) return true;
      for (var i = 0; i < seq.length; i++) if (!used[i] && tests[k](seq[i])) { used[i] = 1; if (assign(k + 1, used)) return true; used[i] = 0; }
      return false;
    }
    return assign(0, {});
  }

  /* ---------- Generator ----------
     opts: { disc, min, max (DD, e.g. 6.0), seed, repeats (bool), pair (DMT: 2 passes), athlete }
     TRA: 10 elements, feet to feet, each element starts where the last landed.
     DMT: one pass (mounting/spotter element + dismount), or 2 passes with pair.
     The range applies to the counted DD of the routine (TRA) or of each pass (DMT).
     v: 2 for today's rules (realisticAt; generateDMT2, generateTUM2); left out for a link made before them. Levels are the same either way. */
  function generate(opts) {
    var disc = opts.disc === 'DMT' ? 'DMT' : opts.disc === 'TUM' ? 'TUM' : 'TRA';
    var seed = (opts.seed >>> 0) || 1, r = rng(seed);
    var lib = disc === 'TUM' ? null : library(disc);
    var coin = r(), athlete = opts.athlete || (coin < 0.5 ? 'female' : 'male');   // always draw, so a shared link rebuilds the same routine
    var level = opts.level ? +opts.level : 0, routine = opts.routine === 1 ? 1 : 2, req = null;
    var meta = { disc: disc, seed: seed, athlete: athlete, level: level, routine: level ? routine : 0, repeats: !!opts.repeats };
    if (disc === 'TUM') {
      if (ALP_TUM[level]) {                                           // Levels 1-3: set passes
        var ap = alpPass(level, routine).map(function (e) { e.dd = ddTUM(e); return e; });
        meta.passes = [ap]; meta.inRange = true; meta.min = meta.max = scoreTUM(ap, { athlete: athlete }).total / 10; meta.fixed = true; meta.repeats = false; meta.pair = false;
        return meta;
      }
      meta.level = 0; meta.routine = 0;
      if (opts.real) {                                                // a real pass, picked by the routine number
        var ti = Math.floor(r() * REAL_TUM.length), tp = realTUM(ti).map(function (e) { e.dd = ddTUM(e); return e; });
        meta.passes = [tp]; meta.inRange = true; meta.min = meta.max = scoreTUM(tp, { athlete: athlete }).total / 10; meta.fixed = true; meta.real = ti + 1; meta.repeats = false; meta.pair = false;
        return meta;
      }
      return opts.v >= 2 ? generateTUM2(opts, r, meta) : generateTUM(opts, r, meta);
    }
    if (disc === 'DMT' && opts.real) {                                  // two real senior passes, no skill in both
      var pa, pb, tries = 0;
      do { pa = Math.floor(r() * REAL_DMT.length); pb = Math.floor(r() * REAL_DMT.length); tries++; }
      while (tries < 200 && (pa === pb || !noRepeatAcross(realPass(pa), realPass(pb))));
      var two = [realPass(pa), realPass(pb)].map(function (ps) { return ps.map(function (e) { e.dd = dd('DMT', e); return e; }); });
      var td = score('DMT', two[0].concat(two[1])).total;
      meta.passes = two; meta.inRange = true; meta.min = meta.max = td / 10; meta.fixed = true; meta.real = true; meta.repeats = false; meta.pair = true;
      return meta;
    }
    if (disc === 'TRA' && opts.real) {                                  // a real senior routine, picked by the routine number
      var ri = Math.floor(r() * REAL_TRA.length), real = realRoutine(ri).map(function (e) { e.dd = dd('TRA', e); return e; });
      if (realMale(ri)) athlete = meta.athlete = 'male';                // World Cup men's routines: men's bonus, male figure
      var tr = score('TRA', real, { athlete: athlete }).total;
      meta.passes = [real]; meta.inRange = true; meta.min = meta.max = tr / 10; meta.fixed = true; meta.real = ri + 1; meta.repeats = false; meta.pair = false;
      return meta;
    }
    if (disc === 'TRA' && level && ALP_SET[level] && (level < 3 || routine === 1)) {      // set routine: nothing to generate
      var fixed = ALP_SET[level].map(function (e) { var c = clone(e); c.dd = dd('TRA', c); return c; });
      var t0 = score('TRA', fixed).total;
      meta.passes = [fixed]; meta.inRange = true; meta.min = meta.max = t0 / 10; meta.fixed = true; meta.repeats = false; meta.pair = false;
      return meta;
    }
    if (disc === 'DMT' && !level && opts.v >= 2) return generateDMT2(opts, r, meta);
    var dmtBand = null;
    if (level && disc === 'DMT') {                                    // combined DD of 2 passes, split evenly
      dmtBand = alpBandDMT(level, athlete);
      opts.pair = true; opts.repeats = false;
      opts.min = dmtBand[0] / 2; opts.max = dmtBand[1] / 2;
      meta.routine = 0;
      req = { dmt: true, spotterOnly: level <= 2, list: level <= 2 ? ['2 passes of 2 skills', 'Spotter and dismount skills only (no mounts)']
        : ['2 passes of 2 skills', 'No repeated skills on any section of the double mini'] };
    } else if (level) {
      var band = alpBand(level, athlete);
      req = routine === 1 ? ALP_REQ[level] || null : null;
      if (req) band = [Math.round(band[0] * 7) / 10, band[1]];        // 1st routines: requirements first, DD a little lower
      opts.min = band[0]; opts.max = band[1];
    }
    var lo = Math.round(opts.min * 10), hi = Math.round(opts.max * 10);
    var count = disc === 'TRA' ? 10 : 2;
    var target = (lo + hi) / 2 / count, best = null, bestGap = Infinity;

    // The skills that can come next and how likely each is. The same for every try, so worked out once and kept.
    var mid = (lo + hi) / 2, realistic = disc === 'TRA' && opts.v >= 2 && !level;
    if (realistic) meta.v = 2;
    var choiceCache = {};
    function choices(i, pos, dir, last) {
      var key = i + pos + dir;
      if (choiceCache[key]) return choiceCache[key];
      var options = lib.filter(function (el) {
        return el.from === pos && (!last || el.to === 'feet') && (!dir || !alternates(el) || el.dir === dir) &&
          (!realistic || realisticAt(el, i, mid));
      });
      var weights = options.map(function (el) {
        var tgt = target * ((POS_PROFILE[disc] || [])[i] || 1);   // aim each skill where real routines put their DD
        if (realistic && mid > 160) tgt *= 1 + (mid - 160) / 200;      // the order rules turn away many of the biggest routines, so aim higher
        var g = (el.dd - tgt) / Math.max(3, tgt * 0.45);
        var w = el.w * Math.exp(-g * g) * (el.to === 'feet' ? 1 : 0.6);
        if (disc === 'TRA') w *= realPrior(el);
        if (realistic) w *= realisticWeight(el, i, mid);
        // Senior double mini (user's passes): from a pass DD of about 4.5 the mount and dismount are doubles or
        // triples (801, 821 into 822/, 12000), not fancy singles; at about 8.5 the dismount is often a triple.
        if (disc === 'DMT' && (lo + hi) / 2 >= 45 && el.q < 8) w *= el.q === 0 ? 0.03 : 0.1;
        if (disc === 'DMT' && (lo + hi) / 2 >= 85 && i === 1 && el.q === 12) w *= 3;
        if (disc === 'DMT' && (lo + hi) / 2 >= 45 && i === 0 && el.dir === 'B') w *= 0.15;   // senior passes mount forward; spotter passes are rare
        return w;
      });
      return (choiceCache[key] = { options: options, weights: weights });
    }
    function buildOne() {
      var seq = [], pos = 'feet', lastDir = 'B';
      for (var i = 0; i < count; i++) {
        var last = i === count - 1;
        // TRA: feet-to-feet somersaults start forward and alternate; jumps, drops, seat and
        // front/back skills fit anywhere (3/4 front then ballout is forward, forward)
        var dir = disc === 'TRA' ? (lastDir === 'F' ? 'B' : 'F') : null;
        var ch = choices(i, pos, dir, last);
        if (!ch.options.length) return null;
        var el = clone(pickWeighted(ch.options, ch.weights, r));
        seq.push(el); pos = el.to; if (alternates(el)) lastDir = el.dir;
      }
      return seq;
    }
    // A double mini pass travels one way and the athlete always faces the double mini to mount. A forward
    // first element is a mount (usually twisting, so odd halves turn them round for a backward dismount;
    // a front somersault keeps them facing forward). A backward first element is a spotter element (after
    // a straight spotter jump, no turn), done on the spot so it does not travel in reverse. Backward skills
    // twist in even halves, so the athlete still faces the mat and the dismount, which travels, is forward.
    function dmtFlows(seq) {
      if (seq.length < 2) return true;
      var a = seq[0], b = seq[1], need;
      if (a.dir === 'B') need = 'F';
      else need = a.dir === 'F' && halfTwists(a) % 2 === 1 ? 'B' : 'F';
      return b.dir === need || (b.dir === 'N' && need === 'F');
    }
    function alternates(el) { return el.q >= 4 && el.from === 'feet' && el.to === 'feet'; }
    function noAccidentalRepeats(seq) {
      var s = {}; for (var i = 0; i < seq.length; i++) { var k = repKey(seq[i]); if (s[k]) return false; s[k] = 1; }
      return true;
    }
    // A look-alike: the same skill with the twist in the other somersault, or in another shape. Not a repeat, and always
    // a skill athletes really do: it has to be in the library (so no 830, 812 or 844o) and not already in the routine.
    function lookAlike(el, seq) {
      var T = halfTwists(el), tries = [];
      if (el.q === 0 && T) return null;                       // twist jumps have no shape to change
      function near(tw, shape) { var c = clone(el); c.tw = tw; c.shape = shape; tries.push(c); }
      if (el.tw.length === 2 && el.tw[0] !== el.tw[1] && !oneCodeTwister(el)) near([el.tw[1], el.tw[0]], el.shape);
      if (positionsPossible(el) === 3) SHAPES.forEach(function (s) { if (s !== el.shape && !(el.q === 0 && s === '/')) near(el.tw.slice(), s); });
      for (var i = 0; i < tries.length; i++) {
        var c = tries[i], k = repKey(c);
        if (lib.some(function (x) { return x.tw.join() === c.tw.join() && x.shape === c.shape && repKey(x) === k; }) &&
          !seq.some(function (x) { return repKey(x) === k; })) { c.dd = dd(disc, c); return c; }
      }
      return null;
    }
    // A repeat or look-alike goes only into a feet-to-feet slot of the same direction, so the
    // forward/backward pattern of the routine is kept.
    function addRepeats(seq) {
      var feet = []; seq.forEach(function (el, i) { if (el.from === 'feet' && el.to === 'feet') feet.push(i); });
      var pairs = [];
      feet.forEach(function (i) { feet.forEach(function (j) { if (j > i && seq[i].dir === seq[j].dir) pairs.push([i, j]); }); });
      if (!pairs.length) return null;
      var pr = pairs[Math.floor(r() * pairs.length)], a = pr[0], b = pr[1];
      seq[b] = clone(seq[a]);                                  // a real repeat
      var la = lookAlike(seq[a], seq);
      var spare = feet.filter(function (i) { return i !== a && i !== b && seq[i].dir === seq[a].dir; });
      if (spare.length && la && r() < 0.8) seq[spare[Math.floor(r() * spare.length)]] = la;   // and a look-alike trap
      return seq;
    }
    function passTotal(seq) { return score(disc, seq, { athlete: athlete }).total; }

    // Trampoline: up to half the time (see REAL_SHARE), a real routine whose DD is in the range (and meets the level's requirements).
    if (disc === 'TRA' && !opts.repeats) {
      var draw = r(), fits = realPool().filter(function (els) {
        var sc = score('TRA', els, { athlete: athlete }), t = sc.total;
        if (sc.rows.some(function (rw) { return rw.repeatOf; })) return false;      // a real routine with a repeat: not here
        return t >= lo && t <= hi && (!req || meetsReq(els, req));
      });
      if (draw < Math.min(REAL_SHARE, REAL_SHARE_EACH * fits.length)) {
        meta.passes = [fits[Math.floor(r() * fits.length)].map(clone).map(function (e) { e.dd = dd('TRA', e); return e; })];
        meta.inRange = true; meta.min = opts.min; meta.max = opts.max; meta.pair = false; meta.realPick = true;
        meta.requirements = req ? req.list : null;
        return meta;
      }
    }
    var passes = disc === 'DMT' && opts.pair ? 2 : 1, result = [], allInRange = true;
    for (var p = 0; p < passes; p++) {
      best = null; bestGap = Infinity;
      for (var attempt = 0; attempt < 12000; attempt++) {
        var seq = buildOne();
        if (!seq || !noAccidentalRepeats(seq) || (req && !req.dmt && !meetsReq(seq, req))) continue;
        if (req && req.spotterOnly && seq[0].dir === 'F') continue;
        if (disc === 'TRA' && opts.repeats) { seq = addRepeats(seq); if (!seq) continue; }
        if (realistic && !(realisticOrder(seq, mid) && seq.every(function (e, k) { return realisticAt(e, k, mid); }))) continue;   // repeats and look-alikes too
        if (disc === 'DMT' && p === 1 && opts.repeats) {      // one element of pass 1 comes back in pass 2
          var from1 = Math.floor(r() * 2);
          seq[Math.floor(r() * 2)] = clone(result[0][from1]);
          if (!noAccidentalRepeats(seq)) continue;            // a repeat across the passes, not within one
        }
        if (disc === 'DMT' && !dmtFlows(seq)) continue;       // checked last, so the repeat links up too
        var all = disc === 'DMT' ? result.reduce(function (a, s) { return a.concat(s); }, []).concat(seq) : seq;
        if (disc === 'DMT' && p === 1 && !opts.repeats && !noAccidentalRepeats(all)) continue;
        var t = disc === 'DMT' ? score(disc, all).total - score(disc, all.slice(0, all.length - 2)).total : passTotal(seq);
        var gl = lo, gh = hi;
        if (dmtBand && p === 1) { t = score(disc, all).total; gl = Math.round(dmtBand[0] * 10); gh = Math.round(dmtBand[1] * 10); }   // ALP: combined DD
        var gap = t < gl ? gl - t : t > gh ? t - gh : 0;
        if (gap < bestGap) { best = seq; bestGap = gap; }
        if (gap === 0) break;
      }
      result.push(best);
      if (bestGap) allInRange = false;
    }
    meta.passes = result; meta.inRange = allInRange; meta.min = opts.min; meta.max = opts.max; meta.pair = passes === 2;
    meta.requirements = req ? req.list : null;
    if (dmtBand) { meta.min = dmtBand[0]; meta.max = dmtBand[1]; meta.combined = true; }
    return meta;
  }

  // Score everything in a generated round. DMT repetition runs across both passes (§13.1-13.2).
  function scoreRound(round) {
    if (round.disc === 'TUM') return [scoreTUM(round.passes[0], { athlete: round.athlete })];
    if (round.disc === 'TRA') return [score('TRA', round.passes[0], { athlete: round.athlete })];
    var all = round.passes.reduce(function (a, s) { return a.concat(s); }, []), whole = score('DMT', all);
    return round.passes.map(function (s, p) {
      var rows = whole.rows.slice(p * 2, p * 2 + 2);
      var t = rows.reduce(function (a, rw) { return a + rw.dd; }, 0);
      return { rows: rows, elementTotal: t, bonus: 0, total: t };
    });
  }

  // Read a typed DD code into { q, tw, shape }, or null. "801o", "8-1o", "8 01 o", "12001<", "410" (DMT 5/1 twist).
  function parseCode(str) {
    var t = normCode(str), shape = '';
    if (/[o<\/^]$/.test(t)) { shape = t.slice(-1); t = t.slice(0, -1); }
    if (shape && /^0{0,2}$/.test(t)) return shape === '/' ? null : { q: 0, tw: [0], shape: shape };   // jumps
    if (shape === '^') return null;
    if (!/^\d+$/.test(t)) return null;
    for (var len = 2; len >= 1; len--) {
      if (t.length <= len) continue;
      var q = parseInt(t.slice(0, len), 10), rest = t.slice(len);
      if (q < 1 || q > 16) continue;
      if (q >= 8) {
        if (rest.length !== Math.floor(q / 4)) continue;
        return { q: q, tw: rest.split('').map(Number), shape: shape || 'o' };
      }
      if (len === 2) continue;
      if (q === 7 && rest.length === 2) return { q: q, tw: rest === '00' ? [0] : rest.split('').map(Number), shape: shape || 'o' };   // 710o: half twist in the 1st somersault
      return { q: q, tw: [parseInt(rest, 10)], shape: shape || (parseInt(rest, 10) >= 2 ? '/' : 'o') };
    }
    return null;
  }

  /* ---------- How a DD is worked out ----------
     One line of sums for a skill, e.g. "somersault 1.0 + twist 0.3 + shape bonus 0.2 = 1.5". */
  function explainDD(disc, el) {
    var n = Math.floor(el.q / 4), T = halfTwists(el), total = dd(disc, el), bits = [], shape = el.shape === 'Y' ? '/' : el.shape;
    var twisted = T + ' half twist' + (T > 1 ? 's ' : ' ');
    function add(name, v) { if (v) bits.push(name + ' ' + fmt(v)); }
    function done(ref) { return bits.join(' + ') + (bits.length > 1 || / × /.test(bits[0]) ? ' = ' + fmt(total) : '') + ref; }
    if (disc === 'TUM') {
      if (el.g) return 'No difficulty value (ALP tumbling table)';
      if (el.sp) return ({ '(': 'round-off', F: 'flic-flac', H: 'front handspring', '^': 'whipback' })[el.sp] + ' ' + fmt(total) + ' (§16.1)';
      var plain = { q: el.q, tw: el.tw.map(function () { return 0; }), dir: 'B', shape: 'o' }, base = 5 * n, front = el.dir === 'F' ? n : 0;
      var bonus = !T || n > 1 ? (ddTUM({ q: el.q, tw: plain.tw, dir: 'B', shape: shape }) - ddTUM(plain)) / n : 0;
      add(n === 1 ? 'somersault' : n + ' somersaults', base); add('front', front); add(twisted.trim(), total / n - base - front - bonus); add('shape', bonus);
      if (n > 1) bits = ['(' + bits.join(' + ') + ') × ' + n];
      return done(' (§16.1)');
    }
    if (el.q === 0 && T === 0) return (el.from === 'seat' || el.to === 'seat' ? 'seat skill, no twist ' : 'shape jump ') + fmt(total) + (disc === 'TRA' ? ' (§17.1.2)' : ' (§16.1.2)');
    if (disc === 'TRA') {
      add('somersault', n ? TRA_SOMI[n] + (el.q - 4 * n) : el.q); add('twist', T);
      if (el.q >= 8 && el.dir === 'B') add('backward bonus', el.q >= 16 ? 3 : el.q >= 12 ? 2 : 1);
      if (shape === '<' || shape === '/') add('shape bonus', el.q >= 8 ? n : el.q >= 4 && !T ? 1 : 0);
      add('twist bonus', n === 2 && T > 4 ? T - 4 : n === 3 && T > 2 ? (T - 2) * 2 : n === 4 ? T * 2 : 0);
      return done('');
    }
    if (n < 2) {
      add('somersault', 5 * n); add('twist', n ? dmtSingleTwist(T) : 2 * T);
      if (n && !T && shape !== 'o') add('shape bonus', 1);
      return done('');
    }
    bits.push('(' + fmt(5 * n) + (T ? ' + twist ' + fmt(2 * T) : '') + ') × ' + n);
    add('shape bonus', total - (5 * n + 2 * T) * n);
    return done('');
  }

  /* ---------- Skill lab ----------
     Can a person do this? Up to a quadruple (a triple on tumbling), 5 half twists in any one somersault of a multiple
     and 10 in all. Stops typing slips such as 499 (49 1/2 twists) from playing. */
  function possible(disc, el) {
    if (el.sp) return true;
    var n = Math.floor(el.q / 4), T = halfTwists(el);
    if (n < 1 || n > (disc === 'TUM' ? 3 : 4) || T > 10) return false;
    return n === 1 || el.tw.every(function (t) { return t <= 5; });
  }

  /* Skill lab lists: several codes, feet to feet, played one after another. Forward or backward is worked out: odd half twists
     forward, even backward. */
  // PROGRESSION builds up from a plain somersault to a double-full in, double-full out (owner's order, Dec 2026). 802/ stands in for
  // the straight 811 (811/ is given 802/), and 820/ (full in) leads into the 821s.
  var PROGRESSION = '40o 40< 40/ 41o 41< 41/ 42 43 44 800o 800< 801o 801< 811o 811< 802/ 803o 803< 813o 813< 820/ 821o 821< 821/ 831o 831< 822/ 823o 823< 823/ 833o 833< 833/ 825/ 844/';
  function labList(text) {                                       // { els } or { bad: the code that can't be played }
    var words = String(text || '').trim().split(/[\s,]+/), els = [];
    for (var i = 0; i < words.length; i++) {
      var p = parseCode(words[i]), el = p && { q: p.q, tw: p.tw, dir: halfTwists(p) % 2 ? 'F' : 'B', shape: p.shape, from: 'feet', to: 'feet', level: true };   // level: every skill flies as high, however long the list
      if (!el || p.q % 4 || !possible('TRA', el)) return { bad: words[i] };
      els.push(el);
    }
    return { els: els };
  }
  /* Trampoline Levels 1 to 3: how an athlete at that level goes wrong (outside easy mode). Read from the owner's videos: the same pass done with
     small, medium and large errors, skills marked 0 to 5 tenths, and club routines (Dec 2026). An athlete has their own size of fault,
     SMALL, MEDIUM or LARGE, kept for the whole routine, and each skill is a bit better or worse than that. The faults never change the
     code: a pike with soft knees stays well over 135 degrees at the knee, legs apart stay far from a straddle, every twist is finished.
     Amounts run 0 to about 1 (1: the worst in the large error videos). Used by makeFlight in js/dd-viewer.js. */
  var FORM = { small: 0.28, medium: 0.6, large: 0.95 }, FORM_SHARE = [['small', 0.35], ['medium', 0.4], ['large', 0.25]];
  function levelForm(seed) { var x = rng(seed * 131 + 41)(), i = 0; while (i < 2 && (x -= FORM_SHARE[i][1]) >= 0) i++; return FORM_SHARE[i][0]; }
  function levelFaults(els, seed, form) {
    var r = rng(seed * 137 + 59), size = FORM[form || levelForm(seed)];
    return els.map(function (el) {
      var amt = Math.min(1, size * (0.7 + 0.55 * r())), d = []; for (var i = 0; i < 10; i++) d.push(r());      // all drawn every time, so a routine number keeps its faults
      function some(k, share) { return d[k] < share ? amt * (0.6 + 0.4 * d[k] / share) : 0; }
      var jump = el.q === 0, sault = el.q >= 4, drop = !jump && !sault, up = 0.35 + 0.4 * size;        // up: how often each fault turns up
      var late = d[0] + 0.45 * size;
      return {
        tight: 1 - amt * (0.45 + 0.55 * d[1]),                      // open shapes
        bend: drop ? some(2, up) : 0,                               // bent legs into a drop or out of it
        late: some(3, 0.5) * 0.9,                                   // the twist finishes late
        exec: {
          low: true,                                                // these faults show in jumps and drops too
          kick: late < 0.45 ? 12 : late < 0.8 ? 1 : late < 1.1 ? 2 : late < 1.3 ? 3 : 'never',
          knees: some(4, up) * (jump && (el.shape === '^' || el.shape === '<') ? 0.6 : 1),      // a loose straddle or pike jump must not look like a tuck
          feet: 1.7 * some(5, up), toes: some(6, up), arms: some(7, up),
          hold: jump ? some(8, up) : 0,                             // stays in the shape too long, so it opens late
          pikeDown: sault ? 0.85 * some(8, up) : 0,
          chest: el.to === 'feet' ? (sault ? 26 : drop ? 13 : 9) * some(9, up + 0.25) : 0      // degrees the body leans forward on landing
        }
      };
    });
  }
  /* How long a routine's skills are in the air (trampoline, seconds a skill): real time of flight goes up with the DD. A line through
     3,808 complete routines of DD 6 or more in our results books (World and World Age Group Championships, World Cups, 2022-2026): women
     11.7 s + 0.25 a DD point, men 11.4 s + 0.31, usually within 0.6 s. Easier routines carry on down the same line. */
  function airTime(ddTenths, sex) { var d = Math.max(0, Math.min(200, ddTenths)) / 10; return (sex === 'male' ? 11.4 + 0.31 * d : 11.7 + 0.25 * d) / 10; }
  /* Where the last skill of a double mini or tumbling pass lands (Dec 2026, owner: some in each zone, and some on the track for tumbling).
     Metres: x from the near edge of the landing mat (less than 0 is still on the tumbling track), z off the centre line. The spot is where the
     feet are, kept clear of the lines so the zone is plain to see. Its own random stream, so the pass and the athlete stay as they were for
     a routine number. It changes no DD: the zone is a landing deduction. Zone sizes: Apparatus Norms TRA 2 and 3.
     far: the furthest a jump, single, double or triple can carry, so a small skill never flies the length of the mat. */
  var LANDINGS = {
    DMT: { share: [['A', 0.55], ['B', 0.27], ['C', 0.18]], far: [2.4, 3.6, 4.6, 4.6],
      A: { on: [1.0, 2.9, 0.28] }, B: { short: [0.3, 0.38, 0.4], long: [3.5, 3.7, 0.5], side: [0.8, 2.9, 0.75] }, C: { long: [4.35, 4.6, 0.6], side: [1.0, 3.0, 1.25] } },
    TUM: { share: [['zone', 0.6], ['area', 0.2], ['track', 0.2]], far: [2.0, 2.9, 4.6, 4.6],
      zone: { on: [0.4, 3.6, 0.45] }, area: { long: [4.35, 4.6, 0.6], side: [0.6, 2.8, 1.25] }, track: { on: [-1.5, -0.4, 0.4] } }
  };
  function landingSpot(disc, seed, pass, el) {
    var L = LANDINGS[disc]; if (!L) return null;
    var r = rng(seed * 61 + 17 + pass * 7907), n = Math.floor(el.q / 4), pick = r(), zone = L.share[0][0], sum = 0;
    for (var i = 0; i < L.share.length; i++) { sum += L.share[i][1]; if (pick < sum) { zone = L.share[i][0]; break; } }
    var far = L.far[Math.min(3, n)], ways = Object.keys(L[zone]).filter(function (w) { return w !== 'long' || L[zone].long[1] <= far; });
    var way = ways[Math.floor(r() * ways.length)], b = L[zone][way], hi = Math.min(b[1], far), side = r() < 0.5 ? -1 : 1, across = r();
    return { zone: zone, way: way, x: b[0] + (hi - b[0]) * (r() + r()) / 2, z: side * (way === 'side' ? b[2] : b[2] * across * across) };
  }
  // The progression as a round for the page: always the same skills; the number only picks the athlete.
  function progressionRound(seed, athlete) {
    seed = (seed >>> 0) || 1;
    return { disc: 'TRA', seed: seed, athlete: athlete || (rng(seed)() < 0.5 ? 'female' : 'male'), progression: true, level: 0, routine: 0, repeats: false, passes: [labList(PROGRESSION).els] };
  }

  function fmt(tenths) { return (tenths / 10).toFixed(1); }
  function parseDD(s) {
    var v = parseFloat(String(s || '').replace(',', '.'));
    return isNaN(v) ? null : Math.round(v * 10);
  }

  var API = {
    dd: dd, ddTRA: ddTRA, ddDMT: ddDMT, code: code, codeMatches: codeMatches, normCode: normCode,
    positionsPossible: positionsPossible, repKey: repKey, describe: describe, commonName: commonName,
    library: library, generate: generate, score: score, scoreRound: scoreRound, fmt: fmt, parseDD: parseDD,
    phases: phases, rng: rng, explainDD: explainDD, possible: possible, labList: labList, airTime: airTime, FORM: FORM, levelForm: levelForm, levelFaults: levelFaults, landingSpot: landingSpot, LANDINGS: LANDINGS, PROGRESSION: PROGRESSION, progressionRound: progressionRound, parseCode: parseCode, officialTw: officialTw,
    ALP_TUM: ALP_TUM, GROUND: GROUND, alpPass: alpPass, ddTUM: ddTUM, codeTUM: codeTUM, parseTUM: parseTUM, REAL_TUM: REAL_TUM, realTUM: realTUM,
    alpBand: alpBand, POS_PROFILE: POS_PROFILE, REAL_TRA: REAL_TRA, realRoutine: realRoutine, realMale: realMale, REAL_CLUB: REAL_CLUB, realClub: realClub, readCodes: readCodes, realPool: realPool, realPrior: realPrior, realisticAt: realisticAt, realisticOrder: realisticOrder, isPlainFront: isPlainFront, DMT_PATTERNS: DMT_PATTERNS, TUM_PATTERNS_REAL: TUM_PATTERNS_REAL, REAL_DMT: REAL_DMT, realPass: realPass, alpBandDMT: alpBandDMT, ALP_DMT: ALP_DMT, meetsReq: meetsReq, ALP_REQ: ALP_REQ, ALP_SET: ALP_SET
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.DDRules = API;
})(this);
