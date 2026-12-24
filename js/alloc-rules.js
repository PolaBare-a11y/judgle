/* ==========================================================================
   JUDGE ALLOCATION RULES - pure functions, no page code. Used by judge-allocation.html
   and by the node tests (tests/alloc-run.js).

   No judge names, emails, nominations or allocations live in this file (the repo is public). They are kept in the
   proxy's storage behind the allocation password and passed in as `register` and `plan`.

   Brevet requirements: WGYM General Judges' Rules, experience needed in a cycle to keep a category. WGYM hasn't set
   the 2025-28 experience for 2029-32 yet, so this uses the current table, as the register does.

   EDIT HERE:
     EVENTS     the 2027 events on the nomination form (dates, disciplines, WGYM event group: 0 = doesn't count)
     REQ        events needed in the cycle to keep each category
     DEF_RULES  pick-list slots (the judges on each list are saved with the plan, not here)
     NOTE_MAX   longest note on one appointment
   ========================================================================== */
(function (root) {
  'use strict';

  var DISCS = ['TRP', 'DMT', 'TUM'];
  var EVENTS = [
    { id: 'usa', n: 'USA Tour', sh: 'USA Tour', p: 'USA · juniors · dates TBC', s: '2027-05-07', e: '2027-05-08', d: DISCS, g: 0 },
    { id: 'baku', n: 'Baku World Cup', sh: 'Baku WC', p: 'Azerbaijan · Olympic qualifier', s: '2027-05-28', e: '2027-05-30', d: DISCS, g: 2 },
    { id: 'metz', n: 'Metz World Cup', sh: 'Metz WC', p: 'France · Olympic qualifier', s: '2027-06-11', e: '2027-06-13', d: ['TRP', 'TUM'], g: 2 },
    { id: 'tt', n: 'Trans-Tasman Cup', sh: 'Trans-Tasman', p: 'New Zealand · NZ Nationals', s: '2027-09-28', e: '2027-10-02', d: DISCS, g: 0 },
    { id: 'ric', n: 'Riccione World Cup', sh: 'Riccione WC', p: 'Italy · Olympic qualifier', s: '2027-10-01', e: '2027-10-03', d: ['TRP'], g: 2 },
    { id: 'cot', n: 'Cottbus World Cup', sh: 'Cottbus WC', p: 'Germany', s: '2027-10-08', e: '2027-10-10', d: ['TRP'], g: 2 },
    { id: 'wch', n: 'World Championships', sh: 'Worlds', p: 'Sofia, Bulgaria', s: '2027-11-10', e: '2027-11-13', d: DISCS, g: 2 },
    { id: 'jwc', n: 'Junior World Championships', sh: 'Junior Worlds', p: 'Sofia, Bulgaria', s: '2027-11-17', e: '2027-11-20', d: DISCS, g: 2, pair: 'wagc' },
    { id: 'wagc', n: 'World Age Group Competitions', sh: 'WAGC', p: 'Sofia, Bulgaria', s: '2027-11-17', e: '2027-11-20', d: DISCS, g: 4, pair: 'jwc' }
  ];
  var EM = {};
  EVENTS.forEach(function (e) { EM[e.id] = e; });
  // To keep a category: events this cycle (t), of which from Groups 1-3 (g13) and from Groups 1-2 (g12).
  var REQ = { 3: { t: 2, g13: 0, g12: 0 }, 2: { t: 3, g13: 2, g12: 0 }, 1: { t: 4, g13: 2, g12: 1 } };
  var DEF_RULES = [
    { id: 'wc', label: 'World Cups, trampoline', ev: ['baku', 'metz', 'ric', 'cot'], d: 'TRP', j: [], on: true },
    { id: 'wch', label: 'World Championships, trampoline', ev: ['wch'], d: 'TRP', j: [], on: true },
    { id: 'jr', label: 'Junior Worlds and WAGC, trampoline', ev: ['jwc', 'wagc'], d: 'TRP', j: [], on: true }
  ];
  var PAST_YEARS = [2025, 2026];      // the cycle's years before the plan's events (past events on a judge's form)
  var NOTE_MAX = 200;                 // characters in a note on one appointment
  var WHY_MAX = 1000;                 // characters in the reason on one event
  // Tags for the owner's plan for the cycle: [id, name]. Which judge has which is kept with the judges, never here.
  var TAGS = [['oly', 'Olympic selection'], ['fig1', 'Cat 1 next cycle'], ['dev', 'Development'], ['keep', 'Maintain accreditation'], ['cat3', 'Reach Cat 3']];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  // res: appointments that are reserves, as { 'event|disc|judge': 1 }.
  // why: the reason for an event's choices, as { event: text }, for the plan by event.
  // rep: replies heard, as { 'event|disc|judge': 'yes' or 'no' }. No entry: not heard yet.
  function defaultSet() { return { groups: {}, slots: {}, res: {}, rep: {}, why: {}, rules: clone(DEF_RULES), nomOnly: true, link: true }; }
  function dates(e) {
    var a = e.s.split('-').map(Number), b = e.e.split('-').map(Number);
    return a[1] === b[1] ? a[2] + '–' + b[2] + ' ' + MON[a[1] - 1] : a[2] + ' ' + MON[a[1] - 1] + ' – ' + b[2] + ' ' + MON[b[1] - 1];
  }
  function cleanTags(a) { return TAGS.map(function (t) { return t[0]; }).filter(function (t) { return (a || []).indexOf(t) > -1; }); }
  function tagName(id) { var t = TAGS.filter(function (x) { return x[0] === id; })[0]; return t ? t[1] : id; }
  function key(e, d) { return e + '|' + d; }
  function short(c, r) { return { t: Math.max(0, r.t - c.t), g13: Math.max(0, r.g13 - c.g13), g12: Math.max(0, r.g12 - c.g12) }; }
  function met(s) { return !s.t && !s.g13 && !s.g12; }
  function sumShort(s) { return s.t || s.g13 || s.g12; }
  function fmt(s) {
    var p = [];
    if (s.t) p.push(s.t + ' more event' + (s.t > 1 ? 's' : ''));
    if (s.g12) p.push(s.g12 + ' at Group 1–2');
    if (s.g13) p.push(s.g13 + ' more at Group 1–3');
    return p.join('; ');
  }
  function overlap(a, b) { return a.s <= b.e && b.s <= a.e; }

  // register: { judges: [{ id, n, f, l, em, b: {TRP,DMT,TUM}, up, note }], hist: [{ j, d, ev, y, g, ap }] }
  // st: { alloc: { 'event|disc': [judgeId] }, noms: { judgeId: { event: [disc or '*'] } }, set }
  function model(register, st) {
    var J = (register && register.judges) || [], H = (register && register.hist) || [];
    var JM = {};
    J.forEach(function (j) { JM[j.id] = j; });
    if (!st.set) st.set = defaultSet();
    if (!st.alloc) st.alloc = {};
    if (!st.noms) st.noms = {};
    if (!st.notes) st.notes = {};

    function grp(id) { var g = st.set.groups && st.set.groups[id]; return g != null ? g : EM[id].g; }
    // A reserve is kept on the event but doesn't fill a slot, count as an event or help keep a category.
    function isRes(e, d, j) { return !!(st.set.res && st.set.res[key(e, d) + '|' + j]); }
    // 'yes', 'no' or ''. A judge who declined stays listed on the event, but for everything else they aren't on it.
    function reply(e, d, j) { return (st.set.rep && st.set.rep[key(e, d) + '|' + j]) || ''; }
    function active(k) { var p = k.split('|'); return (st.alloc[k] || []).filter(function (j) { return reply(p[0], p[1], j) !== 'no'; }); }
    function mains(k) { var p = k.split('|'); return active(k).filter(function (j) { return !isRes(p[0], p[1], j); }); }
    function slotsOf(k) { return Math.max((st.set.slots && st.set.slots[k]) || 1, mains(k).length); }
    // The note on one appointment (event, discipline, judge), or ''.
    function noteFor(e, d, j) { return String(st.notes[key(e, d) + '|' + j] || ''); }
    function hasNoms() { return Object.keys(st.noms).length > 0; }
    function nomFor(j, e, d) { var n = st.noms[j] && st.noms[j][e]; return !!n && (n.indexOf('*') > -1 || n.indexOf(d) > -1); }
    function brevet(j, d) { return (JM[j] && JM[j].b && JM[j].b[d]) || 0; }
    // Their 2027 appointments, without the ones they declined (declined: true gives only those).
    function allocOf(j, declined) {
      var r = [];
      Object.keys(st.alloc).forEach(function (k) {
        if (st.alloc[k].indexOf(j) < 0) return;
        var p = k.split('|');
        var rp = reply(p[0], p[1], j);
        if (EM[p[0]] && (rp === 'no') === !!declined) r.push({ e: p[0], d: p[1], res: isRes(p[0], p[1], j), rep: rp });
      });
      return r.sort(function (a, b) { return EM[a.e].s < EM[b.e].s ? -1 : EM[a.e].s > EM[b.e].s ? 1 : 0; });
    }
    // Appointments that aren't as reserve.
    function judging(j) { return allocOf(j).filter(function (a) { return !a.res; }); }
    // Events that count this cycle (2025-26 plus the plan). cycDisc: in one discipline. cycCount: each event once,
    // however many disciplines they judge at it.
    function cycDisc(j, d) { return hist(j, d).filter(function (h) { return h.g; }).length + judging(j).filter(function (a) { return a.d === d && grp(a.e); }).length; }
    function cycCount(j) {
      var s = {};
      judging(j).forEach(function (a) { if (grp(a.e)) s[a.e] = 1; });
      return eventRows(hist(j).filter(function (h) { return h.g; })).length + Object.keys(s).length;
    }
    // The discipline totals if j were put on e d: [{ d, was, now }] for each that is shown. o.from: the slot they leave
    // ('event|disc'), o.onto: the judge whose place they take.
    function cycIf(j, e, d, o) {
      o = o || {};
      var fp = (o.from || '').split('|'), onto = key(e, d), p = EM[e].pair;
      var res = o.onto ? isRes(e, d, o.onto) : !!o.from && isRes(fp[0], fp[1], j);
      function counts(x) { return judging(j).some(function (a) { return key(a.e, a.d) === x; }); }
      var out = [{ d: d, was: cycDisc(j, d), now: cycDisc(j, d) }];
      if (o.from && counts(o.from) && grp(fp[0])) {
        if (fp[1] !== d) out.push({ d: fp[1], was: cycDisc(j, fp[1]), now: cycDisc(j, fp[1]) });
        out[out.length - 1].now--;
      }
      if (counts(onto) && onto !== o.from && grp(e)) out[0].now--;
      if (grp(e) && !res) out[0].now++;
      // Junior Worlds and WAGC filled together
      if (!o.from && !o.onto && p && st.set.link && grp(p) && EM[p].d.indexOf(d) > -1 && !mains(key(p, d)).length && (st.alloc[key(p, d)] || []).indexOf(j) < 0) out[0].now++;
      return out;
    }
    function evCount(j) { var s = {}; judging(j).forEach(function (a) { s[a.e] = 1; }); return Object.keys(s).length; }
    function hist(j, d) { return H.filter(function (h) { return h.j === j && (!d || h.d === d); }); }
    function missed(j) { return hist(j).length === 0; }
    function cnt(j, d, extraE, skipE, noAlloc) {
      var c = { t: 0, g12: 0, g13: 0 };
      function add(g) { if (!g) return; c.t++; if (g <= 3) c.g13++; if (g <= 2) c.g12++; }
      hist(j, d).forEach(function (h) { add(h.g); });
      if (!noAlloc) judging(j).forEach(function (a) { if (a.d === d && a.e !== extraE && a.e !== skipE) add(grp(a.e)); });
      if (extraE) add(grp(extraE));
      return c;
    }
    function keepStatus(j, d, extraE, skipE) {
      var cat = brevet(j, d);
      if (!cat) return null;
      if (cat === 4) return { cat: cat, none: true };
      var s = short(cnt(j, d, extraE, skipE), REQ[cat]);
      return { cat: cat, met: met(s), s: s };
    }
    function nextStatus(j, d, extraE, skipE) {
      var cat = brevet(j, d);
      if (!cat || cat === 1) return null;
      var s = short(cnt(j, d, extraE, skipE), REQ[cat - 1]);
      return { cat: cat - 1, met: met(s), s: s };
    }
    // k: no (no brevet), c4 (nothing to keep), ok (kept by 2025-26), now (kept with this allocation), short
    function dstat(j, d) {
      var cat = brevet(j, d);
      if (!cat) return { k: 'no' };
      if (cat === 4) return { k: 'c4', cat: cat };
      if (met(short(cnt(j, d, null, null, true), REQ[cat]))) return { k: 'ok', cat: cat };
      var s1 = short(cnt(j, d), REQ[cat]);
      return met(s1) ? { k: 'now', cat: cat } : { k: 'short', cat: cat, s: s1 };
    }
    function needs(j) { return DISCS.some(function (d) { return dstat(j, d).k === 'short'; }); }
    // The other slot this judge is already in on overlapping dates, or ''. Junior Worlds and WAGC in the same
    // discipline run together, so the same judge on both is not a clash.
    // skip: a slot ('event|disc') they are about to leave.
    function clash(j, e, d, skip) {
      var E1 = EM[e], list = allocOf(j);
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        if ((a.e === e && a.d === d) || key(a.e, a.d) === skip) continue;
        if (!overlap(E1, EM[a.e])) continue;
        if (E1.pair === a.e && a.d === d) continue;
        return EM[a.e].sh + ' ' + a.d;
      }
      return '';
    }
    function judgeClashes(j) { return allocOf(j).filter(function (a) { return clash(j, a.e, a.d); }).map(function (a) { return EM[a.e].sh + ' ' + a.d; }); }
    function ruleFor(e, d) { return (st.set.rules || []).filter(function (r) { return r.on && r.d === d && r.ev.indexOf(e) > -1; })[0] || null; }
    // What putting judge j on event e / discipline d does for their category. k: 1 keeps it, 2 still short, 0 neither.
    function effect(j, e, d) {
      var g = grp(e);
      if (reply(e, d, j) === 'no') return { txt: "Doesn't count", long: "Declined: doesn't count as an event", k: 0 };
      if (isRes(e, d, j)) return { txt: "Doesn't count", long: "Reserve: doesn't count as an event", k: 0 };
      if (!g) return { txt: "Doesn't count", long: "Doesn't count towards requirements", k: 0 };
      var k0 = keepStatus(j, d, null, e), k1 = keepStatus(j, d, e);
      if (!k1) return { txt: 'No brevet', long: 'No ' + d + ' brevet', k: 2 };
      function nx() {
        var n0 = nextStatus(j, d, null, e), n1 = nextStatus(j, d, e);
        if (!n1) return '';
        return 'Towards Cat ' + n1.cat + ': ' + (n0.met ? 'already met' : n1.met ? 'met with this' : fmt(n1.s) + ' still');
      }
      if (k1.none) return { txt: 'Cat 4, nothing to keep', long: 'Cat 4, nothing needed to keep it. ' + nx(), k: 0 };
      if (k0.met) { var t = nx(); return { txt: 'Already keeps Cat ' + k0.cat, long: 'Already keeps Cat ' + k0.cat + (t ? '. ' + t : ''), k: 0 }; }
      if (k1.met) return { txt: 'Keeps Cat ' + k1.cat, long: 'This keeps Cat ' + k1.cat, k: 1 };
      return { txt: 'Short: ' + fmt(k1.s), long: 'Still short of keeping Cat ' + k1.cat + ': ' + fmt(k1.s), k: 2 };
    }
    // Higher is a better fit: judges who missed 2025-26 and judges short of their category first, busy judges last.
    function score(j, e, d) {
      var s = 0, g = grp(e);
      if (missed(j)) s += 60;
      var k = keepStatus(j, d);
      if (k && !k.none && !k.met) { s += 25 + k.s.t * 6; if (g && g <= 3 && k.s.g13) s += 10; if (g && g <= 2 && k.s.g12) s += 5; }
      s -= judging(j).length * 30;
      s -= hist(j).length * 4;
      if (e === 'wch') s += (4 - (brevet(j, d) || 4)) * 6;
      if (hasNoms() && nomFor(j, e, d)) s += 15;
      if (JM[j] && JM[j].away) s -= 50;
      return s;
    }
    // Fills empty slots: most important events first, pick lists first, nominated judges only (when there are
    // nominations and "nominated only" is on), never a clash. Returns how many slots it filled.
    function suggest() {
      var n = 0;
      var order = EVENTS.slice().sort(function (a, b) { return ((grp(a.id) || 9) - (grp(b.id) || 9)) || (a.s < b.s ? -1 : a.s > b.s ? 1 : 0); });
      order.forEach(function (e) {
        e.d.forEach(function (d) {
          var k = key(e.id, d), cur = st.alloc[k] || [];
          if (mains(k).length >= ((st.set.slots && st.set.slots[k]) || 1)) return;
          var pool = J.filter(function (j) { return brevet(j.id, d) && cur.indexOf(j.id) < 0 && !clash(j.id, e.id, d); });
          if (hasNoms() && st.set.nomOnly) pool = pool.filter(function (j) { return nomFor(j.id, e.id, d); });
          var r = ruleFor(e.id, d);
          if (r && r.j.length) {
            // Only the pick list, and only those who nominated when "nominated only" is on: otherwise the slot stays empty.
            pool = pool.filter(function (j) { return r.j.indexOf(j.id) > -1; });
          }
          if (e.pair && st.set.link) {
            var pa = mains(key(e.pair, d));
            var same = pa.filter(function (x) { return pool.some(function (j) { return j.id === x; }); })[0];
            if (same) { st.alloc[k] = cur.concat(same); n++; return; }
          }
          if (!pool.length) return;
          pool.sort(function (a, b) { return score(b.id, e.id, d) - score(a.id, e.id, d); });
          st.alloc[k] = cur.concat(pool[0].id); n++;
        });
      });
      return n;
    }
    function counts() {
      var c = { tot: 0, fill: 0, nn: 0, yes: 0, wait: 0, no: 0 };
      EVENTS.forEach(function (e) {
        e.d.forEach(function (d) {
          var k = key(e.id, d), a = active(k);
          c.no += (st.alloc[k] || []).length - a.length;
          a.forEach(function (j) { if (reply(e.id, d, j)) c.yes++; else c.wait++; });
          c.tot += slotsOf(k); c.fill += mains(k).length;
          if (hasNoms()) c.nn += a.filter(function (j) { return !nomFor(j, e.id, d); }).length;
        });
      });
      var mo = J.filter(function (j) { return missed(j.id); });
      c.mo = mo.length;
      c.moLeft = mo.filter(function (j) { return !evCount(j.id); }).length;
      c.nd = J.filter(function (j) { return needs(j.id); }).length;
      c.cl = J.filter(function (j) { return judgeClashes(j.id).length; }).length;
      return c;
    }
    return {
      J: J, JM: JM, H: H, st: st, grp: grp, noteFor: noteFor, isRes: isRes, reply: reply, active: active, mains: mains, slotsOf: slotsOf, hasNoms: hasNoms, nomFor: nomFor, brevet: brevet,
      allocOf: allocOf, evCount: evCount, cycDisc: cycDisc, cycCount: cycCount, cycIf: cycIf, hist: hist, missed: missed, keepStatus: keepStatus, nextStatus: nextStatus,
      dstat: dstat, needs: needs, clash: clash, judgeClashes: judgeClashes, ruleFor: ruleFor, effect: effect, score: score,
      suggest: suggest, counts: counts
    };
  }

  // Drops notes and reserve marks of judges no longer on that event, so an old one can't come back with them later.
  // Returns { notes, res }: whether each changed.
  function tidy(st) {
    function sweep(o) {
      var n = 0;
      Object.keys(o || {}).forEach(function (k) {
        var p = k.split('|');
        if ((st.alloc[key(p[0], p[1])] || []).indexOf(p.slice(2).join('|')) < 0) { delete o[k]; n++; }
      });
      return n > 0;
    }
    var res = sweep(st.set && st.set.res), rep = sweep(st.set && st.set.rep);
    return { notes: sweep(st.notes), res: res || rep };
  }

  /* ---------- Email summary: { text, html } (html is inline-styled so it survives pasting into Outlook or Gmail) ---------- */
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function summary(m, withNoms, dateText, withReplies) {
    var st = m.st, T = [], H = [], cn = m.counts();
    withReplies = withReplies && cn.yes + cn.no > 0;                                // nothing to say until a reply is marked
    var state = withReplies && cn.yes && !cn.wait ? (cn.fill < cn.tot ? 'All replies in, ' + (cn.tot - cn.fill) + ' place' + (cn.tot - cn.fill > 1 ? 's' : '') + ' empty' : 'All accepted') : 'Draft';
    var font = 'font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#141414';
    var line = 'border-bottom:1px solid #dddddd';
    T.push('2027 Australian WGYM judge allocations (' + state.toLowerCase() + ', ' + dateText + ')', '', 'ALLOCATIONS');
    H.push('<div style="' + font + '"><h2 style="font-size:20px;margin:0 0 4px">2027 Australian WGYM judge allocations</h2><p style="margin:0 0 12px;color:#666666">' + state + ', ' + esc(dateText) + '</p>');
    H.push('<table cellpadding="6" style="border-collapse:collapse;' + font + '"><tr style="background:#333333;color:#ffffff"><th align="left">Event</th><th align="left">Dates</th>' +
      DISCS.map(function (d) { return '<th align="left">' + d + '</th>'; }).join('') + '</tr>');
    EVENTS.forEach(function (e, i) {
      var counts = m.grp(e.id) > 0, place = e.p.split(' · ')[0];
      T.push(e.n + ' (' + dates(e) + ', ' + place + ')' + (counts ? '' : " - doesn't count towards requirements"));
      var cells = DISCS.map(function (d) {
        if (e.d.indexOf(d) < 0) return '<span style="color:#999999">–</span>';
        var a = m.active(key(e.id, d));
        var yes = function (j) { return withReplies && m.reply(e.id, d, j) === 'yes'; };
        var nn = function (j) { return withNoms && m.hasNoms() && !m.nomFor(j, e.id, d); };
        var note = function (j) { return m.noteFor(e.id, d, j); };
        var res = function (j) { return m.isRes(e.id, d, j); }, empty = !m.mains(key(e.id, d)).length;
        a = a.filter(function (j) { return !res(j); }).concat(a.filter(res));      // reserves last
        T.push('  ' + d + ': ' + (empty ? 'not allocated' + (a.length ? '; ' : '') : '') + (a.length ? a.map(function (j) { return m.JM[j].n + (res(j) ? ' (reserve)' : '') + (yes(j) ? ' (accepted)' : '') + (nn(j) ? ' (not nominated)' : '') + (note(j) ? ' - ' + note(j) : ''); }).join('; ') : ''));
        var none = '<span style="color:#b3261e">Not allocated</span>';
        return a.length ? (empty ? none + '<br>' : '') + a.map(function (j) {
          return esc(m.JM[j].n) + (res(j) ? ' <span style="color:#666666">(reserve)</span>' : '') + (yes(j) ? ' <span style="color:#1b7f5c">(accepted)</span>' : '') + (nn(j) ? ' <i style="color:#b3261e">(not nominated)</i>' : '') +
            (note(j) ? '<br><span style="color:#666666;font-size:12px">' + esc(note(j)) + '</span>' : '');
        }).join('<br>') : none;
      });
      H.push('<tr style="background:' + (i % 2 ? '#f5f5f5' : '#ffffff') + '"><td style="' + line + '"><b>' + esc(e.n) + '</b><br><span style="color:#666666;font-size:12px">' + esc(place) + (counts ? '' : " · doesn't count") +
        '</span></td><td style="' + line + ';white-space:nowrap">' + dates(e) + '</td>' + cells.map(function (c) { return '<td style="' + line + '">' + c + '</td>'; }).join('') + '</tr>');
    });
    H.push('</table>'); T.push('');
    function sec(title, items) {
      if (!items.length) return;
      T.push(title.toUpperCase()); items.forEach(function (x) { T.push('  - ' + x.t); }); T.push('');
      H.push('<h3 style="font-size:16px;margin:18px 0 6px">' + esc(title) + '</h3><ul style="margin:0;padding-left:20px">' + items.map(function (x) { return '<li>' + x.h + '</li>'; }).join('') + '</ul>');
    }
    function evList(j) { return m.allocOf(j).map(function (a) { return EM[a.e].sh + ' ' + a.d + (a.res ? ' (reserve)' : ''); }).join(', '); }
    if (withReplies) [['Waiting to hear', false], ['Declined', true]].forEach(function (x) {
      sec(x[0], m.J.map(function (j) {
        var l = m.allocOf(j.id, x[1]).filter(function (a) { return x[1] || !a.rep; }).map(function (a) { return EM[a.e].sh + ' ' + a.d + (a.res ? ' (reserve)' : ''); }).join(', ');
        return l && { t: j.n + ': ' + l, h: esc(j.n) + ': ' + esc(l) };
      }).filter(Boolean));
    });
    sec('Judges with no event in 2025–26', m.J.filter(function (j) { return m.missed(j.id); }).map(function (j) {
      var a = evList(j.id), none = !m.evCount(j.id);                                // only a reserve still has no event
      return { t: j.n + ': ' + (none ? 'not allocated' + (a ? ', ' : '') : '') + a, h: esc(j.n) + ': ' + (none ? '<b style="color:#b3261e">not allocated</b>' + (a ? ', ' : '') : '') + esc(a) };
    }));
    sec('Keeps their category with this allocation', m.J.filter(function (j) { return DISCS.some(function (d) { return m.dstat(j.id, d).k === 'now'; }); }).map(function (j) {
      var t = DISCS.filter(function (d) { return m.dstat(j.id, d).k === 'now'; }).map(function (d) { return d + ' Cat ' + j.b[d]; }).join(', ');
      return { t: j.n + ': ' + t, h: esc(j.n) + ': ' + esc(t) };
    }));
    sec('Still short of keeping their category', m.J.filter(function (j) { return m.needs(j.id); }).map(function (j) {
      var t = DISCS.map(function (d) { return { d: d, s: m.dstat(j.id, d) }; }).filter(function (x) { return x.s.k === 'short'; })
        .map(function (x) { return x.d + ' Cat ' + x.s.cat + ' needs ' + fmt(x.s.s); }).join('; ');
      return { t: j.n + ': ' + t, h: esc(j.n) + ': ' + esc(t) };
    }));
    sec('2027 events per judge', m.J.filter(function (j) { return m.evCount(j.id); })
      .sort(function (a, b) { return m.evCount(b.id) - m.evCount(a.id) || (a.n < b.n ? -1 : 1); }).map(function (j) {
        return { t: j.n + ': ' + m.evCount(j.id) + ' (' + evList(j.id) + ')', h: esc(j.n) + ': <b>' + m.evCount(j.id) + '</b> <span style="color:#666666">(' + esc(evList(j.id)) + ')</span>' };
      }));
    var checks = [];
    m.J.forEach(function (j) { var c = m.judgeClashes(j.id); if (c.length) checks.push({ t: j.n + ' clashes: ' + c.join(' and '), h: '<b>' + esc(j.n) + '</b> clashes: ' + esc(c.join(' and ')) }); });
    if (withNoms && m.hasNoms()) EVENTS.forEach(function (e) {
      e.d.forEach(function (d) {
        m.active(key(e.id, d)).forEach(function (j) {
          if (!m.nomFor(j, e.id, d)) checks.push({ t: m.JM[j].n + ' is allocated to ' + e.n + ' ' + d + ' without a nomination', h: esc(m.JM[j].n) + ' is allocated to ' + esc(e.n) + ' ' + d + ' without a nomination' });
        });
      });
    });
    sec('Checks', checks);
    H.push('<p style="color:#666666;font-size:12px;margin-top:16px">Requirements use the current WGYM table for keeping a category. The USA Tour and Trans-Tasman don\'t count.</p></div>');
    return { text: T.join('\n'), html: H.join('') };
  }

  /* ---------- Plan by event: { text, html } ----------
     For each event: who nominated, who was selected (with the note on each), and the reason. Laid out like the owner's
     yearly plan emails. Replies are only mentioned with withReplies. */
  function planSummary(m, dateText, withReplies) {
    var T = [], H = [], st = m.st, why = st.set.why || {}, grey = 'color:#666666', used = {};
    T.push('2027 Australian WGYM judge plan (' + dateText + ')', '');
    H.push('<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#141414"><h2 style="font-size:20px;margin:0 0 4px">2027 Australian WGYM judge plan</h2><p style="margin:0 0 12px;' + grey + '">' + esc(dateText) + '</p>');
    function row(label, text, html) {
      T.push(label + ': ' + text);
      H.push('<p style="margin:4px 0"><b>' + esc(label) + ':</b> ' + (html || esc(text)) + '</p>');
    }
    EVENTS.forEach(function (e) {
      var place = e.p.split(' · ')[0], head = e.n + ' (' + dates(e) + ', ' + place + ')';
      T.push(e.n.toUpperCase() + head.slice(e.n.length));
      H.push('<h3 style="font-size:16px;margin:18px 0 4px;border-bottom:1px solid #dddddd;padding-bottom:3px">' + esc(e.n) + ' <span style="font-weight:400;font-size:13px;' + grey + '">' + dates(e) + ', ' + esc(place) + '</span></h3>');
      var nom = m.J.map(function (j) {
        var n = (st.noms[j.id] || {})[e.id] || [];
        if (!n.length) return '';
        return j.n + (n.indexOf('*') > -1 ? '' : ' (' + e.d.filter(function (d) { return n.indexOf(d) > -1; }).join(', ') + ')');
      }).filter(Boolean);
      row('Nominated', m.hasNoms() ? nom.join(', ') || 'no one' : 'nominations not in yet');
      e.d.forEach(function (d) {
        var k = key(e.id, d), all = st.alloc[k] || [], main = m.mains(k), res = m.active(k).filter(function (j) { return main.indexOf(j) < 0; });
        var no = withReplies ? all.filter(function (j) { return m.reply(e.id, d, j) === 'no'; }) : [];
        var lines = main.map(function (j) { return [j, '']; }).concat(res.map(function (j) { return [j, 'reserve']; })).concat(no.map(function (j) { return [j, 'declined']; })).map(function (x) {
          var j = x[0], tags = [x[1], x[1] !== 'declined' && withReplies && m.reply(e.id, d, j) === 'yes' ? 'accepted' : '', x[1] !== 'declined' && m.hasNoms() && !m.nomFor(j, e.id, d) ? 'did not nominate' : ''].filter(Boolean).join(', ');
          if (x[1] !== 'declined') used[j] = 1;
          var note = m.noteFor(e.id, d, j);
          return { t: m.JM[j].n + (tags ? ' (' + tags + ')' : '') + (note ? ' - ' + note : ''), h: '<b>' + esc(m.JM[j].n) + '</b>' + (tags ? ' <span style="' + grey + '">(' + esc(tags) + ')</span>' : '') + (note ? ' - ' + esc(note) : '') };
        });
        if (!main.length) lines.unshift({ t: 'no one selected', h: '<span style="color:#b3261e">no one selected</span>' });
        row(d, lines.map(function (x) { return x.t; }).join('; '), lines.map(function (x) { return x.h; }).join('<br>'));
      });
      if (why[e.id]) row('Reason', why[e.id], esc(why[e.id]).replace(/\n/g, '<br>'));
      T.push('');
    });
    var left = m.J.filter(function (j) { return st.noms[j.id] && !used[j.id]; });
    if (left.length) {
      T.push('NOMINATED BUT NOT SELECTED FOR ANY EVENT');
      H.push('<h3 style="font-size:16px;margin:18px 0 4px;border-bottom:1px solid #dddddd;padding-bottom:3px">Nominated but not selected for any event</h3><ul style="margin:0;padding-left:20px">');
      left.forEach(function (j) {
        var ev = EVENTS.filter(function (e) { return (st.noms[j.id][e.id] || []).length; }).map(function (e) { return e.sh; }).join(', ');
        T.push('  - ' + j.n + ' (' + ev + ')'); H.push('<li>' + esc(j.n) + ' <span style="' + grey + '">(' + esc(ev) + ')</span></li>');
      });
      H.push('</ul>');
    }
    H.push('</div>');
    return { text: T.join('\n').trim() + '\n', html: H.join('') };
  }

  /* ---------- Nominations spreadsheet ---------- */
  function evMatch(t) {
    t = String(t || '').toLowerCase();
    if (/age group|wagc/.test(t)) return 'wagc';
    if (/(jnr|junior)[^,;\n]*world|world[^,;\n]*(jnr|junior)/.test(t)) return 'jwc';
    if (/baku/.test(t)) return 'baku';
    if (/metz/.test(t)) return 'metz';
    if (/riccione|aere/.test(t)) return 'ric';
    if (/cottbus/.test(t)) return 'cot';
    if (/trans.?tasman|new zealand|\bnzl?\b/.test(t)) return 'tt';
    if (/\busa\b|united states/.test(t)) return 'usa';
    if (/world champ/.test(t)) return 'wch';
    return null;
  }
  var EVRX = /(world age group|wagc|(?:jnr|junior)\s*world\s*championships?|baku|metz|aere|riccione|cottbus|trans.?tasman|usa tour|world championships?)/gi;
  function discs(t) {
    t = String(t || ''); var r = [];
    if (/\b(TRP|TRA|trampoline)\b/i.test(t)) r.push('TRP');
    if (/\b(DMT|double mini)/i.test(t)) r.push('DMT');
    if (/\b(TUM|tumbling)\b/i.test(t)) r.push('TUM');
    if (!r.length && /^(yes|y|x|true|✓|✔|1|selected|checked)$/i.test(t.trim())) r.push('*');
    return r;
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  // A cell naming several events, e.g. "Baku TRP, Junior World Championships DMT"
  function multi(t) {
    t = String(t || '').replace(/\([^)]*\)/g, ' ');
    var out = {}, ms = [], m;
    EVRX.lastIndex = 0;
    while ((m = EVRX.exec(t))) ms.push({ i: m.index, s: m[0] });
    ms.forEach(function (x, i) {
      var id = evMatch(x.s); if (!id) return;
      var seg = t.slice(x.i + x.s.length, i + 1 < ms.length ? ms[i + 1].i : t.length);
      out[id] = uniq((out[id] || []).concat(discs(seg).filter(function (y) { return y !== '*'; })));
    });
    Object.keys(out).forEach(function (id) { if (!out[id].length) out[id] = ['*']; });
    return out;
  }
  function role(h, col) {
    var t = String(h || '').toLowerCase();
    if (/e-?mail/.test(t) && !/kin/.test(t)) return 'email';
    if (/first name/.test(t)) return 'first';
    if (/(last|sur)\s*name/.test(t)) return 'last';
    if (/name/.test(t) && !/club|kin|document|file|photo/.test(t)) return 'name';
    var ev = evMatch(t); if (ev) return 'ev:' + ev;
    if (col.some(function (v) { return Object.keys(multi(v)).length >= 1; })) return 'multi';
    return 'skip';
  }
  function parseCSV(text) {
    text = String(text || '');
    var sep = text.split('\n')[0].indexOf('\t') > -1 ? '\t' : ',', rows = [], row = [], f = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f.replace(/\r$/, '')); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (v) { return String(v).trim(); }); });
  }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z\s-]/g, ' ').split(/\s+/).filter(Boolean); }
  // Email first, then first and last name, then last name alone if only one judge has it.
  function matchJudge(J, name, email) {
    var em = String(email || '').trim().toLowerCase();
    if (em) { var byEm = J.filter(function (x) { return (x.em || []).indexOf(em) > -1; })[0]; if (byEm) return byEm.id; }
    var t = norm(name); if (!t.length) return null;
    var last = t[t.length - 1], last2 = t.slice(-2).join('-'), first = t[0];
    var c = J.filter(function (j) { return (j.l === last || j.l === last2) && (j.f || []).indexOf(first) > -1; });
    if (c.length === 1) return c[0].id;
    c = J.filter(function (j) { return j.l === last || j.l === last2; });
    return c.length === 1 ? c[0].id : null;
  }
  // rows: the sheet as rows of cells. Returns { head, body, roles }.
  function readSheet(rows) {
    if (!rows || rows.length < 2) return null;
    var hi = -1;
    rows.some(function (r, i) { if (r.some(function (v) { return /name|e-?mail/i.test(String(v)); })) { hi = i; return true; } return false; });
    if (hi < 0) hi = 0;
    var head = rows[hi].map(function (v) { return String(v == null ? '' : v); });
    var body = rows.slice(hi + 1).filter(function (r) { return r.some(function (v) { return String(v == null ? '' : v).trim(); }); });
    var roles = head.map(function (h, i) { return role(h, body.map(function (r) { return r[i]; }).slice(0, 30)); });
    return { head: head, body: body, roles: roles };
  }
  // sheet from readSheet (roles may have been changed by hand); manual: { rowIndex: judgeId or null }.
  function readNominations(sheet, J, manual) {
    manual = manual || {};
    return sheet.body.map(function (r, ri) {
      var name = '', first = '', last = '', email = '', nom = {};
      sheet.roles.forEach(function (ro, i) {
        var v = r[i]; if (v == null || String(v).trim() === '') return;
        if (ro === 'name' && !name) name = String(v);
        else if (ro === 'first') first = String(v);
        else if (ro === 'last') last = String(v);
        else if (ro === 'email' && !email) email = String(v);
        else if (ro.indexOf('ev:') === 0) { var id = ro.slice(3), ds = discs(v); if (ds.length) nom[id] = uniq((nom[id] || []).concat(ds)); }
        else if (ro === 'multi') { var mm = multi(v); Object.keys(mm).forEach(function (id2) { nom[id2] = uniq((nom[id2] || []).concat(mm[id2])); }); }
      });
      if (!name) name = [first, last].filter(Boolean).join(' ');
      Object.keys(nom).forEach(function (id) {
        nom[id] = nom[id].filter(function (d) { return d === '*' || EM[id].d.indexOf(d) > -1; });
        if (!nom[id].length) delete nom[id];
      });
      var j = manual[ri] !== undefined ? manual[ri] : matchJudge(J, name, email);
      return { ri: ri, name: name, email: email, j: j, nom: nom };
    });
  }
  function nominationsFrom(rows) {
    var noms = {};
    rows.filter(function (r) { return r.j; }).forEach(function (r) {
      var cur = noms[r.j] || {};
      Object.keys(r.nom).forEach(function (id) { cur[id] = uniq((cur[id] || []).concat(r.nom[id])); });
      noms[r.j] = cur;
    });
    Object.keys(noms).forEach(function (j) { if (!Object.keys(noms[j]).length) delete noms[j]; });
    return noms;
  }

  /* ---------- History ---------- */
  // What changed between two copies of the plan ({ register, alloc, noms, set, notes }), as plain lines for the history.
  var MAX_LINES = 40;
  function describeChanges(was, now) {
    var L = [], names = {}, wr = was && was.register, nr = now.register || { judges: [] };
    if (!wr) {
      var tot = Object.keys(now.alloc || {}).reduce(function (t, k) { return t + now.alloc[k].length; }, 0);
      return ['Plan brought in: ' + nr.judges.length + ' judges, ' + tot + ' allocations'];
    }
    wr.judges.concat(nr.judges).forEach(function (j) { names[j.id] = j.n; });
    function nm(j) { return names[j] || j; }
    function at(k) { var p = k.split('|'); return (EM[p[0]] ? EM[p[0]].sh : p[0]) + ' ' + p[1]; }
    function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
    // Judges
    var W = {}, N = {};
    wr.judges.forEach(function (j) { W[j.id] = j; }); nr.judges.forEach(function (j) { N[j.id] = j; });
    nr.judges.forEach(function (j) {
      var o = W[j.id], c = [];
      if (!o) { L.push(j.n + ' added to the judges'); return; }
      if (o.n !== j.n) c.push('name was ' + o.n);
      DISCS.forEach(function (d) { var a = (o.b || {})[d] || 0, b = (j.b || {})[d] || 0; if (a !== b) c.push(d + ' ' + (a ? 'Cat ' + a : 'none') + ' → ' + (b ? 'Cat ' + b : 'none')); });
      if (!!o.away !== !!j.away) c.push(j.away ? 'not available' : 'available again');
      if (!!o.up !== !!j.up) c.push(j.up ? 'upgrade used' : 'upgrade not used');
      if (!same(cleanTags(o.tags), cleanTags(j.tags))) c.push('plan tags ' + (cleanTags(j.tags).map(tagName).join(', ') || 'none'));
      if (!same(o.em || [], j.em || [])) c.push('email');
      if ((o.note || '') !== (j.note || '')) c.push('note');
      var past = function (r) { return (r.hist || []).filter(function (h) { return h.j === j.id; }).map(function (h) { return [h.ev, h.y, h.d, h.g].join('|'); }).sort(); };
      if (!same(past(wr), past(nr))) c.push('2025–26 events');
      if (c.length) L.push(j.n + ' edited: ' + c.join(', '));
    });
    wr.judges.forEach(function (j) { if (!N[j.id]) L.push(j.n + ' deleted from the judges'); });
    // Allocations: off one event and on another in the same save reads as a move
    var wa = was.alloc || {}, na = now.alloc || {}, ws = was.set || {}, ns = now.set || {}, on = {}, off = {}, order = [];
    function on1(o, k, j) { return (o[k] || []).indexOf(j) > -1; }
    EVENTS.forEach(function (e) {
      e.d.forEach(function (d) {
        var k = key(e.id, d);
        uniq((wa[k] || []).concat(na[k] || [])).forEach(function (j) {
          var a = on1(wa, k, j), b = on1(na, k, j);
          if (a === b) return;
          if (order.indexOf(j) < 0) order.push(j);
          var o = b ? on : off; (o[j] = o[j] || []).push(k);
        });
      });
    });
    function rs(k, j) { return ns.res && ns.res[k + '|' + j] ? ' (reserve)' : ''; }
    order.forEach(function (j) {
      var a = off[j] || [], b = on[j] || [];
      while (a.length && b.length) { var f = a.shift(), t = b.shift(); L.push(nm(j) + ' moved from ' + at(f) + ' to ' + at(t) + rs(t, j)); }
      b.forEach(function (k) { L.push(nm(j) + ' put on ' + at(k) + rs(k, j)); });
      a.forEach(function (k) { L.push(nm(j) + ' taken off ' + at(k)); });
    });
    // Reserve, reply and note on each appointment that is still there
    Object.keys(na).forEach(function (k) {
      na[k].forEach(function (j) {
        var x = k + '|' + j, get = function (o) { return (o && o[x]) || ''; };
        if (on1(wa, k, j) && !!get(ws.res) !== !!get(ns.res)) L.push(nm(j) + (get(ns.res) ? ' made a reserve for ' : ' no longer a reserve for ') + at(k));
        if (get(ws.rep) !== get(ns.rep)) L.push(get(ns.rep) ? nm(j) + (get(ns.rep) === 'yes' ? ' accepted ' : ' declined ') + at(k) : 'Reply cleared for ' + nm(j) + ', ' + at(k));
        if (get(was.notes) !== get(now.notes)) L.push(get(now.notes) ? 'Note for ' + nm(j) + ', ' + at(k) + ': "' + get(now.notes) + '"' : 'Note removed for ' + nm(j) + ', ' + at(k));
      });
    });
    nomChanges(nr.judges, was.noms || {}, now.noms || {}).forEach(function (x) {
      if (x.add.length) L.push(nm(x.j) + ' nominated for ' + x.add.join(', '));
      if (x.drop.length) L.push(nm(x.j) + ' nomination removed: ' + x.drop.join(', '));
    });
    EVENTS.forEach(function (e) {
      var a = (ws.why && ws.why[e.id]) || '', b = (ns.why && ns.why[e.id]) || '';
      if (a !== b) L.push(b ? 'Reason for ' + e.sh + ': "' + (b.length > 200 ? b.slice(0, 199) + '…' : b) + '"' : 'Reason removed for ' + e.sh);
    });
    (ns.rules || []).forEach(function (r) {
      var o = (ws.rules || []).filter(function (x) { return x.id === r.id; })[0], c = [];
      if (!o) return;
      r.j.forEach(function (j) { if (o.j.indexOf(j) < 0) c.push('added ' + nm(j)); });
      o.j.forEach(function (j) { if (r.j.indexOf(j) < 0) c.push('removed ' + nm(j)); });
      if (!!o.on !== !!r.on) c.push(r.on ? 'turned on' : 'turned off');
      if (c.length) L.push('Pick list, ' + r.label + ': ' + c.join(', '));
    });
    EVENTS.forEach(function (e) {
      var g = function (s) { return s.groups && s.groups[e.id] != null ? s.groups[e.id] : e.g; };
      if (g(ws) !== g(ns)) L.push(e.sh + (g(ns) ? ' now counts as Group ' + g(ns) : " now doesn't count"));
    });
    if (L.length > MAX_LINES) L = L.slice(0, MAX_LINES - 1).concat('and ' + (L.length - MAX_LINES + 1) + ' more changes');
    return L;
  }

  /* ---------- One judge's nominations ---------- */
  // The disciplines to offer for each event: those they hold a brevet for, and any already nominated.
  // noms: { event: [disc or '*'] }. '*' is "nominated, no discipline given". Returns [{ e, boxes: [{ d, on }] }].
  function nomBoxes(judge, noms) {
    return EVENTS.map(function (e) {
      var n = (noms && noms[e.id]) || [], any = n.indexOf('*') > -1;
      return { e: e.id, boxes: e.d.filter(function (d) { return judge.b[d] || n.indexOf(d) > -1; }).map(function (d) { return { d: d, on: any || n.indexOf(d) > -1 }; }) };
    });
  }
  // on: { 'event|disc': true } for the ticked boxes. Returns the new { event: [discs] }, or null if there are none left.
  // A '*' stays as it was while all its boxes are still ticked.
  function nomsFromBoxes(judge, noms, on) {
    var out = {};
    nomBoxes(judge, noms).forEach(function (r) {
      var old = (noms && noms[r.e]) || [], ds = r.boxes.map(function (b) { return b.d; }).filter(function (d) { return on[key(r.e, d)]; });
      if (old.indexOf('*') > -1 && ds.length === r.boxes.length) out[r.e] = old.slice();
      else if (ds.length) out[r.e] = ds;
    });
    return Object.keys(out).length ? out : null;
  }
  // What a new nominations list changes: [{ j, add: ['Baku WC TRP'], drop: [] }], in the order of J.
  function nomChanges(J, was, now) {
    function list(n, j) {
      var r = [];
      nomBoxes(j, n).forEach(function (x) { x.boxes.forEach(function (b) { if (b.on) r.push(EM[x.e].sh + ' ' + b.d); }); });
      return r;
    }
    return J.map(function (j) {
      var a = list(was[j.id], j), b = list(now[j.id], j);
      return { j: j.id, add: b.filter(function (x) { return a.indexOf(x) < 0; }), drop: a.filter(function (x) { return b.indexOf(x) < 0; }) };
    }).filter(function (x) { return x.add.length || x.drop.length; });
  }

  /* ---------- Editing one judge ---------- */
  // A judge's past events for the form: one row per event, with the disciplines ticked. Two events with the same name
  // in one year (two World Cups, say) stay as two rows.
  function eventRows(hist) {
    var rows = [];
    hist.forEach(function (h) {
      var r = rows.filter(function (x) { return x.ev === h.ev && x.y === h.y && x.g === h.g && !x.d[h.d]; })[0];
      if (!r) { r = { ev: h.ev, y: h.y, g: h.g, d: {} }; rows.push(r); }
      r.d[h.d] = { ap: !!h.ap };
    });
    return rows;
  }
  function squash(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  // form: { n, em, b: {TRP, DMT, TUM}, up, away, note, rows: from eventRows }. id: null for a new judge.
  // Returns { register, id }, or throws an Error with a plain-English message.
  function saveJudge(register, id, form) {
    var reg = clone(register), n = squash(form.n).slice(0, 80), t = norm(n);
    if (t.length < 2) throw new Error('Type the first and last name.');
    if (reg.judges.some(function (j) { return j.id !== id && norm(j.n).join(' ') === t.join(' '); })) throw new Error('There is already a judge called ' + n + '.');
    var em = uniq(String(form.em || '').toLowerCase().split(/[\s,;]+/).filter(Boolean)).slice(0, 5);
    if (em.some(function (x) { return !/^[^@]+@[^@]+\.[^@]+$/.test(x); })) throw new Error('Check the email address.');
    var hist = [];
    (form.rows || []).forEach(function (r) {
      var ev = squash(r.ev).slice(0, 80), ds = DISCS.filter(function (d) { return r.d[d]; });
      if (!ev && !ds.length) return;                                  // an unused row
      if (!ev) throw new Error('Type the name of each past event, or remove the row.');
      if (!ds.length) throw new Error('Tick at least one discipline for ' + ev + '.');
      ds.forEach(function (d) { hist.push({ d: d, ev: ev, y: +r.y, g: +r.g || 0, ap: !!r.d[d].ap }); });
    });
    var b = {};
    DISCS.forEach(function (d) { b[d] = +(form.b || {})[d] || 0; });
    var old = reg.judges.filter(function (j) { return j.id === id; })[0];
    if (!old) {
      var stem = t.join('-').slice(0, 30), i = 2;
      id = stem;
      while (reg.judges.some(function (j) { return j.id === id; })) id = stem + '-' + i++;
      old = { id: id, f: [], l: '' };
      reg.judges.push(old);
    }
    // Other first names already known for matching nominations (Rob for Robert) are kept.
    if (squash(old.n) !== n) { old.f = uniq([t[0]].concat(old.f || [])).slice(0, 8); old.l = t[t.length - 1]; }
    old.n = n; old.em = em; old.b = b; old.up = !!form.up; old.away = !!form.away; old.tags = cleanTags(form.tags || old.tags); old.note = String(form.note || '').trim().slice(0, 300);
    hist.forEach(function (h) { h.j = id; });
    reg.hist = (reg.hist || []).filter(function (h) { return h.j !== id; }).concat(hist);
    return { register: reg, id: id };
  }
  function dropJudge(register, id) {
    var reg = clone(register);
    reg.judges = reg.judges.filter(function (j) { return j.id !== id; });
    reg.hist = (reg.hist || []).filter(function (h) { return h.j !== id; });
    return reg;
  }

  /* ---------- Restoring a backup ---------- */
  // Returns { register, alloc, noms, set } or throws an Error with a plain-English message.
  function readImport(text) {
    var o;
    try { o = JSON.parse(String(text || '').trim()); } catch (e) { throw new Error("That isn't a Judge Allocation backup."); }
    if (!o || o.kind !== 'judgle-alloc-import') throw new Error("That isn't a Judge Allocation backup.");
    var reg = o.register || {};
    if (!Array.isArray(reg.judges) || !reg.judges.length) throw new Error('It has no judges in it.');
    var judges = reg.judges.filter(function (j) { return j && typeof j.id === 'string' && typeof j.n === 'string'; }).map(function (j) {
      var b = j.b || {};
      return { id: j.id.slice(0, 40), n: j.n.slice(0, 80), f: (j.f || []).map(String).slice(0, 8), l: String(j.l || '').toLowerCase(),
        em: (j.em || []).map(function (x) { return String(x).toLowerCase(); }).slice(0, 5),
        b: { TRP: +b.TRP || 0, DMT: +b.DMT || 0, TUM: +b.TUM || 0 }, up: !!j.up, away: !!j.away, tags: cleanTags(j.tags), note: String(j.note || '').slice(0, 300) };
    });
    var ids = {}; judges.forEach(function (j) { ids[j.id] = 1; });
    var hist = (reg.hist || []).filter(function (h) { return h && ids[h.j] && DISCS.indexOf(h.d) > -1; }).map(function (h) {
      return { j: h.j, d: h.d, ev: String(h.ev || '').slice(0, 80), y: +h.y || 0, g: +h.g || 0, ap: !!h.ap };
    });
    function cleanAlloc(a) {
      var out = {};
      Object.keys(a || {}).forEach(function (k) {
        var p = k.split('|');
        if (!EM[p[0]] || EM[p[0]].d.indexOf(p[1]) < 0 || !Array.isArray(a[k])) return;
        var v = a[k].filter(function (j) { return ids[j]; });
        if (v.length) out[k] = uniq(v);
      });
      return out;
    }
    var set = o.set && typeof o.set === 'object' ? o.set : null;
    var notes = {};
    Object.keys(o.notes && typeof o.notes === 'object' ? o.notes : {}).forEach(function (k) {
      var p = k.split('|');
      if (EM[p[0]] && EM[p[0]].d.indexOf(p[1]) > -1 && ids[p[2]] && typeof o.notes[k] === 'string' && o.notes[k].trim()) notes[k] = o.notes[k].trim().slice(0, NOTE_MAX);
    });
    return { register: { asOf: String(reg.asOf || '').slice(0, 40), judges: judges, hist: hist },
      plan: !!o.alloc, alloc: cleanAlloc(o.alloc), noms: o.noms && typeof o.noms === 'object' ? o.noms : {}, set: set, notes: notes };
  }

  /* A patch can also set a judge's plan tags: { op: 'tag', judge: '<name or id>', tags: ['fig1'] } (replaces the ones they have). */
  /* A patch: small fixes to judges' 2025-26 events without replacing the whole register.
     { kind: 'judgle-alloc-patch', changes: [ { op: 'copy' | 'move', judge: '<name or id>', event: '<event and year, as on the card>',
       from: 'TRP', to: 'DMT' } ] }
     copy adds the same event in another discipline (same group and year); move changes its discipline.
     Returns { register, done: [lines] }. Any change that can't be found stops the whole patch. */
  function readPatch(text, register) {
    var o;
    try { o = JSON.parse(String(text || '').trim()); } catch (e) { o = null; }
    if (!o || o.kind !== 'judgle-alloc-patch' || !Array.isArray(o.changes) || !o.changes.length) throw new Error("That isn't a register patch.");
    var reg = clone(register || { judges: [], hist: [] });
    reg.hist = reg.hist || [];
    function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
    function label(h) { return h.ev + ' ' + h.y; }
    var done = [], errs = [];
    o.changes.forEach(function (c, i) {
      var n = i + 1, op = c && c.op, from = c && String(c.from || '').toUpperCase(), to = c && String(c.to || '').toUpperCase();
      if (op !== 'copy' && op !== 'move' && op !== 'tag') { errs.push('Change ' + n + ': op must be copy, move or tag.'); return; }
      if (op !== 'tag' && (DISCS.indexOf(from) < 0 || DISCS.indexOf(to) < 0 || from === to)) { errs.push('Change ' + n + ': from and to must be two of TRP, DMT, TUM.'); return; }
      var js = reg.judges.filter(function (j) { return j.id === c.judge || norm(j.n) === norm(c.judge); });
      if (!js.length && op === 'tag') { var by = matchJudge(reg.judges, c.judge, ''); js = reg.judges.filter(function (j) { return j.id === by; }); }      // Jen for Jennifer, as for nominations
      if (js.length !== 1) { errs.push('Change ' + n + ': ' + (js.length ? 'more than one judge' : 'no judge') + ' called "' + c.judge + '".'); return; }
      var j = js[0];
      if (op === 'tag') {
        var bad = (c.tags || []).filter(function (t) { return cleanTags([t]).length === 0; });
        if (!Array.isArray(c.tags) || bad.length) { errs.push('Change ' + n + ': unknown tag ' + bad.join(', ') + '.'); return; }
        j.tags = cleanTags(c.tags);
        done.push(j.n + ': ' + (j.tags.map(tagName).join(', ') || 'no tags'));
        return;
      }
      var hs = reg.hist.filter(function (h) { return h.j === j.id && h.d === from && norm(label(h)) === norm(c.event); });
      if (hs.length !== 1) { errs.push('Change ' + n + ': ' + j.n + ' has no ' + from + ' event "' + c.event + '".'); return; }
      var h = hs[0];
      var there = reg.hist.some(function (x) { return x.j === j.id && x.d === to && norm(label(x)) === norm(label(h)); });
      if (op === 'copy') {
        if (there) { done.push(j.n + ': ' + label(h) + ' already in ' + to); return; }
        reg.hist.push({ j: h.j, d: to, ev: h.ev, y: h.y, g: h.g, ap: h.ap });
        done.push(j.n + ': ' + label(h) + ' added to ' + to);
      } else {
        if (there) reg.hist.splice(reg.hist.indexOf(h), 1);
        else h.d = to;
        done.push(j.n + ': ' + label(h) + ' moved from ' + from + ' to ' + to);
      }
    });
    if (errs.length) throw new Error(errs.join(' '));
    return { register: reg, done: done };
  }

  var API = {
    DISCS: DISCS, EVENTS: EVENTS, EM: EM, REQ: REQ, DEF_RULES: DEF_RULES, MON: MON, NOTE_MAX: NOTE_MAX, PAST_YEARS: PAST_YEARS,
    WHY_MAX: WHY_MAX, TAGS: TAGS, tagName: tagName, cleanTags: cleanTags, planSummary: planSummary, defaultSet: defaultSet, dates: dates, key: key, fmt: fmt, sumShort: sumShort, model: model, summary: summary, tidy: tidy,
    evMatch: evMatch, discs: discs, multi: multi, parseCSV: parseCSV, matchJudge: matchJudge, readSheet: readSheet,
    readNominations: readNominations, nominationsFrom: nominationsFrom, readImport: readImport, readPatch: readPatch,
    describeChanges: describeChanges, nomBoxes: nomBoxes, nomsFromBoxes: nomsFromBoxes, nomChanges: nomChanges, eventRows: eventRows, saveJudge: saveJudge, dropJudge: dropJudge
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.AllocRules = API;
})(this);
