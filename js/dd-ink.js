/* ==========================================================================
   DD INK - writing DD codes by hand, shared by the Electronic Judging Interface (js/rtinput-dd.js) and the Difficulty Trainer
   (js/dd-write.js): the pad, turning strokes into codes as they are written, teaching a judge's marks, and pictures of the ink.
   Reading the ink itself is in js/dd-live-rules.js.

   DDInk.pad(canvas, box, { ready(), stroke(s), dots() }): stroke is called with { pts: [[x, y], ...], t0, t1 } (ms) each time
   the finger lifts, and it also carries s.at from on.clock(), if given. ready: is writing allowed now? dots: count a quick tap as a dot (tumbling codes use them).
   ========================================================================== */
(function (root) {
  'use strict';
  var WIDTH = 6;
  function colour() { return getComputedStyle(document.documentElement).getPropertyValue('--text-main').trim() || '#fff'; }
  function draw(c, strokes, width, ink) {
    c.strokeStyle = ink; c.lineWidth = width; c.lineCap = c.lineJoin = 'round';
    strokes.forEach(function (s) {
      c.beginPath(); s.pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); });
      if (s.pts.length === 1) c.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]);
      c.stroke();
    });
  }

  function pad(canvas, box, on) {
    var ctx = canvas.getContext('2d'), ink = '#fff', down = null, pen = false, shown = [], self;
    function size() {
      var b = box.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; if (!b.width) return;
      canvas.width = Math.round(b.width * dpr); canvas.height = Math.round(b.height * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ink = colour(); redraw();
    }
    function redraw() { ctx.clearRect(0, 0, canvas.width, canvas.height); draw(ctx, shown.concat(down ? [down] : []), WIDTH, ink); }
    function at(e) { var b = canvas.getBoundingClientRect(); return [Math.round(e.clientX - b.left), Math.round(e.clientY - b.top)]; }
    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (!on.ready()) return;
      if (e.pointerType === 'pen' && !pen) { pen = true; down = null; }        // a pen is in use: from here on touches are the hand resting
      if (down || pen && e.pointerType === 'touch') return;                     // one finger writes; a second touch is a palm
      try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
      down = { id: e.pointerId, pts: [at(e)], t0: Math.round(performance.now()) };
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!down || down.id !== e.pointerId) return;
      e.preventDefault();
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (evs.length ? evs : [e]).forEach(function (v) {
        var p = at(v), q = down.pts[down.pts.length - 1];
        if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) >= 2) down.pts.push(p);
      });
      redraw();
    });
    function up(e) {
      if (!down || down.id !== e.pointerId) return;
      var s = { pts: down.pts, t0: down.t0, t1: Math.round(performance.now()) };
      if (on.clock) s.at = on.clock();
      down = null; self.lifted = performance.now();
      if (root.DDPadRules.isMark(s) || on.dots() && root.DDLive.isDot(s)) { shown.push(s); on.stroke(s); }
      redraw();
    }
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('resize', size);
    if (window.ResizeObserver) new ResizeObserver(size).observe(box);
    self = {
      lifted: 0,                                                                // when the finger last lifted
      size: size, busy: function () { return !!down; }, fresh: function () { pen = false; down = null; shown = []; redraw(); },
      show: function (strokes) { shown = strokes.slice(); redraw(); }           // the ink left on the pad
    };
    return self;
  }

  // A small picture: marks written on top of each other are spread out, one stroke after another, so they can be read back
  function thumb(c, strokes, w, h) {
    var dpr = window.devicePixelRatio || 1, g = c.getContext('2d'), x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, at = 0;
    c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr);
    if (!strokes || !strokes.length) return;
    var laid = strokes.map(function (s) {
      var xs = s.pts.map(function (p) { return p[0]; }), lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs), dx = at - lo; at += hi - lo + 22;
      return { pts: s.pts.map(function (p) { return [p[0] + dx, p[1]]; }) };
    });
    laid.forEach(function (s) { s.pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); });
    var k = Math.min((w - 12) / Math.max(1, x1 - x0), (h - 12) / Math.max(1, y1 - y0), 1);
    g.translate((w - (x1 - x0) * k) / 2, (h - (y1 - y0) * k) / 2); g.scale(k, k); g.translate(-x0, -y0);
    draw(g, laid, 2.2 / k, colour());
  }
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }      // no sounds: other judges are working
  function list(key) { var v = root.JudgleStorage.getJSON(key, []); return Array.isArray(v) ? v : []; }

  // Learns from one routine written on the old DD Pad, newest first, once only: it is slow (a few tenths of a second each). -> any left?
  var studied = {};
  function study() {
    var K = root.JudgleStorage.KEYS, all = list(K.ddPadTries), todo = all.filter(function (t) { return !t.disc && !t.studied && !studied[t.id]; }), t = todo.pop();
    if (!t) return false;
    // the newest marks come first, and only a few of each are kept
    root.JudgleStorage.setJSON(K.ddLearnt, root.DDLive.keepMarks(root.DDPadRules.learn([t], list(K.ddPadMarks)), list(K.ddLearnt)));
    t.studied = studied[t.id] = true; root.JudgleStorage.setJSON(K.ddPadTries, all);
    return todo.length > 0;
  }
  // Called when the page opens, so nobody waits for it later
  function warmUp() { setTimeout(function () { if (study()) warmUp(); }, 400); }
  // The judge's writing, as known on this device: marks they taught, and marks learned since
  function known() {
    while (study()) { /* the page was too quick for warmUp */ }
    return root.DDLive.reader(list(root.JudgleStorage.KEYS.ddPadMarks).concat(list(root.JudgleStorage.KEYS.ddLearnt)));
  }
  function learn(marks) { if (marks.length) root.JudgleStorage.setJSON(root.JudgleStorage.KEYS.ddLearnt, root.DDLive.keepMarks(list(root.JudgleStorage.KEYS.ddLearnt), marks)); }

  /* ---------- Writing a routine or pass ----------
     writer(pad, { disc: 'TRA' | 'DMT' | 'TUM', reader, pause (ms), entries (to carry on from), changed(entries) }).
     The page sends it each stroke, and calls tick() often. An entry: { code, first, sure, strokes }.
     Trampoline and double mini: a pause ends each skill and always moves on; what can't be read is left blank, with its ink.
     Tumbling: no pauses between elements, so the whole pass is read again each time the finger rests. */
  var REST_MS = 200;
  function writer(pad, o) {
    var L = root.DDLive, P = root.DDPadRules, tum = o.disc === 'TUM', open = [], reading = null, self;
    var ink = tum ? (o.entries || []).reduce(function (a, e) { return a.concat(e.strokes || []); }, []) : [], read = ink.length ? 0 : -1, left = 0;
    function endSkill() {
      var e = L.entry(reading, open);
      self.entries = L.rejoin(o.reader, o.disc, self.entries.concat([e]));
      buzz(e.sure ? 30 : [40, 70, 40]);
      open = []; reading = null; pad.show([]); o.changed(self.entries);
    }
    function readPass() {
      var r = o.reader.pass(ink), before = self.entries.length;
      read = ink.length; left = r.open.length;
      self.entries = r.elements.map(function (x) { return { code: x.code, first: x.code, sure: x.sure, strokes: x.strokes }; });
      if (self.entries.length > before) buzz(30);
      pad.show(r.open); o.changed(self.entries);
    }
    self = {
      entries: o.entries || [],
      stroke: function (s) {
        if (tum) { ink.push(s); return; }
        open.push(s); reading = o.reader.skill(open, o.disc, L.landed(o.disc, self.entries));
      },
      quiet: function () { return pad.busy() ? 0 : performance.now() - pad.lifted; },
      tick: function () {
        if (pad.busy()) return;
        if (tum) { if (read !== ink.length && ink.length && self.quiet() > REST_MS) readPass(); }
        else if (open.length && P.finished(reading, self.quiet(), o.pause)) endSkill();
      },
      // Nothing half-written, and the last thing written could end a routine (a tumbling pass ends with a somersault)
      settled: function () {
        var last = self.entries[self.entries.length - 1];
        return !pad.busy() && !!last && (tum ? read === ink.length && !left && !/^[(f^]$/.test(last.code) : !open.length);
      },
      // Whatever is on the pad counts. The end of a pass that made no whole element is kept as a blank, with its ink.
      flush: function () {
        if (!tum) { if (open.length) endSkill(); return; }
        if (read !== ink.length && ink.length) readPass();
        if (!left) return;
        var rest = ink.slice(self.entries.reduce(function (a, e) { return a + e.strokes.length; }, 0)); left = 0;
        if (rest.length) { self.entries = self.entries.concat([{ code: '', first: '', sure: false, strokes: rest }]); o.changed(self.entries); }
      },
      // -> 'mark': the marks being written were cleared, 'skill': the last skill was taken back, '': nothing to undo
      undo: function () {
        var last = self.entries[self.entries.length - 1];
        if (tum) {
          var n = left || (last ? last.strokes.length : 0); if (!n) return '';
          ink = ink.slice(0, ink.length - n); readPass(); return left || !last ? 'mark' : 'skill';
        }
        if (open.length) { open = []; reading = null; pad.show([]); return 'mark'; }
        if (!last) return '';
        self.entries = self.entries.slice(0, -1); pad.lifted = performance.now(); o.changed(self.entries); return 'skill';
      }
    };
    return self;
  }

  /* ---------- Teaching ----------
     lesson(pad, { disc, ask(text, note), done() }): asks for each mark twice, then saves them. The page sends it each stroke, and calls tick(). */
  var TEACH_EACH = 2, TEACH_MS = 700;
  var SAY = { '-': 'a dash (no twist)', 'o': 'tuck (your circle)', '<': 'pike (however you write it)', '/': 'straight (your stroke)', '(': 'round-off (', f: 'flic-flac f', '^': 'whipback ^' };
  function lesson(pad, o) {
    var marks = root.DDLive.TEACH[o.disc], step = 0, strokes = [], samples = [];
    function name() { return marks[Math.floor(step / TEACH_EACH)]; }
    function ask(note) { o.ask('Write: ' + (SAY[name()] || name()), note || (step % TEACH_EACH + 1) + ' of ' + TEACH_EACH + '. Mark ' + (Math.floor(step / TEACH_EACH) + 1) + ' of ' + marks.length); }
    ask();
    return {
      stroke: function (s) { strokes.push(s); },
      tick: function () {
        if (!strokes.length || pad.busy() || performance.now() - pad.lifted < TEACH_MS) return;
        var s = strokes; strokes = []; pad.show([]);
        if (s.length > 2) { buzz([40, 70, 40]); ask('One mark at a time, in one or two strokes. Try again.'); return; }
        samples.push({ name: name(), strokes: s.map(function (x) { return x.pts; }) });
        step++; buzz(30);
        if (step < marks.length * TEACH_EACH) { ask(); return; }
        // marks this lesson didn't cover (tumbling has three more) are kept
        var K = root.JudgleStorage.KEYS;
        root.JudgleStorage.setJSON(K.ddPadMarks, samples.concat(list(K.ddPadMarks).filter(function (m) { return marks.indexOf(m.name) < 0; })));
        o.done();
      }
    };
  }
  function taught() { return list(root.JudgleStorage.KEYS.ddPadMarks).length > 0; }
  function forget() { var K = root.JudgleStorage.KEYS; root.JudgleStorage.remove(K.ddPadMarks); root.JudgleStorage.remove(K.ddLearnt); }

  root.DDInk = { pad: pad, thumb: thumb, writer: writer, lesson: lesson, known: known, warmUp: warmUp, learn: learn, taught: taught, forget: forget };
})(window);
