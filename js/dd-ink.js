/* ==========================================================================
   DD INK - a canvas to write DD codes on, and small pictures of what was written. Used by js/rtinput-dd.js.
   DDInk.pad(canvas, box, { ready(), stroke(s), dots() }): stroke is called with { pts: [[x, y], ...], t0, t1 } (ms) each time
   the finger lifts. ready: is writing allowed now? dots: count a quick tap as a dot (tumbling codes use them).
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
  root.DDInk = { pad: pad, thumb: thumb };
})(window);
