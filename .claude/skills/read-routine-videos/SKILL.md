---
name: read-routine-videos
description: Read routines, skill codes, timings and body shapes frame by frame from the owner's trampoline, double mini or tumbling videos, for the Difficulty Trainer. Use when the owner adds videos (STS, VSA, judge course, competition clips), asks for new real routines, or asks to tune how the athlete moves from real footage.
---

# Reading routine videos frame by frame

## Promises to the owner: read this first

- The footage stays on the owner's computer. Only skill codes, body positions and times go in the repo. **Never** put a video, a
  still, a strip, an athlete's name, a club or a country next to a routine in the repo, a commit, a PR or help text.
- Use the videos in the folder the owner shares from the computer, not Google Drive.
- Reading is all you do to the videos. Don't move, rename or delete them.

## Getting the pictures

1. The computer must be on with its folder shared (Remote Control). Copy `tools/dd-clips/strips.js` into a working folder of your own
   inside the shared folder, such as `judgle-work`. Every command there may need the owner's OK, so do several strips in one command.
2. Look at the file name first. In the STS folder, names with `-d-` are difficulty videos: the codes show on screen and the DD list
   and total are on the last frames. Make a `sheet` of the end and copy them. No need to read the movement.
3. Other videos show no codes. Find the routine with a rough sheet, then make close strips:
   ```
   node judgle-work/strips.js sheet 2 "STS2024/TRA/clip.mp4" cols=30
   node judgle-work/strips.js track 3 "STS2024/TRA/clip.mp4" from=13 to=19 fps=16 box=0.13 x0=0.3 x1=0.7 y0=0 y1=0.8 tag=a
   node judgle-work/strips.js sheet 1 "STS2024/TUM/clip.mp4" from=13.5 to=14.9 cols=42 zoom=3 y=0.36 tag=a
   ```
   - `track` follows the athlete, so it suits trampoline and double mini. The camera must be still. If it follows a spotter or the
     crowd, narrow `x0 x1 y0 y1`. Leave the top and bottom of the flight inside the box.
   - `sheet` with `zoom` suits tumbling, where the camera pans with the athlete.
   - About 6 seconds or 100 pictures a strip. Fast twisting needs 30 pictures a second or more.
   - The computer is small: one video at a time, under 10 minutes a command.

## Reading a skill

1. **Split the routine at the bed.** Count the landings first: 10 skills, 2 in double mini, 8 in tumbling (5 on a short pass).
2. **Somersaults:** count the times the head points straight down.
3. **Direction:** chest leads down = forward, back leads down = backward.
4. **Twists:** write down which side faces the camera in each picture (left side, front, right side, back). Each quarter turn is one step.
   Two steps are a half twist. Split the total at the moment the body is upright between somersaults.
5. **Shape:** judge it in the middle of the somersault without twist. In an open tuck the knees are clearly bent: `o`.
6. **Check it against what must be true.** Odd half twists go forward and land facing the other way; even ones go backward. So the way
   the athlete faces at take-off must match the last landing. If it doesn't, a skill is misread: look again at more pictures a second.
   Two backward skills can follow each other. Repeats are rare: look twice before writing one.
7. If two codes still fit, take the one athletes usually do, and say so in the PR so the owner can check.

## Putting routines in the trainer

- Lists are in `js/dd-rules.js`: `REAL_TRA` ("M " in front for men), `REAL_DMT`, `REAL_TUM`. The short codes are explained above each list
  (`b` in front marks a backward skill after a backward one). Leave out interrupted routines and ones already there.
- Add the totals to `tests/dd-tests.js`. Compare with the DD on screen when there is one.
- Note in `docs/dd-trainer-spec.md` which videos were used, the judgement calls, and which could not be used.
- List the codes in the PR in plain text for the owner to check, by video file name only.

## Tuning the movement

- From a strip, note the time in the air, the time on the bed, when the twist starts and stops, when the shape opens, and where the arms are.
- Make the same strip of the trainer's athlete and compare like with like. Change one thing at a time, and change it only when
  several athletes show it: one athlete's habit is not the pattern.
- Write the measured numbers in `docs/dd-trainer-spec.md`. One discipline per pull request.
