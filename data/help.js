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
      'Tools are grouped by purpose: Learn, Practice, Live judging and Create. Every tool has its own ? help in the top-right corner.',
      'Learn: Resources, with Code of Points sheets and the deduction video library.',
      'Practice: the Judgle video quiz, the Landing Deductions Trainer, the Position Analyser and the Qira HD Simulator.',
      'Live judging: the Electronic Judging Interface, to record execution deductions in real time.',
      'Create: the Judge Education Designer, to turn your own judging into overlay and training videos.'
    ],
    controls: [
      { heading: 'On every tool', items: [
        ['House icon (top-left)', 'Back to this page.'],
        ['? icon (top-right)', 'Help for the tool you are on.'],
        ['Theme button (moon, sun or half circle)', 'Cycles Dark, Light and Mono.']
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
    purpose: 'Record execution deductions for each skill and the landing in real time, then review, adjust and export your log.',
    quick: [
      'Choose the discipline: TRP (10 skills), DMT (2 skills) or TUM (8 skills).',
      'Pick an input method: Number Recognition, Swipe, Multi-Touch or Grid, then tap its Start button.',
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
      { heading: 'Any method', items: [
        ['Two-finger double-tap', 'Undo the last entry (touch screens)'], ['Ctrl or Cmd + Z', 'Undo (keyboard)'],
        ['Finish Routine', 'End early when fewer skills were performed']
      ] }
    ],
    tips: [
      'The landing scale is different from the skill scale: 0.0, 0.1, 0.2, 0.3, 0.5, 1.0.',
      'Train the handwriting recogniser by tapping a digit under Number Recognition and drawing it your way.',
      'If the routine ends early, tap Finish Routine, then set the number of skills on the Review screen.',
      'The screen is kept awake while you judge, on browsers that allow it.'
    ]
  },

  jed: {
    title: 'Judge Education Designer',
    purpose: 'Record deductions against a routine video, then burn them into an overlay video or a two-pass training video.',
    quick: [
      '1. Load your routine video, or load a saved routine .json or .csv file.',
      '2. Choose the discipline (TRP, HD, DMT or TUM). Video options (title cards, watermark, WGYM or Mono colours) are folded under section 3.',
      '3. Under Start judging with, tap Directional Swipe, Number Recogniser or Keyboard / Numpad. The video starts: one deduction per skill, then the landing (HD has no landing).',
      '4. On Review, add the DD, tick fault tags (not used for HD) and adjust any value.',
      '5. Apply Overlay & Play to preview, or Export MP4 / Create Training Video. Use Add to Queue to export several routines in one go.'
    ],
    controls: [
      { heading: 'Live judging', items: [
        ['Swipe', 'Tap 0.0, up 0.1, right 0.2, down 0.3, left 0.4, circle 0.5 (landing: left 0.5, circle 1.0)'],
        ['Number Recogniser', 'Write 0 to 5, or 10 for landing 1.0. Train my handwriting (under the start buttons) teaches it how you write.'],
        ['Keyboard / Numpad', 'Keys 0 to 5 for skills; landing 0, 1, 2, 3, 5, and 9 for 1.0'],
        ['HD (horizontal displacement)', 'Ten skills, no landing, no fault tags. Tap 0.0, flick up 0.1, flick down 0.3, circle 0.5. Write or type 0, 1, 3 or 5. Other values are ignored.'],
        ['HD zone map', 'On Review, tap the cell where each skill landed. It sets the deduction too (centre 0.0, either side 0.1, ends and edges 0.3, corners 0.5). Tap the cell again to clear it. In the overlay, a bed map bottom right lights the zone green, yellow, orange or red.'],
        ['Pause / Restart', 'Buttons at the bottom of the video'],
        ['Finish Early', 'Stops after the skills so far. New Video is hidden while judging: use Finish Early, then Start Screen.']
      ] },
      { heading: 'Batch export (section 5, best on a computer)', items: [
        ['Spacebar on Skill 1', 'Marks Skill 1; later skills snap to the purple dots, landing is 3.0 s after'],
        ['Drag markers', 'Fine-tune any skill or landing time on the wave']
      ] }
    ],
    tips: [
      'Title cards, the closing breakdown card, the watermark and the overlay colours (WGYM or Mono) are in Video options (section 3) and appear in exports. The page theme is the sun / moon button at the top.',
      'Training video: a clean pass to judge first, a short fade to black, then the pass again with overlays.',
      'MP4 export needs a recent Chrome, Edge or Safari (16.4 or later). Keep the tab open while it renders.',
      'Each export also downloads a .json and .csv copy of the routine so you can reload it later.',
      'HD zones are saved with each skill (for example "Top Right Corner"), so they reload from the .json and .csv files. A skill with no zone lights every cell of its deduction instead.'
    ]
  },

  dd: {
    title: 'Difficulty Trainer',
    purpose: 'Practise DD codes and difficulty. Each routine is made up on your device in the DD range you choose, so there is always a new one.',
    quick: [
      'Choose Trampoline (10 skills), Double mini (one pass, or two with Competition pair in Options) or Tumbling (an 8-element pass).',
      'Pick an ALP level and routine, a DD range, or Custom DD range. A new routine starts straight away.',
      'Watch each skill in 3D (the big play button, Play all, or the play button on a row), then type its DD code and its DD value.',
      'Tap Check answers to mark them, or Just show the answers to compare with your own notes.'
    ],
    controls: [
      { heading: 'Typing codes', items: [
        ['Enter', 'Next box; on the last box, check answers'],
        ['Spaces, dashes', 'Ignored: 8-1o, 8 01 o and 801o all mean the same'],
        ['Shape', 'o tuck, < pike, / straight. Leave it off only where shape cannot change the element (e.g. 42)']
      ] },
      { heading: '3D view', items: [
        ['Play all / play button', 'Play the whole routine, or one skill'],
        ['Space', 'Pause or resume'], ['R', 'Replay the current skill'],
        ['Speed button', 'Tap to cycle 1x, 1/2x, 1/4x'], ['Camera', 'Always the judges\' view. It stays still and stands back far enough to keep the athlete in shot for the whole routine'],
        ['Magnifying glass', 'Zoom in: a closer camera that follows the athlete up and down. Tap again for the still view. The page remembers your choice']
      ] },
      { heading: 'Options (under the video)', items: [
        ['Easy mode', 'Chest light, back dark, clean skills, to help count twists. Turn it off to see real execution: kick-outs at 12 to 3 o\'clock or never fully open, bent knees, pike down, arms out to stop a twist, feet apart, toes not pointed, loose shapes'],
        ['Skill lab', 'Type any whole-somersault code (e.g. 820o), pick forward or backward, and watch it'],
        ['Level', 'Custom DD range, or an ALP level. Double mini levels are two passes with the level\'s combined DD (Levels 1-2: spotter passes only). Trampoline: Levels 1-2 give the compulsory routine, Level 3 the set 1st routine. Levels 4-7 build a 1st routine to the level\'s requirements; 2nd routines use the level\'s DD band'],
        ['Repeats & look-alikes', 'TRA: adds a repeated skill (DD not counted) and a near-copy that is not a repeat'],
        ['Competition pair', 'DMT: two passes; repeats are checked across both (§13.1). The video pauses after pass 1: tap Pass 2 when ready'],
        ['Routine #', 'Every routine has a number. Load it, or tap the link icon to copy a link, to share the same routine']
      ] }
    ],
    tips: [
      'The DD code does not say forward or backward, but the DD can: backward doubles and triples get a bonus on trampoline (§17.1.6.1).',
      'Twisting doubles get extra beyond 720° of twist; twisting triples beyond 360° (§17.1.6.2-3).',
      'DMT doubles and triples multiply the whole value, twist included, then add the shape bonus (§16.1.7).',
      'Full in (820) and full out (802) are different elements, so neither is a repeat of the other.',
      'Straight twisting doubles have one official code: 811/ is written 802/, 803/ and 812/ are 821/, 834/ is 825/, 831/ and 804/ are 822/, 841/ is 823/, 824/ is 833/. Any spread of the same twist is marked right. Tucked and piked twisters pause in the shape, so where the twist goes still counts.',
      'Seat skills start with 0: a seat drop is 00, a half twist is 01. Add (seat) or (feet) to say where it lands, and 01 (swivel) for swivel hips (seat, stretch up with a half turn, seat). Low skills that land on or leave the back or front get the same note, e.g. 10/ (feet).',
      'Double mini: the athlete faces the double mini to mount. Mounts are forward, usually twisting. Spotter passes do a straight jump (no turn: a half turn is a skill on double mini) into the spotter zone, then a backward spotter element done on the spot. Forward twisting is odd halves and backward even, and nobody does a backward skill that travels forward: a twisting mount leads to a backward dismount, a front somersault mount or a spotter element to a forward dismount.',
      'Tumbling codes: ( round-off, F flic-flac, H front handspring, ^ whip; each - is a somersault with no twist, a digit the half twists in that somersault, . in front means forward (.1 barani). Back full: 2. --/ double back straight, 22/ full-in full-out straight.',
      'Tumbling DD: specials 0.1, whip 0.2; each somersault 0.5 plus twist and shape bonus, and doubles and triples multiply the whole element. Women get +1.0 for each 2nd and later element of 2.0 or more, men for 4.4 or more. Real competition passes come from the WGYM judge course videos.',
      'Shape jumps are written o (tuck jump), < (pike jump) and ^ (straddle jump), 0.1 each.',
      'About half the trampoline routines in a DD range are real routines that athletes have competed (the line under the title says "a real routine"). The rest are made up, using mostly the skills athletes really do.',
      'Made-up trampoline routines start with a forward somersault and then alternate forward and backward. Real routines are shown as the athlete did them. Jumps can go anywhere.',
      'Values follow the 2025-2028 Code of Points. Check them against the latest newsletter.'
    ]
  },

  landings: {
    title: 'Landing & Outbounce Trainer',
    purpose: 'Practise ruling DMT, TUM and TRP landings, then compare your ruling with the official one and a magnified footprint view.',
    quick: [
      'Choose DMT, TUM or TRP at the top.',
      'Watch the pass. Use Replay (1x) or Slow-Mo (0.5x) as often as you like.',
      'Select the landing zone (or the outbounce deduction on TRP). Switch on Worse Zone +0.2 if the athlete moved into a worse zone.',
      'Select the stability deduction, then Submit.',
      'Compare with the panel ruling and read the explanation. Tap Next Pass to continue.'
    ],
    controls: [
      { heading: 'Keys', items: [
        ['R', 'Replay at normal speed'], ['S', 'Replay in slow motion'], ['Enter or Space', 'Next pass, after you have answered']
      ] },
      { heading: 'Modes', items: [
        ['Combined', 'Zone (or outbounce) and stability together'], ['Zone / Outbounce', 'Practise only the zone or outbounce ruling'],
        ['Stability', 'Practise only the stability ruling']
      ] },
      { heading: 'Sharing', items: [
        ['Share Scenario', 'Copies a link to this exact pass'], ['Package', 'Collect passes, add coaching notes and share a playlist link']
      ] }
    ],
    tips: [
      'An exact result needs the initial zone, the zone change and the stability all to match.',
      'Stepping completely off the landing area is 1.0 in stability. If you started in a better zone, a worse zone was crossed on the way out, so the +0.2 zone change applies too.',
      'If a foot touches a worse zone line, the worse zone counts.',
      'On TRP only the greater fault counts: a hand touch (0.5) or a fall (1.0) replaces the outbounce and movement deductions.',
      'Explanations follow the trainer\'s current rule set. Check them against the latest Code of Points.'
    ]
  },

  position: {
    title: 'Position Analyser',
    purpose: 'Check whether a body shape is Straight, Pike or Tuck using the hip and knee angle limits in the Code of Points (TRA 13.2). Measure a photo or video frame, play with the sample figure, or take the quiz.',
    quick: [
      'Tap Select Photo / Video, or Try Sample Silhouette to start without a file.',
      'For a video, step to the frame you want with the arrow keys or -1f / +1f, then tap Analyze This Frame.',
      'Four joint markers appear: shoulder, hip, knee and ankle. Drag any marker to correct its position.',
      'The panel on the right shows the hip angle, the knee angle and the shape, with the matching rule highlighted.',
      'Tap Quiz to test yourself on random figures. Choose Straight, Pike or Tuck, then tap Next Silhouette.'
    ],
    controls: [
      { heading: 'Photo and video', items: [
        ['Upload', 'Choose a side-on photo or a short video clip'],
        ['Play, -1f, +1f, 0.25x / 0.5x / 1x', 'Move through a video frame by frame, or slow it down'],
        ['Left and right arrow keys', 'Step one frame back or forward (video)'],
        ['Analyze This Frame', 'Place the joint markers on the current frame'],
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
        ['135 Guides', 'Pins the hip and knee and draws the 135 degree limit as dashed lines. Straight and pike must be greater than 135, so a limb exactly on the line is not yet straight or pike'],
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
      'Bent knees do not change a straight or pike shape. They are an execution deduction instead (TRA 20.2.1.2).',
      'Difficulty judges use the least difficult shape in the middle phase of the element: tuck is the least difficult, straight the most (TRA 13.2.4).',
      'Photos and videos are processed on your device and are not uploaded. Automatic joint detection downloads its model the first time you use it (about 30 MB), then works with no signal. If it cannot load, place the markers by hand.'
    ]
  },

  qira: {
    title: 'Qira HD Simulator',
    purpose: 'Practise operating the Eurotramp HD software: START, ROUTINE, REVIEW, adjusting a result and data recovery.',
    quick: [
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
    purpose: 'Watches a live Sporttech competition (trampoline, double mini and tumbling) and flags results that look wrong, such as a missing DD penalty, a skill over the age-group maximum, a missing 8 skill bonus, a missing or mistyped ToF/HD, or an impossible CJP penalty. It checks that every routine score and round total adds up, that a routine 1 DNS is followed by a routine 2 DNS, and that the event is set up in Sporttech like AUS National Clubs 2026. It also highlights unbreakable ties for medals or at the finals cut-off, and checks the finals start list against who qualified (including guests).',
    quick: [
      'Pick the event from the list, search for it, or paste its Sporttech link. The list shows events hosted by Gymnastics Australia or a state body; tick Show events from other countries for anything else.',
      'With Auto refresh on, the page checks Sporttech every 20 seconds and downloads the results only when something has changed. It starts off for events that have finished.',
      'Red flags need checking. Orange ones are worth a look. Info is hidden unless you tick Show info.',
      'Tap a flag\'s competition and round to open that round in Sporttech and cross-check it.',
      'Each flag shows the athlete\'s place. Where a fix changes the score, it shows the new score and place; flags tagged Affects the final or Affects medals would move someone across the cut-off or a medal place and are listed first.',
      'Tap Reviewed once you have dealt with a flag. It stays reviewed on this device.',
      'Open "Competitions and rules" to see how each competition name was read. If a level or gender was missed, its DD check is skipped.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Calendar icon (top)', 'Change event: back to the event list'], ['Open / All / Reviewed', 'Which flags to list'],
        ['Auto refresh', 'Keep checking Sporttech for changes (off for finished events)'], ['Check every', 'How often to ask Sporttech for changes'], ['Circling arrows', 'Check now: download the results straight away'],
        ['Reviewed', 'Mark a flag as dealt with (Undo puts it back)']
      ] }
    ],
    tips: [
      'A flag is a prompt to check, not a ruling. The panel may have a reason the page cannot see.',
      'A flag marked New appeared in the last 5 minutes. "Resolved since opening" lists flags that cleared, for example after a correction.',
      'If a corrected score is still wrong, it comes back as a new flag even if you had marked the old one reviewed.',
      'The link in your address bar includes the event, so you can bookmark it or send it to another official.',
      'Rules follow the Gymnastics Australia Competition Sheets 2025-2028. "Checks this page runs" lists every rule and limit.'
    ]
    },

  alloc: {
    title: 'Judge Allocation',
    purpose: 'Plan which Australian WGYM judges go to the 2027 events, and see straight away where each choice leaves them: their category for the next cycle, their event count, judges with no event in 2025–26, clashes and nominations.',
    quick: [
      'Sign in with the allocation password. Tick Keep me signed in only on your own device.',
      'The first time, paste the text from "Copy for Judgle" on the private Claude page. It brings in the judges, their 2025–26 events and any allocations so far.',
      'To put a judge on an event: tap + Choose on the slot, then tap a judge in the list. Best fits are at the top, pick list first. On a computer you can also drag a judge from the list onto a slot.',
      'Drag a name between slots to move it, or drop it on another name to swap them. Hold Ctrl while dragging to copy.',
      'Tap a judge to see their details. The events light up: outlined slots suit them, striped ones would clash, faded ones are disciplines they have no brevet for.',
      'Suggest fills the empty slots from the pick lists and the judges who most need an event. Undo takes all of them back.',
      'When the nominations spreadsheet arrives, open the gear, then Nominations, and choose the file. Judges allocated without a nomination get a dashed orange outline.',
      'To add a note to an appointment (e.g. "Reserve for Worlds"), tap the note icon beside the name. Notes show under the name and go in the email summary.',
      'Email copies a summary you can paste into an email, with a table of allocations and the checks.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Suggest', 'Fill empty slots'], ['Curved arrows', 'Undo and redo (Ctrl+Z, Ctrl+Shift+Z)'],
        ['People icon (phone)', 'Show the judges list'], ['Email', 'Summary to paste into an email, or download'],
        ['Gear', 'Nominations, pick lists, how each event counts, updating the register, backup and signing out'],
        ['+ judge (on a full slot)', 'Add another judge to that event and discipline'], ['Note icon', 'Add or change a note on that appointment (orange when it has one)'], ['×', 'Remove a judge from a slot']
      ] },
      { heading: 'Judges list', items: [
        ['2 ✓ (plain)', 'Keeps that category from their 2025–26 events'], ['2 ✓ (filled)', 'Keeps it with this allocation'],
        ['2 −1 (orange)', 'Still 1 event short of keeping it'], ['4', 'Category 4: nothing needed to keep it'],
        ['2027 / Cycle', 'Events in 2027, and counted events across 2025–27']
      ] }
    ],
    tips: [
      'Requirements to keep a category: Cat 3 two events in the cycle; Cat 2 three, two of them from Groups 1–3; Cat 1 four, one from Groups 1–2 and another from Groups 1–3. WGYM hasn\'t set the 2025–28 numbers yet, so this uses the current table.',
      'The USA Tour and Trans-Tasman don\'t count towards requirements. Change how any event counts under the gear, Pick lists.',
      'Junior Worlds and WAGC run together, so the same judge on both in one discipline is not a clash.',
      'Every change saves a moment later and shows on your other devices when you switch to them. If two devices change the same thing, you choose which to keep.',
      'Judge details, nominations and allocations are kept behind the password, never in the website\'s public files. Sign out from the gear to clear them from a device.'
    ]
  },

  qualify: {
    title: 'AGC Qualification',
    purpose: 'Reads several Sporttech events and lists which athletes have met the Australian Gymnastics Championships qualifying standards (GA TRP Technical Regulations 2026, Appendix 1) in trampoline, double mini and tumbling, and the division each one would enter.',
    quick: [
      'The list shows events hosted by Gymnastics Australia or a state body (ACT, NSW, QLD, SA, TAS, VIC, WA) from National Clubs (the year before the AGC) to today. Tap each one to add it, or search to narrow the list. Tick Show all events for anything else.',
      'Check the AGC year, then tap Check qualification.',
      'Each athlete shows the division they would enter, every standard they have met, and any flags. Tap an athlete to see every routine used.',
      'Trampoline finals count as well as qualification: a final routine that meets a standard qualifies the athlete. Double mini and tumbling use qualification only.',
      'Green chips are standards met and age eligible, dashed orange ones depend on an unknown age, struck-through ones are met but the wrong age.',
      'Each athlete is one line with a badge per discipline (⚠ means something to check; ⚥ means qualified either way but the gender is not recorded, so confirm it). Tap the line for details, then tap a discipline for its routines and scores. The double arrow (Expand all) opens every card.',
      'By athlete lists everyone alphabetically, with a line per discipline. By club groups athletes under their latest club. By division groups athletes under each division reached (one line per discipline), then To check and Not qualified.',
      'Use the host list to see athletes who competed at events run by one state (or Gymnastics Australia).',
      'If one athlete shows up twice (a typo, or a club change), tap Merge (it lists records that share a name; search or tick Show all athletes for others), tick both, choose the record with the right details and tap Merge.',
      'Use the download icon to get the list as it is filtered (CSV).',
      'Squads and teams (the switch at the top) lists who has hit each band of a national squad or team. Each band\'s heading shows its marks, and ×2 hits beside an athlete\'s scores means two routines met the band. The download icon saves the list as shown (CSV). Choose the squad or team at the top: each discipline then folds, and inside it each band. Men come before women; All / Men / Women narrows it. Teams are grouped by age group, and each shows how many athletes have hit a band up to and including AGC, which is how many WGYM entries go in (most 4 for junior teams). Close lists athletes one part short of their lowest band. Tap a name to open their Athlete Dashboard.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Calendar icon (top)', 'Show or hide the event list'], ['All / TRP / DMT / TUM', 'Which discipline to list'],
        ['Qualified + check / To check / Everyone', 'Which athletes to list'], ['Division list', 'Only athletes entering one division'],
        ['By athlete / By club / By state / By division', 'How the list is grouped. Club, state and division groups start closed: tap a heading to open it. By state: the state from Australian Championships (as a details-only event) when known, otherwise the host of most of an athlete\'s events (not counting Gymnastics Australia\'s); best division first'], ['Club list', 'Athletes who have represented that club'],
        ['Event list', 'Athletes who competed at that event, with what they met there (★)'],
        ['Include those who can\'t qualify', 'Athletes whose competitions can\'t give any AGC division at their age (e.g. Level 4) are hidden; tick to show them'], ['Host list', 'Athletes who competed at events run by that body'],
        ['Merge', 'Join records that belong to the same athlete. Undo with the curved arrow under Merges and not-the-same'],
        ['Scores / Details only', 'On a chosen event: Details only uses it just for year of birth and gender (e.g. last year\'s AGC). Searching finds earlier events; they start as Details only'],
        ['Make these the default for everyone', 'Editors: the chosen events load and are checked for anyone opening the page without a link'],
        ['Editor sign-in', 'Merges and not-the-same are shared with everyone; changing them asks for the editor password. Tick Keep me signed in to stay signed in on this device for 30 days'],
        ['Not the same person', 'On a same or similar name warning: hide it for that pair. Undo with the curved arrow under Merges and not-the-same'],
        ['Double arrow', 'Expand all (or collapse all)'], ['Download icon', 'Download what is listed (CSV)'],
        ['AGC qualification / Squads and teams', 'Switch between the AGC list and the squad and team selection lists. Squads and teams uses the Athlete Dashboard\'s events, so overseas results count'],
        ['Circling arrows (on a saved event)', 'Refresh copy: fetch the results again, e.g. after a late correction'], ['Curved arrow', 'Undo a merge or a not-the-same']
      ] }
    ],
    tips: [
      'This is a guide, not an entry ruling. Check flagged athletes against the official results and entries.',
      'Athletes are matched across events by name and year of birth, or name and club when there is no year of birth. People who share a name are kept apart and flagged.',
      'The link in your address bar includes the chosen events and AGC year, so you can bookmark it or send it on.',
      'Open "How qualification is worked out" for the rules and the full table of standards.'
    ]
  },

  athlete: {
    title: 'Athlete Dashboard',
    purpose: 'One athlete at a glance: levels, best, average and latest scores, DD, time of flight, HD and execution per discipline, and how they have moved over time. Reads the Sporttech events editors have chosen, including overseas events.',
    quick: [
      'Search for an athlete (or pick a club), then tap them.',
      'Choose a discipline and Qualification, Finals or Both.',
      'The top row shows the highest level competed, the ALP level passed and how many routines were completed.',
      'Each tile shows the best result in the last 12 months, with the 12-month average and the latest result underneath. The arrow shows whether the latest is above or below the average. The small line at the bottom of a tile is the same 12 months, one point per competition.',
      'Tap a tile (or tick the boxes above the chart) to show or hide it on the chart. Touch or hover the chart to see every number from that event.',
      'Every result, at the bottom, lists each round with all its routines.',
      'Double mini and tumbling: the third tile shows the CJP landing penalty (landing accuracy; lower is better) beside the best single pass.',
      'Skill by skill, under the chart, shows the average E judge deduction (one judge) on each skill and the landing, for R1, R2 and finals. Tumbling shows 5 skill and 8 skill passes separately.',
      'Selection, under the levels, starts folded: tap it to open. Folded, it shows the best band for each squad and team. Open, it shows each national squad and team the athlete is the right age for: the best band hit with the scores that hit it, and the next band up with a tick or cross for each part (TRP: total, objective score and DD; DMT and tumbling: total and DD). It uses the 2026 Gymnastics Australia selection scores until the 2027 policies are out. For lists of who has hit each band, open Squads and teams on AGC Qualification.'
    ],
    controls: [
      { heading: 'Buttons', items: [
        ['Club list', 'The club view: its athletes in a sortable table (levels, best scores, trends); tick up to 6 to compare'], ['Overseas', 'Also list athletes who have only competed at overseas events'], ['☆ Star', 'Favourite an athlete: starred athletes come first in the list (kept on this device)'],
        ['TRP / DMT / TUM', 'Which discipline'], ['Qualification / Finals / Both', 'Which rounds the numbers come from'],
        ['Tiles and chart ticks', 'Show or hide that number on the chart'],
        ['Combine (chart)', 'On to start with: one line per number through every routine. Untick for a line each for R1, R2 and F'],
        ['Skill by skill ticks', 'R1 / R2 / F (Pass 1 / Pass 2 / F): which routines get a line. Combine: one line for the ticked routines together. CJP penalty: the landing penalty point (double mini, tumbling). 5 skill / 8 skill: tumbling pass length'],
        ['+ Compare', 'Add up to five more athletes: a head-to-head table and a line per athlete on the chart. Tap a name to highlight that athlete'],
        ['Compare bar icons', 'Box arrow: open that athlete on their own. X beside a name: remove them. X at the end: end compare'],
        ['Curved arrow (Same athlete?)', 'Undo a merge'],
        ['Editor sign-in', 'Under Events loaded: editors choose the events everyone sees (the same password as AGC Qualification)']
      ] }
    ],
    tips: [
      'HD deductions are harsher from AUS National Clubs 2026 (September 2026), so HD only counts from then; earlier HD is faded on the chart.',
      'Time of flight, HD and execution only use complete routines, so an interrupted routine does not pull them down.',
      'Skill by skill only uses competitions judged skill by skill on Sporttech. Ones that put the whole deduction in the A column, and results books, are left out. Time of flight and HD are only published as routine totals, so they cannot be shown per skill.',
      'Athletes are matched across events as on AGC Qualification, and merges made there apply here too.',
      'Selection: a band only counts when every part is met in the same routine (or the same round in double mini and tumbling), never by mixing results. Only international divisions in the last 12 months count. The objective score is DD + time of flight + HD. Tumbling scores that also need a double somersault say "Check": results can\'t show it. Hitting a score doesn\'t mean selection: the panel decides.',
      'The small M or F before the club is the gender from the results: the athlete\'s Sporttech record first, then the competition name (e.g. "Level 5 TRP Female"). If events disagree (say one event entered by mistake), most events win. ? means the results don\'t say, or have as many men\'s as women\'s events: the women\'s ALP marks are then used for the next level.',
      'The link in your address bar opens this athlete, so you can bookmark it or send it on.'
    ]
  },

  assess: {
    title: 'Judge Assessment',
    purpose: 'A Gymnastics Australia Education assessment: watch each routine and type your execution deductions, or the DD codes and DD, then submit. Your answers are marked against the judging panel on the server.',
    quick: [
      'Type the course code your course leader gave you, your name and your judge number or email (if you have one), then tap Start. Some courses are only open to judges on the course\'s list: use the number or email your course organiser has for you.',
      'Sections are lettered (Section A, B...) and say the discipline and whether it is execution or DD. Tap a routine, watch the video (as many times as you like), and type your answers in the rows under it.',
      'Execution: one row per skill, deduction in tenths (2 is 0.2, up to 5), then the landing (0, 1, 2, 3, 5 or 10). The next box opens as you type. Your E-Score shows when every box is filled.',
      'DD: for each skill type the DD code (e.g. 42/ or 801<) and its DD (e.g. 0.6), then the routine\'s total DD.',
      'The arrows move between routines (on the last routine, Finish); the list icon at the top goes back to the list, which shows what you have filled in.',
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
    purpose: 'For Gymnastics Australia Education: build exam packs (sections, routines, videos and the panel\'s answers), make a course with its own code, and see the results with CSV downloads.',
    quick: [
      'Sign in with the admin password. Your name goes in the change log. Tick Keep me signed in to stay signed in on this device for 30 days; otherwise you\'re signed out when you close the tab. Start with Exam packs, then make the courses that use them.',
      'Exam packs: tap New exam pack, name it, and add execution or DD sections (TRP, DMT or TUM). A pack can mix them.',
      'Each routine: a name for your own records (judges only see Section A, Routine 1 of 3...), the Google Drive share link of its video (or copy the video from another routine), the skills performed (fewer for an interrupted routine: no landing), then the panel\'s answers.',
      'Execution answers are in tenths with a tolerance either side (blank = the section default). Fast entry fills the boxes as you type the line, e.g. 2 1 3 2 2 1 1 2 3 2 / 1 (- for a blank); changing a box changes the line too.',
      'Routines fold to one line (name, skills, video, answers still blank): tap the line to open or close it. A saved exam pack opens folded.',
      'DD answers: type each DD code and its DD fills in. Judges must match the code, each DD and the total exactly.',
      'Preview as judge shows the routine as a judge sees it, with Check to test your answers. Then Save exam pack.',
      'Courses: New course, name it (e.g. NSW Advanced Silver May 2026), choose the exam pack, dates, pass mark and what judges see after submitting. Save gives the course code; the link icon copies a link with the code in it.',
      'Who can sign in: anyone with the code, or only judges on the course\'s list. Paste the list one judge per line (from a spreadsheet is fine): a name, then a judge number, an email, or both. Judges sign in with either; their name comes from the list.',
      'Running the same exam in another state or month: tap the copy icon on a course, rename it and set its dates. The copy has its own code, no judges, an empty judge list and unreleased results.',
      'Judges see their results only once you tap Release results (or, if ticked, when the course closes), so nobody who finishes early can pass on answers.',
      'Results: open the Results tab and choose the course; results load straight away (circling arrows to refresh). Download Summary gives a CSV with one line per judge; Answers, one line per answer.'
    ],
    controls: [
      { heading: 'Results', items: [
        ['Score', 'Answers within the panel\'s tolerance (execution) or exactly right (DD), out of everything marked. Practice sections don\'t count'],
        ['Too much / little', 'Average difference from the panel on execution boxes, in tenths. + means the judge deducts more than the panel'],
        ['Average off', 'Average distance from the panel, in tenths'], ['Spread', 'How much the difference varies: lower is more consistent'],
        ['Place', 'Among judges who have submitted: highest score first, then the smallest Average off'],
        ['Item analysis', 'How many judges agreed with the panel on each answer. Highlighted rows are worth a second look'],
        ['Not started', 'On the course\'s list of judges but hasn\'t signed in yet'], ['Not on the list', 'Started, then taken off the list: their answers are kept but they can\'t sign in again'],
        ['? beside Results or Item analysis', 'Shows or hides what the columns mean'],
        ['Let them change their answers', 'Re-opens a judge\'s submission']
      ] },
      { heading: 'Course and exam pack icons', items: [
        ['Pencil', 'Edit'], ['Up arrow (exam pack editor)', 'Move the section or routine up'], ['Play (exam pack editor)', 'Check the video plays'], ['Copy icon', 'Copy as a new course (or exam pack)'], ['Link', 'Copy the judges\' link, with the course code in it'],
        ['Chart', 'The course\'s results'], ['Circling arrows', 'New code: the old code stops working at once (answers are kept)'],
        ['X (top right)', 'Delete. Deleting a course deletes every judge\'s answers in it. In the exam pack editor: delete that section or routine. On an open judge\'s results: delete that judge\'s answers'],
        ['Download Summary / Answers', 'Results as a CSV: one line per judge, or one line per answer'],
        ['Release results / Withdraw results', 'Lets judges who have submitted see their results (as the course\'s feedback setting says), or hides them again'],
        ['Copy a course', 'A fresh course with the same exam pack and settings: new name, dates and code, no judges']
      ] }
    ],
    tips: [
      'The panel\'s answers stay on the server. Judges only get the videos and empty boxes (practice sections excepted).',
      'Results are always marked against the panel\'s answers as they are now: correcting an answer re-marks everyone.',
      'Share each Drive video as "Anyone with the link". A judge who copies the link can open it outside the page; that is fine while viewings are unlimited.',
      'Deleting a course deletes every judge\'s answers in it. Download the CSV first.'
    ]
  }
};
