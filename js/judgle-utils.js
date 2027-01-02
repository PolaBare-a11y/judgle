/* JUDGLE UTILS - small helpers shared by the tools: HTML escaping, a YouTube player, audio/haptic feedback, swipe classifier,
   and the data-on-* action binder that replaces inline onclick / oninput / onchange attributes. */
(function (root) {
  'use strict';

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* Dates and hosts read the same on every page. "2027-03-14" -> "14 Mar 2027"; a year alone stays a year. */
  function dateText(d) {
    if (!d || /^\d{4}$/.test(d)) return d || '';
    var x = new Date(String(d).slice(0, 10) + 'T00:00:00Z');
    return isNaN(x) ? d : x.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  // Who ran an event, as the tools store it: 'Australia' (Gymnastics Australia), a state, or 'Other' (overseas)
  function hostName(h) { return h === 'Australia' ? 'Gymnastics Australia' : h === 'Other' ? 'Overseas' : h || ''; }

  /* A YouTube player that starts by itself: add it to the page when the judge taps play, remove it to stop. */
  function youTubeFrame(videoId, title) {
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(videoId) + '?autoplay=1&rel=0';
    f.title = title;
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    f.allowFullscreen = true;
    return f;
  }

  /* Scrolls something to just below the header, which stays at the top of the screen and would cover it. */
  function scrollBelowHeader(el) {
    var head = document.querySelector('.jg-header');
    window.scrollTo({ top: window.pageYOffset + el.getBoundingClientRect().top - (head ? head.offsetHeight : 0) - 8, behavior: 'smooth' });
  }

  /* ---- Audio + haptic feedback ---- */
  var audioCtx = null;
  function beep(freq, start, dur) {
    if (!audioCtx) return;
    var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(start); osc.stop(start + dur);
  }
  function haptic(type) {
    if (!('vibrate' in navigator)) return;
    try { navigator.vibrate(type === 'landing' ? [45, 50, 45] : type === 'complete' ? [35, 45, 70] : type === 'transition' ? 15 : 25); } catch (e) {}
  }
  /* type: tap | transition | landing | complete.  opts.step/opts.steps raise the 'tap' pitch per skill. */
  function trigger(type, opts) {
    haptic(type);
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var now = audioCtx.currentTime;
      if (type === 'landing') { beep(880, now, 0.04); beep(1100, now + 0.07, 0.06); }
      else if (type === 'complete') { beep(660, now, 0.04); beep(880, now + 0.06, 0.08); }
      else if (type === 'transition') { beep(520, now, 0.04); }
      else if (opts && typeof opts.step === 'number' && opts.steps > 0) {
        var step = Math.min(Math.max(opts.step, 0), opts.steps - 1);
        beep(440 + step * (400 / Math.max(1, opts.steps - 1)), now, 0.035);
      } else { beep(520, now, 0.035); }
    } catch (e) {}
  }

  /* ---- Swipe classifier: points [{x,y}] -> tap | circle | up | down | left | right ---- */
  function classifySwipe(points) {
    if (!points || !points.length) return null;
    var s = points[0], e = points[points.length - 1], path = 0;
    var minX = s.x, maxX = s.x, minY = s.y, maxY = s.y;
    for (var i = 1; i < points.length; i++) {
      var dx = points[i].x - points[i - 1].x, dy = points[i].y - points[i - 1].y;
      path += Math.sqrt(dx * dx + dy * dy);
      minX = Math.min(minX, points[i].x); maxX = Math.max(maxX, points[i].x);
      minY = Math.min(minY, points[i].y); maxY = Math.max(maxY, points[i].y);
    }
    var nx = e.x - s.x, ny = e.y - s.y, net = Math.sqrt(nx * nx + ny * ny);
    if (path < 30) return 'tap';
    if (path > 90 && net < 70 && (maxX - minX) > 30 && (maxY - minY) > 30) return 'circle';
    if (Math.abs(ny) >= Math.abs(nx)) return ny < 0 ? 'up' : 'down';
    return nx > 0 ? 'right' : 'left';
  }

  /* ---- Actions: data-on-click / data-on-input / data-on-change / data-on-keydown ----
     Markup names a global function and its arguments as a JSON array instead of inline JS:
       <button data-on-click='["selectDiscipline", "TRP", "$el"]'>          selectDiscipline('TRP', button)
       <input  data-on-input='["updateSkillDD", 3, "$value"]'>              updateSkillDD(3, input.value)
     Placeholders: "$el" the element, "$event" the event, "$value" el.value, "$checked" el.checked.
     ["@click", "fileInputId"] clicks another element (for hidden file inputs).
     One listener per event type on the document (capture phase, so it runs even inside panels that stop
     propagation), handling the nearest element with the attribute. */
  var ACTION_EVENTS = ['click', 'input', 'change', 'keydown'];
  function runAction(type, e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-on-' + type + ']') : null;
    if (!el) return;
    var spec;
    try { spec = JSON.parse(el.getAttribute('data-on-' + type)); } catch (err) { console.error('Bad data-on-' + type, el, err); return; }
    if (!Array.isArray(spec) || !spec.length) return;
    var args = spec.slice(1).map(function (a) {
      if (a === '$el') return el;
      if (a === '$event') return e;
      if (a === '$value') return el.value;
      if (a === '$checked') return el.checked;
      return a;
    });
    if (spec[0] === '@click') { var t = document.getElementById(args[0]); if (t) t.click(); return; }
    var fn = root[spec[0]];
    if (typeof fn !== 'function') { console.error('data-on-' + type + ': no global function ' + spec[0]); return; }
    fn.apply(el, args);
  }
  if (!root.__judgleActionsBound) {
    root.__judgleActionsBound = true;
    ACTION_EVENTS.forEach(function (type) {
      document.addEventListener(type, function (e) { runAction(type, e); }, true);
    });
  }

  root.JudgleUtils = { escapeHtml: escapeHtml, youTubeFrame: youTubeFrame, dateText: dateText, hostName: hostName, scrollBelowHeader: scrollBelowHeader };
  root.JudgleFeedback = { trigger: trigger };
  root.JudgleGestures = { classifySwipe: classifySwipe };
})(window);
