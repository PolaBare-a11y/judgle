# Difficulty Trainer: design spec

Status (Dec 2026): built for trampoline, double mini and tumbling, with the 3D figure. Still hidden from the home
page while in testing (open dd.html directly). Still to do: marking execution faults (they are shown, not marked).
See Status below for details. Source of rules: WGYM Trampoline Gymnastics Code of Points 2025-2028
(Part I TRA §13, §14, §17.1, §21.4; Part I DMT §3.2, §13, §16.1; Part I TUM §13, §16.1; Part II B-K). The WGYM
text posted 21 July 2025 (cover: 2 June 2025) was checked in Dec 2026: no DD values changed.

## What it is
A practice page for writing DD code notation and working out difficulty (DD). The user picks a discipline and a
DD range. The page builds a routine, plays it on a 3D figure, the user writes the DD code and DD for each
skill, and the page marks the answers.

## Decisions
| Area | Decision |
|---|---|
| Disciplines | Trampoline (TRA), double mini (DMT) and tumbling (TUM, built Dec 2026). |
| Difficulty setting | DD range only (e.g. 8.0-11.0). No level system for now. |
| TRA round | 10-skill routine. |
| DMT round | Single pass (mounting or spotter element + dismount) by default. "Competition pair" setting generates 2 passes and can include repeats. |
| Audience | Easy mode by default (chest and back coloured differently, clean shapes). Hard-mode toggle: plain colours, borderline shapes. |
| Answers | User types the DD code AND the DD for each skill. Both are marked. Direction (forward/backward) is not entered; a wrong direction shows up as a wrong DD. |
| Marking | DD code per skill, DD per skill, repeat rules. Total DD shown, not marked separately. |
| Location | `dd.html`. Its home page card is hidden while in testing (`visible: false` in `js/index.js`). |
| Tests | DD engine: `tests/dd-run.js` (CoP table values below). Bulk check: `tests/dd-bulk-run.js`. 3D figure: `tests/dd-viewer-run.js`. All run on every push. |

## Architecture
- `js/dd-rules.js`: parse a DD code into quarters, half twists per somersault, shape; compute DD for TRA and
  DMT; check repetitions. Classic script (no modules), same as the rest of the suite.
- Routine generator: a skill library where each skill has direction, take-off position and landing position
  (feet, seat, front, back), so skill N lands where skill N+1 can start. DMT skills land on feet only.
  Random choice until the routine total lands in the DD range. Seeded, so a routine can be shared by number.
  Options: include repeats, borderline shapes, twist placement (e.g. 820o vs 802o).
