/* JUDGLE SERVICE WORKER - lets the suite open and work with no signal.
   When you change any file, bump VERSION so phones pick up the new copies.
   - Site pages, CSS, JS and data: network first (always fresh when online), cached copy when offline.
   - /vendor (Font Awesome, mp4-muxer, MediaPipe): cache first. The big pose files are cached the first time
     the Position Analyser uses them.
   - Other websites (e.g. video links, the Sporttech proxy) are never touched. */
var VERSION = 'judgle-2027-01-02-10';
var NETWORK_TIMEOUT_MS = 4000;

var PRECACHE = [
  './', 'index.html', 'jed.html', 'rtinput.html', 'judgle.html', 'landings.html', 'qira.html', 'position.html', 'about.html', 'integrity.html', 'qualify.html', 'athlete.html', 'analysis.html', 'selectors.html', 'squad.html', 'dd.html', 'resources.html', 'assess.html', 'assess-admin.html', 'judge-allocation.html', 'events.html', 'judge-history.html', 'ddpad.html', '404.html',
  'site.webmanifest', 'og-image.png', 'favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png', 'apple-touch-icon.png',
  'android-chrome-192x192.png', 'android-chrome-512x512.png',
  'css/theme.css', 'css/components.css', 'css/index.css', 'css/jed.css', 'css/rtinput.css', 'css/judgle.css',
  'css/landings.css', 'css/qira.css', 'css/position.css', 'css/about.css', 'css/integrity.css', 'css/qualify.css', 'css/athlete.css', 'css/analysis.css', 'css/selectors.css', 'css/squad.css', 'css/events.css', 'css/dd.css', 'css/resources.css', 'css/assess.css', 'css/alloc.css', 'css/judge-history.css',
  'js/theme.js', 'js/register-sw.js', 'js/judgle-rules.js', 'js/judgle-storage.js', 'js/judgle-signin.js', 'js/judgle-sporttech.js', 'js/judgle-utils.js',
  'js/judgle-recognizer.js', 'js/judgle-trainer.js', 'js/judgle-help.js',
  'js/index.js', 'js/live-score-rules.js', 'js/jed.js', 'js/rtinput.js', 'js/judgle.js', 'js/landings-rules.js', 'js/landings.js', 'js/qira-rules.js', 'js/qira.js', 'js/position.js',
  'js/integrity-rules.js', 'js/integrity.js', 'js/qualify-rules.js', 'js/qualify.js', 'js/athlete-data.js', 'js/athlete-rules.js', 'js/selection-rules.js', 'js/selection.js', 'js/athlete.js', 'js/analysis-rules.js', 'js/analysis-shared.js', 'js/analysis.js', 'js/selectors-rules.js', 'js/selectors.js', 'js/squad-rules.js', 'js/squad.js', 'js/events.js', 'js/dd-rules.js', 'js/dd-look.js', 'js/dd-outfit.js', 'data/dd-body.js', 'js/dd-hair.js', 'js/dd-body.js', 'js/dd-ground.js', 'js/dd-viewer.js', 'js/dd.js', 'js/resources.js', 'js/assess-rules.js', 'js/assess-video.js', 'js/assess.js', 'js/assess-admin.js', 'js/alloc-rules.js', 'js/alloc.js', 'js/xlsx-lite.js', 'js/judge-history-rules.js', 'js/judge-history.js', 'js/ddpad-rules.js', 'js/dd-live-rules.js', 'js/dd-ink.js', 'js/dd-write.js', 'js/rtinput-dd.js',
  'data/help.js', 'data/meta.js', 'data/videos.js', 'data/resources.js',
  'vendor/fontawesome/css/all.min.css',
  'vendor/fontawesome/webfonts/fa-solid-900.woff2', 'vendor/fontawesome/webfonts/fa-regular-400.woff2',
  'vendor/fontawesome/webfonts/fa-brands-400.woff2', 'vendor/fontawesome/webfonts/fa-v4compatibility.woff2',
  'vendor/mp4-muxer/mp4-muxer.min.js', 'vendor/three/three.min.js',
  'vendor/mediapipe/pose/pose.js', 'vendor/mediapipe/pose/pose_solution_packed_assets_loader.js',
  'vendor/mediapipe/pose/pose_solution_simd_wasm_bin.js', 'vendor/mediapipe/pose/pose_web.binarypb'
];

function abs(p) { return new URL(p, self.registration.scope).href; }

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      // One at a time so a single missing file cannot block the rest.
      return PRECACHE.reduce(function (chain, p) {
        return chain.then(function () { return cache.add(abs(p)).catch(function () {}); });
      }, Promise.resolve());
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('judgle-') === 0 && k !== VERSION; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function networkFirst(request) {
  var cacheFallback = function () {
    return caches.match(request, { ignoreSearch: true }).then(function (hit) {
      return hit || (request.mode === 'navigate' ? caches.match(abs('index.html')) : undefined);
    });
  };
  return new Promise(function (resolve) {
    var settled = false;
    var timer = setTimeout(function () {
      cacheFallback().then(function (hit) { if (hit && !settled) { settled = true; resolve(hit); } });
    }, NETWORK_TIMEOUT_MS);
    // no-cache: always check with the server (cheap if unchanged), so a fresh page never runs a stale
    // script from the browser's HTTP cache (GitHub Pages lets browsers keep files for 10 minutes).
    fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (resp) {
      clearTimeout(timer);
      if (resp && resp.ok) { var copy = resp.clone(); caches.open(VERSION).then(function (c) { c.put(request, copy); }); }
      if (!settled) { settled = true; resolve(resp); }
    }).catch(function () {
      clearTimeout(timer);
      cacheFallback().then(function (hit) {
        if (!settled) { settled = true; resolve(hit || Response.error()); }
      });
    });
  });
}

function cacheFirst(request) {
  return caches.match(request).then(function (hit) {
    if (hit) return hit;
    return fetch(request).then(function (resp) {
      if (resp && resp.ok) { var copy = resp.clone(); caches.open(VERSION).then(function (c) { c.put(request, copy); }); }
      return resp;
    });
  });
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/sporttech/') !== -1) return; // live results (local proxy): never cache
  if (url.pathname.indexOf('/vendor/') !== -1) { event.respondWith(cacheFirst(req)); return; }
  event.respondWith(networkFirst(req));
});
