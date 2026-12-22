/* ASSESSMENT RULES - helpers shared by the judge page (assess.html), the GA admin page (assess-admin.html) and tests.
   Marking itself happens on the server (tools/sporttech-proxy/worker.js), so the panel's answers never reach a judge.
   Everything is in tenths (integers): a skill deduction of 0.2 is 2, a DD of 1.6 is 16.
   Classic script: window.AssessRules in a browser, module.exports in node. Tests: node tests/assess-run.js */
(function (root) {
  'use strict';

  var SKILLS = { TRP: 10, DMT: 2, TUM: 8 };
  var DISC_NAMES = { TRP: 'Trampoline', DMT: 'Double Mini-Trampoline', TUM: 'Tumbling' };
  var SKILL_MAX = 5;                         // 0.0 - 0.5 per skill
  var LANDING = [0, 1, 2, 3, 5, 10];         // 0.0 0.1 0.2 0.3 0.5 1.0
  var DD_MAX = 250;

  function hasLanding(disc, skills) { return skills === SKILLS[disc]; }

  // A typed deduction to tenths: "2" is 0.2 (tenths, as judges write them), "0.2" and ".2" are 0.2, "1.0" is 1.0.
  // Returns null for blank or unreadable.
  function parseTenths(s) {
    var t = String(s == null ? '' : s).trim().replace(',', '.');
    if (!t) return null;
    if (/^\d{1,2}$/.test(t)) return parseInt(t, 10);
    if (/^\d?\.\d$/.test(t)) return Math.round(parseFloat(t) * 10);
    return null;
  }
  function validSkill(t) { return t !== null && t >= 0 && t <= SKILL_MAX; }
  function validLanding(t) { return t !== null && LANDING.indexOf(t) > -1; }

  // DD value as typed ("1.6", "16"? no: DD is always written in points) to tenths, or null.
  function parseDD(s) {
    var t = String(s == null ? '' : s).trim().replace(',', '.');
    if (!/^\d{0,2}(\.\d)?$/.test(t) || t === '' || t === '.') return null;
    var v = Math.round(parseFloat(t) * 10);
    return v >= 0 && v <= DD_MAX ? v : null;
  }

  function fmt(t) { return t === null || t === undefined || isNaN(t) ? '' : (t / 10).toFixed(1); }
  function fmtSigned(t) { return t > 0 ? '+' + fmt(t) : fmt(t); }

  // Fast entry for the panel: "2 1 3 2 2 1 1 2 3 2 / 1" (tenths, or 0.2 style), landing after / or |.
  // Returns { ded: [..], land: n|null } or { error }.
  function parseLine(line, disc, skills) {
    var parts = String(line || '').split(/[\/|]/);
    if (parts.length > 2) return { error: 'Use one / before the landing.' };
    var toks = parts[0].trim().split(/[\s,;]+/).filter(Boolean);
    if (toks.length !== skills) return { error: 'Expected ' + skills + ' skill deduction' + (skills === 1 ? '' : 's') + ', got ' + toks.length + '.' };
    var ded = [];
    for (var i = 0; i < toks.length; i++) {
      var v = parseTenths(toks[i]);
      if (!validSkill(v)) return { error: 'Skill ' + (i + 1) + ': "' + toks[i] + '" is not 0 to 5 tenths.' };
      ded.push(v);
    }
    var land = null;
    if (parts.length === 2) {
      if (!hasLanding(disc, skills)) return { error: 'No landing: the routine has fewer than ' + SKILLS[disc] + ' skills.' };
      land = parseTenths(parts[1]);
      if (!validLanding(land)) return { error: 'Landing must be 0, 1, 2, 3, 5 or 10 tenths.' };
    } else if (hasLanding(disc, skills)) return { error: 'Add the landing after a /, e.g. "... / 1".' };
    return { ded: ded, land: land };
  }

  /* ---- Judge list for a restricted course ----
     One judge per line, as pasted from a spreadsheet (tabs) or typed (commas or semicolons): a name, and a judge number,
     an email, or both, in any order. Anything with an @ is the email; a word with a digit and no spaces is the number;
     the rest is the name ("Smith, Jo" gives "Smith Jo"). A first line with neither (a heading row) is skipped. */
  function parseRoster(text) {
    var list = [], bad = [], dupes = [], seen = {};
    String(text || '').split(/\r?\n/).forEach(function (line, n) {
      var raw = line.trim(); if (!raw) return;
      var name = [], no = '', email = '';
      raw.split(/\t|,|;/).forEach(function (f) {
        f = f.trim(); if (!f) return;
        if (f.indexOf('@') > -1 && !email) email = f.replace(/\s+/g, '').toLowerCase();
        else if (/^[A-Za-z0-9-]{1,20}$/.test(f) && /\d/.test(f) && !no) no = f;
        else name.push(f);
      });
      var nm = name.join(' ').replace(/\s+/g, ' ').slice(0, 80);
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { bad.push(raw); return; }
      if (!no && !email) { if (!(n === 0 && !list.length && /name/i.test(raw))) bad.push(raw); return; }
      if (!nm) { bad.push(raw); return; }
      var ids = [no && 'n:' + no.toLowerCase(), email && 'e:' + email].filter(Boolean);
      if (ids.some(function (i) { return seen[i]; })) { dupes.push(raw); return; }
      ids.forEach(function (i) { seen[i] = true; });
      list.push({ name: nm, no: no, email: email });
    });
    return { list: list, bad: bad, dupes: dupes };
  }
  function rosterText(list) {
    return (list || []).map(function (e) { return [e.name, e.no, e.email].filter(Boolean).join(', '); }).join('\n');
  }

  /* ---- DD codes ----
     Codes are compared in one standard spelling, worked out in the browser with the DD Trainer's rules (js/dd-rules.js),
     so "42/", "42" and "4 2 /" match, as do dashes for zeros and the one official code for straight twisting doubles.
     Where the shape doesn't make a different element it is left off. Anything the rules can't read is compared as typed
     (spaces and case ignored). */
  function canonCode(disc, typed, D) {
    var s = String(typed == null ? '' : typed).trim();
    if (!s) return '';
    var nm = disc === 'TUM' ? null : s.match(/^(.*?)\s*\(\s*([a-z ]*?)\s*\)$/i);   // landing note, e.g. "01 (seat)"
    var note = nm ? '(' + nm[2].toLowerCase().replace(/\s+/g, '') + ')' : '';
    if (nm) s = nm[1];
    return canonBase(disc, s, D || root.DDRules) + note;
  }
  function canonBase(disc, s, D) {
    if (D) {
      if (disc === 'TUM') {
        var et = D.parseTUM(s);
        if (et) {
          var ct = D.codeTUM(et);
          if (et.q === 4 && et.tw[0]) ct = ct.replace(/[o<\/]$/, '');        // twisting singles: shape optional
          return ct.replace(/0/g, '-');      // compared with dashes, so exam packs saved before Dec 2026 still match
        }
      } else {
        var e = D.parseCode(s);
        if (e) {
          e.dir = e.dir || 'B'; e.from = 'feet'; e.to = 'feet';
          var c = D.code(disc === 'DMT' ? 'DMT' : 'TRA', e);
          if (D.positionsPossible(e) === 1) c = c.replace(/[o<\/]$/, '');
          return D.normCode(c);
        }
      }
    }
    return disc === 'TUM' ? s.replace(/\s+/g, '') : s.toLowerCase().replace(/\s+/g, '').replace(/[\u2013\u2014\u2212-]/g, '0');
  }
  // Same test the server uses: equal, or the panel code has a landing note and the judge left the note off.
  function codesMatch(panel, judge) {
    if (!panel || !judge) return false;
    return panel === judge || (/\(.*\)$/.test(panel) && !/\(.*\)$/.test(judge) && panel.replace(/\(.*\)$/, '') === judge);
  }

  // DD values (tenths) for a list of codes, with repeats at 0 as the rules say. Unreadable codes give null.
  // Returns { dd: [...], total } (total of the values that could be read).
  function ddValues(disc, codes, D) {
    D = D || root.DDRules;
    var out = codes.map(function () { return null; });
    if (!D) return { dd: out, total: null };
    var els = [], idx = [];
    codes.forEach(function (c, i) {
      var s = String(c || '').trim(); if (!s) return;
      var el = disc === 'TUM' ? D.parseTUM(s) : D.parseCode(s);
      if (!el) return;
      // Odd half twists make a skill forward (821<, 12001<), even ones backward: only TRA DD depends on it (§17.1.6.1).
      if (disc !== 'TUM') { el.dir = el.dir || (el.tw.reduce(function (a, b) { return a + b; }, 0) % 2 ? 'F' : 'B'); el.from = 'feet'; el.to = 'feet'; }
      els.push(el); idx.push(i);
    });
    var sc = D.score(disc === 'TRP' ? 'TRA' : disc, els, {});
    sc.rows.forEach(function (r, k) { out[idx[k]] = r.dd; });
    var total = out.every(function (v) { return v !== null; }) ? out.reduce(function (a, b) { return a + b; }, 0) : null;
    return { dd: out, total: total };
  }

  /* ---- Importing an exam pack from a file (assess-admin "Import exam pack") ----
     The file is a pack as stored: { name, sections: [{ type 'E'|'DD', disc, title, tol, practice, routines: [{ title,
     video, skills, panel }] }] }, deductions and DD in tenths. E panel: { ded, tol, land, landTol }; DD panel: { codes, dd,
     total }. Values that don't fit the rules are left blank and counted. Video is passed through as given (a link or
     { provider, id }) for the page to read. Ids are left for the page to make. Returns { pack, blanked } or { error }. */
  function importPack(obj, D) {
    if (!obj || typeof obj !== 'object' || !Array.isArray(obj.sections) || !obj.sections.length) return { error: 'That file isn\'t an exam pack.' };
    var blanked = 0, int = function (v, lo, hi) { return typeof v === 'number' && v === Math.floor(v) && v >= lo && v <= hi ? v : null; };
    var keep = function (v, ok) { if (blank(v)) return null; if (ok === null) blanked++; return ok; };
    var text = function (v, n) { return typeof v === 'string' ? v.trim().slice(0, n) : ''; };
    var bad = null;
    var sections = obj.sections.slice(0, 20).map(function (s) {
      s = s || {};
      var disc = SKILLS[s.disc] ? s.disc : null;
      if (!disc) { bad = 'A section has no discipline (TRP, DMT or TUM).'; return null; }
      var type = s.type === 'DD' ? 'DD' : 'E', max = SKILLS[disc], tol = int(s.tol, 0, 5);
      tol = tol === null ? 1 : tol;
      return { type: type, disc: disc, title: text(s.title, 120), tol: tol, practice: !!s.practice,
        routines: (Array.isArray(s.routines) ? s.routines.slice(0, 40) : []).map(function (r, i) {
          r = r || {};
          var n = int(r.skills, 1, max) || max, pn = r.panel || {}, list = function (a) { a = Array.isArray(a) ? a : []; var o = []; for (var k = 0; k < n; k++) o.push(a[k]); return o; };
          var out = { title: text(r.title, 120) || 'Routine ' + (i + 1), video: r.video || null, skills: n };
          if (type === 'E') {
            var land = hasLanding(disc, n);
            out.panel = { ded: list(pn.ded).map(function (v) { return keep(v, validSkill(int(v, 0, SKILL_MAX)) ? v : null); }),
              tol: list(pn.tol).map(function (v) { return keep(v, int(v, 0, 5)); }),
              land: land ? keep(pn.land, validLanding(int(pn.land, 0, 10)) ? pn.land : null) : null,
              landTol: land ? keep(pn.landTol, int(pn.landTol, 0, 10)) : null };
          } else {
            var codes = list(pn.codes).map(function (c) { return text(c, 30); });
            out.panel = { codes: codes, canon: codes.map(function (c) { return canonCode(disc, c, D); }),
              dd: list(pn.dd).map(function (v) { return keep(v, int(v, 0, DD_MAX)); }), total: keep(pn.total, int(pn.total, 0, 400)) };
          }
          return out;
        })
      };
    });
    if (bad) return { error: bad };
    return { pack: { id: '', name: text(obj.name, 120), sections: sections }, blanked: blanked };
  }


  /* ---- Practice sections: marked on the judge's device (the answers are sent for these only).
     Same rules as markRoutine in the Worker; tests/assess-run.js checks they agree. ---- */
  function base(disc, skills) {
    if (disc === 'DMT') return skills >= 2 ? 100 : skills === 1 ? 80 : 0;
    if (disc === 'TUM') return skills > 0 ? (skills + 2) * 10 : 0;
    return skills * 10;
  }
  function blank(v) { return v === null || v === undefined || v === ''; }
  function markRoutine(s, r, a) {
    a = a || {};
    var pn = r.panel || {}, items = [], landing = s.type === 'E' && r.skills === SKILLS[s.disc];
    function add(kind, label, panel, judge, tol, i) {
      if (blank(panel)) return;
      var has = !blank(judge), diff = has && typeof panel === 'number' ? judge - panel : null;
      var hit = kind === 'code' ? codesMatch(pn.canon[i], (a.canon || [])[i]) : has && Math.abs(diff) <= (tol || 0);
      items.push({ kind: kind, label: label, panel: panel, judge: has ? judge : null, tol: tol, diff: diff, hit: !!hit });
    }
    var out = { id: r.id, title: r.title, items: items, secs: a.secs || 0 };
    if (s.type === 'E') {
      var e = a.e || [];
      for (var i = 0; i < r.skills; i++) add('ded', 'Skill ' + (i + 1), pn.ded[i], e[i], pn.tol[i]);
      if (landing) add('land', 'Landing', pn.land, a.land, pn.landTol);
      var sum = function (d, l) { var t = 0; for (var k = 0; k < r.skills; k++) { if (blank(d[k])) return null; t += d[k]; } if (landing) { if (blank(l)) return null; t += l; } return t; };
      var pd = sum(pn.ded, pn.land), jd = sum(e, a.land), b = base(s.disc, r.skills);
      out.ePanel = pd === null ? null : Math.max(0, b - pd);
      out.eJudge = jd === null ? null : Math.max(0, b - jd);
    } else {
      var codes = a.codes || [], dd = a.dd || [];
      for (var j = 0; j < r.skills; j++) {
        if (pn.codes[j]) add('code', 'Skill ' + (j + 1) + ' DD code', pn.codes[j], codes[j] || null, 0, j);
        add('dd', 'Skill ' + (j + 1) + ' DD', pn.dd[j], dd[j], 0);
      }
      add('total', 'Total DD', pn.total, a.total, 0);
    }
    out.hits = items.filter(function (x) { return x.hit; }).length;
    out.count = items.length;
    return out;
  }

  // Shown value of an item: deductions and DD in points, codes as written.
  function show(kind, v) { return blank(v) ? '–' : kind === 'code' ? String(v) : fmt(v); }

  /* ---- Item analysis (GA dashboard): for each marked item, how many submitted judges got it, and their average.
     Items most judges miss are worth a second look at the panel's answer. ---- */
  function itemAnalysis(judges) {
    var done = (judges || []).filter(function (j) { return j.submittedAt; }), map = {}, order = [];
    done.forEach(function (j) {
      (j.sections || []).forEach(function (s) {
        if (s.practice) return;
        s.routines.forEach(function (r) {
          r.items.forEach(function (it) {
            var k = r.id + '|' + it.label;
            if (!map[k]) { map[k] = { section: s.title, routine: r.title, label: it.label, kind: it.kind, panel: it.panel, tol: it.tol, n: 0, hits: 0, sum: 0, answered: 0 }; order.push(k); }
            var m = map[k]; m.n++; if (it.hit) m.hits++;
            if (typeof it.judge === 'number' && it.kind !== 'code') { m.sum += it.judge; m.answered++; }
          });
        });
      });
    });
    return order.map(function (k) {
      var m = map[k];
      m.rate = m.n ? Math.round(100 * m.hits / m.n) : null;
      m.mean = m.answered ? Math.round(m.sum / m.answered * 10) / 10 : null;        // tenths, one decimal
      m.flag = m.n >= 3 && m.rate < 50;
      return m;
    });
  }

  // Course codes are typed loosely: case, spaces and dashes don't matter.
  function normCourseCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  // One CSV line per row; every cell quoted where needed.
  function csv(rows) {
    return rows.map(function (r) {
      return r.map(function (c) {
        var v = c === null || c === undefined ? '' : String(c);
        if (/^[=+\-@]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v;      // spreadsheet formula injection
        return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  var API = {
    SKILLS: SKILLS, DISC_NAMES: DISC_NAMES, SKILL_MAX: SKILL_MAX, LANDING: LANDING, DD_MAX: DD_MAX,
    hasLanding: hasLanding, parseTenths: parseTenths, validSkill: validSkill, validLanding: validLanding, parseDD: parseDD,
    fmt: fmt, fmtSigned: fmtSigned, parseLine: parseLine, canonCode: canonCode, codesMatch: codesMatch, ddValues: ddValues, importPack: importPack,
    normCourseCode: normCourseCode, csv: csv, parseRoster: parseRoster, rosterText: rosterText, markRoutine: markRoutine, itemAnalysis: itemAnalysis, show: show, baseScore: base
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.AssessRules = API;
})(this);