- 3D viewer: Three.js self-hosted in `vendor/` (works offline). A jointed mannequin animated procedurally from
  the DD code: somersault rotation, twist about the long axis, hip and knee angles set by shape. Camera presets
  (judges' panel, side, free orbit), slow motion, step through skills, replay a skill.
  The take-off direction must be obvious, because it changes DD on TRA (backward bonus).
- Possible reuse: `judgle-recognizer.js` for handwritten codes (would need `/`, `<`, `o`, `-` symbols).

## Status
- Phase 1 done: `js/dd-rules.js`, `tests/dd-tests.js`, `dd.html` text quiz.
- Phase 2 prototype done: `js/dd-viewer.js` (three.js r149 in `vendor/three/`). Procedural mannequin, routine
  playback with chained positions (drops, ballouts, codys), camera presets, easy mode, watch-only, skill lab.
  Gaps at the time (since fixed, see below): drops flew as high as somersaults; DMT was shown on a trampoline;
  twisting in tuck/pike doubles opened only slightly; no execution faults.
- Twist timing: tucked/piked skills twist straight (multiples: in early, out late, shaped between; singles:
  shape then open). Straight twisting flows across somersaults. Outside easy mode each twisting skill gets
  a seeded "open to twist" amount (0.35-1), the start of execution variety.
- Straight twisting doubles: Judgle shows one code per amount of twist (no pause, so twist placement can't be seen),
  except one twist (user, Dec 2026): 820/ and 802/ are different skills, the pause is clear; 811/ is given 802/. Same in
  tumbling (20/, 02/, 11/ = 02/). 820/ is read and marked but not used in made-up routines. Others: 831/ and 804/ = 822/; 841/ = 823/; 824/ = 833/. Tucked/piked twisters keep their placement
  (clear pause). 1 1/2 twists in straight: 803/ and 812/ = 821/ (user confirmed).
- Trampoline: white bed with red cross and centre zone, blue end decks. The bed dips under the athlete:
  landing speed is slowed evenly to the bottom and thrown back at the next skill's take-off speed, so
  speed carries smoothly between skills (dip capped ~0.8 m by shortening contact on big bounces). Since 29 Dec 2026 the feet meet a spring instead: see True to physics.
- Double mini in 3D: run-up, a ~42 deg mounting ramp joined to the flat bed (/-), a red zone in the middle,
  landing mat. The athlete jumps into shot facing the double mini (always, user).
- Double mini passes (user): mount skills are forward, usually twisting (Level 3 may do front somersault, front
  somersault); spotter skills are backward, after a straight spotter jump (no turn: on DMT a half turn is a skill). Forward twisting
  is odd halves, backward even (both apparatus; the library already follows it). So: forward mount with odd
  halves -> backward dismount; front somersault mount -> forward dismount; spotter element (backward, done on the
  spot in the spotter zone) -> forward dismount. No reverse skills (backward somersaults travelling forward).
- Double mini runs quicker than trampoline: flights x0.82 (spotter jump x0.7), shorter bed contact, lower jump on.
- Forward twisting doubles (user): full in, the rest out: 821, 823, 825 (straight official codes too: 803/ 812/ = 821/,
  834/ = 825/). Not generated: 803, 812, 830, 841. 801 (half out) stays.
- Shaped twisting doubles (user): 802 holds the shape, then kicks out (nearly straight) to twist. Two twists
  or more backward in tuck/pike are 822o in a loose tuck, or all but the last half in (831); 822/ straight.
- Switching apparatus starts a new routine on it, so the 3D view always matches.
- Big twists out (user, 22 Dec 2026; replaces the old "always starts at 0.4 of the last somersault" for these): with 1 1/2
  twists or more in the last somersault of a tucked or piked multiple, the twist starts early and the body opens as it
  starts: 3 half twists from 10 o'clock, 5 from 9 (`BIG_OUT`, `bigOutStart`). It turns at a steady speed in time: 803o about 2.9
  twists a second (was 3.8), 803< 3.1, 805o 3.6 (was 5.1), 825o 4.4 (was 6.0), 12003o 3.5 (was 4.7). Flight time and height are
  unchanged. This opening is part of the skill, so the kick-out clock fault isn't applied to these. 803o and 805o always open
  straight for the twist; 823o and 825o can still stay in the open tuck and kick late. 801 and 802 are unchanged.
- 803, 805, 813 and 12003 on trampoline twist much earlier (owner, 30 Dec 2026: the 803 twist could be earlier, especially in the pike). Set from sixteen 1 1/2 twists out
  by nine athletes on the STS videos (`JC24-tra-d-02` to `-09` and `-12`: twelve 803s, two 813<, an 813o, a 12003<). The body opens as it comes upright at the end of the
  somersault before; a quarter of the twist was done between 4:15 and 6:15 in fifteen of them (one 803o at 9) and the last of it between 12:30 and 3, usually about 2.
  Trainer (`bigOutStart`, `BIG_OUT.start`, `BIG_OUT.end`): a quarter by 6:10 in an 803<, 6:55 in an 803o, done by about 1:50; it was 10:30 to 10:50 and 2:50. The twist can now start before
  the last somersault does. It is slower and steadier (803< 1.8 twists a second, was 2.8), and the pike is held for 0.33 s (was 0.64).
  No 805 was on the videos: it starts with the 803, or it would start three hours after it. 823 and 825 are as they were, or their shape would be too short to see. So are double
  mini and tumbling: there was no 803 on the double mini videos. These replace the figures for trampoline above.
- Fine-tuned after the owner watched it (22 Dec 2026): twists finish about a quarter to half an hour earlier on the clock, as athletes don't
  usually twist to the bed (803 done by about 2:50, was 3:10; 805 and 825 by 3:20, was 3:55). The shape is reached about 0.035 s sooner
  (0.23 s after leaving the bed). The seeded late finish is smaller too (at most 0.05 of a somersault, was 0.08). Fastest twist now: 803o 3.0 a second, 803< 3.2, 805o 3.9, 825o 4.8. These replace the figures above.
- Half in (user, 22 Dec 2026: the old half twist in was too drawn out): in 811, 813, 815 (and triples starting with a half) the half twist is
  done by about 9:30 on the first somersault's clock (was 11:15), and the tuck or pike is reached in about 0.4 s (was 0.55 s).
- 802/ (user, 23 Dec 2026): done almost as 8 (0.5) (1.5): the twist starts just after half way round the first somersault, is a quarter turn
  round when that somersault ends, and flows on without a pause (`soft02` in `makeFlight`). The code and DD are unchanged.
- Look (user, 23 Dec 2026): dark neutral hall, tumbling run-up as narrow and red as the double mini's, athlete larger in the picture on a
  phone (taller picture, tighter fit) but still no panning.
- Variety (user, 23 Dec 2026): softer women's faces; face shape, build, hair style and beard drawn last from the routine number (`person`), so
  old numbers keep their clothes. Joint lengths and movement are the same for everyone.
- Seeing the twist (user, 22 Dec 2026): outfits with a different front and back and a stripe down each side (`js/dd-outfit.js`,
  drawn in the shader, five designs); "Twist help" (Easy mode's chest and back colours with the faults kept, off by default);
  "Slow twists" (normal speed, a quarter speed only while twisting). No on-screen twist counter.
- Twist timing (user): generally finished by 3 o'clock, about 3/4 through the last somersault (0.695 + 0.026 per half
  twist in that somersault, max 0.9), so bigger twists finish later. Outside easy mode ~30% of skills finish a
  little late (seeded `late`).
- Page layout (user: fewer options at the top): one row with apparatus, one Level / DD range dropdown (ALP
  level and routine, presets, Custom DD range with inline min/max) and New routine. Picking a level or preset
  starts a routine; the page opens on a routine. Requirements show under the routine title. Video has a big
  play overlay and a speed button that cycles. Everything else is in a collapsed Options section under the
  video (the site's collapsed-card pattern): Easy mode, repeats, pair, load routine #,
  skill lab, New routine with these settings.
- Routine height (user): a trampoline routine starts in the air at full height (coming down from the build-up
  bounce) and loses height slowly: feet-to-feet skills fly as long as the routine's biggest skill, less 0.6%
  each skill; drops and low skills fly at most 75% of that. Level requirements sit in a collapsed line.
  Timing checked against an elite routine (NSW State 2026, 30 fps, Dec 2026): about 1.7-1.75 s in the air and
  about 0.27-0.3 s on the bed per skill, height dropping only ~5% over the routine. Bed contact is 2.5 / speed
  (about 0.29 s for a triple-height bounce, 0.32 s at double height).
- Execution (CoP TRA 20.2.1), outside easy mode, seeded per skill as `exec`: tuck/pike somersaults open by the
  clock (last somersault 12 o'clock = inverted; 11 early, 12 on time 40%, 1 22%, 2 16%, 3 8%, never fully open 4%),
  then stay straight to 3 o'clock unless piking down (15%); bent knees in pike/straight (25%); arms out at the end
  of a twist (20%); feet apart (10%); toes not pointed (10%). Not marked yet: a future execution quiz can score
  these against the CoP deductions.
- Folding at the hips (`FOLD`, `foldPose`, Dec 2026). Read by eye from STS strips: five elite trampoline routines, four double mini
  passes, and the parts of the tumbling passes where the landing is in the picture. Angles are the trunk from upright.
  - Landing, when the bed is in sight (backward with whole twists, forward with a half): real 40-60 degrees, legs near upright, arms hanging in
    front; the hips start to fold about 0.2 s before touchdown; upright with the arms overhead by the bottom of the bed. Trainer: 42 on double
    mini. Trampoline had 42 for a day, but the chest looked too far down (owner, 24 Dec 2026): 10, coming into the bed nearly upright.
    Now 25 for a straight skill and 40 for a tucked or piked one (`FOLD.bed`; owner, 30 Dec 2026, picked from three side by side). Eight landings by four athletes on video: 42/ and 833/ about 30,
    800<, 811<, 813<, 821< and 803o about 40 to 65, nearly upright again after about 0.1 s, as in the trainer. A blind landing stays upright.
  - Leaving the bed: real 45-75 for a forward skill straight into its shape, 30-45 with the arms still up when it twists first. Trainer: 48 and 32
    (was upright). Backward skills leave upright with the arms up, as before.
  - Mats: real double mini landings stay folded with bent knees and the arms out in front from about 0.1 s, and one is nearly up by 0.7 s (the others are cut off earlier). Trainer: the same,
    1.2 s to upright (was 1.0 s with the trunk upright). Tumbling dismounts 48, feet 12 degrees ahead of the hips.
  - After the kick-out the arms lie close to the thighs (13 degrees out, was 27).
  - Checked and left alone: opening from the shape (real 0.12-0.19 s, `KICK_T` 0.2 eased), arms up for the first 0.3 s of a backward skill, 0.3 s on the bed.
  - Not on trampoline Levels 1 to 3 (`el.club`), which keep the landings read from club clips.
- True to physics in the air (owner, 29 Dec 2026: more like a real human bouncing; trampoline first, then double mini and tumbling below). What gave the model away, and what it does now:
  - The body turned round the hips as if on a pin: the middle of its weight strayed up to 25 cm from the curve gravity gives. Now the middle of the
    weight flies the curve and the hips go round it (`weigh`, `middleOf`, `truePath`; shares of body weight from de Leva 1996). Within 2 cm, measured on the bones.
  - The turn took no notice of the arms and legs: at a kick-out it was 2 to 3 times what it should be. Now the poses are given and the turn is worked out
    from them (`solve`): pulling in speeds it up, opening slows it, and the body reacts to the legs. On an 800 the legs hang at the ceiling while the chest swings
    through; on an 801 the chest hangs while the legs go over. Poses go by the clock, so it is worked out in rounds (about 5) until both agree. The kick-out and twist clock
    positions above still hold. Twists in and out of a shape run at a steady speed in time (`timed`).
  - Twists were bolt upright. A real body leans out of the somersault's plane, which is what makes it twist (Yeadon 1993). Now about 6 degrees for a
    straight half out, 12 for a barani, 14 to 20 for the bigger ones (`TILT`; 19 to 24 at the limit of what is possible, Yeadon and Hiley 2017). It is gone again before the landing.
  - The bed braked evenly and was 51-59 cm deep. Now it is a spring: 65-75 cm for 1.5-1.6 s in the air, the same time on the bed. Measured elsewhere:
    84 cm (give or take 7) at 1.66 s in the air, 0.33 s on the bed (Matsushima, Science of Gymnastics Journal 2023, ten athletes). Sitting and lying landings are as before.
  - The turn stopped dead as the feet landed and started from nothing as they left. Now the body is still turning at touchdown and is already turning at take-off
    (`bedLean`; a backward skill leaves leaning 6 degrees back), and the hips and arms are already moving (`carry`).
  - Every joint was still at once for nearly a third of a routine. Now about a seventh: a tuck or pike is squeezed in and let go, a straight body makes
    small corrections (`LIVE`). Smaller in Easy mode. They never change a shape.
  - 1 1/2 twists or more out is never done from a loose shape any more (`tight` at least 0.75, triples 0.95): there would be no time to twist.
  - Fine-tuned after the owner watched it (29 Dec 2026: 800 and 821 good, 801< a slight hitch into take-off and the pike a bit slow, 803 into the twist slightly
    earlier). 801, 803 and 12001: the chest had stopped speeding up for 0.08 s as the feet left. Now it speeds up all the way (`rollSoft`, `foldIn`), and in an 801< the
    hips are bent 90 degrees after 0.2 s in the air (was 67). 1 1/2 twists out (803, 813, 823, 12003) start about 25 minutes on the clock earlier, 0.05 s (`bigOutStart`).
  - Double mini and tumbling (29 Dec 2026, once the owner was happy with trampoline): every somersault and the whip work the same way. Before, the middle of the
    body strayed up to 34 cm, twists were bolt upright and the turn switched on and off at each touch. Now within 3 cm, leaning 6 to 21 degrees to twist. Double and
    triple twists spin more evenly (803o on double mini 3.0 twists a second at most, was 3.8; 844/ 3.8, was 4.4; `el.quick`), so they are easier to count.
    - Between skills on the double mini (`hipsCarry`) the trunk keeps turning and the hips keep their speed along the bed. The legs do the rest, with the feet still.
      Forward skills off the mount leave folded 38 degrees (20 if they twist first), on the dismount too (was 48 and 32), so the chest never whips over and then slows.
    - Between tumbling skills (`turnThrough`, `ride`) the turn eases from one speed to the next without stopping, and the heels come up as the legs push, so the last touch
      is the toes (`HEEL`; before, the knees snapped straight from 45 degrees off flat feet in a fiftieth of a second).
    - The whip flies the curve gravity gives (24 cm up for its 0.44 s; it was 42), so it is lower and longer.
    - Landing mats give at once (`GIVE.soft`), so the knees fold 20 to 37 degrees in the first sixtieth of a second (was about 50).
    - Not changed: the time in the air, where feet and hands touch, flic, round-off and handspring in the air (on and off the hands in 0.1 s), Levels 1 to 3 tumbling, and trampoline.
  - `tests/dd-viewer-run.js` measures all of this on the bones ("True to physics").
  - Like a person in the air (owner, 30 Dec 2026: lifelike is the goal). First from a review of the model, then set against the STS videos frame by frame
    (15 pictures a second): four trampoline routines (`JC24-tra-d-01`, `-05`, `-09`, `-12`), a double mini pass (`JC24-dmt-d-8`) and a tumbling pass
    (`JC24-tum-d-9`), six athletes. On all three apparatus:
    - Legs and feet together (`shut`, `TOGETHER`). The legs hung straight down from the hips, so the ankles were 18 cm apart in every skill. Now 7 cm between the
      ankle joints and 11 between the knees, bent or straight. They close in the first 0.17 s and open again to land. The feet-apart fault (`apart`) now opens the
      feet in a pike and tuck too: before, it brought them closer together.
    - The arms start and stop the twist (`armsToTwist`, `UNEVEN`). Both arms used to do exactly the same thing. In the videos one hand is overhead while the other is
      already at the hip as the twist starts (longest in a 41/ and 42/, about 0.35 s), and one arm goes 45 to 80 degrees out to the side to stop it. Now the
      hands are 65 to 90 cm apart in height as a twist starts, and one arm goes 30 to 55 degrees out to stop it. That is also what physics asks for (Yeadon 1993), so the arms follow the body's lean (`truePath`): the higher arm is on the side the body is tipping towards.
    - Arms going in to wrap bend at the elbows first and pass by the side; coming out, the elbows straighten last (`lerpParts`).
    - Backward somersaults leave the bed arched (`ARCH`): hips forward, back bent and knees giving 30 to 50 degrees, gone after about 0.25 s. All eight backward
      doubles by the men on trampoline and double mini do it (the woman's 800< and the tumbling 22/ arch with straighter knees). A single has about half.
    - A rounder back in a tuck and pike (42 to 48 degrees from the hips to the chest at its most, was 12 to 20). The legs come up first and then the back rounds (`flat`, `roundUp`), so the
      forward take-offs the owner tuned are as they were. The shapes close about 10 degrees more in all.
    - The shoulders lift about 4 cm towards the ears with the arms overhead (`shrug`), handstands and flics too.
    - Checked and left alone: the drift on the bed (js/dd.js). In the videos the landings of a routine are typically 0.2, 0.3, 0.6 and 0.9 m from the cross along the bed;
      the trainer's are 0.3 to 0.85, half of them under 0.5.
    - `tests/dd-viewer-run.js`, "Like a person in the air".
- Double mini jump on (owner, 24 Dec 2026: faster, to show the speed they hit it): 0.33 s and 2.3 m (`HURDLE`; was about 0.55 s and 2.1 m), low, arriving
  sitting back with the feet well ahead of the hips and the arms coming up (`P.hurdleLand`), as in the STS passes (0.35-0.4 s). The run's speed carries on over the feet.
- Tumbling (owner, 24 Dec 2026: round-offs and flics travelled too far, flics need more arch): round-off 2.25 m foot to foot (was 2.6), flic 2.45 m
  (was 2.75) in 0.37 s (was 0.40). The flic leaves more arched and meets the track in a big arch with the knees soft and trailing (`P.flicOn`),
  straight again by the handstand, as in the 2025 execution videos.
- Forward take-offs, trampoline (owner, 24 Dec 2026: they looked like they paused to lean, then slowed): the chest used to fold down at about 490 degrees a
  second on the bed, drop to 150 after take-off, then speed up again. Now one turn: the fold (38, or 28
  for a skill that twists first) is still growing as the feet leave, at the speed the body is turning, and comes out later in the flight (now by itself: True to physics). A first
  version still eased off by 18% at take-off, and the owner could see it: doubles and triples now vary by 5% at most (tested).
  Still a small hitch in 801 and 803, not 821 (owner): the hips closed faster than the body turned, so in the pike the legs stopped and swung back for 0.14 s, and the
  hips lost speed. Now (`DRIVE`, `driveHips`) the legs keep sweeping up behind, and the hips are thrown up as the chest falls, for about 0.2 s. The pike is
  fully closed about 0.1 s later than before; the tuck still closes within a quarter of a second. Double mini keeps its own (owner: looks good).
- Round-off (owner, 24 Dec 2026: the hands looked stuck to the track; more power): hands on for 0.12 s (was 0.19), 0.43 s in all (was 0.5), 2.4 m. The body is long
  and straight over the hands (`P.roundOn`) and the hips cross at a steady speed; before, they nearly stopped, shot forward, then drifted back.
- The floor gives (owner, 24 Dec 2026): the tumbling track dips under every landing (`GIVE`: 4 cm before a somersault, 2.8 cm between flics and
  whips, 2.4 cm under the hands, 1.8 cm for Level 1-3 jumps), springs back as the feet leave and shivers for about 0.3 s. The landing mats, tumbling and
  double mini, dent 10 cm and stay pressed in 5.5 cm while the athlete stands. Depths are chosen by eye, not measured. The body moves down with the surface (`giveSeg`), so
  timings, shapes and planted feet don't change. Only the points near a touch are moved (`softTop`), to stay quick on phones.
- Levels 1 to 3, trampoline (Dec 2026): `DDRules.levelFaults` replaces the faults above. The athlete's size is seeded (`levelForm`: small 35%,
  medium 40%, large 25%) and each skill is a bit better or worse. Read by eye from the STS execution examples (marked 0 to 5) and SA, QLD, TAS
  and NSW club routines: after opening the hips fold again, the chest is low at touchdown with the legs under it (up to about 25 degrees of
  lean, gone by the bottom of the bed), knees soft, tucks open at the knee. No Level 1 jump videos were seen, so faults in jumps use the same
  sizes. Knees stay over 145 degrees in pike and straddle jumps so the shape is never in doubt.
- Shape tightness: every tuck, pike and shape jump has a seeded `tight` (0 = loosest that still counts, e.g.
  tuck ~90 deg at hips and knees, 1 = fully closed). Easy mode 0.65-1, otherwise 0.1-1 skewed to tight. Looser
  shapes also rotate more slowly.
- Drops and their returns (feet to back/front, back/front to feet or the other side) go in straight, coded 10/ and
  10/ (feet); outside easy mode about a third go in with
  bent legs (seeded `bend`), the next execution fault.
- No straight triples (never competed). Triples (user): 12000, a half twist at the end (12001), otherwise 12201 or
  12003. Backward: 12101, 12301, 12103, 12222 (all competed). No other spreads. Shape jumps: o tuck, < pike, ^ straddle, 0.1, no direction.
- TRA routines: first somersault forward, then alternate F/B; jumps are neutral. DMT passes unchanged. Novice 2.0-4.0.
- Real club routines (Dec 2026): the owner's routine log (Routine Log.xlsx: National Clubs 2018, Nationals 2018, Vic Park
  Interclub 2019) gave 54 complete trampoline routines, converted to today's codes as `REAL_CLUB` (no names; DDs worked out
  with today's Code, the log's were older). Up to half of DD-range and level routines (`REAL_SHARE`: 4% for each real routine that fits,
  so a few don't keep coming back) are a real routine in range (meeting the level's requirements for 1st routines); the rest are generated with each skill weighted by how
  often it is in real routines (`realPrior`). Real routines keep the athlete's directions (e.g. back layout then barani;
  barani then rudi), so they don't always alternate. The log's DMT rows use "-" (a spotter jump?) and were left out.
  Changing the generator changes what an old routine number gives.
- Routine shape (Dec 2026, data/dd-real.json from Sporttech: 2,341 trampoline routines and 3,788 double mini passes, Level 5 to
  Senior): each skill's DD as a multiple of the routine's average skill, `POS_PROFILE` TRA 1.31 0.93 1.08 1.00 0.93 0.90 0.87
  0.81 0.79 1.39 (first and last biggest), DMT 0.76 / 1.24 (the dismount carries ~60%). The generator aims each skill there.
- Realistic made-up trampoline routines (owner, Dec 2026; `opts.v` 2, links `v=2`): compared with the real routines and data/dd-real.json.
  No untwisted front feet to feet; only somersaults in the real routines; triples from skill 1, at most one other skill between them,
  pike before tuck; straight doubles only at skills 9-10; jumps never first or last, at most one from DD 5; no jumps, drops or 3/4 skills from
  a mid DD of 8.5; first and last skills as in real routines from 9; at most one single from 12.5. Links without `v` keep the old rules.
  The JPN World Cup routine ends 12000o 12000<, both backward (owner): the one real exception to forward/backward.
  Club routines: a plain somersault is read as a back (four had been read as fronts).
- Realistic double mini and tumbling passes (owner, Dec 2026; `v=2`): each pass copies the skill DDs of a real Australian pass
  (data/dd-real.json, done twice or more) or a listed real pass, weighted by the square root of how often it was done, then picks skills that fit.
  Nobody mounts double mini with an untwisted front (owner): a plain first skill is a backward spotter skill. No jumps, no singles over a double
  twist, triples last only. Repeats across two passes: pass 2 is in the range before the repeat comes off.
- ALP levels hidden from the menu (owner, Dec 2026): `SHOW_ALP_LEVELS` in js/dd.js. Links with `lvl` still open; a saved level gives real routines.
- Figure touches (Dec 2026): women wear a bun or a ponytail (`hairStyle`, drawn after the other looks so old routine
  numbers keep their colours); a hint of a mouth; glutes so the side view has shape; shoulders taper into the arm.
- Movement from real clips (Dec 2026, Level 1-3 skill videos read by tools/dd-clips: back tuck, front tuck, back
  and front drops, straight bounces). Trampoline only: after a jump the arms come all the way down by touchdown
  (`landJump`); once a somersault opens the arms hang by the sides, then lift to about 110 deg for the landing
  (`landSault`); a rebound bends the knees only 10-30 deg while the arms swing back up, elbows bent (`bounce`;
  `crouch` stays for stopping at the end); a back drop keeps the arms up and folds the hips gradually to ~65 deg
  (`lieBack`). Front drops already matched. Double mini and tumbling are unchanged.
- Seat notation (user): seat drop 00, written 00 (seat) or 00 (feet) for where it lands; 01 (swivel) is swivel
  hips (seat, stretch up with a half turn, seat). Low skills from or to back/front carry the same note, e.g.
  10/ (feet) back drop to feet. Drops and returns go in straight (user). Confirmed (user, Dec 2026): 11/ (feet), 20/ (front), 21/ (back) cradle.
  The viewer has a seat position (sitting, legs forward, hands behind).
- ALP levels (GA TRP ALP 2025 V1), trampoline only: L1-2 compulsory routines, L3 set 1st routine (`ALP_SET`);
  L4-7 1st routines meet `ALP_REQ` (landings, twist, double, max low skills, no repeats) with DD up to the
  level's band top; 2nd routines (and both at L8-10) use the level's 2nd voluntary band, from that level's
  minimum to just under the next level's (W/M differ from L7). Page: Level picker, 1st/2nd routine, links
  carry `lvl` and `rt`.
- Twisting doubles (user, final): forward 801, 803o/<, 821, 823, 825 (no 812, 814). Backward double full: tuck
  822o, 813o or 831o; pike 813< or 831< (no 822<); straight 822/ only.
- Tucked multiple twisters (user, Dec 2026): backward 822o / 833o (and 12222o) twist continuously in an open tuck
  with the arms in, then kick out; 831o goes straight into the tuck; 831< twists 1 1/2 fully straight, pikes, then the half out straight; nobody does 824o, 842o, 844o (removed from the
  generator). Forward (821o, 823o, 825o): straight into the tuck, or an open tuck the whole way (seeded: athletes
  with a low "open to twist" amount); with 3+ halves out (823o, 825o) the tuck kicks to straight for the last part
  of the twist.
- Real senior routines (user's list, 12): `REAL_TRA` in shorthand (twist digits + shape, somersaults implied:
  001< = 12001<, 31< = 831<, 1/ = 41/). Odd twist forward, even backward, no-twist alternates. Picker option
  "Real competition routines" (first in the menu for every discipline); links carry `real=1`. DD M 12.7-18.2 (W up to 18.8 with the triple bonus). They use
  803< and 813</813o, so those are back in the generator (tuck/pike).
- World Cup men's qualification (Dec 2026, owner's DD sheets, 11 complete routines): `REAL_TRA` entries marked `M `
  always show a male figure and use the men's triple bonus (0.3 for each triple past five). The owner writes triples
  without the 12 and dashes for 0 (001< is 12001<) and his dash count isn't reliable, so each reading was checked
  against the bonus on the sheet (number of triples), F/B alternation, no repeats, and his own sum for SPN (17.9).
  His "a"-shaped c is a pike (13< gives his 1.7). Interrupted routines (fewer than 10 skills) were left out.
  Owner confirmed (Dec 2026): BLR 3 second-last is 801<; 13a = 13<; GBR 5 ends 12000<; NZL repeated 803< (12th
  routine, kept with its repeat; never picked for a DD range). Shown as plain real routines, no separate label.
