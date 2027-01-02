/* ==========================================================================
   SQUAD (squad.html)
   One row per athlete in the national squad, senior individual trampoline, against what it took to reach the semi-final and
   final of a World Cup or World Championships.

   Private: who is in the squad is kept by the proxy (worker /squad/..., KV 'squad:data') and only sent to a signed-in editor, or to
   a selector signed in with the selectors' password. It is never kept on the device or put in the address.
   Rules in js/squad-rules.js. Events, graphs and copying are shared with Event Analysis and Selectors (js/analysis-shared.js).
   ========================================================================== */
(function () {
  'use strict';
  var R = window.AnalysisRules, L = window.SelectorsRules, Q = window.SquadRules, X = window.AnalysisShared, A = window.AthleteRules, SR = window.SelectionRules;
  var SI = window.JudgleSignIn, ST = window.JudgleStorage, KEYS = ST.KEYS;
  var $ = function (id) { return document.getElementById(id); };
  var esc = JudgleUtils.escapeHtml, KEY = X.KEY, base = JudgleSporttech.proxyBase();
  var STORE = X.store(), run = 0;

  var S = { disc: 'TRP', sex: '', span: '12m', from: 'all', vs: '', m: 'all', marks: ['semi', 'fin'] };
  var DEFAULTS = JSON.parse(JSON.stringify(S));
  var FROM = [['all', 'All events'], ['intl', 'World Cups and Worlds']];
  // How the gap is put in words
  var SAY = { dd: 'DD', tof: 'time of flight', e: 'execution', hd: 'HD' };
  // P: what must never be in the address. squad: as the worker sent it. open: the athlete whose card is open. picks: results picked by hand for a name.
  var P = { squad: null, editor: null, selector: null, asEditor: false, open: null, picks: {}, people: [], peopleFor: '', loaded: null, dirty: false };

  function today() { return new Date().toISOString().slice(0, 10); }
  function status(text, cls) { $('statusText').textContent = text; $('liveDot').className = 'ig-dot' + (cls ? ' ' + cls : ''); }
  function known(list, id) { return list.some(function (x) { return (x.id || x[0]) === id; }); }
  function dateText(d, o) { var x = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); return isNaN(x) ? '' : x.toLocaleDateString('en-AU', Object.assign({ day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }, o)); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  /* ---------- the address: only what differs from the start, and never a name ---------- */
  function readAddress() {
    var q = new URLSearchParams(location.search);
    Object.keys(DEFAULTS).forEach(function (k) { if (q.has(k)) S[k] = k === 'marks' ? q.get(k).split(',').filter(function (x) { return x && x !== 'none'; }) : q.get(k); });
    S.disc = Q.disc(S.disc).id;
    if (S.sex !== 'M' && S.sex !== 'F') S.sex = '';
    if (!known(Q.SPANS, S.span)) S.span = DEFAULTS.span;
    if (!known(FROM, S.from)) S.from = DEFAULTS.from;
    if (S.m !== 'all' && !known(Q.disc(S.disc).measures, S.m)) S.m = DEFAULTS.m;
  }
  function address() {
    var q = new URLSearchParams(), proxy = new URLSearchParams(location.search).get('proxy');
    if (proxy) q.set('proxy', proxy);
    Object.keys(DEFAULTS).forEach(function (k) { var v = String(S[k]); if (v !== String(DEFAULTS[k])) q.set(k, v || 'none'); });
    var s = q.toString().replace(/%2C/g, ',');
    return location.pathname + (s ? '?' + s : '');
  }

  /* ---------- talking to the proxy ---------- */
  function post(path, body, headers) {
    var h = Object.assign({ 'Content-Type': 'application/json' }, headers || (P.editor ? { 'X-Editor-Session': P.editor.token } : P.selector ? { 'X-Squad-Session': P.selector.token } : {}));
    return fetch(base + path, { method: 'POST', headers: h, body: JSON.stringify(body || {}), cache: 'no-store' }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || 'The proxy replied ' + r.status); e.status = r.status; e.data = j; throw e; }
        return j;
      });
    });
  }
  function signedOut(msg) {
    P.squad = null; P.open = null; P.picks = {}; P.dirty = false; run++;
    ['now', 'spread', 'athletes', 'sqCheck', 'warnings'].forEach(function (id) { $(id).innerHTML = ''; });
    $('spreadKey').textContent = ''; $('sqText').value = ''; $('sqTitle').value = ''; $('newPassText').textContent = ''; $('newPass').classList.add('hidden');
    $('app').classList.add('hidden'); $('signinCard').classList.remove('hidden'); $('headSub').textContent = 'For selectors';
    $('signinError').textContent = msg || ''; mode(P.asEditor); status('Signed out', 'wait');
  }
  function mode(editor) {
    P.asEditor = editor;
    $('signinText').textContent = editor ? 'Editors can change the squad and the selectors\u2019 password. It is the same password as AGC Qualification and Events.' : 'Athletes are named here, so this page is private. Ask the editor for the selectors\u2019 password.';
    $('pwLabel').textContent = editor ? 'Editor password' : 'Selectors\u2019 password';
    $('btnMode').textContent = editor ? 'I\u2019m a selector' : 'I\u2019m an editor';
  }
  function signIn(ev) {
    ev.preventDefault();
    var pw = $('pw').value.trim(), name = $('who').value.trim().slice(0, 40), remember = $('remember').checked, editor = P.asEditor;
    $('signinError').textContent = ''; status('Signing in...', 'wait');
    // A password goes in a header, which only takes plain characters.
    if (/[^\x20-\x7e]/.test(pw)) { $('signinError').textContent = 'That password is not right.'; status('Signed out', 'wait'); return; }
    post(editor ? '/qualify/editor' : '/squad/signin', { name: name, remember: remember }, editor ? { 'X-Editor-Password': pw } : { 'X-Squad-Password': pw }).then(function (d) {
      var v = SI.save(editor ? KEYS.editorSignin : KEYS.squadSignin, { token: d.token, name: d.name, expires: d.expires }, remember);
      P.editor = editor ? v : null; P.selector = editor ? null : v; $('pw').value = '';
      load();
    }, function (e) { status('Signed out', 'wait'); $('signinError').textContent = e.status ? e.message : 'Couldn\u2019t reach the Judgle proxy. Check your connection and try again.'; });
  }
  function signOut() { SI.clear(P.editor ? KEYS.editorSignin : KEYS.squadSignin); P.editor = P.selector = null; signedOut(); }

  function load() {
    if (!base) { status('No connection', 'err'); return; }
    status('Loading the squad...', 'wait');
    post('/squad/get').then(setSquad, function (e) {
      if (e.status === 401) { SI.clear(P.editor ? KEYS.editorSignin : KEYS.squadSignin); P.editor = P.selector = null; signedOut(e.message); } else status(e.message || 'No connection', 'err');
    });
  }
  // What the worker sent: after signing in, saving the list, or a new password.
  function setSquad(d) {
    P.squad = d; P.picks = {}; P.dirty = false;
    d.athletes.forEach(function (a) { if (a.k) P.picks[a.n] = a.k; });
    $('signinCard').classList.add('hidden'); $('app').classList.remove('hidden');
    $('headSub').textContent = d.athletes.length ? d.title || 'National squad' : 'For selectors';
    var me = P.editor || P.selector;
    $('signedIn').innerHTML = 'Signed in' + (me && me.name ? ' as <strong>' + esc(me.name) + '</strong>' : '') + (d.canEdit ? ' (editor)' : '') + ' \u00b7 <button type="button" id="btnSignOut">Sign out</button>';
    $('listCard').classList.toggle('hidden', !d.canEdit); $('passCard').classList.toggle('hidden', !d.canEdit);
    if (d.canEdit) { $('sqTitle').value = d.title; $('sqText').value = Q.listText(d.athletes); $('savedText').textContent = d.at ? 'Saved ' + dateText(d.at) + (d.by ? ' by ' + d.by : '') : ''; if (!d.athletes.length) $('listCard').open = true; password(d.password); }
    (P.loaded = P.loaded || STORE.load()).then(show);
  }

  /* ---------- drawing the page ---------- */
  function sexes() { return R.SEXES.filter(function (s) { return !S.sex || s[0] === S.sex; }); }
  function kindIntl(e) { var k = R.kindOf(e); return k === 'wcup' || k === 'worlds'; }
  // Every athlete with results in these events, read and matched across events as on the Athlete Dashboard (its merges apply).
  function readPeople(ids) {
    var got = ids.filter(function (id) { return STORE.models[id]; }), key = got.join(); if (key === P.peopleFor) return;
    P.peopleFor = key;
    P.people = A.analyse(got.map(function (id) { return STORE.models[id]; }), {
      meta: got.map(function (id) { var e = STORE.byId[id]; return { id: id, name: e.name, host: R.isOverseas(e) ? 'Other' : e.host || 'Australia' }; }), merges: STORE.decisions.merges || [] }).people;
  }
  function inDisc(d) { return P.squad.athletes.filter(function (a) { return (a.d || 'TRP') === d; }); }
  function find(a) { return Q.find(P.people, a, (STORE.decisions.notSame || []).map(function (n) { return [n.a, n.b]; })); }
  function show() {
    if (!P.squad) return;
    var mine = ++run, per = Q.period(S.span, today());
    // Selectors only see the disciplines that have a squad. Editors see all three, so they can add one.
    var discs = Q.DISCS.filter(function (d) { return P.squad.canEdit || inDisc(d.id).length; });
    if (discs.length && !known(discs, S.disc)) { S.disc = discs[0].id; S.m = 'all'; }
    $('discSeg').innerHTML = discs.map(function (d) { var on = d.id === S.disc; return '<button type="button" data-disc="' + d.id + '"' + (on ? ' class="on"' : '') + ' aria-pressed="' + on + '">' + esc(d.name) + '</button>'; }).join('');
    $('discSeg').classList.toggle('hidden', discs.length < 2);
    Array.prototype.forEach.call($('sexSeg').querySelectorAll('button'), function (b) { var on = b.getAttribute('data-sex') === S.sex; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    // Not every World Cup has double mini and tumbling, so for those the events are read first to see which ones do.
    var refs = L.eventsIn(STORE.events, 'cycle', today()).slice().reverse();
    if (S.disc === 'TRP') choose(refs, mine, per);
    else STORE.need(refs.map(function (e) { return e.id; }), busy).then(function () { if (mine === run) choose(refs.filter(function (e) { return R.pick(STORE.rows[e.id] || [], { disc: S.disc, group: 'SEN' }).length; }), mine, per); });
  }
  function busy(text) { status(text, 'wait'); }
  // refs: the events to compare with, newest first
  function choose(refs, mine, per) {
    var D = Q.disc(S.disc), vs = refs.filter(function (e) { return e.id === S.vs; })[0] || refs.filter(function (e) { return R.kindOf(e) === 'worlds'; })[0] || refs[0];
    if (!vs) { status('The events couldn\u2019t be loaded', 'err'); return; }
    if (S.vs && vs.id !== S.vs) S.vs = '';
    function opts(list, on) { return list.map(function (s) { return X.option(s[0], s[1], s[0] === on); }).join(''); }
    $('spanSel').innerHTML = opts(Q.SPANS, S.span); $('fromSel').innerHTML = opts(FROM, S.from);
    $('vsSel').innerHTML = refs.map(function (e) { return X.option(e.id, R.shortName(e), e === vs); }).join('');
    $('measureSeg').innerHTML = [{ id: 'all', label: D.together.map(function (k) { return Q.measure(S.disc, k).label; }).join(' \u00b7 ') }].concat(D.measures).map(function (x) { return '<button type="button" data-m="' + x.id + '"' + (x.id === S.m ? ' class="on"' : '') + ' aria-pressed="' + (x.id === S.m) + '">' + esc(x.label) + '</button>'; }).join('');
    history.replaceState(null, '', address());
    function within(a, b) { return STORE.events.filter(function (e) { return (e.begin || '') >= a && (!b || e.begin < b) && (S.from === 'all' || kindIntl(e)); }).map(function (e) { return e.id; }); }
    var ids = within(per.from), before = per.before ? within(per.before[0], per.before[1]) : [];
    if (ids.indexOf(vs.id) < 0) ids.push(vs.id);
    STORE.need(ids, busy).then(function () {
      if (mine !== run) return;
      var said = STORE.ready(ids); status(said[0], said[1]);
      readPeople(ids); draw(vs, per, false);
      // The year before, for the change: loaded after, so the page is useful straight away.
      if (!before.length) return;
      STORE.need(before, busy).then(function () {
        if (mine !== run) return;
        said = STORE.ready(ids.concat(before)); status(said[0], said[1]);
        readPeople(ids.concat(before)); draw(vs, per, true);
      });
    });
  }

  function draw(vs, per, withBefore) {
    X.hideTip();
    var D = Q.disc(S.disc), list = inDisc(S.disc), vsName = R.shortName(vs), field = R.pick(STORE.rows[vs.id] || [], { disc: S.disc, group: 'SEN' }), noSex = [];
    var level = {}; R.SEXES.forEach(function (s) { level[s[0]] = Q.level(R.pick(field, { sex: s[0] }), S.disc); });
    // One entry per athlete, in the list's order.
    var all = list.map(function (a) {
      var f = find(a), p = f.person, g = a.g || (p && p.gender) || '', o = { disc: S.disc, intl: S.from === 'intl' }; if (!g) noSex.push(a.n);
      return { n: a.n, g: g, p: p, twins: f.twins, joined: f.joined, r: Q.row(p ? Q.routines(p, Object.assign({ from: per.from }, o)) : [], withBefore && p ? Q.routines(p, Object.assign({ from: per.before[0], to: per.before[1] }, o)) : null, level[g], S.disc) };
    });
    var groups = sexes().map(function (s) { return { sex: s[0], title: s[1], lv: level[s[0]], list: all.filter(function (x) { return x.g === s[0]; }) }; }).filter(function (g) { return g.list.length; });
    if (noSex.length && !S.sex) groups.push({ sex: '', title: 'Men or women not known', lv: null, list: all.filter(function (x) { return !x.g; }) });
    $('emptyCard').classList.toggle('hidden', list.length > 0);
    $('emptyTitle').textContent = P.squad.athletes.length ? 'No ' + D.name.toLowerCase() + ' squad yet' : 'No squad yet';
    $('emptyText').textContent = P.squad.canEdit ? 'Add the athletes under Squad list' + (P.squad.athletes.length ? ', below the ' + D.name + ' heading' : '') + ', then Save.' : 'The editor hasn\u2019t added the squad yet.';
    $('controls').classList.toggle('hidden', !P.squad.athletes.length); $('filters').classList.toggle('hidden', !list.length);
    ['nowCard', 'spreadCard', 'tableCard'].forEach(function (id) { $(id).classList.toggle('hidden', !list.length); });
    if (list.length) { now(D, groups, vsName); spread(D, groups, vsName); table(D, groups, vs, vsName); }
    if (P.squad.canEdit) check();
  }

  // A double mini or tumbling score is both passes added: said once in each section's note.
  function bothText(D) { return D.id === 'TRP' ? '' : ' A round is both passes added together.'; }
  function now(D, groups, vsName) {
    $('nowNote').textContent = 'How many of the squad have a usual score at or above the score that reached the semi-final and the final at ' + vsName + '. A usual score is the middle one of their complete ' + D.many + '.' + bothText(D) + ' Athletes with no complete ' + D.one + ' in this period are counted in the total.';
    $('now').innerHTML = groups.filter(function (g) { return g.lv; }).map(function (g) {
      var h = Q.headline(g.list.map(function (x) { return x.r; })), none = g.list.filter(function (x) { return !x.r.usual; }).length;
      function line(k, text) { return '<div><dt>' + KEY[k] + ' ' + text + '</dt><dd>' + R.fmt(g.lv.v.total[k]) + '</dd></div>'; }
      return '<div class="se-tile"><h3>' + esc(g.title) + '</h3><p class="se-big">' + (g.lv.v.total.semi == null ? '<b>-</b> no semi-final was held' : '<b>' + h.semi + ' of ' + h.n + '</b> at the semi-final score') + '</p><p class="se-big se-mid"><b>' + h.fin + ' of ' + h.n + '</b> at the final score</p><dl>' +
        line('semi', 'Semi-final cut-off') + line('fin', D.id !== 'TRP' && g.lv.v.total.semi != null ? 'Final level' : 'Final cut-off') + (none ? '<div><dt>No complete ' + D.one + ' yet</dt><dd>' + none + '</dd></div>' : '') + '</dl></div>';
    }).join('');
  }

  function gaGuides(g, m) { return S.marks.indexOf('ga') > -1 && g.sex ? L.bands('snrTeam', g.sex, S.disc).filter(function (b) { return b.v[m.id] != null; }).map(function (b) { return { k: b.k, v: b.v[m.id] }; }) : []; }
  function spread(D, groups, vsName) {
    var all = S.m === 'all', m = Q.measure(S.disc, S.m), TOGETHER = D.together.map(function (k) { return Q.measure(S.disc, k); }), ga = !all && groups.some(function (g) { return gaGuides(g, m).length; }), missing = [];
    $('spreadNote').textContent = (all ? 'Each athlete has a graph for ' + TOGETHER.map(function (x) { return x.label; }).join(D.together.length > 2 ? ', ' : ' and ') + ', and each' : 'Each row is one athlete, and each') + ' dot is one of their complete ' + D.many + '.' + bothText(D) + ' The upright line, with its number on top, is their usual score: the middle one, with half their ' + D.many + ' above it and half below. S and F mark what it took to reach the semi-final and the final at ' + vsName +
      (D.id === 'TRP' ? '. On Total that is the lowest score that got through. On the other numbers it is what three in four of those who got through reached. ' :
        '. On Total, S is the lowest score that got through. The semi-final is only one pass, so F is what three in four finalists scored over both passes in qualification. If there was no semi-final, F is the lowest score that got through. On DD and E, both are what three in four of those who got through reached. ') +
      (all ? 'The graphs are lined up on the semi-final (or the final, if there was no semi-final), so anything left of that line is short of it. The number on the right is how far their usual score is above or below it.' : R.scaleText(m).trim()) + ' Tap a row for its numbers.';
    $('markChips').innerHTML = X.chips([['semi', 'Semi-final', 'semi'], ['fin', 'Final', 'fin']].concat(all ? [] : [['ga', 'GA ' + L.scoresYear() + ' team scores', 'guide']]), S.marks, 'mark');
    $('spreadLegend').innerHTML = [['aus', D.id === 'TRP' ? 'One routine' : 'One round (both passes)'], ['mid', 'Usual score']].map(function (k) { return '<span>' + KEY[k[0]] + esc(k[1]) + '</span>'; }).join('');
    $('spread').innerHTML = '';
    var tiny = groups.some(function (g) { return g.list.some(function (x) { return x.r.done > 20; }); });
    function number(u, id) { return R.fmt(u.v[id]) + (u.n < Q.ENOUGH ? '*' : ''); }
    function done(x) { return x.r.done + ' of ' + x.r.started + ' ' + D.many + ' complete'; }
    var drew = all ? X.together($('spread'), groups.map(function (g) {
      return { title: g.title, lv: g.lv && g.lv.v, rows: g.list.filter(function (x) { if (!x.r.usual) missing.push(x.n); return x.r.usual; }).map(function (x) {
        var by = {}; TOGETHER.forEach(function (q) { var d = R.describe(x.r.rows, q.id); by[q.id] = d && { d: d, bar: x.r.usual.v[q.id], value: number(x.r.usual, q.id) }; });
        return { label: x.n, rows: x.r.rows, tiny: tiny, by: by, done: done(x) };
      }) };
    }), TOGETHER, { marks: S.marks, bar: 'Usual' }) : X.strips($('spread'), groups.map(function (g) {
      return { title: g.title, guides: gaGuides(g, m), lv: g.lv && g.lv.v[m.id], rows: g.list.map(function (x) {
        var d = R.describe(x.r.rows, m.id), u = x.r.usual; if (!d) { missing.push(x.n); return null; }
        return { label: x.n, d: d, rows: x.r.rows, aus: true, tiny: tiny, bar: u.v[m.id], value: number(u, m.id),
          lines: ['Usual ' + R.fmt(u.v[m.id]), 'Lowest ' + R.fmt(d.min) + ', highest ' + R.fmt(d.max), done(x)] };
      }).filter(Boolean) };
    }), m, { stat: 'median', unit: D.many, marks: S.marks, quiet: true, bar: 'Usual' });
    var few = drew && groups.some(function (g) { return g.list.some(function (x) { return x.r.usual && x.r.usual.n < Q.ENOUGH; }); });
    $('spreadKey').textContent = (few ? '* fewer than three complete ' + D.many + '. ' : '') + (drew ? '' : 'No complete ' + D.many + ' in this period. ') + (missing.length ? 'No complete ' + D.one + ' in this period: ' + missing.join(', ') + '.' : '') + (ga ? ' A, B, C: GA\u2019s ' + L.scoresYear() + ' senior team scores.' : '');
  }

  function gapCell(v) { return '<td' + (v != null && Math.round(v * 100) >= 0 ? ' class="se-up"' : '') + '>' + R.fmtGap(v) + '</td>'; }
  function table(D, groups, vs, vsName) {
    var few = false, used = [vs];
    $('tableNote').textContent = 'Usual is their usual score: the middle one of their complete ' + D.many + ', with half above it and half below.' + bothText(D) + ' The small number under it is the change on the year before, when both years have three or more. Best is their highest total, in green when it would have made the semi-final. To semi and To final are how far their usual score is above (+) or below (\u2212) the score that got through at the event you compare with. Done is how many of their ' + D.many + ' were complete' + (D.id === 'TRP' ? '' : ', with both passes finished') + '. Athletes are in the squad list\u2019s order, not ranked. Tap a name for where the gap is and every event.';
    $('tableKey').textContent = '* fewer than three complete ' + D.many + ', so it is only a rough guide';
    $('athletes').innerHTML = groups.map(function (g) {
      return '<h3 class="an-sex">' + esc(g.title) + '</h3><div class="ig-table-wrap an-table"><table><thead><tr><th scope="col">Athlete</th><th scope="col">Usual</th><th scope="col">Best</th><th scope="col">To semi</th><th scope="col">To final</th><th scope="col">Done</th></tr></thead><tbody>' +
        g.list.map(function (x) {
          var r = x.r, u = r.usual, on = P.open === x.n, star = u && u.n < Q.ENOUGH; if (star) few = true;
          r.rows.forEach(function (q) { var e = STORE.byId[q.ev]; if (e && used.indexOf(e) < 0) used.push(e); });
          return '<tr' + (on ? ' class="sq-on"' : '') + '><td><button type="button" class="sq-name" data-open="' + esc(x.n) + '" aria-expanded="' + on + '">' + esc(x.n.replace(/\S+$/, '')) + '<span>' + esc(/\S+$/.exec(x.n)[0]) + '<i class="fa-solid fa-chevron-right" aria-hidden="true"></i></span></button></td>' +
            (u ? '<td' + (star ? ' class="an-few"' : '') + '>' + R.fmt(u.v.total) + (star ? '*' : '') + (r.change != null ? '<small>' + R.fmtGap(r.change) + '</small>' : '') + '</td><td' + (r.bestSemi ? ' class="se-up"' : '') + '>' + R.fmt(r.best) + '</td>' : '<td class="sq-none">-</td><td class="sq-none">-</td>') + gapCell(r.semi) + gapCell(r.fin) +
            '<td>' + (r.started ? Math.round(r.done / r.started * 100) + '%<small>' + r.done + '/' + r.started + '</small>' : '<span class="sq-none">-</span>') + '</td></tr>' + (on ? '<tr class="sq-more"><td colspan="6">' + card(D, x, g, vs, vsName) + '</td></tr>' : '');
        }).join('') + '</tbody></table></div>';
    }).join('');
    $('tableKey').classList.toggle('hidden', !few);
    var home = used.some(function (e) { return !R.isOverseas(e); });
    $('warnings').innerHTML = R.warnings(S.disc, used, ['total']).concat(home ? ['Australian events are counted. The same athletes\u2019 E is usually about ' + D.homeE + ' higher there than overseas, so an E gap is likely bigger than it looks.'] : []).map(function (w) { return '<p class="an-warn"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><span>' + esc(w) + '</span></p>'; }).join('');
  }

  // One athlete: where the gap is, GA's scores, and every event.
  function card(D, x, g, vs, vsName) {
    var r = x.r, u = r.usual, html = '';
    if (!x.p) return '<div class="sq-card"><p>No results found under this name.' + (P.squad.canEdit ? ' Check the spelling under Squad list.' : '') + '</p></div>';
    if (u && g.lv) {
      var there = r.to === 'fin' ? 'final' : 'semi-final', who = r.to === 'fin' ? 'finalists' : 'semi-finalists';
      html += '<h4>Where the gap is</h4><p>' + (r[r.to] != null && r[r.to] >= 0 ? 'Their usual score would have reached the ' + there + ' at ' : 'Their usual score would have been ' + L.ordinal(r.place.place) + ' of ' + r.place.of + ' in qualification at ') + esc(vsName) + '. ' +
        (r.short ? 'Furthest from the ' + who + ' on ' + SAY[r.short] + '.' : 'Level with the ' + who + ' on every part.') + '</p>' +
        '<div class="an-table"><table><thead><tr><th scope="col"></th><th scope="col">Usual</th><th scope="col">To semi</th><th scope="col">To final</th></tr></thead><tbody>' +
        r.parts.map(function (p) { return '<tr' + (p.id === r.short ? ' class="sq-short"' : '') + '><td>' + esc(Q.measure(S.disc, p.id).label) + '</td><td>' + R.fmt(p.usual) + '</td>' + gapCell(p.semi) + gapCell(p.fin) + '</tr>'; }).join('') +
        '<tr class="an-all"><td>Total</td><td>' + R.fmt(u.v.total) + '</td>' + gapCell(r.semi) + gapCell(r.fin) + '</tr></tbody></table></div>';
    }
    var ga = gaText(x.p);
    if (ga) html += '<h4>GA\u2019s ' + L.scoresYear() + ' scores, last 12 months</h4>' + ga;
    var places = {}; x.r.rows.forEach(function (q) { var e = STORE.byId[q.ev]; if (!places[q.ev] && e && kindIntl(e)) places[q.ev] = Q.places(R.pick(STORE.rows[q.ev] || [], { disc: S.disc, group: 'SEN', sex: g.sex }), S.disc); });
    var evs = Q.events(r.rows, places, Q.reached(x.p, S.disc));
    html += '<h4>Events</h4>' + (evs.length ? '<ul class="sq-evs">' + evs.map(function (e) {
      var ev = STORE.byId[e.ev];
      return '<li><span>' + esc(ev ? R.shortName(ev) : e.title) + '</span><b>' + R.fmt(e.best) + '</b><small>' + esc([dateText(e.begin, { year: undefined }) + ' ' + e.begin.slice(0, 4), e.got && e.got !== 'Qualification' ? e.got : '', e.place ? L.ordinal(e.place) : '', D.id !== 'TRP' && e.started === 1 ? (e.done ? 'both passes complete' : 'a pass not complete') : e.done + ' of ' + e.started + ' complete'].filter(Boolean).join(' \u00b7 ')) + '</small></li>';
    }).join('') + '</ul>' : '<p class="ig-muted">No senior results in this period.</p>');
    // The dashboard link comes first: a long list of events would push it off the screen.
    return '<div class="sq-card"><p class="sq-dash"><a href="athlete.html?athlete=' + encodeURIComponent(x.p.key) + '&amp;disc=' + S.disc + '">Open in the Athlete Dashboard <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a></p>' +
      (x.twins ? '<p class="ig-muted">Another athlete has the same name, with a different year of birth. Check these are the right results.</p>' : '') + html + '</div>';
  }
  // The best GA senior team and squad score hit in the last 12 months, and what is missing for the next one up (js/selection-rules.js).
  function gaText(p) {
    var chosen = {}, ev = STORE.decisions.selectionEvents || {}; Object.keys(ev).forEach(function (k) { chosen[k] = ev[k].events || []; });
    return [['snrTeam', 'Team'], ['snrSquad', 'Squad']].map(function (s) {
      var res = SR.evaluate(SR.setFor(s[0], S.disc), p, S.disc, { asOf: today(), events: chosen }); if (!res || (!res.best && !(res.next && res.next.check))) return '';
      var nx = res.next && res.next.check;
      return '<p><strong>' + s[1] + ':</strong> ' + (res.best ? esc(SR.bandName(res.best.band)) : 'none yet') + (nx ? '. ' + (res.best ? 'Next, ' : 'Closest, ') + esc(SR.bandName(res.next.band)) + ': ' + nx.parts.map(function (q) { return esc(q.short) + ' ' + (q.ok ? '\u2713' : esc(SR.gapText(q))); }).join(', ') : '') + '</p>';
    }).join('');
  }

  /* ---------- editors: the squad list ---------- */
  // The names as typed, each with the results it finds.
  function check() {
    var got = Q.parseList($('sqText').value), last = '', heads = got.athletes.some(function (a) { return a.d !== 'TRP'; });
    $('sqCheck').innerHTML = got.athletes.map(function (a) {
      var D = Q.disc(a.d), head = heads && a.d !== last ? '<li class="sq-h">' + esc(D.name) + '</li>' : ''; last = a.d;
      var f = find({ n: a.n, k: P.picks[a.n], d: a.d }), p = f.person, n = p ? Q.routines(p, { disc: a.d }).length : 0, other = p && P.picks[a.n];
      var say = p ? (other ? 'results of ' + p.name + ', ' : '') + (n ? plural(n, D.one) + ' found' : 'found, but no ' + D.name.toLowerCase() + ' results yet') + (f.twins ? '. Another athlete has this name too' : '') : f.near.length ? 'not found. Is it:' : 'no results yet';
      return head + '<li' + (p && n ? '' : ' class="sq-warn"') + '><i class="fa-solid ' + (p && n ? 'fa-check' : 'fa-circle-question') + '" aria-hidden="true"></i><span>' + esc(a.n) + '</span><span class="ig-muted">' + esc(say) + '</span>' +
        f.near.map(function (q) { return '<button type="button" class="ig-btn" data-pick="' + esc(a.n) + '" data-key="' + esc(q.key) + '">' + esc(q.name) + '</button>'; }).join('') +
        (other ? '<button type="button" class="ig-btn" data-pick="' + esc(a.n) + '" data-key="">Undo</button>' : '') + '</li>';
    }).join('');
    $('sqLeft').textContent = got.left.length ? 'Left out: ' + got.left.join('; ') : '';
    $('btnSave').disabled = !P.dirty || !got.athletes.length;
    return got.athletes;
  }
  function edited() { P.dirty = true; check(); }
  function save() {
    var list = check().map(function (a) { var p = find({ n: a.n, k: P.picks[a.n], d: a.d }).person; return { n: a.n, g: a.g || (p && p.gender) || '', d: a.d, k: P.picks[a.n] || '' }; });
    $('btnSave').disabled = true; status('Saving...', 'wait');
    post('/squad/save', { base: P.squad.rev, title: $('sqTitle').value.trim(), athletes: list }).then(function (d) { P.open = null; setSquad(d); status('Saved', 'ok'); }, function (e) {
      $('btnSave').disabled = false; status('Not saved', 'err');
      if (e.status === 401) { SI.clear(KEYS.editorSignin); P.editor = null; signedOut(e.message); return; }
      if (e.status === 409 && confirm('The squad was changed on another device. Load that one? What you typed here will be lost.')) setSquad(e.data);
      else if (e.status !== 409) $('savedText').textContent = 'Couldn\u2019t save: ' + e.message;
    });
  }

  /* ---------- editors: the selectors' password ---------- */
  function password(p) {
    $('passText').textContent = p.on ? 'On since ' + dateText(p.at) + (p.by ? ', made by ' + p.by : '') : 'None yet, so only editors can open this page';
    $('btnNewPass').textContent = p.on ? 'Make a new password' : 'Make a password'; $('btnPassOff').classList.toggle('hidden', !p.on);
  }
  function changePassword(op) {
    var on = P.squad.password && P.squad.password.on;
    if (on && !confirm(op === 'off' ? 'Turn off the selectors\u2019 password? Every selector is signed out.' : 'Make a new password? The old one stops working and every selector is signed out.')) return;
    status('Saving...', 'wait');
    post('/squad/password', { op: op }).then(function (d) {
      P.squad.password = d.password; password(d.password); status('Ready', 'ok');
      $('newPassText').textContent = d.newPassword || ''; $('newPass').classList.toggle('hidden', !d.newPassword);
    }, function (e) { status('Not saved', 'err'); $('passText').textContent = 'That didn\u2019t work: ' + e.message; });
  }

  /* ---------- taps ---------- */
  function on(id, attr, act) { $(id).addEventListener('click', function (e) { var b = e.target.closest('[data-' + attr + ']'); if (b) act(b.getAttribute('data-' + attr), b); }); }
  document.addEventListener('DOMContentLoaded', function () {
    readAddress();
    on('discSeg', 'disc', function (v) { if (v === S.disc) return; S.disc = v; P.open = null; if (!known(Q.disc(v).measures, S.m)) S.m = 'all'; show(); });
    on('sexSeg', 'sex', function (v) { S.sex = v; show(); }); on('measureSeg', 'm', function (v) { S.m = v; show(); });
    on('markChips', 'mark', function (v) { S.marks = S.marks.indexOf(v) > -1 ? S.marks.filter(function (x) { return x !== v; }) : S.marks.concat([v]); show(); });
    on('athletes', 'open', function (v) { P.open = P.open === v ? null : v; show(); });
    on('sqCheck', 'pick', function (v, b) { var k = b.getAttribute('data-key'); if (k) P.picks[v] = k; else delete P.picks[v]; edited(); });
    [['spanSel', 'span'], ['fromSel', 'from'], ['vsSel', 'vs']].forEach(function (x) { $(x[0]).addEventListener('change', function () { S[x[1]] = this.value; show(); }); });
    $('signinForm').addEventListener('submit', signIn); $('btnMode').addEventListener('click', function () { $('signinError').textContent = ''; mode(!P.asEditor); $('pw').focus(); });
    $('signedIn').addEventListener('click', function (e) { if (e.target.id === 'btnSignOut') signOut(); });
    var wait = null; $('sqText').addEventListener('input', function () { clearTimeout(wait); wait = setTimeout(edited, 300); }); $('sqTitle').addEventListener('input', edited);
    $('btnSave').addEventListener('click', save);
    $('btnNewPass').addEventListener('click', function () { changePassword('new'); }); $('btnPassOff').addEventListener('click', function () { changePassword('off'); });
    $('btnCopyPass').addEventListener('click', function () { X.copyText($('newPassText').textContent, function () { X.copied($('btnCopyPass'), 'Copied'); }, function () { status('Couldn\u2019t copy: press and hold the password', 'err'); }); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.an-chart')) X.hideTip(); });
    var w = window.innerWidth; window.addEventListener('resize', function () { if (window.innerWidth !== w) { w = window.innerWidth; if (P.squad && STORE.events.length) show(); } });
    P.editor = SI.load(KEYS.editorSignin); P.selector = P.editor ? null : SI.load(KEYS.squadSignin);
    mode(false);
    if (P.editor || P.selector) load(); else signedOut();
  });
})();
