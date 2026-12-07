/* ==========================================================================
   RESOURCES (resources.html)
   Lists the guides, PDFs and example videos in data/resources.js, with topic filters and a "watched" tick
   per resource (saved on this device under JudgleStorage.KEYS.watchedResources, shared with the old quiz
   library so earlier ticks carry over).
   Links: resources.html?tag=Execution opens with that topic picked.
   ========================================================================== */
(function () {
  'use strict';
  var S = window.JudgleStorage;
  var DATA = (typeof resourceData !== 'undefined' && Array.isArray(resourceData)) ? resourceData : [];
  var HIDE_KEY = 'judgle_resources_hide_watched';
  var TYPE_LABEL = { video: 'Video', pdf: 'PDF', link: 'Link' };

  var $ = function (id) { return document.getElementById(id); };
  var state = { tag: '', hideWatched: !!S.getJSON(HIDE_KEY, false) };

  function watched() { return S.getJSON(S.KEYS.watchedResources, null) || {}; }
  function setWatched(id, on) {
    var w = watched();
    if (on) w[id] = true; else delete w[id];
    S.setJSON(S.KEYS.watchedResources, w);
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ---------- topic chips ---------- */
  function allTags() {
    var seen = [];
    DATA.forEach(function (r) { (r.tags || []).forEach(function (t) { if (seen.indexOf(t) < 0) seen.push(t); }); });
    return seen.sort();
  }
  function renderChips() {
    var box = $('tagChips'); box.textContent = '';
    [''].concat(allTags()).forEach(function (t) {
      var b = el('button', 'rs-chip' + (state.tag === t ? ' on' : ''), t || 'All');
      b.type = 'button';
      b.setAttribute('aria-pressed', state.tag === t ? 'true' : 'false');
      b.addEventListener('click', function () { state.tag = t; syncUrl(); renderChips(); renderGrid(); });
      box.appendChild(b);
    });
  }
  function syncUrl() {
    var u = new URL(location.href);
    if (state.tag) u.searchParams.set('tag', state.tag); else u.searchParams.delete('tag');
    history.replaceState(null, '', u.pathname + u.search);
  }

  /* ---------- cards ---------- */
  function videoBlock(r) {
    // Shows the thumbnail first and only loads the YouTube player when tapped (faster on phones).
    var wrap = el('div', 'rs-video');
    var btn = el('button', 'rs-play');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Play video: ' + r.title);
    var img = el('img');
    img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(r.videoId) + '/hqdefault.jpg';
    img.alt = ''; img.loading = 'lazy';
    img.addEventListener('error', function () { img.remove(); });
    btn.appendChild(img);
    btn.appendChild(el('span', 'rs-play-icon', '▶'));
    btn.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(r.videoId) + '?autoplay=1&rel=0';
      f.title = r.title;
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      f.allowFullscreen = true;
      wrap.textContent = '';
      wrap.appendChild(f);
    });
    wrap.appendChild(btn);
    return wrap;
  }
  function linkBlock(r) {
    var a = el('a', 'rs-open', r.type === 'pdf' ? 'Open PDF' : 'Open link');
    a.href = r.url; a.target = '_blank'; a.rel = 'noopener';
    return a;
  }
  function card(r, isWatched) {
    var c = el('article', 'rs-card' + (isWatched ? ' watched' : ''));
    var top = el('div', 'rs-card-top');
    top.appendChild(el('span', 'rs-type rs-type-' + (r.type || 'link'), TYPE_LABEL[r.type] || 'Link'));
    (r.tags || []).forEach(function (t) { top.appendChild(el('span', 'rs-tag', t)); });
    c.appendChild(top);
    c.appendChild(el('h2', 'rs-title', r.title));
    if (r.description) c.appendChild(el('p', 'rs-desc', r.description));
    if (r.type === 'video' && r.videoId) c.appendChild(videoBlock(r));
    var foot = el('div', 'rs-card-foot');
    if (r.type !== 'video' && r.url) foot.appendChild(linkBlock(r));
    var w = el('button', 'rs-watch' + (isWatched ? ' on' : ''), isWatched ? '✓ Watched' : 'Mark as watched');
    w.type = 'button';
    w.setAttribute('aria-pressed', isWatched ? 'true' : 'false');
    w.addEventListener('click', function () { setWatched(r.id, !isWatched); renderGrid(); });
    foot.appendChild(w);
    c.appendChild(foot);
    return c;
  }
  function renderGrid() {
    var w = watched();
    var list = DATA.filter(function (r) { return !state.tag || (r.tags || []).indexOf(state.tag) > -1; });
    var total = list.length, seen = list.filter(function (r) { return w[r.id]; }).length;
    if (state.hideWatched) list = list.filter(function (r) { return !w[r.id]; });
    // Not yet watched first, otherwise keep the order in data/resources.js
    list = list.map(function (r, i) { return { r: r, i: i }; })
      .sort(function (a, b) { return (w[a.r.id] ? 1 : 0) - (w[b.r.id] ? 1 : 0) || a.i - b.i; })
      .map(function (x) { return x.r; });

    var grid = $('rsGrid'); grid.textContent = '';
    list.forEach(function (r) { grid.appendChild(card(r, !!w[r.id])); });
    if (!list.length) grid.appendChild(el('p', 'rs-empty', total ? 'You have watched everything here.' : 'Nothing matches this topic yet.'));
    $('rsCount').textContent = total + (total === 1 ? ' resource' : ' resources') + (state.tag ? ' in ' + state.tag : '') + ' · ' + seen + ' watched';
  }

  document.addEventListener('DOMContentLoaded', function () {
    var q = new URLSearchParams(location.search).get('tag');
    if (q && allTags().indexOf(q) > -1) state.tag = q;
    $('hideWatched').checked = state.hideWatched;
    $('hideWatched').addEventListener('change', function (e) {
      state.hideWatched = e.target.checked; S.setJSON(HIDE_KEY, state.hideWatched); renderGrid();
    });
    renderChips();
    renderGrid();
  });
})();
