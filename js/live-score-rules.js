/* ==========================================================================
   LIVE SCORE - the parts of a trampoline score as the routine goes on (Judge Education Designer, "Live score").
   Individual trampoline: Score = E (max 20) + H (max 10) + DD + ToF (TRA 17.2.9.1, before any penalties).
   Pure sums, no page code, so tests/live-score-run.js can check them. Needs js/judgle-rules.js and js/dd-rules.js.

   - Everything counts UP: after 4 skills the most E can be is 8 (4 skills x 2), so a routine that stops early already
     shows the right score (TRA 19.7: the maximum mark is the number of skills performed).
   - One judge's deductions count twice. On a panel, E is the two middle deductions added together (TRA 17.2.3.2).
   - A repeated skill's DD is not counted (TRA 14.1).
   - A part shows only when every skill done has its value, and the total only when all four parts show.
   Not included: penalties, and the DD bonus for extra skills of 1080 degrees or more (TRA 17.1.7).
   ========================================================================== */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var R = node ? require('./judgle-rules.js') : root.JudgleRules;
  var DD = node ? require('./dd-rules.js') : root.DDRules;

  var DISC = 'TRP';                        // trampoline only for now
  var JUDGE_COUNT = 2;                     // one judge's deduction counts twice
  var TOF_MIN = 300, TOF_MAX = 3000;       // thousandths of a second for one skill: anything else is a typing slip
  var FLASH_SEC = 0.6;                     // how long a new number stays coloured

  var lib = null, cache = {};
  function available(disc) { return disc === DISC; }

  /* What was typed in a DD box -> { v: tenths, key: which skill it is }, or null when it can't be read.
     Takes a DD code (42/, 801<, 8-1<), a code without its somersault count (001< for 12001<, 01< for 801<), or a plain DD (1.1). */
  function readDD(text) {
    var s = String(text || '').trim();
    if (!s) return null;
    if (Object.prototype.hasOwnProperty.call(cache, s)) return cache[s];
    var out = null, m = s.match(/^(\d)[.,](\d)$/);
    if (m) out = { v: Number(m[1]) * 10 + Number(m[2]), key: null };
    else {
      // Shorthand without the somersault count: 001< is 12001<, 01< is 801<, 1/ is 41/. Only when the code as typed isn't a
      // skill (30/ stays a 3/4 back); 0 then a digit and a shape is always a double, as jumps with a twist have no shape.
      var t = DD.normCode(s), digits = t.replace(/[o<\/]$/, ''), full = { 1: '4', 2: '8', 3: '12' }[digits.length];
      var short = /^\d{1,3}$/.test(digits) && t !== digits && full ? full + t : '';
      out = short && /^0\d$/.test(digits) ? fromCode(short) : fromCode(s) || (short ? fromCode(short) : null);
    }
    return (cache[s] = out);
  }
  function fromCode(s) {
    lib = lib || DD.library('TRA');
    var hits = lib.filter(function (el) { return DD.codeMatches('TRA', el, s); });
    var feet = hits.filter(function (el) { return el.from === 'feet' && el.to === 'feet'; });
    var el = (feet.length ? feet : hits)[0] || null;
    if (!el) { var p = DD.parseCode(s); if (p) el = { q: p.q, tw: p.tw, shape: p.shape || 'o', dir: 'N', from: 'feet', to: 'feet' }; }
    return el ? { v: DD.dd('TRA', el), key: DD.repKey(el) } : null;
  }

  /* One skill's time of flight -> thousandths of a second, or null. */
  function readTof(text) {
    var s = String(text === null || text === undefined ? '' : text).trim().replace(',', '.').replace(/\s*s$/i, '');
    if (!/^\d?\.?\d+$/.test(s)) return null;
    var ms = Math.round(parseFloat(s) * 1000);
    return ms >= TOF_MIN && ms <= TOF_MAX ? ms : null;
  }
  // A pasted list (spaces, commas or new lines between values).
  function splitList(text) { return String(text || '').split(/[\s,;]+/).filter(Boolean).slice(0, R.maxSkills(DISC)); }
  function fmtTof(ms) { return ms === null ? '–' : (ms / 1000).toFixed(ms % 10 ? 3 : 2); }

  function zone(id) { for (var i = 0; i < R.HD_CELLS.length; i++) if (R.HD_CELLS[i].id === id) return R.HD_CELLS[i]; return null; }

  /* How many skills are done at time t (each counts from the moment its deduction was entered). */
  function doneAt(data, t, ended) {
    if (ended) return data.skillsPerformed;
    var n = 0;
    for (var i = 0; i < data.skillsPerformed; i++) if (data.skillTimestamps[i] > 0 && data.skillTimestamps[i] <= t) n = i + 1;
    return n;
  }

  /* The parts after n skills, in thousandths (null = not every skill has a value). */
  function partsAfter(data, n, landed) {
    var r = R.computeRoutine(DISC, n, data.skillDeductions, landed ? data.landingDeduction : 0);
    var e = Math.round(r.netScore * 10) * 100 * JUDGE_COUNT, h = n * 1000, tof = 0, dd = 0, seen = {};
    for (var i = 0; i < n; i++) {
      var z = zone((data.skillHD || [])[i]), t = readTof((data.skillToF || [])[i]), d = readDD((data.skillDDs || [])[i]);
      if (h !== null) h = z ? h - Math.round(z.value * 1000) : null;
      if (tof !== null) tof = t === null ? null : tof + t;
      if (dd !== null) {
        if (!d) dd = null;
        else if (!d.key || !seen[d.key]) { dd += d.v * 100; if (d.key) seen[d.key] = true; }
      }
    }
    return { n: n, landed: !!landed, e: e, h: h, tof: tof, dd: dd, total: h === null || tof === null || dd === null ? null : e + h + tof + dd };
  }

  /* Which parts can be shown for the whole routine: a part with a gap anywhere stays off the video from the start. */
  function ready(data) {
    var a = partsAfter(data, data.skillsPerformed, false);
    return { h: a.h !== null, tof: a.tof !== null, dd: a.dd !== null, all: a.total !== null };
  }

  function at(data, t, ended) {
    var n = doneAt(data, t, ended);
    var landed = R.isLandingActive(DISC, data.skillsPerformed) && n === data.skillsPerformed && (ended || (data.landingTimestamp > 0 && t >= data.landingTimestamp));
    var p = partsAfter(data, n, landed);
    p.show = ready(data);
    var since = n ? data.skillTimestamps[n - 1] : -1;
    if (landed && data.landingTimestamp > 0) since = data.landingTimestamp;
    p.fresh = !ended && n > 0 && t - since < FLASH_SEC;
    return p;
  }

  // The cells to draw, left to right: [{ id, label, text }].
  function cells(p) {
    var out = [{ id: 'e', label: 'E-SCORE', text: (p.e / 1000).toFixed(1) }];
    if (p.show.h) out.push({ id: 'h', label: 'HD', text: (p.h / 1000).toFixed(1) });
    if (p.show.tof) out.push({ id: 'tof', label: 'ToF', text: fmtTof(p.tof) });
    if (p.show.dd) out.push({ id: 'dd', label: 'DD', text: (p.dd / 1000).toFixed(1) });
    if (p.show.all) out.push({ id: 'total', label: 'TOTAL', text: (p.total / 1000).toFixed(p.total % 10 ? 3 : 2) });
    return out;
  }

  var API = { available: available, readDD: readDD, readTof: readTof, splitList: splitList, fmtTof: fmtTof, zone: zone,
    doneAt: doneAt, partsAfter: partsAfter, ready: ready, at: at, cells: cells };
  if (node) module.exports = API; else root.LiveScore = API;
})(this);
