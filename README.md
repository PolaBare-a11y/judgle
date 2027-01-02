# Judgle Suite - folder map

index.html, jed.html, rtinput.html, judgle.html, landings.html, qira.html, position.html   (pages)
integrity.html   Results Integrity dashboard for live Sporttech events (Admin tools only)
events.html      Events: one list of events for the dashboard, AGC and squads / teams, chosen by editors (Admin tools only)
qualify.html     AGC Qualification: who has met the AGC qualifying standards across chosen Sporttech events (Admin tools only)
athlete.html     Athlete Dashboard: one athlete's levels, best / average / latest numbers and history (Admin tools only)
analysis.html    Event Analysis: medians, averages, spread and completion for groups of routines, and comparisons (Admin tools only)
selectors.html   Selectors: how senior trampoline scores are tracking against the world and GA's selection scores (Admin tools only)
squad.html       Squad: one row per national squad athlete against the semi-final and final scores (private, Admin tools only)
resources.html   Resources: guides, PDFs and example videos from data/resources.js, with topic filters and watched ticks
assess.html      Judge Assessment for GA Education: course code sign-in, routines, deductions / DD, submit (Admin tools only)
assess-admin.html  Assessment Admin: exam packs with the panel's answers, courses and codes, results and CSV (Admin tools only)
judge-allocation.html  Judge Allocation: private 2027 WGYM judge planner behind its own password (Admin tools only)
judge-history.html  Judge History: private record of who sat on which state, national and national clubs panels (editors only, Admin tools only)
ddpad.html       Sends old DD Pad links to dd.html

css/   theme.css (colour tokens: dark / light / mono, header, footer, help) on every page
       integrity.css (shared cards, buttons, tables: the admin tools)
       components.css (full-screen app layout: jed and rtinput only) + one file per page
js/    judgle-rules.js      scoring rules, input mappings, severity colours  <- edit CoP changes here
       judgle-storage.js    every localStorage key + safe helpers
       judgle-utils.js      escapeHtml, scrollBelowHeader, dateText, hostName, audio/haptic feedback, swipe classifier
       judgle-sporttech.js  Sporttech proxy address, shared by integrity / qualify / athlete
       judgle-recognizer.js shared $P handwriting recogniser + saved patterns
       judgle-trainer.js    shared "train a digit" modal
       theme.js             theme switcher, home button, footer
       judgle-help.js       the ? button (top-right) and tabbed help sheet
       <page>.js            page-specific code
