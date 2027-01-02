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
     PDF_LABEL, PDF_HEAD   the role labels and panel headings read from AGC / National Clubs panel PDFs
   ========================================================================== */
(function (root) {
  'use strict';

  var LEVELS = [['state', 'State sanction'], ['national', 'National panel'], ['clubs', 'National clubs']];
  var ROLES = [
    ['CJP', 'Chair (CJP)', /chair|cjp|superior|\bsj\b/],
    ['DD', 'Difficulty', /diff|^d\.?d\.?$|^dd|^d\d$/],
    ['E', 'Execution', /exec|^exc\b|^e\s?\d*$|^no\.?\s?\d|^judge( no\.?)?\s*\d*$/],
    ['HD', 'HD', /horizontal|^h\.?d\.?\s?\d?$|displacement/],
    ['ToF', 'ToF', /time of flight|^tof/],
    ['Res', 'Reserve', /reserve/],
    ['Trainee', 'Shadow / trainee', /shadow|trainee/],
    ['Scorer', 'Scorer', /scor|computer/],
    ['Video', 'Video replay', /video|replay/],
    ['Other', 'Other', /./]
  ];
  var MAIN_ROLES = ['CJP', 'DD', 'E', 'HD'];
  // Rows left out of an import: admin duties (VSA video recording), and "Video" / "Video Replay" written in a DD slot
  // as if it were a judge (it's the video replay system, not a person).
  var ADMIN_ROLE = /\bvsa\b|recording/i;
  var NOT_A_JUDGE = /^video( replay)?$/i;
  // Read as whole words, so "13 TRP1" (a panel name) is TRP. Double mini first, so its "trampoline" isn't also TRP.
  var APPS = [['DMT', / (dmt|dm|double ?mini( trampoline)?) /], ['TRP', / (syn|sync|synchro|synchronised|synchronized) /], ['TUM', / (tum|tumbling) /], ['TRP', / (trp|tra|trampoline|ind|individual) /]];
  // Synchro counts as trampoline (the owner's choice): read as TRP, never split out.
  var APP_ORDER = ['TRP', 'DMT', 'TUM'];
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
    roleWritten: ['role as written', 'role written', 'original role'],
    pos: ['position', 'seat'],
    session: ['session or category', 'session', 'category', 'round'],
    level: ['level', 'panel level', 'kind']
  };
  var STATES = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'];

  // Near names (one letter out, Matt / Matthew, swapped): the same check as AGC Qualification's athletes.
  var Q = root.QualifyRules || (typeof require === 'function' ? require('./qualify-rules.js') : null);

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
  // "DMT/TUM", "trampoline & synchro", "13 TRP1" -> "DMT/TUM", "TRP", "TRP" (synchro is TRP). Unknown words are dropped.
  function normApp(s) {
    var t = ' ' + plain(s).replace(/[^a-z]+/g, ' ').trim() + ' ', out = [];
    APPS.forEach(function (a) {
      var m = a[1].exec(t); if (!m) return;
      out.push([m.index, a[0]]);
      t = t.slice(0, m.index) + ' '.repeat(m[0].length) + t.slice(m.index + m[0].length);
    });
    return out.map(function (x) { return x[1]; }).filter(function (a, i, all) { return all.indexOf(a) === i; }).sort(function (a, b) { return APP_ORDER.indexOf(a) - APP_ORDER.indexOf(b); }).join('/');
  }
  // Apparatus of a stored row, read again so older rows ("SYN", "TRP/SYN") follow the rules above.
  function appList(s) { var a = normApp(s); return a ? a.split('/') : []; }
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

  // Two competitions with the same name in one year (e.g. a March and a November qualifier) would share an event key.
  // Rows more than SAME_EVENT_DAYS apart are split: the earliest keeps the name, later ones get "(Month YYYY)".
  // A row with only a year stays with the earliest.
  var SAME_EVENT_DAYS = 14;
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function splitByDate(list) {
    var out = [];
    list.forEach(function (e) {
      var days = e.rows.map(function (r) { return r[6]; }).filter(function (d) { return /-/.test(d); })
        .filter(function (d, i, a) { return a.indexOf(d) === i; }).sort();
      var starts = days.filter(function (d, i) { return i && (Date.parse(d) - Date.parse(days[i - 1])) / 864e5 > SAME_EVENT_DAYS; });
      if (!starts.length) { out.push(e); return; }
      var groupOf = function (d) { var g = 0; starts.forEach(function (st, i) { if (/-/.test(d) && d >= st) g = i + 1; }); return g; };
      var parts = [days[0]].concat(starts).map(function (first, g) {
        var n = g ? e.n + ' (' + MONTHS[+first.slice(5, 7) - 1] + ' ' + first.slice(0, 4) + ')' : e.n;
        var parts = e.k.split(' | ');
        return { k: g ? eventKey(e.lv, e.st, n, parts[3]) : e.k, lv: e.lv, st: e.st, n: n, d: first, file: e.file, rows: [] };
      });
      e.rows.forEach(function (r) { parts[groupOf(r[6])].rows.push(r); });
      parts.forEach(function (p) { out.push(p); });
    });
    return out;
  }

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
    if (cols.app == null) missing.push('a Discipline (or Apparatus) column');
    if (cols.role == null && cols.pos == null) missing.push('a Role or Position column');
    if (missing.length && cols.event == null && !text(opts.event)) return { events: [], spots: 0, skipped: 0, missing: missing, cols: cols };
    var byKey = {}, list = [], skipped = 0, ignored = 0, optDate = normDate(opts.date);
    function cell(r, f) { return cols[f] == null ? '' : text(r[cols[f]]); }
    body.forEach(function (r) {
      var name = cleanName(cols.name != null ? cell(r, 'name') : (cell(r, 'given') + ' ' + cell(r, 'surname')));
      var ev = cell(r, 'event') || text(opts.event);
      if (!name || !ev || /^(tbc|tba|vacant|-+|n\/?a|#n\/a)$/i.test(name)) { if (r.some(function (v) { return text(v); })) skipped++; return; }
      // The role: the Role column, or "Role as written" where Role says Other (e.g. "Exc 1" written for E1).
      var role = normRole(cell(r, 'role'), cell(r, 'pos'));
      if (role === 'Other' && cell(r, 'roleWritten')) role = normRole(cell(r, 'roleWritten'), cell(r, 'pos'));
      if (NOT_A_JUDGE.test(name) || ADMIN_ROLE.test(cell(r, 'role')) || ADMIN_ROLE.test(cell(r, 'roleWritten'))) { ignored++; return; }
      var date = normDate(cell(r, 'date')) || (cols.event == null || !cell(r, 'event') ? optDate : '');
      var year = (date || cell(r, 'year')).slice(0, 4);
      if (!/^\d{4}$/.test(year)) year = '';
      var lv = cols.level != null && cell(r, 'level') ? normLevel(cell(r, 'level'), opts.level) : (opts.level || 'state');
      var st = cleanState(cell(r, 'state') || opts.state || '');
      var k = eventKey(lv, cols.state != null ? st : cleanState(opts.state || ''), ev, year);
      var e = byKey[k];
      if (!e) { e = byKey[k] = { k: k, lv: lv, st: cols.state != null ? st : cleanState(opts.state || ''), n: ev, d: date || year, file: text(opts.file).slice(0, 120), rows: [] }; list.push(e); }
      if (date && (!/-/.test(e.d) || date < e.d)) e.d = date;
      e.rows.push([name, st, normApp(cell(r, 'app')), role, cell(r, 'pos').slice(0, 20), cell(r, 'session').slice(0, 120), date || year]);
    });
    list = splitByDate(list);
    var spots = list.reduce(function (n, e) { return n + e.rows.length; }, 0);
    return { events: list, spots: spots, skipped: skipped, ignored: ignored, missing: missing, cols: cols };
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

  /* ---------- reading a national panel PDF (AGC, National Clubs) ----------
     The layout used for AGC and National Clubs panels since 2019: each page has a title ("NCC 2026 - (Updated ...)"),
     then sessions ("Thursday Afternoon - Session 1"), each with panels side by side (TRP1, TRP2, DMT, TUM ...). A panel
     has an Events line, a Time on Panel line, then a role (CJP, E1-E6, DD1, DD2 ...) and a name on each row. Reserves
     are listed under "Reserve" to the right. pages: [[{ x, y, s }]] (text and where it starts, y going up), as the page
     reads them with PDF.js. */
  var PDF_LABEL = /^(CJP|CJ|SJ|E\d{1,2}|DD\d?|D\d|HD\d?|H\d|TOF\d?|T\d)$/i;
  var PDF_HEAD = /^(TRP|TRA|DMT|TUM|SYN|SYNC)\s*\d?(\s*[\/&]\s*(TRP|TRA|DMT|TUM|SYN|SYNC)\s*\d?)*$/i;
  var PDF_TIME = /^(time on panel|session start|start time|time)$/i;
  var PDF_SKIP = /^(events|time on panel|session start|start time|time|\d+|\d{1,2}[:.]\d{2}(\s*[ap]\.?m\.?)?)$/i;
  var DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  // "NCC 2026 - (Updated 17/09/26 11:14)" -> { name: 'National Clubs 2026', level: 'clubs', year: '2026' }
  function pdfTitle(t, fallbackLevel) {
    var m = /^(.*?)\s*-?\s*\(\s*updated\b(.*)$/i.exec(text(t)); if (!m) return null;
    var raw = m[1].replace(/[-\s]+$/, ''), y = /\b(19|20)\d\d\b/.exec(raw), u = /\d{1,2}\/\d{1,2}\/(\d{2,4})/.exec(m[2]);
    var year = y ? y[0] : u ? String(u[1].length === 2 ? 2000 + +u[1] : u[1]) : '';
    var level = /\bncc\b|club/i.test(raw) ? 'clubs' : /\bagc\b|champ|national/i.test(raw) ? 'national' : (fallbackLevel || 'national');
    var name = /^ncc\b|^national clubs/i.test(raw) ? 'National Clubs ' + year : /^agc\b/i.test(raw) ? 'AGC ' + year : cleanName(raw);
    return { name: name, level: level, year: year };
  }
  // The date of a session's day ("Thursday") in the week starting on start (YYYY-MM-DD); start itself if no day.
  function dayDate(start, label) {
    var d = new Date(start + 'T00:00:00Z'); if (isNaN(d)) return '';
    var w = plain(label).split(/[^a-z]+/).map(function (x) { return DAYS.indexOf(x); }).filter(function (i) { return i > -1; })[0];
    for (var k = 0; w != null && k < 7 && d.getUTCDay() !== w; k++) d = new Date(+d + 864e5);
    return d.toISOString().slice(0, 10);
  }
  // opts: { level (if the title doesn't say), date (the first day, YYYY-MM-DD: sessions get their day's date), file }.
  // Returns what readSheet returns, plus unread: text that wasn't a title, heading, role, name or event line.
  function readPanelPdf(pages, opts) {
    opts = opts || {};
    var byKey = {}, list = [], unread = [], start = normDate(opts.date);
    (pages || []).forEach(function (raw) {
      var items = (raw || []).map(function (i) { return { x: +i.x || 0, y: +i.y || 0, s: text(i.s) }; }).filter(function (i) { return i.s; });
      var title = items.filter(function (i) { return /\(\s*updated/i.test(i.s); })[0], t = title && pdfTitle(title.s, opts.level);
      if (!t) { if (items.length) unread.push('A page with no "(Updated ...)" title'); return; }
      var used = [title];
      var heads = items.filter(function (i) { return i !== title && /session\s*\d+/i.test(i.s); }).sort(function (a, b) { return b.y - a.y; });
      used = used.concat(heads);
      heads.forEach(function (h, hi) {
        var below = hi + 1 < heads.length ? heads[hi + 1].y : -Infinity;
        var its = items.filter(function (i) { return i.y < h.y - 1 && i.y > below + 1 && used.indexOf(i) < 0; });
        var lefts = its.filter(function (i) { return /^events$/i.test(i.s); }).map(function (i) { return i.x; });
        if (!lefts.length) lefts = its.filter(function (i) { return /^cjp$/i.test(i.s); }).map(function (i) { return i.x - 25; });
        lefts = lefts.sort(function (a, b) { return a - b; }).filter(function (x, k, a) { return !k || x - a[k - 1] > 5; });
        var col = function (x) { var c = 0; lefts.forEach(function (l, k) { if (x >= l - 3) c = k; }); return c; };
        var same = function (a, b) { return Math.abs(a.y - b.y) < 2.5; };
        var reserve = its.filter(function (i) { return /^reserves?$/i.test(i.s); })[0];
        // The reserve list: "Reserve" and the names below it, right of the last panel (never a judge's name).
        var inReserve = function (i) { return !!reserve && i.x >= reserve.x - 3 && i.y < reserve.y + 1.5; };
        var headOf = {}, headY = {}, evOf = {};
        its.forEach(function (i) { if (PDF_HEAD.test(i.s)) { headOf[col(i.x)] = i.s; headY[col(i.x)] = i.y; used.push(i); } });
        // A panel's events: the text right of "Events", between the panel heading and the time line (it can wrap).
        its.forEach(function (i) {
          if (!/^events$/i.test(i.s)) return;
          used.push(i);
          var c = col(i.x), top = headY[c] != null ? headY[c] : h.y;
          var low = its.filter(function (o) { return col(o.x) === c && (PDF_TIME.test(o.s) || /^cjp$/i.test(o.s)); }).map(function (o) { return o.y; }).sort(function (a, b) { return b - a; })[0];
          if (low == null) low = i.y - 2.5;
          var v = its.filter(function (o) { return o !== i && col(o.x) === c && o.x > i.x + 5 && o.y < top - 1 && o.y > low + 1 && !PDF_SKIP.test(o.s) && !PDF_LABEL.test(o.s) && !/^events$/i.test(o.s) && !inReserve(o) && used.indexOf(o) < 0; });
          v.forEach(function (o) { used.push(o); });
          evOf[c] = v.sort(function (a, b) { return b.y - a.y || a.x - b.x; }).map(function (o) { return o.s; }).join(' ');
        });
        var day = h.s.replace(/\s*-\s*/, ' - ');
        var date = start ? dayDate(start, h.s) : t.year;
        var k = eventKey(t.level, '', t.name, t.year), e = byKey[k];
        if (!e) { e = byKey[k] = { k: k, lv: t.level, st: '', n: t.name, d: date || t.year, file: text(opts.file).slice(0, 120), rows: [] }; list.push(e); }
        if (date && (!/-/.test(e.d) || date < e.d)) e.d = date;
        // A slot can hold two judges ("Ann Test, Zed Quill" or "Ann Test / Zed Quill"): one spot each.
        function add(names, label, c, role) {
          String(names).split(/\s*[,\/;&]\s*/).forEach(function (n) { addOne(n, label, c, role); });
        }
        function addOne(name, label, c, role) {
          name = cleanName(name); if (!name) return;
          var ev = evOf[c] || '', app = c == null ? '' : (normApp(ev) || normApp(headOf[c] || ''));
          var sess = [day, c == null ? 'Reserve' : headOf[c], ev].filter(Boolean).join(' · ').slice(0, 120);
          e.rows.push([name, '', app, role || normRole('', label), label, sess, date || t.year]);
        }
        its.forEach(function (i) {
          if (!PDF_LABEL.test(i.s) || inReserve(i)) return;
          used.push(i);
          var c = col(i.x), next = its.filter(function (o) { return same(o, i) && PDF_LABEL.test(o.s) && o.x > i.x; }).map(function (o) { return o.x; }).sort(function (a, b) { return a - b; })[0];
          var nm = its.filter(function (o) { return same(o, i) && o.x > i.x && (next == null || o.x < next) && col(o.x) === c && !PDF_LABEL.test(o.s) && !PDF_SKIP.test(o.s) && !inReserve(o) && used.indexOf(o) < 0; });
          nm.forEach(function (o) { used.push(o); });
          add(nm.sort(function (a, b) { return a.x - b.x; }).map(function (o) { return o.s; }).join(' '), i.s.toUpperCase(), c);
        });
        if (reserve) {
          used.push(reserve);
          its.filter(function (i) { return inReserve(i) && i.y < reserve.y - 1 && !PDF_SKIP.test(i.s) && used.indexOf(i) < 0; }).forEach(function (i) { used.push(i); add(i.s, 'Reserve', null, 'Res'); });
        }
        its.forEach(function (i) { if (used.indexOf(i) < 0 && !PDF_SKIP.test(i.s)) { used.push(i); unread.push(i.s); } });
      });
      items.forEach(function (i) { if (used.indexOf(i) < 0 && !PDF_SKIP.test(i.s) && i.y > (heads[0] ? heads[0].y : -Infinity)) {
        if (i.y < title.y - 1 || i.y > title.y + 1) unread.push(i.s); } });
    });
    list = list.filter(function (e) { return e.rows.length; });
    var spots = list.reduce(function (n, e) { return n + e.rows.length; }, 0);
    return { events: list, spots: spots, skipped: 0, unread: unread, missing: list.length ? [] : ['an AGC or National Clubs panel layout'], cols: {} };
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
  // Roles kept but never shown or counted (the owner's choice): reserves.
  var HIDDEN_ROLES = ['Res'];
  function spotOk(s, f) {
    if (HIDDEN_ROLES.indexOf(s.r[3]) > -1) return false;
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
    var out = { spots: spots.length, events: 0, roles: {}, apps: {}, grid: {}, lastApp: {}, states: {}, levels: {}, first: '', last: '', list: [] };
    var evs = {};
    spots.forEach(function (s) {
      var e = s.e, r = s.r, d = r[6] || e.d || '', st = r[1] || e.st, apps = appList(r[2]);
      if (!evs[e.k]) { evs[e.k] = { e: e, d: e.d || d, roles: {} }; out.list.push(evs[e.k]); out.levels[e.lv] = (out.levels[e.lv] || 0) + 1; }
      out.roles[r[3]] = (out.roles[r[3]] || 0) + 1;
      if (st) out.states[st] = (out.states[st] || 0) + 1;
      (apps.length ? apps : ['?']).forEach(function (a) {
        out.apps[a] = (out.apps[a] || 0) + 1;
        var g = out.grid[r[3]] = out.grid[r[3]] || {}; g[a] = (g[a] || 0) + 1;
        if (d && d > (out.lastApp[a] || '')) out.lastApp[a] = d;
      });
      var label = (normApp(r[2]) || '?') + ' ' + r[3];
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
      var s = stats(j, f), byApp = {};
      APP_ORDER.forEach(function (a) {
        var g = function (r) { return (s.grid[r] || {})[a] || 0; };
        byApp[a] = { n: s.apps[a] || 0, CJP: g('CJP'), DD: g('DD'), E: g('E'), HD: g('HD') + g('ToF'), last: s.lastApp[a] || '' };
      });
      return { j: j, s: s, byApp: byApp, CJP: s.roles.CJP || 0, DD: s.roles.DD || 0, E: s.roles.E || 0, HD: (s.roles.HD || 0) + (s.roles.ToF || 0) };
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
  // Whole months from a date (YYYY-MM-DD, or a year alone: counted from 1 July) to now. null when there's no date.
  function monthsSince(d, now) {
    if (!d) return null;
    var t = Date.parse((/^\d{4}$/.test(d) ? d + '-07-01' : d) + 'T00:00:00Z'); if (isNaN(t)) return null;
    return Math.max(0, Math.floor(((now || Date.now()) - t) / (30.44 * 864e5)));
  }
  // "this month", "5 mo", "3 yr"
  function sinceText(m) { return m == null ? '' : m < 1 ? 'this month' : m < 24 ? m + ' mo' : Math.floor(m / 12) + ' yr'; }

  // Names that are probably the same judge, for an editor to merge or mark "not the same".
  // notSame: ['keyA||keyB', ...] (name keys, sorted). Returns [{ a, b, why }], a first-name-only judge first.
  function pairKey(a, b) { return a < b ? a + '||' + b : b + '||' + a; }
  function suggestions(idx, notSame) {
    var no = {}; (notSame || []).forEach(function (k) { no[k] = 1; });
    var out = [], seen = {};
    function shown(j) { return j.spots.some(function (x) { return spotOk(x, null); }); }
    function dismissed(a, b) { return a.keys.some(function (x) { return b.keys.some(function (y) { return no[pairKey(x, y)]; }); }); }
    function push(a, b, why) {
      var k = pairKey(a.id, b.id); if (seen[k] || a === b || dismissed(a, b) || !shown(a) || !shown(b)) return;
      seen[k] = 1; out.push({ a: a, b: b, why: why });
    }
    var full = idx.judges.filter(function (j) { return j.keys.some(function (k) { return k.indexOf('|') < 0; }); });
    idx.judges.forEach(function (j) {
      maybeSame(idx, j).forEach(function (o) { push(j, o, 'Same first name, both judged in ' + j.keys[0].split('|')[1]); });
    });
    var split = function (j) { var w = plain(j.name).split(/\s+/); return { given: w[0], surname: w.slice(1).join(' ') }; };
    for (var i = 0; i < full.length; i++) for (var k = i + 1; k < full.length; k++) {
      var a = full[i], b = full[k];
      if (Q && Q.nearNames(split(a), split(b))) push(a, b, 'Similar names');
    }
    var size = function (x) { return x.a.spots.length + x.b.spots.length; };
    return out.sort(function (x, y) { return size(y) - size(x); });
  }

  // The name to keep when judges are merged: a full name over a first name alone, then the longer first name
  // (Alexander over Alex), then the spelling with more panel spots.
  function fullestName(list) {
    var rank = function (j) { var w = plain(j.name).split(/\s+/), full = j.name.indexOf('(') < 0 && w.length > 1; return [full ? 1 : 0, full ? w[0].length : 0, j.spots.length]; };
    return list.slice().sort(function (a, b) {
      var x = rank(a), y = rank(b);
      for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i];
      return b.name.length - a.name.length;
    })[0].name;
  }
  // Ticked suggestions -> merges: pairs that share a judge join into one (A+B and B+C make A+B+C), named by fullestName.
  function mergeGroups(pairs) {
    var groupOf = {}, groups = [];
    (pairs || []).forEach(function (x) {
      var ga = groupOf[x.a.id], gb = groupOf[x.b.id];
      if (ga && gb && ga !== gb) { gb.judges.forEach(function (j) { ga.judges.push(j); groupOf[j.id] = ga; }); groups.splice(groups.indexOf(gb), 1); }
      var g = ga || gb;
      if (!g) { g = { judges: [] }; groups.push(g); }
      [x.a, x.b].forEach(function (j) { if (groupOf[j.id] !== g) { g.judges.push(j); groupOf[j.id] = g; } });
    });
    return groups.map(function (g) {
      return { name: fullestName(g.judges), judges: g.judges, keys: [].concat.apply([], g.judges.map(function (j) { return j.keys; })) };
    });
  }

  /* ---------- AGC qualifying events: are their panels here? ----------
     agcEvents: the Events page's list ({ id, name, begin, host }), ticked for AGC. A national event (host Australia)
     matches panels of that kind (National Clubs, else national) in its year; a state event matches that state's
     panels dated from 3 days before to 6 days after its start. links: { event id: panel event key } set by an editor
     win over that. Returns [{ ev, panel (or null), linked }], newest first. */
  var AGC_DAYS_BEFORE = 3, AGC_DAYS_AFTER = 6;
  function agcKind(ev) { return /^australia$/i.test(text(ev.host)) || /^aus\b/i.test(text(ev.name)) ? (/club/i.test(ev.name) ? 'clubs' : 'national') : ''; }
  function agcCandidates(ev, panelEvents) {
    var y = text(ev.begin).slice(0, 4), kind = agcKind(ev), st = cleanState(ev.host);
    return (panelEvents || []).filter(function (p) {
      if (kind) return p.lv === kind && text(p.d).slice(0, 4) === y;
      return p.lv === 'state' && p.st === st && Math.abs(+text(p.d).slice(0, 4) - +y) <= 1;
    }).sort(function (a, b) { return Math.abs(dayDiff(a.d, ev.begin)) - Math.abs(dayDiff(b.d, ev.begin)); });
  }
  function dayDiff(d, begin) { var x = Date.parse(text(d).length === 4 ? d + '-07-01' : d), y = Date.parse(begin); return isNaN(x) || isNaN(y) ? 1e9 : Math.round((x - y) / 864e5); }
  function agcPanels(agcEvents, panelEvents, links) {
    var byK = {}; (panelEvents || []).forEach(function (p) { byK[p.k] = p; });
    return (agcEvents || []).map(function (ev) {
      var k = links && links[ev.id];
      if (k && byK[k]) return { ev: ev, panel: byK[k], linked: true };
      var c = agcCandidates(ev, panelEvents).filter(function (p) {
        if (agcKind(ev)) return true;
        var n = dayDiff(p.d, ev.begin); return /-/.test(p.d) && n >= -AGC_DAYS_BEFORE && n <= AGC_DAYS_AFTER;
      });
      return { ev: ev, panel: c[0] || null, linked: false };
    }).sort(function (a, b) { return text(b.ev.begin).localeCompare(text(a.ev.begin)); });
  }

  // Who to ask for an AGC event's panels: its state's judging coordinator. None for National Clubs and the AGC
  // (the owner is the national coordinator).
  function agcRegion(ev) { return agcKind(ev) ? '' : cleanState(ev.host); }
  // A short, friendly email asking a coordinator for an event's panels (the owner's voice). contact: { name, email };
  // from: the editor's name (first name used); today: 'YYYY-MM-DD'. Returns { subject, body, href (a mailto: link), gmail (Gmail's compose window) }.
  function panelEmail(ev, contact, from, today) {
    var first = text(contact && contact.name).split(' ')[0], me = text(from).split(' ')[0];
    var past = text(ev.begin) && text(ev.begin) < (today || new Date().toISOString().slice(0, 10));
    var subject = 'Judging panels - ' + text(ev.name);
    var body = (first ? 'Hey ' + first + ',' : 'Hey,') + '\n\n' +
      (past ? 'Hope ' + text(ev.name) + ' went well!' : 'Hope everything\u2019s coming together for ' + text(ev.name) + '!') +
      ' Could you please send through the judging panels when you get a chance? It\u2019s for my records and sanctioning :)\n\n' +
      'Cheers,' + (me ? '\n' + me : '');
    var to = text(contact && contact.email);
    var q = encodeURIComponent;
    // gmail: opens Gmail's compose window (the Gmail app on most phones); href: a plain mailto: link for any email app.
    return { subject: subject, body: body, href: 'mailto:' + to + '?subject=' + q(subject) + '&body=' + q(body),
      gmail: 'https://mail.google.com/mail/?view=cm&fs=1&to=' + q(to) + '&su=' + q(subject) + '&body=' + q(body) };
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
    build: build, spotOk: spotOk, stats: stats, table: table, maybeSame: maybeSame, present: present,
    pdfTitle: pdfTitle, dayDate: dayDate, readPanelPdf: readPanelPdf, monthsSince: monthsSince, sinceText: sinceText,
    pairKey: pairKey, suggestions: suggestions, fullestName: fullestName, mergeGroups: mergeGroups,
    agcKind: agcKind, agcCandidates: agcCandidates, agcPanels: agcPanels, agcRegion: agcRegion, panelEmail: panelEmail, splitByDate: splitByDate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.JudgeHistoryRules = API;
})(this);
