/* Difficulty Trainer tests. Expected values are copied from the WGYM TRA Code of Points 2025-2028,
   Part II C (trampoline examples) and Part II I (double mini examples). Run: node tests/dd-run.js */
module.exports = function (D) {
  var out = [];
  function t(name, ok, detail) { out.push({ name: name, ok: !!ok, detail: detail || '' }); }
  function el(q, tw, dir, shape) { return { q: q, tw: tw, dir: dir, shape: shape, from: 'feet', to: 'feet' }; }
  function check(disc, q, tw, dir, shape, want, label) {
    var got = D.dd(disc, el(q, tw, dir, shape));
    t(disc + ' ' + (label || q + tw.join('') + shape + ' ' + dir) + ' = ' + want, got === Math.round(want * 10),
      'got ' + (got / 10).toFixed(1));
  }

  /* ---------- TRA, Part II C ---------- */
  [
    [1, [0], 'F', 'o', 0.1], [1, [0], 'B', '/', 0.1], [1, [1], 'F', '/', 0.2], [1, [2], 'B', '/', 0.3],
    [3, [0], 'F', '/', 0.3], [3, [1], 'F', 'o', 0.4], [3, [0], 'B', '<', 0.3], [3, [1], 'B', '/', 0.4], [3, [2], 'B', '/', 0.5],
    [4, [0], 'F', 'o', 0.5], [4, [0], 'F', '<', 0.6], [4, [0], 'B', '/', 0.6], [4, [1], 'F', 'o', 0.6], [4, [1], 'F', '/', 0.6],
    [4, [1], 'B', '<', 0.6], [4, [3], 'F', '/', 0.8], [4, [5], 'F', '/', 1.0], [4, [7], 'F', '/', 1.2], [4, [9], 'F', '/', 1.4],
    [4, [2], 'B', '/', 0.7], [4, [4], 'B', '/', 0.9], [4, [6], 'B', '/', 1.1], [4, [8], 'B', '/', 1.3],
    [5, [1], 'F', 'o', 0.7], [5, [1], 'F', '/', 0.7], [5, [3], 'F', '/', 0.9], [5, [5], 'F', '/', 1.1],
    [5, [0], 'B', 'o', 0.6], [5, [0], 'B', '<', 0.7], [5, [2], 'B', '/', 0.8], [5, [4], 'B', '/', 1.0],
    [7, [0], 'F', 'o', 0.8], [7, [0], 'F', '<', 0.9],
    // doubles
    [8, [0, 1], 'F', 'o', 1.1], [8, [0, 1], 'F', '/', 1.3], [8, [0, 3], 'F', 'o', 1.3], [8, [0, 3], 'F', '<', 1.5],
    [8, [2, 1], 'F', 'o', 1.3], [8, [2, 3], 'F', 'o', 1.6], [8, [2, 3], 'F', '/', 1.8], [8, [0, 5], 'F', 'o', 1.6],
    [8, [2, 5], 'F', 'o', 2.0], [8, [2, 5], 'F', '/', 2.2], [8, [0, 7], 'F', 'o', 2.0], [8, [0, 7], 'F', '<', 2.2],
    [11, [0, 0], 'F', 'o', 1.3], [11, [0, 0], 'F', '<', 1.5],
    [8, [0, 0], 'B', 'o', 1.1], [8, [0, 0], 'B', '/', 1.3], [8, [1, 1], 'B', 'o', 1.3], [8, [1, 1], 'B', '/', 1.5],
    [8, [0, 2], 'B', 'o', 1.3], [8, [0, 2], 'B', '/', 1.5], [8, [3, 1], 'B', 'o', 1.5], [8, [3, 1], 'B', '<', 1.7],
    [8, [2, 2], 'B', 'o', 1.5], [8, [2, 2], 'B', '/', 1.7], [8, [1, 3], 'B', 'o', 1.5], [8, [1, 3], 'B', '<', 1.7],
    [8, [3, 3], 'B', 'o', 1.9], [8, [3, 3], 'B', '/', 2.1], [8, [1, 5], 'B', 'o', 1.9], [8, [1, 5], 'B', '<', 2.1],
    [8, [3, 5], 'B', 'o', 2.3], [8, [3, 5], 'B', '<', 2.5], [8, [4, 4], 'B', '/', 2.5],
    [8, [1, 7], 'B', 'o', 2.3], [8, [1, 7], 'B', '<', 2.5],
    [11, [1, 0], 'B', 'o', 1.5], [11, [1, 0], 'B', '/', 1.7],
    // triples
    [12, [0, 0, 1], 'F', 'o', 1.7], [12, [0, 0, 1], 'F', '<', 2.0], [12, [0, 0, 3], 'F', 'o', 2.1], [12, [0, 0, 3], 'F', '<', 2.4],
    [12, [2, 0, 1], 'F', 'o', 2.1], [12, [2, 0, 1], 'F', '<', 2.4], [12, [0, 2, 1], 'F', '<', 2.4],
    [12, [2, 0, 3], 'F', 'o', 2.7], [12, [2, 0, 3], 'F', '<', 3.0], [12, [0, 2, 3], 'F', 'o', 2.7], [12, [2, 2, 1], 'F', '<', 3.0],
    [12, [0, 0, 0], 'B', 'o', 1.8], [12, [0, 0, 0], 'B', '<', 2.1], [12, [0, 0, 0], 'B', '/', 2.1],
    [12, [1, 0, 1], 'B', 'o', 2.0], [12, [1, 0, 1], 'B', '<', 2.3], [12, [1, 0, 3], 'B', 'o', 2.6], [12, [1, 0, 3], 'B', '<', 2.9],
    [12, [1, 2, 1], 'B', 'o', 2.6], [12, [1, 2, 1], 'B', '<', 2.9], [12, [2, 2, 2], 'B', 'o', 3.2], [12, [2, 2, 2], 'B', '/', 3.5],
    [12, [3, 0, 3], 'B', 'o', 3.2], [12, [3, 0, 3], 'B', '<', 3.5],
    // quadruples
    [16, [0, 0, 0, 1], 'F', 'o', 2.5], [16, [0, 0, 0, 1], 'F', '<', 2.9], [16, [0, 0, 0, 3], 'F', 'o', 3.1], [16, [0, 0, 0, 3], 'F', '<', 3.5],
    [16, [1, 0, 0, 1], 'B', 'o', 3.1], [16, [1, 0, 0, 1], 'B', '<', 3.5], [16, [1, 0, 0, 3], 'B', 'o', 3.7], [16, [1, 0, 0, 3], 'B', '<', 4.1]
  ].forEach(function (c) { check('TRA', c[0], c[1], c[2], c[3], c[4]); });
  t('TRA seat drop / jumps = 0.1', D.dd('TRA', el(0, [0], 'B', 'o')) === 1);

  /* ---------- DMT, Part II I ---------- */
  [
    [4, [0], 'F', 'o', 0.5], [4, [0], 'F', '<', 0.6], [4, [0], 'B', '/', 0.6], [4, [1], 'F', 'o', 0.7], [4, [1], 'F', '/', 0.7],
    [4, [3], 'F', '/', 1.2], [4, [5], 'F', '/', 1.9], [4, [7], 'F', '/', 2.8],
    [4, [2], 'B', '/', 0.9], [4, [4], 'B', '/', 1.5], [4, [6], 'B', '/', 2.3], [4, [8], 'B', '/', 3.3], [4, [10], 'B', '/', 4.5],
    [8, [0, 1], 'F', 'o', 2.4], [8, [0, 1], 'F', '<', 2.8], [8, [0, 1], 'F', '/', 3.2], [8, [1, 0], 'F', '/', 3.2],
    [8, [2, 1], 'F', 'o', 3.2], [8, [2, 1], 'F', '/', 4.0], [8, [0, 3], 'F', '<', 3.6], [8, [2, 3], 'F', '/', 4.8],
    [8, [0, 5], 'F', 'o', 4.0], [8, [0, 5], 'F', '<', 4.4], [12, [0, 0, 1], 'F', 'o', 5.1], [12, [0, 0, 1], 'F', '<', 5.9],
    [8, [0, 0], 'B', 'o', 2.0], [8, [0, 0], 'B', '<', 2.4], [8, [0, 0], 'B', '/', 2.8], [8, [1, 1], 'B', '/', 3.6],
    [8, [2, 0], 'B', '<', 3.2], [8, [0, 2], 'B', '/', 3.6], [8, [2, 2], 'B', 'o', 3.6], [8, [2, 2], 'B', '/', 4.4],
    [8, [1, 3], 'B', '<', 4.0], [8, [2, 4], 'B', '/', 5.2], [8, [1, 5], 'B', '<', 4.8], [8, [4, 4], 'B', 'o', 5.2], [8, [4, 4], 'B', '/', 6.0],
    [12, [0, 0, 0], 'B', 'o', 4.5], [12, [0, 0, 0], 'B', '<', 5.3], [12, [0, 0, 0], 'B', '/', 6.1],
    [12, [2, 0, 0], 'B', 'o', 5.7], [12, [2, 0, 0], 'B', '<', 6.5], [12, [1, 0, 1], 'B', '<', 6.5], [12, [2, 2, 2], 'B', 'o', 8.1],
    [16, [0, 0, 0, 0], 'B', 'o', 8.0], [16, [0, 0, 0, 0], 'B', '<', 9.6]
  ].forEach(function (c) { check('DMT', c[0], c[1], c[2], c[3], c[4]); });

  /* ---------- Notation and marking ---------- */
  function cm(disc, e, typed, want) {
    t(disc + ' code ' + D.code(disc, e) + ' accepts "' + typed + '" = ' + want, D.codeMatches(disc, e, typed) === want);
  }
  cm('TRA', el(8, [0, 1], 'F', 'o'), '801o', true);
  cm('TRA', el(8, [0, 1], 'F', 'o'), '8 01 o', true);
  cm('TRA', el(8, [0, 1], 'F', 'o'), '8-1o', true);
  cm('TRA', el(8, [0, 1], 'F', 'o'), '801<', false);
  cm('TRA', el(8, [2, 0], 'B', 'o'), '802o', false);
  cm('TRA', el(4, [2], 'B', '/'), '42/', true);
  cm('TRA', el(4, [2], 'B', '/'), '42', true);
  cm('TRA', el(4, [1], 'F', 'o'), '41/', false);
  cm('DMT', el(8, [0, 1], 'F', 'o'), '8–1o', true);
  cm('DMT', el(4, [10], 'B', '/'), '4 10', true);
  cm('DMT', el(12, [0, 0, 0], 'B', '<'), '12---<', true);
  t('TRA code of full-in tuck is 820o', D.code('TRA', el(8, [2, 0], 'B', 'o')) === '820o');
  t('DMT code of half out pike is 801< (0, not a dash)', D.code('DMT', el(8, [0, 1], 'F', '<')) === '801<');
  cm('DMT', el(8, [0, 1], 'F', '<'), '8-1<', true);
  // No shape written means tuck (Part II J)
  cm('TRA', el(8, [0, 1], 'F', 'o'), '801', true); cm('DMT', el(8, [0, 1], 'F', 'o'), '801', true);
  cm('TRA', el(4, [0], 'B', 'o'), '40', true); cm('TRA', el(12, [0, 0, 1], 'F', 'o'), '12001', true);
  cm('TRA', el(8, [0, 1], 'F', '<'), '801', false); cm('TRA', el(8, [0, 1], 'F', '/'), '801', false);
  // Twisting 1 3/4: two phases (§14.5.4), DD 0.9 in Part II J
  t('710o is half in 1 3/4 back, DD 0.9', (function () { var e = D.parseCode('710o'); e.dir = 'B'; return e.tw.join() === '1,0' && D.ddTRA(e) === 9 && D.phases(7) === 2; })());
  t('70o and 700o are the untwisted 1 3/4', D.parseCode('70o').tw.join() === '0' && D.parseCode('700o').tw.join() === '0');
  // Straight full in and full out are different skills; 811/ is given 802/ (owner, Dec 2026)
  t('820/ stays 820/', D.code('TRA', el(8, [2, 0], 'B', '/')) === '820/' && D.code('DMT', el(8, [2, 0], 'B', '/')) === '820/');
  cm('TRA', el(8, [0, 2], 'B', '/'), '811/', true); cm('TRA', el(8, [0, 2], 'B', '/'), '820/', false);
  cm('TRA', el(8, [2, 0], 'B', '/'), '802/', false); cm('TRA', el(8, [2, 0], 'B', '/'), '811/', false);
  t('820/ is not used in made-up routines', ['TRA', 'DMT'].every(function (d) { return !D.library(d).some(function (e) { return D.code(d, e) === '820/'; }); }));
  t('DMT code of double full has no shape', D.code('DMT', el(4, [4], 'B', '/')) === '44');

  function pc(str, want) { var r = D.parseCode(str); t('parseCode "' + str + '"', JSON.stringify(r && [r.q, r.tw, r.shape]) === JSON.stringify(want), JSON.stringify(r)); }
  pc('801o', [8, [0, 1], 'o']); pc('8-1<', [8, [0, 1], '<']); pc('12001o', [12, [0, 0, 1], 'o']); pc('10o', [1, [0], 'o']);
  pc('42/', [4, [2], '/']); pc('410', [4, [10], '/']); pc('16----<', [16, [0, 0, 0, 0], '<']); pc('12/', [1, [2], '/']);
  t('parseCode rejects nonsense', D.parseCode('8x1o') === null && D.parseCode('80o') === null);

  function reps(disc, list) { return D.score(disc, list).rows.map(function (r) { return r.repeatOf ? 1 : 0; }).join(''); }
  // One official code for straight twisting doubles
  t('Official code: 831/ is written 822/', D.code('TRA', el(8, [3, 1], 'B', '/')) === '822/');
  t('Official code: 841/ is written 823/', D.code('TRA', el(8, [4, 1], 'F', '/')) === '823/');
  t('Official code: 824/ is written 833/', D.code('TRA', el(8, [2, 4], 'B', '/')) === '833/');
  t('Official code: 811/ is written 802/', D.code('TRA', el(8, [1, 1], 'B', '/')) === '802/');
  t('Official code: 802/ stays 802/', D.code('TRA', el(8, [0, 2], 'B', '/')) === '802/');
  t('Official code: 803/ is written 821/', D.code('TRA', el(8, [0, 3], 'F', '/')) === '821/');
  t('Official code: 812/ is written 821/', D.code('TRA', el(8, [1, 2], 'F', '/')) === '821/');
  t('Official code: 821/ stays 821/', D.code('TRA', el(8, [2, 1], 'F', '/')) === '821/');
  t('Official code: tucked 803o stays 803o', D.code('TRA', el(8, [0, 3], 'F', 'o')) === '803o');
  t('Repeat: 803/ then 821/', reps('TRA', [el(8, [0, 3], 'F', '/'), el(8, [2, 1], 'F', '/')]) === '01');
  cm('TRA', el(8, [2, 1], 'F', '/'), '803/', true);
  t('Official code: piked 811< stays 811<', D.code('TRA', el(8, [1, 1], 'B', '<')) === '811<');
  t('Repeat: 811/ then 802/', reps('TRA', [el(8, [1, 1], 'B', '/'), el(8, [0, 2], 'B', '/')]) === '01');
  t('Not a repeat: 820/ then 802/ (TRA, DMT)', reps('TRA', [el(8, [2, 0], 'B', '/'), el(8, [0, 2], 'B', '/')]) === '00' && reps('DMT', [el(8, [2, 0], 'B', '/'), el(8, [0, 2], 'B', '/')]) === '00');
  t('Not a repeat: 811< then 802<', reps('TRA', [el(8, [1, 1], 'B', '<'), el(8, [0, 2], 'B', '<')]) === '00');
  // shape jumps
  ['o', '<', '^'].forEach(function (sh) {
    var j = el(0, [0], 'N', sh);
    t('Jump ' + sh + ': code ' + sh + ', TRA and DMT DD 0.1', D.code('TRA', j) === sh && D.dd('TRA', j) === 1 && D.dd('DMT', j) === 1);
    cm('TRA', j, sh, true); cm('TRA', j, '0' + sh, true);
  });
  t('Not a repeat: tuck jump then pike jump', reps('TRA', [el(0, [0], 'N', 'o'), el(0, [0], 'N', '<')]) === '00');
  t('Repeat: straddle jump twice', reps('TRA', [el(0, [0], 'N', '^'), el(0, [0], 'N', '^')]) === '01');
  pc('^', [0, [0], '^']); pc('o', [0, [0], 'o']);
  t('Official code: tucked 831o stays 831o', D.code('TRA', el(8, [3, 1], 'B', 'o')) === '831o');
  cm('TRA', el(8, [2, 2], 'B', '/'), '831/', true);
  cm('TRA', el(8, [2, 2], 'B', '/'), '804/', true);
  cm('TRA', el(8, [2, 2], 'B', '/'), '833/', false);
  t('Repeat: 822/ then 831/', reps('TRA', [el(8, [2, 2], 'B', '/'), el(8, [3, 1], 'B', '/')]) === '01');

  /* ---------- Repetition (TRA §14, DMT §13) ---------- */
  t('Repeat: same skill twice', reps('TRA', [el(8, [0, 0], 'B', '<'), el(8, [0, 0], 'B', '<')]) === '01');
  t('Not a repeat: different shapes of a double (§14.2)', reps('TRA', [el(8, [0, 0], 'B', 'o'), el(8, [0, 0], 'B', '<')]) === '00');
  t('Not a repeat: full in vs full out (§14.3)', reps('TRA', [el(8, [2, 0], 'B', 'o'), el(8, [0, 2], 'B', 'o')]) === '00');
  t('Not a repeat: barani tuck vs straight (§14.5.1)', reps('TRA', [el(4, [1], 'F', 'o'), el(4, [1], 'F', '/')]) === '00');
  t('Repeat: back full in two shapes (§14.5.2, 1 position)', reps('TRA', [el(4, [2], 'B', 'o'), el(4, [2], 'B', '/')]) === '01');
  t('Repeated DD not counted', D.score('TRA', [el(4, [0], 'B', 'o'), el(4, [0], 'B', 'o')]).total === 5);
  var women = [el(12, [0, 0, 0], 'B', 'o'), el(12, [0, 0, 0], 'B', '<'), el(12, [1, 0, 1], 'B', 'o'), el(12, [0, 0, 1], 'F', 'o')];
  t('Women bonus: 4 triples = +0.6 (§17.1.7)', D.score('TRA', women, { athlete: 'female' }).bonus === 6);
  t('Men bonus: 4 triples = 0', D.score('TRA', women, { athlete: 'male' }).bonus === 0);

  /* ---------- Low-level skills and ALP ---------- */
  function lw(q, tw, dir, sh, from, to) { return { q: q, tw: tw, dir: dir, shape: sh, from: from, to: to }; }
  [[lw(0, [0], 'N', '/', 'feet', 'seat'), '00 (seat)', 1], [lw(0, [0], 'N', '/', 'seat', 'feet'), '00 (feet)', 1],
   [lw(0, [1], 'N', '/', 'seat', 'seat'), '01 (swivel)', 1], [lw(0, [1], 'N', '/', 'feet', 'feet'), '01', 1],
   [lw(0, [2], 'N', '/', 'feet', 'feet'), '02', 2], [lw(1, [0], 'F', '/', 'back', 'feet'), '10/ (feet)', 1],
   [lw(1, [1], 'F', '/', 'back', 'feet'), '11/ (feet)', 2], [lw(2, [1], 'F', '/', 'back', 'back'), '21/ (back)', 3]
  ].forEach(function (c) {
    t('Code ' + c[1] + ' and DD ' + c[2] / 10, D.code('TRA', c[0]) === c[1] && D.dd('TRA', c[0]) === c[2], D.code('TRA', c[0]));
  });
  cm('TRA', lw(0, [1], 'N', '/', 'seat', 'seat'), '01 (swivel)', true);
  cm('TRA', lw(0, [1], 'N', '/', 'seat', 'seat'), '01', true);
  cm('TRA', lw(0, [1], 'N', '/', 'seat', 'seat'), '01 (feet)', false);
  cm('TRA', lw(1, [0], 'F', 'o', 'back', 'feet'), '10 (feet)', true);
  [[1, 0.5], [2, 0.8], [3, 1.3]].forEach(function (c) {
    var rd = D.generate({ disc: 'TRA', level: c[0], routine: 1, seed: 3 });
    t('ALP Level ' + c[0] + ' set routine DD ' + c[1], rd.fixed && D.scoreRound(rd)[0].total === c[1] * 10, D.fmt(D.scoreRound(rd)[0].total));
  });
  var reqBad = 0;
  [4, 5, 6, 7].forEach(function (lv) {
    for (var sd = 1; sd <= 15; sd++) {
      var rd = D.generate({ disc: 'TRA', level: lv, routine: 1, seed: sd });
      if (!D.meetsReq(rd.passes[0], D.ALP_REQ[lv]) || !rd.inRange) reqBad++;
    }
  });
  t('ALP Levels 4-7 1st routines meet their requirements and DD', reqBad === 0, reqBad + ' of 60 failed');
  var bandBad = 0;
  [3, 4, 5, 6, 7, 8, 9, 10].forEach(function (lv) {
    for (var sd = 1; sd <= 10; sd++) {
      var rd = D.generate({ disc: 'TRA', level: lv, routine: 2, seed: sd }), b = D.alpBand(lv, rd.athlete), tot = D.scoreRound(rd)[0].total;
      if (tot < b[0] * 10 || tot > b[1] * 10) bandBad++;
    }
  });
  t('ALP 2nd routines within the level DD band', bandBad === 0, bandBad + ' of 80 out of band');

  /* ---------- Generator ---------- */
  var bad = 0, outOfRange = 0;
  for (var s = 1; s <= 60; s++) {
    var lo = 3 + (s % 10), round = D.generate({ disc: 'TRA', min: lo, max: lo + 2, seed: s, repeats: s % 3 === 0 });
    var seq = round.passes[0], pos = 'feet';
    if (seq.length !== 10) bad++;
    var lastDir = 'B';
    seq.forEach(function (e) {
      if (e.from !== pos) bad++; pos = e.to;
      // generated routines alternate; a real routine (realPick) is kept as the athlete did it
      if (!round.realPick && e.q >= 4 && e.from === 'feet' && e.to === 'feet') { if (e.dir === lastDir) bad++; lastDir = e.dir; }
      if (e.q >= 12 && e.shape === '/') bad++;                 // no straight triples
    });
    if (pos !== 'feet') bad++;
    var sc = D.scoreRound(round)[0];
    if (sc.total < lo * 10 || sc.total > (lo + 2) * 10) outOfRange++;
    if (s % 3 === 0 && !sc.rows.some(function (r) { return r.repeatOf; })) bad++;
  }
  t('TRA generator: 10 linked skills, feet to feet, repeat when asked', bad === 0, bad + ' problems');

  /* ---------- Real routines (senior list + club log) ---------- */
  var pool = D.realPool(), rbad = [];
  D.REAL_CLUB.forEach(function (c, i) { if (!D.realClub(i)) rbad.push('cannot read #' + i + ': ' + c); });
  pool.forEach(function (els, i) {
    var p = 'feet';
    if (els.length !== 10) rbad.push(i + ': ' + els.length + ' skills');
    els.forEach(function (e) { if (e.from !== p) rbad.push(i + ': breaks the chain'); p = e.to; if (e.q >= 12 && e.shape === '/') rbad.push(i + ': straight triple'); });
    if (p !== 'feet') rbad.push(i + ': ends on ' + p);
    if (D.code('TRA', els[0]) === '41/' && els[0].dir !== 'F') rbad.push(i + ': barani backward');
  });
  t('real routines: every one reads, 10 skills linked from feet to feet', rbad.length === 0, rbad.slice(0, 3).join('; '));
  t('real routines: club log read (54) and senior list', D.REAL_CLUB.length === 54 && pool.length === D.REAL_TRA.length + 54, pool.length);
  // odd twists go forward, even backward; a 40 before a barani goes backward (back layout, barani)
  var lb = D.readCodes('TRA', '40/ 41/ 40o 41o 40< 41< 42/ 43/ 40/ 800o');
  t('real routines: directions read from the skills around them', lb && lb[0].dir === 'B' && lb[1].dir === 'F' && lb[6].dir === 'B' && lb[7].dir === 'F', lb && lb.map(function (e) { return e.dir; }).join(''));
  var drop = D.readCodes('TRA', '10/>back 10/(feet) 10/>front 10/(feet) 40o 41o 40< 41< 40/ 41/');
  t('real routines: ">back" / ">front" say where a drop lands', drop && drop[0].to === 'back' && drop[2].to === 'front', drop && drop.map(function (e) { return e.to; }).join(','));
  // about half of the generated DD-range routines are a real routine in range; level 1st routines still meet the requirements
  var rp = 0, rin = 0, rq = 0;
  for (var sd = 1; sd <= 200; sd++) {
    var gr = D.generate({ disc: 'TRA', min: 6, max: 10, seed: sd });
    if (gr.realPick) { rp++; var tt = D.scoreRound(gr)[0].total; if (tt >= 60 && tt <= 100) rin++; }
    var g6 = D.generate({ disc: 'TRA', level: 6, routine: 1, seed: sd });
    if (g6.realPick && !D.meetsReq(g6.passes[0], D.ALP_REQ[6])) rq++;
  }
  t('real routines: about half of DD-range routines are real, all in range', rp > 60 && rp < 140 && rin === rp, rp + ' real, ' + rin + ' in range');
  t('real routines: a real 1st routine always meets the level requirements', rq === 0, rq);
  var gen = 0, seen = 0;
  for (var sd2 = 1; sd2 <= 120; sd2++) { var gg = D.generate({ disc: 'TRA', min: 12, max: 14, seed: sd2 }); if (!gg.realPick) { gen++; gg.passes[0].forEach(function (e) { if (D.realPrior(e) > 0.5) seen++; }); } }
  // Shape of the routine (data/dd-real.json): first and last skills carry the most DD, as in real routines
  var sh = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ng = 0, dm = [0, 0], nd = 0;
  for (var s3 = 1; s3 <= 150; s3++) {
    var g3 = D.generate({ disc: 'TRA', min: 7, max: 11, seed: s3 });
    if (!g3.realPick) { ng++; var tt3 = g3.passes[0].reduce(function (a, e) { return a + e.dd; }, 0) || 1; g3.passes[0].forEach(function (e, k) { sh[k] += e.dd / tt3; }); }
    var gd = D.generate({ disc: 'DMT', min: 4, max: 7, seed: s3 });
    gd.passes.forEach(function (ps) { dm[0] += ps[0].dd; dm[1] += ps[1].dd; nd++; });
  }
  var mid = (sh[4] + sh[5] + sh[6] + sh[7]) / 4;
  t('routine shape: first and last trampoline skills are the biggest, like real routines', sh[0] > mid * 1.2 && sh[9] > mid * 1.2, sh.map(function (x) { return (x / ng * 10).toFixed(2); }).join(' '));
  t('routine shape: a double mini dismount carries more DD than the mount', dm[1] > dm[0] * 1.2, dm.join(' / '));
  t('generator favours skills athletes really do (most skills seen in real routines)', gen > 0 && seen / (gen * 10) > 0.7, (seen / (gen * 10)).toFixed(2));
  t('TRA generator: totals in range (DD 3-15)', outOfRange === 0, outOfRange + ' of 60 out of range');
  var dOut = 0;
  for (s = 1; s <= 40; s++) {
    var lo2 = 1 + (s % 8), rd = D.generate({ disc: 'DMT', min: lo2, max: lo2 + 1.5, seed: s, pair: s % 2 === 0, repeats: s % 4 === 0 });
    var sr = D.scoreRound(rd);
    sr.forEach(function (p) { if (p.total < lo2 * 10 || p.total > (lo2 + 1.5) * 10) dOut++; });
    if (rd.pair && rd.repeats && !sr[1].rows.some(function (x) { return x.repeatOf; })) dOut++;
  }
  t('DMT generator: pass totals in range', dOut === 0, dOut + ' passes out of range');
  var flowBad = 0, spotters = 0, mounts = 0;
  for (var fs = 1; fs <= 150; fs++) D.generate({ disc: 'DMT', min: 2.5, max: 9, seed: fs, pair: true }).passes.forEach(function (ps) {
    var a = ps[0], b = ps[1], odd = a.tw.reduce(function (x, y) { return x + y; }, 0) % 2 === 1;
    var need = a.dir === 'B' ? 'F' : a.dir === 'F' && odd ? 'B' : 'F';
    if (b.dir !== need && !(b.dir === 'N' && need === 'F')) flowBad++;
    if (a.dir === 'B') spotters++; if (a.dir === 'F') mounts++;
  });
  t('DMT passes: forward mount (odd halves turn round), or backward spotter then forward dismount (no reverse skills)', flowBad === 0, flowBad + ' passes');
  t('DMT passes include both mounts and spotter passes', spotters > 20 && mounts > 20, mounts + ' mounts, ' + spotters + ' spotters');
  var dirBad = 0;
  ['TRA', 'DMT'].forEach(function (d) { D.library(d).forEach(function (e) {
    var T = e.tw.reduce(function (x, y) { return x + y; }, 0);
    if (e.q >= 4 && T > 0 && (e.dir === 'F') !== (T % 2 === 1)) dirBad++;
  }); });
  var has812 = 0; ['TRA', 'DMT'].forEach(function (d) { D.library(d).forEach(function (e) { if (e.q === 8 && e.tw[0] === 1 && e.tw[1] === 2) has812++; }); });
  var fwdBad = []; ['TRA', 'DMT'].forEach(function (d) { D.library(d).forEach(function (e) {
    var T = e.tw[0] + (e.tw[1] || 0); if (e.q === 8 && T % 2 && T >= 3 && e.tw[0] !== 2 && !(e.tw[0] === 0 && e.tw[1] === 3 && e.shape !== '/')) fwdBad.push(D.code(d, e));
  }); });
  t('Forward twisting doubles are full in, the rest out (821, 823, 825), plus 803 tuck/pike; no 830, 841', fwdBad.length === 0, fwdBad.join(' '));
  t('Official code: straight 834/ is written 825/', D.code('TRA', el(8, [3, 4], 'F', '/')) === '825/');
  var trip = {}; ['TRA', 'DMT'].forEach(function (d) { D.library(d).forEach(function (e) { if (e.q === 12) trip[e.tw.join('')] = 1; }); });
  t('Triples: 12000, 12001, 12201, 12003 forward; 12101, 12301, 12103, 12222 backward', Object.keys(trip).sort().join(' ') === '000 001 003 101 103 201 222 301', Object.keys(trip).join(' '));
  t('Generator never uses 812 (modelled as 821)', has812 === 0, has812 + ' skills');
  t('Forward twisting somersaults have odd half twists, backward even', dirBad === 0, dirBad + ' skills');
  var dmtLv = 0;
  for (var lv = 1; lv <= 10; lv++) ['female', 'male'].forEach(function (a) {
    for (var sd = 1; sd <= 15; sd++) {
      var rr = D.generate({ disc: 'DMT', level: lv, seed: sd, athlete: a }), tt = D.score('DMT', rr.passes[0].concat(rr.passes[1])).total / 10;
      if (rr.passes.length !== 2 || tt < rr.min - 1e-9 || tt > rr.max + 1e-9 || (lv <= 2 && (rr.passes[0][0].dir === 'F' || rr.passes[1][0].dir === 'F'))) dmtLv++;
    }
  });
  t('DMT ALP levels: 2 passes, combined DD in the level band, Levels 1-2 spotter passes only', dmtLv === 0, dmtLv + ' bad');
  t('DMT ALP bands: Level 7 women 6.0-7.9, men 6.7-9.1', D.alpBandDMT(7, 'female').join() === '6,7.9' && D.alpBandDMT(7, 'male').join() === '6.7,9.1');
  var realBad = [];
  D.REAL_TRA.forEach(function (_, i) {
    var els = D.realRoutine(i), sc = D.score('TRA', els, { athlete: 'male' });
    var reps = sc.rows.filter(function (rw) { return rw.repeatOf; }).length;
    if (els.length !== 10 || reps > (D.REAL_TRA[i] === D.REAL_TRA[D.REAL_TRA.length - 1] ? 1 : 0)) realBad.push(i + 1);   // the last (NZL) repeats 03<
    var lastF = null; els.forEach(function (e) { if (e.q >= 4) { if (lastF === e.dir && !(e.dir === 'B' && D.REAL_TRA[i].indexOf(' b') > 0)) realBad.push((i + 1) + ' alt'); lastF = e.dir; } });
    if (els[0].dir !== 'F') realBad.push((i + 1) + ' start');
  });
  t('Real senior routines: 10 skills, no repeats (NZL has one), start forward, alternate', realBad.length === 0, realBad.join(' '));
  t('Real routine shorthand: 001< is 12001<, 31< is 831<, 1/ is 41/', D.code('TRA', D.realRoutine(0)[0]) === '12001<' && D.code('TRA', D.realRoutine(0)[3]) === '831<' && D.code('TRA', D.realRoutine(3)[6]) === '41/');
  var jcTRA = [8.1, 12.5, 12.7, 15.1, 14.9, 15.1, 14.9, 16.6, 16.6, 16.6, 17.1, 17.4, 17.5, 18.7, 17.9], jcBad = [];
  jcTRA.forEach(function (w, k) {
    var tot = D.realRoutine(12 + k).reduce(function (a, e) { return a + D.ddTRA(e); }, 0) / 10;
    if (Math.abs(tot - w) > 1e-9) jcBad.push('tra-' + (k + 1) + ' ' + tot);
  });
  t('Judge course 2024 TRA routines: DD totals match the videos (tra-08 shows 16.5 but its DDs add to 16.6)', jcBad.length === 0, jcBad.join(' '));
  // World Cup men's qualification routines (owner's DD sheets): men's triple bonus as written on each sheet, and the
  // Spanish routine's DD as the owner added it (17.9)
  var wc = [], wcBad = [];
  D.REAL_TRA.forEach(function (_, i) { if (D.realMale(i)) wc.push(i); });
  wc = wc.slice(2);   // the first two men's routines are from the judge course's execution videos, not the World Cup
  var wcBonus = [0.9, 0.3, 0.6, 0, 0.3, 0.6, 0, 0, 1.2, 0, 0, 0];
  wc.forEach(function (i, k) { var sc = D.score('TRA', D.realRoutine(i), { athlete: 'male' }); if (sc.bonus / 10 !== wcBonus[k]) wcBad.push((i + 1) + ': bonus ' + sc.bonus / 10); });
  // Execution-video routines: read from the movement, so there is no on-screen DD to match: these pin the totals
  var ex = [16.6, 14.9, 9.7, 15.1, 18.4], exBad = [], exAt = D.REAL_TRA.length - 17;
  ex.forEach(function (w, k) { var tt = D.score('TRA', D.realRoutine(exAt + k), {}).total / 10; if (Math.abs(tt - w) > 1e-9) exBad.push((k + 1) + ': ' + tt); });
  t('Execution-video routines: DD totals', exBad.length === 0, exBad.join('; '));
  var bk = D.realRoutine(exAt + 2);
  t('"b0/" reads as a backward single straight after a backward skill', bk[5].dir === 'B' && bk[6].dir === 'B' && D.code('TRA', bk[6]) === '40/' && bk[7].dir === 'F' && bk[8].dir === 'B');
  t('No real routine or pass is listed twice', [D.REAL_TRA, D.REAL_TUM].every(function (l) { return l.every(function (x, i) { return l.indexOf(x) === i; }); }));
  var spn = D.score('TRA', D.realRoutine(wc[9]), { athlete: 'male' }).total / 10;
  if (Math.abs(spn - 17.9) > 1e-9) wcBad.push('SPN ' + spn);
  t('World Cup men\'s routines: 12, bonus as on the sheets, SPN 17.9', wc.length === 12 && wcBad.length === 0, wc.length + ' ' + wcBad.join('; '));
  var wcMale = 0;
  for (var ws = 1; ws <= 300; ws++) { var wg = D.generate({ disc: 'TRA', real: true, seed: ws }); if (D.realMale(wg.real - 1) && wg.athlete !== 'male') wcMale++; }
  t('World Cup men\'s routines are always shown on a male figure', wcMale === 0, wcMale + ' bad');
  var repPick = 0;
  for (var rp = 1; rp <= 300; rp++) { var g2 = D.generate({ disc: 'TRA', min: 17, max: 22, seed: rp, athlete: 'male' }); if (g2.realPick && D.score('TRA', g2.passes[0]).rows.some(function (rw) { return rw.repeatOf; })) repPick++; }
  t('A real routine with a repeat is never picked for a DD range', repPick === 0, repPick + ' picked');
  var rr1 = D.generate({ disc: 'TRA', real: true, seed: 7 });
  t('Real routine mode returns one of the routines', rr1.real >= 1 && rr1.passes[0].length === 10 && rr1.fixed);
  ['TRA', 'DMT'].forEach(function (d) {
    var set = {}; D.library(d).forEach(function (e) { var T = e.tw[0] + (e.tw[1] || 0); if (e.q === 8 && T >= 3 && T <= 5) set[e.tw.join('') + e.shape] = 1; });
    var got = Object.keys(set).sort().join(' ');
    t(d + ' doubles with 1 1/2 to 2 1/2 twists: 803o/<, 821, 823; backward 813o/<, 831o/<, 822o, 822/ (no 812, 814, 822<)',
      got === ['03<', '03o', '13<', '13o', '21/', '21<', '21o', '22/', '22o', '23/', '23<', '23o', '31<', '31o'].sort().join(' '), got);
  });
  var dmtReal = 0;
  for (var rs = 1; rs <= 40; rs++) {
    var rd = D.generate({ disc: 'DMT', real: true, seed: rs }), all2 = rd.passes[0].concat(rd.passes[1]);
    if (rd.passes.length !== 2 || D.score('DMT', all2).rows.some(function (rw) { return rw.repeatOf; })) dmtReal++;
    rd.passes.forEach(function (ps) { if (ps[1].dir !== (ps[0].dir === 'F' && ps[0].tw.reduce(function (a, b) { return a + b; }, 0) % 2 ? 'B' : 'F')) dmtReal++; });
  }
  t('Real DMT passes: two passes, dismount follows the mount (or spotter), no repeats', dmtReal === 0, dmtReal + ' bad');
  var sn = 0, sDbl = 0, sFwd = 0, sTri = 0;
  for (var ss = 1; ss <= 120; ss++) D.generate({ disc: 'DMT', min: 7, max: 11, seed: ss }).passes.forEach(function (ps) {
    sn++; if (ps[0].q >= 8) sDbl++; if (ps[0].dir === 'F') sFwd++; if (ps[1].q === 12) sTri++;
  });
  t('Senior DMT passes: double/triple mounts, mostly forward, some triple dismounts', sDbl / sn > 0.9 && sFwd / sn > 0.75 && sTri / sn > 0.15,
    Math.round(100 * sDbl / sn) + '% dbl mounts, ' + Math.round(100 * sFwd / sn) + '% fwd, ' + Math.round(100 * sTri / sn) + '% triple dismounts');
  // Tumbling (CoP Part II K / §16.1)
  var tumP = function (c) { return c.split(' ').map(D.parseTUM); };
  var tumEx = [['(', 1], ['F', 1], ['^', 2], ['-o', 5], ['--o', 20], ['--<', 22], ['--/', 24], ['---o', 45]];
  t('Tumbling codes are shown with 0, dashes still read', D.codeTUM(D.parseTUM('--/')) === '00/' && D.codeTUM(D.parseTUM('.-o')) === '.0o' && D.codeMatches('TUM', D.parseTUM('00/'), '--/') && D.codeMatches('TUM', D.parseTUM('--/'), '00/'));
  t('Tumbling: 20/ and 02/ differ, 11/ is given 02/', reps('TUM', [D.parseTUM('20/'), D.parseTUM('02/')]) === '00' && reps('TUM', [D.parseTUM('02/'), D.parseTUM('11/')]) === '01' &&
    D.codeTUM(D.parseTUM('11/')) === '02/' && D.codeMatches('TUM', D.parseTUM('02/'), '11/') && !D.codeMatches('TUM', D.parseTUM('02/'), '20/'));
  var tumBad = tumEx.filter(function (e) { return D.ddTUM(D.parseTUM(e[0])) !== e[1]; });
  t('Tumbling element DDs match the CoP table', tumBad.length === 0, JSON.stringify(tumBad.map(function (e) { return e[0] + '=' + D.ddTUM(D.parseTUM(e[0])); })));
  var tumTot = [3.6, 4.7, 5.9, 5.7, 7.3, 8.3, 8.5, 9.3, 9.7, 9.0, 11.5, 11.2, 11.6, 11.4, 3.2, 5.7, 6.5, 6.9, 9.3], tumOff = [];
  D.REAL_TUM.forEach(function (c, i) {
    var sc = D.score('TUM', tumP(c), {}); if (sc.total !== Math.round(tumTot[i] * 10)) tumOff.push(c + ' ' + sc.total + ' vs ' + tumTot[i]);
  });
  t('Real tumbling passes: the 14 JC24 ones match the video DDs, the last 5 add up', tumOff.length === 0, tumOff.join('; '));
  var tumBand = 0;
  [[1.5, 3.5], [3.5, 6], [6, 9], [9, 12.5]].forEach(function (b) {
    for (var ts = 1; ts <= 20; ts++) {
      var g = D.generate({ disc: 'TUM', min: b[0], max: b[1], seed: ts }), tt = D.score('TUM', g.passes[0], { athlete: g.athlete }).total / 10;   // the total shown, bonus included
      if (g.passes[0].length !== 8 || tt < b[0] - 1e-9 || tt > b[1] + 1e-9) tumBand++;
    }
  });
  t('Generated tumbling passes have 8 elements and land in the preset band', tumBand === 0, tumBand + ' bad');
  var ff = tumP('( F --/ ^ ^ F --< F'), wB = D.score('TUM', ff, { athlete: 'female' }).total, mB = D.score('TUM', ff, { athlete: 'male' }).total;
  t('Tumbling bonus: women +1.0 for a 2nd element of DD >= 2.0, not men below 4.4', wB - mB === 10, wB + ' vs ' + mB);
  // ALP tumbling Levels 1-3: the set passes, no difficulty for the floor skills, plain names taken as answers
  var lv = {}, lvOk = [1, 2, 3].every(function (l) {
    lv[l] = [1, 2].map(function (r) { var g = D.generate({ disc: 'TUM', level: l, routine: r, seed: 7, min: 9, max: 12, repeats: true, pair: true }); return g.passes.length === 1 && g.passes[0].length === 5 && g.fixed && g.level === l && g.routine === r ? g : null; });
    return lv[l][0] && lv[l][1];
  });
  t('Tumbling Levels 1-3 are the set ALP passes, 5 skills each', lvOk);
  t('Tumbling Levels 1-3 add up to the ALP combined DD (0.0, 0.2, 0.5)', [0, 2, 5].every(function (want, i) {
    return lv[i + 1].reduce(function (a, g) { return a + D.score('TUM', g.passes[0], { athlete: g.athlete }).total; }, 0) === want; }));
  t('Tumbling Level 1 pass 1 in order', lv[1][0].passes[0].map(D.codeTUM).join(', ') === 'Forward roll, Forward roll, Jump half turn, Backward roll, Straight jump', lv[1][0].passes[0].map(D.codeTUM).join(', '));
  t('Tumbling Levels: two rolls are not a repeat', reps('TUM', lv[1][0].passes[0]) === '00000' && reps('TUM', lv[3][1].passes[0]) === '00000');
  var says = { FR: ['forward roll', 'FR', 'fwd roll'], BR: ['Backward Roll', 'br', 'back roll'], CW: ['cartwheel', 'CW', 'cart'], HR: ['handstand forward roll', 'HS roll', 'handstand to forward roll', 'handstand', 'kick to handstand forward roll'],
    JS: ['straight jump', 'jump', 'sj'], JT: ['jump 1/2 turn', 'half turn', 'jump half twist'], JO: ['jump half turn step out', '1/2 turn step-out', 'half turn'] }, sayBad = [];
  Object.keys(says).forEach(function (g) {
    says[g].forEach(function (s) { if (!D.codeMatches('TUM', { g: g }, s)) sayBad.push(g + ': ' + s); });
    Object.keys(says).forEach(function (o) { if (o !== g && !(/^J[TO]$/.test(g) && /^J[TO]$/.test(o)) && D.codeMatches('TUM', { g: o }, says[g][0])) sayBad.push(says[g][0] + ' taken as ' + o); });
    if (D.codeMatches('TUM', { g: g }, '') || D.codeMatches('TUM', { g: g }, '(')) sayBad.push(g + ' takes a blank or (');
  });
  ['ro', 'Round off', 'round-off', '('].forEach(function (s) { if (!D.codeMatches('TUM', { sp: '(' }, s)) sayBad.push('( ' + s); });
  ['flic', 'flip', 'flic-flac', 'F'].forEach(function (s) { if (!D.codeMatches('TUM', { sp: 'F' }, s)) sayBad.push('F ' + s); });
  t('Tumbling Levels: plain skill names are marked right, and only for their own skill', !sayBad.length, sayBad.join('; '));
  // Levels 1 to 3 on trampoline: the athlete's own size of fault
  var forms = { small: 0, medium: 0, large: 0 }; for (var fs = 1; fs <= 2000; fs++) forms[D.levelForm(fs)]++;
  t('Level faults: small, medium and large athletes all turn up', forms.small > 600 && forms.small < 800 && forms.medium > 700 && forms.medium < 900 && forms.large > 420 && forms.large < 580, JSON.stringify(forms));
  var l1 = D.generate({ disc: 'TRA', level: 1, routine: 1, seed: 9 }).passes[0], codes = l1.map(function (e) { return D.code('TRA', e); }).join(' '), fa = D.levelFaults(l1, 9);
  t('Level faults: the same for a routine number, one for each skill, and the skills are untouched', fa.length === l1.length && JSON.stringify(fa) === JSON.stringify(D.levelFaults(l1, 9)) && codes === l1.map(function (e) { return D.code('TRA', e); }).join(' '));

  t('Same seed gives the same routine', JSON.stringify(D.generate({ disc: 'TRA', min: 8, max: 10, seed: 42 })) ===
    JSON.stringify(D.generate({ disc: 'TRA', min: 8, max: 10, seed: 42 })));
  return out;
};
