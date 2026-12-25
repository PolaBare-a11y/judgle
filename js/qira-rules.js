/* ==========================================================================
   QIRA TIMING PRACTICE AND GUIDED - the made-up routine, the check on it and the coaching words.
   Page code is in js/qira.js. Tests: node tests/qira-run.js
   ========================================================================== */
(function (root) {
  'use strict';

  var LIMITS = {
    warmupMin: 3, warmupMax: 8,        // warm-up jumps before skill 1
    shortChance: 0,                    // routines that stop early: off for now (0.25 = about 1 in 4)...
    shortMin: 4, shortMax: 9,          // ...after this many skills
    outMin: 2, outMax: 3,              // a routine that stops early dies away in this many low bounces; a full one has one out-bounce
    skillMs: 1700,                     // time from one landing to the next during the routine
    warmupMs: [1150, 1550],            // first and last warm-up jump (they get higher)
    travel: { warmup: [35, 18], routine: [60, 32], extra: [35, 18] }   // most drift per landing in cm: along the bed, across it
  };

  function between(rand, lo, hi) { return lo + Math.floor(rand() * (hi - lo + 1)); }

  /* The next landing: half way back to the cross, plus a small random drift. Both modes use it. */
  function drift(from, phase, rand) {
    var t = LIMITS.travel[phase]; rand = rand || Math.random;
    return { x: Math.round(from.x / 2 + (rand() * 2 - 1) * t[0]), y: Math.round(from.y / 2 + (rand() * 2 - 1) * t[1]) };
  }

  /* A routine is a list of bed contacts, in order. ms = time until the next contact (0: the athlete stops).
     The first contact is the push-off. first = the contact that is the landing of skill 1.
     fixed (Guided): { warmups, skills, skillMs } instead of random ones. skillMs is for skill 2 onwards. */
  function makeRound(rand, fixed) {
    rand = rand || Math.random;
    var L = LIMITS, warmups = fixed ? fixed.warmups : between(rand, L.warmupMin, L.warmupMax);
    var skills = fixed ? fixed.skills : rand() < L.shortChance ? between(rand, L.shortMin, L.shortMax) : 10;
    var outs = skills === 10 ? 1 : between(rand, L.outMin, L.outMax), contacts = [], i;
    for (i = 0; i <= warmups; i++) {
      contacts.push({ phase: 'warmup', n: i, amp: 0.18 + 0.4 * i / warmups, tof: +(1.1 + 0.45 * i / warmups).toFixed(3),
        ms: i === warmups ? L.skillMs : Math.round(L.warmupMs[0] + (L.warmupMs[1] - L.warmupMs[0]) * i / (warmups - 1)) });
    }
    for (i = 1; i <= skills; i++) contacts.push({ phase: 'routine', n: i, amp: 0.62, tof: 0, ms: i === skills ? 1100 : fixed ? fixed.skillMs : L.skillMs });
    for (i = 1; i <= outs; i++) contacts.push({ phase: 'extra', n: i, amp: skills === 10 ? 0.4 : 0.36 - i * 0.09, tof: +(1.12 - i * 0.18).toFixed(3), ms: i === outs ? 0 : 900 });
    // Small drifts that pull back to the cross, so the athlete never flies from one end to the other
    var spot = { x: 0, y: 0 };
    contacts.forEach(function (c) { spot = drift(spot, c.phase, rand); c.x = spot.x; c.y = spot.y; });
    return { warmups: warmups, skills: skills, first: warmups + 1, contacts: contacts };
  }

  /* Where Space was pressed. recorded = contacts already recorded at that moment.
     0 = during skill 1, below 0 = that many jumps early, above 0 = that many skills late. */
  function pressOffset(round, recorded) { return recorded - round.first; }

  /* s: { start, count, first, skills, total } - where the counted window starts, how many skills it holds, and what's right.
     shift: + is Right, - is Left. count: + is Up, - is Down.
     countFirst: the window is too long to move far enough Right until the count comes down. */
  function fix(s) {
    var shift = s.first - s.start, count = s.skills - s.count;
    return { shift: shift, count: count, ok: !shift && !count, countFirst: shift > 0 && count < 0 && s.first + s.count > s.total };
  }

  /* Shown under the athlete. landed = the last contact, next = the one they are in the air for (none: they have stopped) */
  function skillLabel(round, landed, next) {
    if (landed.phase === 'warmup' && next.phase === 'warmup') return 'Warm-up';
    if (next && next.phase === 'routine') return 'Skill ' + next.n + ' of 10';
    return round.skills === 10 && next ? 'Out-bounce' : endLabel(round.skills);
  }
  function endLabel(skills) { return skills === 10 ? 'Finished: 10 of 10' : 'Stopped after ' + skills + ' of 10'; }

  function times(n) { return n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'; }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function press(n, up, down) { return (n > 0 ? up : down) + ' ' + times(Math.abs(n)); }

  function pressWords(offset, skills) {
    if (offset >= skills) return 'You missed the start.';
    if (offset < 0) return 'You pressed ' + plural(-offset, 'jump') + ' early.';
    return offset ? 'You pressed ' + plural(offset, 'skill') + ' late.' : 'Good start.';
  }

  /* Coaching while Review is open. held: Confirm was pressed and something is still wrong, so spell it all out. */
  function reviewText(s, held) {
    var f = fix(s), shift = f.shift && press(f.shift, 'Right', 'Left'), count = f.count && press(f.count, 'Up', 'Down');
    var why = s.recovered ? 'The start is off.' : pressWords(s.offset, s.skills);
    if (held) {
      if (f.ok) return 'That\'s it. Press Space to confirm.';
      return 'Not quite. Press ' + (f.countFirst ? [count, shift] : [shift, count]).filter(Boolean).join(', then ') + '.';
    }
    if (f.countFirst) return why + ' Press ' + count + ' first, then ' + shift + '.';
    if (f.shift) return (s.offset || s.recovered ? why : 'The start has moved.') + ' Press ' + shift + '.';
    // Same words whether the count is right or wrong: spotting it is the judge's job until Confirm
    return (s.recovered ? 'Routine recovered.' : s.offset ? 'Start fixed.' : 'Good start.') + ' Check the skill count, then press Space to confirm.';
  }

  function doneText(s) {
    var out = 'HD is out of ' + s.skills + '.';
    if (s.recovered) return 'Recovered. ' + out + ' Next time, let the athlete finish before you press Space.';
    if (s.offset) return 'Fixed. ' + pressWords(s.offset, s.skills) + ' ' + out;
    return (s.held ? 'Got there. ' : 'Spot on. ') + 'You started in skill 1 and ' + out;
  }

  var TEXT = {
    ready: 'Press Space to start recording. Then watch the athlete.',
    start: 'Press Space during the first skill.',
    routine: 'Press Space when the routine is over.',
    missed: 'The routine is over and Space wasn\'t pressed. Press it twice to open Review.',
    stopped: 'Recording stopped early, so the rest is missing. Confirm this score, then use the backup: ESC 3 times.',
    backup: 'Use the backup: press ESC 3 times. Your routine is the last one. Close the top slider in on it, then OK.',
    wrongRoutine: 'That isn\'t your routine. Press X, then ESC 3 times. Yours is the last one.',
    cutOff: 'Part of your routine is outside the window. Press X, then ESC 3 times and make it wider.',
    other: 'This one isn\'t checked. Press Space to confirm, or X to dismiss.'
  };

  /* Guided: one routine, one step at a time. key = the only key that works in that step (none: just watch).
     The page moves on when the key is pressed, or from a watching step when the athlete gets there. */
  var GUIDE = {
    round: { warmups: 4, skills: 10, skillMs: 1200 },   // skills 2 to 10 are quicker than in Timing practice: nothing to press
    slow: 0.25,        // speed of skill 1 until recording starts...
    slowFrom: 0.43,    // ...from a quarter of the way through the flight (share of the time between two landings; take-off is 0.24)...
    top: 0.548,        // ...to near the top, where the athlete waits for Space with the feet at 1:30 on the clock,
    first: { flips: 1, pose: 'straight' },   // ...in a straight back somersault, so it can't be taken for a warm-up jump
    steps: [
      { id: 'signal', key: 'space', text: 'Press Space as you signal the athlete to start.' },
      { id: 'warmup', text: 'The athlete is warming up. Get ready to press Space in the first skill.' },
      { id: 'record', key: 'space', text: 'This is the first skill. Press Space now to start recording.' },
      { id: 'watch', text: 'Recording. Let the athlete finish all 10 skills.' },
      { id: 'stop', key: 'space', text: 'Skill 10 has landed. Press Space to stop recording.' },
      { id: 'details', key: 'd', text: 'This is Review. Press D to see every skill and the graph.' },
      { id: 'fewer', key: 'down', text: 'The yellow box holds the 10 skills that count. Fewer skills? Press Down.' },
      { id: 'more', key: 'up', text: 'HD is now out of 9. One missing? Press Up to put skill 10 back.' },
      { id: 'left', key: 'left', text: 'Pressed Space a skill late? Left moves the box back one jump. Press Left.' },
      { id: 'right', key: 'right', text: 'Now it starts on a warm-up, as if you pressed early. Press Right to move it forward.' },
      { id: 'save', key: 'space', text: 'Skills 1 to 10 are in the box. Press Space to confirm and save.' }
    ],
    saved: 'Saved. The score and the Log are up to date. Press Space to go again, or try Timing practice.',
    early: 'Not yet. Wait for the first skill, then press Space.',
    recording: 'Not yet. Wait for skill 10 to land, then press Space.'
  };

  /* A recovered window: list of contacts (mine: from the judge's own routine), start: where the judge put skill 1.
     Finds the routine, or says what's wrong. */
  function findRecovered(list, skills, start) {
    var idx = [], at = list[Math.min(start, list.length - 1)];
    list.forEach(function (c, i) { if (c.mine && c.phase === 'routine') idx.push(i); });
    if (!idx.length || !at.mine) return { problem: TEXT.wrongRoutine };
    return idx.length < skills ? { problem: TEXT.cutOff } : { first: idx[0] };
  }

  var api = { LIMITS: LIMITS, TEXT: TEXT, makeRound: makeRound, drift: drift, pressOffset: pressOffset, fix: fix, skillLabel: skillLabel, endLabel: endLabel, reviewText: reviewText, doneText: doneText,
    findRecovered: findRecovered, GUIDE: GUIDE };
  root.QiraRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
