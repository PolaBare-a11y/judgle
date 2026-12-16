# Selection dashboard: spec (draft)

Status: phase 1 built (16 Dec 2026): `js/selection-rules.js` and the Selection card on the Athlete Dashboard.
The 2026 GA Selection Policies Part B (squad and team, senior and junior) are a placeholder until the 2027 policies are
out. When the 2027 scores and events arrive, swap the numbers at the top of `js/selection-rules.js`. The code doesn't change.

Phases:
1. Engine and athlete page (done).
2. Lists for each rule set (done: Squads and teams on AGC Qualification, qualify.html?view=selection).
3. Age group entry counts (done: on the team lists, per age group; AGC date found from the event list or set in `AGC_DATE`).

## Idea

One engine and several rule sets. The AGC qualification work already does the reading of Sporttech data, athlete matching, age and gender. Each rule set says four things:

- which events count, and over what date window
- which age bands apply
- the standards for each band
- how a routine or pass is scored for it

Every rule set is asked the same question: "what is the best band this athlete has hit?"

Rule sets:

- AGC qualification (existing: `qualify-rules.js`)
- Senior National Squad, TRP
- Senior National Squad, DMT/TUM
- Junior National Squad (TRP/DMT/TUM, including Team Future)
- Senior teams: World Cups and World Championships, TRP and DMT/TUM
- Junior teams: Junior Worlds and WAGC, TRP/DMT/TUM

2026 results aren't shown as outcomes. 2026 numbers are only used to build and test the engine.

## Band test (decided)

To hit a band, every number has to be met **in the same routine or round**:

- **TRP:** total score, objective score (DD + ToF + HD) and DD
- **DMT/TUM:** total of both passes and combined DD, from the same round

This matches the direction expected for the 2027 policies. The 2026 squad policy wording ("selectors will consider") was looser.

An athlete with a Senior squad band isn't listed for the Junior squad (decided). The headline is the highest band hit. Tiers ordered by age (for example Developing 17/18) only apply if the athlete's age fits them. Ages are worked out for `POLICY_YEAR` (2027).

**Component ticks (decided):** each band shows ✓ or ✗ for each component: TRP Total, Objective and DD; DMT/TUM Total and DD. Each ✗ also shows the gap, for example "Objective ✗ 0.4 short".
- When a band is hit, the ticks come from the routine (or round) that hit it.
- When it isn't hit, the ticks come from the closest routine: the most components met first, then the smallest total shortfall. The athlete page names which event and round that was.
- Ticks are never mixed across routines. Three ticks from three different routines would look like a hit when it isn't. The best figure for each component across all routines can go in a separate "bests" line, labelled as such (not built yet).

## Scoring differences from AGC

