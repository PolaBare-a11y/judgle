/* Qira HD Simulator, Timing practice tests. Run: node tests/qira-run.js */
'use strict';
const Q = require('../js/qira-rules.js'), L = Q.LIMITS;
let pass = 0, fail = 0;
const ok = (name, good, detail) => { good ? pass++ : fail++; if (!good) console.log('FAIL ' + name + (detail ? '  -> ' + detail : '')); };

// Routines that stop early are off for now (owner, 26 Dec 2026)
ok('every routine is 10 skills and one out-bounce', Array.from({ length: 5000 }, () => Q.makeRound()).every(r => r.skills === 10 && r.contacts.length === r.first + 11));

// Made-up routines stay inside the limits, with the ones that stop early switched on
L.shortChance = 0.25;
const N = 20000, seen = { warm: new Set(), skills: new Set() }; let short = 0, shapes = true, jump = 0, far = 0, off = 0, spots = 0;
for (let i = 0; i < N; i++) {
  const r = Q.makeRound(); seen.warm.add(r.warmups); seen.skills.add(r.skills); if (r.skills < 10) short++;
  r.contacts.forEach((c, j) => { spots++; if (Math.abs(c.x) > 107) far++; if (Math.abs(c.x) > 214 || Math.abs(c.y) > 107) off++; if (j) jump = Math.max(jump, Math.abs(c.x - r.contacts[j - 1].x)); });
  const phases = r.contacts.map(c => c.phase[0]).join('');
  if (!new RegExp('^w{' + (r.warmups + 1) + '}r{' + r.skills + '}e{' + (r.skills === 10 ? '1' : '2,3') + '}$').test(phases) || r.contacts[r.first].n !== 1 || r.contacts[r.first].phase !== 'routine') shapes = false;
  if (!r.contacts.every((c, j) => (j === r.contacts.length - 1 ? c.ms === 0 : c.ms >= 900 && c.ms <= 1700)) || r.contacts[r.first - 1].ms !== 1700) shapes = false;
}
const list = s => [...s].sort((a, b) => a - b).join();
ok('3 to 8 warm-up jumps', list(seen.warm) === '3,4,5,6,7,8', list(seen.warm));
ok('10 skills, or 4 to 9', list(seen.skills) === '4,5,6,7,8,9,10', list(seen.skills));
ok('about 1 in 4 stop early', Math.abs(short / N - 0.25) < 0.02, short / N);
ok('warm-ups, skills, out-bounces in order; one out-bounce after 10 skills; skills last 1.7 s', shapes);

ok('travel is gentle: on the bed, rarely in the end zones, never end to end', !off && far / spots < 0.02 && jump <= 125, [off, far / spots, jump].join());
const R10 = { skills: 10 }, R6 = { skills: 6 }, C = (phase, n) => ({ phase, n });
ok('skill count under the athlete', [Q.skillLabel(R10, C('warmup', 2), C('warmup', 3)), Q.skillLabel(R10, C('warmup', 4), C('routine', 1)), Q.skillLabel(R10, C('routine', 9), C('routine', 10)),
  Q.skillLabel(R10, C('routine', 10), C('extra', 1)), Q.skillLabel(R10, C('extra', 1)), Q.skillLabel(R6, C('routine', 6), C('extra', 1)), Q.skillLabel(R6, C('extra', 2))].join('|') ===
  'Warm-up|Skill 1 of 10|Skill 10 of 10|Out-bounce|Finished: 10 of 10|Stopped after 6 of 10|Stopped after 6 of 10');

// The simulator's own limits on the arrow keys (getShiftBounds / refreshReviewCalculations in js/qira.js)
const clamp = v => { v.count = Math.max(1, Math.min(10, v.total, v.count)); v.start = Math.max(0, Math.min(v.total - v.count, v.start)); return v; };
const KEYS = { Left: v => v.start--, Right: v => v.start++, Up: v => v.count++, Down: v => v.count-- };
const HOW = { once: 1, twice: 2 };
const moves = text => [...text.matchAll(/(Left|Right|Up|Down) (once|twice|(\d+) times)/g)].map(m => [m[1], HOW[m[2]] || +m[3]]);

