/* ==========================================================================
   JUDGLE HELP CONTENT - one entry per page (matches <meta name="jg-help" content="...">).
   Edit the wording here; no code changes needed. Plain text only.
     title    window heading            purpose  one-line summary
     quick    numbered quick-start steps
     controls groups of [label, what it does] rows (gestures, keys, buttons)
     tips     short reminders and common mistakes
   ========================================================================== */
window.JUDGLE_HELP = {

  index: {
    title: 'Welcome to Judgle',
    purpose: 'Practice tools for trampoline and gymnastics judges: learn the rules, sharpen your eye and build training material.',
    quick: [
      'Tools are grouped by purpose: Live judging, Practice, Create and Learn. Every tool has its own ? help in the top-right corner.',
      'Learn: Resources, with Code of Points sheets and the deduction video library.',
      'Practice: the Landing Deductions Trainer, the Position Analyser and the Qira HD Simulator.',
      'Live judging: the Electronic Judging Interface, to record execution deductions in real time.',
      'Create: the Judge Education Designer, to turn your own judging into overlay and training videos.'
    ],
    controls: [
      { heading: 'On every tool', items: [
        ['House icon (top-left)', 'Back to this page.'],
        ['? icon (top-right)', 'Help for the tool you are on.'],
        ['Theme button (moon, sun or half circle)', 'Cycles Dark, Light and Mono.']
      ] },
      { heading: 'Short names', items: [
        ['TRP, DMT, TUM', 'Trampoline, double mini-trampoline and tumbling'],
        ['DD', 'Degree of difficulty. The DD code is how a skill is written down, like 40o for a back tuck'],
        ['E, HD, ToF', 'Execution, horizontal displacement (how far from the centre each skill lands) and time of flight'],
        ['CJP', 'Chair of the judges\' panel']
      ] },
      { heading: 'Editors', items: [
        ['Lock icon (in the footer)', 'Sign in with the editor password to show Admin tools: the hidden pages, such as Events, AGC Qualification and Judge History. Tap it again to sign out.'],
        ['Lock on an admin card', 'That page has its own password (Judge Allocation, Assessment Admin). It asks for it when you open it.']
      ] }
    ],
    tips: [
      'Settings, trained handwriting and saved routine logs stay on the device you are using.',
      'Practice scores are for learning only and are not official results.',
      'Always check the current Code of Points for the final word on any rule.'
    ]
  },

  rtinput: {
    title: 'Electronic Judging Interface',
    purpose: 'Record execution deductions for each skill and the landing in real time, or write the DD codes by hand (in testing). Then review, adjust and export your log.',
    quick: [
      'Choose Execution or Difficulty, then the discipline: TRP (10 skills), DMT (2 skills) or TUM (8 skills).',
      'Difficulty: tap Start Writing and write each DD code with your finger or a pen, eyes on the athlete.',
      'Execution: pick an input method: Number Recognition, Swipe, Multi-Touch or Grid, then tap its Start button.',
      'Enter one deduction after each skill. The last entry is the landing.',
      'On the Review screen, fix any value with the minus and plus buttons and add an optional athlete or routine title.',
      'Tap Confirm & Next Routine. Open Log to revisit routines or export them as CSV.'
    ],
    controls: [
      { heading: 'Swipe', items: [
        ['Tap', '0.0'], ['Flick up', '0.1'], ['Swipe right', '0.2'], ['Flick down', '0.3'],
        ['Swipe left', '0.4 (landing 0.5)'], ['Draw a circle', '0.5 (landing 1.0)']
      ] },
      { heading: 'Multi-Touch', items: [
        ['1 to 5 fingers', '0.1 to 0.5 (landing: 4 fingers 0.5, 5 fingers 1.0)'], ['Long swipe', '0.0']
      ] },
      { heading: 'Number Recognition', items: [
        ['Write 0 to 5', 'That deduction in tenths'], ['Write 10', 'Landing 1.0'],
        ['Quick buttons', 'Tap a value if the handwriting is misread']
      ] },
      { heading: 'Grid', items: [
        ['Tap a zone', 'Skill values 0.0 to 0.5; landing 0.0, 0.1, 0.2, 0.3, 0.5, 1.0']
      ] },
      { heading: 'Difficulty: writing', items: [
        ['Feet to feet', 'Leave off the somersault count: 001< is 12001<, 01< is 801<, 1/ is 41/. A dash is the same as 0'],
        ['Back or front landings', 'Write the whole code: 30/, 10/, 51<, 70<. Judgle uses the landing before to tell 31< (831<) from 51< (1 1/4)'],
        ['Jumps and seat drops', 'o, < and ^. Two dashes for a seat drop, and again for seat to feet. Type a half twist jump (01) on the Review: by hand it looks like 0/'],
        ['Tumbling', '( round-off, f flic-flac, ^ whipback, then --/ or 22/. A dot in front means forward. Write the pass without stopping'],
        ['Pause', 'Ends each skill in TRP and DMT. One buzz: read. Two: unsure, or left blank'],
        ['Teach my marks', 'Shows Judgle how you write each mark. For the tumbling marks, choose TUM first'],
        ['Finish', 'By itself a couple of seconds after the last skill. Tap Finish if the routine stops early']
      ] },
      { heading: 'Difficulty: Review', items: [
        ['Code box', 'Shows the whole code. Type over it to change it'],
        ['Misread', 'After a change: Judgle read you wrongly, and learns from it'],
        ['I wrote it wrong', 'After a change: your slip. Judgle doesn\'t learn from it'],
        ['Repeat', 'Counts 0. Tap Not a repeat if it was done the other way (forward and backward can share a code)'],
        ['Orange total', 'Some skills are missing from it. Type their codes'],
        ['Skill number', 'Tap it to insert or remove a skill'],
        ['Bonus', 'TRP: extra triples. TUM: extra big elements. Choose women or men']
      ] },
      { heading: 'Any method', items: [
        ['Undo (top of the screen)', 'Take back the last entry. Tap again for the one before'],
        ['Two-finger double-tap', 'Also undoes, in Swipe and Number Recognition'], ['Ctrl or Cmd + Z', 'Undo (keyboard)'],
        ['Finish', 'End early when fewer skills were performed'],
        ['Reset', 'Drop this routine and go back to Setup (it asks first)']
      ] }
    ],
    tips: [
      'Difficulty is in testing: don\'t use it for official results yet. Repeats are checked within one routine or pass, not across passes.',
      'The landing scale is different from the skill scale: 0.0, 0.1, 0.2, 0.3, 0.5, 1.0.',
      'Train the handwriting recogniser by tapping a digit under Number Recognition and drawing it your way.',
      'If the routine ends early, tap Finish, then set the number of skills on the Review screen.',
      'If the page closes mid-routine, open it again and tap Resume.',
      'The screen is kept awake while you judge, on browsers that allow it.'
    ]
  },

  jed: {
    title: 'Judge Education Designer',
    purpose: 'Record deductions against a routine video, then burn them into an overlay video or a two-pass training video.',
    quick: [
      '1. Load your routine video, or load a saved routine .json or .csv file.',
      '2. Choose the discipline: TRP, DMT, TUM or HD.',
      '3. Under Start judging with, tap Swipe, Number Recognition or Keyboard / Numpad. The video starts: one deduction per skill, then the landing (HD has no landing).',
      '4. On Review, add the DD, tick fault tags (not for HD) and adjust any value.',
      '5. Apply Overlay & Play to preview, or Export MP4 / Create Training Video. Add to Queue exports several routines in one go.'
    ],
    controls: [
      { heading: 'Live judging', items: [
        ['Swipe', 'Tap 0.0, up 0.1, right 0.2, down 0.3, left 0.4, circle 0.5 (landing: left 0.5, circle 1.0)'],
        ['Number Recognition', 'Write 0 to 5, or 10 for landing 1.0. Train my handwriting (under the start buttons) teaches it how you write.'],
        ['Keyboard / Numpad', 'Keys 0 to 5 for skills; landing 0, 1, 2, 3, 5, and 9 for 1.0'],
        ['HD', 'Ten skills, no landing. Tap 0.0, flick up 0.1, flick down 0.3, circle 0.5, or write or type 0, 1, 3 or 5'],
        ['HD zone map', 'On Review, tap where each skill landed. It sets the deduction too (centre 0.0, sides 0.1, ends and edges 0.3, corners 0.5). Tap again to clear. The overlay shows the zone on a small bed map'],
        ['Live score (TRP)', 'For demonstration videos. On Review, tick Live score on the video. Then tap where each skill landed (HD) and type the DD codes (all ten can go in one box; 31< is read as 831< and 001< as 12001<, but 41/ stays a single). E-Score, HD, ToF, DD and the total build up on the video, marked Demo and Provisional'],
        ['Pause / Restart', 'Buttons at the bottom of the video'],
        ['Finish Early', 'Stop after the skills so far, then Start Screen for a new video']
      ] },
      { heading: 'Batch export (section 5, best on a computer)', items: [
        ['Spacebar on Skill 1', 'Marks Skill 1; later skills snap to the purple dots, landing is 3.0 s after'],
        ['Drag markers', 'Fine-tune any skill or landing time on the wave']
      ] }
    ],
    tips: [
      'Title cards, watermark and overlay colours are in Video options (section 3).',
      'Training video: a clean pass to judge first, then the same pass with overlays.',
      'Live score: time of flight is made up (random times that suit the DD), so never use it as a real result. E-Score is your deductions counted twice, so it is out of 20. HD and DD show once every skill has one, and the total needs both. A repeated skill\'s DD is not counted. Penalties and the DD bonus for extra triples are not included.',
      'MP4 export needs a recent Chrome, Edge or Safari (16.4 or later). Keep the tab open while it renders.',
      'Each export also downloads a .json and .csv copy of the routine (HD zones included) so you can reload it later.'
    ]
  },

  dd: {
    title: 'Difficulty Trainer',
    purpose: 'Practise DD codes and difficulty. Each routine is made up on your device in the DD range you choose, so there is always a new one.',
    quick: [
      'Choose TRP (10 skills), DMT (one pass, or two with Competition pair in Options) or TUM (an 8-element pass).',
      'Pick real competition routines, a DD range, or Custom DD range. A new routine starts straight away.',
      'Watch each skill in 3D (the big play button, Play all, or the play button on a row), then type its DD code and its DD value. Playing from a row further down shows a small video at the top, so you can watch and type.',
      'On a phone or tablet, tap Write it by hand to write the codes with your finger or a pen while the routine plays.',
      'Tap Check answers to mark them, or Just show the answers to compare with your own notes.'
    ],
    controls: [
      { heading: 'Typing codes', items: [
        ['Enter', 'Next box; on the last box, check answers'],
        ['Spaces, dashes', 'Ignored: 8-1o, 8 01 o and 801o all mean the same'],
        ['Shape', 'o tuck, < pike, / straight. No shape written means tuck (801 is 801o). Leave it off too where shape cannot change the element (e.g. 42)'],
        ['Seat and low skills', 'Start with 0: seat drop 00, half twist 01. Add (seat) or (feet) for where it lands, e.g. 10/ (feet); swivel hips is 01 (swivel)'],
        ['Shape jumps', 'o tuck jump, < pike jump, ^ straddle jump (0.1 each)'],
        ['Straight twisting doubles', 'Judgle shows 811/ as 802/, 803/ and 812/ as 821/, 834/ as 825/, 831/ and 804/ as 822/, 841/ as 823/, 824/ as 833/. Either way of writing it is marked right. 820/ and 802/ are different skills: the pause is clear'],
        ['Tumbling', '( round-off, F flic-flac, H front handspring, ^ whip. 0 (or -) is a somersault with no twist, any other digit is half twists, . in front means forward (.1 barani). E.g. 00/ double back straight, 22/ full-in full-out straight']
      ] },
      { heading: '3D view', items: [
        ['Play all / play button', 'Play the whole routine, or one skill. Trampoline routines have one bounce before skill 1 and an outbounce after the last; neither counts as a skill'],
        ['Swipe the video', 'Left for the next skill, right for the one before'],
        ['Arrows either side of pause', 'One frame back or forward. Hold to keep going'],
        ['Repeat button', 'Loops the current skill until you tap it again or play the routine'],
        ['Space', 'Pause or resume'], ['R', 'Replay the current skill'], ['L', 'Loop the current skill'], [', and .', 'One frame back or forward'],
        ['Speed button', 'Tap to cycle 1x, 1/2x, 1/4x'], ['Camera', 'Always the judges\' view, standing still'],
        ['Magnifying glass', 'A closer camera that follows the athlete. Tap again for the still view']
      ] },
      { heading: 'Write it by hand (phones and tablets)', items: [
        ['Write it by hand', 'The routine plays at the top at the speed you chose. Write each code anywhere below it, without looking down. Your answers are marked at the end'],
        ['Codes', 'Leave off the somersault count: 001< is 12001<, 01< is 801<, 1/ is 41/. A dash is the same as 0. The shape is always last: a circle for tuck, < for pike, a stroke for straight'],
        ['Pause', 'Lift your finger to end a skill. One buzz: read. Two: unsure, or left blank. Tumbling needs no pauses: write the whole pass as one string. Change the pause under Handwriting: longer if skills are being split. After the last skill, the same pause ends the routine'],
        ['Teach my marks', 'Under Handwriting. Do this once, so Judgle learns how you write. Electronic Judging uses the same marks'],
        ['Misread', 'You wrote the right code and Judgle read it wrongly. Judgle learns from it'],
        ['My mistake', 'Judgle read you correctly, but you wrote the wrong code'],
        ['Marked right, but you wrote something else', 'Type what you really wrote in the box'],
        ['Behind', 'How long after each landing you finished writing, on average'],
        ['Save my writing', 'Makes a file of your last 20 routines of ink, to help improve the reading']
      ] },
      { heading: 'Options (under the video)', items: [
        ['Easy mode', 'Chest light, back dark and clean skills, to help count twists. Turn it off to see real execution faults'],
        ['Faults on trampoline Levels 1 to 3', 'With Easy mode off, each athlete has small, medium or large faults for the whole routine: loose shapes, bent knees, feet apart, arms away from the body, opening late or a low chest on landing. The faults never change the DD code or the DD'],
        ['Twist help', 'Easy mode\'s light chest and dark back, but with the real execution faults left in. Off to start with'],
        ['Arms in twists', 'By the sides in most twists, up to 833/. On the chest for bigger ones like 844/ and 825/. In Easy mode every athlete does this. With it off some differ, as in real life: about 1 in 4 have them on the chest in 823/ and 833/. A barani or half out is always by the sides'],
        ['Slow twists', 'Plays at normal speed and slows down only while the athlete is twisting'],
        ['Skill lab', 'Type any whole-somersault code (e.g. 820o), pick forward or backward, and watch it. Codes nobody could do are refused. Type several with spaces (41 43 803o) to play them in a row; forward or backward is worked out for you'],
        ['Skill progression', 'Trampoline, in the drop-down at the top. For watching, not marking: 35 skills building up from 40o to 844/, tuck then pike then straight, each with its DD code and DD. Good with Slow twists, the frame arrows and the repeat button. The link button beside the title copies a link that opens straight onto it'],
        ['Level links', 'ALP levels are not in the drop-down, but a link to one still opens it. TRP Levels 1-2: compulsory routine; Level 3: set 1st routine; Levels 4-7: a 1st routine to the level\'s requirements, 2nd routines in its DD band. DMT: two passes at the level\'s combined DD (Levels 1-2: spotter passes)'],
        ['Tumbling Levels 1 to 3', 'The set passes from the ALP: rolls, handstand, cartwheels, round-offs and jumps. Type the skill\'s name or a short form: forward roll or FR, backward roll or BR, cartwheel or CW, handstand roll or HS, half turn, straight jump, round-off or (, flic or F. Rolls, cartwheels and jumps have no difficulty, so their DD is 0. The skills are always shown done cleanly'],
        ['Repeats & look-alikes', 'TRA: adds a repeated skill (DD not counted) and a near-copy that is not a repeat. Near-copies are always skills athletes really do'],
        ['Competition pair', 'DMT: two passes, repeats checked across both (§13.1). Tap Pass 2 when ready'],
        ['Routine #', 'Load a routine by its number, or tap the link icon to share it. Links keep their routine. A number typed in later can give a different one after an update']
      ] }
    ],
    tips: [
      'The code doesn\'t say forward or backward, but the DD can: backward doubles and triples get a bonus on trampoline (§17.1.6.1). Twisting doubles get extra beyond 720°, triples beyond 360° (§17.1.6.2-3).',
      'DMT doubles and triples multiply the whole value, twist included, then add the shape bonus (§16.1.7).',
      'Full in (820) and full out (802) are different elements, so neither repeats the other, in any shape. Judgle takes it that tucked and piked twisters show a clear pause, so where the twist goes counts. With no clear pause the Code treats the same twist as a repeat (§14.5.4).',
      'Double mini: mounts are forward, usually twisting. Forward twisting is odd halves, backward even. Spotter passes are a straight jump (a half turn is a skill) then a backward spotter element on the spot.',
      'Tumbling DD: specials 0.1, whip 0.2, each somersault 0.5 plus twist and shape bonus; doubles and triples multiply the whole element. Bonus +1.0 for each 2nd and later element of 2.0+ (women) or 4.4+ (men). The DD range includes the bonus.',
      'Up to half the trampoline routines are real competed routines (marked "a real routine"). Made-up ones copy how real ones are built: a forward somersault first, then alternating forward and backward, triples together at the start, straight doubles at the end, and no untwisted front somersaults.',
      'Some real routines are men\'s: they always show a male figure, so the men\'s triple bonus is right. One has a repeat, so watch for it.',
      'Made-up double mini and tumbling passes copy the DD pattern of real Australian passes, filled with skills athletes do. Nobody mounts the double mini with an untwisted front somersault. With repeats on, the DD range is for pass 2 before the repeat is taken off.',
      'Double mini and tumbling passes land in different places: mostly the best zone, some in the worse zones, and some short on the track in tumbling. The landing never changes the DD.',
      'Athletes fold at the hips as their feet meet the bed or mat, and as they leave it for a forward skill. That is normal technique, not a pike.',
      'To count twist, watch the front and back of the outfit and the stripe down each side. Each half twist swaps front for back.',
      'On an older phone the picture turns its own detail down (sharpness, crowd, shadow) to stay smooth. The athlete\'s movement is the same.',
      'Values follow the 2025-2028 Code of Points. Check them against the latest newsletter.'
    ]
  },

  landings: {
    title: 'Landing Deductions Trainer',
    purpose: 'Practise ruling TRP, DMT and TUM landings, then compare your ruling with the panel ruling and a magnified footprint view.',
    quick: [
      'Choose TRP, DMT or TUM at the top.',
      'Watch the pass. Use Replay (1x) or Slow-Mo (0.5x) as often as you like.',
      'Select the landing zone (or the outbounce deduction on TRP). Switch on Worse Zone +0.2 if the athlete moved into a worse zone.',
      'Select the stability deduction, then Submit.',
      'Compare with the panel ruling and read the explanation. Tap Why? for the exact rule and the foot measurements. Tap Next Pass to continue.',
      'After a wrong stability answer, tap Watch real landings to see that deduction on video, when there is one (needs internet).'
    ],
    controls: [
      { heading: 'Keys', items: [
        ['R', 'Replay at normal speed'], ['S', 'Replay in slow motion'], ['Enter or Space', 'Next pass, after you have answered']
      ] },
      { heading: 'Modes', items: [
        ['Combined', 'Zone (or outbounce) and stability together'], ['Zone / Outbounce', 'Practise only the zone or outbounce ruling'],
        ['Stability', 'Practise only the stability ruling']
      ] },
      { heading: 'Your results', items: [
        ['The line under the ruling', 'After 10 landings in a discipline, what you get right and what you often miss, from your last 30. Nothing shows if nothing stands out'],
        ['Practise my misses', 'Mostly the kinds of landing you got wrong, with some others mixed in. A kind drops off after three right in a row'],
        ['Clear my history', 'Behind the ? beside the line or the button. Clears all three disciplines']
      ] },
      { heading: 'Sharing', items: [
        ['Share Scenario', 'Copies a link to this exact pass'], ['A package link', 'Plays a set of passes a coach has picked for you']
      ] }
    ],
    tips: [
      'An exact result needs the initial zone, the zone change and the stability all to match.',
      'Leaving the landing area, or touching outside it with any part of a foot, is 1.0 in stability. From a better zone (double mini Zone A or B, or the tumbling landing zone), a worse zone was crossed on the way out, so add the +0.2 zone change too.',
      'Double mini: Newsletter 31 drops that +0.2 only if the athlete reaches the floor without touching another zone. Judgle assumes a zone was touched, as it nearly always is.',
      'Tumbling: the +0.2 is only for leaving the landing zone. Track, then landing area, stays at 0.4.',
      'A line belongs to the better zone: its outer edge is the boundary. The worse zone counts only when part of the foot is past the line.',
      'On TRP, landing or stepping onto the end deck after the 10th skill is 1.0. If only a hand touches it, it is 0.5.',
      'On TRP only the greater fault counts: a hand touch (0.5) or a fall (1.0) replaces the outbounce and movement deductions.',
      'Your results stay on this device. Shared passes and packages don\'t count towards them.',
      'Explanations follow the trainer\'s current rule set. Check them against the latest Code of Points.'
    ]
  },

  position: {
    title: 'Position Analyser',
    purpose: 'Check whether a shape is Straight, Pike or Tuck from the hip and knee angles (TRA 13.2): measure a photo or video frame, or take the quiz.',
    quick: [
      'Tap Select Photo / Video, or Try Sample Silhouette to start without a file.',
      'For a video, step to the frame you want with the arrow keys or -1f / +1f, then tap Analyse This Frame.',
      'Four joint markers appear: shoulder, hip, knee and ankle. Drag any marker to correct its position.',
      'The panel on the right shows the hip angle, the knee angle and the shape, with the matching rule highlighted.',
      'Tap Quiz to test yourself on random figures. Choose Straight, Pike or Tuck, then tap Next Silhouette.'
    ],
    controls: [
      { heading: 'Photo and video', items: [
        ['Upload', 'Choose a side-on photo or a short video clip'],
        ['Play, -1f, +1f, 0.25x / 0.5x / 1x', 'Move through a video frame by frame, or slow it down'],
        ['Left and right arrow keys', 'Step one frame back or forward (video)'],
        ['Analyse This Frame', 'Place the joint markers on the current frame'],
        ['Frames', 'Return to the video after analysing a frame'],
        ['Re-snap Pose', 'Put the markers back where the detector placed them'],
        ['Export PNG', 'Save the annotated frame to your device']
      ] },
      { heading: 'Adjusting the view', items: [
        ['Drag a joint marker', 'Fine-tune the angle'],
        ['Pinch or scroll', 'Zoom in and out'],
        ['Drag the canvas', 'Pan the image'],
        ['Curved arrows', 'Rotate the silhouette 15 degrees'], ['Magnifying glasses', 'Zoom out or in'], ['Expand icon', 'Fit: reset zoom and pan']
      ] },
      { heading: 'Detection options', items: [
        ['Focus: Top 65%, Top 80%, Full, Draw Box', 'Limit detection to the athlete when coaches or spotters are in frame'],
        ['Side: Auto, Left, Right', 'Which side of the body to measure'],
        ['0/180 Flip', 'Also tries an upside-down pass and keeps the more confident one'],
        ['3-Frame Avg', 'Steadies the joints by averaging neighbouring video frames']
      ] },
      { heading: 'Overlays', items: [
        ['Silhouette', 'Draws a figure that bends with the markers'],
        ['135 Guides', 'Draws the 135 degree limit at the hip and knee. A limb exactly on the line is not yet straight or pike'],
        ['Clock Lines', 'Shows the 12 and 1 o\'clock evaluation lines at the hip; the swap button flips the rotation direction']
      ] },
      { heading: 'Quiz', items: [
        ['Flash: Off, 1.0s, 0.5s', 'Show the figure briefly, as in a real routine'],
        ['Replay', 'Flash the figure again'],
        ['Borderline', 'Figures within 130 to 140 degrees of the limit'],
        ['Straight, Pike, Tuck', 'Your answer. The score shows at the top of the quiz bar.']
      ] }
    ],
    tips: [
      'Straight: hip angle greater than 135. Pike: hip 135 or less and knee greater than 135. Tuck: hip 135 or less and knee 135 or less.',
      'The angles are measured between the central points of the shoulder, hip, knee and ankle.',
      'Use a side-on photo or frame. A figure that is turned toward the camera gives misleading angles.',
      'Bent knees never change a straight shape. In a pike they are an execution deduction (TRA 20.2.1.2) until the knee angle reaches 135 or less: then the shape is a tuck.',
      'Difficulty judges use the least difficult shape in the middle phase of the element: tuck is the least difficult, straight the most (TRA 13.2.4).',
      'Photos and videos stay on your device. Joint detection downloads about 30 MB the first time, then works offline. If it can\'t load, place the markers by hand.'
    ]
  },

  qira: {
    title: 'Qira HD Simulator',
    purpose: 'Practise operating the Eurotramp HD software: START, ROUTINE, REVIEW, adjusting a result and data recovery. Guided shows you each step. Timing practice trains when to press Space.',
    quick: [
      'New to it? Tap Guided above the window and follow the prompts.',
      'In READY, press Space (or the red USB button) to start. Warm-up bounces appear.',
      'Press Space when the first skill begins. The state changes to ROUTINE.',
      'Press Space again at the end of the routine to open REVIEW.',
      'Check the result, adjust it with the arrow keys if needed, then press Space to confirm or X to dismiss.'
    ],
    controls: [
      { heading: 'Keys and buttons', items: [
        ['Space or red button', 'Moves to the next state / confirms'], ['X', 'Dismiss the result in REVIEW'],
        ['D', 'Show or hide result details'],
        ['Up / Down arrows', 'Change how many skills the deduction is taken from'],
        ['Left / Right arrows', 'Shift which bounces count as the routine']
      ] },
      { heading: 'Recovery', items: [
        ['ESC three times', 'Opens data recovery'], ['Top slider', 'Drag the handles to choose the time window'],
        ['Lower slider', 'Set where Skill 1 starts, then OK']
      ] },
      { heading: 'Guided', items: [
        ['Guided button', 'Above the window. It is already on the first time you open the page. It takes you through one routine, step by step. Tap Standard to go back.'],
        ['What to press', 'The speech bubble tells you what to do. It isn\'t a button. The next key has an orange ring. Other keys do nothing until you press it.'],
        ['First skill', 'It goes into slow motion and stops upside down until you press Space to start recording.'],
        ['Review', 'You try fewer skills (Down), more skills (Up) and moving the start (Left / Right), then save with Space.']
      ] },
      { heading: 'Timing practice', items: [
        ['Timing practice button', 'Above the window. Tap Standard to go back.'],
        ['First Space', 'Starts recording. The athlete does 3 to 8 warm-up jumps, then starts the routine without waiting for you.'],
        ['Second Space', 'Press it during the first skill, after take-off and before it lands. The skill count shows under the athlete (Skill 1 of 10).'],
        ['Third Space', 'Press it when the routine is over. It has 10 skills, then one out-bounce, which is not a skill.'],
        ['Review', 'Coaching shows outside the Qira window. Fix the start with Left / Right. Set Deduction from to the number of skills you saw with Up / Down.'],
        ['Confirm', 'If something is still wrong, Review stays open and tells you what to press. X skips the routine.'],
        ['Stopped too soon?', 'Space during the routine ends the recording. Confirm the score, then press ESC three times. Your full routine is the last one in Recovery.']
      ] }
    ],
    tips: [
      'The previous confirmed HD and time-of-flight show at the top of READY.',
      'HD uses the current scale: 0.0 centre, 0.1 inner side boxes, 0.3 edges, 0.5 corners.',
      'On a phone, use the on-screen keys and the red button.',
      'This is a practice simulator and not the real software. Follow the Eurotramp manual for competitions.'
    ]
  },

  judgle: {
    title: 'Judgle Video Quiz',
    purpose: 'Watch a routine, enter your deductions, and see how close you are to the official result.',
    quick: [
      'The latest video loads automatically. Tap History to pick an older one.',
      'Watch the routine and type each deduction. The boxes move on by themselves.',
      'The last box is the landing.',
      'Tap Submit. Green is an exact match, yellow is within the accepted range, and the table explains each element.'
    ],
    controls: [
      { heading: 'Header buttons', items: [
        ['Quiz', 'Back to the latest video, answers cleared'], ['History', 'Show older videos'],
        ['Resources', 'Open the Resources page (guides and example videos)'], ['Reset', 'Clear your answers'], ['Theme (moon, sun or half circle)', 'Cycle dark, light and mono']
      ] }
    ],
    tips: [
      'Skill boxes accept 0 to 5 (tenths). The landing box accepts 0, 1, 2, 3, 5 or 10.',
      'Quiz scores are practice scores while this tool is in development.'
    ]
  },

  resources: {
    title: 'Resources',
    purpose: 'Reference sheets (CJP, DD, execution) and example videos for each deduction, in one place.',
    quick: [
      'Pick a topic to narrow the list, or All to see everything.',
      'Tap a video to play it here. PDFs and links open in a new tab.',
      'Tap Mark as watched when you are done; watched items move to the end of the list.',
      'Tick Hide watched to see only what you have not watched yet.'
    ],
    controls: [
      { heading: 'Page', items: [
        ['Topic buttons', 'Show one topic, or All'], ['Hide watched', 'Leave out what you have watched'],
        ['Mark as watched', 'Tick a resource off (saved on this device)']
      ] }
    ],
    tips: [
      'Share a topic: the address updates when you pick one (for example resources.html?tag=Execution).',
      'Videos need internet; the rest of the page works offline once it has been opened.'
    ]
  },

  integrity: {
    title: 'Results Integrity',
    purpose: 'Watches a live Sporttech competition (TRP, DMT, TUM) and flags results that look wrong, so they can be checked before they stand.',
    quick: [
      'Pick the event from the list, search, or paste its Sporttech link. Tick Show events from other countries for events outside Australia.',
      'With Auto refresh on, the page checks Sporttech every 20 seconds (off to start with for finished events).',
      'Red flags need checking, orange ones are worth a look. Tick Show info for the rest.',
      'Flags tagged Affects the final or Affects medals come first. Where a fix changes the score, the flag shows the new score and place.',
      'Tap a flag\'s competition and round to cross-check it in Sporttech.',
      'Tap Reviewed once you have dealt with a flag (saved on this device).'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Calendar icon (top)', 'Change event: back to the event list'], ['Open / All / Reviewed', 'Which flags to list'],
        ['Auto refresh', 'Keep checking Sporttech for changes (off for finished events)'], ['Check every', 'How often to ask Sporttech for changes'], ['Circling arrows', 'Check now: download the results straight away'],
        ['Reviewed', 'Mark a flag as dealt with (Undo puts it back)']
      ] }
    ],
    tips: [
      'It checks DD penalties and age-group limits, the 8 skill bonus, ToF and HD entries, CJP penalties, that scores and totals add up, DNS, the event setup, unbreakable ties for medals or the finals cut-off, and the finals start list. "Checks this page runs" lists every rule (GA Competition Sheets 2025-2028).',
      'A flag is a prompt to check, not a ruling. The panel may have a reason the page can\'t see.',
      'New means the flag appeared in the last 5 minutes. A corrected score that is still wrong comes back as a new flag.',
      'If a level or gender was missed in "Competitions and rules", its DD check is skipped.',
      'The address bar link opens this event, so you can send it to another official.'
    ]
    },

  alloc: {
    title: 'Judge Allocation',
    purpose: 'Plan which Australian WGYM judges go to the 2027 events, and see how each choice affects their category, event count, clashes and nominations.',
    quick: [
      'Sign in with the allocation password (tick Keep me signed in only on your own device). The first time, choose a backup.',
      'Tap + Choose on a slot, then tap a judge. Best fits are at the top, pick list first. On a computer you can drag judges onto slots.',
      'When you hear back: tap their name, then Accepted or Declined (tap it again to clear). Someone who declined stays listed, crossed out, and their place is free to fill.',
      'To move someone: tap their name, tap Move or swap, then tap a free place, or another name to swap the two.',
      'On a computer you can also drag a name to another slot, or onto another name to swap (hold Ctrl to copy).',
      'Tap a judge to light up the events: outlined suit them, striped would clash, faded need a brevet they don\'t have.',
      'To change a judge (name, email, brevets, 2025–26 events, not available), tap them in the judges list, then Edit. + Add judge is above the list.',
      'Suggest fills empty slots from the pick lists and the judges who most need an event. Undo takes them all back.',
      'One late nomination or a withdrawal: tap the judge in the list, then Nominations, and tick or untick.',
      'Nominations: gear, then Nominations, then choose the spreadsheet. It shows what changes before you use it. Judges allocated without a nomination get a dashed orange outline.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Suggest', 'Fill empty slots'], ['Curved arrows', 'Undo and redo (Ctrl+Z, Ctrl+Shift+Z)'],
        ['People icon (phone)', 'Show the judges list'], ['Summary', 'Plan by event: who nominated, who was selected, the note on each and the reason for the event. Overview: all allocations, category checks and events per judge. Copy or download either'],
        ['Gear', 'Nominations, pick lists, how each event counts, backup and restore, and signing out'],
        ['Restore a backup (gear, Data)', 'Put back a downloaded backup: everything, or just the judges'],
        ['+ judge (on a full slot)', 'Add another judge to that event and discipline'], ['Note icon', 'Mark the judge as a reserve, or add a note on why they were chosen, for the summary (orange when it has a note)'], ['×', 'Remove a judge from a slot']
      ] },
      { heading: 'Judges list', items: [
        ['2 ✓ (plain)', 'Keeps that category from their 2025–26 events'], ['2 ✓ (filled)', 'Keeps it with this allocation'],
        ['2 −1 (orange)', 'Still 1 event short of keeping it'], ['4', 'Category 4: nothing needed to keep it'],
        ['2027 / Cycle', 'Events in 2027, and events that count across 2025–27. Each event counts once, however many disciplines'], ['3 events (under a category badge), 3 this cycle (on a name)', 'Events that count in that discipline across 2025–27. While you drag, the message at the bottom shows the change, e.g. TRP 2 → 3']
      ] }
    ],
    tips: [
      'Requirements to keep a category: Cat 3 two events in the cycle; Cat 2 three, two of them from Groups 1–3; Cat 1 four, one from Groups 1–2 and another from Groups 1–3. WGYM hasn\'t set the 2025–28 numbers yet, so this uses the current table.',
      'With "Nominated only" on, Suggest leaves a slot empty if nobody on its pick list nominated. You can still choose anyone yourself.',
      'Not available: a judge who isn\'t available for international events. Suggest puts them last, and their name shows it.',
      'History (gear, then History) lists every change with the date and who made it, for the last 500 saves. History on a judge\'s card shows only theirs.',
      'Moving or swapping a judge clears their reply, because they answered for the old event.',
      'Reason (under each event\'s name) is why those judges were chosen. It prints under that event in the plan.',
      'Plan tags (Cat 1 next cycle, Development and so on) are your plan for each judge this cycle. Tick them under Edit on their card. They show in the judges list, where you can filter by them. Suggest doesn\'t use them.',
      'Reserve: tap the note icon on a name and tick Reserve. A reserve doesn\'t fill the slot, count as an event or help keep a category. If they end up judging, untick it.',
      'Removing a judge from an event also removes their note and reserve mark there. Undo brings them back.',
      'The USA Tour and Trans-Tasman don\'t count towards requirements. Change how any event counts under the gear, Pick lists.',
      'Junior Worlds and WAGC run together, so the same judge on both in one discipline is not a clash.',
      'Changes save by themselves and show on your other devices. If two devices change the same thing, you choose which to keep.',
      'Judge details stay behind the password, never in the website\'s public files. Sign out from the gear to clear them from a device.'
    ]
  },

  qualify: {
    title: 'AGC Qualification',
    purpose: 'Reads chosen Sporttech events and lists which athletes have met the AGC qualifying standards (GA TRP Technical Regulations 2026, Appendix 1), and the division each would enter.',
    quick: [
      'The page checks the AGC events editors chose on the Events page, for the AGC year set there. It loads them straight away: there is nothing to pick.',
      'Each athlete is one line with a badge per discipline (⚠ something to check, ⚥ gender not recorded). Tap it for the division, standards met and routines.',
      'Chips: green is met and age eligible, dashed orange depends on an unknown age, struck through is met at the wrong age.',
      'Same athlete twice (a typo or club change)? Tap Merge, tick both, choose the record with the right details and tap Merge.',
      'Switch to Squads and teams at the top to see who has hit each national squad or team band. Its ? explains the bands.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['All / TRP / DMT / TUM', 'Which discipline to list'],
        ['Qualified + check / To check / Everyone', 'Which athletes to list'], ['Division list', 'Only athletes entering one division'],
        ['By athlete / By club / By state / By division', 'How the list is grouped; tap a heading to open a group. By state uses the state from Australian Championships when known, otherwise the host of most of their events'], ['Club list', 'Athletes who have represented that club'],
        ['Event list', 'Athletes who competed at that event, with what they met there (★)'],
        ['Include those who can\'t qualify', 'Show athletes whose competitions can\'t give an AGC division at their age (e.g. Level 4)'], ['Host list', 'Athletes who competed at events run by that body'],
        ['Merge', 'Join records that belong to the same athlete'],
        ['Editor sign-in', 'Merges are shared with everyone, so changing them needs the editor password'],
        ['Not the same person', 'Hide a same-name warning for that pair'],
        ['Double arrow', 'Expand all (or collapse all)'], ['Download icon', 'Download what is listed (CSV)'],
        ['AGC qualification / Squads and teams', 'Switch between the AGC list and squad and team selection (which uses the Events page\'s list, overseas included)'],
        ['Circling arrows (on a saved event)', 'Refresh copy: fetch the results again, e.g. after a late correction'], ['Curved arrow (under Merges and not-the-same)', 'Undo a merge or a not-the-same']
      ] }
    ],
    tips: [
      'This is a guide, not an entry ruling. Check flagged athletes against the official results and entries.',
      'Trampoline finals count as well as qualification. Double mini and tumbling use qualification only.',
      'Athletes are matched across events by name and year of birth (or club). People who share a name are kept apart and flagged.',
      'Editors choose the events, and which are Details only (e.g. last year\'s AGC, for year of birth and gender), on the Events page.',
      'Open "How qualification is worked out" for the rules and the full table of standards.'
    ]
  },

  judgeHistory: {
    title: 'Judge History',
    purpose: 'Who has judged which state sanction, national and national clubs panels: roles, disciplines, states, events and dates for each judge. Private: editors only.',
    quick: [
      'Sign in with the editor password (the same one as AGC Qualification and Events).',
      'Search a judge, or use the filters (level, discipline, role, state, years) to narrow the list.',
      'The list has a column for each discipline: panel spots, then the roles (C Chair, D DD, E Execution, H HD or ToF), then how long since they last judged it. Green is under a year, orange one to two years, red two years or more.',
      'Tap a discipline heading to sort by most spots. Tap again for most recent, and again for longest since.',
      'Tap a name to see that judge: events, panel spots, first and last dates, states, and a table of roles by discipline, with every event below. The filters apply here too.',
      'To join names that are the same person (e.g. Sam in VIC is Sam Taylor), tick them in the list and tap Merge, then type the full name. A judge shown under one name can be given a full name from their card.',
      'Easiest import: send Claude the panel list in any format (email, sheet, PDF). It checks the names with you, then adds the panels. It needs the Import key for Claude: tap Import tools at the bottom of this page.',
      'Future imports use the merged names by themselves. Split back on a judge\'s card undoes a merge.',
      'AGC qualifying events (under the judges list) shows the events ticked for AGC on the Events page. A green tick means their judging panels are here. If the panels are here but not matched, pick them under Link panels.',
      'For an event still without panels, tap the envelope under it to draft a friendly email to that state\u2019s judging coordinator, asking for the panels for your records and sanctioning. It opens in Gmail for you to check and send. The first time, type who to email: it\u2019s saved (privately) for next time. Tap change to update it.',
      'Suggested merges lists names that may be the same judge. Tap Merge to join them, or Not the same to stop suggesting that pair.',
      'To merge many at once, tick the pairs (or Tick all) and tap Merge selected. Each judge keeps the full name.',
      'Import panels (tap Import tools at the bottom): choose the kind of panels, then the file (.xlsx or .csv), check the summary and tap Import. Importing an event that is already here replaces it, so a corrected sheet can be imported again.',
      'Imported something wrong, or deleted an event by mistake? Open Backups near the bottom and tap Restore on the one from before it happened. Every change made since then is undone, and what was there is backed up first.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Filter chips', 'Tap to turn on or off. None ticked in a row means any'], ['Years', 'Only panels from and to these years'],
        ['Tick box and Merge', 'Join the ticked names into one judge'], ['Could be the same as', 'Full names with the same first name in that state: tap to merge'],
        ['Give full name / Rename', 'Change the name shown for a judge'], ['Split back', 'Undo a merge'],
        ['Merge / Not the same', 'In Suggested merges: join the pair, or stop suggesting it'], ['Import key for Claude', 'Lets Claude import panel lists you send it. Make a key, Copy, paste it into Claude\'s form. Turn off stops it'],
        ['Tab (import)', 'Which tab of a workbook to read'], ['Bin (events imported)', 'Delete an event\'s panels'],
        ['Restore (backups)', 'Put Judge History back to how it was then']
      ] }
    ],
    tips: [
      'Counts are panel spots: one per session. Events counts each event once. H in the list includes ToF.',
      'A first name on its own (e.g. Sam) only matches within its state. Full names match across states.',
      'Sheets read: one row per judge per panel, with Judge (or Given name and Surname), State, Event, Date or Year, Discipline or Apparatus (or Panel, e.g. 13 TRP1), Role or Position, and Session.',
      'For a national clubs workbook, pick its Sporttech Upload tab and type the event name and date, as it has no column for them.',
      'Nothing is kept on this device: the panels load from the proxy each time you open the page.',
      'Backups are made for you: once a month, and before the first change on any day.'
    ]
  },

  events: {
    title: 'Events',
    purpose: 'One list of events for the Athlete Dashboard, AGC Qualification and Squads and teams. Editors tick what each event is used for, and every page follows the list.',
    quick: [
      'Each event shows chips: tap one to turn it on or off for that event.',
      'Dashboard: the event loads on the Athlete Dashboard (and Squads and teams can use it).',
      'AGC: tap once for Scores (the event counts for AGC qualification), again for Details (only year of birth and gender, e.g. last year\'s AGC), and again to turn it off. Set the AGC year at the top.',
      'Snr squad, Jnr squad, Snr team, Jnr team: the events that count for that squad or team (the policy\'s nominated events). With none ticked for a squad or team, every international event in the last 12 months counts.',
      'Event Analysis can use every event on this list, whatever is ticked.',
      'Add events (below the list): search Sporttech or the results books and tap an event to put it on the list (Dashboard ticked). Tap it again to take it off.',
      'Tap Save for everyone when you are done. It needs the editor password (the same one as AGC Qualification), and goes in the change log.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['All / Dashboard / AGC / Squads / teams', 'Which events the list shows'], ['Find in the list', 'Narrow the list by name'],
        ['AGC year', 'The year AGC Qualification checks for'], ['X on an event', 'Take it off the list'],
        ['Save for everyone', 'Every page uses the new list straight away'], ['Editor sign-in', 'Needed to save. Tick Keep me signed in to stay signed in on this device for 30 days']
      ] }
    ]
  },

  analysis: {
    title: 'Event Analysis',
    purpose: 'Medians, averages, spread and completion for whole groups of routines, what it took to reach the semi-final and final, international trends, and Australia against the rest of the world. Groups only: no athlete is named.',
    quick: [
      'It opens on the latest World Championships, Junior Worlds and WAGC: the first round of qualification, complete routines only.',
      'Events: a table of the events you choose. Add events adds one event, or a whole year of world championships in one tap. Tap an event to take it off.',
      '75%, Semi-final and Final, above the table and the chart, show what it took to get through. Tap one to turn it on or off.',
      'Trends: World Cups and Worlds in date order, over all years or one season. Tap Semi-final, Final or Australians to show or hide it. AGC and National Clubs can be laid over it, in green.',
      'Aus v world: the Australians at a world event against everyone else there, or an Australian event (AGC, National Clubs) against the same age groups at a world event.',
      'The buttons at the top (TRP, DMT, TUM, men or women, median or average, and the round) apply to every view.',
      'Copy for email copies the tables, with what is and isn\'t included. Paste it into an email. The link button copies a link that opens the same view.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Median / Average', 'Median is the middle routine, so a few very high or low ones don\'t move it. Average adds them all up and shares them out'],
        ['Round', 'Qualification is the first round, where everyone competes. Qualification 2, Finals and Team finals are kept apart, so finalists don\'t count twice'],
        ['Athletes (Events)', 'Everyone, only those who went on to a final, or only Australians'],
        ['ToF, DD, E, HD, Total (Events)', 'Show or hide that column'], ['Range (Events)', 'Adds the lowest and highest under each number'],
        ['75%, Semi-final, Final (Events table)', 'Adds a row under each event with that level'], ['75%, Semi-final, Final (chart)', 'Marks that level: S for the semi-final, F for the final, each with its number'],
        ['Events, Year (Trends)', 'Which events to follow, and one season or all years'],
        ['Chart buttons', 'Which number the chart (and, outside Events, the table) shows'], ['Tap a chart', 'The numbers for that event or group']
      ] },
      { heading: 'Signs', items: [
        ['Green', 'Australians. An Australian event has a green AUS tag, and its dots are green'],
        ['S and F flags', 'What it took to reach the semi-final and the final'],
        ['* and hollow dots', 'Fewer than 10 complete routines, so one athlete can move the number a lot'],
        ['\u2248', 'A close estimate: that results book doesn\'t list the skills done'],
        ['Complete', 'Complete routines out of routines started (did not start isn\'t counted)'],
        ['Ahead of (Aus v world)', 'The share of the rest of the world\'s routines the Australian number beats. 50% is level with the middle of the field'],
        ['Orange line or note', 'The rules changed between these events']
      ] }
    ],
    tips: [
      'The Australian events are the ones on the Events page. To add one, an editor adds it there.',
      'For numbers on one athlete, use the Athlete Dashboard.',
      'A group with one or two Australians is really about those athletes, not the country.'
    ],
    rulesTab: 'Numbers',
    rules: [
      ['Trampoline', 'Complete routines (10 skills). Senior, and Levels 8-10: both qualification routines. Ages 11-21 and Levels 1-7: the 2nd routine only, because the 1st doesn\'t carry a full DD. If a competition only had one routine, that one.'],
      ['75%', 'Three quarters of the complete routines are below this number, and one quarter above. For the landing penalty it is the other way round.'],
      ['Semi-final and Final: Total', 'The real cut-off: the lowest score that got through, where one routine decides it. The semi-final is Qualification 2, entered on the better of the two qualification routines. The final comes from the Qualification 2 routine. Each country has a limit, so it isn\'t always the 24th or 8th best score.'],
      ['Semi-final and Final: ToF, DD, E, HD', 'There is no cut-off on these by themselves. The level is what three in four of those who got through reached, in the routine that got them there.'],
      ['Ages 11-21', 'WAGC has no semi-final: two routines are added up and the best go to the final. So Total there is also what three in four of the finalists reached, in their 2nd routine.'],
      ['Double mini and tumbling', 'Complete passes, each on its own. There is no ToF or HD, so DD, E, the landing penalty and the pass total are shown.'],
      ['Landing penalty', 'The CJP penalty on a pass, always as an average (most passes have none, so the median is usually 0). Results books don\'t print it by itself: it is worked out from E, DD and the pass total.'],
      ['Skills done', 'Sporttech, Arosa, Riccione, Junior Worlds 2026 and WAGC 2026 give the skills done. For the other results books, complete routines are worked out from HD, E, time of flight and DD. Against the books that do give them, that is right about 98 times in 100.'],
      ['15-16s', 'At WAGC until 2023 and at the Junior World Championships from 2025, so Trends joins them. The 2023 Junior Worlds had only 16 athletes an event: it is left out of Trends, but you can still choose it under Events.'],
      ['Rule changes', 'Trampoline DD values went up for harder skills on 1 January 2025. Harsher HD deductions began on 17 September 2026 in Australia and 1 November 2026 at WGYM events.'],
      ['Australians', 'Overseas: athletes entered as AUS. At an Australian event: everyone except athletes entered by another country.'],
      ['Different judging', 'E and HD come from each event\'s own panel, so small gaps between two events may be the judging.']
    ]
  },

  selectors: {
    title: 'Selectors',
    purpose: 'How senior trampoline scores are tracking: our results at World Cups and World Championships, what it took to reach the semi-final and final, and where Gymnastics Australia\'s selection scores sit. Groups only: no athlete is named.',
    quick: [
      'It opens on this Olympic cycle (2025 on), men and women, with GA\'s senior team scores.',
      'Where we are: of the events Australians entered, how many had one in the semi-final and the final.',
      'Spread: every routine at each event is a dot, and ours are green. The dashed lines are GA\'s scores. Men and women each have their own scale, except on E and HD.',
      'Tracking: what it took to reach the semi-final and final from event to event, with our best in green.',
      'Our results: our best at each event, where it placed, and how far it was from the semi-final and the final.',
      'Where GA\'s scores place: where each score would have put an athlete at each event.',
      'Copy for email copies both tables. The link button copies a link that opens the same view.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Last 12 months / This Olympic cycle / All years', 'Which World Cups and World Championships to show'],
        ['GA scores', 'Mark the senior team scores (A, B, C), the senior squad scores (Podium, Podium Ready, Podium Potential, Developing Senior), or none'],
        ['Total, Objective, DD, ToF, E, HD', 'The number on both graphs and in Our results. Objective is DD + ToF + HD. GA sets a Total, an Objective and a DD'],
        ['Semi-final cut-off, Final cut-off', 'Show or hide that mark on the spread graph'], ['Tap a graph', 'The numbers for that event']
      ] },
      { heading: 'Signs', items: [
        ['Green dots', 'Australians. Everyone else is blue'], ['S and F flags', 'What it took to reach the semi-final and the final, with the number beside it'],
        ['Green numbers', 'Our best was at or above that level, or that GA score was inside the semi-final places'],
        ['Paris 2024 / LA 2028', 'The event counted, or counts, towards that Olympic Games'], ['Orange note', 'The rules changed between these events']
      ] }
    ],
    tips: [
      'A new World Cup or World Championships joins by itself once it is on the Events page or its results book is added. If it is in both, it counts once.',
      'Some World Cups go straight from qualification to a final. Those say none held under To semi, and only count for the final.',
      'GA\'s scores are the 2026 ones until the 2027 policies are out.',
      'For other comparisons, such as Australian events, age groups, double mini and tumbling, use Event Analysis.',
      'Squad, beside Tracking at the top, has a row for each squad athlete. It is private, with its own password.'
    ],
    rulesTab: 'Numbers',
    rules: [
      ['Our best', 'The best Australian number from a complete qualification routine (the first round). For Total that is our highest score, for DD our highest DD, and so on, so they may be different athletes.'],
      ['Place', 'The best Australian place at the end of the competition: finalists by the final, then the other semi-finalists, then everyone else by their better qualification routine.'],
      ['World Cup points', 'From that place: 60 for 1st down to 1 for 30th. World Championships don\'t give World Cup points.'],
      ['Semi-final and Final: Total', 'The real cut-off: the lowest score that got through. Each country has a limit, so it isn\'t always the 24th or 8th best score. The semi-final is Qualification 2, with 24 athletes, or 16 at smaller events.'],
      ['Semi-final and Final: the other numbers', 'There is no cut-off on these by themselves. The level is what three in four of those who got through reached.'],
      ['Where GA\'s scores place', 'Uses the total only, in the first round of qualification, against each athlete\'s better routine. GA also asks for an objective score and a DD, so reaching the total isn\'t enough by itself.'],
      ['Rule changes', 'Trampoline DD values went up for harder skills on 1 January 2025, so this Olympic cycle compares like with like. Harsher HD deductions began at WGYM events on 1 November 2026.']
    ]
  },

  squad: {
    title: 'Squad',
    purpose: 'One row per athlete in the senior national squad for trampoline, double mini or tumbling, against what it took to reach the semi-final and final at a World Cup or World Championships. Private: for selectors and editors.',
    quick: [
      'Sign in with the selectors\' password. Editors tap I\'m an editor and use the editor password.',
      'Tap TRP, DMT or TUM at the top.',
      'Where the squad is: how many athletes are at the semi-final score and the final score, going by their usual score (the middle one of their complete routines).',
      'Athletes: one row each. Each green dot is a routine, or a round of both passes. The upright line, with its number on top, is their usual score, and the number on the right is the gap to the semi-final.',
      'The S line runs down the whole page: anything left of it is short of the semi-final. F marks the final.',
      'The small numbers under each row are the gap on each part (DD, ToF, E and HD). Green is at or above the semi-finalists.',
      'Tap an athlete for their DD and ToF graphs, where they would have placed, GA\'s scores and every event. Tap again to close.',
      'To compare everyone on one number, tap that number above the graph.',
      'Compare with: change the World Cup or World Championships they are measured against.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Last 12 months / This Olympic cycle', 'How far back the routines go'], ['All events / World Cups and Worlds', 'Count Australian events too, or only World Cups and World Championships'],
        ['Compare with', 'The event whose semi-final and final scores are used'], ['Total · DD · ToF', 'All three for everyone, one under another. DMT and TUM have Total · DD'], ['Total, Objective, DD, ToF, E, HD', 'One number for everyone, one row each. Objective is DD + ToF + HD'],
        ['GA team scores', 'Mark GA\'s A, B and C senior team scores on the graph (one number at a time only)'], ['Tap an athlete', 'Open or close their details. The link to their Athlete Dashboard is at the top'],
        ['All the numbers', 'The same athletes as a table, with their best, the gap to the final and how many routines were complete']
      ] },
      { heading: 'Editors only', items: [
        ['Squad list', 'Type or paste one athlete on each line, under the TRP, DMT or TUM heading, then Men or Women. Someone in two disciplines goes under both. Tables copied from GA\'s squad page work too. A tick means results were found. Then Save squad'],
        ['Is it:', 'The name wasn\'t found but a similar one was. Tap it to use those results'],
        ['Selectors\' password', 'Judgle makes it and shows it once: copy it and send it to the selectors. Making a new one, or Turn off, signs every selector out']
      ] },
      { heading: 'Signs', items: [
        ['Green numbers', 'At or above that level'], ['*', 'Fewer than three complete routines or rounds, so it is only a rough guide'], ['Small number under Usual', 'The change on the year before'],
        ['Best in green', 'That score would have made the semi-final'],
        ['Orange note', 'Something to allow for when you compare: a rule change, or Australian events being counted']
      ] }
    ],
    tips: [
      'Squad shows facts, not advice. A gap says where points are missing, not what to work on.',
      'Athletes stay in the squad list\'s order. Nobody is ranked, and no scores are combined: choosing is up to the selectors.',
      'An athlete\'s Australian results show once the event is on the Events page.',
      'Selectors can look but not change anything. The squad is never kept on a phone or put in a link.'
    ],
    rulesTab: 'Numbers',
    rules: [
      ['Usual', 'Their usual score: the middle one of their complete routines. Half are above it and half below. It is a fair guide to the next event: from 2022 to 2026, our athletes matched it at their next World Cup or World Championships about half the time. They matched their best routine about 1 time in 10.'],
      ['Double mini and tumbling: both passes', 'One score is a round: both passes added together, and the DD of both. That is what puts athletes through qualification, and how GA\'s scores are set. A round only counts when both passes are complete. Finals of one pass each don\'t count towards the usual score, but each event shows how far they got.'],
      ['Usual score: double mini and tumbling', 'Our athletes matched it at their next World Cup or World Championships 44% of the time in double mini and 38% in tumbling. Tumbling is only 16 results, so treat it as a rough guide.'],
      ['Why not their best, or best three', 'Those grow with the number of routines someone does, so a busy athlete would look better than one who competes less. The usual score doesn\'t.'],
      ['Which routines', 'Complete routines (10 skills) in international stream divisions, in every round, finals and team finals too. In the younger age groups the 1st routine is left out, because it doesn\'t carry a full DD.'],
      ['To semi and To final: Total', 'The lowest score that got through at the event you compare with. Each country has a limit, so it isn\'t always the 24th or 8th best score.'],
      ['To final: double mini and tumbling', 'The semi-final is one pass, so a two-pass total can\'t be set against it. Instead the final\'s level is what three in four finalists scored over both passes in qualification. At a World Cup with no semi-final, it is the lowest two-pass total that got through to the final.'],
      ['E: double mini and tumbling', 'E for both passes after any landing penalty (CJP), so DD and E make up the whole total.'],
      ['To semi and To final: DD, ToF, E, HD', 'There is no cut-off on these by themselves. The level is what three in four of those who got through reached. The athlete\'s number is the middle one for that part by itself, so the parts don\'t quite add up to their total.'],
      ['One line down the page', 'Every graph has its own scale, lined up on the semi-final. So a centimetre is not the same number of points on Total, DD and ToF: use the numbers on the right for the size of a gap. The final can be the lower one on ToF or DD, because it goes by what three in four finalists reached. If the event had no semi-final, everything lines up on the final.'],
      ['Would have been 44th', 'Where their usual score would have placed in the first round of qualification at that event, against each athlete\'s better routine.'],
      ['Small number under Usual', 'This year\'s usual score less the year before\'s. It only shows when both years have three or more complete routines.'],
      ['Done', 'Complete routines out of routines started.'],
      ['Different judging', 'E and HD come from each event\'s own panel. For the same Australian athletes in the same year (2022 to 2026), E was usually about 0.7 higher at Australian events than at World Cups and World Championships (0.8 in double mini, over both passes), and HD about the same. Choose World Cups and Worlds to leave Australian events out.'],
      ['Rule changes', 'Harsher HD deductions began on 17 September 2026 in Australia and 1 November 2026 at WGYM events, so HD before then can look higher.'],
      ['Same name', 'Results under the same name are read together, unless the years of birth differ or an editor marked them as not the same person. Merges made on the Athlete Dashboard apply here too.']
    ]
  },

  athlete: {
    title: 'Athlete Dashboard',
    purpose: 'One athlete at a glance: levels, scores, DD, time of flight, HD and execution per discipline, and how they have moved over time.',
    quick: [
      'Search for an athlete (or pick a club), then tap them.',
      'Choose a discipline and Qualification, Finals or Both.',
      'Each tile shows the best result in the last 12 months, with the average and latest underneath (the arrow compares them). DMT and TUM also show the CJP landing penalty.',
      'Tap a tile to show or hide it on the chart. Touch the chart to see every number from that event.',
      'Skill by skill, under the chart, shows the average E judge deduction on each skill and the landing.',
      'Levels and selection, under the name (Australian athletes), shows the ALP level passed and the best squad and team band hit. Tap it for the levels, the scores behind each band and what is still missing for the next one.',
      'Every result, under the charts, lists each round with its scores.',
      'The Numbers tab here explains how every number is worked out.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Club list', 'A sortable table of the club\'s athletes; tick up to 6 to compare'], ['Overseas', 'Also list athletes who have only competed at overseas events'], ['☆ Star', 'Favourite an athlete: starred athletes come first in the list (kept on this device)'],
        ['TRP / DMT / TUM', 'Which discipline'], ['Qualification / Finals / Both', 'Which rounds the numbers come from'],
        ['Tiles and chart ticks', 'Show or hide that number on the chart'],
        ['Combine (chart)', 'One line per number through every routine. Untick for a line each for R1, R2 and F'],
        ['Skill by skill ticks', 'Which routines get a line (R1 / R2 / F). Combine joins them. 5 skill / 8 skill: tumbling pass length'],
        ['Compare with another athlete', 'Under the name. Add up to five more athletes, side by side. Tap a name to highlight them'],
        ['Compare bar icons', 'Box arrow: open that athlete on their own. X beside a name: remove them. X at the end: end compare'],
        ['Admin', 'At the bottom: Same athlete? (merge records, editors only) and Events loaded. Signed-in editors see a flag when this athlete may have another record'],
        ['Possible duplicates', 'Editors only, once signed in: list athletes with the same or a similar name as another'],
        ['Curved arrow (Same athlete?)', 'Undo a merge'],
        ['Time period (dropdown beside Over time)', 'Chart only: 12 months, 2 years, All, since their first event at their highest level (e.g. Since Level 7), or custom dates. Tiles stay on 12 months. Remembered on this device'],
        ['Events loaded', 'Finished events are kept on this device, so only new ones download. Editors choose the events on the Events page']
      ] }
    ],
    tips: [
      'HD deductions are harsher from AUS National Clubs 2026 (September 2026), so HD only counts from then; earlier HD is faded on the chart.',
      'Time of flight, HD and execution only use complete routines, so an interrupted routine does not pull them down.',
      'Skill by skill only uses competitions judged skill by skill on Sporttech (not results books). ToF and HD are only published as totals.',
      'Athletes are matched across events as on AGC Qualification, and merges made there apply here too.',
      'Selection: every part of a band must be met in the same routine (DMT, TUM: same round), in an international division in the last 12 months. Objective score = DD + ToF + HD. Tumbling bands that need a double somersault say Check. It uses the 2026 GA selection scores until the 2027 policies are out. Hitting a band doesn\'t mean selection: the panel decides.',
      'The M or F before the club is the gender from the results (if events disagree, most events win). ? means it isn\'t known, and the women\'s ALP marks are used for the next level.',
      'The address bar link opens this athlete, so you can bookmark it or send it on.'
    ],
    rulesTab: 'Numbers',
    rules: [
      ['Tiles', 'The best in the last 12 months (up to the athlete\'s latest result), with their all-time personal best (PB), the 12-month average and the latest round (the better routine when it had two). The arrow compares latest with average. PBs are starred on the chart.'],
      ['Complete routines only', 'Every number (scores, DD, time of flight, HD, execution, ALP level passed) comes from routines or passes with every skill done: 10 on trampoline, 2 in double mini, 8 in tumbling (5 in short track). Interrupted routines are listed but not counted.'],
      ['Trampoline score', 'R1 (1st routine), R2 (2nd routine) and F (every final, team finals included). In Senior-format qualification (Senior, Levels 8-10, teams, and categories with no level or age group) the better routine (Q1) goes on the R2 line, so an athlete carries on like for like from junior to senior. Q total shows the qualification total instead. DD uses R2 routines and finals.'],
      ['Double mini and tumbling', 'The round total and DD (both passes), and the best single pass with its DD. Final 1 and Final 2 are separate rounds. Only results from AGC 2022 (11 May 2022) count, when two counting E scores began.'],
      ['Landing penalty (CJP)', 'Double mini and tumbling: the CJP penalty on each complete pass, which shows landing accuracy. Lower is better, so its tile shows the lowest.'],
      ['HD', 'Counts only from AUS National Clubs 2026 (17 September 2026), when the harsher deductions began. Earlier HD is faded on the chart.'],
      ['Trampoline DD', 'A dashed line marks 1 January 2025, when the new Code of Points raised the values of harder skills.'],
      ['WGYM events', 'World Cups, World Championships, World Age Group, World Games and Oceania have a red border and a WGYM tag: the panel may be harsher.'],
      ['Completion', 'Routines with every skill done, and skills done out of skills due (9 of 10 is 90%). DNS is not counted.'],
      ['Skill by skill', 'The average execution deduction on each skill as one E judge would give it (Sporttech\'s figure covers two E scores, so it is halved), and on the landing (L, including anything in the A column). Only competitions judged skill by skill on Sporttech count. Tumbling shows 5 skill and 8 skill passes separately; a short-track pass entered as 8 elements starts at its first real skill. Time of flight, HD and DD are only published as routine totals.'],
      ['Highest level competed', 'Levels competitions by level (A levels included). International divisions count as their ALP 1st routine equivalent: Youth U13 = 5A, Youth U15 = 6A, Junior U17 = 7, Junior U22 / 17+ = 7A, Senior = Levels 8-10.'],
      ['ALP level passed', 'GA TRP Australian Levels Program 2025 and Beyond, V1: the highest level whose marks are met in any Levels or international qualification round. Finals don\'t count. A higher A level met is noted.'],
      ['ALP marks', 'Trampoline uses the preliminary (1st + 2nd routine, 2nd routine DD) or the 2nd routine alone, without time of flight. Levels 8-10 and Senior: the better routine (from Youth or Junior rounds, the 2nd routine). Level 7A uses the lower preliminary in Youth / U17 rounds. Double mini and tumbling: both passes and combined DD; tumbling uses the short-track marks in Levels rounds and the 8 skill marks in international rounds. Men\'s marks apply from Level 6-8 up; with no gender recorded, the women\'s marks are used and the card says to check.'],
      ['Scores are as published', 'On Sporttech (international marks include time of flight). Not checked: routine content (compulsory skills, repeats, 1st routine requirements) and sanctioned-event rules.'],
      ['Same athlete across events', 'Matched as on AGC Qualification, with the same shared merges. At overseas events the country is not treated as a club. Virtual selection activity codes ("Troy F_VSA3") are removed so those results join the athlete\'s others.'],
      ['Team competitions', 'Each routine is read on its own. Team results that repeat routines already counted are left out. Team finals count as finals.'],
      ['Results books', 'World Championships, World Cup and World Age Group results not on Sporttech are read from the WGYM results-book PDFs (marked "results book"). Age groups: Youth U13 (11-12), Youth U15 (13-14), Junior U17 (15-16) and Junior 17+ (17-21). Arosa, Riccione, Junior Worlds 2026 and WAGC 2026 books give the skills done. For the others, a complete routine is estimated as below.'],
      ['Results books: trampoline', 'HD over 9.0 or E over 18.0 is complete, and so is HD 7.0-7.9 when the time of flight fits a full routine of that DD. Otherwise HD under 8.0, or time of flight under 90% of the athlete\'s longest other routine there, is interrupted (about 1 skill per point of HD).'],
      ['Results books: double mini', 'E above the one-skill maximum (18.0 in 2022-2024, 16.0 from 2025) is a full pass. Otherwise, a DD no more than 75% of the athlete\'s full-pass DD there is one skill.'],
      ['Results books: tumbling', 'E under 13.5, or under 16.5 with a DD no more than 70% of the athlete\'s highest other pass there, is interrupted. Its skills come from the E ceiling (each judge marks out of 10 for 8 skills, 9 for 7, and so on).']
    ]
  },

  assess: {
    title: 'Judge Assessment',
    purpose: 'A Gymnastics Australia Education assessment: watch each routine and type your execution deductions, or the DD codes and DD, then submit. Your answers are marked against the judging panel on the server.',
    quick: [
      'Type the course code your course leader gave you, your name and your judge number or email (if you have one), then tap Start. For a course with a judge list, use the number or email your organiser has for you.',
      'Sections are lettered (Section A, B...) and say the discipline and whether it is execution or DD. Tap a routine, watch the video (as many times as you like), and type your answers in the rows under it.',
      'Execution: one row per skill, type 2 or 0.2 for a 0.2 deduction (up to 0.5), then the landing (0, 1, 2, 3, 5 or 10). The next box opens as you type. Your E-Score shows when every box is filled.',
      'DD: for each skill type the DD code (e.g. 42/ or 801<) and its DD (e.g. 0.6), then the routine\'s total DD.',
      'When you are done, tap Submit my answers. After that you can\'t change them.',
      'Results appear once your course leader releases them (often after the course closes). Sign in again with the same name and judge number (or email) to see them.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['‹ ›', 'Previous and next routine. On the last routine the right arrow becomes Finish'], ['List icon (top)', 'Back to the list of routines'], ['Check', 'Practice sections only: shows the panel\'s answer on each row, green when you are within it, red when not (▲ too much, ▼ too little)'],
        ['Submit my answers', 'Sends your answers to be marked. Empty boxes count as wrong'], ['Sign out', 'Signs this phone out. Your saved answers stay on the server']
      ] }
    ],
    tips: [
      'Your answers are kept on this phone as you type and saved to the server every few seconds (the dot at the top turns green). If you lose signal, keep going: they are sent when you are back online.',
      'To come back later, sign in with exactly the same name and judge number (or email). Tick Keep me signed in (only on your own phone) to skip that for 30 days.',
      'Practice sections are not marked.',
      'If a video doesn\'t play, tap it once, or turn your phone sideways for full screen.'
    ]
  },

  assessAdmin: {
    title: 'Assessment Admin',
    purpose: 'For Gymnastics Australia Education: build exam packs, run courses with their own codes, and see the results.',
    quick: [
      'Sign in with the admin password (your name goes in the change log). Make an exam pack first, then the courses that use it.',
      'Exam packs: tap New exam pack, name it, and add execution or DD sections (TRP, DMT or TUM). A pack can mix them.',
      'Each routine needs a name (judges only see Section A, Routine 1...), its Google Drive video link, the skills performed (fewer if interrupted) and the panel\'s answers. Preview as judge to test it, then Save exam pack.',
      'Import exam pack: load a pack file (for example one Claude made from a course\'s answer slides). It opens in the editor unsaved, so check the answers, add any missing videos, then tap Save exam pack.',
      'Courses: tap New course, choose the exam pack, dates, pass mark and what judges see after submitting. Save gives the course code; the link icon copies a link with it.',
      'Who can sign in: anyone with the code, or only judges on the course\'s list. Paste the list one judge per line: name, then judge number, email or both.',
      'Results: open the Results tab and choose the course. Judges see their results only after you tap Release results (or when the course closes, if ticked).'
    ],
    controls: [
      { heading: 'Exam pack editor', items: [
        ['Fast entry', 'Type a line like 2 1 3 2 2 1 1 2 3 2 / 1 (- for a blank) to fill the execution boxes'],
        ['Tolerance', 'How far either side of the panel counts as right (blank = the section default)'],
        ['DD answers', 'Type each DD code and its DD fills in. Judges must match the code, each DD and the total exactly. Forward skills (odd half twists) get no backward bonus'],
        ['Import exam pack', 'Load a pack file into the editor. Nothing is saved until you tap Save exam pack'],
        ['Routine line', 'Tap to open or close a routine'], ['Up arrow', 'Move a section or routine up'], ['Play', 'Check the video plays']
      ] },
      { heading: 'Courses and results', items: [
        ['Pencil', 'Edit'], ['Copy icon', 'Copy as a new course (or exam pack): same pack and settings, new code, no judges'], ['Link', 'Copy the judges\' link, with the course code in it'],
        ['Chart', 'The course\'s results'], ['Circling arrows', 'New code: the old one stops working at once (answers are kept)'],
        ['X (top right)', 'Delete. Deleting a course deletes every judge\'s answers in it'],
        ['Release / Withdraw results', 'Let judges who have submitted see their results, or hide them again'],
        ['Download Summary / Answers', 'CSV: one line per judge, or one line per answer'],
        ['Score and Place', 'Answers within tolerance (DD: exactly right), out of everything marked. Place: highest score, then smallest Average off'],
        ['? beside Results or Item analysis', 'What the other columns mean'],
        ['Not started / Not on the list', 'On the list but not signed in yet / taken off the list after starting (answers kept)'],
        ['Let them change their answers', 'Re-opens a judge\'s submission']
      ] }
    ],
    tips: [
      'The panel\'s answers stay on the server. Judges only get the videos and empty boxes (practice sections excepted).',
      'Correcting a panel answer re-marks everyone.',
      'Share each Drive video as "Anyone with the link".',
      'Running the same exam elsewhere? Copy the course and set its name and dates.',
      'Download the CSV before deleting a course.'
    ]
  }
};