- **Time of flight stays in** the TRP total and the objective score. AGC takes it off international marks.
- **Only international individual divisions count.** That covers AGC, NCC, World Cups, World Championships, World Games and WAGC/Junior Worlds. Overseas WGYM events whose rounds don't name a division count too. Levels rounds never count. VSAs are secondary, and the squad policies only use them when a total score exists.
- **DMT/TUM:** complete passes only. A round is qualification, or a final round with two complete passes. DD must come from the same round as the total.
- **TRP senior:** each routine is scored on its own (either voluntary, or a final). A 1st routine with no DD isn't used.
- **Junior team TRP 11-12, 13-14 and 15-16:** these use a two-routine total (for example 94.9) and a two-routine objective score. 17-21 uses one routine (for example 56.0). Built as R1 + R2 from the same qualification round, both objective scores added, and the higher DD of the two. See the open questions.
- **Tumbling double somersault:** some junior team tumbling scores need a double somersault in one pass (*) or in every pass (**). Sporttech results can't show this, so these get a "check" note.
- **Window:** the last 12 months up to today (`MONTHS`). Only dashboard events in the window are loaded.
- **Counting events (decided):** editors tick the events that count for each squad or team (the policy's nominated events), on Squads and teams > Events that count. None ticked: every international division in the window counts.

## Views

1. **Athlete page (built):** one row per rule set, showing the best band hit, the event and round it came from, and the next band up with its component ticks and gaps.
2. **List per rule set (built):** everyone who has hit each band, filtered by discipline and gender, grouped by band (age bands are their own groups), plus a "Close" group: no band yet, every part but one of the lowest band met. The club filter narrows it.
3. **Age group overview (team entries, built into the team lists):** for each team event, discipline, gender and age group, the number of athletes who have hit the objective requirement, **up to and including AGC**. This is the entry count for WGYM entries, which are due before final selection. It is capped at the team maximum (4 per gender per discipline per age group). For example, "13-14 Women TRP: 2 hit → 2 entries". This isn't a per-athlete counter.

## 2026 placeholder numbers

Units are points. TRP rows are Total / Objective / DD. DMT and TUM rows are Total / DD.

### Senior National Squad TRP (born 2009 or earlier)

| Tier | Men | Women |
|---|---|---|
| Podium | 60.5 / 44.0 / 17.3 | 55.7 / 39.6 / 14.5 |
| Podium Ready | 59.5 / 43.3 / 17.1 | 54.5 / 38.8 / 14.3 |
| Podium Potential | 58.0 / 43.0 / 16.6 | 53.5 / 37.9 / 13.5 |
| Developing Snr | 55.5 / 41.0 / 15.6 | 52.5 / 36.5 / 13.0 |
| Developing 19/22 | 54.5 / 40.0 / 15.0 | 52.0 / 36.0 / 12.0 |
| Developing 17/18 | 53.5 / 39.0 / 14.0 | 51.0 / 35.0 / 11.0 |

Events: AGC and NCC (international divisions), World Cups, World Championships. VSAs and GA-endorsed events are secondary. Maximum 8 per gender.

### Senior National Squad DMT/TUM

| Band | Men DMT | Men TUM | Women DMT | Women TUM |
|---|---|---|---|---|
| Senior | 52.0 / 15.2 | 45.5 / 11.6 | 48.0 / 11.2 | 43.0 / 9.1 |
| 19-21 | 50.5 / 14.0 | 42.5 / 8.9 | 47.5 / 10.8 | 41.0 / 7.5 |
| 17-18 | 49.5 / 12.8 | 41.0 / 7.5 | 47.0 / 10.4 | 40.5 / 7.2 |

Events: AGC, NCC, World Cups (DMT), World Games, World Championships.

### Junior National Squad (Junior: born 2004-2013; Team Future: born 2011-2015)

TRP:

| Band | Men | Women |
|---|---|---|
| Junior 18/22 | 53.0 / 37.0 / 12.0 | 50.0 / 34.4 / 10.4 |
| Junior 15/17 | 51.0 / 36.0 / 11.0 | 49.0 / 33.2 / 9.7 |
| Junior 13/14 | 50.0 / 35.0 / 10.0 | 48.0 / 31.8 / 8.8 |
| Team Future 12/15 | 47.0 / 32.0 / 8.5 | 46.0 / 30.3 / 7.8 |

DMT/TUM:

| Band | Men DMT | Men TUM | Women DMT | Women TUM |
|---|---|---|---|---|
| Junior 18/22 | 48.5 / 11.6 | 42.5 / 8.9 | 46.5 / 9.6 | 40.5 / 7.2 |
| Junior 15/17 | 47.0 / 10.4 | 41.0 / 7.5 | 45.5 / 8.4 | 40.5 / 7.2 |
| Junior 13/14 | 46.0 / 9.2 | 40.0 / 7.1 | 45.0 / 8.0 | 40.0 / 6.9 |
| Team Future 12/15 | 45.0 / 8.1 | 39.5 / 6.5 | 44.0 / 6.8 | 39.5 / 6.5 |

Junior Squad: maximum 14 per gender per discipline, with at least 4 from each of the 13/14, 15/17 and 18/22 age groups when enough athletes meet the score. Team Future: maximum 8. Events: AGC, NCC, WAGC/Junior Worlds. VSAs only count when a total score exists.

### Senior teams (World Cups, World Championships)

| Band | TRP Men | TRP Women |
|---|---|---|
| A | 59.4 / 44.0 / 17.9 | 54.5 / 40.2 / 14.5 |
| B | 56.8 / 42.5 / 16.8 | 53.6 / 39.0 / 13.7 |
| C | 55.0 / 40.5 / 15.5 | 52.5 / 36.5 / 12.5 |

| Band | DMT Men | TUM Men | DMT Women | TUM Women |
|---|---|---|---|---|
| A | 55.0 / 18.0 | 53.0 / 17.0 | 50.0 / 13.0 | 49.0 / 13.0 |
| B | 53.0 / 17.0 | 49.0 / 14.0 | 48.0 / 12.0 | 45.0 / 10.0 |
| C | 51.5 / 15.5 | 46.5 / 11.5 | 47.0 / 11.0 | 43.0 / 8.0 |

Each team event has its own list of nominated events and its own announcement date. There is a rolling window of up to 12 months.

### Junior teams (Junior Worlds 15-16; WAGC 11-12, 13-14, 17-21)

TRP Men, A / B / C:

| Age | A | B | C |
|---|---|---|---|
| 11-12 | 94.9 / 59.4 / 11.4 | 88.7 / 55.7 / 8.7 | 86.7 / 53.0 / 8.0 |
| 13-14 | 96.9 / 62.4 / 12.4 | 91.8 / 59.3 / 10.3 | 88.7 / 55.7 / 8.7 |
| 15-16 | 99.0 / 64.5 / 14.0 | 92.9 / 61.4 / 11.4 | 91.8 / 59.3 / 10.3 |
| 17-21 | 56.0 / 39.5 / 14.5 | 54.4 / 37.4 / 12.4 | 52.4 / 36.4 / 11.4 |

TRP Women, A / B / C:

| Age | A | B | C |
|---|---|---|---|
| 11-12 | 90.8 / 56.5 / 10.0 | 85.7 / 53.5 / 8.0 | 84.2 / 52.3 / 7.3 |
| 13-14 | 93.4 / 57.8 / 10.8 | 88.8 / 55.1 / 9.1 | 85.7 / 53.5 / 8.0 |
| 15-16 | 94.8 / 61.3 / 12.3 | 90.8 / 56.5 / 10.0 | 88.8 / 55.1 / 9.1 |
| 17-21 | 52.5 / 35.0 / 12.5 | 49.8 / 33.0 / 10.0 | 48.3 / 32.3 / 9.1 |

DMT/TUM, A / B / C (Total / minimum DD). * means a double somersault in at least one pass; ** means a double in each pass:

| Group | DMT A | DMT B | DMT C | TUM A | TUM B | TUM C |
|---|---|---|---|---|---|---|
| M 17-21 | 52.0/16.0 | 50.0/14.0 | 48.0/12.0 | 48.5/13.5** | 47.0/12.0** | 44.0/9.0** |
| M 15-16 | 50.0/14.0 | 48.0/12.0 | 46.5/10.5 | 47.0/12.0** | 44.0/9.0** | 42.5/7.5** |
| M 13-14 | 48.0/12.0 | 47.0/11.0 | 45.0/9.0 | 44.0/9.0** | 42.5/7.5** | 41.5/6.5** |
| M 11-12 | 47.0/11.0 | 45.0/9.0 | 44.0/8.0 | 42.5/7.5** | 41.5/6.5* | 41.0/6.0 |
| W 17-21 | 47.0/11.0 | 46.0/10.0 | 45.0/9.0 | 45.0/10.0** | 44.0/9.0** | 42.5/7.5** |
| W 15-16 | 47.0/11.0 | 46.0/10.0 | 45.0/9.0 | 44.0/9.0** | 43.0/8.0** | 42.0/7.0* |
| W 13-14 | 46.0/10.0 | 45.0/9.0 | 44.0/8.0 | 43.0/8.0** | 42.0/7.0* | 41.0/6.0* |
| W 11-12 | 45.0/9.0 | 44.0/8.0 | 43.0/7.0 | 42.0/7.0** | 41.0/6.0* | 40.5/5.5 |

Ages are by birth year in the event year. 2026 policy: 15/16 born 2010-11; 11/12 born 2014-15; 13/14 born 2012-13; 17/21 born 2005-09. Maximum 4 per gender per discipline per age group. The number of places depends on how many athletes hit the objective requirements by the end of AGC (this is the entry count in view 3). 2026 events: VSA #1 and #2 (May), Dutch Open (17/21 only), AGC.

## Open questions

1. **Which band sets the entry count?** C is assumed to be the "objective requirement" line for view 3.
2. **ToF:** does it get its own minimum in 2027, or does it stay inside the objective score? Built for now as total + objective + DD. A new part is one line in `PARTS`.
3. **Junior team TRP 11-16 two-routine scale:** is the total R1 + R2 from the same qualification round? Is the objective score summed across both routines? Built with the higher DD of the two routines: is that right?
4. **Double-somersault check:** is a manual tick per athlete acceptable, or is it left as a flag only?
5. **Check against 2026:** do the bands shown match the athletes actually named in the 2026 squads and teams?
