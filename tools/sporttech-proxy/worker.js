/* Sporttech read-only proxy for the Results Integrity dashboard (integrity.html).

   Why: sporttech.io does not send CORS headers, so a page on www.judgle.com cannot read it directly.
   This Cloudflare Worker forwards GET/HEAD requests for public results only and adds the CORS headers.
   It cannot change anything on Sporttech: other methods and other paths are refused.

   Deploy: see tools/sporttech-proxy/README.md. */

const UPSTREAM = 'https://sporttech.io';

// Pages allowed to use this proxy. Localhost on any port is allowed for testing.
const ALLOWED_ORIGINS = ['https://www.judgle.com', 'https://judgle.com', 'https://polabare-a11y.github.io'];
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

// Only these upstream paths are forwarded.
const EVENT_LIST = /^\/api\/events\/$/;
const EVENT_API = /^\/events\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/ovs\/api(\/event|\/stages\/\d+)?$/;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const okOrigin = ALLOWED_ORIGINS.includes(origin) || LOCAL_ORIGIN.test(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'If-None-Match',
      'Access-Control-Expose-Headers': 'ETag',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Read-only proxy', { status: 405, headers: cors });

    const isList = EVENT_LIST.test(url.pathname);
    if (!isList && !EVENT_API.test(url.pathname)) return new Response('Path not allowed', { status: 403, headers: cors });

    const headers = { 'Accept': 'application/json' };
    const inm = request.headers.get('If-None-Match');
    if (inm) headers['If-None-Match'] = inm;

    const upstream = await fetch(UPSTREAM + url.pathname + url.search, {
      method: request.method,
      headers,
      // The full event list is about 2 MB and changes rarely: cache it at the edge for 10 minutes.
      cf: isList ? { cacheTtl: 600, cacheEverything: true } : { cacheTtl: 0 }
    });

    const out = new Headers(cors);
    for (const h of ['Content-Type', 'ETag', 'Cache-Control']) {
      const v = upstream.headers.get(h);
      if (v) out.set(h, v);
    }
    return new Response(request.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers: out });
  }
};
