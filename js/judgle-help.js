/* ==========================================================================
   JUDGLE HELP - "?" button (top-right) + tabbed help sheet.
   Page text lives in data/help.js. A page opts in with <meta name="jg-help" content="id">.
   Opens only when the "?" button is pressed (it no longer pops up by itself).
   ========================================================================== */
(function (root) {
  'use strict';
  // A page with rules in data/help.js gets a 4th tab (rules: [[heading, text], ...]; rulesTab names it).
  var TABS = [['quick', 'Quick start'], ['controls', 'Controls'], ['tips', 'Tips']];
  var pageId, data, btn, overlay, sheet, tabBtns = {}, panels = {}, lastFocus, isOpen = false, activeTab = 'quick';

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function buildPanels() {
    var q = el('ol', 'jg-steps');
    (data.quick || []).forEach(function (s) { q.appendChild(el('li', null, s.replace(/^\d+\.\s*/, ''))); });
    panels.quick.appendChild(el('p', 'jg-purpose', data.purpose || ''));
    panels.quick.appendChild(q);

    (data.controls || []).forEach(function (g) {
      panels.controls.appendChild(el('h3', 'jg-group', g.heading));
      var list = el('div', 'jg-rows');
      g.items.forEach(function (it) {
        var row = el('div', 'jg-row'); row.appendChild(el('span', 'jg-k', it[0])); row.appendChild(el('span', 'jg-v', it[1])); list.appendChild(row);
      });
      panels.controls.appendChild(list);
    });
    if (!(data.controls || []).length) panels.controls.appendChild(el('p', 'jg-purpose', 'No controls to list for this page.'));

    var t = el('ul', 'jg-tips');
    (data.tips || []).forEach(function (s) { t.appendChild(el('li', null, s)); });
    panels.tips.appendChild(t);
    if (panels.rules) {
      var r = el('ul', 'jg-tips jg-howto');
      data.rules.forEach(function (it) {
        var li = el('li'); li.appendChild(el('strong', null, it[0])); li.appendChild(document.createTextNode(': ' + it[1])); r.appendChild(li);
      });
      panels.rules.appendChild(r);
    }
    if (root.JudgleRules && root.JudgleRules.COP) {
      var c = root.JudgleRules.COP;
      panels.tips.appendChild(el('p', 'jg-rules', 'Scoring rules in this tool: ' + c.edition + ' (' + c.status + ').'));
    }
  }

  function build() {
    btn = el('button', 'jg-help', '?');
    btn.type = 'button'; btn.title = 'Help'; btn.setAttribute('aria-label', 'Help for this tool');
    btn.addEventListener('click', function () { openSheet(); });
    document.body.appendChild(btn);

    overlay = el('div', 'jg-sheet-overlay'); overlay.hidden = true;
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeSheet(); });
    sheet = el('div', 'jg-sheet');
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'jg-sheet-title');

    var head = el('div', 'jg-sheet-head');
    var title = el('h2', 'jg-sheet-title', data.title || 'Help'); title.id = 'jg-sheet-title';
    var x = el('button', 'jg-sheet-x', '\u2715'); x.type = 'button'; x.setAttribute('aria-label', 'Close help');
    x.addEventListener('click', closeSheet);
    head.appendChild(title); head.appendChild(x);

    if ((data.rules || []).length) TABS = TABS.concat([['rules', data.rulesTab || 'Rules']]);
    var tabs = el('div', 'jg-tabs'); tabs.setAttribute('role', 'tablist');
    TABS.forEach(function (t) {
      var b = el('button', 'jg-tab', t[1]); b.type = 'button'; b.setAttribute('role', 'tab'); b.id = 'jg-tab-' + t[0];
      b.setAttribute('aria-controls', 'jg-panel-' + t[0]);
      b.addEventListener('click', function () { selectTab(t[0]); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          var i = TABS.map(function (x) { return x[0]; }).indexOf(t[0]);
          var n = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length][0];
          selectTab(n); tabBtns[n].focus(); e.preventDefault();
        }
      });
      tabBtns[t[0]] = b; tabs.appendChild(b);
    });

    var body = el('div', 'jg-sheet-body');
    TABS.forEach(function (t) {
      var p = el('div', 'jg-panel'); p.id = 'jg-panel-' + t[0]; p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', 'jg-tab-' + t[0]);
      panels[t[0]] = p; body.appendChild(p);
    });

    var foot = el('div', 'jg-sheet-foot');
    var ok = el('button', 'jg-sheet-ok', 'Got it'); ok.type = 'button'; ok.addEventListener('click', closeSheet);
    foot.appendChild(ok);

    sheet.appendChild(head); sheet.appendChild(tabs); sheet.appendChild(body); sheet.appendChild(foot);
    overlay.appendChild(sheet); document.body.appendChild(overlay);
    buildPanels(); selectTab('quick');
  }

  function selectTab(id) {
    activeTab = id;
    TABS.forEach(function (t) {
      var on = t[0] === id;
      tabBtns[t[0]].setAttribute('aria-selected', on ? 'true' : 'false'); tabBtns[t[0]].tabIndex = on ? 0 : -1;
      tabBtns[t[0]].classList.toggle('active', on); panels[t[0]].hidden = !on;
    });
  }

  function focusables() { return sheet.querySelectorAll('button, input, [tabindex]:not([tabindex="-1"])'); }

  function openSheet() {
    if (isOpen) return;
    isOpen = true; lastFocus = document.activeElement;
    selectTab('quick'); overlay.hidden = false;
    var x = sheet.querySelector('.jg-sheet-x'); if (x) x.focus();
  }
  function closeSheet() {
    if (!isOpen) return;
    isOpen = false; overlay.hidden = true;
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  /* While open, keep keystrokes away from the page (e.g. Space/Enter/ESC shortcuts) */
  window.addEventListener('keydown', function (e) {
    if (!isOpen) return;
    if (e.key === 'Escape') { closeSheet(); e.stopPropagation(); e.preventDefault(); return; }
    if (e.key === 'Tab') {
      var f = focusables(); if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
    }
    e.stopPropagation();
  }, true);

  document.addEventListener('DOMContentLoaded', function () {
    var meta = document.querySelector('meta[name="jg-help"]');
    pageId = meta && meta.getAttribute('content');
    data = root.JUDGLE_HELP && pageId && root.JUDGLE_HELP[pageId];
    if (!data) return;
    build();
  });
  /* Section info: a ? (.jg-info[data-info="id"]) beside a heading shows or hides the note with that id. */
  var INFO_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="9.5"></circle><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.4-2.7 4"></path><circle cx="12" cy="17.4" r=".6" fill="currentColor"></circle></svg>';
  function initInfo(b) {
    if (b.getAttribute('data-info-ready')) return;
    b.setAttribute('data-info-ready', '1');
    if (!b.firstElementChild) b.innerHTML = INFO_ICON;
    b.setAttribute('aria-controls', b.getAttribute('data-info'));
    var t = document.getElementById(b.getAttribute('data-info'));
    b.setAttribute('aria-expanded', t && !t.classList.contains('hidden') ? 'true' : 'false');
    if (!b.title) b.title = b.getAttribute('aria-label') || 'More about this';
  }
  function setInfo(b, open) {
    var t = document.getElementById(b.getAttribute('data-info')); if (!t) return;
    t.classList.toggle('hidden', !open); b.setAttribute('aria-expanded', open ? 'true' : 'false');
    var d = open && t.closest('details'); if (d && !d.open) d.open = true;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.jg-info[data-info]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    initInfo(b); setInfo(b, b.getAttribute('aria-expanded') !== 'true');
  });
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.jg-info[data-info]').forEach(initInfo);
  });
  /* Closes every section note inside el (default: the whole page), e.g. when a tab changes. */
  function closeInfo(el) {
    (el || document).querySelectorAll('.jg-info[data-info]').forEach(function (b) { initInfo(b); setInfo(b, false); });
  }

  root.JudgleHelp = { open: function () { if (btn) openSheet(); }, close: closeSheet, closeInfo: closeInfo };
})(window);
