# Sporttech proxy (for integrity.html)

sporttech.io does not send CORS headers, so a browser page on www.judgle.com can't read its results directly.
`worker.js` is a small read-only Cloudflare Worker that forwards public results requests and adds those headers.

## Deploy (free plan, about 5 minutes)

1. Sign in at dash.cloudflare.com (a free account is enough).
2. Workers & Pages → Create → Create Worker → name it `sporttech-proxy` → Deploy.
3. Edit code → replace everything with the contents of `worker.js` → Deploy.
4. Copy the worker URL, e.g. `https://sporttech-proxy.<your-account>.workers.dev`.
5. Put it in `DEFAULT_PROXY` at the top of `js/integrity.js` and `js/qualify.js`, bump `VERSION` in `sw.js`, and push.

To test a proxy without changing the code, open `integrity.html?proxy=https://...workers.dev`.
The page remembers it on that device.

## What it allows

- `GET`/`HEAD` only. Everything else is refused, so it can't change anything on Sporttech.
- Only `/api/events/` (event list, cached for 10 minutes), `/events/<id>/ovs/api[/event]` (one event's results) and
  `/events/<id>/ovs/api/stages/<n>` (one round's results).
- Only pages from judgle.com, polabare-a11y.github.io and localhost.

Load per open dashboard: a tiny `HEAD` check every 20 seconds. When results change, the round list (about 25 KB)
plus only the rounds that changed (about 6 KB each). The whole event (about 0.9 MB) is downloaded on opening and
every 10 minutes as a safety net. That's well inside the free plan's 100,000 requests a day.

## Without Cloudflare

Run `node tools/dev-server.js` on a laptop and open `http://localhost:8080/integrity.html`.
It serves the site and proxies Sporttech itself.
