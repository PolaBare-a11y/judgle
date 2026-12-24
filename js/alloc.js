/* JUDGE ALLOCATION - page code for judge-allocation.html. Rules and summaries are in js/alloc-rules.js.
   The register, nominations and plan come from the proxy (tools/sporttech-proxy/worker.js, /alloc/) behind the
   allocation password. A copy is kept on this device (for the tab only, or 30 days with "Keep me signed in") so the
   page opens straight away and keeps working with no signal; changes are sent a moment after they are made. */
(function () {
  'use strict';
  var R = window.AllocRules, SI = window.JudgleSignIn, KEYS = window.JudgleStorage.KEYS;
  var esc = window.JudgleUtils.escapeHtml;
  var base = window.JudgleSporttech.proxyBase();
  var D = R.DISCS, E = R.EVENTS, EM = R.EM;
  var PARTS = ['register', 'alloc', 'noms', 'set', 'notes'];
  var PART_NAMES = { register: 'judge register', alloc: 'allocations', noms: 'nominations', set: 'pick lists and reserves', notes: 'notes' };
  var SAVE_DELAY = 1200, POLL_MS = 30000, RETRY_MS = 15000;

  function $(id) { return document.getElementById(id); }
  function qsa(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function first(n) { return String(n || '').split(' ')[0]; }

  var auth = null;                                   // { token, name, expires, remember }
  var plan = { revs: {}, at: '', by: '' };           // what the proxy last said: revision of each part
  var register = null;
  var whyId = null, mailTab = 'plan';                // the event whose reason is being edited; which summary is showing
  var known = {};                                    // the plan as last read or saved: what the history compares with
  var st = { alloc: {}, noms: {}, set: R.defaultSet(), notes: {} };
  var M = null;
  var noteKey = null;                                // the appointment whose note is being edited
  var dirty = {};                                    // part -> number of changes not yet saved
  var inflight = false, saveTimer = null, retryTimer = null, conflict = null;
  var undoS = [], redoS = [];
  var selJ = null, selChip = null, target = null, jFilter = 'all', drag = null;
  var moving = false;                                // choosing where the tapped name (selChip) moves to
  var changed = { cells: {}, judges: {} };
  var IMP = null, REST = null, JF = null, NF = null; // nominations being read, backup being restored, judge form, nominations form (judge id)

  function rebuild() {
    if (!st.set) st.set = R.defaultSet();
    ['groups', 'slots', 'res', 'rep', 'why'].forEach(function (k) { if (!st.set[k]) st.set[k] = {}; });
    if (!st.set.rules) st.set.rules = R.defaultSet().rules;
    M = R.model(register, st);
  }
  function wide() { return window.matchMedia('(min-width: 1100px)').matches; }

  /* ---------- copy on this device ---------- */
  function stores() { var s = []; try { s.push(sessionStorage); } catch (e) {} try { s.push(localStorage); } catch (e) {} return s; }
  function cacheSave() {
    if (!auth) return;
    var v = JSON.stringify({ plan: plan, register: register, st: st, dirty: dirty, known: known });
    try { (auth.remember ? localStorage : sessionStorage).setItem(KEYS.allocCache, v); } catch (e) {}
  }
  function cacheLoad() {
    var list = stores();
    for (var i = 0; i < list.length; i++) {
      try { var v = JSON.parse(list[i].getItem(KEYS.allocCache) || 'null'); if (v && v.register) return v; } catch (e) {}
    }
    return null;
  }
  function cacheClear() { stores().forEach(function (s) { try { s.removeItem(KEYS.allocCache); } catch (e) {} }); }

  /* ---------- proxy ---------- */
  function api(path, body, password) {
    var headers = { 'Content-Type': 'application/json' };
    if (password) headers['X-Alloc-Password'] = password; else if (auth) headers['X-Alloc-Session'] = auth.token;
    return fetch(base + path, { method: 'POST', headers: headers, cache: 'no-store', body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || 'The proxy replied ' + r.status); e.status = r.status; e.data = j; throw e; }
        return j;
      });
    });
  }
  function setSync(kind, text) {
    var dot = $('syncDot');
    dot.className = 'ig-dot' + (kind ? ' ' + kind : '');
    $('syncText').textContent = text;
  }
  function signedOut(msg) {
    auth = null; SI.clear(KEYS.allocSignin);
    show('signin');
    $('signinError').textContent = msg || '';
    setSync('', 'Not signed in');
  }

  /* ---------- reading and saving ---------- */
  // Takes the parts another device changed, unless this device has unsaved changes to them (saving sorts those out).
  function applyServer(p) {
    var took = [];
    PARTS.forEach(function (k) {
      var rv = (p.revs || {})[k] || 0;
      if (rv === (plan.revs[k] || 0) || dirty[k]) return;
      if (p.parts && p.parts[k] !== undefined) {
        if (k === 'register') register = p.parts[k]; else st[k] = p.parts[k];
        known[k] = clone(p.parts[k]);
      }
      plan.revs[k] = rv; took.push(k);
    });
    plan.at = p.at || plan.at; plan.by = p.by || plan.by;
    return took;
  }
  function pull(quiet) {
    if (!auth || !base) return Promise.resolve();
    return api('/alloc/get').then(function (p) {
      var had = !!register, took = applyServer(p);
      if (took.indexOf('register') > -1) { undoS = []; redoS = []; btns(); }      // undo mustn't bring back judges changed elsewhere
      if (!register) { show('firstRun'); setSync('ok', 'Signed in'); return; }
      rebuild(); show('app'); cacheSave();
      if (took.length) { render(); if (had && !quiet) status('Updated from another device' + (p.by ? ' (' + esc(p.by) + ')' : '') + ': ' + took.map(function (k) { return PART_NAMES[k]; }).join(', ') + '.'); }
      if (!Object.keys(dirty).length) setSync('ok', savedText());
      else scheduleSave(0);
    }, function (e) {
      if (e.status === 401) return signedOut(e.data && e.data.ended ? 'Your sign-in has ended. Sign in again.' : '');
      if (e.status === 501) { setSync('err', 'Not set up yet'); status('<b>' + esc(e.message) + '</b>'); return; }
      setSync('err', register ? 'Offline: kept on this device' : 'Offline');
      if (!register) { show('signin'); $('signinError').textContent = "Can't reach the Judgle proxy. Check your connection and sign in again."; }
    });
  }
  function savedText() {
    if (!plan.at) return 'Saved';
    var d = new Date(plan.at);
    return 'Saved ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  function markChanged(part) {
    dirty[part] = (dirty[part] || 0) + 1;
    cacheSave();
    setSync('wait', 'Saving…');
    scheduleSave(SAVE_DELAY);
  }
  function scheduleSave(ms) { clearTimeout(saveTimer); saveTimer = setTimeout(save, ms); }
  function save() {
    if (!auth || conflict) return;
    if (inflight) { scheduleSave(SAVE_DELAY); return; }
    var parts = Object.keys(dirty);
    if (!parts.length) return;
    var sent = {}, body = { parts: {}, base: {} };
    parts.forEach(function (k) { sent[k] = dirty[k]; body.parts[k] = k === 'register' ? register : st[k]; body.base[k] = plan.revs[k] || 0; });
    var mine = clone(body.parts), log = [];
    try { log = R.describeChanges(known, Object.assign({}, st, { register: register })); } catch (e) {}      // the history must never stop a save
    if (log.length) body.log = log;
    inflight = true; setSync('wait', 'Saving…');
    api('/alloc/save', body).then(function (r) {
      inflight = false;
      parts.forEach(function (k) { known[k] = mine[k]; plan.revs[k] = r.revs[k]; if (dirty[k] === sent[k]) delete dirty[k]; });
      plan.at = r.at; plan.by = auth && auth.name || plan.by;
      cacheSave();
      if (Object.keys(dirty).length) scheduleSave(SAVE_DELAY); else setSync('ok', savedText());
    }, function (e) {
      inflight = false;
      if (e.status === 409) return onConflict(e.data);
      if (e.status === 401) return signedOut('Your sign-in has ended. Sign in again: your changes are kept on this device.');
      if (e.status === 501) { setSync('err', 'Not set up yet'); return; }
      setSync('err', 'Offline: kept on this device');
      clearTimeout(retryTimer); retryTimer = setTimeout(save, RETRY_MS);
    });
  }
  function onConflict(server) {
    var stale = (server.stale || []).slice();
    applyServer(server);                          // parts with no local changes are simply taken
    conflict = { server: server, stale: stale };
    var when = server.at ? new Date(server.at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    $('conflictText').textContent = (server.by || 'Someone') + ' saved the ' + stale.map(function (k) { return PART_NAMES[k]; }).join(' and ') +
      ' on another device' + (when ? ' (' + when + ')' : '') + ' after this device last read them. Keep the version on this device, or use theirs?';
    setSync('err', 'Changed elsewhere');
    rebuild(); render();
    $('conflictDialog').showModal();
  }
  function resolve(keepMine) {
    var c = conflict; conflict = null;
    $('conflictDialog').close();
    c.stale.forEach(function (k) {
      plan.revs[k] = (c.server.revs || {})[k] || 0;
      if (c.server.parts && c.server.parts[k]) known[k] = clone(c.server.parts[k]);
      if (!keepMine) {
        if (k === 'register') register = c.server.parts[k]; else st[k] = c.server.parts[k];
        delete dirty[k];
      }
    });
    // Their allocations can bring back a judge this device had removed: bring back that judge's note and reserve mark too.
    if (!keepMine && c.stale.indexOf('alloc') > -1) {
      var sp = c.server.parts || {};
      [[st.notes, sp.notes, 'notes'], [st.set.res || (st.set.res = {}), sp.set && sp.set.res, 'set'], [st.set.rep || (st.set.rep = {}), sp.set && sp.set.rep, 'set'], [st.set.why || (st.set.why = {}), sp.set && sp.set.why, 'set']].forEach(function (x) {
        Object.keys(x[1] || {}).forEach(function (k) { if (!x[0][k]) { x[0][k] = x[1][k]; dirty[x[2]] = (dirty[x[2]] || 0) + 1; } });
      });
    }
    if (!keepMine) { undoS = []; redoS = []; btns(); }
    rebuild(); render(); cacheSave();
    if (Object.keys(dirty).length) scheduleSave(0); else setSync('ok', savedText());
  }

  /* ---------- screens ---------- */
  function show(which) {
    ['signin', 'firstRun', 'app'].forEach(function (id) { $(id).classList.toggle('hidden', id !== which); });
    $('acts').classList.toggle('hidden', which !== 'app');
    document.body.classList.toggle('al-on', which === 'app');
  }

  /* ---------- changes ---------- */
  // full: also the judges, nominations and pick lists, for changes that touch them.
  function snap(full) {
    var o = { a: st.alloc, s: st.set.slots, r: st.set.res, p: st.set.rep, w: st.set.why, n: st.notes };
    if (full) { o.g = register; o.m = st.noms; o.set = st.set; }
    return JSON.stringify(o);
  }
  function isFull(x) { return !!JSON.parse(x).g; }
  function btns() { $('btnUndo').disabled = !undoS.length; $('btnRedo').disabled = !redoS.length; }
  function pushUndo(full) { undoS.push(snap(full)); if (undoS.length > 100) undoS.shift(); redoS = []; btns(); }
  function markDiff(a, b) {
    var ks = {}; Object.keys(a).concat(Object.keys(b)).forEach(function (k) { ks[k] = 1; });
    Object.keys(ks).forEach(function (k) {
      var x = a[k] || [], y = b[k] || [];
      if (x.join() !== y.join()) { changed.cells[k] = 1; x.concat(y).forEach(function (j) { changed.judges[j] = 1; }); }
    });
  }
  function restore(x) {
    var o = JSON.parse(x), prev = st.alloc;
    var notes = JSON.stringify(st.notes);
    if (o.g) {
      if (JSON.stringify(register) !== JSON.stringify(o.g)) { register = o.g; markChanged('register'); }
      if (JSON.stringify(st.noms) !== JSON.stringify(o.m)) { st.noms = o.m; markChanged('noms'); }
      st.set = o.set;
    }
    st.alloc = o.a; st.set.slots = o.s || {}; st.set.res = o.r || {}; st.set.rep = o.p || {}; st.set.why = o.w || {};
    if (o.n) st.notes = o.n;
    markDiff(prev, st.alloc); rebuild();
    markChanged('alloc'); markChanged('set');
    if (JSON.stringify(st.notes) !== notes) markChanged('notes');
    render();
  }
  function undo() { if (!undoS.length) return; var x = undoS.pop(); redoS.push(snap(isFull(x))); restore(x); btns(); status('Undone.'); }
  function redo() { if (!redoS.length) return; var x = redoS.pop(); undoS.push(snap(isFull(x))); restore(x); btns(); status('Redone.'); }
  function tidy() { var t = R.tidy(st); if (t.notes) markChanged('notes'); if (t.res) markChanged('set'); }
  // fn changes st.alloc (and maybe the slot counts); returning false means nothing changed.
  function commit(fn, msg) {
    pushUndo();
    var prev = clone(st.alloc), extras = function () { return JSON.stringify([st.set.slots, st.set.res, st.set.rep]); }, before = extras();
    tidy();                                  // before too: a leftover from an earlier version mustn't come back now
    if (fn() === false) { undoS.pop(); btns(); return; }
    Object.keys(st.alloc).forEach(function (k) { if (!st.alloc[k].length) delete st.alloc[k]; });
    tidy();
    markDiff(prev, st.alloc);
    rebuild();
    markChanged('alloc');
    if (extras() !== before) markChanged('set');
    render();
    if (msg) status(typeof msg === 'function' ? msg() : msg);      // a function reads the plan as it is after the change
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function put(e, d, j, idx) {
    var k = R.key(e, d), a = (st.alloc[k] || []).filter(function (x) { return x !== j; });
    if (idx != null && idx < a.length) a[idx] = j; else a.push(j);
    st.alloc[k] = uniq(a);
    fitSlots(k);
  }
  function setRes(k, on) { if (on) st.set.res[k] = 1; else delete st.set.res[k]; }
  function nMains(k) { return (st.alloc[k] || []).filter(function (j) { return !st.set.res[k + '|' + j] && st.set.rep[k + '|' + j] !== 'no'; }).length; }
  function fitSlots(k) { if (nMains(k) > (st.set.slots[k] || 1)) st.set.slots[k] = nMains(k); }
  function linkPair(e, d, j) {
    var p = EM[e].pair;
    if (p && st.set.link && EM[p].d.indexOf(d) > -1) { var k = R.key(p, d); if (!nMains(k) && (st.alloc[k] || []).indexOf(j) < 0) st.alloc[k] = (st.alloc[k] || []).concat(j); }
  }
  function can(j, d) { return !!M.brevet(j, d); }
  function nm(j) { return M.JM[j] ? M.JM[j].n : j; }
  // The cycle total in the discipline: as it is now, or with o ({ from, onto }, see cycIf) what it would become.
  function totals(j, e, d, o) {
    if (!o) return d + ' ' + M.cycDisc(j, d) + ' this cycle';
    return M.cycIf(j, e, d, o).map(function (x) { return x.d + ' ' + (x.was === x.now ? 'stays ' + x.now : x.was + ' → ' + x.now); }).join(', ') + ' this cycle';
  }
  function describe(j, e, d, o) {
    var ef = M.effect(j, e, d), c = M.clash(j, e, d);
    var p = ['<b>' + esc(nm(j)) + '</b> → ' + esc(EM[e].n) + ' ' + d + ': ' + esc(ef.long), '<b>' + totals(j, e, d, o) + '</b>'];
    if (M.hasNoms()) p.push(M.nomFor(j, e, d) ? 'nominated' : '<b>not nominated</b>');
    if (c) p.push('<b>clashes with ' + esc(c) + '</b>');
    return p.join(' · ');
  }
  function noBrevet(j, d) { status('<b>' + esc(nm(j)) + ' has no ' + d + ' brevet.</b>'); }
  function assign(e, d, j, idx) {
    if (!can(j, d)) return noBrevet(j, d);
    commit(function () { setRes(R.key(e, d) + '|' + j, false); delete st.set.rep[R.key(e, d) + '|' + j]; put(e, d, j, idx); linkPair(e, d, j); }, describe(j, e, d, idx != null ? { onto: (st.alloc[R.key(e, d)] || [])[idx] } : {}));
  }
  function trimSlots(k) {
    var n = nMains(k);
    if (st.set.slots[k] && n < st.set.slots[k]) st.set.slots[k] = Math.max(1, n);
    if (st.set.slots[k] <= 1) delete st.set.slots[k];
  }
  function removeJ(e, d, j) {
    if (selChip === R.key(e, d) + '|' + j) selChip = null;
    commit(function () { var k = R.key(e, d); st.alloc[k] = (st.alloc[k] || []).filter(function (x) { return x !== j; }); trimSlots(k); },
      'Removed ' + esc(nm(j)) + ' from ' + esc(EM[e].n) + ' ' + d + '.');
  }
  function move(from, to, j, copy, ontoJ) {
    var fd = from.split('|')[1], tp = to.split('|'), te = tp[0], td = tp[1];
    if (!can(j, td)) return noBrevet(j, td);
    var back = ontoJ && !copy && can(ontoJ, fd);      // the other judge can take this one's place
    commit(function () {
      var ta = st.alloc[to] || [], ti = ontoJ ? ta.indexOf(ontoJ) : -1, fi = (st.alloc[from] || []).indexOf(j);
      // Taking someone's place takes their spot, reserve or not. Moving to a free place keeps the judge's own mark.
      var fk = from + '|' + j, tk = to + '|' + j, wasRes = st.set.res[fk], ontoRes = ti >= 0 && st.set.res[to + '|' + ontoJ];
      if (!copy) setRes(fk, false);
      // A reply was for the old place: ask again for the new one.
      [fk, tk, from + '|' + ontoJ, to + '|' + ontoJ].forEach(function (x) { if (!copy || x === tk) delete st.set.rep[x]; });
      if (ti >= 0) { setRes(to + '|' + ontoJ, false); if (!copy) setRes(from + '|' + ontoJ, wasRes); }
      setRes(tk, ti >= 0 ? ontoRes : wasRes);
      if (!copy) st.alloc[from] = (st.alloc[from] || []).filter(function (x) { return x !== j; });
      if (ti >= 0) {
        var na = ta.slice(); na[ti] = j; st.alloc[to] = uniq(na);
        if (!copy && can(ontoJ, fd)) { var fa = (st.alloc[from] || []).filter(function (x) { return x !== ontoJ; }); fa.splice(Math.max(0, fi), 0, ontoJ); st.alloc[from] = uniq(fa); }
      } else put(te, td, j);
      if (!copy) trimSlots(from);
      fitSlots(from); fitSlots(to);
      carryNote(from + '|' + j, to + '|' + j, copy);
      if (ti >= 0 && !copy && can(ontoJ, fd)) carryNote(to + '|' + ontoJ, from + '|' + ontoJ, false);
    }, function () { return back ? 'Swapped ' + esc(nm(j)) + ' and ' + esc(nm(ontoJ)) + '.' : (ontoJ ? 'Replaced ' + esc(nm(ontoJ)) + ' · ' : '') + describe(j, te, td); });
  }
  /* Moving by tapping (phones have no drag): tap a name, then Move or swap, then a place or another name. */
  function chipParts() { var p = selChip.split('|'); return { k: p[0] + '|' + p[1], d: p[1], j: p[2] }; }
  // Can the tapped judge move to a free place here? In their own cell only a reserve can: they take the empty slot.
  function canMoveTo(k) {
    var c = chipParts(), here = (st.alloc[k] || []).indexOf(c.j) > -1;
    return can(c.j, k.split('|')[1]) && (k === c.k ? !!st.set.res[selChip] && nMains(k) < M.slotsOf(k) : !here);
  }
  // Can they swap with judge o here? Both need the brevet, and neither may already be where they're going.
  function canSwap(k, o) {
    var c = chipParts();
    if (o === c.j) return false;
    if (k === c.k) return !!st.set.res[selChip] !== !!st.set.res[k + '|' + o];
    return can(c.j, k.split('|')[1]) && can(o, c.d) && (st.alloc[k] || []).indexOf(c.j) < 0 && (st.alloc[c.k] || []).indexOf(o) < 0;
  }
  function moveTo(k, o) {
    var c = chipParts(), p = k.split('|');
    if (o ? !canSwap(k, o) : !canMoveTo(k)) return;
    moving = false; selChip = null; selJ = null;
    if (!o && k === c.k) assign(p[0], p[1], c.j); else move(c.k, k, c.j, false, o || null);
  }
  // Marks what the tapped judge answered (tap it again to clear). A judge who declined frees their place.
  function setReply(v) {
    var c = chipParts(), k = selChip, p = c.k.split('|'), now = st.set.rep[k] === v ? '' : v;
    pushUndo();
    if (now) st.set.rep[k] = now; else delete st.set.rep[k];
    fitSlots(c.k);
    changed.cells[c.k] = 1; changed.judges[c.j] = 1;
    markChanged('set'); rebuild(); render();
    status('<b>' + esc(nm(c.j)) + '</b>, ' + esc(EM[p[0]].n) + ' ' + p[1] + ': ' + (now === 'yes' ? 'accepted.' : now === 'no' ? 'declined. Their place is free to fill.' : 'no reply yet.'));
  }
  function stopMoving() { moving = false; selChip = null; selJ = null; status('Ready.'); render(); }
  function renderMoveBar() {
    var el = $('moveBar');
    el.classList.toggle('hidden', !selChip);
    if (!selChip) { el.innerHTML = ''; return; }
    var c = chipParts(), p = c.k.split('|');
    el.innerHTML = '<span>' + (moving ? 'Moving <b>' + esc(nm(c.j)) + '</b>: tap a free place, or a name to swap' : '<b>' + esc(nm(c.j)) + '</b> · ' + esc(EM[p[0]].sh) + ' ' + p[1]) + '</span>' +
      (moving ? '' : ['yes', 'no'].map(function (v) {
        return '<button class="al-f al-rep ' + v + '" type="button" data-rep="' + v + '" aria-pressed="' + (st.set.rep[selChip] === v) + '">' + (v === 'yes' ? 'Accepted' : 'Declined') + '</button>';
      }).join('') + '<button class="ig-btn" type="button" id="btnMove">Move or swap</button>') +
      '<button class="' + (moving ? 'ig-btn' : 'al-x') + '" type="button" id="btnMoveCancel"' + (moving ? '>Cancel' : ' aria-label="Close">×') + '</button>';
  }
  // A note follows its judge to another slot (and is copied with them when copying).
  function carryNote(fromK, toK, copy) {
    if (fromK === toK || !st.notes[fromK] || st.notes[toK]) return;
    st.notes[toK] = st.notes[fromK];
    if (!copy) delete st.notes[fromK];
    markChanged('notes');
  }
  function openNote(k) {
    var p = k.split('|');
    noteKey = k;
    $('noteTitle').textContent = nm(p[2]) + ' · ' + EM[p[0]].n + ' ' + p[1];
    $('noteText').value = st.notes[k] || '';
    $('noteText').maxLength = R.NOTE_MAX;
    $('noteRes').checked = !!st.set.res[k];
    $('btnNoteDelete').classList.toggle('hidden', !st.notes[k]);
    $('noteDialog').showModal();
  }
  function saveNote(text) {
    var k = noteKey, t = String(text || '').trim().slice(0, R.NOTE_MAX), on = $('noteRes').checked;
    noteKey = null; $('noteDialog').close();
    var p = k.split('|'), cell = p[0] + '|' + p[1], noted = (st.notes[k] || '') !== t, marked = !!st.set.res[k] !== on;
    if ((!noted && !marked) || (st.alloc[cell] || []).indexOf(p[2]) < 0) return;
    pushUndo();
    if (noted) { if (t) st.notes[k] = t; else delete st.notes[k]; markChanged('notes'); }
    if (marked) {
      setRes(k, on);
      // The place opened with "+ judge" for a reserve isn't a place to fill.
      if (on && st.set.slots[cell] > 1) { st.set.slots[cell]--; if (st.set.slots[cell] < 2) delete st.set.slots[cell]; }
      fitSlots(cell); markChanged('set'); changed.judges[p[2]] = 1;
    }
    changed.cells[cell] = 1;
    rebuild(); render();
    var who = '<b>' + esc(nm(p[2])) + '</b>';
    status(marked ? (on ? who + ' is a reserve for ' + esc(EM[p[0]].n) + ' ' + p[1] + ": it doesn't count as an event." : who + ' is no longer a reserve. ' + describe(p[2], p[0], p[1])) :
      t ? 'Note saved for ' + who + '. It goes in the email summary.' : 'Note removed.');
  }
  function openWhy(id) {
    whyId = id;
    $('whyTitle').textContent = EM[id].n;
    $('whyText').value = st.set.why[id] || '';
    $('whyText').maxLength = R.WHY_MAX;
    $('whyDialog').showModal();
  }
  function saveWhy() {
    var id = whyId, t = $('whyText').value.trim().slice(0, R.WHY_MAX);
    $('whyDialog').close();
    if ((st.set.why[id] || '') === t) return;
    pushUndo();
    if (t) st.set.why[id] = t; else delete st.set.why[id];
    markChanged('set'); rebuild(); render();
    status(t ? 'Reason saved for <b>' + esc(EM[id].n) + '</b>. It goes in the plan by event.' : 'Reason removed.');
  }
  function suggest() {
    var n = 0;
    commit(function () { n = M.suggest(); if (!n) return false; });
    status(n ? 'Suggest filled <b>' + n + '</b> slot' + (n > 1 ? 's' : '') + ', highlighted. Change any you like; undo takes them all back.' : 'No empty slot had a judge who fits.');
  }
  function status(h) { $('st').innerHTML = h; }

  /* ---------- drawing ---------- */
  function render() {
    if (!M) return;
    // The tapped name may have gone (undo, or a change from another device)
    if (selChip) { var c = chipParts(); if ((st.alloc[c.k] || []).indexOf(c.j) < 0) { if (selJ === c.j) selJ = null; selChip = null; } }
    if (!selChip) moving = false;
    if (selJ && !M.JM[selJ]) selJ = null;
    renderMoveBar(); renderStats(); renderBoard(); renderPanel(); renderDetail(); flash();
  }
  function flash() {
    var c = changed; changed = { cells: {}, judges: {} };
    requestAnimationFrame(function () {
      Object.keys(c.cells).forEach(function (k) { var el = document.querySelector('[data-cell="' + k + '"]'); if (el) { el.classList.remove('al-flash'); void el.offsetWidth; el.classList.add('al-flash'); } });
      Object.keys(c.judges).forEach(function (j) { qsa('tr[data-j="' + j + '"] td').forEach(function (td) { td.classList.remove('al-flash'); void td.offsetWidth; td.classList.add('al-flash'); }); });
    });
  }
  function renderStats() {
    var c = M.counts();
    var list = [[c.fill + '/' + c.tot, 'slots filled', false], [c.moLeft, 'of ' + c.mo + ' with no 2025–26 event unplaced', false],
      [c.nd, 'short of keeping a category', false], [c.cl, c.cl === 1 ? 'judge with a clash' : 'judges with a clash', c.cl > 0]];
    if (c.yes + c.no) list.push([c.yes + '/' + (c.yes + c.wait), 'accepted', false]);
    if (M.hasNoms()) list.push([c.nn, 'allocated without nomination', c.nn > 0]);
    $('stats').innerHTML = list.map(function (s) { return '<div class="al-stat' + (s[2] ? ' alert' : '') + '"><b>' + s[0] + '</b><span>' + s[1] + '</span></div>'; }).join('');
    $('headSub').textContent = '2027 Australian WGYM judges · ' + c.fill + ' of ' + c.tot + ' slots filled';
  }
  function cellClass(e, d) {
    if (!selJ || (st.alloc[R.key(e, d)] || []).indexOf(selJ) > -1) return '';
    if (!can(selJ, d)) return ' h-no';
    if (M.clash(selJ, e, d, moving ? chipParts().k : null)) return ' h-cl';
    if (M.hasNoms()) return M.nomFor(selJ, e, d) ? ' h-nom' : ' h-nn';
    return ' h-nom';
  }
  function renderBoard() {
    var h = '<colgroup><col style="width:25%"><col><col><col></colgroup><tr class="hd"><th>Event</th>' + D.map(function (d) { return '<th class="d">' + d + '</th>'; }).join('') + '</tr>';
    h += E.map(function (e) {
      var g = M.grp(e.id);
      var row = '<tr><td class="al-ev" title="' + esc(e.p) + '"><h3>' + esc(e.n) + '</h3><div class="m">' + R.dates(e) + ' · ' + esc(e.p.split(' · ')[0]) +
        ' <span class="al-pill' + (g ? '' : ' a') + '">' + (g ? 'Group ' + g : "Doesn't count") + '</span>' + (e.pair ? ' <span class="al-pill">With ' + esc(EM[e.pair].sh) + '</span>' : '') + '</div>' +
        '<button class="al-why' + (st.set.why[e.id] ? ' on' : '') + '" type="button" data-why="' + e.id + '" aria-label="Reason for ' + esc(e.n) + '">' + (st.set.why[e.id] ? esc(st.set.why[e.id]) : '+ Reason') + '</button></td>';
      row += D.map(function (d) {
        if (e.d.indexOf(d) < 0) return '<td class="al-cell na" data-d="' + d + '">Not held</td>';
        var k = R.key(e.id, d), a = M.mains(k), full = a.length, r = M.ruleFor(e.id, d), n = M.slotsOf(k);
        var nomN = M.hasNoms() ? M.J.filter(function (j) { return j.b[d] && M.nomFor(j.id, e.id, d); }).length : null;
        // reserves after, then anyone who declined
        a = a.concat(M.active(k).filter(function (j) { return M.isRes(e.id, d, j); }));
        a = a.concat((st.alloc[k] || []).filter(function (j) { return a.indexOf(j) < 0; }));
        var mv = moving && canMoveTo(k), mvBtn = function (cls) { return '<button class="' + cls + ' on" type="button" data-mv="' + k + '">Move here</button>'; };
        var chips = a.map(function (j) {
          var sw = moving && canSwap(k, j);
          var rs = M.isRes(e.id, d, j), nt = M.noteFor(e.id, d, j), rp = M.reply(e.id, d, j);
          var ef = M.effect(j, e.id, d), c = rp !== 'no' && M.clash(j, e.id, d), nn = rp !== 'no' && M.hasNoms() && !M.nomFor(j, e.id, d);
          return '<div class="al-chip' + (rp === 'no' ? ' no' : '') + (sw ? ' sw' : '') + (nn ? ' nn' : '') + (selChip === k + '|' + j ? ' sel' : '') + '" draggable="true" data-chip="' + esc(k + '|' + j) + '" title="' + esc(ef.long) + '">' +
            '<div><div class="l1"><span class="nm">' + esc(nm(j)) + '</span> <span class="cl"><span class="c">Cat ' + M.brevet(j, d) + '</span> <span class="cyc" title="' + d + ' events that count, 2025–27">' + M.cycDisc(j, d) + ' this cycle</span></span></div>' +
            '<div class="ef' + (ef.k === 1 ? ' k' : ef.k === 2 ? ' s' : '') + '">' + (rp ? '<span class="al-tg ' + rp + '">' + (rp === 'yes' ? 'Accepted' : 'Declined') + '</span>' : '') +
            (rs ? '<span class="al-tg rs">Reserve</span>' : rp !== 'no' && /^\s*reserve/i.test(nt) ? '<span class="al-tg" title="The note says reserve, but this still counts as an event. Tap the note icon and tick Reserve.">mark as reserve?</span>' : '') + (nn ? '<span class="al-tg" title="Not nominated for this">not nom.</span>' : '') +
            (c ? '<span class="al-tg" title="Clashes with ' + esc(c) + '">clash: ' + esc(c) + '</span>' : '') + esc(ef.txt) + '</div>' +
            (M.noteFor(e.id, d, j) ? '<div class="nt">' + esc(M.noteFor(e.id, d, j)) + '</div>' : '') + '</div>' +
            (moving ? '<span class="al-cbtn">' + (sw ? '<button class="al-plus on" type="button" data-sw="' + esc(k + '|' + j) + '" aria-label="Swap with ' + esc(nm(j)) + '">Swap</button>' : '') + '</span></div>' :
            '<span class="al-cbtn"><button class="al-x al-nb' + (M.noteFor(e.id, d, j) ? ' on' : '') + '" type="button" data-note="' + esc(k + '|' + j) + '" aria-label="Note or reserve for ' + esc(nm(j)) + '" title="Reserve, or a note for the email summary"><i class="fa-regular fa-note-sticky" aria-hidden="true"></i></button>' +
            '<button class="al-x" type="button" data-un="' + esc(k + '|' + j) + '" aria-label="Remove ' + esc(nm(j)) + '">×</button></span></div>');
        }).join('');
        var empty = n - full, isT = target === k, add = '';
        if (moving && empty) add = mv ? mvBtn('al-add') : '<div class="al-add al-off">Empty</div>';
        else for (var i = 0; i < empty; i++) add += '<button class="al-add' + (isT ? ' on' : '') + '" type="button" data-ch="' + k + '">' + (isT ? 'Choosing…' : selJ && can(selJ, d) ? (selChip ? '+ Add ' + esc(first(nm(selJ))) + ' here too' : '+ Put ' + esc(first(nm(selJ))) + ' here') : '+ Choose') + '</button>';
        var info = [];
        if (nomN != null) info.push(nomN + ' nominated');
        if (r && r.j.length) info.push('Pick list: ' + r.j.map(function (x) { return esc(first(nm(x))) + (M.hasNoms() && !M.nomFor(x, e.id, d) ? ' (not nominated)' : ''); }).join(', '));
        return '<td class="al-cell' + cellClass(e.id, d) + (isT ? ' tg' : '') + '" data-cell="' + k + '" data-d="' + d + '"><div class="al-ch"><span>' + info.join(' · ') + '</span>' +
          (moving ? (!empty && mv ? mvBtn('al-plus') : '') : !empty ? '<button class="al-plus' + (isT ? ' on' : '') + '" type="button" data-more="' + k + '" title="Add another judge here">' + (isT ? 'Choosing…' : '+ judge') + '</button>' : '') + '</div>' + chips + add + '</td>';
      }).join('');
      return row + '</tr>';
    }).join('');
    $('board').innerHTML = h;
  }
  var FILTERS = [['all', 'All'], ['needs', 'Short of category'], ['missed', 'No event 2025–26'], ['alloc', 'Allocated'], ['none', 'Not allocated'], ['clash', 'Clashes'], ['wait', 'Waiting to hear'], ['nom', 'Nominated']];
  function cbadge(j, d) {
    var s = M.dstat(j, d);
    if (s.k === 'no') return '<span class="al-cb no">–</span>';
    if (s.k === 'c4') return '<span class="al-cb c4" title="Cat 4: nothing needed">4</span>';
    if (s.k === 'ok') return '<span class="al-cb ok" title="Keeps Cat ' + s.cat + ' from 2025–26 events">' + s.cat + ' ✓</span>';
    if (s.k === 'now') return '<span class="al-cb now" title="Keeps Cat ' + s.cat + ' with this allocation">' + s.cat + ' ✓</span>';
    return '<span class="al-cb short" title="Short of keeping Cat ' + s.cat + ': ' + esc(R.fmt(s.s)) + '">' + s.cat + ' −' + R.sumShort(s.s) + '</span>';
  }
  function tagPills(j) { return R.cleanTags(M.JM[j].tags).map(function (t) { return '<span class="al-pill s" title="Your plan for this cycle">' + R.tagName(t) + '</span>'; }); }
  function flags(j) {
    var f = tagPills(j);
    if (M.missed(j)) f.push('<span class="al-pill a">No event 25–26</span>');
    if (M.judgeClashes(j).length) f.push('<span class="al-pill a">Clash</span>');
    if (M.JM[j].away) f.push('<span class="al-pill a" title="Not available for international events: Suggest puts them last">Not available</span>');
    if (M.JM[j].up) f.push('<span class="al-pill" title="Upgrade or fast track used this cycle">Upgraded</span>');
    if (M.hasNoms() && !st.noms[j]) f.push('<span class="al-pill">No nominations</span>');
    return f.join(' ');
  }
  // Under the category badge: how many events count in that discipline this cycle
  function cycNote(j, d) {
    if (!M.brevet(j, d)) return '';
    var n = M.cycDisc(j, d);
    return '<small class="al-cyc" title="' + d + ' events that count, 2025–27">' + n + (n === 1 ? ' event' : ' events') + '</small>';
  }
  function jrow(j, tg) {
    var J1 = M.JM[j], al = M.allocOf(j), cyc = M.cycCount(j), mid;
    if (tg) {
      var p = tg.split('|'), e = p[0], d = p[1], ef = M.effect(j, e, d), c = M.clash(j, e, d);
      mid = '<td>' + cbadge(j, d) + cycNote(j, d) + '</td><td><div class="al-eff' + (ef.k === 1 ? ' k' : '') + '">' + esc(ef.long) + '</div>' + (c ? '<div class="al-wr">Clashes with ' + esc(c) + '</div>' : '') +
        (M.hasNoms() ? (M.nomFor(j, e, d) ? '<span class="al-pill s">Nominated</span> ' : '<span class="al-pill">Not nominated</span> ') : '') + (M.missed(j) ? '<span class="al-pill a">No event 25–26</span> ' : '') + (J1.away ? '<span class="al-pill a">Not available</span> ' : '') + tagPills(j).join(' ') + '</td>';
    } else mid = D.map(function (d) { return '<td>' + cbadge(j, d) + cycNote(j, d) + '</td>'; }).join('') + '<td class="fl">' + flags(j) + '</td>';
    return '<tr class="j' + (selJ === j ? ' sel' : '') + '" draggable="true" data-j="' + esc(j) + '"><td class="n">' + esc(J1.n) +
      '<small>' + (al.length ? al.map(function (a) { return esc(EM[a.e].sh) + ' ' + a.d + (a.res ? ' (reserve)' : '') + (a.rep ? ' ✓' : ''); }).join(', ') : 'Nothing in 2027') +
      M.allocOf(j, true).map(function (a) { return ', declined ' + esc(EM[a.e].sh) + ' ' + a.d; }).join('') + '</small>' + (tg ? '' : '<div class="fl-in">' + flags(j) + '</div>') + '</td>' +
      mid + '<td class="al-num" title="2027 events">' + M.evCount(j) + '</td><td class="al-num cy" title="Events that count, 2025–27. Each event once, however many disciplines">' + cyc + '</td></tr>';
  }
  function renderPanel() {
    var q = $('jq').value.trim().toLowerCase();
    if (target) {
      var p = target.split('|'), e = p[0], d = p[1], r = M.ruleFor(e, d), cur = st.alloc[target] || [];
      $('target').innerHTML = '<div class="al-tgt"><b>Choosing for ' + esc(EM[e].n) + ' · ' + d + '</b>' +
        (M.hasNoms() ? '<button class="al-f" type="button" id="btnNomOnly" aria-pressed="' + !!st.set.nomOnly + '">Nominated only</button>' : '') +
        '<button class="al-f" type="button" id="btnCancelT">Cancel</button></div>';
      $('sideTitle').textContent = 'Best fit first'; $('sideNote').textContent = 'Tap a judge to allocate';
      $('filters').innerHTML = '';
      var list = M.J.filter(function (j) { return j.b[d] && cur.indexOf(j.id) < 0 && (!q || j.n.toLowerCase().indexOf(q) > -1); });
      var pick = r ? list.filter(function (j) { return r.j.indexOf(j.id) > -1; }) : [];
      var rest = list.filter(function (j) { return pick.indexOf(j) < 0; }), hidden = 0;
      if (M.hasNoms() && st.set.nomOnly) { var before = rest.length; rest = rest.filter(function (j) { return M.nomFor(j.id, e, d); }); hidden = before - rest.length; }
      var by = function (a, b) { return M.score(b.id, e, d) - M.score(a.id, e, d); };
      pick.sort(by); rest.sort(by);
      var h = '<tr><th>Judge</th><th>' + d + '</th><th>If allocated</th><th title="2027 events">2027</th><th class="cy" title="Events that count, 2025–27. Each event once, however many disciplines">Cycle</th></tr>';
      if (pick.length) h += '<tr class="sec"><td colspan="5">Pick list: ' + esc(r.label) + '</td></tr>' + pick.map(function (j) { return jrow(j.id, target); }).join('');
      if (rest.length) h += '<tr class="sec"><td colspan="5">' + (pick.length ? 'Everyone else' : 'Judges') + ' with a ' + d + ' brevet</td></tr>' + rest.map(function (j) { return jrow(j.id, target); }).join('');
      if (hidden) h += '<tr class="sec"><td colspan="5">' + hidden + ' more with a ' + d + ' brevet didn\'t nominate. Turn off "Nominated only" to see them.</td></tr>';
      if (!pick.length && !rest.length && !hidden) h += '<tr class="sec"><td colspan="5">No judge matches.</td></tr>';
      $('judges').innerHTML = h;
      return;
    }
    $('target').innerHTML = '';
    $('sideTitle').textContent = 'Judges'; $('sideNote').textContent = 'Category · ✓ kept · −n events short';
    $('filters').innerHTML = FILTERS.filter(function (f) { return f[0] === 'nom' ? M.hasNoms() : f[0] === 'wait' ? jFilter === 'wait' || M.counts().yes + M.counts().no > 0 : true; }).map(function (f) {
      return '<button class="al-f" type="button" data-jf="' + f[0] + '" aria-pressed="' + (jFilter === f[0]) + '">' + f[1] + '</button>';
    }).join('') + R.TAGS.filter(function (t) { return jFilter === 'tag:' + t[0] || M.J.some(function (j) { return (j.tags || []).indexOf(t[0]) > -1; }); }).map(function (t) {
      return '<button class="al-f" type="button" data-jf="tag:' + t[0] + '" aria-pressed="' + (jFilter === 'tag:' + t[0]) + '">' + t[1] + '</button>';
    }).join('') + '<button class="al-f" type="button" id="btnAddJudge">+ Add judge</button>';
    var tests = {
      needs: function (j) { return M.needs(j.id); }, missed: function (j) { return M.missed(j.id); }, alloc: function (j) { return M.evCount(j.id); },
      none: function (j) { return !M.evCount(j.id); }, clash: function (j) { return M.judgeClashes(j.id).length; }, nom: function (j) { return st.noms[j.id]; },
      wait: function (j) { return M.allocOf(j.id).some(function (a) { return !a.rep; }); }
    };
    if (jFilter.indexOf('tag:') === 0) tests[jFilter] = function (j) { return (j.tags || []).indexOf(jFilter.slice(4)) > -1; };
    var rows = M.J.filter(function (j) { return (!q || j.n.toLowerCase().indexOf(q) > -1) && (!tests[jFilter] || tests[jFilter](j)); });
    $('judges').innerHTML = '<tr><th>Judge · 2027</th>' + D.map(function (d) { return '<th>' + d + '</th>'; }).join('') + '<th class="fl">Flags</th><th title="2027 events">2027</th><th class="cy" title="Events that count, 2025–27. Each event once, however many disciplines">Cycle</th></tr>' +
      (rows.map(function (j) { return jrow(j.id); }).join('') || '<tr class="sec"><td colspan="7">No judge matches.</td></tr>');
  }
  function renderDetail() {
    var el = $('detail');
    if (!selJ || !M.JM[selJ]) { el.classList.add('hidden'); return; }
    var j = M.JM[selJ], al = M.allocOf(selJ);
    el.classList.remove('hidden');
    var rows = D.filter(function (d) { return j.b[d]; }).map(function (d) {
      var hd = M.hist(selJ, d), ad = al.filter(function (a) { return a.d === d; }), k = M.keepStatus(selJ, d), n = M.nextStatus(selJ, d);
      return '<div class="al-dl"><div class="t"><span>' + d + ' · Cat ' + j.b[d] + '</span><span>' + (hd.filter(function (h) { return h.g; }).length + ad.filter(function (a) { return M.grp(a.e) && !a.res; }).length) + ' counted</span></div><div class="r">' +
        '<span>2025–26</span><span>' + (hd.length ? hd.map(function (x) { return esc(x.ev) + ' ' + x.y + (x.ap ? ' (appointed)' : '') + (x.g ? '' : " (doesn't count)"); }).join(', ') : 'None') + '</span>' +
        '<span>2027</span><span>' + (ad.length ? ad.map(function (a) { return esc(EM[a.e].n) + (a.res ? ' (reserve)' : M.grp(a.e) ? '' : " (doesn't count)") + (a.rep ? ' ✓' : ''); }).join(', ') : 'None yet') + '</span>' +
        '<span>Keep Cat ' + j.b[d] + '</span><span class="' + (k.none || k.met ? '' : 'al-short') + '">' + (k.none ? 'Nothing needed' : k.met ? 'Met' : esc(R.fmt(k.s))) + '</span>' +
        (n ? '<span>Cat ' + n.cat + '</span><span>' + (n.met ? 'Experience met' : esc(R.fmt(n.s))) + '</span>' : '') + '</div></div>';
    }).join('');
    var noms = st.noms[selJ] ? Object.keys(st.noms[selJ]).map(function (e) { var ds = st.noms[selJ][e]; return esc((EM[e] && EM[e].sh) || e) + (ds.indexOf('*') > -1 ? '' : ' ' + ds.join('/')); }).join(', ') : '';
    el.innerHTML = '<div class="al-sh-top"><h3>' + esc(j.n) + '</h3><button class="al-f al-edit" type="button" id="btnEditJudge">Edit</button><button class="al-x" type="button" id="btnCloseDet" aria-label="Close judge details">×</button></div>' +
      '<div>' + flags(selJ) + '</div>' + (j.note ? '<p class="ig-muted">' + esc(j.note) + '</p>' : '') +
      '<div class="al-nomline"><span class="ig-muted">' + (M.hasNoms() ? 'Nominated for: ' + (noms || 'nothing') : 'No nominations in yet') + '</span><button class="al-f" type="button" id="btnEditNoms">Nominations</button><button class="al-f" type="button" id="btnJHist">History</button></div>' + rows +
      '<p class="ig-muted">On the events: outlined slots suit ' + esc(first(j.n)) + (M.hasNoms() ? ' (bold outline nominated, faint not)' : '') + ', striped would clash, faded have no brevet.</p>';
  }

  /* ---------- side panel on phones ---------- */
  function openSide(on) { document.body.classList.toggle('al-side-open', !!on); }

  /* ---------- email ---------- */
  function today() { var d = new Date(); return d.getDate() + ' ' + R.MON[d.getMonth()] + ' ' + d.getFullYear(); }
  function stamp() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function mail() { return mailTab === 'plan' ? R.planSummary(M, today(), $('mailReps').checked) : R.summary(M, $('mailNoms').checked, today(), $('mailReps').checked); }
  function drawMail() {
    qsa('[data-mt]').forEach(function (b) { b.classList.toggle('on', b.dataset.mt === mailTab); });
    $('mailNoms').parentNode.classList.toggle('hidden', mailTab === 'plan');      // the plan always says who didn't nominate
    $('mailPrev').innerHTML = mail().html;
  }
  function openMail() { drawMail(); $('mailDialog').showModal(); }
  function copyRich() {
    var s = mail();
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([s.html], { type: 'text/html' }), 'text/plain': new Blob([s.text], { type: 'text/plain' }) })])
        .then(function () { status('Summary copied. Paste it into your email.'); }, copyPlain);
    } else copyPlain();
  }
  function copyPlain() {
    var s = mail();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s.text).then(function () { status('Summary copied as plain text.'); }, function () { status("<b>Couldn't copy.</b> Select the summary and copy it instead."); });
    else status("<b>Couldn't copy.</b> Select the summary and copy it instead.");
  }
  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  /* ---------- bringing data in ---------- */
  function takeImport(imp, withPlan) {
    if (register) pushUndo(true);
    register = imp.register; markChanged('register');
    if (withPlan) {
      st.alloc = imp.alloc; st.noms = imp.noms;
      st.set = imp.set ? Object.assign(R.defaultSet(), imp.set) : R.defaultSet();
      st.notes = imp.notes;
      markChanged('alloc'); markChanged('noms'); markChanged('set'); markChanged('notes');
    }
    rebuild();
    return dropUnknown();
  }
  // Takes judges who are no longer in the register off the events. Returns how many appointments went.
  function dropUnknown() {
    var n = 0;
    Object.keys(st.alloc).forEach(function (k) {
      var a = st.alloc[k].filter(function (j) { return M.JM[j]; });
      if (a.length === st.alloc[k].length) return;
      n += st.alloc[k].length - a.length;
      if (a.length) st.alloc[k] = a; else delete st.alloc[k];
      trimSlots(k);
    });
    st.set.rules.forEach(function (r) { r.j = r.j.filter(function (j) { return M.JM[j]; }); });
    Object.keys(st.noms).forEach(function (j) { if (!M.JM[j]) { delete st.noms[j]; markChanged('noms'); } });
    tidy();
    markChanged('set');
    if (n) markChanged('alloc');
    rebuild();
    return n;
  }
  function firstRun() {
    $('firstError').textContent = '';
    try { takeImport(R.readImport($('firstPaste').value), true); } catch (e) { $('firstError').textContent = e.message; return; }
    $('firstPaste').value = '';
    undoS = []; btns();
    show('app'); render(); scheduleSave(0);
    status('Brought in <b>' + M.J.length + '</b> judges. Saving it behind the password now.');
  }
  // A backup (or a register patch from Claude), chosen as a file or pasted. A backup asks what to restore first.
  function readBackup(txt) {
    var pat;
    $('regError').textContent = ''; $('restore').innerHTML = ''; REST = null;
    try {
      if (/"judgle-alloc-patch"/.test(txt)) pat = R.readPatch(txt, register); else REST = R.readImport(txt);
    } catch (e) { $('regError').textContent = e.message; return; }
    if (pat) {
      pushUndo(true);
      register = pat.register; markChanged('register'); rebuild();
      $('regPaste').value = ''; $('setupDialog').close();
      render(); scheduleSave(0);
      status('Judges updated: ' + pat.done.map(esc).join('; ') + '.');
      return;
    }
    var n = Object.keys(REST.alloc).reduce(function (t, k) { return t + REST.alloc[k].length; }, 0);
    $('restore').innerHTML = '<p><b>' + REST.register.judges.length + ' judge' + (REST.register.judges.length === 1 ? '' : 's') + (REST.plan ? ', ' + n + ' allocation' + (n === 1 ? '' : 's') : '') + '</b>' + (REST.register.asOf ? ' <span class="ig-muted">as of ' + esc(REST.register.asOf) + '</span>' : '') + '. What should it replace?</p><div class="ig-row al-row">' +
      (REST.plan ? '<button class="ig-btn ig-primary" type="button" id="btnRestAll">Everything</button>' : '') + '<button class="ig-btn" type="button" id="btnRestReg">Judges only</button></div>';
  }
  function restoreBackup(all) {
    var gone = takeImport(REST, all);
    REST = null; $('restore').innerHTML = ''; $('regPaste').value = ''; $('setupDialog').close();
    render(); scheduleSave(0);
    status('Restored <b>' + M.J.length + '</b> judges' + (all ? ', with their allocations, nominations, pick lists and notes' : '') + '.' +
      (gone ? ' <b>' + gone + '</b> allocation' + (gone > 1 ? 's' : '') + ' removed, as the judge isn\'t in the backup.' : '') + ' Undo puts it back.');
  }

  /* ---------- one judge's nominations ---------- */
  function openNoms(id) {
    var j = M.JM[id], n = st.noms[id];
    NF = id;
    $('nfTitle').textContent = j.n;
    $('nfFirst').classList.toggle('hidden', M.hasNoms());
    $('nfRows').innerHTML = R.nomBoxes(j, n).filter(function (r) { return r.boxes.length; }).map(function (r) {
      var on = M.allocOf(id).filter(function (a) { return a.e === r.e; }).map(function (a) { return a.d + (a.res ? ' reserve' : ''); }).concat(M.allocOf(id, true).filter(function (a) { return a.e === r.e; }).map(function (a) { return a.d + ' (declined)'; }));
      return '<div class="al-nfrow"><div><b>' + esc(EM[r.e].n) + '</b><small>' + R.dates(EM[r.e]) + (on.length ? ' · on the plan: ' + esc(on.join(', ')) : '') + '</small></div><div class="al-nfbox">' +
        r.boxes.map(function (b) { return '<label class="ig-check"><input type="checkbox" data-nf="' + r.e + '|' + b.d + '"' + (b.on ? ' checked' : '') + '> ' + b.d + '</label>'; }).join('') + '</div></div>';
    }).join('') || '<p class="ig-muted">They have no brevets yet. Add one under Edit first.</p>';
    $('nomDialog').showModal();
    $('nomDialog').scrollTop = 0;
  }
  function saveNoms() {
    var on = {}, id = NF, old = st.noms[id] || null, now;
    if (!M.JM[id]) { $('nomDialog').close(); return; }
    qsa('[data-nf]').forEach(function (c) { if (c.checked) on[c.dataset.nf] = true; });
    now = R.nomsFromBoxes(M.JM[id], old, on);
    $('nomDialog').close();
    if (JSON.stringify(now) === JSON.stringify(old)) return;
    pushUndo(true);
    if (now) st.noms[id] = now; else delete st.noms[id];
    changed.judges[id] = 1;
    markChanged('noms'); rebuild(); render();
    var out = M.hasNoms() ? M.allocOf(id).filter(function (a) { return !M.nomFor(id, a.e, a.d); }) : [];
    status('Nominations saved for <b>' + esc(nm(id)) + '</b>.' + (out.length ? ' <b>Still allocated without a nomination: ' + out.map(function (a) { return esc(EM[a.e].sh) + ' ' + a.d; }).join(', ') + '.</b>' : ''));
  }

  /* ---------- editing a judge ---------- */
  function openJudge(id) {
    var j = id ? M.JM[id] : { n: '', em: [], b: {}, note: '' };
    JF = { id: id || null, rows: id ? R.eventRows(M.hist(id)) : [] };
    $('jfTitle').textContent = id ? 'Edit judge' : 'Add a judge';
    $('jfName').value = j.n; $('jfEmail').value = (j.em || []).join(', '); $('jfNote').value = j.note || '';
    $('jfTags').innerHTML = R.TAGS.map(function (t) { return '<label class="ig-check"><input type="checkbox" data-jt="' + t[0] + '"' + ((j.tags || []).indexOf(t[0]) > -1 ? ' checked' : '') + '> ' + t[1] + '</label>'; }).join('');
    $('jfAway').checked = !!j.away; $('jfUp').checked = !!j.up;
    $('jfBrevets').innerHTML = D.map(function (d) {
      return '<label>' + d + '<select class="ig-select" data-jb="' + d + '">' + [0, 1, 2, 3, 4].map(function (c) {
        return '<option value="' + c + '"' + ((j.b[d] || 0) === c ? ' selected' : '') + '>' + (c ? 'Cat ' + c : 'None') + '</option>';
      }).join('') + '</select></label>';
    }).join('');
    var names = uniq(M.H.map(function (h) { return h.ev; })).sort();
    $('jfEvNames').innerHTML = names.map(function (x) { return '<option value="' + esc(x) + '"></option>'; }).join('');
    $('jfError').textContent = '';
    $('btnJfDelete').classList.toggle('hidden', !id);
    resetSure($('btnJfDelete'));
    drawPast();
    $('judgeDialog').showModal();
    $('judgeDialog').scrollTop = 0;
  }
  function drawPast() {
    $('jfEvents').innerHTML = JF.rows.map(function (r, i) {
      var years = uniq(R.PAST_YEARS.concat(r.y || [])).sort();
      return '<div class="al-past" data-row="' + i + '"><input class="ig-input" type="text" list="jfEvNames" maxlength="80" data-pe="ev" value="' + esc(r.ev) + '" placeholder="Event name" aria-label="Event name">' +
        '<button class="al-x" type="button" data-pdel="' + i + '" aria-label="Remove ' + esc(r.ev || 'this event') + '">×</button><div class="al-pastrow">' +
        '<select class="ig-select" data-pe="y" aria-label="Year">' + years.map(function (y) { return '<option' + (y === r.y ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select>' +
        '<select class="ig-select" data-pe="g" aria-label="How it counts">' + [1, 2, 3, 4, 0].map(function (g) { return '<option value="' + g + '"' + (g === r.g ? ' selected' : '') + '>' + (g ? 'Group ' + g : "Doesn't count") + '</option>'; }).join('') + '</select>' +
        D.map(function (d) { return '<label class="ig-check"><input type="checkbox" data-pd="' + d + '"' + (r.d[d] ? ' checked' : '') + '> ' + d + '</label>'; }).join('') + '</div></div>';
    }).join('') || '<p class="ig-muted">None yet.</p>';
  }
  function readPast() {
    qsa('.al-past', $('jfEvents')).forEach(function (el) {
      var r = JF.rows[+el.dataset.row];
      r.ev = el.querySelector('[data-pe="ev"]').value; r.y = +el.querySelector('[data-pe="y"]').value; r.g = +el.querySelector('[data-pe="g"]').value;
      qsa('[data-pd]', el).forEach(function (c) { var d = c.dataset.pd; if (!c.checked) delete r.d[d]; else if (!r.d[d]) r.d[d] = { ap: false }; });
    });
  }
  function saveJudgeForm() {
    readPast();
    var b = {}, out, id = JF.id, bad;
    qsa('[data-jb]').forEach(function (s) { b[s.dataset.jb] = +s.value; });
    if (id) bad = M.allocOf(id).concat(M.allocOf(id, true)).filter(function (a) { return !b[a.d]; })[0];
    if (bad) { $('jfError').textContent = 'They are on ' + EM[bad.e].n + ' ' + bad.d + ' in 2027. Take them off that first, or keep the ' + bad.d + ' brevet.'; return; }
    try {
      out = R.saveJudge(register, id, { n: $('jfName').value, em: $('jfEmail').value, b: b, up: $('jfUp').checked, away: $('jfAway').checked, tags: qsa('[data-jt]').filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.jt; }), note: $('jfNote').value, rows: JF.rows });
    } catch (e) { $('jfError').textContent = e.message; return; }
    pushUndo(true);
    register = out.register; register.asOf = today();
    // A brevet that has gone also comes off the pick lists.
    st.set.rules.forEach(function (r) { if (!b[r.d] && r.j.indexOf(out.id) > -1) { r.j = r.j.filter(function (x) { return x !== out.id; }); markChanged('set'); } });
    $('judgeDialog').close();
    markChanged('register'); rebuild();
    selJ = out.id; selChip = null; changed.judges[out.id] = 1;
    if (!id) { jFilter = 'all'; $('jq').value = ''; }
    render();
    var row = document.querySelector('tr.j[data-j="' + out.id + '"]'); if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
    status((id ? 'Saved ' : 'Added ') + '<b>' + esc(nm(out.id)) + '</b>.');
  }
  function deleteJudge() {
    var id = JF.id, name = nm(id), n = M.allocOf(id).length;
    pushUndo(true);
    register = R.dropJudge(register, id); register.asOf = today();
    selJ = null; selChip = null;
    markChanged('register'); rebuild(); dropUnknown();
    $('judgeDialog').close(); render();
    status('Deleted <b>' + esc(name) + '</b>' + (n ? ' and took them off ' + n + ' event' + (n > 1 ? 's' : '') : '') + '. Undo brings them back.');
  }
  // A button that needs a second tap within 3 seconds. Returns true on the second.
  function sure(t, again) {
    if (t.dataset.sure) { resetSure(t); return true; }
    t.dataset.sure = t.textContent; t.textContent = again;
    setTimeout(function () { resetSure(t); }, 3000);
    return false;
  }
  function resetSure(t) { if (t.dataset.sure) { t.textContent = t.dataset.sure; delete t.dataset.sure; } }

  /* ---------- nominations ---------- */
  function startImport(rows, label) {
    var sheet = R.readSheet(rows);
    if (!sheet) { $('imp').innerHTML = '<p class="al-error">No rows found. Check that the heading row is included.</p>'; return; }
    IMP = { sheet: sheet, label: label, manual: {} }; renderImport();
  }
  function renderImport() {
    var res = R.readNominations(IMP.sheet, M.J, IMP.manual), sheet = IMP.sheet;
    var opts = [['skip', 'Ignore'], ['name', 'Name'], ['first', 'First name'], ['last', 'Last name'], ['email', 'Email'], ['multi', 'Several events in one column']].concat(E.map(function (e) { return ['ev:' + e.id, e.n]; }));
    var matched = res.filter(function (r) { return r.j; }), un = res.filter(function (r) { return !r.j && (r.name || r.email); });
    var cols = sheet.head.map(function (h, i) { return { h: h, i: i, s: sheet.body.map(function (r) { return r[i]; }).filter(function (v) { return String(v == null ? '' : v).trim(); })[0] }; })
      .filter(function (c) { return sheet.roles[c.i] !== 'skip' || c.s; });
    var open = !sheet.roles.some(function (r) { return r.indexOf('ev:') === 0 || r === 'multi'; });
    $('imp').innerHTML = '<h3>' + esc(IMP.label) + ': ' + sheet.body.length + ' rows, ' + matched.length + ' matched</h3>' +
      '<details' + (open ? ' open' : '') + '><summary>Check what each column holds</summary><div class="ig-table-wrap"><table class="al-tb"><tr><th>Column</th><th>Example</th><th>Reads as</th></tr>' +
      cols.map(function (c) {
        return '<tr><td>' + esc(c.h) + '</td><td>' + esc(String(c.s == null ? '' : c.s).slice(0, 80)) + '</td><td><select data-role="' + c.i + '" aria-label="What ' + esc(c.h) + ' holds">' +
          opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (sheet.roles[c.i] === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></td></tr>';
      }).join('') + '</table></div></details>' +
      (un.length ? '<p class="al-error">' + un.length + ' row' + (un.length > 1 ? 's' : '') + " didn't match a judge. Choose who each is, or leave as not a judge.</p>" +
        un.map(function (r) {
          return '<div class="al-grp"><span>' + esc(r.name || r.email) + '</span><select data-man="' + r.ri + '" aria-label="Judge for ' + esc(r.name || r.email) + '"><option value="">Not a judge</option>' +
            M.J.map(function (j) { return '<option value="' + esc(j.id) + '">' + esc(j.n) + '</option>'; }).join('') + '</select></div>';
        }).join('') : '') +
      '<div class="ig-table-wrap"><table class="al-tb"><tr><th>Judge</th><th>Nominated for</th></tr>' + matched.map(function (r) {
        return '<tr><td>' + esc(nm(r.j)) + '</td><td>' + (Object.keys(r.nom).map(function (id) { var ds = r.nom[id]; return esc(EM[id].n) + ' ' + (ds.indexOf('*') > -1 ? '(any)' : ds.join(', ')); }).join('; ') || '<span class="al-error">Nothing read</span>') + '</td></tr>';
      }).join('') + '</table></div>' +
      (M.hasNoms() ? changesHtml(R.nomChanges(M.J, st.noms, R.nominationsFrom(res))) : '') +
      '<div class="ig-row al-row"><button class="ig-btn ig-primary" type="button" id="btnApplyImp">Use these nominations</button><button class="ig-btn" type="button" id="btnCancelImp">Cancel</button></div>';
  }
  // What the new list changes, so a nomination added or withdrawn by hand isn't lost without noticing.
  function changesHtml(list) {
    if (!list.length) return '<p><b>Same as the nominations already here.</b></p>';
    return '<h3>What changes</h3><div class="ig-table-wrap"><table class="al-tb"><tr><th>Judge</th><th>Added</th><th>Removed</th></tr>' + list.map(function (x) {
      return '<tr><td>' + esc(nm(x.j)) + '</td><td>' + esc(x.add.join(', ')) + '</td><td class="al-short">' + esc(x.drop.join(', ')) + '</td></tr>';
    }).join('') + '</table></div>';
  }
  function applyImport() {
    pushUndo(true);
    st.noms = R.nominationsFrom(R.readNominations(IMP.sheet, M.J, IMP.manual));
    st.set.nomOnly = true;
    IMP = null; $('imp').innerHTML = '';
    rebuild(); markChanged('noms'); markChanged('set'); renderNoms(); render();
    status('Nominations saved for <b>' + Object.keys(st.noms).length + '</b> judges. Allocated judges who weren\'t nominated now have a dashed outline.');
  }
  function readNomFile(f) {
    $('nomFileName').textContent = f.name;
    var fail = function (e) { $('imp').innerHTML = '<p class="al-error">' + esc(e && e.message || "That file couldn't be read.") + ' Try saving it as CSV, or paste the rows.</p>'; };
    if (/\.(csv|tsv|txt)$/i.test(f.name)) { f.text().then(function (t) { startImport(R.parseCSV(t), f.name); }, fail); return; }
    f.arrayBuffer().then(function (b) { return window.XlsxLite.read(b); }).then(function (rows) { startImport(rows, f.name); }, fail);
  }
  function renderNoms() {
    var n = Object.keys(st.noms).length;
    $('nomSum').textContent = n ? n + ' judges have nominations.' : 'No nominations yet.';
    $('nomTable').innerHTML = n ? '<tr><th>Event</th><th>Nominated</th></tr>' + E.map(function (e) {
      return e.d.map(function (d) {
        var l = M.J.filter(function (j) { return M.nomFor(j.id, e.id, d); });
        return '<tr><td>' + esc(e.n) + ' ' + d + '</td><td>' + (l.length ? l.map(function (j) { return esc(j.n) + (j.b[d] ? '' : ' (no ' + d + ' brevet)'); }).join(', ') : 'None') + '</td></tr>';
      }).join('');
    }).join('') : '';
    $('btnClearNoms').classList.toggle('hidden', !n);
  }
  function renderRules() {
    $('rules').innerHTML = st.set.rules.map(function (r, i) {
      return '<div class="al-rule"><label class="ig-check"><input type="checkbox" data-ron="' + i + '"' + (r.on ? ' checked' : '') + '> <b>' + esc(r.label) + '</b></label>' +
        '<div class="ig-muted">' + r.ev.map(function (id) { return esc(EM[id].n); }).join(', ') + '</div><div class="al-who">' +
        M.J.filter(function (j) { return j.b[r.d]; }).map(function (j) { return '<button class="al-f" type="button" data-rj="' + i + '|' + esc(j.id) + '" aria-pressed="' + (r.j.indexOf(j.id) > -1) + '">' + esc(j.n) + '</button>'; }).join('') + '</div></div>';
    }).join('') + '<button class="ig-btn" type="button" id="btnResetRules">Clear pick lists</button>';
    $('link').checked = !!st.set.link;
    $('groups').innerHTML = E.map(function (e) {
      return '<div class="al-grp"><span><b>' + esc(e.n) + '</b> <span class="ig-muted">' + R.dates(e) + (M.grp(e.id) !== e.g ? ' · changed' : '') + '</span></span><select class="ig-select" data-g="' + e.id + '" aria-label="How ' + esc(e.n) + ' counts">' +
        [[1, 'Group 1'], [2, 'Group 2'], [3, 'Group 3'], [4, 'Group 4'], [0, "Doesn't count"]].map(function (o) { return '<option value="' + o[0] + '"' + (M.grp(e.id) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>';
    }).join('');
  }
  function setupTab(t) {
    qsa('[data-tab]').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === t); });
    ['noms', 'rules', 'hist', 'data'].forEach(function (x) { $('tab-' + x).classList.toggle('hidden', x !== t); });
    if (t === 'noms') renderNoms();
    if (t === 'rules') renderRules();
    if (t === 'hist') loadHistory();
    if (t === 'data') { REST = null; $('restore').innerHTML = ''; $('regError').textContent = ''; }
    if (t === 'data') $('regAsOf').textContent = register && register.asOf ? 'Register as of ' + register.asOf + ', ' + M.J.length + ' judges.' : M.J.length + ' judges.';
  }

  /* ---------- history: every saved change, newest first (kept by the proxy) ---------- */
  var LOG = null;
  function loadHistory() {
    LOG = null;
    $('histList').innerHTML = '<p class="ig-muted">Loading…</p>';
    api('/alloc/log').then(function (r) { LOG = (r.log || []).slice().reverse(); renderHistory(); }, function (e) {
      $('histList').innerHTML = '<p class="al-error">' + (e.status ? esc(e.message) : "Can't load the history without a connection.") + '</p>';
    });
  }
  function renderHistory() {
    if (!LOG) return;
    var q = $('histQ').value.trim().toLowerCase(), day = '';
    $('histList').innerHTML = LOG.map(function (x) {
      var lines = x.t.filter(function (l) { return !q || l.toLowerCase().indexOf(q) > -1; });
      if (!lines.length) return '';
      var d = new Date(x.at), dt = d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), head = dt === day ? '' : '<h3>' + esc(dt) + '</h3>';
      day = dt;
      return head + '<div class="al-hist"><span class="ig-muted">' + esc(d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })) + (x.by ? ' · ' + esc(x.by) : '') + '</span><ul>' +
        lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul></div>';
    }).join('') || '<p class="ig-muted">' + (q ? 'Nothing in the history matches.' : 'Nothing yet. Changes from now on are listed here.') + '</p>';
  }

  /* ---------- clicks ---------- */
  function setTarget(k) {
    target = k;
    if (k) { selChip = null; var p = k.split('|'); status('Choosing for <b>' + esc(EM[p[0]].n) + ' ' + p[1] + '</b>: tap a judge in the list, or drag one here. Esc cancels.'); openSide(true); }
    render();
    if (k) $('judges').parentNode.scrollTop = 0;
  }
  function cancelTarget() {
    if (target && st.set.slots[target] && nMains(target) < st.set.slots[target]) { trimSlots(target); markChanged('set'); }
    target = null; status('Ready.'); openSide(false); render();
  }
  function selectJudge(j) {
    selJ = selJ === j ? null : j; selChip = null;
    status(selJ ? '<b>' + esc(nm(selJ)) + '</b> selected. Tap <b>+ Put here</b> on a slot, or drag them.' : 'Ready.');
    render();
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('button, tr.j, .al-chip');
    if (!t) return;
    if (t.hasAttribute('data-close')) { t.closest('dialog').close(); return; }
    var ds = t.dataset;
    if (ds.mv) { moveTo(ds.mv); return; }
    if (ds.sw) { var w = ds.sw.split('|'); moveTo(w[0] + '|' + w[1], w[2]); return; }
    if (ds.un) { var u = ds.un.split('|'); removeJ(u[0], u[1], u[2]); return; }
    if (ds.note) { openNote(ds.note); return; }
    if (ds.ch || ds.more) {
      var k = ds.ch || ds.more, p = k.split('|');
      if (ds.ch && selJ && !target) { assign(p[0], p[1], selJ); return; }
      if (target === k) { cancelTarget(); return; }
      if (ds.more) { st.set.slots[k] = M.slotsOf(k) + 1; }
      setTarget(k); return;
    }
    if (t.matches('tr.j')) {
      var j = t.dataset.j;
      if (target) {
        var tp = target.split('|'), tk = target; target = null;
        assign(tp[0], tp[1], j);
        if (st.set.slots[tk] && nMains(tk) < st.set.slots[tk]) { trimSlots(tk); markChanged('set'); render(); }
        openSide(false); return;
      }
      selectJudge(j); return;
    }
    if (t.matches('.al-chip')) {
      var ck = t.dataset.chip;
      if (moving) { if (ck === selChip) stopMoving(); else { var mp = ck.split('|'); moveTo(mp[0] + '|' + mp[1], mp[2]); } return; }
      selChip = selChip === ck ? null : ck; selJ = selChip ? ck.split('|')[2] : null; target = null;
      if (selChip) { var cp = ck.split('|'); status(describe(cp[2], cp[0], cp[1]) + ' · Delete removes'); }
      render(); return;
    }
    if (ds.why) { openWhy(ds.why); return; }
    if (ds.mt) { mailTab = ds.mt; drawMail(); return; }
    if (ds.rep) { setReply(ds.rep); return; }
    if (ds.pdel) { readPast(); JF.rows.splice(+ds.pdel, 1); drawPast(); return; }
    if (ds.jf) { jFilter = ds.jf; renderPanel(); return; }
    if (ds.tab) { setupTab(ds.tab); return; }
    if (ds.rj) { var rp = ds.rj.split('|'), rule = st.set.rules[+rp[0]]; pushUndo(true); rule.j = rule.j.indexOf(rp[1]) > -1 ? rule.j.filter(function (x) { return x !== rp[1]; }) : rule.j.concat(rp[1]); markChanged('set'); rebuild(); renderRules(); render(); return; }
    switch (t.id) {
      case 'btnMove': moving = true; status('Moving <b>' + esc(nm(selJ)) + '</b>: tap a free place, or a name to swap. Esc cancels.'); render(); break;
      case 'btnMoveCancel': stopMoving(); break;
      case 'btnCancelT': cancelTarget(); break;
      case 'btnNomOnly': st.set.nomOnly = !st.set.nomOnly; markChanged('set'); renderPanel(); break;
      case 'btnCloseDet': selJ = null; selChip = null; render(); break;
      case 'btnCloseSide': if (target) cancelTarget(); else openSide(false); break;
      case 'btnJudges': openSide(!document.body.classList.contains('al-side-open')); break;
      case 'btnSuggest': suggest(); break;
      case 'btnUndo': undo(); break;
      case 'btnRedo': redo(); break;
      case 'btnEmail': openMail(); break;
      case 'btnSetup': $('histQ').value = ''; setupTab('noms'); $('setupDialog').showModal(); break;
      case 'btnCopyRich': copyRich(); break;
      case 'btnCopyText': copyPlain(); break;
      case 'btnMailFile': download((mailTab === 'plan' ? 'judge-plan-2027-' : 'judge-allocations-2027-') + stamp() + '.html', '<!DOCTYPE html><html><head><meta charset="utf-8"><title>2027 judge allocations</title></head><body>' + mail().html + '</body></html>', 'text/html'); break;
      case 'btnNomPaste': startImport(R.parseCSV($('nomPaste').value), 'Pasted rows'); break;
      case 'btnApplyImp': applyImport(); break;
      case 'btnCancelImp': IMP = null; $('imp').innerHTML = ''; break;
      case 'btnClearNoms':
        if (t.dataset.sure) { pushUndo(true); st.noms = {}; rebuild(); markChanged('noms'); renderNoms(); render(); delete t.dataset.sure; t.textContent = 'Clear nominations'; }
        else { t.dataset.sure = '1'; t.textContent = 'Tap again to clear'; setTimeout(function () { delete t.dataset.sure; t.textContent = 'Clear nominations'; }, 3000); }
        break;
      case 'btnResetRules': pushUndo(true); st.set.rules = R.defaultSet().rules; markChanged('set'); rebuild(); renderRules(); render(); break;
      case 'btnFirst': firstRun(); break;
      case 'btnReg': readBackup($('regPaste').value); break;
      case 'btnRestAll': restoreBackup(true); break;
      case 'btnRestReg': restoreBackup(false); break;
      case 'btnAddJudge': openJudge(null); break;
      case 'btnJHist': $('histQ').value = nm(selJ); setupTab('hist'); $('setupDialog').showModal(); break;
      case 'btnEditNoms': openNoms(selJ); break;
      case 'btnNfSave': saveNoms(); break;
      case 'btnNfNone': qsa('[data-nf]').forEach(function (c) { c.checked = false; }); break;
      case 'btnEditJudge': openJudge(selJ); break;
      case 'btnJfSave': saveJudgeForm(); break;
      case 'btnJfDelete': if (sure(t, M.allocOf(JF.id).length ? 'Tap again: also leaves ' + M.allocOf(JF.id).length + ' in 2027' : 'Tap again to delete')) deleteJudge(); break;
      case 'btnPastAdd': readPast(); JF.rows.push({ ev: '', y: R.PAST_YEARS[R.PAST_YEARS.length - 1], g: 2, d: {} }); drawPast(); break;
      case 'btnBackup': download('judge-allocation-backup-' + stamp() + '.json', JSON.stringify({ kind: 'judgle-alloc-import', v: 1, register: register, alloc: st.alloc, noms: st.noms, set: st.set, notes: st.notes }), 'application/json'); break;
      case 'btnClearAll':
        if (t.dataset.sure) { commit(function () { st.alloc = {}; }, 'Cleared all allocations. Undo brings them back.'); $('setupDialog').close(); }
        else { t.dataset.sure = '1'; t.textContent = 'Tap again to clear'; setTimeout(function () { delete t.dataset.sure; t.textContent = 'Clear all allocations'; }, 3000); }
        break;
      case 'btnSignOut':
        $('setupDialog').close(); cacheClear(); register = null; st = { alloc: {}, noms: {}, set: R.defaultSet(), notes: {} }; plan = { revs: {}, at: '', by: '' }; dirty = {}; known = {}; LOG = null; $('histList').innerHTML = ''; M = null;
        signedOut('Signed out. The plan has been cleared from this device.'); break;
      case 'btnWhySave': saveWhy(); break;
      case 'btnNoteSave': saveNote($('noteText').value); break;
      case 'btnNoteDelete': $('noteText').value = ''; $('noteText').focus(); t.classList.add('hidden'); break;
      case 'btnKeepMine': resolve(true); break;
      case 'btnTakeTheirs': resolve(false); break;
    }
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target, ds = t.dataset;
    if (ds.pe === 'ev') {      // a known event brings its group with it
      var known = M.H.filter(function (h) { return h.ev === t.value; })[0];
      if (known) t.closest('.al-past').querySelector('[data-pe="g"]').value = known.g;
      return;
    }
    if (ds.role !== undefined) { IMP.sheet.roles[+ds.role] = t.value; renderImport(); return; }
    if (ds.man !== undefined) { IMP.manual[+ds.man] = t.value || null; renderImport(); return; }
    if (ds.ron !== undefined) { pushUndo(true); st.set.rules[+ds.ron].on = t.checked; markChanged('set'); rebuild(); render(); return; }
    if (ds.g) { var v = +t.value; pushUndo(true); if (v === EM[ds.g].g) delete st.set.groups[ds.g]; else st.set.groups[ds.g] = v; markChanged('set'); rebuild(); renderRules(); render(); return; }
    if (t.id === 'link') { pushUndo(true); st.set.link = t.checked; markChanged('set'); return; }
    if (t.id === 'mailNoms' || t.id === 'mailReps') { drawMail(); return; }
    if ((t.id === 'regFile' || t.id === 'firstFile') && t.files[0]) {
      var first1 = t.id === 'firstFile';
      t.files[0].text().then(function (x) { if (first1) { $('firstPaste').value = x; firstRun(); } else readBackup(x); },
        function () { $(first1 ? 'firstError' : 'regError').textContent = "That file couldn't be read."; });
      t.value = ''; return;
    }
    if (t.id === 'nomFile' && t.files[0]) { readNomFile(t.files[0]); t.value = ''; }
  });
  $('jq').addEventListener('input', renderPanel);
  $('histQ').addEventListener('input', renderHistory);
  $('btnKeepMine').closest('dialog').addEventListener('cancel', function (e) { e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(tag) || !M || $('app').classList.contains('hidden')) return;
    if (e.key === 'Escape') { if (target) cancelTarget(); else if (selJ || selChip) { selJ = null; selChip = null; status('Ready.'); render(); } else openSide(false); return; }
    var mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selChip) { e.preventDefault(); var p = selChip.split('|'); removeJ(p[0], p[1], p[2]); return; }
    if (e.key === '/') { e.preventDefault(); $('jq').focus(); }
  });

  /* ---------- drag and drop (mouse; on phones, tap to choose) ---------- */
  document.addEventListener('dragstart', function (e) {
    var c = e.target.closest && e.target.closest('.al-chip'), r = e.target.closest && e.target.closest('tr.j');
    if (c) { var p = c.dataset.chip.split('|'); drag = { j: p[2], from: p[0] + '|' + p[1] }; }
    else if (r) drag = { j: r.dataset.j };
    else return;
    e.dataTransfer.effectAllowed = 'copyMove';
    try { e.dataTransfer.setData('text/plain', drag.j); } catch (x) {}
    selJ = drag.j;
    qsa('.al-cell[data-cell]').forEach(function (td) { var k = td.dataset.cell.split('|'); td.className = 'al-cell' + cellClass(k[0], k[1]); });
  });
  document.addEventListener('dragover', function (e) {
    var td = e.target.closest && e.target.closest('.al-cell[data-cell]');
    if (!td || !drag) return;
    e.preventDefault();
    var copy = e.ctrlKey || e.metaKey || e.altKey;
    e.dataTransfer.dropEffect = drag.from && !copy ? 'move' : 'copy';
    if (td.classList.contains('over')) return;
    qsa('.al-cell.over').forEach(function (x) { x.classList.remove('over'); });
    td.classList.add('over');
    var k = td.dataset.cell.split('|'), onto = e.target.closest('.al-chip');
    var swap = onto && onto.dataset.chip.split('|')[2] !== drag.j;
    status(!can(drag.j, k[1]) ? '<b>' + esc(nm(drag.j)) + ' has no ' + k[1] + ' brevet.</b>' : (swap ? (drag.from ? 'Swap · ' : 'Replace · ') : copy ? 'Copy · ' : '') + describe(drag.j, k[0], k[1], { from: drag.from && !copy ? drag.from : null, onto: swap ? onto.dataset.chip.split('|')[2] : null }));
  });
  document.addEventListener('dragleave', function (e) {
    var td = e.target.closest && e.target.closest('.al-cell.over');
    if (td && !td.contains(e.relatedTarget)) td.classList.remove('over');
  });
  document.addEventListener('drop', function (e) {
    var td = e.target.closest && e.target.closest('.al-cell[data-cell]');
    if (!td || !drag) return;
    e.preventDefault(); td.classList.remove('over');
    var to = td.dataset.cell, k = to.split('|'), onto = e.target.closest('.al-chip');
    var ontoJ = onto ? onto.dataset.chip.split('|')[2] : null, copy = e.ctrlKey || e.metaKey || e.altKey, d = drag;
    drag = null; selJ = null; target = null;
    if (d.from === to && !ontoJ) { render(); return; }
    if (d.from) move(d.from, to, d.j, copy, ontoJ && ontoJ !== d.j ? ontoJ : null);
    else if (ontoJ && ontoJ !== d.j) {
      if (!can(d.j, k[1])) { noBrevet(d.j, k[1]); render(); return; }
      commit(function () { var a = (st.alloc[to] || []).filter(function (x) { return x !== d.j; }); a[a.indexOf(ontoJ)] = d.j; st.alloc[to] = a; setRes(to + '|' + d.j, st.set.res[to + '|' + ontoJ]); }, 'Replaced ' + esc(nm(ontoJ)) + ' · ' + describe(d.j, k[0], k[1], { onto: ontoJ }));
    } else assign(k[0], k[1], d.j);
  });
  document.addEventListener('dragend', function () {
    qsa('.al-cell.over').forEach(function (x) { x.classList.remove('over'); });
    if (drag) { drag = null; selJ = null; render(); }
  });

  /* ---------- sign-in ---------- */
  $('signinForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var pw = $('pw').value, name = $('who').value.trim().slice(0, 40), remember = $('remember').checked;
    $('signinError').textContent = '';
    if (!base) { $('signinError').textContent = 'No proxy address is set for this site.'; return; }
    setSync('wait', 'Signing in…');
    api('/alloc/signin', { name: name, remember: remember }, pw).then(function (d) {
      auth = SI.save(KEYS.allocSignin, { token: d.token, name: d.name, expires: d.expires }, remember);
      $('pw').value = '';
      var c = cacheLoad();
      if (c) { plan = c.plan; register = c.register; st = c.st; dirty = c.dirty || {}; known = c.known || clone(Object.assign({}, st, { register: register })); rebuild(); show('app'); render(); }
      return pull(true);
    }).catch(function (e) {
      setSync('', 'Not signed in');
      $('signinError').textContent = e.status === 401 ? 'That password is not right.' : e.status === 429 ? e.message :
        e.status === 501 ? 'The allocation password hasn\'t been set up yet (ALLOC_PASSWORD in Cloudflare).' : 'Could not sign in: ' + e.message;
    });
  });

  /* ---------- start ---------- */
  function start() {
    auth = SI.load(KEYS.allocSignin);
    if (!auth) { cacheClear(); show('signin'); return; }
    var c = cacheLoad();
    if (c) {
      plan = c.plan || plan; register = c.register; st = c.st || st; dirty = c.dirty || {}; known = c.known || clone(Object.assign({}, st, { register: register }));
      rebuild(); show('app'); render();
      setSync(Object.keys(dirty).length ? 'wait' : 'ok', Object.keys(dirty).length ? 'Unsaved changes' : 'Checking…');
    } else { show('none'); setSync('wait', 'Loading…'); }
    pull(true);
  }
  setInterval(function () { if (!document.hidden && auth && !inflight && !conflict && !Object.keys(dirty).length) pull(); }, POLL_MS);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && auth && !inflight && !conflict) { if (Object.keys(dirty).length) save(); else pull(); } });
  window.addEventListener('online', function () { if (auth) save(); });
  window.addEventListener('resize', function () { if (wide()) openSide(false); });
  start();
})();
