/* ==========================================================================
   ATHLETE DATA LOADER - shared by the Athlete Dashboard (athlete.html) and the Squads and teams view on AGC
   Qualification (qualify.html). Loads the events editors chose for the dashboard: Sporttech events through the proxy
   (finished events kept on this device in IndexedDB) and WGYM results books (data/events/).

   Needs js/integrity-rules.js and js/qualify-rules.js (QualifyRules: QUERY, sporttechUrl) loaded first.
   CACHE_V follows the proxy's event copy version (worker.js SLIM_VERSION): bump both together.
   ========================================================================== */
(function (root) {
  'use strict';
  var Q = root.QualifyRules;
  var CACHE_V = 'v5';

  // base: the proxy address (JudgleSporttech.proxyBase()).
  function create(base) {
    var D = { books: [], models: {}, failed: {}, fromDevice: {} }, idb = null;

    /* ---------- results books ---------- */
    // Results-book events (converted from WGYM results-book PDFs) aren't on Sporttech: they link to the event's page on
    // gymnastics.sport (results book under its documents).
    D.loadBooks = function () {
      return fetch('data/events/index.json').then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
        D.books = (Array.isArray(l) ? l : []).map(function (e) { return { id: e.id, name: e.name, begin: e.begin, end: e.end, host: 'Other', hosts: [], book: true, fig: e.fig || null, skills: e.skills || 'estimated' }; });
      }, function () { D.books = []; });
    };
    D.book = function (id) { return D.books.filter(function (b) { return b.id === id; })[0] || null; };
    D.isBook = function (id) { return !!D.book(id); };
    // The same events without second copies: one that is both a results book and on Sporttech counts once (AthleteRules.copies says which to
    // keep). Ask again as events load: it depends on what each copy holds.
    D.once = function (events) {
      var drop = root.AthleteRules.copies(events.map(function (e) { var b = D.book(e.id); return b || { id: e.id, name: e.name, begin: e.begin }; }), D.models);
      return events.filter(function (e) { return drop.indexOf(e.id) < 0; });
    };
    D.figUrl = function (b) { return b && b.fig ? 'https://www.gymnastics.sport/site/events/detail.php?id=' + encodeURIComponent(b.fig) + '&type=sport#loaded' : null; };
    D.eventUrl = function (id, disc) { return D.isBook(id) ? D.figUrl(D.book(id)) : Q.sporttechUrl(id, null, disc); };
    D.roundUrl = function (r) { return D.isBook(r.event.id) ? D.eventUrl(r.event.id) : r.stageId != null ? Q.sporttechUrl(r.event.id, r.stageId) : D.eventUrl(r.event.id, r.disc); };

    /* ---------- finished events kept on this device ---------- */
    function idbOpen() {
      if (idb) return idb;
      idb = new Promise(function (resolve) {
        try {
          var rq = indexedDB.open('judgle-athlete', 1);
          rq.onupgradeneeded = function () { rq.result.createObjectStore('events'); };
          rq.onsuccess = function () { pruneOld(rq.result); resolve(rq.result); };
          rq.onerror = rq.onblocked = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
      return idb;
    }
    // Copies from an older CACHE_V are never read again: delete them (v3 and before held full dates of birth).
    function pruneOld(db) {
      try {
        var cur = db.transaction('events', 'readwrite').objectStore('events').openCursor();
        cur.onsuccess = function () { var c = cur.result; if (!c) return; if (!c.value || c.value.v !== CACHE_V) c.delete(); c.continue(); };
      } catch (e) {}
    }
    function idbDo(mode, fn) {
      return idbOpen().then(function (db) {
        if (!db) return null;
        return new Promise(function (resolve) {
          try {
            var tx = db.transaction('events', mode), rq = fn(tx.objectStore('events'));
            tx.oncomplete = function () { resolve(rq && rq.result); };
            tx.onerror = tx.onabort = function () { resolve(null); };
          } catch (e) { resolve(null); }
        });
      });
    }
    function idbGet(id) { return idbDo('readonly', function (st) { return st.get(id); }); }
    function idbPut(id, model) { return idbDo('readwrite', function (st) { return st.put({ v: CACHE_V, at: Date.now(), model: model }, id); }); }
    D.idbCount = function () { return idbDo('readonly', function (st) { return st.count(); }); };
    D.idbClear = function () {
      return idbDo('readwrite', function (st) { return st.clear(); }).then(function () { Object.keys(D.fromDevice).forEach(function (k) { delete D.fromDevice[k]; }); });
    };

    /* ---------- one event ---------- */
    // A failed download is tried once more after a short wait (Sporttech or the proxy can be busy for a moment).
    D.loadModel = function (e) {
      return loadOnce(e).catch(function () {
        return new Promise(function (res) { setTimeout(res, 1500); }).then(function () { return loadOnce(e); });
      });
    };
    function loadOnce(e) {
      if (D.models[e.id]) return Promise.resolve(D.models[e.id]);
      if (D.isBook(e.id)) return fetch('data/events/' + e.id + '.json').then(function (r) {
        if (!r.ok) throw new Error((e.name || e.id) + ': results book not found');
        return r.json();
      }).then(function (m) { D.models[e.id] = m; return m; });
      function whole() {
        return fetch(base + '/events/' + e.id + '/ovs/api/event?' + Q.QUERY).then(function (r) {
          if (!r.ok) throw new Error((e.name || e.id) + ': Sporttech replied ' + r.status);
          return r.json();
        });
      }
      function download() {
        return fetch(base + '/qualify/event/' + e.id).then(function (r) {
          if (!r.ok) return whole();
          var src = r.headers.get('X-Qualify-Source') || '';
          return r.json().then(function (m) {
            // Only finished events (the proxy's saved copies) are kept; a live event is downloaded again next time.
            if (src === 'saved' || src === 'saved-now') return idbPut(e.id, m).then(function () { return m; });
            return m;
          });
        }, whole);
      }
      return idbGet(e.id).then(function (hit) {
        if (hit && hit.v === CACHE_V && hit.model) { D.fromDevice[e.id] = 1; return hit.model; }
        return download();
      }).then(function (m) { D.models[e.id] = m; return m; });
    }

    // Every event, several at a time. onProgress(done, total) after each; then resolves with the failure messages.
    D.loadAll = function (events, onProgress) {
      var list = events.slice(), done = 0, i = 0, failed = [];
      function next() {
        if (i >= list.length) return Promise.resolve();
        var e = list[i++];
        return D.loadModel(e).catch(function (err) { failed.push(err.message); D.failed[e.id] = err.message; }).then(function () {
          done++; if (onProgress) onProgress(done, list.length);
          return next();
        });
      }
      return Promise.all([next(), next(), next(), next()]).then(function () { return failed; });
    };
    return D;
  }

  var API = { create: create, CACHE_V: CACHE_V };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.AthleteData = API;
})(this);
