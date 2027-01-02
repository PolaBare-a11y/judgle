/* ==========================================================================
   SHARED BY EVENT ANALYSIS, SELECTORS AND SQUAD (analysis.html, selectors.html, squad.html)
   Loading the events, the spread graph (strips), the line graph, their keys, and copying a table for an email.
   Drawing only: the sums are in js/analysis-rules.js. The styles (an-*) are in css/analysis.css.
   Needs judgle-utils.js, judgle-sporttech.js, athlete-data.js, athlete-rules.js and analysis-rules.js loaded first.
   ========================================================================== */
(function () {
  'use strict';
  var R = window.AnalysisRules;
  var esc = JudgleUtils.escapeHtml;
  var LEVELS = [['p75', '75%'], ['semi', 'Semi-final'], ['fin', 'Final']];

  /* ---------- events: every WGYM results book, and the events on the suite's list (events.html) through the proxy. An event in both: the book ---------- */
  // -> { events (newest first), byId, rows: { id: rows }, failed: { id: message }, models: { id: event model }, decisions (shared merges, squad and
  //      team events), load(), need(ids, onLoading) }
  function store() {
    var base = JudgleSporttech.proxyBase(), DATA = window.AthleteData.create(base), st = { events: [], byId: {}, rows: {}, failed: {}, models: DATA.models, decisions: {}, problem: '' };
    st.load = function () {
      return DATA.loadBooks().then(function () {
        st.events = DATA.books.slice();
        if (!base) return 'Results books only';
        return fetch(base + '/qualify/decisions', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (d) {
          st.decisions = d || {};
          ((st.decisions.eventLibrary || {}).events || []).forEach(function (e) {
            if (e.id && e.name && !e.book && !st.events.some(function (x) { return x.id === e.id; })) st.events.push({ id: e.id, name: e.name, begin: e.begin || '', host: e.host || '' });
          });
        }).catch(function () { return 'Results books only'; });
      }).then(function (problem) {
        var today = new Date().toISOString().slice(0, 10);
        st.events = DATA.once(st.events).filter(function (e) { return !e.begin || e.begin <= today; }).sort(R.newestFirst);
        st.byId = {}; st.events.forEach(function (e) { st.byId[e.id] = e; });
        st.problem = problem || '';
      });
    };
    // The rows of these events, downloading the ones not read yet. A failed event is left out (st.failed says so).
    st.need = function (ids, onLoading) {
      var todo = ids.filter(function (id) { return st.byId[id] && !st.rows[id]; });
      if (todo.length) onLoading('Loading ' + (todo.length === 1 ? R.shortName(st.byId[todo[0]]) : todo.length + ' events') + '...');
      return Promise.all(todo.map(function (id) {
        return DATA.loadModel(st.byId[id]).then(function (model) { st.rows[id] = R.routines(model, st.byId[id]); delete st.failed[id]; }, function (e) { st.failed[id] = e.message || 'not available'; });
      })).then(function () {
        var rows = []; ids.forEach(function (id) { if (st.rows[id]) rows = rows.concat(st.rows[id]); });
        return rows;
      });
    };
    // What to say once they are in: [text, dot class]
    st.ready = function (ids) {
      var bad = ids.filter(function (id) { return st.failed[id]; });
      if (bad.length) return [bad.map(function (id) { return R.shortName(st.byId[id]); }).join(', ') + ' didn\u2019t load', 'err'];
      return [st.problem || 'Ready', st.problem ? 'err' : 'ok'];
    };
    return st;
  }

  /* ---------- small helpers ---------- */
  function option(v, text, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(text) + '</option>'; }
  function select(id, label, html, wide) { return '<label' + (wide ? ' class="an-wide"' : '') + '>' + esc(label) + '<select class="ig-select" id="' + id + '">' + html + '</select></label>'; }
  // Buttons that show and hide things on a chart, each with its own mark, so they double as the key.
  function chips(list, on, attr) {
    return list.map(function (c) { var o = on.indexOf(c[0]) > -1; return '<button type="button" class="an-chip an-chip-key' + (o ? ' on' : '') + '" data-' + attr + '="' + c[0] + '" aria-pressed="' + o + '">' + (c[2] ? KEY[c[2]] : '') + esc(c[1]) + '</button>'; }).join('');
  }
  function lineKey(c) { return '<svg width="20" height="10"><line class="an-line ' + c + '" x1="0" x2="20" y1="5" y2="5"/><circle class="an-pt ' + c + '" cx="10" cy="5" r="4"/></svg>'; }
  function flagKey(c, letter) { return '<svg width="13" height="13" viewBox="0 0 13 13"><rect class="an-flag ' + c + '" x=".5" y=".5" width="12" height="12" rx="2.5"/><text class="an-flag-text ' + c + '" x="6.5" y="10" text-anchor="middle">' + letter + '</text></svg>'; }
  var KEY = {
    dot: '<svg width="9" height="9"><circle class="an-dot" cx="4.5" cy="4.5" r="3.5"/></svg>', aus: '<svg width="11" height="11"><circle class="an-dot-aus" cx="5.5" cy="5.5" r="4.5"/></svg>',
    half: '<svg width="18" height="10"><rect class="an-half" width="18" height="10" rx="2"/></svg>', mid: '<svg width="4" height="12"><line class="an-mid" x1="2" x2="2" y1="0" y2="12"/></svg>',
    midAus: '<svg width="12" height="12"><path class="an-mid-aus" d="M6 0L12 6L6 12L0 6Z"/></svg>',
    p75: '<svg width="6" height="13"><line class="an-lv p75" x1="3" x2="3" y1="0" y2="13"/></svg>',
    semi: flagKey('semi', 'S'), fin: flagKey('fin', 'F'),
    home: '<svg width="12" height="12"><path class="an-mid-aus" d="M6 0L12 6L6 12L0 6Z"/></svg>',
    few: '<svg width="11" height="11"><circle class="an-key-few" cx="5.5" cy="5.5" r="4"/></svg>',
    guide: '<svg width="6" height="13"><line class="an-guide" x1="3" x2="3" y1="0" y2="13"/></svg>', lBest: lineKey('best'),
    lAll: lineKey('all'), lP75: lineKey('p75'), lSemi: lineKey('semi'), lFin: lineKey('fin'), lAus: '<svg width="11" height="10"><circle class="an-pt aus" cx="5.5" cy="5" r="4"/></svg>'
  };
  Object.keys(KEY).forEach(function (k) { KEY[k] = KEY[k].replace('<svg ', '<svg aria-hidden="true" '); });      // the words beside them say it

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
  function box(host, title) { var b = document.createElement('div'); b.className = 'an-chart'; b.setAttribute('role', 'group'); b.setAttribute('aria-label', title); host.appendChild(b); return b; }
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
  function statName(stat) { return stat === 'mean' ? 'Average' : 'Median'; }
  function few(d) { return d && d.n < R.SMALL; }
  function numbers(d, m, stat) { return (m.mean ? 'Average' : statName(stat)) + ' ' + R.fmt(R.shown(d, m, stat)) + '<br>Middle half ' + R.fmt(d.q1) + ' to ' + R.fmt(d.q3) + '<br>Lowest ' + R.fmt(d.min) + ', highest ' + R.fmt(d.max); }

  // Names for the set scores. Ones too close to read apart share a label ("PP / PR"). wide: px a letter takes along the axis (0: the names
  // are stacked, not side by side). -> [{ k, at: the middle, edge: the smallest }]
  function guideLabels(guides, scale, wide) {
    var out = [];
    guides.map(function (g) { return { k: g.k, lo: scale(g.v), hi: scale(g.v) }; }).sort(function (a, b) { return a.lo - b.lo; }).forEach(function (g) {
      var p = out[out.length - 1], need = p && (wide ? (p.k.length + g.k.length) * wide / 2 + 4 : 11);
      if (p && g.lo - (wide ? (p.lo + p.hi) / 2 : p.hi) < need) { p.k += ' / ' + g.k; p.hi = g.hi; } else out.push(g);
    });
    return out.map(function (g) { return { k: g.k, at: (g.lo + g.hi) / 2, edge: g.lo }; });
  }

  // A dot for each complete routine. Dots that would sit on each other are stacked up and down from the middle (mid).
  function spots(svg, r, id, x, mid, many, ours) {
    var cols = {};
    r.rows.filter(function (q) { return q.complete && q.v[id] != null; }).sort(function (a, c) { return ours(a) - ours(c); }).forEach(function (q) {
      var k = Math.round(x(q.v[id]) / 4), n = cols[k] = (cols[k] || 0) + 1, off = Math.ceil((n - 1) / 2) * (n % 2 ? 1 : -1) * 3.4, us = ours(q);
      svgEl('circle', { cx: x(q.v[id]).toFixed(1), cy: (mid + Math.max(-11, Math.min(11, off))).toFixed(1), r: us && !many ? 4.5 : 2.4, class: us ? (many ? 'an-dot home aus' : 'an-dot-aus') : 'an-dot' + (r.home ? ' home' : '') }, svg);
    });
  }

  // The spread graph. A strip per group: every routine a dot, the middle half a band. Every strip in a section is on the same scale.
  // host: the element to draw in. sections: [{ title, note: text beside it, guides: [{ k: 'A', v }], rows: [{ label, d: R.describe, rows, aus: show Australians, home: an
  // Australian event, mid / dAus: the Australian number and its R.describe, lv: R.levels, value: text at the right, more: [lines for the pop-up] }] }]
  // guides: set scores drawn down through every strip. o: { stat, unit: 'routines' | 'passes', marks: [level ids shown], quiet: true leaves the band and the middle number to the pop-up } -> true if anything was drawn
  function strips(host, sections, m, o) {
    function marked(id) { return o.marks.indexOf(id) > -1; }
    function scale(list) {
      var all = []; list.forEach(function (s) {
        s.rows.forEach(function (r) {
          all.push(r.d.min, r.d.max); if (r.dAus) all.push(r.dAus.min, r.dAus.max);
          LEVELS.forEach(function (l) { if (r.lv && marked(l[0]) && r.lv[l[0]] != null) all.push(r.lv[l[0]]); });
        });
        if (s.rows.length) (s.guides || []).forEach(function (g) { all.push(g.v); });
      });
      if (!all.length) return null;
      var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = (hi - lo || 1) * 0.03; return [lo - pad, hi + pad];
    }
    var shared = scale(sections); if (!shared) return false;
    sections.forEach(function (s) {
      if (!s.rows.length) return;
      var ends = R.ownScale(m) ? scale([s]) : shared, lo = ends[0], hi = ends[1];
      var guides = s.guides || [], b = box(host, s.title), W = Math.max(280, host.clientWidth), L = 4, RT = 8, TOP = guides.length ? 36 : 22, ROW = m.lower ? 70 : 58, H = TOP + s.rows.length * ROW + 18;
      var x = function (v) { return L + (v - lo) / (hi - lo) * (W - L - RT); };
      var svg = svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': s.title + ', ' + m.name + ' for each group' }, b);
      svgEl('text', { x: 0, y: 12, class: 'an-ptitle' }, svg, s.title);
      if (s.note) svgEl('text', { x: W - RT, y: 12, class: 'an-tick', 'text-anchor': 'end' }, svg, s.note);
      var ticks = niceTicks(lo, hi, W > 500 ? 8 : 6);
      ticks.forEach(function (v) {
        svgEl('line', { x1: x(v), x2: x(v), y1: TOP, y2: H - 16, class: 'an-grid' }, svg); svgEl('text', { x: x(v), y: H - 3, class: 'an-tick', 'text-anchor': 'middle' }, svg, ticks.text(v));
      });
      guides.forEach(function (g) { svgEl('line', { x1: x(g.v), x2: x(g.v), y1: TOP - 2, y2: H - 16, class: 'an-guide' }, svg); });
      guideLabels(guides, x, 7).forEach(function (g) { svgEl('text', { x: g.at, y: TOP - 6, class: 'an-guide-text', 'text-anchor': 'middle' }, svg, g.k); });
      // What it took to get through: a line with a flag and its number. The lower one's flag flies to the left and the higher one's
      // to the right, so they never cover each other (on HD or ToF the final can be the lower one).
      function cutoffs(lv, y1, fy, y2) {
        var swap = marked('semi') && lv.semi != null && lv.fin != null && x(lv.fin) < x(lv.semi);
        LEVELS.forEach(function (l) {
          var q = lv[l[0]]; if (q == null || !marked(l[0])) return;
          var px = x(q), dir = (l[0] === 'semi') !== swap ? -1 : 1;
          svgEl('line', { x1: px, x2: px, y1: y1, y2: y2(l[0]), class: 'an-lv ' + l[0] }, svg);
          if (l[0] === 'p75') return;
          svgEl('rect', { x: dir < 0 ? px - 12 : px, y: fy, width: 12, height: 12, rx: 2.5, class: 'an-flag ' + l[0] }, svg);
          svgEl('text', { x: px + dir * 6, y: fy + 9.5, class: 'an-flag-text ' + l[0], 'text-anchor': 'middle' }, svg, l[0] === 'semi' ? 'S' : 'F');
          if (px + dir * 44 > -8 && px + dir * 44 < W + 8) svgEl('text', { x: px + dir * 15, y: fy + 10, class: 'an-tick clear', 'text-anchor': dir < 0 ? 'end' : 'start' }, svg, R.fmt(q));
        });
      }
      s.rows.forEach(function (r, i) {
        var top = TOP + i * ROW, mid = top + 30, d = r.d, v = R.shown(d, m, o.stat);
        if (r.home) svgEl('circle', { cx: 4.5, cy: top + 9, r: 4.5, class: 'an-dot-aus' }, svg);
        svgEl('text', { x: r.home ? 13 : 0, y: top + 13, class: 'an-row-label' + (guides.length ? ' clear' : '') }, svg, r.label);
        svgEl('text', { x: W - RT, y: top + 13, class: 'an-row-value', 'text-anchor': 'end' }, svg, r.value != null ? r.value : r.dAus ? 'Aus ' + R.fmt(r.mid) + ' \u00b7 World ' + R.fmt(v) : R.fmt(v));
        if (!m.lower && !o.quiet) svgEl('rect', { x: x(d.q1), y: mid - 10, width: Math.max(2, x(d.q3) - x(d.q1)), height: 20, rx: 3, class: 'an-half' + (r.home ? ' home' : '') }, svg);
        // Landing penalties only take a few values: a bubble for each, sized by its share of the passes.
        if (m.lower) {
          var share = {}; d.vals.forEach(function (q) { share[q] = (share[q] || 0) + 1 / d.n; });
          Object.keys(share).forEach(function (q) {
            var rad = Math.max(2.4, 13 * Math.sqrt(share[q])), pct = Math.round(share[q] * 100); svgEl('circle', { cx: x(+q).toFixed(1), cy: mid, r: rad.toFixed(1), class: 'an-dot' }, svg);
            if (pct >= 1) svgEl('text', { x: x(+q).toFixed(1), y: mid + 24, class: 'an-tick', 'text-anchor': 'middle' }, svg, pct + '%');
          });
        }
        // Only two kinds of dot, so they stay easy to follow: Australians (on top), and everyone else.
        function ours(q) { return r.aus && q.aus ? 1 : 0; }
        var many = r.aus && r.rows.filter(function (q) { return q.aus && q.complete; }).length > 20;      // a whole Australian event: smaller dots
        if (!m.lower) spots(svg, r, m.id, x, mid, many, ours);
        if (r.lv) cutoffs(r.lv, mid - 13, mid + (m.lower ? 29 : 16), function (id) { return id === 'p75' ? mid + 13 : mid + (m.lower ? 41 : 28); });
        if (!o.quiet) svgEl('line', { x1: x(v), x2: x(v), y1: mid - 13, y2: mid + 13, class: 'an-mid' }, svg);
        if (r.mid != null) svgEl('path', { d: 'M' + x(r.mid) + ' ' + (mid - 8) + 'l7 8l-7 8l-7 -8Z', class: 'an-mid-aus' }, svg);
        var hit = svgEl('rect', { x: 0, y: top + 1, width: W, height: ROW - 2, rx: 4, class: 'an-hit' }, svg);
        function open() {
          if (hit.classList.contains('on')) return; hideTip(); hit.classList.add('on');
          var lv = r.lv ? LEVELS.filter(function (l) { return r.lv[l[0]] != null; }).map(function (l) { return '<br>' + KEY[l[0]] + ' ' + l[1] + ' ' + R.fmt(r.lv[l[0]]) + (l[0] === 'semi' ? ' (' + r.lv.nSemi + ' through)' : l[0] === 'fin' ? ' (' + r.lv.nFin + ' through)' : ''); }).join('') : '';
          tip(b, '<strong>' + esc(s.title + ', ' + r.label) + '</strong>' + (r.dAus ? 'World: ' : '') + numbers(d, m, o.stat) + lv + '<br>' + d.n + ' complete ' + o.unit + (r.dAus ? '<br>Australia: ' + R.fmt(R.shown(r.dAus, m, o.stat)) + ' from ' + r.dAus.n : '') +
            (r.more || []).map(function (t) { return '<br>' + esc(t); }).join(''), W / 2, top);
        }
        hit.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') open(); });
        hit.addEventListener('click', open);
      });
      b.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hideTip(); });
    });
    return true;
  }

  // One row for each person (Squad): a slim strip of their routines, and more strips under it when they are open. Every strip is lined up on the
  // semi-final level (or the final's, at an event with no semi-final), so one line runs down the page and anything left of it is short.
  // sections: [{ title, lv: { measure id: { semi, fin } } or null, guides: [{ k: 'A', v }] set scores on the first measure,
  //   rows: [{ id, label, rows, tiny, by: { measure id: { d: R.describe, bar, value } or null }, parts: [[label, { semi, fin }]] gaps written under
  //   the strip, none: what to say with nothing to draw, more: the HTML under an open row, or null when closed }] }]
  // ms: the measures on every row. extra: the ones added when a row is open. o: { marks: [level ids shown], bar: the word before the first number }
  // Each row is a button with data-open = its id. The page does the opening.
  function people(host, sections, ms, extra, o) {
    var every = ms.concat(extra);
    sections.forEach(function (s) {
      var b = box(host, s.title), W = Math.max(280, host.clientWidth), L = 36, END = 46, STRIP = 39, NAME = 19, guides = s.guides || [], first = ms[0], worded = false;
      var way = !s.lv ? null : s.lv[first.id].semi != null ? 'semi' : s.lv[first.id].fin != null ? 'fin' : null, KEYS = ['semi', 'fin'].filter(function (k) { return s.lv && o.marks.indexOf(k) > -1 && s.lv[first.id][k] != null; });
      var lined = KEYS.indexOf(way) > -1, gapTo = lined ? way : KEYS[0];
      function at(m, k) { return s.lv && k ? s.lv[m.id][k] : null; }
      var spans = every.map(function (m) {
        var v = []; s.rows.forEach(function (r) { var q = r.by[m.id]; if (q) v.push(q.d.min, q.d.max); }); KEYS.forEach(function (k) { if (at(m, k) != null) v.push(at(m, k)); });
        if (m === first) guides.forEach(function (g) { v.push(g.v); });
        var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v); return v.length ? { lo: lo, hi: hi, at: at(m, way) != null ? at(m, way) : (lo + hi) / 2 } : { lo: 0, hi: 0, at: 0 };
      }), set = R.lineUp(spans, W - L - END - 12), X0 = L + 6 + set.x;
      function x(j) { return function (v) { return X0 + (v - spans[j].at) * set.k[j]; }; }
      function draw(H, parent) { return svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' }, parent); }
      function flag(svg, k, px, y) { svgEl('rect', { x: px, y: y, width: 12, height: 12, rx: 2.5, class: 'an-flag ' + k }, svg); svgEl('text', { x: px + 6, y: y + 9.5, class: 'an-flag-text ' + k, 'text-anchor': 'middle' }, svg, k === 'semi' ? 'S' : 'F'); }

      // The top: the levels themselves, once, as they are the same for everyone below.
      var one = ms.length === 1, HEAD = 20 + (one ? Math.min(1, KEYS.length) : KEYS.length) * 15 + 16 + (guides.length ? 14 : 0), head = draw(HEAD, b);
      svgEl('text', { x: 0, y: 12, class: 'an-ptitle' }, head, s.title);
      KEYS.forEach(function (k, i) {
        var kx = one ? i * 62 : 0, ky = one ? 20 : 20 + i * 15; flag(head, k, kx, ky);
        svgEl('text', { x: kx + 17, y: ky + 10, class: 'an-tick' }, head, one ? R.fmt(at(first, k)) : ms.map(function (m) { return m.label + ' ' + R.fmt(at(m, k)); }).join(' \u00b7 '));
      });
      if (gapTo) svgEl('text', { x: W, y: HEAD - 4, class: 'an-tick', 'text-anchor': 'end' }, head, gapTo === 'semi' ? 'To semi' : 'To final');
      guideLabels(guides, x(0), 7).forEach(function (g) { svgEl('text', { x: g.at, y: HEAD - 3, class: 'an-guide-text', 'text-anchor': 'middle' }, head, g.k); });
      if (lined) { var fy = HEAD - 14 - (guides.length ? 14 : 0); svgEl('line', { x1: X0, x2: X0, y1: fy, y2: HEAD, class: 'an-lv ' + way }, head); flag(head, way, X0 - 12, fy); }

      s.rows.forEach(function (r) {
        var open = r.more != null, list = r.none ? [] : open ? every : ms, parts = open || r.none ? [] : r.parts || [], row = document.createElement('div');
        row.className = 'an-person' + (open ? ' open' : ''); b.appendChild(row);
        var H = NAME + (r.none ? 20 : list.length * STRIP) + (parts.length ? 15 : 0) + 9, svg = draw(H, row), said = [];
        if (!r.none) list.forEach(function (m, j) { var y = NAME + j * STRIP + 26; svgEl('line', { x1: L, x2: W - END, y1: y, y2: y, class: 'an-grid' }, svg); });
        guides.forEach(function (g) { svgEl('line', { x1: x(0)(g.v), x2: x(0)(g.v), y1: 0, y2: list.length > 1 ? NAME + STRIP : H, class: 'an-guide' }, svg); });
        if (lined) svgEl('line', { x1: X0, x2: X0, y1: 0, y2: H, class: 'an-lv ' + way }, svg);
        svgEl('text', { x: 0, y: 13, class: 'an-row-label an-name clear' }, svg, r.label);
        svgEl('path', { d: open ? 'M' + (W - 10) + ' 7l4 4l4 -4' : 'M' + (W - 7) + ' 5l4 4l-4 4', class: 'an-chev' }, svg);
        if (r.none) svgEl('text', { x: 0, y: NAME + 11, class: 'an-tick clear' }, svg, r.none);
        list.forEach(function (m, j) {
          var q = r.by[m.id], mid = NAME + j * STRIP + 26, px = x(every.indexOf(m));
          if (list.length > 1) svgEl('text', { x: 0, y: mid + 4, class: 'an-tick' }, svg, m.label);      // one number: the buttons already say which
          if (!q) { svgEl('text', { x: W, y: mid + 4, class: 'an-tick', 'text-anchor': 'end' }, svg, '-'); return; }
          KEYS.forEach(function (k) { if (k !== way && at(m, k) != null) svgEl('line', { x1: px(at(m, k)), x2: px(at(m, k)), y1: mid - 11, y2: mid + 11, class: 'an-lv ' + k }, svg); });
          spots(svg, r, m.id, px, mid, r.tiny, function () { return 1; });
          var words = (worded || !o.bar ? '' : o.bar + ' ') + q.value, half = words.length * 3.3, g = gapTo && at(m, gapTo) != null ? q.bar - at(m, gapTo) : null; worded = true;
          svgEl('line', { x1: px(q.bar), x2: px(q.bar), y1: mid - 11, y2: mid + 11, class: 'an-mid' }, svg);
          svgEl('text', { x: Math.max(half, Math.min(W - half, px(q.bar))), y: mid - 14, class: 'an-row-value clear', 'text-anchor': 'middle' }, svg, words);
          if (g != null) svgEl('text', { x: W, y: mid + 4, class: 'an-gap' + (Math.round(g * 100) >= 0 ? ' up' : ''), 'text-anchor': 'end' }, svg, R.fmtGap(g));
          said.push(m.label + ' usually ' + R.fmt(q.bar) + (g == null ? '' : ', ' + R.fmtGap(g) + (gapTo === 'semi' ? ' to the semi-final' : ' to the final')));
        });
        // The gaps on each part, in columns so they can be read down the page.
        if (gapTo) parts.forEach(function (p, i) {
          var g = p[1][gapTo], t = svgEl('text', { x: (W / Math.max(3, parts.length) * i).toFixed(1), y: NAME + list.length * STRIP + 11, class: 'an-part clear' }, svg); if (g == null) { t.remove(); return; }
          svgEl('tspan', { class: 'an-part-k' }, t, p[0] + ' '); svgEl('tspan', { class: Math.round(g * 100) >= 0 ? 'up' : '' }, t, R.fmtGap(g)); said.push(p[0] + ' ' + R.fmtGap(g));
        });
        // The whole row is the button, so a thumb can't miss it. What the drawing shows is said in its label.
        var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'an-person-btn'; btn.setAttribute('data-open', r.id); btn.setAttribute('aria-expanded', open);
        btn.setAttribute('aria-label', r.label + ': ' + (r.none || said.join(', '))); row.appendChild(btn);
        if (open) { var more = document.createElement('div'); more.className = 'an-person-more'; more.innerHTML = r.more; b.appendChild(more); }
      });
    });
  }

  // pts: [{ label, tick, year, begin, strong, home, v: R.trend }] in date order, evenly spaced: a season's events are weeks apart
  // and the years between them would squash them together. show: the lines on, by id. An Australian event laid over the
  // international line is a green diamond on its own, not joined to it.
  // o: { stat, names: { id: name }, ends: { id: short name beside the latest number }, rule: [date, text] of a rule change to mark, guides: [{ k: 'A', v }] set scores drawn straight across }
  function lineChart(host, title, pts, show, m, o) {
    var guides = o.guides || [], b = box(host, title), W = Math.max(280, host.clientWidth), L = 38, RT = 72, TOP = 24, PH = 190, H = TOP + PH + 34, vals = [];
    function at1(p, id) { var q = p.v[id]; return q == null ? null : id === 'all' || id === 'aus' ? R.shown(q, m, o.stat) : q; }
    pts.forEach(function (p) { show.forEach(function (id) { if (p.home && id !== 'all') return; var v = at1(p, id); if (v != null) vals.push(v); }); if (p.home) { var h = at1(p, 'all'); if (h != null) vals.push(h); } });
    if (!vals.length) { b.remove(); return; }
    guides.forEach(function (g) { vals.push(g.v); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = Math.max((hi - lo) * 0.1, 0.05); lo -= pad; hi += pad; if (m.lower) lo = Math.max(0, lo);
    var slot = (W - L - RT) / pts.length, x = function (i) { return L + slot * (i + 0.5); };
    var y = function (v) { return TOP + PH - (v - lo) / (hi - lo) * PH; };
    var svg = svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': title + ', ' + m.name }, b);
    svgEl('text', { x: 0, y: 12, class: 'an-ptitle' }, svg, title);
    var ticks = niceTicks(lo, hi, 4);
    ticks.forEach(function (v) { svgEl('line', { x1: L, x2: W - RT, y1: y(v), y2: y(v), class: 'an-grid' }, svg); svgEl('text', { x: L - 6, y: y(v) + 3, class: 'an-tick', 'text-anchor': 'end' }, svg, ticks.text(v)); });
    guides.forEach(function (g) { svgEl('line', { x1: L, x2: W - RT, y1: y(g.v), y2: y(g.v), class: 'an-guide' }, svg); });
    guideLabels(guides, y, 0).forEach(function (g) { svgEl('text', { x: L + 3, y: g.edge - 3, class: 'an-guide-text' }, svg, g.k); });
    // Years: a line between them and the year under each. Event names where they fit, Worlds first.
    pts.forEach(function (p, i) {
      if (i && pts[i - 1].year !== p.year) svgEl('line', { x1: L + slot * i, x2: L + slot * i, y1: TOP, y2: H - 2, class: 'an-year' }, svg);
      if (i && pts[i - 1].year === p.year) return;
      var n = pts.filter(function (q) { return q.year === p.year; }).length;
      svgEl('text', { x: L + slot * (i + n / 2), y: H - 5, class: 'an-tick strong', 'text-anchor': 'middle' }, svg, slot * n < 24 ? '\u2019' + String(p.year).slice(2) : p.year);
    });
    var taken = [];
    pts.map(function (p, i) { return i; }).sort(function (a, c) { return (pts[c].strong ? 1 : 0) - (pts[a].strong ? 1 : 0) || a - c; }).forEach(function (i) {
      var w = pts[i].tick.length * 5; if (pts.length > 1 && pts.every(function (p) { return p.tick === pts[0].tick; })) return;
      var px = Math.max(w / 2, Math.min(W - w / 2, x(i)));
      if (taken.some(function (k) { return Math.abs(k[0] - px) < (k[1] + w) / 2 + 4; })) return;
      taken.push([px, w]); svgEl('text', { x: px, y: TOP + PH + 13, class: 'an-tick', 'text-anchor': 'middle' }, svg, pts[i].tick);
    });
    // A rule change sits between the last event before it and the first one after.
    var rule = o.rule, first = rule ? pts.map(function (p) { return p.begin >= rule[0]; }).indexOf(true) : -1;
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
        if (p === main[main.length - 1]) ends.push({ y: y(v), v: v, x: x(i), name: o.ends[id] });
      });
    });
    pts.forEach(function (p, i) { var v = p.home ? at1(p, 'all') : null; if (v != null) svgEl('path', { d: 'M' + x(i).toFixed(1) + ' ' + (y(v) - 6.5).toFixed(1) + 'l6.5 6.5l-6.5 6.5l-6.5 -6.5Z', class: 'an-mid-aus' }, svg); });
    // The latest numbers, kept apart so they can be read.
    ends.sort(function (a, c) { return a.y - c.y; }).forEach(function (e, i) { if (i && e.y < ends[i - 1].y + 12) e.y = ends[i - 1].y + 12; svgEl('text', { x: W - RT + 4, y: e.y + 4, class: 'an-value' }, svg, R.fmt(e.v)); svgEl('text', { x: W - RT + 37, y: e.y + 4, class: 'an-tick' }, svg, e.name); });
    var hit = svgEl('rect', { x: 0, y: TOP - 6, width: W, height: PH + 40, class: 'an-hit' }, svg), at = -1;
    function open(e) {
      var r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, best = 0;
      pts.forEach(function (p, i) { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
      if (best === at && b.querySelector('.an-tip')) return; at = best; hideTip();
      var p = pts[best], rowsT = (p.home ? ['all'].concat(show.filter(function (id) { return id === 'fin' || id === 'semi'; })) : show).filter(function (id) { return at1(p, id) != null; });
      svgEl('line', { x1: x(best), x2: x(best), y1: TOP, y2: TOP + PH, class: 'an-cross' }, svg);
      tip(b, '<strong>' + esc(title + ', ' + p.label) + '</strong>' + rowsT.map(function (id) { var q = p.v[id]; return esc(o.names[id]) + ' ' + R.fmt(at1(p, id)) + (q && q.n ? ' <span class="ig-muted">(' + q.n + ')</span>' : ''); }).join('<br>'), x(best), TOP + 40);
    }
    hit.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') open(e); });
    hit.addEventListener('click', open);
    hit.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { at = -1; hideTip(); } });
  }


  /* ---------- copying ---------- */
  // Older browsers: copy from a hidden part of the page (keeps the table).
  function copyOld(html) {
    var d = document.createElement('div'); d.contentEditable = 'true'; d.style.cssText = 'position:fixed;left:-9999px;top:0;background:#fff;color:#000'; d.innerHTML = html; document.body.appendChild(d);
    var sel = getSelection(), rg = document.createRange(); rg.selectNodeContents(d); sel.removeAllRanges(); sel.addRange(rg);
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} sel.removeAllRanges(); d.remove(); return ok;
  }
  // Copies a table for an email (R.emailCopy), or any html with its plain text.
  function copy(c, ok, fail) {
    function old() { if (copyOld(c.html)) ok(); else fail(); }
    if (!navigator.clipboard || !window.ClipboardItem) return old();
    navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([c.html], { type: 'text/html' }), 'text/plain': new Blob([c.text], { type: 'text/plain' }) })]).then(ok, old);
  }
  function copyText(text, ok, fail) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(ok, function () { if (copyOld(esc(text))) ok(); else fail(); });
  }
  // A tick on the button for a moment after it worked.
  function copied(btn, text) {
    var s = btn.querySelector('span'), i = btn.querySelector('i'), was = i.className, label = s && s.textContent;
    i.className = 'fa-solid fa-check'; if (s) s.textContent = text;
    setTimeout(function () { i.className = was; if (s) s.textContent = label; }, 1800);
  }

  window.AnalysisShared = { LEVELS: LEVELS, KEY: KEY, store: store, option: option, select: select, chips: chips, strips: strips, people: people, lineChart: lineChart, hideTip: hideTip, copy: copy, copyText: copyText, copied: copied };
})();
