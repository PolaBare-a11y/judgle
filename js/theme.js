/* Judgle Suite shared theme switcher. Load in <head>, before the stylesheets. */
(function () {
  var KEY = 'judgle_theme';
  var ORDER = ['dark', 'light', 'mono'];
  var LABELS = { dark: 'Dark', light: 'Light', mono: 'Mono' };
  // Inline icons (not Font Awesome) because every page has this button and not every page loads Font Awesome.
  var SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var ICONS = {
    dark: SVG + '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    light: SVG + '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    mono: SVG + '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>'
  };
  var root = document.documentElement;

  function get() {
    try { var v = localStorage.getItem(KEY); if (ORDER.indexOf(v) > -1) return v; } catch (e) {}
    return 'dark';
  }
  function syncButtons() {
    var t = get();
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.innerHTML = ICONS[t];
      b.classList.add('jg-icon-only');
      b.title = 'Theme: ' + LABELS[t] + ' (tap to change)';
      b.setAttribute('aria-label', 'Theme: ' + LABELS[t] + '. Tap to change');
    });
  }
  function set(t, persist) {
    if (ORDER.indexOf(t) < 0) t = 'dark';
    root.setAttribute('data-theme', t);
    if (persist !== false) { try { localStorage.setItem(KEY, t); } catch (e) {} }
    syncButtons();
    document.dispatchEvent(new CustomEvent('judgle-themechange', { detail: t }));
  }
  function cycle() { set(ORDER[(ORDER.indexOf(get()) + 1) % ORDER.length]); }

  root.setAttribute('data-theme', get());
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) { b.addEventListener('click', cycle); });
    syncButtons();
  });

  /* ---- Shared shell: home button + footer ---- */
  var HOME_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h5v-6h4v6h5V10"/></svg>';
  function buildShell() {
    var body = document.body;
    var onIndex = /(^|\/)(index\.html)?$/.test(location.pathname) || body.hasAttribute('data-no-home');
    if (!onIndex && !document.querySelector('.jg-home')) {
      var a = document.createElement('a');
      a.className = 'jg-home'; a.href = 'index.html'; a.title = 'Home';
      a.setAttribute('aria-label', 'Back to Judgle home');
      a.innerHTML = HOME_SVG;
      body.appendChild(a);
    }
    if (!document.querySelector('.jg-footer')) {
      var f = document.createElement('footer'); f.className = 'jg-footer';
      var credit = document.createElement('div');
      credit.appendChild(document.createTextNode('Vibe Coded/Created by '));
      var st = document.createElement('strong'); st.textContent = 'Jed \uD83C\uDDE6\uD83C\uDDFA';
      credit.appendChild(st); f.appendChild(credit);
      var meta = document.querySelector('meta[name="jg-footer"]');
      var note = meta && meta.getAttribute('content');
      if (note) { var n = document.createElement('div'); n.className = 'jg-footer-note'; n.textContent = note; f.appendChild(n); }
      var M = window.JUDGLE_META;
      if (M) {
        var r = document.createElement('div'); r.className = 'jg-footer-note';
        r.textContent = 'Rules: ' + M.rules + ' + ' + M.newsletters + '. Checked ' + M.checked + '.';
        f.appendChild(r);
      }
      var links = document.createElement('div'); links.className = 'jg-footer-links';
      var lk = function (text, href) { var a = document.createElement('a'); a.textContent = text; a.href = href; return a; };
      links.appendChild(lk('About and credits', 'about.html'));
      var fb = M && (M.feedback || M.issues);
      if (fb) { links.appendChild(document.createTextNode(' \u00B7 ')); var ra = lk(M.feedback ? 'Send feedback' : 'Report a problem', fb); ra.target = '_blank'; ra.rel = 'noopener'; links.appendChild(ra); }
      f.appendChild(links);
      (document.querySelector('[data-jg-footer-mount]') || body).appendChild(f);
    }
  }
  document.addEventListener('DOMContentLoaded', buildShell);
  window.JudgleTheme = { get: get, set: set, cycle: cycle, order: ORDER };
})();
