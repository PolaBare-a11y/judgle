/* Registers the offline service worker (sw.js). Skipped when the page is opened from disk (file://). */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator) || (location.protocol !== 'https:' && location.protocol !== 'http:')) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
})();