- Real senior double mini passes (user, 19 mount/dismount pairs incl. triple-triple 12001< / 12000o): `REAL_DMT`;
  picker "Real competition passes (mixed)" draws two passes with no skill in both. 833o added to the generator.
- Senior double mini weighting (from the user's passes): from a pass DD of ~4.5 singles and jumps are rare
  (mounts and dismounts are doubles/triples) and mounts are mostly forward; from ~8.5 triple dismounts are
  favoured. At 7-11: ~100% double/triple mounts, ~88% forward, ~31% triple dismounts.
- ALP double mini (user: follow the ALP): Levels 1-10, 2 passes of 2 skills, combined DD of both passes from the
  level's minimum to just under the next level's: 0.4, 0.5, 1.1, 2.0, 2.9, 4.0, W6.0/M6.7, W8.0/M9.2, W9.6/M11.6,
  W10.8/M14.0 (L10 +2.5). Levels 1-2 spotter and dismount skills only. Level 1 runs 0.4-0.5 (0.4 exactly needs a
  repeat, which L1-2 allow but the trainer doesn't). DMT twist jumps 01 (0.2), 02 (0.4) added.
- Double mini timing (Dec 2026), from an elite triple-triple pass (NSW State 2026, 30 fps): jump on about 0.33 s;
  about 0.1 s on the mounting zone (0.17 s since 24 Dec, owner); mount flight about 1.35 s (tScale 0.77); about 0.2 s on the spotter zone;
  dismount about 1.43 s (tScale 0.82). Doubles scale the same way.
- Double mini, from club passes (Dec 2026): each pass starts as the athlete leaps off one foot from the run-up (legs apart, then
  together, about 0.5 s) onto the mounting zone. In a jump the arms make one swing: up at take-off, to the legs or sides for a shape
  or twist, forward for the touchdown. On the mat: chest down with arms forward, then up with arms overhead by about 1 s, and held.
- Double mini pairs pause after pass 1 (athlete standing on the mat) with a Pass 2 button, so the judge is ready.
- ALP tumbling Levels 1-3 (Dec 2026): the set passes from the GA TRP ALP 2025 V1 (`ALP_TUM` in `js/dd-rules.js`), combined DD
  0.0 / 0.2 / 0.5. Rolls, cartwheels, handstands and jumps are `{ g: 'FR' }` elements: no DD, answered by name. Movement is
  `js/dd-ground.js`: positions and times read by eye from the owner's level videos (footage never in the repo): forward roll
  1.35 s, backward roll 1.75 s, handstand roll 2.4 s, cartwheel 1.5 s, step-in round-off 0.86 s, flic 0.84 s.
- ALP tumbling Level 4 up, not built: combined DD of 2 different passes, 5 or 8 skills, last skill a somersault;
  minimums L4 1.9, L5 2.4 (8 skills 3.0), L6 3.6 (4.2) ... read the rest from the ALP.
- ALP vs CoP: the ALP DD table gives some triples different values from the CoP (e.g. Rudi-out triffis 1.9;
  CoP 12003o is 2.1). The trainer follows the CoP.
- WGYM judge course 2024 difficulty videos (JC24-*-d-*, user's Drive): codes flash on screen, DDs follow, total on the
  last frame. 15 TRA routines (8.1-18.7) and 13 new DMT passes (incl. spotter pass 42 801o) added to REAL_TRA / REAL_DMT;
  every element DD matches the engine. tra-08 shows a total of 16.5 but its ten DDs add to 16.6. Tumbling (tum-d-1..15)
  is in REAL_TUM (see Tumbling below).
- WGYM judge course execution videos (TRA25-prac-exe-01..05, DMT25-exe-01..06, TUM25_exe_08/18/22/36/45, Dec 2026): no codes on
  screen, so the skills were read from the movement (`.claude/skills/read-routine-videos/SKILL.md`): 5 trampoline routines (2 men's),
  3 new double mini passes, 5 tumbling passes. Judgement calls: the third trampoline skill 10 has 3 twists with an early start,
  taken as 33/; the tuck in TUM25_exe_36's last skill is open (22o); TUM25_exe_08's last has 2 twists in the first somersault
  (42/, same DD as 33/). A backward skill can follow a backward skill: "b0/" in REAL_TRA. Not used: the CJP videos
  (interrupted, or filmed from the front).
- Skill rows show no written description or common name (user): the video and the code only; the answer code and DD
  appear on checking. Watch only and Show common names options removed. Shaped twist-ins take longer as the twist
  grows (first-somersault window ends at 0.4 + 0.09 per half twist, max 0.72), so 1 1/2 in (831) can be counted.
- Travel (TRA, user: "not too much, but not perfectly in the middle"; Dec 2026: athletes can travel out of the box
  sideways and to the ends, try to get back to the middle, and can stay or overshoot a little, but no yo-yo from end
  to end): a drift that carries on for a few skills (v = 0.5 v + noise - 0.2 x), now and then a bigger push (15% of
  skills, 0.3-0.7 m), clamped to the bed (1.55 m along, 0.75 m across). Simulated: about 10% of landings outside
  the box, 2% near the bed's edge, end-to-end swings 0.02 per routine (was 0.24). Easy mode 0.8x. Own random
  stream (seed*53+11). The bed dip follows the athlete.
- Launch checks (22 Dec 2026; still hidden until the user says):
  - Look-alikes (user): only skills athletes really do. They must be in the library and not already in the routine.
  - Double mini repeats: the repeated element still has to link up (mount or spotter, then the right dismount).
  - Tumbling: the chosen DD range includes the women's / men's bonus, because that is the total shown.
  - "How the DD is worked out" lives in dd-rules.js (`explainDD`) and is tested; the skill lab refuses codes nobody could
    do (`possible`).
  - Bed: under a sitting or lying athlete the hollow is as long as the body (`bedProfile` span), and those landings stay
    within 0.7 m of the middle so the body fits. A front drop lands on folded forearms (pose key `prone`).
  - Feet: the travel spots are where the feet are. They stay put on the bed and the hips move over them (`footStep`);
    the ankles rise when the toes point (`ankleHeight`), so toes don't sink. In flight the body rides a little higher where a
    snap-down, cody or swivel would swing the feet through the surface (`keepFeetUp`).
  - Kick-out: takes about 0.2 s (`KICK_T`, less on short flights), still finishing at its place on the clock, and the
    somersault slows as the body opens.
  - Bed movement (user, Dec 2026): `edgePull` pulls the bed's edge in and down with the dip, so the springs (`springRow`) show from under
    the pads; `bedRing` lets the bed overshoot and ripple after take-off, still again before the next landing. Looks only: the depth under
    the feet and the timing are unchanged.
  - Bounces (user, Dec 2026: one bounce before and an outbounce at the end; no presenting): `buildTimeline(..., bounces)` for
    trampoline routines only. The outbounce is in the air 0.68 as long as the last skill (`OUTBOUNCE`). Neither counts as a skill.
  - Landing zones (Dec 2026, user: some in each zone, some on the track for tumbling): `DDRules.landingSpot` picks the spot from the
    routine number and pass (own random stream, so passes and athletes are unchanged). DMT A 55%, B 27% (short, long, side), C 18% (long, side);
    TUM landing zone 60%, landing area 20%, track 20%. Both feet clear of the lines. Small skills never carry to the far end. A
    tumbling pass that lands short is further back as a whole; the last take-off is always from the track. Skill lab: middle of the best zone.
    Not marked: the trainer is about DD.
  - Double mini landings use the tumbling landing (feet on the mat, legs absorb). The frame is open under the bed.
  - Phone: playing a skill from its row pins a small video under the header. The 3D view redraws only when something changes.
  - Tests: `tests/dd-bulk-run.js` (every setting, DDs worked out separately) and the whole-figure part of `tests/dd-viewer-run.js`.
- Open WGYM questions: whether backward 41 and the barani are a repetition.

## Build order
1. Rules engine, tests, generator, text-only quiz (no 3D).
2. 3D mannequin playing a single skill from its code. Riskiest part, so prove it early.
3. Full routine playback, camera and speed controls, answer and marking.
4. Borderline shapes, repeats, shareable seeds, DMT competition pair.
5. Tumbling (done Dec 2026).

## DD code notation
Quarter somersaults, then half twists in each somersault, then shape: `o` tuck, `<` pike, `/` straight.
No twist is shown as 0 on all apparatus (`801o`, tumbling `00/`), as in the 2025 tables. Dashes are accepted too. No shape
written means tuck (Part II J). A twisting 1 3/4 has two twist digits (`710o`).
Direction is NOT in the code: `801o` can be forward or backward.

## TRA difficulty (§17.1, Part II B)
- 0.1 per 1/4 somersault. Completed somersaults: single 0.5, double 1.0, triple 1.6, quadruple 2.2.
- 0.1 per 1/2 twist.
- No twist and no somersault (tuck, pike, straddle jump, seat drop): 0.1.
- Somersault 360°-630° without twist in pike or straight: +0.1.
- Multiple somersaults (720°+), with or without twist, in pike or straight: +0.1 per somersault.
- Backward bonus: double (720°-990°) +0.1, triple (1080°-1350°) +0.2, quadruple +0.3.
- Twisting doubles: +0.1 for each 1/2 twist beyond 720° of twist.
- Twisting triples: +0.2 for each 1/2 twist beyond 360° of twist.
- Twisting quadruples: +0.2 for every 1/2 twist.
- Routine bonus (§17.1.7), added to the routine total: women +0.3 for each element of 1080°+ somersault
  beyond the 2nd; men +0.3 for each beyond the 5th. Needs a women/men setting when triples are in range.

## DMT difficulty (§16.1)
- Only elements finishing on the feet count. Side somersaults have no value.
- No twist and no somersault (tuck, pike, straddle jump): 0.1.
- 0.5 per somersault, 0.2 per 1/2 twist.
- Singles: +0.1 for pike or straight without twist. Twists beyond 1/1 in a single: each 1/2 twist is 0.3
  (1/1-2/1), 0.4 (2/1-3/1), 0.5 (3/1-4/1), 0.6 (beyond 4/1).
- Doubles: element value including twist x2, then pike +0.4 or straight +0.8.
- Triples: x3, then pike +0.8 or straight +1.6. Quadruples: x4, then pike +1.6.

## Shapes (TRA §13.2, §21.4)
- Straight: hip angle > 135°. Pike: hip <= 135°, knee > 135°. Tuck: hip <= 135° and knee <= 135°.
- The least difficult shape shown in the judged window counts. Windows: single somersault, take-off up to the
  last 135°; multiple backward, 90° to the last 180°; multiple forward, 135° to the last 180°.
- Multiple somersaults have one shape only; mixed pike and tuck is credited as tuck.
- Landing: foot rotation over 90° counts as a 1/2 twist, over 270° as a full twist, and so on.
- Borderline mode: hold hip or knee at 130-140° inside the judged window.

## Repetition
TRA (§14), within one routine; a repeated element's DD does not count:
- Different shapes are different elements, subject to:
  - Twist 0°-180°: up to 3 shapes if somersault >= 270° (e.g. barani, 3/4 back, barani ballout).
    1/2 twist to feet: 1 shape only.
  - Twist >= 360°: 3 shapes only if somersault > 450° (full and rudy ballout: 1 shape; full-in full-out: 3).
- Multiple somersaults (630°+) with the same twist in different phases are different (820o vs 802o).
  Somersaults <= 540° have one phase; 630°-900° have early and late.
- Same twist with no recognisable pause or defined position counts as a repeat.

DMT (§13): no repeats across the 2 passes of Q1, or across F1 + F2. Different shapes are different elements.
Same-twist multiple somersaults with no recognisable pause or defined position count as repeats.

## Test values (from CoP Part II tables)
TRA (B = backward, F = forward):
| Code | Dir | DD | | Code | Dir | DD |
|---|---|---|---|---|---|---|
| seat drop | - | 0.1 | | `800o` | B | 1.1 |
| `10o` back drop | B | 0.1 | | `800<` | B | 1.3 |
| `11/` | B | 0.2 | | `801o` half out | F | 1.1 |
| `30o` | B | 0.3 | | `802o` | B | 1.3 |
| `40o` | B | 0.5 | | `822o` | B | 1.5 |
| `40<` | B | 0.6 | | `813o` | B | 1.5 |
| `41o` | F | 0.6 | | `833o` | B | 1.9 |
| `41/` | F | 0.6 | | `825o` full randy | F | 2.0 |
| `42/` | B | 0.7 | | `844/` | B | 2.5 |
| `43/` | F | 0.8 | | `12000o` | B | 1.8 |
| `44/` | B | 0.9 | | `12000<` | B | 2.1 |
| `45/` | F | 1.0 | | `12001o` | F | 1.7 |
| `50o` Cody | B | 0.6 | | `12121o` | B | 2.6 |
| `50<` Cody | B | 0.7 | | `16001o` | F | 2.5 |
| `51o` barani ballout | F | 0.7 | | `16103<` | B | 4.1 |

DMT:
| Code | DD | | Code | DD |
|---|---|---|---|---|
| `4-o` | 0.5 | | `8--/` | 2.8 |
| `4-<` | 0.6 | | `8-1o` | 2.4 |
| `41o` | 0.7 | | `82-o` | 2.8 |
| `42` | 0.9 | | `8-3o` | 3.2 |
| `43` | 1.2 | | `822/` | 4.4 |
| `44` | 1.5 | | `844o` | 5.2 |
| `45` | 1.9 | | `12---o` | 4.5 |
| `46` | 2.3 | | `12---<` | 5.3 |
| `8--o` | 2.0 | | `12222o` | 8.1 |
| `8--<` | 2.4 | | `16----<` | 9.6 |

## Future iterations
### Execution faults (realism)
Add small faults that do not change the DD, so judges practise telling a fault from a shape change:
- Pike with slightly bent knees (knee still above 135°, so still a pike). Push past 135° and it becomes a tuck,
  which changes the DD. Mixing both kinds of cases is the teaching point.
- Arms coming away from the body, e.g. at the kick-out. §13.6 allows up to 45° (barani, full, multiple
  somersaults with 1/2 out) or 90° (more than a full twist, other multiple twisting somersaults).
- Legs apart, flexed feet (§13.3), hands not below the knees in tuck or pike (§13.5), thighs not close to the body (§13.4).
- Settings: off, light, realistic. The answer key lists which faults were shown (for awareness only; marking stays DD code and DD).

### Athlete variety
- Random female or male figure each routine, with different body proportions.
- Random leotard colours each routine (and shorts/singlet style for male figures).
- Uniforms (user, Dec 2026), all three apparatus, seeded by the routine number: women a leotard with long sleeves
  (60%) or short sleeves, and now and then (15%) shorts over it (black or white); men a singlet (bare arms) with
  shorts to mid-thigh (white, navy or black). Shorts are never the colour of the singlet or leotard (user); a dark top always gets white
  shorts. White foot covering on trampoline and double mini (user, Dec 2026: required there): low shoes or ankle socks by
  routine number (`DDOutfit.footCover`); tumbling barefoot. A leotard is cut high on the leg (ends at the hip), so it never reads as matching shorts.
- Figure shape (Dec 2026): smooth lathe-shaped limbs (thigh tapering to the knee, a calf, forearm and wrist),
  a torso narrower at the waist than the chest (broader for men), rounded shoulders and pelvis, shaped feet and
  hands. Joint lengths unchanged, so all movement is the same; tumbling hand height allows for the hand (handY).
  Easy mode colours the chest (pale yellow) and back (near black) into the torso itself; no panel sticks out (user).
- Figure realism, step 1 (Dec 2026): gymnast build (limbR up ~15%, fuller thighs and calves, stronger arms and shoulders for
  men), hair covering the top and back of the head (short for men, bun for women), ears and a hint of eyes and brows, a flat
  hand with a thumb, knee and elbow caps so bends don't crease, snug shorts, lycra with a slight sheen. Joint lengths are
  unchanged, so every movement is the same.
- Technique on the figure (Dec 2026): hands grab the shins in a tuck and reach the lower legs in a pike (pose key
  `grab`, a two-joint arm reach; CoP TRA 13.5); twisting arms wrap unevenly, one high across the chest (`asym`,
  only once the arms fold in); the head tucks for tuck/pike, goes back to find the hands in a flic and up for
  landings (`head`); the round-off leads with one leg over the hands, feet back together before the hands leave (user: not apart in the snap-down)
  (`scissor`); the back bends at two points (lower and upper back, SPINE_MID 0.45, 0.3 each). Extra pose keys
  default to 0 (lerpPose works over the union of keys).
- If the women/men routine bonus (§17.1.7) is in play, it follows the figure shown, so the answer key matches the athlete.
- One smooth body (22 Dec 2026, replaces the separate limb pieces above): the shape is described as blended rounded forms in
  `tools/dd-body/build.js`, turned into one closed skin (about 20,000 points) and stored as a half body in `data/dd-body.js`.
  `js/dd-body.js` mirrors it and ties it to the bones, with part-way bones at the shoulders, elbows, hips and knees so deep bends curve.
  Joint lengths are unchanged. New joints: wrists, fingers, toes, a two-step neck. New pose keys: `in` (forward arms come towards the
  middle), `roll` (upper arms turn in: forearms lie across the chest in a twist), `palm`, `curl`, `toes`. Shorts are a second layer a few
  millimetres off the body; the leotard, singlet and a simple face are drawn in the shader. Colours are now true (sRGB), so skin isn't washed out.
- Easy mode keeps the chest/back colour aid on top of the leotard (e.g. a contrasting panel), so twist counting stays readable.

### Movement details (22 Dec 2026)
- Checked against the owner's clips (Back Tuck, 30 fps; a 7.8 DD routine, 60 fps): arms are overhead at the lowest point of the bed; the knees
  come up first and the arms follow about 0.06 s later to take the shins; the legs kick out near 12 o'clock and the hands slide down the body;
  the body is straight with a slight arch and the head back, watching the bed; from about 4 o'clock the arms swing forward; hips
  slightly piked at touchdown, and the arms carry on up through the bed.
- `lerpParts` moves the arms at their own pace. `alive` (in `makeFlight`): the head turns ahead of a twist (up to 30 degrees) and spots the
  bed on the way down when the athlete can see it (backward with whole twists, forward with a half). `balance`: small sways after the
  last landing that die away. Ponytails and plaits swing by themselves (`js/dd-hair.js`; user, 23 Dec 2026: the old one "stayed put").
- Styles (`el.style`, own random stream, seed*97+23, so old routine numbers keep their skills and faults): arm lag, arch or hollow, head,
  how close the arms are. 0.4 of the size in Easy mode.
- Arms in a straight-body twist (`armsDownShare`, owner, 23 Dec 2026): share of athletes with the arms by the sides, the rest on the chest.
  Barani or half out 100%; 822/ 98%; up to 1 1/2 twists and 803 95%; 823/ and 833/ 75%; 844/, 825/ and anything over 1 1/2 twists in one somersault 5%.
  `el.style.twist` (0..1, fixed by the routine number) is the athlete's own habit; Easy mode uses 0.5, what most do. Open-tuck twisters (822o) keep the arms in.
- `tests/dd-viewer-run.js` checks arms against the head, trunk, legs and each other (at most 2.5 cm into the flesh, where hands hold).

### Speed check against real results and video (22 Dec 2026)
User: a thorough speed check of the model on all three apparatus.
- Trampoline height goes with the DD (`DDRules.airTime`): women 11.7 s + 0.25 a DD point, men 11.4 s + 0.31 (time of flight, 10 skills), a line through
  3,808 complete routines of DD 6+ in `data/events` (usually within 0.6 s). Below DD 6 it is the same line carried on, not measured. A DD 8.5
  routine timed on video fits it (13.7 s). Before, every routine without a triple flew 1.6 s a skill.
- Four routines timed bounce by bounce lose 4-12% of their height from skill 1 to 10; ours loses about 10%. The bounce before skill 1 is a little higher.
- On the bed: 0.28-0.30 s off the feet at DD 8.5 and in a second routine, 0.27-0.3 s for elite; ours is now 0.29 s at any normal height.
- Routines with seat, front or back landings (user, 23 Dec 2026; Level 3, routine 1, #449205): the drops reach about 77-88% of the jumps'
  highest point, so the height eases down and back up. Before, a jump rose 1.7 m and the drop after it 0.6 m. The total time in the air
  is halfway between the old total and `airTime` x 10; no skill is higher than the jumps were.
- Straddle: `open` turns the raised legs out round the body's upright axis (92 to 119 degrees between the legs). `hipAbd` alone does
  almost nothing once the legs are lifted to the front.
- The Skill lab and Skill progression keep one full height (1.6 s) unless they have drops, which are a little lower.
- Double mini, from ten passes (six from the older course packs at 50 pictures a second): jumps 0.6-0.75 s, singles 0.93-1.0 s, doubles 1.13-1.33 s (`DMT_AIR`). Before, singles and
  jumps flew as long as doubles. Feet on the bed between the two skills 0.18-0.25 s, mostly 0.22 s; ours stays at 0.15 s because the owner found
  0.2 s a pause.
- Tumbling doubles (1.0-1.1 s) already matched. No tumbling triple could be opened, so its 1.2 s is unchecked.

### Tumbling (built Dec 2026)
- Built: `ddTUM`/`parseTUM`/`scoreTUM`/`generateTUM` in dd-rules.js (12 eight-slot pass templates, closest to
  the DD band), track, mat and handspring/round-off/whip models in dd-viewer.js. 14 real passes (REAL_TUM) from
  the JC24 tumbling videos, all totals verified, and 5 read from the 2025 execution videos. Presets: Novice 1.5-3.5, Intermediate 3.5-6, Advanced 6-9,
  Elite 9-12.5. No per-video picker on any discipline: real passes/routines are random, shared via the link.
- Movement model rebuilt Dec 2026 from the owner's side-on video of a good pass (front salto, round-off, flic-flacs,
  full back; clip Good_Flics_1.MOV, 30 fps). What the video showed, and what the model now does:
  - Flic-flac: sit back, leave laid right back and arched with arms overhead, a short flight (~0.08 s) onto the
    hands, about 0.2 s on the hands through the handstand, then a piked snap-down (~0.12 s) landing chest forward
    with the feet ahead of the hips. The hands stay on one spot; the body swings over them.
  - Rebounds: feet planted, the body swings from the landing lean (chest forward) to the take-off lean (into the
    travel), so elements link instead of passing through standing upright. Before a somersault: stand up through
    the arm swing and leave nearly upright.
  - Round-off: a lunge (feet down while the chest goes down to the hands), legs split through the quarter turns,
    then the same snap-down as the flic. Front handspring and whip use the same hand / snap model.
  - Speed between skills (user: "too slow on the track"), from two elite NSW State 2026 passes
    (30 fps): the feet are on the track only 2-3 frames (about 0.08-0.1 s) between skills, flics
    take about 0.45 s, whips about 0.4 s and fly high. Rebounds are now 0.08 s before a special and 0.1 s before a
    somersault, with a shallow sit; leans trimmed to about 30 degrees (landing) and 30 degrees (take-off) to fit.
  - Retimed 22 Dec 2026 (user: look at the speed between a flic and a whip; replaces the speeds above). Five elite passes (30 fps) and three
    club passes from the judge course and exam packs, followed frame by frame; scale from gravity in the doubles.
    Elite: feet on the track about 0.13 s between skills and 0.17 s before a somersault; whip 0.38-0.48 s in the air; flic
    0.34-0.38 s (hands down 0.15-0.19 s of it); landing to landing 0.53-0.65 s for whips, 0.52-0.58 s for flics; travel 5-6.5 m/s.
    Club level is slower on the track (0.17-0.25 s). Before this the whip was quicker than the flic, and the rebounds took 0.08 s.
    Now: rebound 0.125 s (`TUM_BED`), whip 0.44 s, flic 0.40 s (0.37 s since 24 Dec), hips at a steady 5.5 m/s, legs nearly straight on the rebound (`bend`), landing
    with the chest nearly level, one arm swing from under the chest to overhead. Singles 0.65 s in the air (were 0.8 s), tucked and piked ones 0.75 s
    so the shape can be judged. Doubles (1 s) already matched.
  - Numbers live in `TUM_SP` (timings, body angles, hand and landing spots) and `LEAN` in dd-viewer.js.
    `tests/dd-viewer-run.js` checks hands and feet stay put, hips stay off the track and nothing jumps.
  - Smoothness (Dec 2026, user: "janky", "slowing down when the hands hit"): the hips follow smooth paths through
    rebounds, hand contacts and landings, with matched speeds at each join. On a flic the body's turn over the hands is
    set so the hips cross the hands at a steady speed (about 6 m/s) with no stall or sink; the shoulder push starts
    as the hands leave.
- Original notes:
- Pass of 8 elements down a 25 m track. Much faster than trampoline: slow motion and frame stepping matter
  more, and the camera should track along the track (side-on judges' view plus an end view).
- New movement models: round-off `(`, flic-flac `F`, whip `^`, front handspring `H`, cartwheel, plus
  somersaults (same shape rules as TRA/DMT). Transition skills (e.g. whip to flic linking) to look at later.
- Notation differs from TRA/DMT: a digit for each somersault (0 or - for no twist), `.` for forward, twist digits per somersault,
  e.g. `00/` double back straight, `.1` barani, `2.` back full, `22/` full-in full-out straight.
  Symbols: CoP Part II K (p. 60).
- DD (Part II D-G, TUM CoP §18.1): per somersault 0.5 (forward single 0.6) plus twist by table F; position bonus
  by table E; doubles and triples: element value x2 or x3. Examples: `--o` 2.0, `---o` 4.5, `24/` 4.8, `22/` 3.6.
  Bonus (Part II H): women +1.0 for a 2nd element of DD >= 2.0, men +1.0 for a 2nd element of DD >= 4.4.
  Repetition and pass rules: Part I TUMBLING from p. 25 (§13). Read these fully before building.
- Getting real movement in (see below): the suite's Position Analyser already runs MediaPipe pose detection,
  so it can turn real video into joint-angle curves to drive the 3D figure.

### Hall and lighting (Dec 2026)
- One competition hall shared by all three apparatus (`buildHall` in dd-viewer.js): timber floor, a dark blue
  competition area, a barrier of JUDGLE banners with stepped stands and muted spectators behind, roof trusses with
  light panels, and the judges' table in front of each apparatus (`JUDGES_AT`). Built from simple and instanced
  shapes so phones stay smooth. Kept darker and calm so the athlete stands out.
- Lighting: filmic tone mapping, soft roof light with a warm bounce off the floor, a main light from above (casts the
  shadows, follows the athlete on tumbling) and a warm fill from the judges' side. Hall colours are converted from
  sRGB because three.js r149 runs in legacy colour mode.
- Possible next steps: reflections from the room (environment map), more detail on the walls.

- Easier to judge from (22 Dec 2026, replaces the darker hall above): a plain mid grey-blue wall (`WALL`), with the crowd, stands and
  banners close to it in colour (`QUIET`), so light and dark outfits both stand out; a light from behind edges the athlete; true equipment
  colours; an off-white bed. On a phone the picture is nearly square, so the athlete is bigger, and the judges' table is left out.
- Hands, light and crowd (owner, 29 Dec 2026: more like a real human bouncing; part 3, after the movement):
  - Hands on the legs (`GRIP`, `gripReach`, `holding`): shoulders are wider than shins, so arms swinging straight ahead left the hands beside the legs, 8 to 21 cm from the shin. Now they
    come in and hold on, round the calves in a pike and over the shins in a tuck, elbows a little out. In a loose shape they hold on just under the knee. The weight of the arms moves with them,
    so a somersault's turn differs from before by up to 5 degrees on the way round.
  - Shade where the body folds on itself, and under the feet on the bed, track and mats (`DDOutfit.shade`, `openSky`, `underShade`): thirteen rounded bars stand in for the athlete, and each point of
    the skin works out how much of its sky they block. Light also comes back up off the white bed (`bounceFrom`). Off in the simple version.
  - The stands, walls and roof are drawn on their own, slightly out of focus like a camera's background (`backdrop`, layer `FAR`), and kept until the camera moves. On trampoline that is
    about 180,000 triangles in each picture instead of 490,000, so phones have more to spare. Double mini, tumbling and zoom follow the athlete, so there it is drawn every time, at lower sharpness.
- "Progression" (user, 22 Dec 2026): `PROGRESSION` builds up through 35 skills: 40, 41 (tuck, pike, straight), 42, 43, 44, 800, 801, 811, 802/,
  803, 813, 820/, 821, 831, 822/, 823, 833, 825/, 844/. Lists keep the same height all through (`level`), so the last skills aren't rushed.
  It is a choice in the level drop-down, not a Skill lab button (user, 22 Dec 2026): a list to watch with the DD codes and DDs showing, clean
  skills on the spot, no answer boxes, routine number or New routine button.
- Double mini mount (owner, 24 Dec 2026: a tad longer sinking into and out of the bed, it rebounded very suddenly): 0.17 s on the mount bed (was 0.1), and it dips
  about 20 cm for a double (was 5). The knees give with the bed, then push; a forward skill folds in one smooth turn, as on trampoline (`DMT_BED`, `rollIn`).
- Double mini link (user, 22 Dec 2026: "too much of a pause between the first and second skill"): 0.15 s on the bed between the skills (was
  0.2 s, `DMT_BED`), and the body leans so it keeps travelling over the feet, ahead of them at take-off (`leanSeg`). Real passes: about 0.22 s (see the speed check).
- Skill lab lists: several typed codes play in a row (`labList`), clean, with the DD code shown as each plays. "Progression" replaced the
  short-lived "Twist check" button (user, 22 Dec 2026). For checking the movement, not for the quiz.
- New routine (user, 22 Dec 2026): the video and its controls come into view and no answer box is selected, because judges watch and
  write on paper first, then type.
- Checked answers show on the same line as the boxes (user, 22 Dec 2026); only a repeat or a DD explanation adds a line.
- Coach (user, 22 Dec 2026): on trampoline, a coach (a woman or a man, by routine number) in a tracksuit stands in the middle of the far safety mat holding a throw-in mat that rests on the frame
  pads (`buildCoach`, `COACH`). On double mini (user, 23 Dec 2026) the same coach stands beside the spotter bed on the far side with the same mat, its front edge on the frame
  pad; none on tumbling (user: not needed). Doesn't move. Muted colours; left out with the crowd on a slow phone.
- Controls: loop one skill, one frame (1/30 s) back or forward (hold to keep going), swipe the video for the next or previous skill.
- Smooth on slow phones: `DETAIL` steps (sharpness, shadow, crowd). Under about 45 pictures a second for 50 frames it drops a step; if
  that doesn't help (a phone held at 30 to save battery) it goes back and stops trying. Nothing is drawn while paused or off screen.

### Equipment to the Apparatus Norms (Dec 2026)
Source: FIG/WGYM Apparatus Norms Parts I-III, edition 2026, TRA 1-3 (gymnastics.sport). Zone colours follow the
Landings tool (A red, B / landing zone yellow, C blue); the norms only ask for contrasting colours.
- Trampoline: bed 428 x 214 cm at 115.5 cm; red area A 215 x 108, area B 108 x 108 in its middle, 70 cm cross,
  lines ~2 cm; frame inside 505 x 291 cm on folding legs; end decks with a 300 x 240 cm mat (40 cm wedge, 7.5 to
  20 cm thick) starting over the frame pad; 20 cm safety mats 200 cm wide along both sides.
- Double mini: bed 285 x 92 cm, 45 cm high at the mounting end and 70 cm at the dismount end (the mounting zone
  slopes ~15 degrees up to the centre zone, then flat); red end markers 13 cm and a 39 cm centre zone centred 90 cm
  from the mounting end; a 30 cm wedge to the 600 x 300 x 30 cm landing mat with Zone B 400 x 200 and Zone A
  250 x 100 (70 cm in); additional safety mat behind; 300 x 200 x 20 cm safety mats beside; 25 m run-up.
- Tumbling: track 25 x 2 m, 30 cm high; edge lines 150 cm apart outside to outside and a centre line, 5 cm; landing
  mat 600 x 300 cm level with the track with a 400 x 200 cm landing zone; additional safety mat behind; thin side
  matting 1 m wide; 10 m run-up level with the track.

### Movement reference from video
Best input for modelling realistic motion (all disciplines, essential for tumbling):
- Short clips, one skill per clip, labelled with the DD code (e.g. `roundoff.mp4`, `flic.mp4`, `whip.mp4`, `40o.mp4`).
- Filmed side-on, perpendicular to the track or bed, camera still (tripod), whole body in frame the whole time,
  50/60 fps or higher, good light, plain background if possible.
- A front/end-on clip as well for twisting skills and the round-off (its turn is hard to see side-on).
- A few full passes with their known codes, to test the whole pipeline end to end.
- Only footage the user has permission to use; it is processed into angle data, not shipped in the app.
