# Sporttech proxy (for integrity.html)

sporttech.io does not send CORS headers, so a browser page on www.judgle.com can't read its results directly.
`worker.js` is a small read-only Cloudflare Worker that forwards public results requests and adds those headers.

## Deploy (free plan, about 5 minutes)

1. Sign in at dash.cloudflare.com (a free account is enough).
2. Workers & Pages → Create → Create Worker → name it `sporttech-proxy` → Deploy.
3. Edit code → replace everything with the contents of `worker.js` → Deploy.
4. Copy the worker URL, e.g. `https://sporttech-proxy.<your-account>.workers.dev`.
5. Put it in `DEFAULT_PROXY` in `js/judgle-sporttech.js`, bump `VERSION` in `sw.js`, and push.

To test a proxy without changing the code, open `integrity.html?proxy=https://...workers.dev`.
The page remembers it on that device.

## AGC Qualification shared storage (optional, about 5 minutes)

Lets everyone using qualify.html see the same merges, "not the same" pairs and default events, with a change log, and keeps a
cut-down copy of each finished event so it isn't downloaded from Sporttech again. Without it the page still works,
keeping merges on each device.

1. Cloudflare dashboard → **Storage & databases** → **KV** → **Create** a namespace called `judgle-qualify`.
2. Open the `sporttech-proxy` worker → **Settings** → **Bindings** → **Add** → **KV namespace**.
   Variable name `QUALIFY`, namespace `judgle-qualify` → Save.
3. Same **Settings** page → **Variables and secrets** → **Add** → type **Secret**, name `EDITOR_PASSWORD`,
   value: the editor password you'll give out → Save.
4. **Edit code** → replace everything with the new `worker.js` → **Deploy**.

To change the password, edit the secret. Editors are asked for it once per device. Event copies are kept from
3 days after an event ends; an editor can refresh one from "Events and competitions" on the page.
Free plan limits (1,000 saves and 100,000 reads a day) are far above what this needs.

## Athlete Dashboard (athlete.html)

Uses the same storage: editors choose the events it loads (`athleteDefaults`), and it reads the same kept event copies.
Copies are version 4 (every round including finals and team rounds, plus HD, execution, rank, the CJP penalty and the
skill-by-skill execution deductions): after updating `worker.js`, older copies are fetched again from Sporttech once.

## Judge Assessment (assess.html, assess-admin.html) - about 5 minutes

Keeps GA Education's exam packs (with the panel's answers), courses and every judge's answers, and does the marking, so the
answers never reach a judge's phone. It has its own storage and its own password, separate from AGC Qualification.

1. Cloudflare dashboard → **Storage & databases** → **KV** → **Create** a namespace called `judgle-assess`.
2. Open the `sporttech-proxy` worker → **Settings** → **Bindings** → **Add** → **KV namespace**.
   Variable name `ASSESS`, namespace `judgle-assess` → Save.
3. Same **Settings** page → **Variables and secrets** → **Add** → type **Secret**, name `ASSESS_ADMIN_PASSWORD`,
   value: the password GA admins will use → Save. (Not the same as `EDITOR_PASSWORD`.)
4. **Edit code** → replace everything with the new `worker.js` → **Deploy**.
5. Open `https://www.judgle.com/assess-admin.html` and sign in with that password.

To change the password, edit the secret. Deleting the `judgle-assess` namespace deletes every course and result.
What's kept: `config` (exam packs, courses, change log) and one `sub:<course>:<judge>` entry per judge (name, GA judge
number, answers, when they started, saved and submitted). Results are worked out when they're viewed, not stored.
Free plan limits: 1,000 saves a day. A judge's answers are saved when they pause typing, move to another routine or submit,
and only when something changed: about 10 to 20 saves per judge, so roughly 50 to 100 judges a day. For bigger courses,
the Workers paid plan (US$5 a month) allows far more.

## What it allows

- `GET`/`HEAD` only for Sporttech. Everything else is refused, so it can't change anything on Sporttech.
- `/qualify/...`: AGC Qualification storage (above). Changes need the editor password and must come from the allowed pages.
- Only `/api/events/` (event list, cached for 10 minutes), `/events/<id>/ovs/api[/event]` (one event's results) and
  `/events/<id>/ovs/api/stages/<n>` (one round's results).
- Only pages from judgle.com, polabare-a11y.github.io and localhost.

Load per open dashboard: a tiny `HEAD` check every 20 seconds. When results change, the round list (about 25 KB)
plus only the rounds that changed (about 6 KB each). The whole event (about 0.9 MB) is downloaded on opening and
every 10 minutes as a safety net. That's well inside the free plan's 100,000 requests a day.

## Without Cloudflare

Run `node tools/dev-server.js` on a laptop and open `http://localhost:8080/integrity.html`.
It serves the site and proxies Sporttech itself.