data/  videos.js (quiz videos)  resources.js (Resources page)  <- add content here
       help.js (the wording of every tool's help window)  <- edit help text here
tools/ judge-history/import.js  Claude's Judge History importer (see .claude/skills/import-judge-panels/SKILL.md)
       dd-clips/strips.js       strips of stills from the owner's videos (see .claude/skills/read-routine-videos/SKILL.md)
tests/ run.js (scoring rules, after editing js/judgle-rules.js: node tests/run.js)
       css-check.js (every stylesheet's { } brackets match: node tests/css-check.js)

Header on every page:  <header class="jg-header"> ... (see the comment above .jg-header in css/theme.css)
Footer line per page: <meta name="jg-footer" content="...">
Help per page:        <meta name="jg-help" content="rtinput">  (id must exist in data/help.js)
Section ? notes:      <button type="button" class="jg-info" data-info="someId" aria-label="..."></button> beside a heading,
                      then <p class="jg-info-text hidden" id="someId">...</p>  (js/judgle-help.js draws the icon and toggles it)
Scripts are classic (non-module) so the site also works when opened straight from disk.
assess.html and assess-admin.html have a Content-Security-Policy (a <meta> tag): only this site's own script files, no inline
scripts or onclick="..." handlers, and requests only to the Worker. If the Worker moves, change DEFAULT_PROXY in
js/judgle-sporttech.js and connect-src in both pages (tests/assess-run.js checks they match).

## Admin tools (home page)
The hidden pages are listed on the home page only under **Admin tools**, after signing in with the editor password.
The sign-in is the plain lock icon at the end of the footer links. It is the same sign-in as AGC Qualification, Events,
Squad and Judge History, so signing in on one signs you in on all of them (and signing out on the home page signs you out there too).
Admin cards share one muted grey style. A small lock on a card (Judge Allocation, Assessment Admin) means that page has its
own password, which it asks for when opened. The list is `ADMIN_TOOLS` in `js/index.js`; cards with `admin: true`
(Video Quiz, Difficulty Trainer) also show there. This only hides links: anyone with the address can open the pages,
but their shared data stays behind the Worker passwords.

## Offline use

`sw.js` is a service worker that caches the whole suite on a phone's first visit, so it opens with no signal.
`js/register-sw.js` registers it on every page. Libraries are self-hosted in `vendor/` (see `vendor/README.md`).

- Pages, CSS, JS and data are fetched fresh when online and fall back to the cached copy offline.
- The Position Analyser's pose model (about 30 MB) is cached the first time that page is used online.
- Video links in the library still need internet.
- **When you add or rename a file**, add it to `PRECACHE` in `sw.js` (the test `node tests/precache-check.js` tells you), and bump `VERSION` in `sw.js` so phones refresh.
- Install on a phone: open the site, then use the browser's "Add to Home screen".

## Electronic Judging Interface (rtinput.html)

- **Undo** in the header takes back the last entry in every input method. The two-finger double-tap also undoes, in Swipe and
  Number Recognition only (Multi-Touch scores two fingers as 0.2; a Grid tap scores as soon as it lands).
- The routine being judged is saved on the device after every entry (`routineDraft` in `js/judgle-storage.js`). After a reload,
  Setup offers it: Resume or Discard. It is cleared once the routine is in the log.
- **Difficulty** (`js/rtinput-dd.js`, in testing): the judge writes DD codes by hand on a full-screen pad (`js/dd-ink.js`). `js/rtinput.js` still runs the
  page, log and unfinished routine, and hands over to `RtDD` when `currentInterface` is `difficulty`. A live routine has no answers, so nothing is marked.
  - `js/dd-live-rules.js` (tests: `tests/dd-live-run.js`) reads the ink, with the marks from `js/ddpad-rules.js`. The same marks can mean two skills (30/ is a 3/4 or 830/), so
    `resolve` finds the likeliest way through the whole routine from where each skill lands. A tumbling pass has no pauses and is read as one string.
  - Only **Misread** teaches Judgle (`ddLearnt`). It also uses the marks taught here or in the Difficulty Trainer, and what was learned there.
  - Log entries have `kind: 'dd'`; the last 20 keep their ink. The CSV has extra columns at the end.
  - Repeats are checked within one routine or pass. DMT and TUM repeats across passes aren't checked yet.
- Reset mid-routine asks first, a deleted log entry can be undone, and a message shows if the device's storage is full.

## Qira HD Simulator (qira.html)

Three modes, chosen above the window. **Standard** waits for the judge: the first skill starts when Space is pressed.
**Timing practice** doesn't: 3-8 warm-up jumps, then the routine starts by itself, about 1.7 s per skill. The judge presses
Space during skill 1. The skill (Skill 3 of 10) shows under the athlete. In every mode a routine is 10 skills and one
out-bounce, with small drifts round the cross. Routines that stop early (4-9 skills) are switched off for now: `shortChance` in the rules file.
Coaching for the start (Left / Right) and the skill count (Up / Down) shows above the keys (above the window on a computer), never in the
Windows-style window. Confirm checks both; Review stays open until they're right. Space during the routine ends the recording:
the judge confirms the part score, then finds the full routine as the last one in Recovery (ESC three times).
**Guided** is the lesson to do first. On the first visit it's the first button and already on; after that it's the last one and Standard opens (`qiraVisited` in storage). It takes the judge through one routine (4 warm-up jumps, 10 skills, one out-bounce): signal
the athlete, start recording, stop recording, details, fewer skills, more skills, shift left, shift right, save. Skill 1 takes off at normal speed, goes into slow motion a quarter of the way through and
stops near the top with the feet at 1:30 (a straight back somersault, so it's clearly a skill) until Space is pressed. Skills 2 to 10 take 1.2 s each, so there's less waiting. The next key is ringed and the others do nothing. The steps are `GUIDE` in the rules file.
The routine, the checks and the wording are in `js/qira-rules.js`. Page code is in `js/qira.js`.

## Explanations (landings.html)

After each ruling, `explainRuling` in `js/landings.js` builds two texts. The main one is written as a CJP talking to a newer judge:
what happened, what we take and why, then the total. Keep it in short, plain sentences with no formulas or coordinates. The exact rule,
newsletter note and foot measurements go behind the **Why?** link. Each fault has its own `say` (main text) and `rule` (behind Why?).
On trampoline, a foot or a fall on the end deck is 1.0 and only a hand is 0.5 (TRA 20.2.2.3). Passes added to a package start with
an empty coach note. Submit moves the page down to Next Pass, with the ruling just
above it (`showNextButton`). Every landing that plays (Next Pass, Replay) snaps back up to the picture (`showPicture`).

## Learning from misses (landings.html)

The rules, limits and wording are in `js/landings-rules.js`. Page code is in `js/landings.js` ("LEARNING FROM MISSES").

- **Real video:** after a wrong stability answer the page offers the example video with the same discipline and deduction. Videos are
  matched by their `landing` label in `data/resources.js`, so a new one is picked up once it has that label. The trampoline videos are
  sorted by outbounce and stability together, so those match on the total. No match (all of tumbling for now), or offline: nothing shows.
- **The line:** each discipline keeps its last 30 landings on the device (`landingsHistory` in storage). From 10 landings it says what is
  good (at least 9 in 10 right) and the one thing most often missed (3 or more times, and at least 1 in 3). Nothing stands out: no line.
- **Practise my misses:** a wrong part of a ruling is a miss until that kind is right three times in a row. About 2 in 3 landings are a kind
  the judge misses; the others deliberately aren't, so the answer isn't always the same. It always scores the whole ruling.
- Only random practice and Practise my misses count. Shared passes and packages don't.
- **Package creator:** the Package and + Add to Package buttons show only with the admin sign-in from the home page (`syncPackageAccess`).
  This only hides them. `?pkg=` links open for everyone.

## Shared links (landings.html)

`?s=` (one pass) and `?pkg=` (a package) links can be written by anyone, so `cleanBlueprint` and `cleanPackageItems` in
`js/landings.js` keep only known fields, and labels and notes are always escaped before they go on the page.

A package link only plays the package. It never changes the package being built on that device. To change a package from its link,
open the link while signed in, open Package, and tap **Edit this package**. It asks before replacing the one being built.

## Results Integrity dashboard (integrity.html)

Watches a Sporttech event and flags results that break the rules in `js/integrity-rules.js` (DD limits, CJP penalties).
Open `integrity.html?event=<sporttech event id>`, or open it bare to pick an event.

- Sporttech sends no CORS headers, so the page reads it through a proxy: the Cloudflare Worker in
  `tools/sporttech-proxy/` (its address is `DEFAULT_PROXY` in `js/judgle-sporttech.js`, shared by all three Sporttech pages), or `node tools/dev-server.js`
  locally (then open http://localhost:8080/integrity.html).
- It sends a HEAD request every 20 s. When Sporttech's ETag changes it downloads the round list and only the rounds
  that changed (tens of KB). The whole event (about 0.9 MB gzipped) is downloaded on opening and every 10 minutes.
- Rules (from the GA Competition Sheets 2025-2028) and limits are at the top of `js/integrity-rules.js`.
  Test cases are built by `tests/fixtures/make-sporttech-fixture.js`.

## AGC Qualification (qualify.html)

Loads several Sporttech events (pick them, or open `qualify.html?events=<id>,<id>&year=2027`), matches athletes across
them and lists who has met the Australian Gymnastics Championships qualifying standards
(GA TRP Technical Regulations 2026 V1, Appendix 1 and sections 9.11-9.13). Uses the same proxy as Results Integrity.

- ToF excluded. TRP: 2nd voluntary less ToF (Senior: better routine; routine 1 when the competition was set up with one
  routine per athlete), plus every individual final routine (quarter-final, semi-final, Final, Final 1, Final 2) scored the
  same way; the best counts. Team finals aren't used. DMT / TUM: qualification rounds only, both passes added.
- International stream only from international stream events (Senior only from Senior), against the division for the
  athlete's age in the AGC year. National stream from Levels events at or above the level, or international events; it's the
  fallback when the international stream isn't reached. Senior met: Junior 17+ isn't shown.
- Age from the year of birth on the athlete record (any event; only the year is ever kept, never the full date), else estimated from international divisions entered, else flagged.
- Details-only events (e.g. last year's AGC): year of birth and gender for athletes in the qualifying events, matched by
  unique name; a Gymnastics Australia event's year of birth wins over a state event's.
- Same athlete: name (words in any order, so a surname typed as the given name still matches) + year of birth,
  or name + club without one. Near matches (one letter out, Matt/Matthew, spacing) are flagged for a manual merge.
- Standards, divisions, `TOF_IN_LEVEL_MARK` and `CLUB_NAMES` (clubs entered more than one way: the name to show, then
  the other spellings) are at the top of `js/qualify-rules.js`.
  Test events are built by `tests/fixtures/make-qualify-fixture.js`.
- **Squads and teams** (the switch at the top, `qualify.html?view=selection`; page code `js/selection.js`): who has hit
  each band of a GA national squad or team (discipline folds, then bands with their marks on the heading), with the
  scores that hit it and how many routines did (×2 hits), a CSV download, and who is close
  (one part short of their lowest band). Uses the Events page's events (on the dashboard or ticked for a squad or team;
  overseas events and results books included), loaded with the shared `js/athlete-data.js`. Teams are grouped by age group, each with its entry count:
  athletes with a band up to and including AGC (`AGC_DATE`, or found from an Australian Championships event in the policy
  year), capped by `ENTRY_CAP`. Rules in `js/selection-rules.js`.
  Only events from the last 12 months are loaded. The events that count for each squad or team are ticked on the Events
  page (`selectionEvents` in the decisions); a squad or team with none ticked counts every international division in the window.
- The AGC events and AGC year come from the Events page (`defaults` in the decisions). People don't pick their own: the
  event picker only shows for a link with `?events=` (testing, or a what-if).

## Events (events.html)

One list of events for the suite, kept on the proxy (`eventLibrary` in the decisions; page code `js/events.js`). Each event
is ticked for what it's used for: Dashboard (Athlete Dashboard), AGC (Scores, or Details only), and Snr squad / Jnr squad /
Snr team / Jnr team (the events that count on Squads and teams). Anyone can see it; saving needs the editor sign-in and goes
in the change log. Saving (worker op `eventLibrary`) also writes the lists the pages read: `athleteDefaults` (dashboard),
`defaults` (AGC events and year) and `selectionEvents` (squads and teams). Until the first save, the page shows those three
lists joined (`libraryFrom` in the worker). Add events with the finder (Sporttech list and results books). Not linked from
index yet.

## Athlete Dashboard (athlete.html)

Pick an athlete to see, per discipline and for qualification, finals or both: highest level competed, ALP level passed,
completion rate, and best / 12-month average / latest for every number (TRP: total, 1st and 2nd routine, DD, time of flight,
HD, execution; DMT / TUM: round total and DD, best single pass and its DD, execution, CJP landing penalty), with a chart of each over time.
Skill by skill (under the chart): average execution deduction per skill and the landing (and CJP penalty in DMT / TUM), for
R1 / R2 / F, tumbling 5 skill (short track) and 8 skill passes separately, from Sporttech's per-skill deductions (`Deducts_G`). Competitions that put the whole
deduction in the A column, and results books, are left out; Sporttech publishes ToF, HD and DD only as routine totals.

- Page order: finder, the athlete (name, Compare button, discipline and rounds), a closed Levels and selection fold
  (Australian athletes only; its line shows ALP passed and each squad / team's best band), tiles, Over time, Skill by skill,
  Every result, then an Admin fold (Same athlete? and Events loaded). The chart legend lists only what is on the chart.
  How the numbers are worked out is the help sheet's Numbers tab (`rules` in `data/help.js`; any page can add one).
- Events are chosen by an editor (Admin → Events loaded → Editor sign-in, the AGC Qualification password) and load for everyone; users
  don't pick events. `athlete.html?events=<id>,<id>` tries events without saving them. The Possible duplicates tick, and the
  Admin flag for an athlete who may have another record, show only to a signed-in editor.
- Compare up to 6 athletes (head-to-head table, a line each, shareable link); choose a club for the club view (sortable
  table, tick athletes to compare). Finished events are kept in the browser (IndexedDB) so return visits load quickly:
  bump `CACHE_V` in `js/athlete-data.js` with the worker's `SLIM_VERSION`.
- Athletes are matched exactly as on AGC Qualification and its shared merges apply. At overseas events the country isn't a club.
- HD counts from `HD_RULE_FROM` (17 September 2026, AUS National Clubs: harsher deductions); earlier HD is faded on the chart.
- ALP level passed: the highest badged level whose marks (GA TRP Australian Levels Program 2025 and Beyond, V1) are met in any
  Levels or international stream qualification round; a higher A level is shown as a note. Men's / women's marks from the
  competition name or athlete record, else women's marks with a "check" note. Routine content requirements aren't checked.
- Selection (squads and teams): for each GA national squad or team the athlete's age fits, the best band hit and the next band up,
  with a tick or cross per part from the one routine (TRP: total, objective = DD + ToF + HD, DD) or round (DMT / TUM: total and
  DD, both passes complete) that came closest. Parts are never mixed across routines. International divisions only, last 12
  months. Scores, bands, ages and the policy year are at the top of `js/selection-rules.js` (2026 policies as a placeholder);
  spec in `docs/selection-spec.md`. The lists of who has hit each band are on AGC Qualification (Squads and teams).
  An athlete with a Senior squad band isn't listed for the Junior squad (`above` in `SETS`).
- Rules, the ALP marks (`ALP`) and international stream → level (`INTL_LEVEL`: U13 5A, U15 6A, U17 7, U22 7A, Senior 8) are at
  the top of `js/athlete-rules.js`.
  Needs the proxy worker's v2 event copies (finals, HD, execution): redeploy `worker.js` after updating.
  Test events are built by `tests/fixtures/make-athlete-fixture.js`.

## Event Analysis (analysis.html)

Medians, averages, spread and completion for whole groups of routines. Hidden: listed only under Admin tools. Groups only, no
athlete is named. Rules in `js/analysis-rules.js`, page in `js/analysis.js`; events are read with the Athlete Dashboard's
`readEvent`, so both pages count the same routines.

- **Events**: a table of the events chosen (one at a time, or a whole year of Worlds, Junior Worlds and WAGC), by age group or
  level, for everyone, finalists or Australians, with a strip chart of every routine.
- **75%, Semi-final and Final**: rows in the table and markers on the strip chart, each with its own button (`levels`).
  On the chart they are flags (S and F) with the number beside them. Dots are only ever blue or, for Australians, green (the owner found
  more colours hard to follow, Jan 2027). Total is the real cut-off where one routine decides it: the lowest score
  that got through (the semi-final is Qualification 2). Every other number is what three in four of those who got through reached
  (`THROUGH_SHARE`). "All ages" has no levels, and WAGC has no semi-final.
- **Trends**: one kind of event after another in date order, for all years or one: World Cups and Worlds together (the default),
  Worlds, World Cups, WAGC and Junior Worlds, AGC or National Clubs. Lines for the median or average, 75%, semi-final and final, with
  the Australians as dots. AGC and National Clubs can be laid over the international line (`homeEvents`). Dashed lines mark the 2025 DD
  values and the harsher HD deductions.
- Australian events are green everywhere: an AUS tag in the chips and tables, and green dots on the chart.
- **Aus v world**: the Australians at a world event against everyone else there, or an Australian event against the same age groups
  at a world event: both numbers, the gap, the share of the rest of the world's routines the Australian number beats, and the world's semi-final and
  final levels.
- Trampoline, double mini and tumbling. Complete routines only; Senior and Levels 8-10 both qualification routines, other
  groups not the 1st routine (no full DD). Double mini and tumbling count each pass, with the landing penalty (CJP) always as an
  average; results books don't print it, so it is E + DD less the pass total.
- Qualification, Qualification 2, finals and team finals are never mixed (`kind` on each routine from `readEvent`).
- Events: every results book, plus every event on the Events page whatever it is ticked for. Each is downloaded only when a view
  needs it. Without the proxy the page still works with the results books.
- World Cups on Sporttech often call their competitions just "Men" or "Individual Women". `readEvent` (`js/athlete-rules.js`) reads those as
  Senior, from Sporttech's own `AgeGroup` or because only Seniors compete there. Overseas events only: Australian ones are never guessed.
- An event that is both a results book and on Sporttech counts once, on every page that joins events (`copies` in `js/athlete-rules.js`, through
  `once` in `js/athlete-data.js`): same WGYM number ("ID 18300"), or the same kind of world event within 3 days. Event Analysis, Selectors and
  Squad keep the results book. The Athlete Dashboard and Squads and teams keep Sporttech's copy when it has every routine, as it has the
  skill-by-skill deductions; the dashboard's Events loaded list says "Listed twice, counted once".
- Copy for email puts a table and the what's included notes on the clipboard (`emailCopy`). The choices are in the address, so a
  link opens the same view.
- Fewer than 10 complete routines is marked `*` (`SMALL`). `≈` marks completion worked out from the scores (`skills` in
  `data/events/index.json`: `counted` or `estimated`).

The graphs, event loading and copying are in `js/analysis-shared.js`, which Selectors and Squad use too. On the spread graph, men and women each
have their own scale for Total, Objective, DD and ToF, and share one for E, HD and landings (`OWN_SCALE` in `js/analysis-rules.js`).

## Selectors (selectors.html)

The start of a set of pages for selectors, hidden under Admin tools. First page: how are scores tracking? Senior individual trampoline
at World Cups and World Championships. Groups only, no athlete is named, so it has no password. Pages that name athletes must have one.
Rules in `js/selectors-rules.js`, page in `js/selectors.js`.

- **Where we are**: of the events Australians entered, how many had one in the semi-final and final, and the range of our best and of the two cut-offs.
- **Spread**: a strip per event with Australians in green, a flag at the semi-final and final cut-offs, and GA's scores drawn through all
  of them. The band and median are left to the pop-up (`quiet`).
- **Tracking**: the semi-final, final and our best from event to event, with GA's scores straight across.
- **Our results**: our best, the place at the end of the competition with its World Cup points, and the gap to the semi-final and final.
  A World Cup that went straight to a final says "none held" and is left out of the semi-final count.
- **Where GA's scores place**: where each total would have placed in the first round of qualification. Green is inside the semi-final.
- **Road to LA 2028**: the next events, which ones count, and how qualifying works (behind the ? icon). Sources are in the rules file.
- GA's scores come from `SETS` in `js/selection-rules.js`, so new policies are typed in once. Bands for one age only are left out.
- When World Gymnastics names the 2028 qualifying World Cups, add them to `OLYMPIC`. Each new season, update `COMING` (a test checks the
  dates against Judge Allocation's `EVENTS`).

## Squad (squad.html)

The second page for selectors, linked from the top of Selectors. One row per athlete in the senior national squad for trampoline, double mini or
tumbling (`DISCS`), against what it took to reach the semi-final and final at a World Cup or World Championships. Rules in `js/squad-rules.js`, page in `js/squad.js`.

- **Private.** The squad is kept by the Cloudflare Worker (`/squad/...`, KV `squad:data`), never in this repo, on the device or in the address.
  Editors open it with the editor sign-in. Selectors have their own password, which an editor makes on the page, and can only look.
- **Usual** (`usual`): the middle one of their complete routines, for the total and for each part by itself. **Best** is beside it, in green when it would have
  made the semi-final. It replaced the average of the best three in January 2027: a best grows with the number of routines it is picked from, and our
  athletes do many at home. With Australian events counted, they matched their usual score at the next World Cup or Worlds 48% of the time, and their
  best three 17%. To check it again, run **Selectors check** from the Actions tab (`tools/selectors-check/check.js`): it reads every event through the
  proxy and prints group numbers, never names.
- **Double mini and tumbling**: one score is a round, both passes added (`round`), because that decides qualification and is how GA's scores are set. The semi-final
  is one pass, so where there is one, the final's level is what three in four finalists scored over both passes in qualification (`level`). E is the total less
  DD, so any landing penalty is already off it. Our athletes matched their usual score at the next World Cup or Worlds 44% (DMT) and 38% (TUM, 16 results) of the time.
- E is usually about 0.7 higher at Australian events than overseas for the same athletes (`homeE`: 0.8 in double mini), so the page says so when Australian events are counted.
- **Where the squad is**: how many are at the semi-final and final scores.
- **Athletes**: simple first, detail on a tap. One row each with their Total, usual score and gap to the semi-final, and the gap on each part in small numbers under it.
  Every row is lined up on the semi-final, so one S line runs down the page (`lineUp` in `js/analysis-rules.js`, `people` in `js/analysis-shared.js`). The buttons above
  show another number for everyone, or Total, DD and ToF together (`together`: Total and DD for double mini and tumbling).
- Tap an athlete: their DD and ToF graphs, a link to their Athlete Dashboard, where their usual score would have placed, GA's team and squad scores, and every event.
- **All the numbers**: the same athletes as a table, closed until it is wanted. In the squad list's order: nobody is ranked.
- Facts, not advice (owner, Jan 2027): show the gaps as numbers and don't say what an athlete should work on.
- **Compare with** picks the event. It opens on the latest World Championships. The year before is loaded last, for the change under Usual.
- **Squad list** (`parseList`): one name a line under a heading for the discipline and Men or Women, or the tables copied from GA's squad page. Names are matched to results as on the Athlete Dashboard.
  Records with the same name are read together unless the years of birth differ or an editor marked them not the same (`find`).

### Results books (data/events)
World Championships, World Age Group, World Cup and World Games results that aren't on Sporttech are converted from the WGYM
results-book PDFs (events on Sporttech don't need one):

    python3 tools/results-books/convert.py book.pdf --id <new uuid> --title "<event title>" --start YYYY-MM-DD --end YYYY-MM-DD

It writes `data/events/<id>.json` (Sporttech-shaped) and adds it to `data/events/index.json`; editors then tick it under
the Results books chip on the Events page. Needs pdfplumber. Reads Swiss Timing books (World Championships, WAGC 2022-23),
the WAGC / Alkmaar layout, Arosa, GymResult (Riccione), Palm Beach 2023, World Games 2025 and Gaofei
(Junior Worlds and WAGC, Nanjing 2026) books; the script's header lists
them and the `--only` / `--division` options for a book holding two events. Skills done aren't in most books, so complete
routines are estimated (see the script's header); Arosa, Riccione, Junior Worlds 2026 and WAGC 2026 give them.

## Judge Assessment (assess.html, assess-admin.html)

For Gymnastics Australia Education. GA builds **exam packs** on the admin page: sections of execution (TRP, DMT, TUM:
a deduction per skill and the landing, each with a tolerance either side of the panel's answer) or DD (each skill's DD
code and DD, and the total, marked exactly). A **course** (e.g. NSW Advanced Silver May 2026) uses one pack and has its own
code. Judges sign in on `assess.html` with the code (or the link `assess.html?code=XXXX-XXXX`), their name and GA judge
number, type their answers and submit.

- **The panel's answers stay on the server.** Storage and marking are in the Cloudflare Worker (`tools/sporttech-proxy/worker.js`,
  `/assess/...`), with its own KV store and admin password (setup in `tools/sporttech-proxy/README.md`). Judges get only the
  videos and the number of skills, except for practice sections, which they can check on their phone.
- **Import exam pack** loads a pack file (JSON, the stored pack shape: deductions and DD in tenths, video as a Drive link)
  into the editor unsaved. Packs built from GA's answer slides are sent to the owner as files, never committed: the
  answers must not go in this public repo. Checks are `importPack` in `js/assess-rules.js`; the server checks again on save.
- DD auto-fill works out direction from the code: odd half twists are forward, so no backward bonus (§17.1.6.1).
- Results are always marked against the panel's answers as they are now: correcting an answer re-marks every judge.
  Results: score, per section, too much / too little and consistency on execution, place, item analysis, CSV.
- DD codes are compared in one standard spelling worked out with the DD Trainer's rules (`AssessRules.canonCode`), so the
  same skill written another way still matches. `tests/assess-run.js` checks this against `DDRules.codeMatches`.
- Videos: `js/assess-video.js` is the only file that knows where videos live (Google Drive `/preview` for now, or a direct
  https video file). To move to Cloudflare R2, change the routine links (or add an `r2` provider there).
- Answers are kept on the judge's phone as they type and saved to the server every few seconds.
- A submission is stored apart from the autosaved answers, so an autosave that arrives late can't undo it. Submitting also
  waits up to 5 seconds for an autosave still on its way. If submitting fails, the answers stay on the phone and autosave carries on.

## Judge Allocation (judge-allocation.html)

A private planner for allocating Australian WGYM judges to the 2027 events. Not linked from the home page, and marked so
search engines skip it.

- **Nothing confidential is in this repo.** Judge names, emails, brevets, notes, nominations and allocations are kept by the
  Cloudflare Worker (`/alloc/...`, one KV entry `alloc:plan` in the `QUALIFY` store) and only sent to someone signed in with
  the allocation password (`ALLOC_PASSWORD` secret; setup in `tools/sporttech-proxy/README.md`). The page code, the 2027
  event list and the requirement rules (`js/alloc-rules.js`) are public.
- **Editing judges:** tap a judge in the list, then Edit, or + Add judge (`saveJudge` in `js/alloc-rules.js`): name, emails, brevets,
  upgrade used, not available, a note, and 2025-26 events with their group and disciplines. Deleting a judge also takes them off
  the events, nominations and pick lists. Undo covers all of it.
- **Backup:** gear, Data downloads everything as a .json file. Restore a backup reads one back (everything, or judges only). The
  first sign-in with nothing stored asks for one. A **patch** (`readPatch`) can be pasted in the same place: `copy` (same event
  added to another discipline) or `move` changes, matched by the judge's name and the event as shown on their card.
- Suggest keeps to a slot's pick list, and to nominated judges when "Nominated only" is on. If that leaves nobody, the slot stays empty.
- Wide screens show the events grid and the judges panel side by side on one screen, with drag and drop. Phones show the
  events as cards; + Choose opens the judges list from the bottom. Tap a name, then Move or swap, then a free place
  or another name (swaps are offered only where both judges hold the brevet).
- Each judge's category status for the next cycle, event counts, no-event flags, clashes and nominations update on every change.
  Rules: `js/alloc-rules.js` (EVENTS, REQ, DEF_RULES).
- Saving: every change is sent about a second later, per part (register, allocations, nominations, pick lists, notes). Other devices
  pick it up within 30 seconds, or when the page is opened again. If two devices change the same part, the page asks which to keep.
- A copy is kept on the device while signed in (only for the tab, or 30 days with "Keep me signed in"), so it opens offline.
  Signing out from the gear clears it.
- Nominations: .xlsx (read by `js/xlsx-lite.js`, no library), .csv or pasted rows; matched by email, then name.
  An import replaces them all and lists what changes first (`nomChanges`). One judge's can be changed by hand: tap the judge,
  then Nominations (`nomBoxes`, `nomsFromBoxes`). Taking a nomination away doesn't take the judge off the event.
- Notes: each appointment can have a short note (note icon on the name). Notes are saved as their own part, follow a judge
  who is moved, and print under the name in the email summary. Removing a judge from an event deletes their note there (`tidy`).
- **Summary** button: Plan by event (`planSummary`: who nominated, who was selected with the note on each, and the event's reason, then
  anyone nominated but not selected) or Overview (`summary`). Reasons are typed under each event's name (`set.why`).
- **Cycle totals:** events that count in 2025-26 plus the plan. By discipline on each name, under each category badge and in the message
  while dragging (`cycDisc`, `cycIf`). The Cycle column counts each event once (`cycCount`). Reserves, declined and uncounted events are left out.
- **Plan tags:** the owner's plan for each judge this cycle (`TAGS` in `js/alloc-rules.js`; a judge's `tags` are in the private
  register). Ticked on the judge's form, or set by a patch (`{ op: 'tag', judge, tags }`). For show and filtering only.
- **Replies:** the owner hears back outside Judgle and marks each one: tap a name, then Accepted or Declined (`set.rep`:
  `event|disc|judge` = `yes` / `no`). A judge who declined stays listed but isn't counted anywhere, and their place opens up.
  Moving or swapping clears the reply. The email summary lists who accepted, declined and is still to answer (Replies tick box).
- **History:** each save sends what changed in plain words (`describeChanges` compares the plan with the last copy read or saved).
  The Worker keeps the last 500 saves in its own KV entry, `alloc:log`, behind the same password (`/alloc/log`).
- Reserves: tick Reserve behind the note icon. A reserve stays listed on the event but doesn't fill its slot, count as an event or
  help keep a category (the owner's ruling, Dec 2026). Kept in the pick lists part as `set.res` (`event|disc|judge`).

## Judge History (judge-history.html)

A private record of who has judged which panels: state sanction, national and national clubs. Not linked from the home page,
and marked so search engines skip it.

- **Nothing confidential is in this repo.** The panels are kept by the Cloudflare Worker (`/judges/...`, one KV entry
  `judges:data` in the `QUALIFY` store) and only sent to someone signed in with the editor password (the same sign-in as
  AGC Qualification and Events). The page keeps no copy on the device, only the filters.
- Search a judge, or filter by level, apparatus, role, state and years. The list has a column per discipline (TRP, DMT,
  TUM; synchro counts as TRP; reserves are kept but never shown or counted): panel spots, the roles (C Chair, D DD, E, H HD or ToF) and how long since they last judged it, coloured green
  (under a year), orange (1 to 2 years) or red (2 years or more). Tap a discipline to sort by most spots, then most recent,
  then longest since. A judge's card shows events, panel spots, first and last dates, states, a roles-by-apparatus table
  with the last date and time since for each apparatus, and every event.
- **Names:** a full name matches across states; a first name on its own only within its state (`sam|VIC`). Editors tick
  names and Merge them into one judge (`people` in the stored data: a name and its name keys), so later imports match by
  themselves. A first-name-only judge's card offers full names with the same first name in that state. Split back undoes it.
  **Suggested merges** lists likely pairs: a first name and a full name with that first name in the same state, and full
  names one letter apart or with a short first name (the AGC Qualification name matching). Merge, or Not the same to stop
  suggesting the pair (`notSame` in the stored data). Tick pairs (or Tick all) and Merge selected to merge many in one
  save (`mergeMany`): pairs that share a judge become one, and each keeps the full name (`fullestName`: a full name over a
  first name alone, then the longer first name, then the spelling with more panel spots).
- **AGC qualifying events** (under the judges list, which folds away): the events ticked for AGC scores on the Events
  page, each ticked when its panels are here (`agcPanels` in the rules). A state event matches that state's panels dated
  3 days before to 6 days after its start; National Clubs and the AGC match those panels in the same year. An editor can
  link the panels by hand (`agcLinks` in the stored data, worker op `agcLink`) when the dates don't line up.
  An envelope under each event still without panels drafts a friendly email (opens Gmail's compose window) to that state's judging coordinator asking for
  the panels. None for National Clubs and the AGC (the owner runs those). Coordinators are typed in once and kept only in the
  private data (`contacts`, worker op `contact`), never in the repo.
- **Importing:** .xlsx (any tab: the importer picks the tab that reads best, or choose one), .csv or pasted rows, one row per
  judge per panel. Columns: Judge (or Given name + Surname), State, Event, Date or Year, Discipline or
  Apparatus (or a Panel name like `13 TRP1`), Role and / or Position, Session. The Panels setting (State sanction, National panel, National clubs) applies
  unless there's a Level column. For a sheet with no Event or Date column (the Sporttech Upload tab of a national panel
  workbook) the editor types them. An event is keyed by level, state, name and year: importing it again replaces it.
  Two competitions with the same name in one year (rows more than 14 days apart) are kept apart: the earliest keeps the
  name, later ones get the month, e.g. "(November 2026)" (`splitByDate`).
  Where Role says Other, a "Role as written" column is read instead ("Exc 1" is E, "Judge 4" is E, "HD1" is HD). Rows for
  admin duties (VSA recording) and "Video" / "Video Replay" written in a judge's slot are left out.
- **Importing through Claude** (the usual way): panel lists come in many layouts (emails, sheets, PDFs), so the owner
  sends them to Claude, which follows `.claude/skills/import-judge-panels/SKILL.md`. Claude writes the rows, checks them
  with `tools/judge-history/import.js` (new names, likely same judges), and imports once the owner says yes. It uses an
  **import key** that an editor makes on the page (Import tools link at the bottom, then Import key for Claude; the sheet
  importer is there too, hidden until that link is tapped). The worker keeps only its SHA-256. The key
  can read and change the panels but not make or turn off keys; a new key replaces the old one, and Turn off stops it.
  The AGC and National Clubs panel PDFs ("AGC 2026 - (Updated ...)" layout) are read by `readPanelPdf` in
  `js/judge-history-rules.js`, run by the script with PDF.js from npm (not on the website).
- **Backups:** the Worker backs the history up once a month, and just before the first change of a day. It keeps 6 monthly, 5 from
  before changes and 2 from before a restore (`JH_KEEP` in the worker). They are in the same private store (`judges:backup:<id>`, listed in
  `judges:backups`), so they cover a bad import or a deleted event, not the loss of the Cloudflare account. Backups near the
  bottom of the page lists them with Restore (worker op `/judges/backups`, editors only: not the import key). A restore is saved as one
  more change: the change log carries on, and what was there is backed up first. The daily run is `crons` in `wrangler.toml`.
- Rules (roles, apparatus words, headings, matching and counting) are at the top of `js/judge-history-rules.js`.

## Tests (run automatically on every push)

- `node tests/run.js` - rules tests (shape, scoring and landing rules).
- `node tests/integrity-run.js` - Results Integrity rules (name matching, DD penalties, CJP penalties).
- `node tests/qualify-run.js` - AGC Qualification rules (standards, age, matching athletes across events).
- `node tests/athlete-run.js` - Athlete Dashboard (rounds, best / average / latest, HD rule change, levels).
- `node tests/analysis-run.js` - Event Analysis (which routines count, medians, Australia v the world, notes, the Nanjing 2026 numbers).
- `node tests/selectors-run.js` - Selectors (places, World Cup points, Olympic qualifiers, our best, where GA's scores place, dates match Judge Allocation).
- `node tests/squad-run.js` - Squad (reading the list, matching names, which routines count, usual score, gaps, places; made-up athletes only).
- `node tests/selection-run.js` - Squad and team selection bands (same-routine check, ages, two-routine totals).
- `node tests/qira-run.js` - Qira HD Simulator, Timing practice: every warm-up count, routine length and press time, and that
  following the coaching always ends with the right start and skill count. Also Guided's routine, steps and wording.
- `node tests/landings-run.js` - Landings Trainer: what counts as a miss, the plain line, Practise my misses, and which videos match.
- `node tests/worker-run.js` - Sporttech proxy worker: shared merges, editor password, saved event copies, judge assessment,
  judge allocation storage and its password, judge history storage (editor sign-in, import, merge, split, backups and restore), the squad and the selectors' password.
- `node tests/assess-run.js` - Judge assessment helpers: typed deductions, fast entry, DD codes, video links, CSV.
- `node tests/alloc-run.js` - Judge allocation: category requirements, clashes, Suggest, nominations import, email summary
  (made-up judges only).
- `node tests/judge-history-run.js` - Judge History: reading state and national clubs panel sheets and panel PDFs, roles,
  apparatus, dates, name matching, merges, suggested merges, time since, filters and counts (made-up judges only).
- `node tests/dd-run.js` - Difficulty Trainer rules: DD codes, DD for trampoline, double mini and tumbling, repeats, real routines (World Cup men's bonus).
- `node tests/dd-bulk-run.js` - Difficulty Trainer bulk check: thousands of routines and passes at every level and DD range. DDs, links between skills, level requirements, repeats, totals, and that made-up trampoline routines are realistic.
- `node tests/dd-viewer-run.js` - Difficulty Trainer figure on all three apparatus: hands and feet stay put, nobody goes through the bed or track, nothing jumps between frames,
  flights obey physics on all three (measured on the figure's own bones), twist speed and the clock positions where twists start and finish, and outfits (front and back differ, shorts never match the top).
- `python3 tests/results-books-run.py` - results-book converter: names, skill-count estimates, and every file in data/events
  (shape, index.json, no full dates of birth, skill counts still match today's rules). No PDFs or pdfplumber needed.
- `node tests/dd-real-run.js` - Difficulty Trainer real routines reader (tools/dd-real/gather.js): complete routines only, no names.
- `node tests/precache-check.js` - every file a page uses is in the offline cache list.
- `node tests/browser-smoke.js` - opens every page in a headless browser: footer, help sheet, themes, phone width,
  Position Analyser rules, quiz and pose model, reloading offline, and Judge Allocation's "Changed on another device"
  (two devices, Keep mine / Use theirs, against the real worker with a pretend KV store). Needs `npm i --no-save playwright`.
  Add a group name to run one tool's tests only, e.g. `node tests/browser-smoke.js dd`. The Difficulty Trainer has five groups:
  `dd` (the page and the 3D), `dd-links` (levels, Pass 2, the menu and links), `dd-camera`, `dd-travel` and `dd-write`.
- `node tests/pick-tests.js` - chooses the browser test groups a change needs. A pull request runs only those, side by side;
  `main` runs everything. `node tests/pick-run.js` tests it.
- `node tests/webkit-smoke.js` - Safari (WebKit) on an iPhone-sized screen: each home-page tool loads without errors,
  help opens, no sideways scrolling, and the Difficulty Trainer shows its 3D view. Needs `npx playwright install webkit`.

Going live (Dec 2026): `og-image.png` is the link preview picture (index.html `og:` tags); `404.html` is the
Judgle-styled "page not found" (GitHub Pages serves it for any missing address); the footer's "Send feedback" link is
`feedback` in `data/meta.js` (a Google Form; empty falls back to GitHub issues).

## Difficulty Trainer real routines (data/dd-real.json)

`tools/dd-real/gather.js` reads the per-skill DD of every complete routine at the Australian Sporttech events the
editors chose (Athlete Dashboard and AGC Qualification lists), from competitions that enter DD skill by skill. It keeps
only the discipline, level or age group, gender, round and the skill DDs: no names or clubs. GitHub Actions runs it
(`.github/workflows/dd-real.yml`) on the 1st of each month or on demand, and offers the result as a pull request.
The Difficulty Trainer uses it to make routines that look like real ones at each level.

## Difficulty Trainer athlete

The athlete is one smooth body that bends (`js/dd-body.js`), with the outfit, face and shorts drawn on it by `js/dd-outfit.js`. The two
body shapes and the hair are in `data/dd-body.js` (about 750 KB, 235 KB to download), made by our own tool: change
`tools/dd-body/build.js` and run `node tools/dd-body/build.js`. Muscle, the face, folds and hair strands are drawn on top by the shader
(`relief`, `face`, `folds`, `strands` in `js/dd-outfit.js`). The hairline is in both files: change them together.
Skin and fabric are kept matt (the owner found shiny ones doll-like). The boards round the hall carry the real logo (`DDLook.logo`). No bought or downloaded models. Joint lengths are `BODY` in
`js/dd-body.js`; the movement depends on them.
**No two athletes alike:** face shape, build, hair style and beard come from the routine number (`person` in `js/dd-viewer.js`), so a shared
link shows the same athlete. The faces are the same two shapes nudged on the graphics chip (`WARP` in `js/dd-outfit.js`). Hair styles are the
`HAIR` list in `js/dd-body.js`: high or low bun, ponytail, high ponytail and plait; crop, buzz cut and curls.
**Somersaults obey physics on all three apparatus** (`js/dd-viewer.js`: `weigh`, `solve`, `truePath`). The middle of the body's weight flies the curve, not the hips. The
poses are given, and the turn is worked out from them: it speeds up in a tuck and slows as the body opens. A twisting body leans to one side. The trampoline bed is a
spring. Between skills the turn and the speed carry on through the feet (`bedLean`, `hipsCarry`, `turnThrough`). Change a pose and the turn follows by itself, so don't set the turning speed by hand. Details: "True to physics" in `docs/dd-trainer-spec.md`.
**The athlete moves like the ones on video** (Dec 2026): legs and feet together, one arm higher than the other to start and stop a twist (`armsToTwist`), an arched
take-off going backward (`ARCH`), a rounded back in a tuck or pike, and shoulders that lift with the arms. Details: "Like a person in the air" in the same file.
**Ponytails and plaits move by themselves** (`js/dd-hair.js`): gravity, air and the pull of the head, in the routine's own time, so slow
motion slows them too. The same moment always looks the same, however you get to it.

## Difficulty Trainer arena look

`js/dd-look.js` makes the hall look real: soft light and reflections (a small picture of the hall's lights, worked out when the page
opens), the woven bed, vinyl pads and mats, the drape behind the stands, and the seated spectators. It is all drawn by code, with no picture files.
**If a computer stops the 3D** (too much work for its graphics), the viewer comes back by itself in a simpler version and starts that way
for the next 30 days on that device. `dd.html?simple=1` starts it on purpose. Drawing code must not measure (`fwidth`, `dFdx`) inside an `if`
or a function: Windows gets very slow with it. Materials are kept and used again for the next athlete (`patched` in `js/dd-outfit.js`).
Men, women and each kind of hair have their own short drawing code: one long version for all of them crashed Microsoft's shader compiler, and
the 3D with it, on every Windows PC. `tests/windows-smoke.js` checks this on a Windows machine on GitHub for every pull request.
How light behaves on skin and fabric is `SURFACE` in `js/dd-outfit.js`. The drape is nearly black and the crowd calm on purpose, so
the athlete stands out (a light from behind edges dark leotards and hair) (`QUIET` and `dim` in `js/dd-viewer.js`). On the slowest phones the soft light and crowd switch off.
The stands, walls and roof (layer `FAR`) are a separate, slightly soft picture that is only drawn again when the camera moves (`backdrop` in `js/dd-viewer.js`). New things behind the
barrier go on that layer; things in front of it don't. The shade in the folds of the body and under the feet is worked out per point from thirteen bars (`shade` in `js/dd-outfit.js`).

## Difficulty Trainer made-up routines and levels

Made-up trampoline routines follow what real ones do (`realisticAt`, `realisticOrder` in `js/dd-rules.js`): no untwisted front somersaults, only
somersaults found in real routines, triples together from skill 1, straight doubles in the last two skills, and no singles to speak of in
elite routines. New links carry `v=2`; a link without it was made before these rules and still gives its old routine or pass.

Made-up double mini and tumbling passes take the DD of each skill from a real Australian pass, then fill it with skills athletes do
(`generateDMT2`, `generateTUM2`, `DMT_SKILLS`, `TUM_SKILLS`). `node tools/dd-real/patterns.js` prints the pattern tables from
`data/dd-real.json`. New tables change what `v=2` links give, so raise the link version (`RULES_V` in `js/dd.js`) with them.

**ALP levels are off the menu** on all three disciplines, but all their code is kept: set `SHOW_ALP_LEVELS` to `true` in `js/dd.js` to bring them
back. A link to a level (`lvl=`) still opens it, and a level saved on a device gives real routines instead.

## Difficulty Trainer faults on trampoline Levels 1 to 3

With Easy mode off, each Level 1 to 3 trampoline athlete has small, medium or large faults for the whole routine (picked by the routine
number): open shapes, bent knees, feet apart or not pointed, arms away from the body, opening late, piking down, and a low chest on
landing. Jumps, seat drops and back and front drops have them too. They never change the DD code. The sizes come from the owner's
marked and club videos (body positions only); they are in `levelFaults` in `js/dd-rules.js`.

## Difficulty Trainer outfits and twist aids

`js/dd-outfit.js` gives each athlete a leotard or singlet with a clearly different front and back and a stripe down each side, picked
by the routine number and drawn by the 3D view itself (no picture files). Options has **Twist help** (light chest and dark back, with the
execution faults left in) and **Slow twists** (normal speed, slowing only while the athlete twists).

The trampoline and double mini beds move like real ones: the edge pulls in and the springs stretch as the athlete goes down, and the bed
ripples after each take-off (`bedRing`, `edgePull`). The tumbling track dips a few centimetres under each landing of the feet or hands, and the landing
mats dent (`GIVE`, `softTop`).

Trampoline routines start with one straight bounce and end with a lower outbounce, then the athlete stands still (not in the Skill lab or Skill progression).

Trampoline and double mini athletes wear white trampoline shoes or ankle socks, as the dress rules ask (`footCover`). Tumblers are barefoot.

On trampoline a coach stands on the far side with a throw-in mat, as at a competition (a woman or a man, who doesn't move).
On double mini each pass starts with the leap off one foot from the run-up, and ends standing with the arms overhead (`makeJumpOn` and `P.finish` in `js/dd-viewer.js`).
The coach stands beside the spotter bed with the mat. There is no coach on tumbling.

**Tumbling Levels 1 to 3** are the set ALP passes (rolls, handstand, cartwheels, round-offs, jumps). They are answered by name ("forward roll" or FR)
and most have no DD. `js/dd-ground.js` moves the athlete for them: the positions of each skill over time are in `MOVES`, and whatever is
on the track (hands, feet, back) stays put while the body rolls over it. The passes and the names accepted are `ALP_TUM` and `GROUND` in `js/dd-rules.js`.

Double mini passes land about 55% in Zone A, 27% in B and 18% in C; tumbling about 60% in the landing zone, 20% in the landing area
outside it and 20% on the track. The routine number picks the spot (`LANDINGS` and `landingSpot` in `js/dd-rules.js`). It changes no DD.
The Skill lab plays one DD code or a typed list of codes. Each code shows as it plays.
**Skill progression** (trampoline, in the level drop-down) is for watching: 35 skills from 40o to 844/, each with its DD code and DD,
and no answer boxes.
The player can loop one skill, step a frame at a time, and be swiped for the next or previous skill. The 3D view lowers its own detail on
slow phones and doesn't draw while paused or off screen.

## Difficulty Trainer skill clips (movement)

`tools/dd-clips/extract.js` reads the body position in each frame of real skill clips with MediaPipe Pose (the same
library as position.html, run through `tools/dd-clips/pose.html`). It reads each frame the right way up and upside down
and keeps the clearer one, so somersaults read too. GitHub Actions runs it by hand (`.github/workflows/dd-clips.yml`):
it downloads the clips from a Google Drive folder shared as "Anyone with the link", and pushes only the body positions
(no video) to the `dd-clips-data` branch. They are used to tune the athlete's take-offs, kick-outs and landings.

`tools/dd-clips/strips.js` makes strips of still pictures from a video, so skills can be counted and timed by eye. The
videos stay on the owner's computer. How to use it, and how to read codes from the strips, is in
`.claude/skills/read-routine-videos/SKILL.md`. No footage or names ever go in the repo: only codes, positions and times.

## Judge Education Designer: live score

On Review, trampoline routines have **Live score on the video**. The parts of the score build up after each skill, in the preview and in
the exported video, always marked Demo and Provisional: E-Score, HD, ToF, DD and the total bottom left, and the bed map with that skill's
ToF above it bottom right. HD zones and DD codes are entered on Review (one judge's deductions count twice, so E is out of 20). HD or DD with
a gap stays off the video. **Time of flight is made up** (`demoTof`: random times around the usual for the DD, the same each time for a routine)
and is never saved to the .json or .csv. The sums are in `js/live-score-rules.js` (`tests/live-score-run.js`), the drawing is `drawLiveScore`
in `js/jed.js`, and DD codes are read with `js/dd-rules.js`. It is a demonstration of the idea on video, not a live feed.

## Rules version and About page

`data/meta.js` says which Code of Points and newsletters the suite follows, and when it was last checked.
It feeds the footer on every page and `about.html`. Update it whenever you check the suite against a new document.

## Writing DD codes by hand (dd.html and rtinput.html)

**Write it by hand** in the Difficulty Trainer (`js/dd-write.js`, shown where there is a touch screen) plays a routine on top with the pad below, then marks
what was written against the answers. Difficulty in the Electronic Judging Interface uses the same pad for live routines, with nothing to mark against.
It began as a test page called DD Pad: `ddpad.html` now only sends old links on.

- Shorthand: the somersault count is left off (001< is 12001<). A dash or 0, then half twists, then always the shape.
- `js/dd-ink.js` is shared by both pages: the pad, the writer (strokes into skills or a tumbling pass) and teaching marks.
- Reading a skill (`js/ddpad-rules.js`, `tests/ddpad-run.js`): strokes are grouped into marks every sensible way and the best fit wins. Only the last mark
  can be a shape. A skill nobody does (51<, 014/) costs more, but how popular a skill is makes no
  difference: a judge's slip must be read as the slip it is, not put right. It uses the $P recogniser in `js/judgle-recognizer.js`, but its own patterns: marks taught
  here don't change the digits trained in the other tools.
- `js/dd-live-rules.js` (`tests/dd-live-run.js`) adds every landing, jumps, double mini and tumbling, the DD totals and repeats, and `fits` (is this code the answer?).
- A pause ends a skill (a clear pike needs less). It always moves on: a skill that can't be read is left blank, with its ink. One buzz: read. Two: unsure. No sounds. More skills than a routine has means a pause split one, so the best pair is joined.
- In the trainer, what was written is lined up with the skills by code and by time, so a missed skill doesn't make the rest wrong. Misread corrects what Judgle read, and My mistake confirms the
  reading when the judge was wrong, so Judgle's reading and the judge's accuracy are scored apart. Your DD is worked out from what was written: repeats count 0, triple bonus included.
- A routine finishes as soon as the pause after the last skill is up. In the trainer that skill has to be written after it is half-way through; if fewer skills were written
  it waits for the last landing (then 1.5 seconds after the finger lifts, or 2.5 if the last skill isn't written). Live, it waits 2.2 seconds if a pause may have split a skill (`split`). A double mini pair carries on to pass 2 by itself.
- It learns (`ddLearnt`) from Misread, My mistake and codes that match the answer, unless a mark looks much more like another one. A few of each mark are kept, and the ones the judge confirmed have their own places.
- The last 20 routines stay on the device with their ink (`ddPadTries`). **Save my writing** makes a file of them, to tune the reader on real writing.
- It also looks at how the finger moved: a circle turns most of the way round and a pike doesn't, a 3 ends at the left and a 2 at the right.
- Not offered on tumbling Levels 1 to 3 (skill names) or the skill progression.
- The made-up writing in the tests can't show how well a real hand is read.
