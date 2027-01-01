/* ==========================================================================
   EVENT ANALYSIS (analysis.html)
   Medians, averages, spread and completion for whole groups of routines: by event, over the years, by age group, and
   Australia against the rest of the world. No athlete is named. Rules in js/analysis-rules.js.
   Events: every WGYM results book (data/events), and the events on the suite's list (events.html) through the proxy.
   An event is only downloaded when a view needs it. The choices are kept in the address, so a link opens the same view.
   ========================================================================== */
(function () {
  'use strict';
  var R = window.AnalysisRules;
  var $ = function (id) { return document.getElementById(id); };
  var esc = JudgleUtils.escapeHtml;
  var DATA = window.AthleteData.create(JudgleSporttech.proxyBase());

  var VIEWS = ['events', 'time', 'ages', 'aus'];
  var S = { view: 'events', disc: 'TRP', sex: '', round: 'Q1', stat: 'median', ev: null, group: '', who: 'all', hide: [], range: false, m: '',
    series: 'worlds', age: '', set: '', aus: 'same', world: '' };
  var events = [], byId = {}, rowsOf = {}, failed = {}, run = 0, last = null;

  function status(text, cls) { $('statusText').textContent = text; $('liveDot').className = 'ig-dot' + (cls ? ' ' + cls : ''); }

  /* ---------- the address: ?view=events&ev=id,id ... only what differs from the start ---------- */
  var DEFAULTS = JSON.parse(JSON.stringify(S));
  function readAddress() {
    var q = new URLSearchParams(location.search);
    Object.keys(DEFAULTS).forEach(function (k) {
      if (!q.has(k)) return;
      var v = q.get(k);
      S[k] = k === 'ev' || k === 'hide' ? v.split(',').filter(Boolean) : k === 'range' ? v === '1' : v;
    });
    if (VIEWS.indexOf(S.view) < 0) S.view = 'events';
    if (!R.MEASURES[S.disc]) S.disc = 'TRP';
    if (!R.ROUNDS.some(function (r) { return r[0] === S.round; })) S.round = 'Q1';
    if (S.stat !== 'mean') S.stat = 'median';
    if (S.sex !== 'M' && S.sex !== 'F') S.sex = '';
  }
  var USED = { events: ['ev', 'group', 'who', 'hide', 'range'], time: ['series', 'age'], ages: ['set'], aus: ['aus', 'world'] };
  function address() {
    var q = new URLSearchParams(), proxy = new URLSearchParams(location.search).get('proxy');
    if (proxy) q.set('proxy', proxy);
    ['view', 'disc', 'sex', 'round', 'stat', 'm'].concat(USED[S.view]).forEach(function (k) {
      var v = Array.isArray(S[k]) ? S[k].join(',') : S[k] === true ? '1' : S[k] === false ? '' : S[k] || '';
      if (v && v !== String(DEFAULTS[k])) q.set(k, v);
    });
    var s = q.toString().replace(/%2C/g, ',');
    return location.pathname + (s ? '?' + s : '');
  }

  /* ---------- events ---------- */
  function loadEvents() {
    return DATA.loadBooks().then(function () {
      events = DATA.books.slice();
      var base = JudgleSporttech.proxyBase();
      if (!base) return 'Results books only';
      return fetch(base + '/qualify/decisions', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (d) {
        ((d.eventLibrary || {}).events || []).forEach(function (e) {
          if (e.id && e.name && !e.book && !events.some(function (x) { return x.id === e.id; })) events.push({ id: e.id, name: e.name, begin: e.begin || '', host: e.host || '' });
        });
      }).catch(function () { return 'Results books only'; });
    }).then(function (problem) {
      var today = new Date().toISOString().slice(0, 10);
      events = events.filter(function (e) { return !e.begin || e.begin <= today; }).sort(R.newestFirst);
      byId = {}; events.forEach(function (e) { byId[e.id] = e; });
      return problem;
    });
  }
  // The rows of these events, downloading the ones not read yet. A failed event is left out and said so.
  function need(ids) {
    var todo = ids.filter(function (id) { return byId[id] && !rowsOf[id]; });
    if (todo.length) status('Loading ' + (todo.length === 1 ? R.shortName(byId[todo[0]]) : todo.length + ' events') + '...', 'wait');
    return Promise.all(todo.map(function (id) {
      return DATA.loadModel(byId[id]).then(function (model) { rowsOf[id] = R.routines(model, byId[id]); delete failed[id]; }, function (e) { failed[id] = e.message || 'not available'; });
    })).then(function () {
      var rows = []; ids.forEach(function (id) { if (rowsOf[id]) rows = rows.concat(rowsOf[id]); });
      return rows;
    });
  }
  function ready(ids) {
    var bad = ids.filter(function (id) { return failed[id]; });
    if (bad.length) return status(bad.map(function (id) { return R.shortName(byId[id]); }).join(', ') + ' didn\u2019t load', 'err');
    status(S.problem || 'Ready', S.problem ? 'err' : 'ok');
  }

  /* ---------- small helpers ---------- */
  function seg(id, attr, value) {
    Array.prototype.forEach.call($(id).querySelectorAll('button'), function (b) {
      var on = b.getAttribute('data-' + attr) === value; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
  }
  function option(v, text, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(text) + '</option>'; }
  function select(id, label, html, wide) { return '<label' + (wide ? ' class="an-wide"' : '') + '>' + esc(label) + '<select class="ig-select" id="' + id + '">' + html + '</select></label>'; }
  function sexes() { return R.SEXES.filter(function (s) { return !S.sex || s[0] === S.sex; }); }
  function statName() { return S.stat === 'mean' ? 'Average' : 'Median'; }
  function val(d, m) { return R.fmt(R.shown(d, m, S.stat)); }
  function few(d) { return d && d.n < R.SMALL; }
  function unit() { return S.disc === 'TRP' ? 'routines' : 'passes'; }
  function sameYear(evs) { return evs.length > 0 && evs.every(function (e) { return R.yearOf(e) === R.yearOf(evs[0]); }); }
  function byYear(list, current) {        // <optgroup> per year
    var html = '', year = null;
    list.forEach(function (e) { var y = R.yearOf(e) || 'No date'; if (y !== year) { html += (year === null ? '' : '</optgroup>') + '<optgroup label="' + y + '">'; year = y; } html += option(e.id, R.shortName(e), e.id === current); });
    return html + (year === null ? '' : '</optgroup>');
  }
  function numberName(m) { return m.mean ? 'average landing penalty' : statName().toLowerCase() + ' ' + m.label; }
  function measures() { return R.MEASURES[S.disc]; }
  function chartMeasure() { return R.measure(S.disc, S.m); }

  /* ---------- drawing the page ---------- */
  function show() {
    var mine = ++run, sets = R.worldSets(events);
    seg('viewSeg', 'view', S.view); seg('discSeg', 'disc', S.disc); seg('sexSeg', 'sex', S.sex); seg('statSeg', 'stat', S.stat);
    $('roundSel').innerHTML = R.ROUNDS.map(function (r) { return option(r[0], r[1], r[0] === S.round); }).join('');
    if (!events.length) { $('tables').innerHTML = '<p class="an-empty">No events could be loaded. Check your connection and open the page again.</p>'; return; }
    var ids = VIEW[S.view].ids(sets);
    history.replaceState(null, '', address());
    need(ids).then(function (rows) {
      if (mine !== run) return;                     // something else was chosen while this loaded
      ready(ids);
      $('headSub').textContent = events.length + ' events \u00b7 ' + R.DISCS[S.disc].toLowerCase() + ' \u00b7 ' + R.ROUNDS.filter(function (r) { return r[0] === S.round; })[0][1].toLowerCase();
      hideTip();
      VIEW[S.view].draw(rows, sets);
    });
  }
  // sections: [{ title, head, rows: [{ cells: [{ text, small, few }], all }] }]: drawn here and kept for Copy for email
  function tables(title, sections, note, evs, ids) {
    var warn = R.warnings(S.disc, evs, ids).concat(note.extra || []), any = sections.some(function (s) { return s.rows.length; });
    $('tableTitle').textContent = title;
    $('warnings').innerHTML = any ? warn.map(function (w) { return '<p class="an-warn"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><span>' + esc(w) + '</span></p>'; }).join('') : '';
    var marks = { few: false, est: false };
    $('tables').innerHTML = !any ? '<p class="an-empty">' + esc(note.empty || 'No ' + unit() + ' for this choice. Try another round or discipline.') + '</p>' : sections.filter(function (s) { return s.rows.length; }).map(function (s) {
      return (s.title ? '<h3 class="an-sex">' + esc(s.title) + '</h3>' : '') + '<div class="ig-table-wrap an-table"><table><thead><tr>' + s.head.map(function (h) { return '<th scope="col">' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        s.rows.map(function (r) {
          return '<tr' + (r.all ? ' class="an-all"' : '') + '>' + r.cells.map(function (c, i) {
            if (c.few) marks.few = true; if (/^\u2248/.test(c.text)) marks.est = true;
            return '<td' + (c.few ? ' class="an-few"' : '') + '>' + esc(c.text) + (c.few && i ? '*' : '') + (c.small ? '<small>' + esc(c.small) + '</small>' : '') + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>';
    }).join('');
    var key = []; if (marks.few) key.push('* fewer than ' + R.SMALL + ' complete ' + unit()); if (marks.est) key.push('\u2248 a close estimate (see What\u2019s included)');
    $('tableKey').textContent = key.join(' \u00b7 '); $('tableKey').classList.toggle('hidden', !key.length);
    $('btnCopy').disabled = !any; $('notesBox').classList.toggle('hidden', !any);
    $('notesBody').innerHTML = '<ul>' + note.inc.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><h3>What\u2019s not</h3><ul>' + note.not.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    last = { title: title, sections: sections.filter(function (s) { return s.rows.length; }).map(function (s) {
      return { title: s.title, head: s.head, rows: s.rows.map(function (r) { return r.cells.map(function (c, i) { return c.text + (c.few && i ? '*' : '') + (c.small ? ' (' + c.small + ')' : ''); }); }) };
    }), note: { inc: note.inc.concat(marks.few ? ['* fewer than ' + R.SMALL + ' complete ' + unit()] : []), warn: warn, not: note.not } };
  }
  function measureSeg() {
    var m = chartMeasure();
    $('measureSeg').innerHTML = measures().map(function (x) { return '<button type="button" data-m="' + x.id + '"' + (x.id === m.id ? ' class="on"' : '') + ' aria-pressed="' + (x.id === m.id) + '">' + esc(x.label) + '</button>'; }).join('');
  }
  function chartHead(title, note, keys) {
    $('chartTitle').textContent = title; $('chartNote').textContent = note; $('charts').innerHTML = '';
    $('chartLegend').innerHTML = keys.map(function (k) { return '<span>' + KEY[k[0]] + esc(k[1]) + '</span>'; }).join('');
    measureSeg();
  }
  var KEY = {
    dot: '<svg width="9" height="9"><circle class="an-dot" cx="4.5" cy="4.5" r="3.5"/></svg>', aus: '<svg width="11" height="11"><circle class="an-dot-aus" cx="5.5" cy="5.5" r="4.5"/></svg>',
    half: '<svg width="18" height="10"><rect class="an-half" width="18" height="10" rx="2"/></svg>', mid: '<svg width="4" height="12"><line class="an-mid" x1="2" x2="2" y1="0" y2="12"/></svg>',
    midAus: '<svg width="12" height="12"><path class="an-mid-aus" d="M6 0L12 6L6 12L0 6Z"/></svg>',
    few: '<svg width="11" height="11"><circle class="an-key-few" cx="5.5" cy="5.5" r="4"/></svg>',
    s1: '<svg width="20" height="10"><line class="an-line s1" x1="1" x2="19" y1="5" y2="5"/><circle class="an-pt s1" cx="10" cy="5" r="4"/></svg>',
    s2: '<svg width="20" height="10"><line class="an-line s2" x1="1" x2="19" y1="5" y2="5"/><circle class="an-pt s2" cx="10" cy="5" r="4"/></svg>',
    s3: '<svg width="20" height="10"><line class="an-line s3" x1="1" x2="19" y1="5" y2="5"/><circle class="an-pt s3" cx="10" cy="5" r="4"/></svg>'
  };

  /* ---------- the four views ---------- */
  var VIEW = {};

  // 1. Events: a table of the events chosen, and the spread of one number.
  VIEW.events = {
    ids: function (sets) {
      S.ev = (S.ev || (sets[0] ? sets[0].ids : events.slice(0, 1).map(function (e) { return e.id; }))).filter(function (id) { return byId[id]; });
      return S.ev;
    },
    draw: function (rows, sets) {
      var evs = S.ev.map(function (id) { return byId[id]; }), here = R.pick(rows, { disc: S.disc, round: S.round, who: S.who }), groups = R.groupsIn(R.pick(rows, { disc: S.disc }));
      if (S.group && groups.length && groups.indexOf(S.group) < 0) S.group = '';
      $('pickTitle').textContent = 'Events to compare';
      $('pickNote').textContent = 'Add one or more events: each gets its own rows in the table. World championships adds Worlds, Junior Worlds and WAGC of that year together. Tap an event to take it off. Australian events come from the Events page.';
      $('pickBody').innerHTML = '<div class="an-chips">' + evs.map(function (e) {
        return '<button type="button" class="an-chip an-chip-ev" data-drop="' + esc(e.id) + '" aria-label="Take off ' + esc(R.shortName(e)) + '">' + esc(R.shortName(e)) + '<i class="fa-solid fa-xmark" aria-hidden="true"></i></button>';
      }).join('') + '</div><div class="an-pick-row">' +
        select('addEvent', 'Add events', option('', 'Choose...', true) + '<optgroup label="A whole year">' + sets.map(function (s) { return option(s.id, s.label); }).join('') + '</optgroup>' +
          byYear(events.filter(function (e) { return S.ev.indexOf(e.id) < 0; })), true) +
        select('groupSel', 'Age group or level', option('', 'All', !S.group) + groups.map(function (g) { return option(g, R.groupLabel(g), g === S.group); }).join('')) +
        select('whoSel', 'Athletes', option('all', 'Everyone', S.who === 'all') + option('fin', 'Finalists', S.who === 'fin') + option('aus', 'Australians', S.who === 'aus')) + '</div>';

      var cols = measures().filter(function (m) { return S.hide.indexOf(m.id) < 0; });
      $('columnChips').innerHTML = measures().map(function (m) { var on = S.hide.indexOf(m.id) < 0; return '<button type="button" class="an-chip' + (on ? ' on' : '') + '" data-col="' + m.id + '" aria-pressed="' + on + '">' + esc(m.label) + '</button>'; }).join('') +
        '<button type="button" class="an-chip' + (S.range ? ' on' : '') + '" data-range aria-pressed="' + S.range + '">Range</button>';
      var sum = R.summary(rows, evs, { disc: S.disc, round: S.round, who: S.who, group: S.group }), noYear = sameYear(evs);
      function label(r) {
        var many = sum.filter(function (x) { return x.ev === r.ev; }).length > 1;
        return R.shortName(r.ev, noYear) + (r.group === '' ? ' (all)' : r.group === 'SEN' && !many ? '' : R.kindOf(r.ev) === 'jworlds' ? ' (15-16)' : ' ' + R.groupLabel(r.group));
      }
      var sections = sexes().map(function (s) {
        return { title: s[1], head: ['Event'].concat(cols.map(function (m) { return m.label + (m.mean && S.stat !== 'mean' ? ' (avg)' : ''); }), 'Complete'), rows: sum.filter(function (r) { return r.sexes[s[0]]; }).map(function (r) {
          var c = r.sexes[s[0]], est = r.ev.skills === 'estimated' ? '\u2248' : '', small = c.completion.done < R.SMALL;
          return { all: r.group === '', cells: [{ text: label(r) }].concat(cols.map(function (m) {
            var d = c.by[m.id]; return { text: val(d, m), few: !!d && small, small: S.range && d ? R.fmt(d.min) + '-' + R.fmt(d.max) : '' };
          }), { text: est + Math.round(c.completion.pct) + '%', small: c.completion.done + '/' + c.completion.started }) };
        }) };
      });
      var note = R.notes({ disc: S.disc, round: S.round, who: S.who, events: evs, rows: here });
      if (!evs.length) note.empty = 'Add an event above.';
      tables((noYear && evs.length ? R.yearOf(evs[0]) + ': ' : '') + statName().toLowerCase().replace(/^./, function (c) { return c.toUpperCase(); }) + 's', sections, note, evs, cols.map(function (m) { return m.id; }));

      var m = chartMeasure(), mixed = here.some(function (r) { return r.aus; }) && here.some(function (r) { return !r.aus; });
      if (m.lower) chartHead('Spread', 'Each circle is one size of landing penalty: the bigger it is, the more passes got it. The line is the average. Lower is better.', [['dot', 'Share of passes'], ['mid', 'Average']]);
      else chartHead('Spread', 'Each dot is one complete ' + (S.disc === 'TRP' ? 'routine' : 'pass') + '. The band holds the middle half of them and the line is the ' + statName().toLowerCase() + '. Tap a row for its numbers.',
        [['dot', S.disc === 'TRP' ? 'One routine' : 'One pass']].concat(mixed ? [['aus', 'Australian']] : [], [['half', 'Middle half'], ['mid', statName()]]));
      var list = sum.filter(function (r) { return r.group !== ''; });
      strips(sexes().map(function (s) {
        return { title: s[1], rows: list.filter(function (r) { return r.sexes[s[0]] && r.sexes[s[0]].by[m.id]; }).map(function (r) {
          var c = r.sexes[s[0]]; return { label: label(r), d: c.by[m.id], rows: c.rows, aus: mixed };
        }) };
      }), m);
    }
  };

  // Everyone, finalists and Australians, per event (Over time) or per age group (Age groups).
  function threeWay(title, first, points, evs, rows, note) {
    // points: [{ label, tick, date, sexes: { M: lines, F: lines } }]
    var m = chartMeasure(), fin = S.round === 'Q1' || S.round === 'Q2' || S.round === 'T';
    var hasAus = points.some(function (p) { return sexes().some(function (s) { return p.sexes[s[0]] && p.sexes[s[0]].aus; }); }) &&
      rows.some(function (r) { return !r.aus; });
    var sections = sexes().map(function (s) {
      var list = points.filter(function (p) { return p.sexes[s[0]] && p.sexes[s[0]].all; });
      return { title: s[1], head: [first, 'Everyone', 'Change'].concat(fin ? ['Finalists'] : [], hasAus ? ['Aus'] : []), rows: list.map(function (p, i) {
        var L = p.sexes[s[0]], before = i ? R.shown(list[i - 1].sexes[s[0]].all, m, S.stat) : null, now = R.shown(L.all, m, S.stat);
        function cell(d) { return { text: val(d, m), few: few(d), small: d ? String(d.n) : '' }; }
        return { cells: [{ text: p.label }, cell(L.all), { text: before == null ? '-' : R.fmtGap(now - before) }].concat(fin ? [cell(L.fin)] : [], hasAus ? [cell(L.aus)] : []) };
      }) };
    });
    $('columnChips').innerHTML = '';
    note.inc.push('Small numbers under each figure are how many complete ' + unit() + ' it comes from');
    tables(title, sections, note, evs, [m.id]);
    var small = points.some(function (p) { return sexes().some(function (s) { var L = p.sexes[s[0]]; return L && (few(L.all) || (fin && few(L.fin)) || (hasAus && few(L.aus))); }); });
    chartHead(m.mean ? m.name : statName() + ' ' + m.label, 'A hollow dot is a group of fewer than ' + R.SMALL + '. ' + (S.view === 'time' ? 'A dashed orange line marks a rule change. ' : '') + 'Tap the chart for the numbers.',
      [['s2', 'Everyone']].concat(fin ? [['s1', 'Finalists']] : [], hasAus ? [['s3', 'Australians']] : [], small ? [['few', 'Fewer than ' + R.SMALL]] : []));
    sexes().forEach(function (s) {
      lineChart(s[1], points.filter(function (p) { return p.sexes[s[0]] && p.sexes[s[0]].all; }).map(function (p) {
        var L = p.sexes[s[0]]; return { label: p.label, tick: p.tick, date: p.date, all: L.all, fin: fin ? L.fin : null, aus: hasAus ? L.aus : null };
      }), m);
    });
  }
  function bySex(rows, m) {
    var out = {}; sexes().forEach(function (s) { var r = R.pick(rows, { sex: s[0] }); if (r.length) out[s[0]] = R.lines(r, m.id); });
    return out;
  }

  // 2. Over time: one kind of event, year after year.
  VIEW.time = {
    ids: function () {
      if (!R.seriesEvents(events, S.series).length) S.series = (R.SERIES.filter(function (s) { return R.seriesEvents(events, s.id).length; })[0] || R.SERIES[0]).id;
      return R.seriesEvents(events, S.series).map(function (e) { return e.id; });
    },
    draw: function (rows) {
      var evs = R.seriesEvents(events, S.series), all = R.pick(rows, { disc: S.disc, round: S.round }), groups = R.groupsIn(R.pick(rows, { disc: S.disc })), m = chartMeasure();
      if (groups.indexOf(S.age) < 0) S.age = groups[0] || '';
      $('pickTitle').textContent = 'The same event over time';
      $('pickNote').textContent = 'Choose a kind of event to follow year after year. The 15-16s were at WAGC until 2023 and have been at the Junior World Championships since 2025, so they are joined into one line.';
      $('pickBody').innerHTML = '<div class="an-pick-row">' + select('seriesSel', 'Events', R.SERIES.filter(function (s) { return R.seriesEvents(events, s.id).length; }).map(function (s) { return option(s.id, s.label, s.id === S.series); }).join(''), true) +
        select('ageSel', 'Age group or level', groups.map(function (g) { return option(g, R.groupLabel(g), g === S.age); }).join('')) + '</div>';
      var mine = R.pick(all, { group: S.age }), used = evs.filter(function (e) { return mine.some(function (r) { return r.ev === e.id; }); });
      var points = used.map(function (e) {
        var d = new Date(e.begin + 'T00:00:00Z');
        return { label: R.shortName(e), date: d.getTime(), tick: d.toLocaleDateString([], { month: 'short', year: '2-digit', timeZone: 'UTC' }), sexes: bySex(R.pick(mine, { evs: [e.id] }), m) };
      });
      var kind = R.SERIES.filter(function (s) { return s.id === S.series; })[0];
      threeWay((kind ? kind.label : '') + (S.age && S.age !== 'SEN' ? ', ' + R.groupLabel(S.age) : '') + ': ' + numberName(m), 'Event', points, used, mine,
        R.notes({ disc: S.disc, round: S.round, who: 'all', events: used, rows: mine }));
    }
  };

  // 3. Age groups: the steps from 11-12 to senior at one year's world championships, or one Australian event.
  function ageSets(sets) {
    return sets.concat(events.filter(function (e) { return !R.isOverseas(e); }).map(function (e) { return { id: e.id, label: R.shortName(e), ids: [e.id] }; }));
  }
  VIEW.ages = {
    ids: function (sets) {
      var all = ageSets(sets), hit = all.filter(function (s) { return s.id === S.set; })[0] || all[0];
      S.set = hit ? hit.id : ''; return hit ? hit.ids : [];
    },
    draw: function (rows, sets) {
      var all = ageSets(sets), set = all.filter(function (s) { return s.id === S.set; })[0], m = chartMeasure();
      var evs = (set ? set.ids : []).map(function (id) { return byId[id]; });
      $('pickTitle').textContent = 'Steps between age groups';
      $('pickNote').textContent = 'How the numbers climb from 11-12 to senior at one set of events. These are different athletes in each group, not the same athletes growing up.';
      $('pickBody').innerHTML = select('setSel', 'Events', all.map(function (s) { return option(s.id, s.label, s.id === S.set); }).join(''));
      var mine = R.pick(rows, { disc: S.disc, round: S.round }).filter(function (r) { return R.AGES.some(function (a) { return a[0] === r.group; }); });
      var points = R.groupsIn(mine).map(function (g) { return { label: R.groupLabel(g), tick: R.groupLabel(g), sexes: bySex(R.pick(mine, { group: g }), m) }; });
      threeWay((set ? set.label : '') + ': ' + numberName(m), 'Age group', points, evs, mine, R.notes({ disc: S.disc, round: S.round, who: 'all', events: evs, rows: mine }));
    }
  };

  // 4. Australia against the rest of the world, at the same events or from an Australian event.
  function worldChoices(sets) {
    return sets.concat(events.filter(function (e) { return R.kindOf(e) === 'wcup'; }).map(function (e) { return { id: e.id, label: R.shortName(e), ids: [e.id] }; }));
  }
  VIEW.aus = {
    ids: function (sets) {
      var all = worldChoices(sets), hit = all.filter(function (s) { return s.id === S.world; })[0] || all[0];
      S.world = hit ? hit.id : '';
      if (S.aus !== 'same' && !(byId[S.aus] && !R.isOverseas(byId[S.aus]))) S.aus = 'same';
      return (hit ? hit.ids : []).concat(S.aus === 'same' ? [] : [S.aus]);
    },
    draw: function (rows, sets) {
      var all = worldChoices(sets), world = all.filter(function (s) { return s.id === S.world; })[0] || { ids: [], label: '' }, m = chartMeasure();
      var home = S.aus === 'same' ? null : byId[S.aus], evs = world.ids.map(function (id) { return byId[id]; }).concat(home ? [home] : []);
      var homes = events.filter(function (e) { return !R.isOverseas(e); });
      $('pickTitle').textContent = 'Australia against the world';
      $('pickNote').textContent = 'Compare the Australians at a world event with everyone else there, or an Australian event such as AGC or National Clubs with the same age groups at a world event. Ahead of is the share of the rest of the world\u2019s ' + unit() + ' that the Australian number beats.';
      $('pickBody').innerHTML = '<div class="an-pick-row">' + select('ausSel', 'Australians at', option('same', 'The same events', S.aus === 'same') + byYear(homes, S.aus), true) +
        select('worldSel', 'Against the world at', all.map(function (s) { return option(s.id, s.label, s.id === S.world); }).join(''), true) + '</div>' +
        (homes.length ? '' : '<p class="ig-muted">' + (S.problem ? 'The Australian events couldn\u2019t be reached' : 'There are no Australian events on the Events page yet') + ', so only the same events can be compared.</p>');
      var f = { disc: S.disc, round: S.round }, used = [];
      var per = sexes().map(function (s) {
        var w = R.pick(rows, Object.assign({ evs: world.ids, sex: s[0] }, f)), a = home ? R.pick(rows, Object.assign({ evs: [home.id], sex: s[0] }, f)) : w;
        var list = R.against(a, w, m, S.stat); list.forEach(function (x) { used = used.concat(x.ausRows, x.worldRows); });
        return { title: s[1], list: list };
      });
      var fin = S.round !== 'F', sections = per.map(function (p) {
        return { title: p.title, head: ['Age group', 'Australia', 'World', 'Gap', 'Ahead of'].concat(fin ? ['Finalists'] : []), rows: p.list.map(function (x) {
          return { cells: [{ text: R.groupLabel(x.group) }, { text: val(x.aus, m), few: few(x.aus), small: String(x.aus.n) }, { text: val(x.world, m), few: few(x.world), small: String(x.world.n) },
            { text: R.fmtGap(x.gap) }, { text: Math.round(x.ahead) + '%' }].concat(fin ? [{ text: val(x.fin, m) }] : []) };
        }) };
      });
      var note = R.notes({ disc: S.disc, round: S.round, who: 'all', events: evs, rows: used });
      note.inc.push('World: everyone except Australians. Small numbers under each figure are how many complete ' + unit() + ' it comes from');
      note.extra = home ? ['Two different judging panels, so small gaps in E' + (S.disc === 'TRP' ? ' and HD' : '') + ' may be the judging, not the ' + unit() + '.'] : [];
      note.empty = 'No Australians in the same age groups for this choice.';
      $('columnChips').innerHTML = '';
      tables((home ? R.shortName(home) : 'Australia') + ' v ' + world.label.replace(/^World c/, 'world c') + ': ' + numberName(m), sections, note, evs, [m.id]);
      if (m.lower) chartHead(m.name, 'Each circle is one size of landing penalty across the rest of the world: the bigger it is, the more passes got it. Lower is better.', [['dot', 'World, share of passes'], ['mid', 'World average'], ['midAus', 'Australian average']]);
      else chartHead(statName() + ' ' + m.label, 'Each dot is one complete ' + (S.disc === 'TRP' ? 'routine' : 'pass') + '. The band holds the middle half of the world. Tap a row for its numbers.',
        [['dot', 'World'], ['half', 'Middle half'], ['mid', 'World ' + statName().toLowerCase()], ['aus', 'Australian'], ['midAus', 'Australian ' + statName().toLowerCase()]]);
      strips(per.map(function (p) {
        return { title: p.title, rows: p.list.map(function (x) { return { label: R.groupLabel(x.group), d: x.world, rows: x.worldRows.concat(x.ausRows), aus: true, mid: R.shown(x.aus, m, S.stat), dAus: x.aus }; }) };
      }), m);
    }
  };

  /* ---------- charts ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e;
  }
  function niceTicks(lo, hi, n) {
    var raw = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), step = [1, 2, 5, 10].map(function (x) { return x * p; }).filter(function (x) { return x >= raw; })[0], out = [];
    for (var v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
    out.text = function (v) { return v.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0); };      // the same decimals on every tick
    return out;
  }
  function box(title) { var b = document.createElement('div'); b.className = 'an-chart'; b.setAttribute('role', 'group'); b.setAttribute('aria-label', title); $('charts').appendChild(b); return b; }
  function hideTip() {
    Array.prototype.forEach.call(document.querySelectorAll('.an-tip'), function (t) { t.remove(); });
    Array.prototype.forEach.call(document.querySelectorAll('.an-hit.on'), function (h) { h.classList.remove('on'); });
    Array.prototype.forEach.call(document.querySelectorAll('.an-cross'), function (c) { c.remove(); });
  }
  function tip(b, html, x, y) {
    var t = document.createElement('div'); t.className = 'an-tip'; t.setAttribute('role', 'status'); t.innerHTML = html; b.appendChild(t);
    t.style.left = Math.max(0, Math.min(b.clientWidth - t.offsetWidth, x - t.offsetWidth / 2)) + 'px';
    t.style.top = (y - t.offsetHeight - 8 < 0 ? y + 30 : y - t.offsetHeight - 8) + 'px';
  }
  function numbers(d, m) { return (m.mean ? 'Average' : statName()) + ' ' + val(d, m) + '<br>Middle half ' + R.fmt(d.q1) + ' to ' + R.fmt(d.q3) + '<br>Lowest ' + R.fmt(d.min) + ', highest ' + R.fmt(d.max); }

  // A strip per group: every routine a dot, the middle half a band. One scale for the whole card, so men and women compare.
  function strips(sections, m) {
    var all = []; sections.forEach(function (s) { s.rows.forEach(function (r) { all.push(r.d.min, r.d.max); if (r.dAus) all.push(r.dAus.min, r.dAus.max); }); });
    $('chartCard').classList.toggle('hidden', !all.length); if (!all.length) return;
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = (hi - lo || 1) * 0.03; lo -= pad; hi += pad;
    sections.forEach(function (s) {
      if (!s.rows.length) return;
      var b = box(s.title), W = Math.max(280, $('charts').clientWidth), L = 4, RT = 8, TOP = 22, ROW = m.lower ? 60 : 46, H = TOP + s.rows.length * ROW + 18;
      var x = function (v) { return L + (v - lo) / (hi - lo) * (W - L - RT); };
      var svg = svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': s.title + ', ' + m.name + ' for each group' }, b);
      svgEl('text', { x: 0, y: 12, class: 'an-ptitle' }, svg, s.title);
      var ticks = niceTicks(lo, hi, W > 500 ? 8 : 5);
      ticks.forEach(function (v) {
        svgEl('line', { x1: x(v), x2: x(v), y1: TOP, y2: H - 16, class: 'an-grid' }, svg); svgEl('text', { x: x(v), y: H - 3, class: 'an-tick', 'text-anchor': 'middle' }, svg, ticks.text(v));
      });
      s.rows.forEach(function (r, i) {
        var top = TOP + i * ROW, mid = top + 30, d = r.d, v = R.shown(d, m, S.stat);
        svgEl('text', { x: 0, y: top + 13, class: 'an-row-label' }, svg, r.label);
        svgEl('text', { x: W - RT, y: top + 13, class: 'an-row-value', 'text-anchor': 'end' }, svg, r.dAus ? 'Aus ' + R.fmt(r.mid) + ' \u00b7 World ' + R.fmt(v) : R.fmt(v));
        if (!m.lower) svgEl('rect', { x: x(d.q1), y: mid - 10, width: Math.max(2, x(d.q3) - x(d.q1)), height: 20, rx: 3, class: 'an-half' }, svg);
        // Landing penalties only take a few values: a bubble for each, sized by its share of the passes.
        if (m.lower) {
          var share = {}; d.vals.forEach(function (q) { share[q] = (share[q] || 0) + 1 / d.n; });
          Object.keys(share).forEach(function (q) {
            var rad = Math.max(2.4, 13 * Math.sqrt(share[q])), pct = Math.round(share[q] * 100); svgEl('circle', { cx: x(+q).toFixed(1), cy: mid, r: rad.toFixed(1), class: 'an-dot' }, svg);
            if (pct >= 1) svgEl('text', { x: x(+q).toFixed(1), y: mid + 24, class: 'an-tick', 'text-anchor': 'middle' }, svg, pct + '%');
          });
        }
        // Dots that would sit on each other are stacked up and down from the middle.
        var cols = {}, dots = m.lower ? [] : r.rows.filter(function (q) { return q.complete && q.v[m.id] != null; }).sort(function (a, c) { return (r.aus && a.aus ? 1 : 0) - (r.aus && c.aus ? 1 : 0); });
        dots.forEach(function (q) {
          var k = Math.round(x(q.v[m.id]) / 4), n = cols[k] = (cols[k] || 0) + 1, off = Math.ceil((n - 1) / 2) * (n % 2 ? 1 : -1) * 3.4, aus = r.aus && q.aus;
          svgEl('circle', { cx: x(q.v[m.id]).toFixed(1), cy: (mid + Math.max(-11, Math.min(11, off))).toFixed(1), r: aus ? 4.5 : 2.4, class: aus ? 'an-dot-aus' : 'an-dot' }, svg);
        });
        svgEl('line', { x1: x(v), x2: x(v), y1: mid - 13, y2: mid + 13, class: 'an-mid' }, svg);
        if (r.mid != null) svgEl('path', { d: 'M' + x(r.mid) + ' ' + (mid - 8) + 'l7 8l-7 8l-7 -8Z', class: 'an-mid-aus' }, svg);
        var hit = svgEl('rect', { x: 0, y: top + 1, width: W, height: ROW - 2, rx: 4, class: 'an-hit' }, svg);
        function open() {
          if (hit.classList.contains('on')) return; hideTip(); hit.classList.add('on');
          tip(b, '<strong>' + esc(s.title + ', ' + r.label) + '</strong>' + (r.dAus ? 'World: ' : '') + numbers(d, m) + '<br>' + d.n + ' complete ' + unit() + (r.dAus ? '<br>Australia: ' + val(r.dAus, m) + ' from ' + r.dAus.n : ''), W / 2, top);
        }
        hit.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') open(); });
        hit.addEventListener('click', open);
      });
      b.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hideTip(); });
    });
  }

  var RULES = { dd: [R.DD_RULE_FROM, 'New DD values'], hd: [window.AthleteRules.HD_WORLD_RULE_FROM, 'Harsher HD'] };
  // Lines for everyone, finalists and Australians. Points with a date sit on a time scale, the rest are evenly spaced.
  function lineChart(title, pts, m) {
    $('chartCard').classList.toggle('hidden', false);
    if (!pts.length) return;
    var b = box(title), W = Math.max(280, $('charts').clientWidth), L = 38, RT = 44, TOP = 24, PH = 170, H = TOP + PH + 20;
    var LINES = [['all', 's2', 'Everyone'], ['fin', 's1', 'Finalists'], ['aus', 's3', 'Australians']], vals = [];
    pts.forEach(function (p) { LINES.forEach(function (l) { if (p[l[0]]) vals.push(R.shown(p[l[0]], m, S.stat)); }); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = Math.max((hi - lo) * 0.12, 0.1); lo -= pad; hi += pad; if (m.lower) lo = Math.max(0, lo);
    var timed = pts.length > 1 && pts.every(function (p) { return p.date; }), t0 = pts[0].date, t1 = pts[pts.length - 1].date;
    var x = function (i) { return pts.length === 1 ? (L + W - RT) / 2 : L + 12 + (timed ? (pts[i].date - t0) / (t1 - t0) : i / (pts.length - 1)) * (W - L - RT - 24); };
    var y = function (v) { return TOP + PH - (v - lo) / (hi - lo) * PH; };
    var svg = svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': title + ', ' + m.name }, b);
    svgEl('text', { x: 0, y: 12, class: 'an-ptitle' }, svg, title);
    var ticks = niceTicks(lo, hi, 4);
    ticks.forEach(function (v) { svgEl('line', { x1: L, x2: W - RT, y1: y(v), y2: y(v), class: 'an-grid' }, svg); svgEl('text', { x: L - 6, y: y(v) + 3, class: 'an-tick', 'text-anchor': 'end' }, svg, ticks.text(v)); });
    var rule = timed && S.disc === 'TRP' && RULES[m.id];
    if (rule) {
      var rt = Date.parse(rule[0] + 'T00:00:00Z');
      if (rt > t0 && rt < t1) {
        var rx = L + 12 + (rt - t0) / (t1 - t0) * (W - L - RT - 24), flip = rx > W / 2;
        svgEl('line', { x1: rx, x2: rx, y1: TOP, y2: TOP + PH, class: 'an-rule' }, svg);
        svgEl('text', { x: rx + (flip ? -5 : 5), y: TOP + 9, class: 'an-rule-text', 'text-anchor': flip ? 'end' : 'start' }, svg, rule[1]);
      }
    }
    var edge = -99; pts.forEach(function (p, i) { var px = x(i), w = p.tick.length * 5.6; if (px - w / 2 < edge + 4) return; edge = px + w / 2; svgEl('text', { x: px, y: H - 4, class: 'an-tick', 'text-anchor': 'middle' }, svg, p.tick); });
    var ends = [];
    LINES.forEach(function (l) {
      var d = '', on = false;
      pts.forEach(function (p, i) { if (!p[l[0]]) return; d += (on ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(R.shown(p[l[0]], m, S.stat)).toFixed(1) + ' '; on = true; });
      if (d) svgEl('path', { d: d, class: 'an-line ' + l[1] }, svg);
    });
    LINES.forEach(function (l) {
      var end = null;
      pts.forEach(function (p, i) { var q = p[l[0]]; if (!q) return; var v = R.shown(q, m, S.stat); svgEl('circle', { cx: x(i).toFixed(1), cy: y(v).toFixed(1), r: 4.5, class: 'an-pt ' + l[1] + (q.n < R.SMALL ? ' few' : '') }, svg); if (i === pts.length - 1) end = { y: y(v), v: v }; });
      if (end) ends.push(end);
    });
    // The latest numbers, kept apart so they can be read.
    ends.sort(function (a, c) { return a.y - c.y; }).forEach(function (e, i) { if (i && e.y < ends[i - 1].y + 13) e.y = ends[i - 1].y + 13; svgEl('text', { x: x(pts.length - 1) + 9, y: e.y + 4, class: 'an-value' }, svg, R.fmt(e.v)); });
    var hit = svgEl('rect', { x: 0, y: TOP - 6, width: W, height: PH + 26, class: 'an-hit' }, svg), at = -1;
    function open(e) {
      var r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, best = 0;
      pts.forEach(function (p, i) { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
      if (best === at && b.querySelector('.an-tip')) return; at = best; hideTip();
      svgEl('line', { x1: x(best), x2: x(best), y1: TOP, y2: TOP + PH, class: 'an-cross' }, svg);
      tip(b, '<strong>' + esc(title + ', ' + pts[best].label) + '</strong>' + LINES.filter(function (l) { return pts[best][l[0]]; }).map(function (l) { var q = pts[best][l[0]]; return esc(l[2]) + ' ' + val(q, m) + ' <span class="ig-muted">(' + q.n + ')</span>'; }).join('<br>'), x(best), TOP + 40);
    }
    hit.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') open(e); });
    hit.addEventListener('click', open);
    hit.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { at = -1; hideTip(); } });
  }

  /* ---------- copying ---------- */
  function done(btn, text) {
    var s = btn.querySelector('span'), i = btn.querySelector('i'), was = i.className, label = s && s.textContent;
    i.className = 'fa-solid fa-check'; if (s) s.textContent = text; status(text, 'ok');
    setTimeout(function () { i.className = was; if (s) s.textContent = label; }, 1800);
  }
  // Older browsers: copy from a hidden part of the page (keeps the table).
  function copyOld(html) {
    var d = document.createElement('div'); d.contentEditable = 'true'; d.style.cssText = 'position:fixed;left:-9999px;top:0;background:#fff;color:#000'; d.innerHTML = html; document.body.appendChild(d);
    var sel = getSelection(), rg = document.createRange(); rg.selectNodeContents(d); sel.removeAllRanges(); sel.addRange(rg);
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} sel.removeAllRanges(); d.remove(); return ok;
  }
  function copyEmail() {
    if (!last) return;
    var c = R.emailCopy(last.title, last.sections, last.note), btn = $('btnCopy'), fail = function () { if (copyOld(c.html)) done(btn, 'Copied'); else status('Couldn\u2019t copy: press and hold the table to copy it', 'err'); };
    if (!navigator.clipboard || !window.ClipboardItem) return fail();
    navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([c.html], { type: 'text/html' }), 'text/plain': new Blob([c.text], { type: 'text/plain' }) })]).then(function () { done(btn, 'Copied'); }, fail);
  }
  function copyLink() {
    var url = location.origin + address(), btn = $('btnLink');
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { done(btn, 'Link copied'); }, function () { if (copyOld(esc(url))) done(btn, 'Link copied'); else status('Couldn\u2019t copy the link', 'err'); });
  }

  /* ---------- taps ---------- */
  function on(id, attr, key) { $(id).addEventListener('click', function (e) { var b = e.target.closest('[data-' + attr + ']'); if (!b) return; S[key] = b.getAttribute('data-' + attr); show(); }); }
  document.addEventListener('DOMContentLoaded', function () {
    readAddress();
    on('viewSeg', 'view', 'view'); on('sexSeg', 'sex', 'sex'); on('statSeg', 'stat', 'stat'); on('measureSeg', 'm', 'm'); on('discSeg', 'disc', 'disc');
    $('roundSel').addEventListener('change', function () { S.round = this.value; show(); });
    $('pickBody').addEventListener('click', function (e) { var b = e.target.closest('[data-drop]'); if (b) { S.ev = S.ev.filter(function (id) { return id !== b.getAttribute('data-drop'); }); show(); } });
    $('pickBody').addEventListener('change', function (e) {
      var t = e.target, v = t.value, key = { groupSel: 'group', whoSel: 'who', seriesSel: 'series', ageSel: 'age', setSel: 'set', ausSel: 'aus', worldSel: 'world' }[t.id];
      if (t.id === 'addEvent') {
        var set = R.worldSets(events).filter(function (s) { return s.id === v; })[0];
        (set ? set.ids : [v]).forEach(function (id) { if (byId[id] && S.ev.indexOf(id) < 0) S.ev.push(id); });
      } else if (key) S[key] = v; else return;
      show();
    });
    $('columnChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-col],[data-range]'); if (!b) return;
      if (b.hasAttribute('data-range')) S.range = !S.range;
      else { var id = b.getAttribute('data-col'), i = S.hide.indexOf(id); if (i > -1) S.hide.splice(i, 1); else S.hide.push(id); }
      show();
    });
    $('btnCopy').addEventListener('click', copyEmail); $('btnLink').addEventListener('click', copyLink);
    document.addEventListener('click', function (e) { if (!e.target.closest('.an-chart')) hideTip(); });
    var w = window.innerWidth; window.addEventListener('resize', function () { if (window.innerWidth !== w) { w = window.innerWidth; if (events.length) show(); } });
    status('Loading events...', 'wait');
    loadEvents().then(function (problem) { S.problem = problem || ''; show(); });
  });
})();
