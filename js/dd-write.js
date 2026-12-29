/* ==========================================================================
   DIFFICULTY TRAINER: WRITE IT (dd.html, phones and tablets)
   The routine plays on top and the judge writes the DD codes below it, eyes on the athlete. They go into the page's answer boxes and are
   marked like typed ones. The pad, writing and teaching: js/dd-ink.js. Reading: js/dd-live-rules.js. js/dd.js runs the page.

   Two things are kept apart: how well Judgle read the ink, and whether the judge wrote the right code. So a code that isn't the
   answer is either Misread (the judge wrote the answer) or My mistake (Judgle read it right). Both teach Judgle the judge's writing.
   ========================================================================== */
(function (root) {
  'use strict';
  var L = root.DDLive, P = root.DDPadRules, S = root.JudgleStorage, K = S.KEYS, esc = root.JudgleUtils.escapeHtml;
  var $ = function (id) { return document.getElementById(id); };
  // Every skill written: finish at once (owner, Dec 2026). Otherwise wait for the last one to land, and then:
  var END_MS = 1500;                // the last skill is written, but an earlier one was missed: this long after the finger lifts
  var END_WAIT_MS = 2500;           // it isn't written yet
  var KEEP = 20;                    // routines kept on this device, with their ink
  var THUMB = [76, 44];

  /* host: { state: { round, scored }, viewer(), rows(), check(), next(), speed() } from js/dd.js */
  root.DDWrite = function (host) {
    var prefs = S.getJSON(K.ddPadPrefs, null) || {}, timer = null, lesson = null;
    var run = null;       // while writing: { pass, passes: [entries of each pass], w: DDInk.writer, end: when its last skill lands, mid: when it is half-way, landed: ms }
    var res = null;       // written and marked: { rows: [entry or null for each skill], extra: [entries that match no skill], lag, id, reader }
    function fmt(tenths) { return (tenths / 10).toFixed(1); }
    function tries() { var v = S.getJSON(K.ddPadTries, []); return Array.isArray(v) ? v : []; }
    function disc() { return host.state.round.disc; }
    function passes() { return host.state.round.passes; }

    var pad = root.DDInk.pad($('writeCanvas'), $('writePad'), {
      ready: function () { return !!(lesson || run); },
      dots: function () { return !lesson && disc() === 'TUM'; },
      clock: function () { return run ? host.viewer().time : 0; },
      stroke: function (s) { (lesson || run.w).stroke(s); }
    });

    /* ---------- Writing ---------- */
    function open(withVideo) {
      document.body.classList.add('dd-writing'); $('writeLive').classList.remove('hidden');
      $('writePrompt').classList.toggle('hidden', withVideo); $('writeStop').classList.toggle('hidden', !withVideo);
      if (withVideo) { $('writeTop').appendChild($('viewerMount')); host.viewer().resize(); }
      pad.fresh(); setTimeout(pad.size, 50);
      clearInterval(timer); timer = setInterval(tick, 30);
    }
    function close() {
      clearInterval(timer); timer = null; lesson = null;
      document.body.classList.remove('dd-writing'); $('writeLive').classList.add('hidden');
      if ($('viewerMount').parentNode === $('writeTop')) { $('viewerStage').insertBefore($('viewerMount'), $('viewerStage').firstChild); host.viewer().resize(); }
    }
    function start() {
      host.restore();
      run = { pass: -1, passes: [], reader: root.DDInk.known() };
      open(true); nextPass(); host.viewer().playAll();
    }
    function nextPass() {
      run.pass++;
      var before = passes().slice(0, run.pass).reduce(function (a, p) { return a + p.length; }, 0), n = passes()[run.pass].length;
      var sk = host.viewer().skills[before + n - 1];
      run.end = sk.end; run.mid = (sk.start + sk.end) / 2; run.landed = 0;
      run.w = root.DDInk.writer(pad, { disc: disc(), reader: run.reader, pause: Number(prefs.pause || 400), changed: status });
      pad.show([]); $('writeCount').textContent = passes().length > 1 ? 'Pass ' + (run.pass + 1) : '';
    }
    function status(entries) {
      var all = run.passes.concat([entries]).reduce(function (a, p) { return a.concat(p); }, []), t = L.totals(disc(), all, host.state.round.athlete), r = t.rows[all.length - 1];
      $('writeCount').textContent = !r ? '' : entries.length + '   ' + (r.own === null ? '?' : r.full) + (r.repeatOf >= 0 ? '   repeat' : '') + '   DD ' + fmt(t.total);
    }
    function tick() {
      if (lesson) { lesson.tick(); return; }
      if (!run) return;
      var v = host.viewer(), w = run.w;
      if (run.between && !host.playing()) {                                                    // the video stops between two passes: carry on
        run.between = v.time < v.breaks[run.pass - 1] - 0.01; v.play();
      }
      w.tick();
      var last = w.entries[w.entries.length - 1], settled = w.settled();
      // written once the last skill was well under way, so a skill split in two by a pause can't end the routine a skill early
      if (settled && w.entries.length >= passes()[run.pass].length && at(last) > run.mid && w.quiet() >= Number(prefs.pause || 400)) { endPass(false); return; }
      if (v.time < run.end) return;
      run.landed = run.landed || performance.now();
      if (pad.busy()) return;
      var done = settled && at(last) > run.end - 0.5;
      if (performance.now() - Math.max(run.landed, pad.lifted) > (done ? END_MS : END_WAIT_MS)) endPass(false);
    }
    function at(e) { return e && e.strokes && e.strokes.length ? e.strokes[e.strokes.length - 1].at : 0; }
    function endPass(stop) {
      run.w.flush(); run.passes.push(run.w.entries);
      if (!stop && run.pass < passes().length - 1) { nextPass(); run.between = true; return; }
      var got = run.passes, reader = run.reader; run = null;
      host.viewer().pause(); close();
      if (!got.some(function (p) { return p.length; })) return;
      line(got, reader);
    }

    /* ---------- Marking ---------- */
    // Puts what was written beside the skills, by the code and by when it was written, so a missed skill doesn't make the rest wrong
    // reader: the one used while writing, which remembers every stroke, so nothing is worked out twice
    function line(got, reader) {
      var sk = host.viewer().skills, n = 0, late = [], right = [];
      res = { rows: [], extra: [], id: Date.now(), reader: reader };
      passes().forEach(function (els, p) {
        var e = got[p] || [], base = n;
        P.lineUp(e, els, function (i, j) { return at(e[i]) - sk[base + j].end; }, function (i, j) { return L.fits(disc(), els[j], e[i]); }).forEach(function (r) {
          if (r.want < 0) { res.extra.push(e[r.got]); return; }
          res.rows[base + r.want] = r.got < 0 ? null : e[r.got];
          if (r.got >= 0) late.push(Math.max(0, at(e[r.got]) - sk[base + r.want].end) / host.speed());
          if (r.ok) right.push(e[r.got]);
        });
        n += els.length;
      });
      res.lag = late.length ? late.reduce(function (a, b) { return a + b; }, 0) / late.length : null;
      mark();
      later(function (d) { root.DDInk.learn(right.reduce(function (a, e) { return a.concat(L.marksOf(reader, e.strokes, d, e.code, true)); }, [])); });
      window.scrollTo({ top: window.pageYOffset + $('writeScore').getBoundingClientRect().top - 90 });
    }
    function later(fn) { var d = disc(); setTimeout(function () { fn(d); }, 60); }                          // learning waits until the screen has changed
    function els() { return passes().reduce(function (a, p) { return a.concat(p); }, []); }
    function ok(i) { return !!res.rows[i] && L.fits(disc(), els()[i], res.rows[i]); }
    function mark() {
      var list = res.rows.filter(Boolean), t = L.totals(disc(), list, host.state.round.athlete), boxes = $('skills').querySelectorAll('.dd-code'), k = 0;
      res.rows.forEach(function (e, i) {
        var r = e ? t.rows[k++] : null;
        boxes[i].value = !e ? '' : ok(i) ? plain(host.rows()[i].code) : r.own === null ? e.code : r.full;
        if (e) e.shown = boxes[i].value;
      });
      res.total = t.total; res.missing = t.missing + res.rows.length - list.length;
      $('skills').classList.add('dd-written');
      host.check();
      var all = list.concat(res.extra).filter(function (e) { return e.strokes; }), kept = all.filter(function (e) { return e.first && e.code === e.first; }).length, right = res.rows.filter(function (e, i) { return ok(i); }).length;
      res.read = kept; res.written = all.length; res.right = right;
      $('writeScore').innerHTML = chip(right + ' of ' + res.rows.length, 'DD codes right') + chip(kept + ' of ' + all.length, 'read as you wrote them') +
        (res.lag !== null ? chip(res.lag.toFixed(1) + ' s', 'behind, on average') : '') +
        chip(fmt(t.total), 'your DD' + (res.missing ? ', ' + res.missing + ' missing' : ''));
      $('writeScore').classList.remove('hidden');
      keep();
    }
    function chip(big, small) { return '<div class="dw-chip"><b>' + big + '</b>' + small + '</div>'; }
    function act(name, i, label) { return '<button type="button" class="dd-btn dd-btn-ghost dw-act" data-write="' + name + '" data-i="' + i + '">' + label + '</button>'; }
    function plain(code) { return String(code).replace(/ \(.*$/, ''); }                                     // without (seat) or (feet)
    // A code the way the judge writes it: 001<, not 12001<. A code with no shape (42) stays whole.
    function brief(code) { var s = L.asWritten(code); return /\d$/.test(s) ? plain(code) : s; }
    // Under each skill: the ink, and what to say about a code that isn't the answer
    function note(i) {
      var e = res.rows[i], want = host.rows()[i].code; if (!e) return '<span class="dd-note">Not written</span>';
      var html = e.strokes ? '<canvas class="dw-ink" data-ink="' + i + '" role="img" aria-label="Your writing"></canvas>' : '';
      if (ok(i)) return html + (e.code !== e.first && e.strokes ? '<span class="dd-note">Judgle first read ' + (esc(e.first) || 'nothing') + '</span>' : '');
      if (e.mine) return html + '<span class="dw-mine">Your mistake: you wrote ' + esc(brief(e.code)) + '</span>' + act('undo', i, 'Undo');
      return html + act('misread', i, 'Misread: I wrote ' + esc(brief(want))) + (e.code && e.strokes ? act('mine', i, 'My mistake: I wrote ' + esc(brief(e.code))) : '');
    }
    function teachFrom(e) {
      var code = e.typed ? L.asWritten(e.code) : e.code, reader = res.reader;
      if (e.strokes) later(function (d) { root.DDInk.learn(L.marksOf(reader, e.strokes, d, code).map(function (m) { m.told = true; return m; })); });
    }
    $('skills').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-write]'); if (!b || !res) return;
      var i = +b.getAttribute('data-i'), e = res.rows[i], act = b.getAttribute('data-write');
      if (act === 'misread') { e.code = plain(host.rows()[i].code); e.typed = true; e.mine = false; teachFrom(e); }
      if (act === 'mine') { e.mine = true; teachFrom(e); }
      if (act === 'undo') { e.mine = e.typed = false; e.code = e.first; }
      mark();
    });
    // Typing over a code says what was really written. If that isn't the answer, the mistake was the judge's.
    $('skills').addEventListener('change', function (ev) {
      if (!res || !ev.target.classList.contains('dd-code')) return;
      var i = +ev.target.closest('.dd-skill').getAttribute('data-i'), v = ev.target.value.trim(), e = res.rows[i];
      if (!v || e && v === e.shown) return;
      if (!e) e = res.rows[i] = { first: '' };
      e.code = v; e.typed = true; e.mine = true; teachFrom(e);
      mark();
    });
    function extra() {
      if (!res.extra.length) return '';
      return '<div class="dd-note">Also written, but not in the routine: ' + res.extra.map(function (e) { return esc(e.code) || 'something Judgle couldn\'t read'; }).join(', ') + '</div>';
    }
    function drawn() { $('skills').querySelectorAll('[data-ink]').forEach(function (c) { root.DDInk.thumb(c, res.rows[+c.getAttribute('data-ink')].strokes, THUMB[0], THUMB[1]); }); }

    /* ---------- Handwriting: teaching, how it's going, the file to send ---------- */
    function keep() {
      var t = { id: res.id, disc: disc(), speed: host.speed(), pause: Number(prefs.pause || 400), read: res.read, written: res.written, right: res.right, lag: res.lag, answer: host.rows().map(function (r) { return r.code; }),
        entries: res.rows.filter(Boolean).concat(res.extra).map(function (e) { return { code: e.code, first: e.first, sure: !!e.sure, mine: !!e.mine, typed: !!e.typed, strokes: e.strokes || [] }; }) };
      var all = tries().filter(function (x) { return x.id !== t.id; }).concat([t]).slice(-KEEP);
      if (!S.setJSON(K.ddPadTries, all)) S.setJSON(K.ddPadTries, all.slice(-5));             // the device's storage is full: keep fewer
      about();
    }
    function about() {
      var all = tries(), read = 0, n = 0, taught = root.DDInk.taught();
      all.forEach(function (t) { if (t.written) { read += t.read; n += t.written; } });
      $('writeAbout').textContent = (taught ? 'Judgle knows your marks.' : 'Judgle reads you best once it knows your writing. It takes about a minute.') +
        (n ? ' So far: ' + Math.round(100 * read / n) + '% of your skills read as you wrote them.' : '');
      $('writeTeach').textContent = taught ? 'Teach my marks again' : 'Teach my marks';
      $('writeForget').classList.toggle('hidden', !taught && !S.getJSON(K.ddLearnt, null)); $('writeSave').classList.toggle('hidden', !all.length);
    }
    $('writePause').value = prefs.pause || '400';
    $('writePause').addEventListener('change', function () { prefs.pause = this.value; S.setJSON(K.ddPadPrefs, prefs); });
    $('writeTeach').addEventListener('click', function () {
      host.viewer() && host.viewer().pause(); open(false);
      lesson = root.DDInk.lesson(pad, { disc: disc(), ask: function (text, n) { $('writeAsk').textContent = text; $('writeAskNote').textContent = n; }, done: function () { close(); about(); } });
    });
    $('writeCancel').addEventListener('click', function () { close(); about(); });
    $('writeForget').addEventListener('click', function () { if (confirm('Forget the marks you taught Judgle, and what it has learned from your writing?')) { root.DDInk.forget(); S.remove(K.ddPadTries); about(); } });
    $('writeSave').addEventListener('click', function () {
      var a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify({ dd_pad: 2, marks: S.getJSON(K.ddPadMarks, []), tries: tries() })], { type: 'application/json' }));
      a.href = url; a.download = 'judgle-writing.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    });
    $('btnWrite').addEventListener('click', start);
    $('writeStop').addEventListener('click', function () { if (run) endPass(true); });
    about(); root.DDInk.warmUp();

    return {
      // a new routine: nothing written yet. Level 1-3 tumbling is skill names, and the progression is for watching.
      fresh: function () {
        res = null; $('writeScore').classList.add('hidden'); $('skills').classList.remove('dd-written');
        var r = host.state.round; $('writeBox').classList.toggle('hidden', !host.viewer() || !!r.progression || !!r.level && r.disc === 'TUM');
      },
      written: function () { return !!res; }, ok: ok, note: note, extra: extra, drawn: drawn, start: start
    };
  };
})(window);
