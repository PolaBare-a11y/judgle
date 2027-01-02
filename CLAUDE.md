# CLAUDE.md - working on Judgle

Judgle (www.judgle.com) is a suite of trampoline and gymnastics judging tools. **README.md is the full folder map and
feature guide: read it before changing a tool.** This file gives the rules for working in the repo.

## Who you're working with

- The owner is a trampoline judge and works **only on a phone** (Android, Claude app). He can't run anything locally,
  open dev tools or edit files by hand. So:
  - Do the whole job yourself: edit, run the tests, commit, push, open the PR. Never leave "now run X" steps.
  - Finish with a short plain-English summary of what changed and what to check on the live site.
- He's new to the hosting / proxy side. Explain Cloudflare or GitHub steps simply, and do them yourself where you can.
- Write user-facing text, help text and README notes in plain English: short sentences, no jargon.

## How the site is built

- Plain static site on **GitHub Pages** (`CNAME` = www.judgle.com). No build step, no bundler, no npm dependencies.
  Pushing to `main` publishes it.
- **Classic scripts only** (no ES modules, no `import`) so pages also work when opened straight from disk.
  Follow the existing style: an IIFE with `'use strict'`, `var`, functions shared through `window.*` globals
  (`JudgleStorage`, `JudgleUtils`, `JudgleSporttech`, `QualifyRules` ...).
- Self-host every library in `vendor/` (list it in `vendor/README.md`). Never load from a CDN: the site has to work offline.
- **Use the shared code; don't copy it:**
  - `js/judgle-storage.js`: every localStorage key and the safe get/set helpers. Add new keys here.
  - `js/judgle-utils.js`: `escapeHtml` (always escape Sporttech / user text before putting it in the page), feedback, swipes.
    `dateText` (14 Mar 2027) and `hostName` (Gymnastics Australia, Overseas): use them for every event date and host.
    `scrollBelowHeader(el)`: use it instead of `scrollIntoView` to bring a section to the top, or the sticky header covers it.
  - `js/judgle-sporttech.js`: the proxy address (`DEFAULT_PROXY`).
  - `js/theme.js`, `js/judgle-help.js`, `css/theme.css`: header, footer, theme, help sheet, `jg-info` notes.
  - `css/integrity.css`: the shared card, button, toolbar and table styles (`ig-*`) used by the admin tools (integrity, qualify,
    athlete, analysis, selectors, squad, events, assess, allocation, history). Load it on any new page of that kind instead of copying the styles.
  - `css/components.css` is **not** for every page: it's the full-screen app layout of `jed.html` and `rtinput.html`
    (no page scrolling, no text selection). Don't add it to other pages.
- Rules and limits go at the top of `*-rules.js` files, kept apart from page code so they can be tested in Node.

## Every page must have

- The shared header `<header class="jg-header">` (pattern in the comment above `.jg-header` in `css/theme.css`).
  Headers must look the same on every page.
- `<meta name="jg-footer" content="...">` and `<meta name="jg-help" content="<id>">`, with that id in `data/help.js`.
- `css/theme.css` (plus `css/integrity.css` for card-style tools), then the page's own CSS file. Colours come from theme tokens, never hard-coded,
  so dark / light / mono all work.
- `<title>Tool name - Judgle</title>`, and a `<meta name="description">` on public pages.
- `js/register-sw.js`.
- A layout that works at phone width first. Most users are on phones at competitions.

## Help text: behind a ? icon

Keep pages clean. Explanations, how-tos and rule notes go **behind a ? icon**, not as visible paragraphs on the page.
Only text the user needs to use the UI (a button label, a short field hint, an error or warning) stays on screen.

- **Whole-tool help:** the ? button at the top right opens the tabbed help sheet (`js/judgle-help.js`). Its wording lives in
  `data/help.js` under the page's `jg-help` id. Add or update it whenever a tool gains or changes a feature.
- **Notes for one section:** put a `jg-info` button beside the heading, with the text hidden below it:
  ```html
  <button type="button" class="jg-info" data-info="someId" aria-label="About this section"></button>
  <p class="jg-info-text hidden" id="someId">...</p>
  ```
  `js/judgle-help.js` draws the icon and shows or hides the text. Don't build a different tooltip or popup.
- Write help in plain English: short sentences, say what to tap and what happens.

## Checklist for any change

