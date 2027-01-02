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

To change the password, edit the secret. Editors sign in the same way as GA admins (see "Signing in" below). Event copies are kept from
3 days after an event ends; an editor can refresh one from "Events and competitions" on the page.
Free plan limits (1,000 saves and 100,000 reads a day) are far above what this needs.

## Athlete Dashboard (athlete.html)

Uses the same storage: editors choose the events it loads (`athleteDefaults`), and it reads the same kept event copies.
Copies are version 5 (every round including finals and team rounds, plus HD, execution, rank, the CJP penalty and the
skill-by-skill execution deductions; for each athlete only name, club, gender and **year** of birth, never the full date):
after updating `worker.js`, older copies are fetched again from Sporttech once. Copies from older versions (v3 and before held
full dates of birth) are deleted by the Worker itself the next time an editor signs in (up to 300 per sign-in; a `tidied` key
then notes the version so it isn't done again), so there's nothing to delete by hand. The Athlete Dashboard deletes its older
copies on each device by itself.

## Judge Allocation (judge-allocation.html) - about 2 minutes

Keeps the private 2027 judge allocation plan (judge register, nominations, allocations, pick lists) in the `QUALIFY` store
under one key, `alloc:plan`. It has its own password, so AGC editors can't open it.

1. Cloudflare dashboard → **Workers & Pages** → `sporttech-proxy` → **Settings** → **Variables and secrets** → **Add** →
   type **Secret**, name `ALLOC_PASSWORD`, value: the allocation password → **Save**.
   (Not the same as `EDITOR_PASSWORD` or `ASSESS_ADMIN_PASSWORD`.)
2. Open `https://www.judgle.com/judge-allocation.html` and sign in with it.

The code itself deploys from GitHub; nothing to paste. Until the secret is added the page says the password isn't set up.
To change the password, edit the secret: that signs every device out. Deleting the `alloc:plan` key deletes the plan.

## Judge History (judge-history.html) - nothing to set up

Keeps the private judge panel history in the `QUALIFY` store under one key, `judges:data`: every imported event with its
panel rows (judge name as written, state, apparatus, role, position, session, date), the merged judges, the pairs of
names an editor marked "not the same" (so they are no longer suggested as merges), and a change log. A second key,
`judges:importKey`, holds the SHA-256 of Claude's import key (made and turned off by an editor on the page, sent by
Claude's import script as `Authorization: Bearer jhk_...`). Delete it to turn the import key off.
It uses the editor password (`EDITOR_PASSWORD`), so anyone who can edit AGC Qualification can open it. Nothing is public:
every request needs the editor sign-in. Deleting the `judges:data` key deletes the history. About 5,500 panel spots take
about 0.5 MB, well inside the KV limit (25 MB).

**Backups** make themselves. A scheduled run (`crons` in `wrangler.toml`, set up by the deploy) looks once a day and makes that
month's backup if it isn't there yet, so a missed run is caught up the next day. Another is made just before the first change of a day.
Each is one key, `judges:backup:<id>`, and `judges:backups` lists them. 13 at most are kept (about 6.5 MB). To put one back,
use Backups on the page. If `judges:data` was deleted by hand, the page opens empty and a backup can still be restored from there.

## Squad (squad.html) - nothing to set up

Keeps the senior national squad (each athlete's name, men or women, and the athlete record an editor picked when the name wasn't enough)
in the `QUALIFY` store under `squad:data`. Editors sign in with the editor password and can change it. Selectors can only look, with their own
password: an editor makes it on the page (12 random letters and numbers, shown once), and only its SHA-256 is kept, under `squad:password`.
Making a new one or turning it off signs every selector out. Wrong guesses are locked out as below (`fail:selectors:<address>`).
Everything needs a sign-in. Deleting `squad:data` deletes the squad.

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

To change the password, edit the secret: that also signs every admin out. Deleting the `judgle-assess` namespace deletes
every course and result. What's kept: `config` (exam packs, courses, change log), one `sub:<course>:<judge>` entry per
judge (their autosaved answers: name, GA judge number, answers, when they started and saved), one `done:<course>:<judge>` entry
per judge who has submitted (the same, plus when they submitted), `sessionKey` (a random key the Worker
makes to sign admin sign-ins; the `judgle-qualify` namespace has its own for editors) and short-lived `fail:...` counts (below). Results are worked out when they're viewed, not stored.

The submission has its own entry so that a slow autosave arriving late can't undo it: autosaves only ever write `sub:`, and
`done:` is the one that counts when it's there. Letting a judge change their answers again copies `done:` back to `sub:` and
deletes `done:`. Submissions made before this change are in `sub:` with a submitted time, and still count.

Free plan limits: 1,000 saves a day. A judge's answers are saved when they pause typing, move to another routine or submit,
and only when something changed: about 10 to 20 saves per judge, so roughly 50 to 100 judges a day. For bigger courses,
the Workers paid plan (US$5 a month) allows far more.

## Signing in (editors and GA admins alike)

The password is typed once and the Worker swaps it for a signed sign-in, which is all the page keeps: never the password.
It lasts 12 hours and ends when the tab is closed, or, with "Keep me signed in on this device" ticked, 30 days on that device.
Signing in on AGC Qualification also signs in on the Athlete Dashboard (same password). The change log names whoever signed in.
Changing a password signs everyone using it out. Judges get the same box on assess.html (their course code, name and number
are kept until the tab is closed, or 30 days). Page side: `js/judgle-signin.js`.

## Passwords: wrong guesses

After 10 wrong passwords from one internet address, that address is refused for 15 minutes (the editor and admin passwords
are counted separately), even with the right password. Counts are kept in KV as `fail:<editor|admin>:<address>` and delete
themselves after 15 minutes; nothing more is saved while an address is locked out, so guessing can't use up the daily saves.
Use a long password (four or five random words) all the same.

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
