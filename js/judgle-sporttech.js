/* JUDGLE SPORTTECH - the one place for the Sporttech proxy address, shared by Results Integrity,
   AGC Qualification and the Athlete Dashboard. Load after js/judgle-storage.js.
   Change DEFAULT_PROXY here (then bump VERSION in sw.js) if the Cloudflare Worker moves, and also change connect-src
   in the Content-Security-Policy of assess.html and assess-admin.html (tests/assess-run.js checks they match). */
(function (root) {
  'use strict';
  var DEFAULT_PROXY = 'https://sporttech-proxy.jed-spear.workers.dev';
  var S = root.JudgleStorage;

  // Order: ?proxy= in the address (saved for next time), then a saved address, then the local
  // dev server on a laptop (tools/dev-server.js), then the deployed Worker.
  function proxyBase() {
    var q = new URLSearchParams(location.search).get('proxy');
    if (q) S.setJSON(S.KEYS.sporttechProxy, q.replace(/\/+$/, ''));
    var saved = S.getJSON(S.KEYS.sporttechProxy, '');
    if (saved) return saved;
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return location.origin + '/sporttech';
    return DEFAULT_PROXY ? DEFAULT_PROXY.replace(/\/+$/, '') : '';
  }
  function saveProxy(url) { S.setJSON(S.KEYS.sporttechProxy, String(url || '').replace(/\/+$/, '')); }

  root.JudgleSporttech = { DEFAULT_PROXY: DEFAULT_PROXY, proxyBase: proxyBase, saveProxy: saveProxy };
})(window);
