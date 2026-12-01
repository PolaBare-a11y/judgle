/* Local server for the Results Integrity dashboard. No install needed (Node 18+).

     node tools/dev-server.js            then open http://localhost:8080/integrity.html
     node tools/dev-server.js 9000       other port

   It serves this folder and forwards /sporttech/... to https://sporttech.io/... (GET and HEAD only,
   results paths only), which gets around Sporttech's missing CORS headers. Use it for testing, or run it
   on a laptop at a competition if the Cloudflare proxy is not set up. */
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const port = +process.argv[2] || 8080;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const ALLOWED = /^\/(api\/events\/|events\/[0-9a-f-]{36}\/ovs\/api(\/event|\/stages\/\d+)?)$/;

http.createServer(async (req, res) => {
  const [p, q] = req.url.split('?');
  if (p.startsWith('/sporttech/')) {
    const up = p.slice('/sporttech'.length);
    if (!ALLOWED.test(up) || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(403); return res.end('not allowed'); }
    try {
      const headers = { Accept: 'application/json' };
      if (req.headers['if-none-match']) headers['If-None-Match'] = req.headers['if-none-match'];
      const r = await fetch('https://sporttech.io' + up + (q ? '?' + q : ''), { method: req.method, headers });
      const out = { 'Content-Type': r.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' };
      if (r.headers.get('etag')) out.ETag = r.headers.get('etag');
      res.writeHead(r.status, out);
      return res.end(req.method === 'HEAD' ? undefined : Buffer.from(await r.arrayBuffer()));
    } catch (e) { res.writeHead(502); return res.end('upstream error: ' + e.message); }
  }
  const f = path.join(root, decodeURIComponent(p === '/' ? '/index.html' : p));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log('Judgle dev server: http://localhost:' + port + '/integrity.html'));
