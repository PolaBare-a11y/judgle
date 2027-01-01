/* ==========================================================================
   EVENT ANALYSIS (analysis.html)
   Medians, averages, spread and completion for whole groups of routines, what it took to reach the semi-final and final,
   trends from event to event, and Australia against the rest of the world. No athlete is named. Rules in js/analysis-rules.js.
   Events: every WGYM results book (data/events), and the events on the suite's list (events.html) through the proxy.
   An event is only downloaded when a view needs it. The choices are kept in the address, so a link opens the same view.
   ========================================================================== */
(function () {
  'use strict';
  var R = window.AnalysisRules;
  var $ = function (id) { return document.getElementById(id); };
  var esc = JudgleUtils.escapeHtml;
  var DATA = window.AthleteData.create(JudgleSporttech.proxyBase());

  var VIEWS = ['events', 'time', 'aus'];
  // lev: rows added under each event in the table. marks: levels marked on the strips. lines: lines on the trend chart.
  var S = { view: 'events', disc: 'TRP', sex: '', round: 'Q1', stat: 'median', ev: null, group: '', who: 'all', hide: [], range: false, lev: [], marks: ['p75', 'semi', 'fin'], m: '',
    series: 'intl', age: '', year: '', lines: ['all', 'semi', 'fin', 'aus'], aus: 'same', world: '' };
  var LISTS = ['ev', 'hide', 'lev', 'marks', 'lines'], LEVELS = [['p75', '75%'], ['semi', 'Semi-final'], ['fin', 'Final']];
  var events = [], byId = {}, rowsOf = {}, failed = {}, run = 0, last = null;

  function status(text, cls) { $('statusText').textContent = text; $('liveDot').className = 'ig-dot' + (cls ? ' ' + cls : ''); }

  /* ---------- the address: ?view=events&ev=id,id ... only what differs from the start ---------- */
  var DEFAULTS = JSON.parse(JSON.stringify(S));
  function readAddress() {
    var q = new URLSearchParams(location.search);
    Object.keys(DEFAULTS).forEach(function (k) {
      if (!q.has(k)) return;
      var v = q.get(k);
      S[k] = LISTS.indexOf(k) > -1 ? v.split(',').filter(function (x) { return x && x !== 'none'; }) : k === 'range' ? v === '1' : v;
    });
    if (S.view === 'ages') S.view = 'time';         // the age group view became part of Trends
    if (VIEWS.indexOf(S.view) < 0) S.view = 'events';
    if (!R.MEASURES[S.disc]) S.disc = 'TRP';
    if (!R.ROUNDS.some(function (r) { return r[0] === S.round; })) S.round = 'Q1';
    if (S.stat !== 'mean') S.stat = 'median';
    if (S.sex !== 'M' && S.sex !== 'F') S.sex = '';
  }
  var USED = { events: ['ev', 'group', 'who', 'hide', 'range', 'lev', 'marks'], time: ['series', 'age', 'year', 'lines'], aus: ['aus', 'world', 'marks'] };
  function address() {
    var q = new URLSearchParams(), proxy = new URLSearchParams(location.search).get('proxy');
    if (proxy) q.set('proxy', proxy);
    ['view', 'disc', 'sex', 'round', 'stat', 'm'].concat(USED[S.view]).forEach(function (k) {
      var v = Array.isArray(S[k]) ? S[k].join(',') : S[k] === true ? '1' : S[k] === false ? '' : S[k] || '';
      if (v === String(DEFAULTS[k] == null ? '' : DEFAULTS[k])) return;
      if (v || Array.isArray(DEFAULTS[k])) q.set(k, v || 'none');      // every button in a list turned off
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
      document.querySelector('main').classList.toggle('an-chart-first', S.view === 'time');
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
          return '<tr' + (r.all ? ' class="an-all"' : r.sub ? ' class="an-sub"' : r.open ? ' class="an-open"' : '') + '>' + r.cells.map(function (c, i) {
            if (c.few) marks.few = true; if (/^\u2248/.test(c.text)) marks.est = true;
            return '<td' + (c.few ? ' class="an-few"' : '') + '>' + (c.home ? AUS_TAG : '') + (c.key ? KEY[c.key] : '') + esc(c.text) + (c.few && i ? '*' : '') + (c.small ? '<small>' + esc(c.small) + '</small>' : '') + '</td>';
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
  var AUS_TAG = '<span class="an-home">AUS</span> ';
  // Buttons that show and hide things on a chart, each with its own mark, so they double as the key.
  function chips(list, on, attr) {
    return list.map(function (c) { var o = on.indexOf(c[0]) > -1; return '<button type="button" class="an-chip an-chip-key' + (o ? ' on' : '') + '" data-' + attr + '="' + c[0] + '" aria-pressed="' + o + '">' + (c[2] ? KEY[c[2]] : '') + esc(c[1]) + '</button>'; }).join('');
  }
  function measureSeg() {
    var m = chartMeasure();
    $('measureSeg').innerHTML = measures().map(function (x) { return '<button type="button" data-m="' + x.id + '"' + (x.id === m.id ? ' class="on"' : '') + ' aria-pressed="' + (x.id === m.id) + '">' + esc(x.label) + '</button>'; }).join('');
  }
  function chartHead(title, note, keys) {
    $('chartTitle').textContent = title; $('chartNote').textContent = note; $('charts').innerHTML = ''; $('chartChips').innerHTML = '';
    $('chartLegend').innerHTML = keys.map(function (k) { return '<span>' + KEY[k[0]] + esc(k[1]) + '</span>'; }).join('');
    measureSeg();
  }
  function lineKey(c) { return '<svg width="20" height="10"><line class="an-line ' + c + '" x1="0" x2="20" y1="5" y2="5"/><circle class="an-pt ' + c + '" cx="10" cy="5" r="4"/></svg>'; }
  var KEY = {
    dot: '<svg width="9" height="9"><circle class="an-dot" cx="4.5" cy="4.5" r="3.5"/></svg>', aus: '<svg width="11" height="11"><circle class="an-dot-aus" cx="5.5" cy="5.5" r="4.5"/></svg>',
    half: '<svg width="18" height="10"><rect class="an-half" width="18" height="10" rx="2"/></svg>', mid: '<svg width="4" height="12"><line class="an-mid" x1="2" x2="2" y1="0" y2="12"/></svg>',
    midAus: '<svg width="12" height="12"><path class="an-mid-aus" d="M6 0L12 6L6 12L0 6Z"/></svg>',
    p75: '<svg width="6" height="13"><line class="an-lv p75" x1="3" x2="3" y1="0" y2="13"/></svg>',
    semi: '<svg width="9" height="14"><path class="an-lv-tip semi" d="M4.5 6L8.5 13H.5Z"/><line class="an-lv semi" x1="4.5" x2="4.5" y1="0" y2="9"/></svg>',
    fin: '<svg width="9" height="14"><path class="an-lv-tip fin" d="M4.5 6L8.5 13H.5Z"/><line class="an-lv fin" x1="4.5" x2="4.5" y1="0" y2="9"/></svg>',
    dSemi: '<svg width="9" height="9"><circle class="an-dot semi" cx="4.5" cy="4.5" r="3.5"/></svg>', dFin: '<svg width="9" height="9"><circle class="an-dot fin" cx="4.5" cy="4.5" r="3.5"/></svg>',
    home: '<svg width="12" height="12"><path class="an-mid-aus" d="M6 0L12 6L6 12L0 6Z"/></svg>',
    few: '<svg width="11" height="11"><circle class="an-key-few" cx="5.5" cy="5.5" r="4"/></svg>',
    lAll: lineKey('all'), lP75: lineKey('p75'), lSemi: lineKey('semi'), lFin: lineKey('fin'), lAus: '<svg width="11" height="10"><circle class="an-pt aus" cx="5.5" cy="5" r="4"/></svg>'
  };

  /* ---------- the three views ---------- */
  var VIEW = {};

  var LEVEL_NOTE = '75%: three quarters are below it. Semi-final and Final: on Total, the lowest score that got through, where one routine decides it. On the other numbers, what three in four of those who got through reached. The semi-final is Qualification 2; WAGC goes straight to a final.';
  function marked(id) { return S.marks.indexOf(id) > -1; }
  function markChips() { $('chartChips').innerHTML = chips(LEVELS.map(function (l) { return [l[0], l[1], l[0]]; }), S.marks, 'mark'); }
  // Dots are coloured by how far the athlete went, when that level is switched on.
  function dotKeys(aus, rest) {
    var semi = marked('semi') && S.round === 'Q1', fin = marked('fin') && (S.round === 'Q1' || S.round === 'Q2');
    return [['dot', S.disc === 'TRP' ? 'One routine' : 'One pass']].concat(semi ? [['dSemi', 'Semi-finalist']] : [], fin ? [['dFin', 'Finalist']] : [], aus ? [['aus', 'Australian']] : [], rest);
  }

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
        var home = !R.isOverseas(e);
        return '<button type="button" class="an-chip an-chip-ev' + (home ? ' an-chip-home' : '') + '" data-drop="' + esc(e.id) + '" aria-label="Take off ' + esc(R.shortName(e)) + '">' + (home ? AUS_TAG : '') + esc(R.shortName(e)) + '<i class="fa-solid fa-xmark" aria-hidden="true"></i></button>';
      }).join('') + '</div><div class="an-pick-row">' +
        select('addEvent', 'Add events', option('', 'Choose...', true) + '<optgroup label="A whole year">' + sets.map(function (s) { return option(s.id, s.label); }).join('') + '</optgroup>' +
          byYear(events.filter(function (e) { return S.ev.indexOf(e.id) < 0; })), true) +
        select('groupSel', 'Age group or level', option('', 'All', !S.group) + groups.map(function (g) { return option(g, R.groupLabel(g), g === S.group); }).join('')) +
        select('whoSel', 'Athletes', option('all', 'Everyone', S.who === 'all') + option('fin', 'Finalists', S.who === 'fin') + option('aus', 'Australians', S.who === 'aus')) + '</div>';

      var cols = measures().filter(function (m) { return S.hide.indexOf(m.id) < 0; });
      $('columnChips').innerHTML = measures().map(function (m) { var on = S.hide.indexOf(m.id) < 0; return '<button type="button" class="an-chip' + (on ? ' on' : '') + '" data-col="' + m.id + '" aria-pressed="' + on + '">' + esc(m.label) + '</button>'; }).join('') +
        '<span class="an-chip-sep" aria-hidden="true"></span>' + LEVELS.map(function (l) { var on = S.lev.indexOf(l[0]) > -1; return '<button type="button" class="an-chip' + (on ? ' on' : '') + '" data-lev="' + l[0] + '" aria-pressed="' + on + '">' + l[1] + '</button>'; }).join('') +
        '<button type="button" class="an-chip' + (S.range ? ' on' : '') + '" data-range aria-pressed="' + S.range + '">Range</button>';
      var sum = R.summary(rows, evs, { disc: S.disc, round: S.round, who: S.who, group: S.group }), noYear = sameYear(evs);
      function label(r) {
        var many = sum.filter(function (x) { return x.ev === r.ev; }).length > 1;
        return R.shortName(r.ev, noYear) + (r.group === '' ? ' (all)' : r.group === 'SEN' && !many ? '' : R.kindOf(r.ev) === 'jworlds' ? ' (15-16)' : ' ' + R.groupLabel(r.group));
      }
      var sections = sexes().map(function (s) {
        return { title: s[1], head: ['Event'].concat(cols.map(function (m) { return m.label + (m.mean && S.stat !== 'mean' ? ' (avg)' : ''); }), 'Complete'), rows: [].concat.apply([], sum.filter(function (r) { return r.sexes[s[0]]; }).map(function (r) {
          var c = r.sexes[s[0]], est = r.ev.skills === 'estimated' ? '\u2248' : '', small = c.completion.done < R.SMALL;
          var more = !c.levels ? [] : LEVELS.filter(function (l) {
            return S.lev.indexOf(l[0]) > -1 && cols.some(function (m) { return c.levels[m.id][l[0]] != null; });
          });
          return [{ all: r.group === '', open: more.length > 0, cells: [{ text: label(r), home: !R.isOverseas(r.ev) }].concat(cols.map(function (m) {
            var d = c.by[m.id]; return { text: val(d, m), few: !!d && small, small: S.range && d ? R.fmt(d.min) + '-' + R.fmt(d.max) : '' };
          }), { text: est + Math.round(c.completion.pct) + '%', small: c.completion.done + '/' + c.completion.started }) }].concat(more.map(function (l) {
            var n = l[0] === 'semi' ? c.levels.total.nSemi : l[0] === 'fin' ? c.levels.total.nFin : 0;
            return { sub: true, cells: [{ text: l[1], key: l[0] }].concat(cols.map(function (m) { return { text: R.fmt(c.levels[m.id][l[0]]) }; }), { text: n ? 'top ' + n : '' }) };
          }));
        })) };
      });
      var note = R.notes({ disc: S.disc, round: S.round, who: S.who, events: evs, rows: here, levels: S.lev });
      if (!evs.length) note.empty = 'Add an event above.';
      tables((noYear && evs.length ? R.yearOf(evs[0]) + ': ' : '') + statName() + 's', sections, note, evs, cols.map(function (m) { return m.id; }));

      var m = chartMeasure(), mixed = here.some(function (r) { return r.aus; }) && here.some(function (r) { return !r.aus; });
      if (m.lower) chartHead('Spread', 'Each circle is one size of landing penalty: the bigger it is, the more passes got it. The line is the average. Lower is better. ' + LEVEL_NOTE, [['dot', 'Share of passes'], ['mid', 'Average']]);
      else chartHead('Spread', 'Each dot is one complete ' + (S.disc === 'TRP' ? 'routine' : 'pass') + '. The band holds the middle half of them and the white line is the ' + statName().toLowerCase() + '. ' + LEVEL_NOTE + ' Tap a row for its numbers.', dotKeys(mixed, [['half', 'Middle half'], ['mid', statName()]]));
      markChips();
      var list = sum.filter(function (r) { return r.group !== ''; });
      strips(sexes().map(function (s) {
        return { title: s[1], rows: list.filter(function (r) { return r.sexes[s[0]] && r.sexes[s[0]].by[m.id]; }).map(function (r) {
          var c = r.sexes[s[0]], home = !R.isOverseas(r.ev); return { label: label(r), d: c.by[m.id], rows: c.rows, aus: mixed && !home, home: home, lv: c.levels && c.levels[m.id] };
        }) };
      }), m);
    }
  };

  // 2. Trends: one kind of event after another, as lines for everyone, the Australians, and what it took to get through.
  var LINES = [['all', 'Everyone', 'lAll'], ['p75', '75%', 'lP75'], ['semi', 'Semi-final', 'lSemi'], ['fin', 'Final', 'lFin'], ['aus', 'Australians', 'lAus']];
  function lineName(id) { return id === 'all' ? statName() : LINES.filter(function (l) { return l[0] === id; })[0][1]; }
  function trendEvents() {
    var list = R.seriesEvents(events, S.series), years = list.map(R.yearOf).filter(function (y, i, a) { return a.indexOf(y) === i; }).reverse();
    if (S.year && years.indexOf(+S.year) < 0) S.year = '';
    return { all: list, years: years, used: list.filter(function (e) { return !S.year || R.yearOf(e) === +S.year; }) };
  }
  // AGC and National Clubs laid over an international line, from its first event to its last (or the chosen year).
  function overlay(list) {
    if (S.series !== 'intl' || S.lines.indexOf('home') < 0 || !list.length) return [];
    return R.homeEvents(events).filter(function (e) { return S.year ? R.yearOf(e) === +S.year : e.begin >= list[0].begin; });
  }
  VIEW.time = {
    ids: function () {
      if (!R.seriesEvents(events, S.series).length) S.series = (R.SERIES.filter(function (s) { return R.seriesEvents(events, s.id).length; })[0] || R.SERIES[0]).id;
      var t = trendEvents(); return t.used.concat(overlay(t.used)).map(function (e) { return e.id; });
    },
    draw: function (rows) {
      var t = trendEvents(), m = chartMeasure(), intl = S.series === 'intl', mine = R.pick(rows, { disc: S.disc }), groups = intl ? ['SEN'] : R.groupsIn(mine);
      if (groups.indexOf(S.age) < 0) S.age = groups[groups.length - 1] === 'SEN' ? 'SEN' : groups[0] || '';
      $('pickTitle').textContent = 'Events to follow';
      $('pickNote').textContent = 'World Cups and Worlds puts the senior international events on one line in date order. Choose a year to see one season. WAGC and Junior Worlds are joined because the 15-16s moved from one to the other in 2025.';
      $('pickBody').innerHTML = '<div class="an-pick-row">' + select('seriesSel', 'Events', R.SERIES.filter(function (s) { return R.seriesEvents(events, s.id).length; }).map(function (s) { return option(s.id, s.label, s.id === S.series); }).join(''), true) +
        select('yearSel', 'Year', option('', 'All years', !S.year) + t.years.map(function (y) { return option(y, y, String(y) === S.year); }).join('')) +
        (intl ? '' : select('ageSel', 'Age group or level', groups.map(function (g) { return option(g, R.groupLabel(g), g === S.age); }).join(''))) + '</div>';
      mine = R.pick(mine, { group: S.age });
      var here = R.pick(mine, { round: S.round }), evs = t.used.concat(overlay(t.used)).filter(function (e) { return here.some(function (r) { return r.ev === e.id; }); }).sort(function (a, b) { return -R.newestFirst(a, b); });
      var canSemi = S.round === 'Q1', canFin = S.round === 'Q1' || S.round === 'Q2', homeSeries = !evs.some(R.isOverseas);
      var points = evs.map(function (e) {
        var home = !R.isOverseas(e), k = R.kindOf(e), sexes1 = {};
        sexes().forEach(function (s) { var r = R.pick(mine, { evs: [e.id], sex: s[0] }); if (R.pick(r, { round: S.round }).length) sexes1[s[0]] = R.trend(r, m, S.round); });
        return { ev: e, home: home && !homeSeries, label: R.shortName(e), begin: e.begin, sexes: sexes1,
          year: R.yearOf(e), strong: k === 'worlds', tick: R.shortName(e, true).replace(/ World Cup$/, '').replace('National Clubs', 'Clubs') };
      });
      var show = LINES.filter(function (l) {
        if (S.lines.indexOf(l[0]) < 0 || (l[0] === 'semi' && !canSemi) || (l[0] === 'fin' && !canFin) || (l[0] === 'aus' && homeSeries)) return false;
        return points.some(function (p) { return sexes().some(function (s) { var q = p.sexes[s[0]]; return q && q[l[0]] != null; }); });
      }).map(function (l) { return l[0]; });
      var sections = sexes().map(function (s) {
        return { title: s[1], head: ['Event'].concat(show.map(function (id) { return id === 'semi' ? 'Semi' : id === 'aus' ? 'Aus' : lineName(id); })), rows: points.filter(function (p) { return p.sexes[s[0]]; }).map(function (p) {
          var q = p.sexes[s[0]];
          return { cells: [{ text: p.label, home: p.home }].concat(show.map(function (id) {
            var v = q[id]; return id === 'all' || id === 'aus' ? { text: val(v, m), few: few(v), small: v ? String(v.n) : '' } : { text: R.fmt(v), small: id === 'semi' && v != null ? 'top ' + q.nSemi : id === 'fin' && v != null ? 'top ' + q.nFin : '' };
          })) };
        }) };
      });
      var kind = R.SERIES.filter(function (s) { return s.id === S.series; })[0], note = R.notes({ disc: S.disc, round: S.round, who: 'all', events: evs, rows: here, levels: show });
      note.inc.push('Small numbers: how many complete ' + unit() + ' the figure comes from, or how many athletes got through');
      $('columnChips').innerHTML = '';
      tables((S.year ? S.year + ' ' : '') + (kind ? kind.label : '') + (S.age && S.age !== 'SEN' ? ', ' + R.groupLabel(S.age) : '') + ': ' + (m.mean ? 'landing penalty' : m.label), sections, note, evs, [m.id]);
      var small = show.indexOf('all') > -1 && points.some(function (p) { return sexes().some(function (s) { var q = p.sexes[s[0]]; return q && few(q.all); }); }) || show.indexOf('aus') > -1;
      chartHead(m.mean ? 'Landing penalty' : m.name, 'Tap a button to show or hide a line, and tap the chart for the numbers. ' + LEVEL_NOTE + ' Australians are points, not a line, because they are usually only a few routines. A hollow dot is fewer than ' + R.SMALL + ' ' + unit() + '. A dashed orange line marks a rule change. Events are in date order, evenly spaced.',
        small ? [['few', 'Fewer than ' + R.SMALL + ' ' + unit()]] : []);
      $('chartChips').innerHTML = chips(LINES.filter(function (l) { return !(l[0] === 'semi' && !canSemi) && !(l[0] === 'fin' && !canFin) && !(l[0] === 'aus' && homeSeries); }).map(function (l) { return [l[0], lineName(l[0]), l[2]]; })
        .concat(intl && R.homeEvents(events).length ? [['home', 'AGC and National Clubs', 'home']] : []), S.lines, 'line');
      var drawn = false; sexes().forEach(function (s) {
        var pts = points.filter(function (p) { return p.sexes[s[0]]; }).map(function (p) { return { label: p.label, tick: p.tick, strong: p.strong, year: p.year, begin: p.begin, home: p.home, v: p.sexes[s[0]] }; });
        if (pts.length) { drawn = true; lineChart(s[1], pts, show, m); }
      });
      $('chartCard').classList.toggle('hidden', !drawn && !show.length && !points.length);
    }
  };

  // 3. Australia against the rest of the world, at the same events or from an Australian event.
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
        var list = R.against(a, w, m, S.stat, R.pick(rows, { evs: world.ids, sex: s[0], disc: S.disc }), S.round); list.forEach(function (x) { used = used.concat(x.ausRows, x.worldRows); });
        return { title: s[1], list: list };
      });
      var lvs = LEVELS.filter(function (l) { return l[0] !== 'p75' && per.some(function (p) { return p.list.some(function (x) { return x.levels[l[0]] != null; }); }); }), sections = per.map(function (p) {
        return { title: p.title, head: ['Age group', 'Aus', 'World', 'Gap', 'Ahead of'].concat(lvs.map(function (l) { return l[0] === 'semi' ? 'Semi' : l[1]; })), rows: p.list.map(function (x) {
          return { cells: [{ text: R.groupLabel(x.group) }, { text: val(x.aus, m), few: few(x.aus), small: String(x.aus.n) }, { text: val(x.world, m), few: few(x.world), small: String(x.world.n) },
            { text: R.fmtGap(x.gap) }, { text: Math.round(x.ahead) + '%' }].concat(lvs.map(function (l) { return { text: R.fmt(x.levels[l[0]]) }; })) };
        }) };
      });
      var note = R.notes({ disc: S.disc, round: S.round, who: 'all', events: evs, rows: used, levels: lvs.map(function (l) { return l[0]; }) });
      note.inc.push('World: everyone except Australians. Small numbers under each figure are how many complete ' + unit() + ' it comes from');
      note.extra = home ? ['Two different judging panels, so small gaps in E' + (S.disc === 'TRP' ? ' and HD' : '') + ' may be the judging, not the ' + unit() + '.'] : [];
      note.empty = 'No Australians in the same age groups for this choice.';
      $('columnChips').innerHTML = '';
      tables((home ? R.shortName(home) : 'Australia') + ' v ' + world.label.replace(/^World c/, 'world c') + ': ' + numberName(m), sections, note, evs, [m.id]);
      if (m.lower) chartHead(m.name, 'Each circle is one size of landing penalty across the rest of the world: the bigger it is, the more passes got it. Lower is better. ' + LEVEL_NOTE, [['dot', 'World, share of passes'], ['mid', 'World average'], ['midAus', 'Australian average']]);
      else chartHead(statName() + ' ' + m.label, 'Each dot is one complete ' + (S.disc === 'TRP' ? 'routine' : 'pass') + '. The band holds the middle half of the world. ' + LEVEL_NOTE + ' Tap a row for its numbers.',
        dotKeys(true, [['midAus', 'Australian ' + statName().toLowerCase()], ['half', 'Middle half of the world'], ['mid', 'World ' + statName().toLowerCase()]]));
      markChips();
      strips(per.map(function (p) {
        return { title: p.title, rows: p.list.map(function (x) { return { label: R.groupLabel(x.group), d: x.world, rows: x.worldRows.concat(x.ausRows), aus: true, mid: R.shown(x.aus, m, S.stat), dAus: x.aus, lv: x.levels }; }) };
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
    var all = []; sections.forEach(function (s) { s.rows.forEach(function (r) { all.push(r.d.min, r.d.max); if (r.dAus) all.push(r.dAus.min, r.dAus.max); LEVELS.forEach(function (l) { if (r.lv && marked(l[0]) && r.lv[l[0]] != null) all.push(r.lv[l[0]]); }); }); });
    $('chartCard').classList.toggle('hidden', !all.length); if (!all.length) return;
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = (hi - lo || 1) * 0.03; lo -= pad; hi += pad;
    sections.forEach(function (s) {
      if (!s.rows.length) return;
      var b = box(s.title), W = Math.max(280, $('charts').clientWidth), L = 4, RT = 8, TOP = 22, ROW = m.lower ? 62 : 52, H = TOP + s.rows.length * ROW + 18;
      var x = function (v) { return L + (v - lo) / (hi - lo) * (W - L - RT); };
      var svg = svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': s.title + ', ' + m.name + ' for each group' }, b);
      svgEl('text', { x: 0, y: 12, class: 'an-ptitle' }, svg, s.title);
      var ticks = niceTicks(lo, hi, W > 500 ? 8 : 5);
      ticks.forEach(function (v) {
        svgEl('line', { x1: x(v), x2: x(v), y1: TOP, y2: H - 16, class: 'an-grid' }, svg); svgEl('text', { x: x(v), y: H - 3, class: 'an-tick', 'text-anchor': 'middle' }, svg, ticks.text(v));
      });
      s.rows.forEach(function (r, i) {
        var top = TOP + i * ROW, mid = top + 30, d = r.d, v = R.shown(d, m, S.stat);
        if (r.home) svgEl('circle', { cx: 4.5, cy: top + 9, r: 4.5, class: 'an-dot-aus' }, svg);
        svgEl('text', { x: r.home ? 13 : 0, y: top + 13, class: 'an-row-label' }, svg, r.label);
        svgEl('text', { x: W - RT, y: top + 13, class: 'an-row-value', 'text-anchor': 'end' }, svg, r.dAus ? 'Aus ' + R.fmt(r.mid) + ' \u00b7 World ' + R.fmt(v) : R.fmt(v));
        if (!m.lower) svgEl('rect', { x: x(d.q1), y: mid - 10, width: Math.max(2, x(d.q3) - x(d.q1)), height: 20, rx: 3, class: 'an-half' + (r.home ? ' home' : '') }, svg);
        // Landing penalties only take a few values: a bubble for each, sized by its share of the passes.
        if (m.lower) {
          var share = {}; d.vals.forEach(function (q) { share[q] = (share[q] || 0) + 1 / d.n; });
          Object.keys(share).forEach(function (q) {
            var rad = Math.max(2.4, 13 * Math.sqrt(share[q])), pct = Math.round(share[q] * 100); svgEl('circle', { cx: x(+q).toFixed(1), cy: mid, r: rad.toFixed(1), class: 'an-dot' }, svg);
            if (pct >= 1) svgEl('text', { x: x(+q).toFixed(1), y: mid + 24, class: 'an-tick', 'text-anchor': 'middle' }, svg, pct + '%');
          });
        }
        // Dots that would sit on each other are stacked up and down from the middle.
        function kind(q) { return r.aus && q.aus ? 3 : r.lv && marked('fin') && r.lv.fin != null && q.fin ? 2 : r.lv && marked('semi') && r.lv.semi != null && q.semi ? 1 : 0; }
        var many = r.aus && r.rows.filter(function (q) { return q.aus && q.complete; }).length > 20;      // a whole Australian event: smaller dots
        var cols = {}, dots = m.lower ? [] : r.rows.filter(function (q) { return q.complete && q.v[m.id] != null; }).sort(function (a, c) { return kind(a) - kind(c); });
        dots.forEach(function (q) {
          var k = Math.round(x(q.v[m.id]) / 4), n = cols[k] = (cols[k] || 0) + 1, off = Math.ceil((n - 1) / 2) * (n % 2 ? 1 : -1) * 3.4, kd = kind(q);
          svgEl('circle', { cx: x(q.v[m.id]).toFixed(1), cy: (mid + Math.max(-11, Math.min(11, off))).toFixed(1), r: kd === 3 && !many ? 4.5 : 2.4, class: ['an-dot' + (r.home ? ' home' : ''), 'an-dot semi', 'an-dot fin', many ? 'an-dot home aus' : 'an-dot-aus'][kd] }, svg);
        });
        // What it took to get through: a line with a pointer under the dots.
        if (r.lv) LEVELS.forEach(function (l) {
          var q = r.lv[l[0]]; if (q == null || !marked(l[0])) return;
          svgEl('line', { x1: x(q), x2: x(q), y1: mid - 13, y2: mid + 15, class: 'an-lv ' + l[0] }, svg);
          if (l[0] !== 'p75') svgEl('path', { d: 'M' + x(q).toFixed(1) + ' ' + (mid + 12) + 'l4.5 8h-9Z', class: 'an-lv-tip ' + l[0] }, svg);
        });
        svgEl('line', { x1: x(v), x2: x(v), y1: mid - 13, y2: mid + 13, class: 'an-mid' }, svg);
        if (r.mid != null) svgEl('path', { d: 'M' + x(r.mid) + ' ' + (mid - 8) + 'l7 8l-7 8l-7 -8Z', class: 'an-mid-aus' }, svg);
        var hit = svgEl('rect', { x: 0, y: top + 1, width: W, height: ROW - 2, rx: 4, class: 'an-hit' }, svg);
        function open() {
          if (hit.classList.contains('on')) return; hideTip(); hit.classList.add('on');
          var lv = r.lv ? LEVELS.filter(function (l) { return r.lv[l[0]] != null; }).map(function (l) { return '<br>' + KEY[l[0]] + ' ' + l[1] + ' ' + R.fmt(r.lv[l[0]]) + (l[0] === 'semi' ? ' (' + r.lv.nSemi + ' through)' : l[0] === 'fin' ? ' (' + r.lv.nFin + ' through)' : ''); }).join('') : '';
          tip(b, '<strong>' + esc(s.title + ', ' + r.label) + '</strong>' + (r.dAus ? 'World: ' : '') + numbers(d, m) + lv + '<br>' + d.n + ' complete ' + unit() + (r.dAus ? '<br>Australia: ' + val(r.dAus, m) + ' from ' + r.dAus.n : ''), W / 2, top);
        }
        hit.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') open(); });
        hit.addEventListener('click', open);
      });
      b.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hideTip(); });
    });
  }

  var RULES = { dd: [R.DD_RULE_FROM, 'New DD values'], hd: [window.AthleteRules.HD_WORLD_RULE_FROM, 'Harsher HD'] };
  // pts: [{ label, tick, year, begin, strong, home, v: R.trend }] in date order, evenly spaced: a season's events are weeks apart
  // and the years between them would squash them together. show: the lines on, by id. An Australian event laid over the
  // international line is a green diamond on its own, not joined to it.
  function lineChart(title, pts, show, m) {
    var b = box(title), W = Math.max(280, $('charts').clientWidth), L = 38, RT = 46, TOP = 24, PH = 190, H = TOP + PH + 34, vals = [];
    function at1(p, id) { var q = p.v[id]; return q == null ? null : id === 'all' || id === 'aus' ? R.shown(q, m, S.stat) : q; }
    pts.forEach(function (p) { show.forEach(function (id) { if (p.home && id !== 'all') return; var v = at1(p, id); if (v != null) vals.push(v); }); if (p.home) { var h = at1(p, 'all'); if (h != null) vals.push(h); } });
    if (!vals.length) { b.remove(); return; }
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = Math.max((hi - lo) * 0.1, 0.05); lo -= pad; hi += pad; if (m.lower) lo = Math.max(0, lo);
    var slot = (W - L - RT) / pts.length, x = function (i) { return L + slot * (i + 0.5); };
    var y = function (v) { return TOP + PH - (v - lo) / (hi - lo) * PH; };
    var svg = svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': title + ', ' + m.name }, b);
    svgEl('text', { x: 0, y: 12, class: 'an-ptitle' }, svg, title);
    var ticks = niceTicks(lo, hi, 4);
    ticks.forEach(function (v) { svgEl('line', { x1: L, x2: W - RT, y1: y(v), y2: y(v), class: 'an-grid' }, svg); svgEl('text', { x: L - 6, y: y(v) + 3, class: 'an-tick', 'text-anchor': 'end' }, svg, ticks.text(v)); });
    // Years: a line between them and the year under each. Event names where they fit, Worlds first.
    pts.forEach(function (p, i) {
      if (i && pts[i - 1].year !== p.year) svgEl('line', { x1: L + slot * i, x2: L + slot * i, y1: TOP, y2: H - 2, class: 'an-year' }, svg);
      if (i && pts[i - 1].year === p.year) return;
      var n = pts.filter(function (q) { return q.year === p.year; }).length;
      svgEl('text', { x: L + slot * (i + n / 2), y: H - 5, class: 'an-tick strong', 'text-anchor': 'middle' }, svg, slot * n < 24 ? '\u2019' + String(p.year).slice(2) : p.year);
    });
    var taken = [];
    pts.map(function (p, i) { return i; }).sort(function (a, c) { return (pts[c].strong ? 1 : 0) - (pts[a].strong ? 1 : 0) || a - c; }).forEach(function (i) {
      var w = pts[i].tick.length * 5.2; if (pts.length > 1 && pts.every(function (p) { return p.tick === pts[0].tick; })) return;
      var px = Math.max(w / 2, Math.min(W - w / 2, x(i)));
      if (taken.some(function (k) { return Math.abs(k[0] - px) < (k[1] + w) / 2 + 7; })) return;
      taken.push([px, w]); svgEl('text', { x: px, y: TOP + PH + 13, class: 'an-tick', 'text-anchor': 'middle' }, svg, pts[i].tick);
    });
    // A rule change sits between the last event before it and the first one after.
    var rule = S.disc === 'TRP' && RULES[m.id], first = rule ? pts.map(function (p) { return p.begin >= rule[0]; }).indexOf(true) : -1;
    if (first > 0) {
      var rx = L + slot * first, flip = rx > W / 2;
      svgEl('line', { x1: rx, x2: rx, y1: TOP, y2: TOP + PH, class: 'an-rule' }, svg);
      svgEl('text', { x: rx + (flip ? -5 : 5), y: TOP + 9, class: 'an-rule-text', 'text-anchor': flip ? 'end' : 'start' }, svg, rule[1]);
    }
    var ends = [], main = pts.filter(function (p) { return !p.home; });
    show.forEach(function (id) {
      if (id === 'aus') return;
      var d = ''; pts.forEach(function (p, i) { var v = p.home ? null : at1(p, id); if (v != null) d += (d ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1) + ' '; });
      if (d) svgEl('path', { d: d, class: 'an-line ' + id }, svg);
    });
    show.forEach(function (id) {
      pts.forEach(function (p, i) {
        var v = p.home ? null : at1(p, id); if (v == null) return;
        svgEl('circle', { cx: x(i).toFixed(1), cy: y(v).toFixed(1), r: 4, class: 'an-pt ' + id + ((id === 'all' || id === 'aus') && few(p.v[id]) ? ' few' : '') }, svg);
        if (p === main[main.length - 1]) ends.push({ y: y(v), v: v, x: x(i) });
      });
    });
    pts.forEach(function (p, i) { var v = p.home ? at1(p, 'all') : null; if (v != null) svgEl('path', { d: 'M' + x(i).toFixed(1) + ' ' + (y(v) - 6.5).toFixed(1) + 'l6.5 6.5l-6.5 6.5l-6.5 -6.5Z', class: 'an-mid-aus' }, svg); });
    // The latest numbers, kept apart so they can be read.
    ends.sort(function (a, c) { return a.y - c.y; }).forEach(function (e, i) { if (i && e.y < ends[i - 1].y + 12) e.y = ends[i - 1].y + 12; svgEl('text', { x: W - RT + 4, y: e.y + 4, class: 'an-value' }, svg, R.fmt(e.v)); });
    var hit = svgEl('rect', { x: 0, y: TOP - 6, width: W, height: PH + 40, class: 'an-hit' }, svg), at = -1;
    function open(e) {
      var r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, best = 0;
      pts.forEach(function (p, i) { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
      if (best === at && b.querySelector('.an-tip')) return; at = best; hideTip();
      var p = pts[best], rowsT = (p.home ? ['all'].concat(show.filter(function (id) { return id === 'fin' || id === 'semi'; })) : show).filter(function (id) { return at1(p, id) != null; });
      svgEl('line', { x1: x(best), x2: x(best), y1: TOP, y2: TOP + PH, class: 'an-cross' }, svg);
      tip(b, '<strong>' + esc(title + ', ' + p.label) + '</strong>' + rowsT.map(function (id) { var q = p.v[id]; return esc(lineName(id)) + ' ' + R.fmt(at1(p, id)) + (q && q.n ? ' <span class="ig-muted">(' + q.n + ')</span>' : ''); }).join('<br>'), x(best), TOP + 40);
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
  function flip(key, id) { S[key] = S[key].indexOf(id) > -1 ? S[key].filter(function (x) { return x !== id; }) : S[key].concat([id]); }
  function on(id, attr, key) { $(id).addEventListener('click', function (e) { var b = e.target.closest('[data-' + attr + ']'); if (!b) return; S[key] = b.getAttribute('data-' + attr); show(); }); }
  document.addEventListener('DOMContentLoaded', function () {
    readAddress();
    on('viewSeg', 'view', 'view'); on('sexSeg', 'sex', 'sex'); on('statSeg', 'stat', 'stat'); on('measureSeg', 'm', 'm'); on('discSeg', 'disc', 'disc');
    $('roundSel').addEventListener('change', function () { S.round = this.value; show(); });
    $('pickBody').addEventListener('click', function (e) { var b = e.target.closest('[data-drop]'); if (b) { S.ev = S.ev.filter(function (id) { return id !== b.getAttribute('data-drop'); }); show(); } });
    $('pickBody').addEventListener('change', function (e) {
      var t = e.target, v = t.value, key = { groupSel: 'group', whoSel: 'who', seriesSel: 'series', ageSel: 'age', yearSel: 'year', ausSel: 'aus', worldSel: 'world' }[t.id];
      if (t.id === 'addEvent') {
        var set = R.worldSets(events).filter(function (s) { return s.id === v; })[0];
        (set ? set.ids : [v]).forEach(function (id) { if (byId[id] && S.ev.indexOf(id) < 0) S.ev.push(id); });
      } else if (key) S[key] = v; else return;
      show();
    });
    $('columnChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-col],[data-lev],[data-range]'); if (!b) return;
      if (b.hasAttribute('data-range')) S.range = !S.range;
      else if (b.hasAttribute('data-lev')) flip('lev', b.getAttribute('data-lev'));
      else flip('hide', b.getAttribute('data-col'));
      show();
    });
    $('chartChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-mark],[data-line]'); if (!b) return;
      if (b.hasAttribute('data-mark')) flip('marks', b.getAttribute('data-mark')); else flip('lines', b.getAttribute('data-line'));
      show();
    });
    $('btnCopy').addEventListener('click', copyEmail); $('btnLink').addEventListener('click', copyLink);
    document.addEventListener('click', function (e) { if (!e.target.closest('.an-chart')) hideTip(); });
    var w = window.innerWidth; window.addEventListener('resize', function () { if (window.innerWidth !== w) { w = window.innerWidth; if (events.length) show(); } });
    status('Loading events...', 'wait');
    loadEvents().then(function (problem) { S.problem = problem || ''; show(); });
  });
})();