// Every warm-up count, routine length, out-bounce count, press time and Review time: doing what the coach says always works
let tried = 0, worst = '', longest = 0;
for (let w = L.warmupMin; w <= L.warmupMax; w++) for (let skills = L.shortMin; skills <= 10; skills++) for (let outs = 0; outs <= L.outMax; outs++) {
  const first = w + 1, total = first + skills + outs;
  for (let at = 1; at <= total; at++) for (const style of ['shift first', 'count first', 'held']) {
    tried++;
    const v = clamp({ start: at, count: Math.min(10, total - at) || 1, first, skills, total, offset: Q.pressOffset({ first }, at) });
    let done = false;
    if (style === 'held') {                                   // Confirm straight away, then follow the one full instruction
      const text = Q.reviewText(v, true); longest = Math.max(longest, text.length);
      for (const [key, n] of moves(text)) for (let i = 0; i < n; i++) { KEYS[key](v); clamp(v); }
      done = Q.fix(v).ok;
    } else {
      if (style === 'count first') while (v.count !== skills) { KEYS[v.count > skills ? 'Down' : 'Up'](v); clamp(v); }
      for (let i = 0; i < 40 && !done; i++) {                 // read the strip, press once, read it again
        const text = Q.reviewText(v, false), m = moves(text)[0]; longest = Math.max(longest, text.length);
        const c = m ? m[0] : v.count > skills ? 'Down' : v.count < skills ? 'Up' : null;
        if (!c) { done = Q.fix(v).ok; break; }
        KEYS[c](v); clamp(v);
      }
    }
    if (!done && !worst) worst = JSON.stringify({ w, skills, outs, at, style, v });
  }
}
ok('following the coaching always fixes it (' + tried + ' cases)', !worst, worst);

// Wording
const s = (o) => Object.assign({ start: 6, count: 10, first: 6, skills: 10, total: 18, offset: 0 }, o);
const eq = (name, got, want) => ok(name, got === want, got);
eq('late', Q.reviewText(s({ start: 8, offset: 2 })), 'You pressed 2 skills late. Press Left twice.');
eq('early', Q.reviewText(s({ start: 5, offset: -1 })), 'You pressed 1 jump early. Press Right once.');
eq('missed', Q.reviewText(s({ start: 17, count: 1, offset: 12 })), 'You missed the start. Press Left 11 times.');
eq('early on a short routine: Down has to come first', Q.reviewText(s({ start: 3, skills: 6, total: 14, offset: -3 })), 'You pressed 3 jumps early. Press Down 4 times first, then Right 3 times.');
eq('a wrong count is not given away before Confirm', Q.reviewText(s({ count: 8, skills: 6 })), Q.reviewText(s({})));
eq('after Confirm it is', Q.reviewText(s({ start: 7, count: 8, skills: 6 }), true), 'Not quite. Press Left once, then Down twice.');
eq('spot on', Q.doneText(s({ skills: 6 })), 'Spot on. You started in skill 1 and HD is out of 6.');
eq('fixed', Q.doneText(s({ offset: 3 })), 'Fixed. You pressed 3 skills late. HD is out of 10.');

// Recovery after stopping the recording early
const c = (phase, mine) => ({ phase, mine });
const mine = [c('warmup', true), c('routine', true), c('routine', true), c('extra', true)];
ok('recovered: finds skill 1', Q.findRecovered([c('extra')].concat(mine), 2, 2).first === 2);
ok('recovered: another routine', Q.findRecovered([c('routine')], 2, 0).problem === Q.TEXT.wrongRoutine);
ok('recovered: whole graph left selected, so an earlier routine is counted', Q.findRecovered([c('routine')].concat(mine), 2, 0).problem === Q.TEXT.wrongRoutine);
ok('recovered: cut off', Q.findRecovered(mine.slice(0, 2), 2, 1).problem === Q.TEXT.cutOff);
ok('coaching fits the strip (3 short lines on a phone)', longest <= 110 && Object.values(Q.TEXT).every(t => t.length <= 110), longest);

// Guided
const G = Q.GUIDE, g = Q.makeRound(null, G.round);
ok('guided: always 4 warm-ups, 10 skills and one out-bounce, even with short routines switched on', Array.from({ length: 500 }, () => Q.makeRound(null, G.round)).every(r => r.warmups === 4 && r.skills === 10 && r.contacts.length === 16));
const at = clamp({ start: g.first, count: 10, total: g.contacts.length }), KEY = { up: 'Up', down: 'Down', left: 'Left', right: 'Right' }, seenAt = [];
G.steps.forEach(st => { if (KEY[st.key]) { KEYS[KEY[st.key]](at); clamp(at); seenAt.push((at.start - g.first) + '/' + at.count); } });
ok('guided: fewer, more, left, right, and back where it started', seenAt.join() === '0/9,0/10,-1/10,0/10', seenAt.join());
const turn = ((G.top - 0.24) / 0.76 - 0.12) / 0.76 * 360;   // the drawing's own timing (renderGymnastStage)
ok('guided: slow motion starts a quarter of the way through skill 1', Math.abs((G.slowFrom - 0.24) / 0.76 - 0.25) < 0.01 && G.slowFrom < G.top);
ok('guided: skill 1 stops with the feet at 1:30', Math.abs(turn - 135) < 1, turn);
ok('guided: skill 1 keeps its full time, skills 2 to 10 are quicker', g.contacts[g.first - 1].ms === L.skillMs && g.contacts.slice(g.first, g.first + 9).every(c => c.ms === 1200));
ok('guided: every step names its key', G.steps.every(st => !st.key || new RegExp('press ' + st.key + '\\b', 'i').test(st.text)));
ok('guided: the words fit the strip', G.steps.map(st => st.text).concat(G.saved, G.early, G.recording).every(t => t.length <= 110));

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
