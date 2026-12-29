/* ==========================================================================
   LANDINGS TRAINER, LEARNING FROM MISSES - what is remembered, the plain line ("Zones are good. You often miss the +0.2."),
   which landings Practise my misses gives, and which real video matches a stability deduction.
   Page code is in js/landings.js. Tests: node tests/landings-run.js

   Each part of a ruling has a "kind", named after the panel's answer:
     zone:A          the landing zone (A, B, C on double mini; LZ, LA, TRACK on tumbling)
     change:yes/no   the +0.2 was needed / wasn't needed
     ob:0.1          the outbounce (trampoline)
     stab:0.2        the stability
   ========================================================================== */
(function (root) {
  'use strict';

  var LIMITS = {
    recent: 30,         // the line looks at the last 30 landings in a discipline
    minLandings: 10,    // no line before this many landings
    goodFrom: 10,       // "good" needs this many chances...
    goodShare: 0.9,     // ...and this share right
    oftenMisses: 3,     // "often" needs this many misses...
    oftenShare: 1 / 3,  // ...and this share of the chances
    cleared: 3,         // a miss drops off after this many right in a row
    missShare: 2 / 3    // Practise my misses: share of landings that are a kind you miss (the rest are not, so the answer isn't always the same)
  };
  var DISCIPLINES = ['DMT', 'TUM', 'TRP'];
  var NAMES = { DMT: 'double mini', TUM: 'tumbling', TRP: 'trampoline' };
  var KIND = /^(zone:(A|B|C|LZ|LA|TRACK)|change:(yes|no)|ob:0\.[01]|stab:(0\.[01235]|1\.0))$/;

  /* The parts of one answered landing, each marked right or wrong.
     p: { zone: {you, panel}, change: {you, panel}, outbounce: {you, panel}, stability: {you, panel} }, only the parts that were scored.
     Returns [{ k: kind, ok: 1 or 0, d: -1 too low, 1 too high }]. */
  function marks(p) {
    var out = [];
    function add(kind, part) {
      var ok = part.you === part.panel, m = { k: kind, ok: ok ? 1 : 0 };
      if (!ok && typeof part.you === 'number') m.d = part.you < part.panel ? -1 : 1;
      out.push(m);
    }
    if (p.zone) add('zone:' + p.zone.panel, p.zone);
    if (p.change) add('change:' + (p.change.panel > 0 ? 'yes' : 'no'), p.change);
    if (p.outbounce) add('ob:' + p.outbounce.panel.toFixed(1), p.outbounce);
    if (p.stability) add('stab:' + p.stability.panel.toFixed(1), p.stability);
    return out;
  }

  /* ---- What is kept on the device: for each discipline, the last landings and the kinds still being missed ---- */
  function empty() { return { v: 1, DMT: blank(), TUM: blank(), TRP: blank() }; }
  function blank() { return { last: [], misses: {} }; }

  // Keeps only what this file could have written, so an old or damaged copy never breaks the page.
  function clean(raw) {
    var h = empty();
    if (!raw || typeof raw !== 'object') return h;
    DISCIPLINES.forEach(function (d) {
      var r = raw[d]; if (!r || typeof r !== 'object') return;
      if (Array.isArray(r.last)) {
        h[d].last = r.last.slice(-LIMITS.recent).map(function (pass) {
          return (Array.isArray(pass) ? pass : []).filter(function (m) { return m && KIND.test(m.k); }).map(function (m) {
            var c = { k: m.k, ok: m.ok ? 1 : 0 }; if (!c.ok && (m.d === -1 || m.d === 1)) c.d = m.d; return c;
          });
        }).filter(function (pass) { return pass.length; });
      }
      Object.keys(r.misses && typeof r.misses === 'object' ? r.misses : {}).forEach(function (k) {
        if (KIND.test(k)) h[d].misses[k] = Math.max(0, Math.min(LIMITS.cleared - 1, Math.floor(+r.misses[k]) || 0));
      });
    });
    return h;
  }

  // Adds one landing. A wrong part starts (or restarts) that miss; the third right answer in a row takes it off.
  function addLanding(h, discipline, list) {
    var s = h[discipline];
    if (!s || !list.length) return h;
    s.last = s.last.concat([list]).slice(-LIMITS.recent);
    list.forEach(function (m) {
      if (!m.ok) s.misses[m.k] = 0;
      else if (m.k in s.misses && ++s.misses[m.k] >= LIMITS.cleared) delete s.misses[m.k];
    });
    return h;
  }
  function misses(h, discipline) { return h[discipline] ? Object.keys(h[discipline].misses) : []; }

  /* ---- The plain line. '' when there are too few landings, or nothing stands out: then nothing is shown. ---- */
  function line(h, discipline) {
    var last = h[discipline] ? h[discipline].last : [];
    if (last.length < LIMITS.minLandings) return '';
    var all = [].concat.apply([], last);
    function of(re) { return all.filter(function (m) { return re.test(m.k); }); }
    function wrong(l) { return l.filter(function (m) { return !m.ok; }); }
    function good(l) { return l.length >= LIMITS.goodFrom && (l.length - wrong(l).length) / l.length >= LIMITS.goodShare; }

    var zone = of(/^zone:/), ob = of(/^ob:/), stab = of(/^stab:/);
    var strong = [good(zone) && 'zones', good(ob) && 'outbounces', good(stab) && 'stability'].filter(Boolean);

    var off = wrong(stab), low = off.filter(function (m) { return m.d === -1; }).length, high = off.length - low;
    var weak = [
      [of(/^change:yes$/), 'You often miss the +0.2.'],
      [of(/^change:no$/), 'You often add the +0.2 when it isn\'t needed.'],
      [zone, 'You often pick the wrong zone.'],
      [of(/^ob:0\.1$/), 'You often miss the 0.1 for the outbounce.'],
      [of(/^ob:0\.0$/), 'You often take 0.1 for a clean outbounce.'],
      [stab, low >= 2 * high ? 'You often go too low on stability.' : high >= 2 * low ? 'You often go too high on stability.' : 'You often get stability wrong.']
    ].map(function (w) {
      var off = wrong(w[0]);
      // Once the judge has put it right (off the list of misses), the line stops saying it
      return { n: off.length, share: w[0].length ? off.length / w[0].length : 0, text: w[1], still: off.some(function (m) { return m.k in h[discipline].misses; }) };
    }).filter(function (w) { return w.still && w.n >= LIMITS.oftenMisses && w.share >= LIMITS.oftenShare; })
      .sort(function (a, b) { return b.share - a.share || b.n - a.n; })[0];

    var first = strong.length ? cap(join(strong)) + (strong.length === 1 && strong[0] === 'stability' ? ' is good.' : ' are good.') : '';
    return [first, weak && weak.text].filter(Boolean).join(' ');
  }
  function join(list) { return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ---- Practise my misses ---- */
  var TOPICS = [[/^zone:/, 'zones'], [/^change:/, 'the +0.2'], [/^ob:/, 'outbounces'], [/^stab:/, 'stability']];
  function practiceTitle(kinds) {
    return 'Extra practice on ' + join(TOPICS.filter(function (t) { return kinds.some(function (k) { return t[0].test(k); }); }).map(function (t) { return t[1]; }));
  }
  // What the next landing should be: one of the missed kinds, or (1 in 3) deliberately not that kind.
  function pickTarget(kinds, rand) {
    rand = rand || Math.random;
    return { kind: kinds[Math.floor(rand() * kinds.length)], want: rand() < LIMITS.missShare };
  }
  // kinds: the kinds in a made-up landing. moved: the feet moved (a landing with no +0.2 is only worth practising if they did).
  function fits(kinds, moved, target) {
    var has = kinds.indexOf(target.kind) > -1;
    return target.want ? has && (target.kind !== 'change:no' || moved) : !has;
  }

  /* ---- The real video for a deduction (data/resources.js, "landing"). null when there isn't one. ---- */
  function videoFor(list, discipline, deduction) {
    return (list || []).filter(function (r) {
      return r && r.type === 'video' && r.videoId && r.landing && r.landing.discipline === discipline && r.landing.deduction === deduction;
    })[0] || null;
  }
  function videoWords(discipline, deduction) {
    var what = cap(NAMES[discipline]) + (discipline === 'TRP' ? ' outbounce and stability, ' : ' stability, '), n = deduction ? deduction.toFixed(1) : 'no deduction';
    return { title: 'Watch real landings with ' + n, sub: what + 'on video', caption: what + n };
  }

  var api = { LIMITS: LIMITS, NAMES: NAMES, marks: marks, empty: empty, clean: clean, addLanding: addLanding, misses: misses, line: line,
    practiceTitle: practiceTitle, pickTarget: pickTarget, fits: fits, videoFor: videoFor, videoWords: videoWords };
  root.LandingsRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
