/* ==========================================================================
   JUDGE HISTORY RULES - pure functions, no page code. Used by judge-history.html and by the node tests
   (tests/judge-history-run.js).

   No judge names or panels live in this file (the repo is public). They are kept in the proxy's storage behind the
   editor password (worker /judges/...) and passed in as `data`.

   EDIT HERE:
     LEVELS    the kinds of panel sheet (chosen when importing, unless the sheet has a Level column)
     ROLES     panel roles, in the order shown, and the words that mean each one
     APPS      apparatus, and the words that mean each one
     HEADERS   the column headings the importer looks for (lower case; the first that matches wins)
   ========================================================================== */
(function (root) {
  'use strict';

  var LEVELS = [['state', 'State sanction'], ['national', 'National panel'], ['clubs', 'National clubs']];
  var ROLES = [
    ['CJP', 'Chair (CJP)', /chair|cjp|superior|\bsj\b/],
    ['DD', 'Difficulty', /diff|^d\.?d\.?$|^dd|^d\d$/],
    ['E', 'Execution', /exec|^e\s?\d*$|^no\.?\s?\d/],
    ['HD', 'HD', /horizontal|^h\.?d\.?$|displacement/],
    ['ToF', 'ToF', /time of flight|^tof/],
    ['Res', 'Reserve', /reserve/],
    ['Trainee', 'Shadow / trainee', /shadow|trainee/],
    ['Scorer', 'Scorer', /scor|computer/],
    ['Video', 'Video replay', /video|replay/],
    ['Other', 'Other', /./]
  ];
  var MAIN_ROLES = ['CJP', 'DD', 'E', 'HD'];
  // Read as whole words, so "13 TRP1" (a panel name) is TRP. Double mini first, so its "trampoline" isn't also TRP.
  var APPS = [['DMT', / (dmt|dm|double ?mini( trampoline)?) /], ['SYN', / (syn|sync|synchro|synchronised|synchronized) /], ['TUM', / (tum|tumbling) /], ['TRP', / (trp|tra|trampoline|ind|individual) /]];
  var APP_ORDER = ['TRP', 'DMT', 'TUM', 'SYN'];
  var HEADERS = {
    name: ['judge', 'judge name', 'name', 'full name', 'name as written'],
    given: ['givenname', 'given name', 'first name', 'firstname'],
    surname: ['surname', 'last name', 'lastname', 'family name'],
    state: ['state', 'judge state', 'state of judge'],
    event: ['event', 'competition', 'event name'],
    date: ['date', 'event date', 'start date'],
    year: ['year'],
    app: ['apparatus', 'discipline', 'app', 'panel'],
    role: ['role', 'panel role', 'position on panel'],
    pos: ['position', 'seat'],
    session: ['session or category', 'session', 'category', 'round'],
    level: ['level', 'panel level', 'kind']
  };
  var STATES = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'];

  function text(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function plain(s) { return text(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  /* ---------- names ---------- */
  // "SAM" -> "Sam"; "sam taylor" -> "Sam Taylor"; mixed case is kept as typed.
  function cleanName(s) {
    var t = text(s).replace(/[*()]+$/g, '').trim();
    if (t === t.toUpperCase() || t === t.toLowerCase()) t = t.toLowerCase().replace(/(^|[\s'\-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
    return t;
  }
  function cleanState(s) {
    var t = text(s).toUpperCase();
    return STATES.indexOf(t) > -1 ? t : t.slice(0, 12);
  }
  // A full name matches across states; a first name alone only within its state ("sam|VIC").
  function nameKey(name, state) {
    var w = plain(name).replace(/[^a-z\s'-]/g, ' ').split(/\s+/).filter(Boolean);
    if (!w.length) return '';
    return w.length === 1 ? w[0] + '|' + cleanState(state) : w.join(' ');
  }
  function keyLabel(key, shown) {
    var m = /^(.*)\|(.*)$/.exec(key);
    return m ? (shown || cleanName(m[1])) + (m[2] ? ' (' + m[2] + ')' : '') : (shown || cleanName(key));
  }

  /* ---------- roles, apparatus, dates ---------- */
  function normRole(role, pos) {
    var r = plain(role).replace(/[;:,]+$/, ''), p = plain(pos);
    var t = r || p;
    if (!t || r === 'other') return 'Other';
    for (var i = 0; i < ROLES.length - 1; i++) if (ROLES[i][2].test(t)) return ROLES[i][0];
    if (r && p) return normRole('', pos);
    return 'Other';
  }
  // "DMT/TUM", "trampoline & synchro", "13 TRP1" -> "DMT/TUM", "TRP/SYN", "TRP". Unknown words are dropped.
  function normApp(s) {
    var t = ' ' + plain(s).replace(/[^a-z]+/g, ' ').trim() + ' ', out = [];
    APPS.forEach(function (a) {
      var m = a[1].exec(t); if (!m) return;
      out.push([m.index, a[0]]);
      t = t.slice(0, m.index) + ' '.repeat(m[0].length) + t.slice(m.index + m[0].length);
    });
    return out.sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; }).join('/');
  }
  function appList(s) { return s ? s.split('/') : []; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // YYYY-MM-DD, d/m/yyyy (Australian order), or a spreadsheet date number. '' when unreadable.
  function normDate(v) {
    var t = text(v), m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) return m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]);
    if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/.exec(t))) {
      var y = +m[3]; if (y < 100) y += 2000;
      if (+m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31) return y + '-' + pad(+m[2]) + '-' + pad(+m[1]);
    }
    if (/^\d{5}(\.\d+)?$/.test(t) && +t > 30000 && +t < 70000) {
      var d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 864e5);
      return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    }
    return '';
  }
  function normLevel(v, fallback) {
    var t = plain(v);
    if (/club/.test(t)) return 'clubs';
    if (/national|aus|ga\b/.test(t)) return 'national';
    if (/state|sanction/.test(t)) return 'state';
    return fallback || 'state';
  }

  /* ---------- reading a sheet ---------- */
  // CSV or tab-separated text -> rows of cells.
  function parseCSV(s) {
    s = String(s || '');
    var sep = s.split('\n')[0].indexOf('\t') > -1 ? '\t' : ',', rows = [], row = [], f = '', q = false;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f.replace(/\r$/, '')); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (v) { return text(v); }); });
  }
  // A heading row -> { name: column, ... }. The first heading that matches each field wins.
  // apparatus may match more than one column ("Panel" twice in Sporttech uploads): all are kept in cols.appAll.
  function mapHeaders(head) {
    var h = head.map(plain), cols = {};
    Object.keys(HEADERS).forEach(function (f) {
      for (var i = 0; i < HEADERS[f].length; i++) { var c = h.indexOf(HEADERS[f][i]); if (c > -1) { cols[f] = c; return; } }
    });
    cols.appAll = [];
    h.forEach(function (x, i) { if (HEADERS.app.indexOf(x) > -1) cols.appAll.push(i); });
    return cols;
  }
  function eventKey(level, state, name, year) { return [level, cleanState(state), plain(name), year || ''].join(' | '); }

  // rows: the sheet as rows of cells. opts: { level, state, event, date, file } (state, event and date are used when the
  // sheet has no column for them: a national clubs Sporttech upload has none).
  // Returns { events: [{ k, lv, st, n, d, file, rows: [[name, state, app, role, pos, session, date]] }], spots, skipped, missing, cols }.
  function readSheet(rows, opts) {
    opts = opts || {};
    var at = -1, cols = null;
    for (var i = 0; i < Math.min(rows.length, 15); i++) {
      var c = mapHeaders(rows[i] || []);
      if (c.name != null || (c.given != null && c.surname != null)) { at = i; cols = c; break; }
    }
    if (at < 0) return { events: [], spots: 0, skipped: 0, missing: ['a Judge column (or Given name and Surname)'], cols: {} };
    var body = rows.slice(at + 1);
    // The apparatus column: of those that could be, the one whose cells read as apparatus most often.
    var best = -1, bestN = 0;
    cols.appAll.forEach(function (ci) {
      var n = body.reduce(function (k, r) { return k + (normApp(r[ci]) ? 1 : 0); }, 0);
      if (n > bestN) { best = ci; bestN = n; }
    });
    if (best > -1) cols.app = best; else delete cols.app;
    var missing = [];
    if (cols.event == null && !text(opts.event)) missing.push('an Event column (or type the event name)');
    if (cols.app == null) missing.push('an Apparatus column');
    if (cols.role == null && cols.pos == null) missing.push('a Role or Position column');
    if (missing.length && cols.event == null && !text(opts.event)) return { events: [], spots: 0, skipped: 0, missing: missing, cols: cols };
    var byKey = {}, list = [], skipped = 0, optDate = normDate(opts.date);
    function cell(r, f) { return cols[f] == null ? '' : text(r[cols[f]]); }
    body.forEach(function (r) {
      var name = cleanName(cols.name != null ? cell(r, 'name') : (cell(r, 'given') + ' ' + cell(r, 'surname')));
      var ev = cell(r, 'event') || text(opts.event);
      if (!name || !ev || /^(tbc|tba|vacant|-+|n\/?a|#n\/a)$/i.test(name)) { if (r.some(function (v) { return text(v); })) skipped++; return; }
      var date = normDate(cell(r, 'date')) || (cols.event == null || !cell(r, 'event') ? optDate : '');
      var year = (date || cell(r, 'year')).slice(0, 4);
      if (!/^\d{4}$/.test(year)) year = '';
      var lv = cols.level != null && cell(r, 'level') ? normLevel(cell(r, 'level'), opts.level) : (opts.level || 'state');
      var st = cleanState(cell(r, 'state') || opts.state || '');
      var k = eventKey(lv, cols.state != null ? st : cleanState(opts.state || ''), ev, year);
      var e = byKey[k];
      if (!e) { e = byKey[k] = { k: k, lv: lv, st: cols.state != null ? st : cleanState(opts.state || ''), n: ev, d: date || year, file: text(opts.file).slice(0, 120), rows: [] }; list.push(e); }
      if (date && (!/-/.test(e.d) || date < e.d)) e.d = date;
      e.rows.push([name, st, normApp(cell(r, 'app')), normRole(cell(r, 'role'), cell(r, 'pos')), cell(r, 'pos').slice(0, 20), cell(r, 'session').slice(0, 120), date || year]);
    });
    var spots = list.reduce(function (n, e) { return n + e.rows.length; }, 0);
    return { events: list, spots: spots, skipped: skipped, missing: missing, cols: cols };
  }
  // How well a sheet read: the share of panel spots with an apparatus and a known role (0 to 1). Used to pick a workbook's tab.
  function quality(parsed) {
    var n = 0, ok = 0;
    parsed.events.forEach(function (e) { e.rows.forEach(function (r) { n++; if (r[2] && r[3] !== 'Other') ok++; }); });
    return n ? ok / n : 0;
  }
  // How an import compares with what is already kept: events new and replaced.
  function importSummary(parsed, data) {
    var have = {}; ((data && data.events) || []).forEach(function (e) { have[e.k] = e; });
    var added = 0, replaced = 0;
    parsed.events.forEach(function (e) { if (have[e.k]) replaced++; else added++; });
    return { events: parsed.events.length, added: added, replaced: replaced, spots: parsed.spots, skipped: parsed.skipped };
  }

  /* ---------- who is who ---------- */
  // data -> { judges: [{ id, name, keys, merged, written: { name as written: n }, spots: [{ e, r }] }], byKey: { key: judge } }
  function build(data) {
    var people = (data && data.people) || [], owner = {}, judges = [], byKey = {};
    people.forEach(function (p) { p.keys.forEach(function (k) { owner[k] = p; }); });
    function judgeFor(key, name) {
      if (byKey[key]) return byKey[key];
      var p = owner[key], j;
      if (p) {
        j = judges.filter(function (x) { return x.id === p.id; })[0];
        if (!j) { j = { id: p.id, name: p.name, keys: p.keys.slice(), merged: true, written: {}, spots: [] }; judges.push(j); }
      } else {
        j = { id: key, name: keyLabel(key, name), keys: [key], merged: false, written: {}, spots: [] }; judges.push(j);
      }
      byKey[key] = j;
      return j;
    }
    ((data && data.events) || []).forEach(function (e) {
      e.rows.forEach(function (r) {
        var key = nameKey(r[0], r[1] || e.st); if (!key) return;
        var j = judgeFor(key, r[0]);
        j.written[r[0]] = (j.written[r[0]] || 0) + 1;
        j.spots.push({ e: e, r: r });
      });
    });
    return { judges: judges, byKey: byKey };
  }

  /* ---------- filters and counts ---------- */
  // f: { levels: [], apps: [], roles: [], states: [], from: 'YYYY', to: 'YYYY' }; an empty list means any.
  function spotOk(s, f) {
    if (!f) return true;
    var e = s.e, r = s.r, d = r[6] || e.d || '';
    if (f.levels && f.levels.length && f.levels.indexOf(e.lv) < 0) return false;
    if (f.states && f.states.length && f.states.indexOf(r[1] || e.st) < 0) return false;
    if (f.roles && f.roles.length && f.roles.indexOf(r[3]) < 0) return false;
    if (f.apps && f.apps.length && !appList(r[2]).some(function (a) { return f.apps.indexOf(a) > -1; })) return false;
    if (f.from && d.slice(0, 4) < f.from) return false;
    if (f.to && d && d.slice(0, 4) > f.to) return false;
    return true;
  }
  // One judge's numbers under the filters.
  function stats(j, f) {
    var spots = j.spots.filter(function (s) { return spotOk(s, f); });
    var out = { spots: spots.length, events: 0, roles: {}, apps: {}, grid: {}, states: {}, levels: {}, first: '', last: '', list: [] };
    var evs = {};
    spots.forEach(function (s) {
      var e = s.e, r = s.r, d = r[6] || e.d || '', st = r[1] || e.st, apps = appList(r[2]);
      if (!evs[e.k]) { evs[e.k] = { e: e, d: e.d || d, roles: {} }; out.list.push(evs[e.k]); out.levels[e.lv] = (out.levels[e.lv] || 0) + 1; }
      out.roles[r[3]] = (out.roles[r[3]] || 0) + 1;
      if (st) out.states[st] = (out.states[st] || 0) + 1;
      (apps.length ? apps : ['?']).forEach(function (a) {
        out.apps[a] = (out.apps[a] || 0) + 1;
        var g = out.grid[r[3]] = out.grid[r[3]] || {}; g[a] = (g[a] || 0) + 1;
      });
      var label = (r[2] || '?') + ' ' + r[3];
      evs[e.k].roles[label] = (evs[e.k].roles[label] || 0) + 1;
      if (d && (!out.first || d < out.first)) out.first = d;
      if (d && d > out.last) out.last = d;
    });
    out.events = out.list.length;
    out.list.sort(function (a, b) { return (b.d || '').localeCompare(a.d || ''); });
    return out;
  }
  // Every judge with at least one panel spot under the filters, for the list. q: search text (words in any order).
  function table(idx, f, q) {
    var words = plain(q).split(/\s+/).filter(Boolean);
    return idx.judges.filter(function (j) {
      if (!words.length) return true;
      var hay = plain(j.name + ' ' + Object.keys(j.written).join(' ') + ' ' + j.keys.join(' '));
      return words.every(function (w) { return hay.indexOf(w) > -1; });
    }).map(function (j) {
      var s = stats(j, f);
      return { j: j, s: s, CJP: s.roles.CJP || 0, DD: s.roles.DD || 0, E: s.roles.E || 0, HD: (s.roles.HD || 0) + (s.roles.ToF || 0) };
    }).filter(function (x) { return x.s.spots > 0; });
  }
  // Full-name judges who could be this first-name-only judge: same first name, judged in that state.
  function maybeSame(idx, j) {
    if (j.merged || j.keys.length !== 1 || j.keys[0].indexOf('|') < 0) return [];
    var parts = j.keys[0].split('|'), first = parts[0], st = parts[1];
    return idx.judges.filter(function (o) {
      if (o === j) return false;
      var w = plain(o.name).split(/\s+/);
      if (w.length < 2 || w[0] !== first) return false;
      return !st || o.spots.some(function (s) { return (s.r[1] || s.e.st) === st; });
    });
  }
  // Values present in the data, for the filter menus.
  function present(data) {
    var st = {}, years = {};
    ((data && data.events) || []).forEach(function (e) {
      if (e.st) st[e.st] = 1;
      if (e.d) years[e.d.slice(0, 4)] = 1;
      e.rows.forEach(function (r) { if (r[1]) st[r[1]] = 1; });
    });
    return { states: Object.keys(st).sort(), years: Object.keys(years).sort() };
  }

  var API = {
    LEVELS: LEVELS, ROLES: ROLES.map(function (r) { return [r[0], r[1]]; }), MAIN_ROLES: MAIN_ROLES, APPS: APP_ORDER, STATES: STATES,
    cleanName: cleanName, cleanState: cleanState, nameKey: nameKey, keyLabel: keyLabel, normRole: normRole, normApp: normApp, normDate: normDate,
    normLevel: normLevel, parseCSV: parseCSV, mapHeaders: mapHeaders, eventKey: eventKey, readSheet: readSheet, quality: quality, importSummary: importSummary,
    build: build, spotOk: spotOk, stats: stats, table: table, maybeSame: maybeSame, present: present
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.JudgeHistoryRules = API;
})(this);
