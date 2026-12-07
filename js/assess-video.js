/* ASSESSMENT VIDEO ADAPTER - the one place that knows where assessment videos live.
   A video is stored as { provider, id }:
     drive  Google Drive file ID. Shown with Drive's /preview player (the file must be shared "Anyone with the link").
     url    a direct https video file (e.g. Cloudflare R2 later), shown with the browser's own player.
   To move to R2: upload the files, change each routine's link (or add an 'r2' provider here). Nothing else changes.
   Classic script: window.AssessVideo in a browser, module.exports in node. */
(function (root) {
  'use strict';

  // Reads a pasted link (or a bare Drive file ID) into { provider, id }, or null.
  function parse(link) {
    var s = String(link || '').trim();
    if (!s) return null;
    var m = s.match(/drive\.google\.com\/file\/d\/([\w-]{10,})/) || s.match(/drive\.google\.com\/.*[?&]id=([\w-]{10,})/) ||
      s.match(/docs\.google\.com\/.*[?&]id=([\w-]{10,})/);
    if (m) return { provider: 'drive', id: m[1] };
    if (/^[\w-]{20,}$/.test(s)) return { provider: 'drive', id: s };
    if (/^https:\/\/[^\s"'<>]+\.(mp4|m4v|webm|mov)(\?[^\s"'<>]*)?$/i.test(s)) return { provider: 'url', id: s };
    return null;
  }

  // The link an admin sees and can paste back in.
  function link(v) {
    if (!v) return '';
    return v.provider === 'drive' ? 'https://drive.google.com/file/d/' + v.id + '/view' : v.id;
  }

  // Player markup. Values are checked again here, so a bad stored value can't inject markup.
  function embedHtml(v, title) {
    var t = String(title || 'Routine video').replace(/[&<>"']/g, '');
    if (v && v.provider === 'drive' && /^[\w-]{10,}$/.test(v.id)) {
      return '<iframe class="as-video-frame" src="https://drive.google.com/file/d/' + v.id + '/preview" title="' + t +
        '" allow="autoplay; fullscreen" allowfullscreen referrerpolicy="no-referrer"></iframe>';
    }
    if (v && v.provider === 'url' && /^https:\/\/[^\s"'<>]+$/.test(v.id)) {
      return '<video class="as-video-frame" src="' + v.id + '" title="' + t + '" controls playsinline preload="metadata"></video>';
    }
    return '<div class="as-video-missing">No video for this routine.</div>';
  }

  var API = { parse: parse, link: link, embedHtml: embedHtml };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.AssessVideo = API;
})(this);