1. **New or renamed file?** Add it to `PRECACHE` in `sw.js`.
2. **Any file changed?** Bump `VERSION` in `sw.js` (format `judgle-YYYY-MM-DD-N`) so phones pick up the new copy.
3. **Run the tests** (Node 20, as in `.github/workflows/tests.yml`):
   ```
   node tests/run.js && node tests/integrity-run.js && node tests/qualify-run.js && node tests/athlete-run.js && node tests/analysis-run.js && node tests/selectors-run.js && node tests/squad-run.js && node tests/selection-run.js && node tests/qira-run.js && node tests/landings-run.js \
     && node tests/worker-run.js && node tests/assess-run.js && node tests/alloc-run.js && node tests/judge-history-run.js && node tests/dd-run.js && node tests/dd-bulk-run.js && node tests/dd-real-run.js && node tests/dd-viewer-run.js && node tests/live-score-run.js && node tests/ddpad-run.js && node tests/dd-live-run.js \
     && node tests/precache-check.js && node tests/css-check.js && node tests/pick-run.js && python3 tests/results-books-run.py
   ```
   Changed `tools/results-books/convert.py`'s skill-count rules? Re-run it for the books it affects, or the golden check in
   `tests/results-books-run.py` fails.
   `tests/browser-smoke.js` (Chrome) and `tests/webkit-smoke.js` (Safari, iPhone size) need Playwright. Run them if
   installed; otherwise CI runs them on the pull request. While working on one tool, run just its group, e.g.
   `node tests/browser-smoke.js dd` (groups are listed in `tests/pick-tests.js`).
   `tests/windows-smoke.js` (the Difficulty Trainer's 3D in Chrome on Windows) only runs on GitHub. Changed `js/dd-outfit.js`? Wait for it.
   A pull request runs only the browser groups its changed files need; `main` runs them all. New page or new section of
   browser tests? Add it to `PAGE_GROUPS` / `GROUPS` in `tests/pick-tests.js` (`tests/pick-run.js` fails if you forget).
   **All checks** on the pull request is the one result that counts. Only tell the owner it's ready to merge once it is green.
4. Changed rules? Add or update a test case. Changed behaviour? Update README.md and the help text (see above).
5. Checked the suite against a new Code of Points or newsletter? Update `data/meta.js`.

## Sporttech proxy worker (`tools/sporttech-proxy/`)

- The Cloudflare Worker at sporttech-proxy.jed-spear.workers.dev: the Sporttech CORS proxy, shared AGC / athlete storage
  (KV `QUALIFY`), Judge Assessment storage and marking (KV `ASSESS`), the private Judge Allocation plan (KV `QUALIFY`, key `alloc:plan`)
  the private Judge History (KV `QUALIFY`, key `judges:data`, editor password) and the private Squad (KV `QUALIFY`, key `squad:data`).
- **Deploys automatically** through GitHub Actions (`deploy-worker.yml`) when files in `tools/sporttech-proxy/` change on `main`.
  Don't ask the owner to paste code into the Cloudflare dashboard.
- Keep both KV bindings in `wrangler.toml`, or a deploy drops them. Passwords (`EDITOR_PASSWORD`, `ASSESS_ADMIN_PASSWORD`, `ALLOC_PASSWORD`)
  are Cloudflare secrets. Never put them in the repo.
- Changed the slimmed event copies? Bump `SLIM_VERSION` in the worker and `CACHE_V` in `js/athlete-data.js` together.
- `assess.html` / `assess-admin.html` have a strict Content-Security-Policy: no inline scripts or `onclick=`, and requests
  only to the worker. If the worker address changes, update `connect-src` in both pages too.
- The panel's assessment answers must never be sent to judges' browsers (except practice sections).
- Judge Allocation: judge names, emails, brevets, notes, nominations and allocations are confidential. They live only in
  KV behind `ALLOC_PASSWORD`: never put them in the repo, test fixtures or help text (`tests/alloc-run.js` uses made-up judges).
- Judge History: panel sheets and judge names are confidential too. They live only in KV behind the editor password and are
  never kept on the device: no real names in the repo, fixtures or help text (`tests/judge-history-run.js` uses made-up judges).
  The owner sends panel lists to Claude to import: follow `.claude/skills/import-judge-panels/SKILL.md` (import key, scratchpad only).
  Backups (`judges:backup:<id>`) are the same private data: never download one or put it in the repo. Keep `crons` in `wrangler.toml`.
- Squad: who is in the squad, and how selectors compare them, is private. The list lives only in KV, behind the editor password or the
  selectors' password (made on the page by an editor; only its SHA-256 is kept, key `squad:password`). No real squad names in the repo,
  fixtures or help text, and never a name in the address (`tests/squad-run.js` uses made-up athletes). No ranking or combined score.

## Product decisions to respect

- **Don't link new tools from the home page** (`js/index.js`) until the owner says so. integrity, qualify, athlete,
  analysis, selectors, squad, events, assess, assess-admin, judge-allocation and judge-history are listed only under **Admin tools** (`ADMIN_TOOLS` in
  `js/index.js`), which shows after signing in with the editor password via the plain lock icon in the footer. Add new
  hidden tools there. This only hides links: the pages' data stays protected by the Worker passwords.
- Video Quiz and the Difficulty Trainer (`admin: true`) show only under Admin tools until they're ready.
- The Landing Deductions Trainer's package creator is hidden unless signed in with the editor password (owner, Dec 2026). Package links
  still open for everyone.
- Google Analytics is switched off (commented out in `index.html`). Leave it off.
- **Editors** choose the events on the Events page (`events.html`), for the Athlete Dashboard, AGC tool and Squads and
  teams alike; users don't pick their own. Keep the layout clean and minimal.
- HD: the harsher deductions apply from AUS National Clubs 2026 (`HD_RULE_FROM` = 17 Sept 2026), earlier than the
  rules' 1 Nov 2026 date.
- Difficulty Trainer: the owner's routine videos are read frame by frame, on the owner's computer. Follow
  `.claude/skills/read-routine-videos/SKILL.md`. No footage, stills or athlete names in the repo.

## Wording

- Say **"DD code"**, never "WGYM code".
- In JED, HD routines show **H-Score**, not E-Score.
- Disciplines are **TRP, DMT, TUM**, always in that order (owner, Jan 2027), on every tab, button, heading and title. HD comes last
  where it's offered. A sentence in the help can spell them out. Call the choice "Discipline", never "Apparatus".
- Input methods are **Swipe**, **Number Recognition** and **Multi-Touch** everywhere. Sign-in buttons say "Sign in".
- Australian spelling in everything on screen (centre, recognise, analyse, colour).
- Use the names already in the suite (see `data/meta.js` and README.md): Gymnastics Australia (GA), AGC, ALP, ToF, HD, DD, CJP.

## Git

- Work on a branch, commit with a clear message, push and open a PR into `main`. The owner reviews and merges from his phone.
- One PR per job. If you notice an unrelated issue, mention it in the summary rather than fixing it in the same PR.
- Don't commit `node_modules/`, Playwright downloads or `__pycache__/`.
