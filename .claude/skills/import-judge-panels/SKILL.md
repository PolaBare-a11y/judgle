---
name: import-judge-panels
description: Import judging panel lists into Judge History (judge-history.html) for the owner. Use when he sends, forwards or points to panel lists (an email, a spreadsheet, a PDF, a photo of a sheet, state sanction, AGC or National Clubs panels), or asks to add panels, merge judges or fix names in Judge History.
---

# Importing judge panels into Judge History

The owner gets panel lists from many people, each in a different layout. He sends them to you, you turn them into
panel rows and import them straight into the private Judge History storage. He doesn't use the website importer for these.

## Confidential: read this first

- Panel lists and judge names are confidential. Work only in the session scratchpad. **Never** put a file, plan, name or
  extract in the repo, a commit, a PR, a test fixture, help text or a GitHub comment.
- Delete your scratch copies (the files, rows and plan) when the import is done.
- Show names only to the owner, in this chat.

## Access: the import key

- The script talks to the Sporttech proxy worker (`sporttech-proxy.jed-spear.workers.dev`, routes `/judges/...`) with an
  import key: `Authorization: Bearer jhk_...`. The network proxy adds it. Never ask for the key in the chat.
- If the script says 401, or the host is blocked:
  1. Ask the owner to make a key. On judge-history.html, signed in as an editor: tap **Import tools** at the bottom, open **Import key for Claude**, tap
     **Make a key**, then **Copy**.
  2. Call `request_credential` with host `sporttech-proxy.jed-spear.workers.dev`, type bearer, display name
     "Judge History import key". He pastes the key into that form, not the chat.
- The key can read and change the panels, but not make or turn off keys. Its changes show in the change log as
  "Claude import". The owner can turn it off on the page at any time.

## Steps

1. **Get the lists.** Use uploads in the chat, or search Gmail and Drive if he points you there.
2. **Find the stored names.** Run `node tools/judge-history/import.js list [words]` to see the events already stored. Reuse an
   event's exact name, level, state and year when it's the same event: an event is matched on those, so importing
   it again replaces it instead of adding a copy.
3. **Write the rows** as a tab-separated file in the scratchpad, headings first, one row per judge per panel (per session):

   | Column | What to put |
   |---|---|
   | Judge | The name as written. A first name alone is fine: it then only matches within its state. |
   | State | The judge's state if given, else the event's (VIC, NSW, QLD, SA, WA, TAS, ACT, NT) |
   | Event | e.g. `VIC State Champs 2026`, `AGC 2026`, `National Clubs 2026` |
   | Date | `YYYY-MM-DD` for the session's day if known, else the first day, else the year |
   | Level | `state` (state sanction), `national` (AGC, national panel), `clubs` (National Clubs) |
   | Apparatus | TRP, DMT, TUM or SYN. Two at once: `TRP/SYN`. |
   | Role | Chair (CJP), DD, E, HD, ToF, Reserve, Trainee, Scorer, Video, Other |
   | Position | e.g. CJP, E1, D2, if given |
   | Session | e.g. `Sat AM - Session 2`, if given (one spot per session) |

   The role and apparatus words the reader understands are at the top of `js/judge-history-rules.js` (`ROLES`, `APPS`).
   Leave out admin duties (VSA recording) and "Video" written in a judge's slot (the reader also drops them).
   Don't guess what isn't there. A missing apparatus or role is better left blank, and mentioned to the owner, than made up.
4. **Read the rows into a plan** (nothing is sent):
   `node tools/judge-history/import.js read rows.tsv --level state --out plan.json`
   Add `--state`, `--event` or `--date` when the file has no column for them.
   - AGC and National Clubs PDFs in his own layout (title "AGC 2026 - (Updated ...)", sessions with TRP1, DMT, TUM panels,
     an Events line, then CJP, E1 ... DD1 ...): skip step 3. Run `npm install pdfjs-dist@3.11.174` in the scratchpad,
     then `read file1.pdf file2.pdf --pdfjs <scratch>/node_modules/pdfjs-dist/legacy/build/pdf.js --date <first day> --out plan.json`.
     The script reports anything it couldn't read.
5. **Check it:** `node tools/judge-history/import.js check plan.json`. It shows:
   - how many events are new and how many replace stored ones
   - names already stored, and new names
   - new names that could be the same as a stored judge.
6. **Tell the owner** in plain English: the events, panel counts, new names, possible same judges, and anything you weren't
   sure about. **Wait for his yes.**
7. **Import it:** `node tools/judge-history/import.js go plan.json`.
8. **Merges he agrees to:**
   - Merge: `node tools/judge-history/import.js change '{"op":"merge","name":"Full Name","keys":["sam|VIC","sam taylor"]}'`.
     The keys are shown in brackets by `check`. To add names to a judge already merged, add `"ids":["<their id>"]`.
   - Not the same: `{"op":"notSame","a":"<key>","b":"<key>","text":"Name A and Name B"}`.
9. Delete the scratch files, and tell him it's done and what to look at on the page.

## Notes

- Several changes in a row (e.g. many merges): wait about 2 seconds between them. Cloudflare's storage refuses quick saves
  to the same entry, and the worker then replies with an error page. The script says so; run that change again.
- The script restarts itself with `NODE_USE_ENV_PROXY=1` so Node goes through the session's network proxy (which adds the key).
- One row per judge per role per panel. The same judge on two apparatus in one session is two rows.
- Two roles on one panel (CJP who also sits as E1, or CJP and DD1): keep both rows, one per role. Don't pick one.
  Every import so far does this, so each role gets its credit (the event's spot count then runs a little over the seats).
- Reserves: role Reserve, apparatus blank unless given.
- Same name, same year, more than 14 days apart (a March and a November qualifier): the reader splits them; later ones
  get "(Month YYYY)" after the name. Check `list` shows them apart.
- Something went badly wrong? The worker backs the history up before the first change of each day. Only the owner can put it back:
  Backups near the bottom of the page, then Restore. That undoes everything since, so fix a small mistake with a corrected plan instead.
- Re-running `go` with a corrected plan replaces those events. `{"op":"dropEvent","k":"<event key>"}` deletes one.
