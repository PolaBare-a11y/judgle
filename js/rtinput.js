  /* Handwriting recogniser + trainer are shared: js/judgle-recognizer.js, js/judgle-trainer.js */
  const { Point, PDollarPointSet } = JudgleRecognizer;
  const dollarRecognizer = JudgleRecognizer.shared;
  const ROUTINE_LOGS_STORAGE_KEY = JudgleStorage.KEYS.routineLogs;
  const ROUTINE_DRAFT_KEY = JudgleStorage.KEYS.routineDraft;

  // Presets & WGYM Landing Scale
  const PRESETS = {
    wgym:    [0.0, 0.1, 0.2, 0.3, 0.4, 0.5],
    coarse:  [0.0, 0.1, 0.2, 0.3, 0.5, 0.5],
    synchro: [0.00, 0.05, 0.10, 0.15, 0.20, 0.30],
    flipped: [0.1, 0.0, 0.3, 0.2, 0.5, 0.4]
  };

  const LANDING_PRESET = JudgleRules.LANDING_SCALE;

  const DISCIPLINE_SKILLS = JudgleRules.SKILL_COUNTS;

  let currentDiscipline = 'TRP';

  function getMaxSkills() {
    return DISCIPLINE_SKILLS[currentDiscipline] || 10;
  }

  let currentInterface = 'grid'; // 'grid', 'swipe', 'multitouch', 'recognizer', or 'difficulty' (DD codes by hand: js/rtinput-dd.js)
  function isDD() { return currentInterface === 'difficulty'; }
  // Handwriting / gesture ink: the theme's orange (css/theme.css), so it follows dark / light / mono.
  function inkColour() {
    return getComputedStyle(document.documentElement).getPropertyValue('--wgym-orange').trim() || '#e68a00';
  }
  let currentPresetKey = 'wgym';
  let activeRoutineZones = [...PRESETS.wgym];
  let phase = 'setup';
  let currentSkillIndex = 0;
  let skillDeductions = new Array(10).fill(0);
  let skillThumbnails = new Array(10).fill(null);
  let skillMatchScores = new Array(10).fill(null);
  let landingDeduction = 0;
  let landingThumbnail = null;
  let landingMatchScore = null;
  let skillsPerformed = 10;
  let customTrainedDigits = {};
  let currentRoutineTitle = '';

  let routineLogHistory = [];
  let routineCounter = 1;
  let currentViewingLogIndex = -1;

  // DOM Elements
  const setupScreen          = document.getElementById('setupScreen');
  const gridScreen           = document.getElementById('gridScreen');
  const swipeScreen          = document.getElementById('swipeScreen');
  const multiTouchScreen     = document.getElementById('multiTouchScreen');
  const recognizerScreen     = document.getElementById('recognizerScreen');
  const ddScreen             = document.getElementById('ddScreen');
  const reviewScreen         = document.getElementById('reviewScreen');
  const phaseBadge           = document.getElementById('phaseBadge');
  const skillCounter         = document.getElementById('skillCounter');
  const btnFinishRoutine     = document.getElementById('btnFinishRoutine');
  const btnUndo              = document.getElementById('btnUndo');
  const btnHeaderLog         = document.getElementById('btnHeaderLog');
  const logModal             = document.getElementById('logModal');
  const logListContainer     = document.getElementById('logListContainer');
  const headerLogCountBadge  = document.getElementById('headerLogCountBadge');
  const reviewLogCountBadge  = document.getElementById('reviewLogCountBadge');
  const btnResetPatterns     = document.getElementById('btnResetPatterns');
  const routineTitleInput    = document.getElementById('routineTitleInput');
  const titleEditBadge       = document.getElementById('titleEditBadge');
  const btnClearTitle        = document.getElementById('btnClearTitle');
  const recentTitleChips     = document.getElementById('recentTitleChips');

  const canvas               = document.getElementById('gestureCanvas');
  const ctx                  = canvas ? canvas.getContext('2d') : null;

  const mtCanvas             = document.getElementById('multiTouchCanvas');
  const mtCtx                = mtCanvas ? mtCanvas.getContext('2d') : null;

  const recCanvas            = document.getElementById('recognizerCanvas');
  const recCtx               = recCanvas ? recCanvas.getContext('2d') : null;

  /* ==========================================================================
     SCREEN WAKE LOCK MANAGEMENT (KEEPS DISPLAY AWAKE DURING JUDGING)
     ========================================================================== */
  let wakeLockSentinel = null;

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      if (wakeLockSentinel) return;
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    } catch (err) {
      // Silently ignore if low-battery mode or platform blocks wake lock
    }
  }

  async function releaseWakeLock() {
    if (!wakeLockSentinel) return;
    try {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
    } catch (err) {
      wakeLockSentinel = null;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (phase === 'routine' || phase === 'landing')) {
      requestWakeLock();
    }
  });

  /* ==========================================================================
     LOCAL STORAGE PERSISTENCE FOR CUSTOM PATTERNS & ROUTINE LOGS
     ========================================================================== */
  function loadLogsFromStorage() {
    try {
      const raw = localStorage.getItem(ROUTINE_LOGS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        routineLogHistory = parsed;
        routineCounter = routineLogHistory.length > 0
          ? (Math.max(...routineLogHistory.map(r => r.routineNum || 0)) + 1)
          : 1;
        updateLogBadges();
      }
    } catch (e) {
      console.warn('Unable to load routine logs from localStorage:', e);
    }
  }

  function persistLogsToStorage() {
    try {
      localStorage.setItem(ROUTINE_LOGS_STORAGE_KEY, JSON.stringify(routineLogHistory));
      return true;
    } catch (e) {
      try {
        const trimmedLogs = routineLogHistory.map((entry, idx) => {
          if (idx < routineLogHistory.length - 10) {
            return {
              ...entry,
              skillThumbnails: [],
              landingThumbnail: null
            };
          }
          return entry;
        });
        localStorage.setItem(ROUTINE_LOGS_STORAGE_KEY, JSON.stringify(trimmedLogs));
        return true;
      } catch (innerErr) {
        console.warn('Unable to save routine logs to localStorage:', innerErr);
        showNotice('Not saved: this device\'s storage is full. Export the log before you close this page.', 'Export', exportLogCSV, 12000);
        return false;
      }
    }
  }

  /* ==========================================================================
     UNFINISHED ROUTINE (DRAFT)
     Saved after every entry, so a reload, a phone call or the back button doesn't lose it. Setup offers it again.
     Cleared once the routine is in the log, or is discarded or reset.
     ========================================================================== */
  let draftIsCurrent = false;   // the stored draft is the routine on screen (not an older one still offered on Setup)

  function saveDraft() {
    if (phase === 'setup' || currentViewingLogIndex >= 0) return;
    if (isDD()) {
      if (phase === 'routine' && !RtDD.count()) { if (draftIsCurrent) clearDraft(); return; }
      draftIsCurrent = true;
      JudgleStorage.setJSON(ROUTINE_DRAFT_KEY, RtDD.draft());
      return;
    }
    if (phase === 'routine' && currentSkillIndex === 0) { if (draftIsCurrent) clearDraft(); return; }
    const draft = {
      phase, discipline: currentDiscipline, input: currentInterface, preset: currentPresetKey,
      skillIndex: currentSkillIndex, skillsPerformed, skillDeductions, landingDeduction,
      title: currentRoutineTitle, skillMatchScores, landingMatchScore, skillThumbnails, landingThumbnail
    };
    draftIsCurrent = true;
    // Low on storage: keep the scores and leave out the handwriting pictures.
    if (!JudgleStorage.setJSON(ROUTINE_DRAFT_KEY, draft)) {
      JudgleStorage.setJSON(ROUTINE_DRAFT_KEY, { ...draft, skillThumbnails: [], landingThumbnail: null });
    }
  }

  function clearDraft() { JudgleStorage.remove(ROUTINE_DRAFT_KEY); draftIsCurrent = false; }

  function readDraft() {
    const d = JudgleStorage.getJSON(ROUTINE_DRAFT_KEY, null);
    if (d && d.kind === 'dd') return window.RtDD && RtDD.goodDraft(d) ? d : null;
    if (!d || !DISCIPLINE_SKILLS[d.discipline] || !PRESETS[d.preset] || !Array.isArray(d.skillDeductions)) return null;
    if (['routine', 'landing', 'review'].indexOf(d.phase) < 0 || ['grid', 'swipe', 'multitouch', 'recognizer'].indexOf(d.input) < 0) return null;
    return d;
  }

  function renderResumeCard() {
    const card = document.getElementById('resumeCard');
    if (!card) return;
    const d = readDraft();
    card.classList.toggle('hidden', !d);
    if (!d) return;
    const max = DISCIPLINE_SKILLS[d.discipline];
    document.getElementById('resumeInfo').textContent = `${d.discipline}${d.kind === 'dd' ? ' difficulty' : ''}, ` +
      (d.phase === 'review' ? 'ready to review' : `${d.skillIndex} of ${max} skills entered`);
  }

  function resumeDraft() {
    const d = readDraft();
    if (!d) { renderResumeCard(); return; }
    selectDiscipline(d.discipline, document.getElementById({ TRP: 'discTrpCard', DMT: 'discDmtCard', TUM: 'discTumCard' }[d.discipline]));
    if (d.kind === 'dd') { resumeDD(d); return; }
    selectPreset(d.preset, document.getElementById(d.preset === 'flipped' ? 'presetFlippedCard' : 'presetWgymCard'));
    startRoutine(d.input);
    const max = getMaxSkills();
    const num = v => Number(v) || 0;
    const fill = (list, make) => Array.from({ length: max }, (_, i) => make(Array.isArray(list) ? list[i] : null));
    skillDeductions = fill(d.skillDeductions, num);
    skillThumbnails = fill(d.skillThumbnails, safeThumb);
    skillMatchScores = fill(d.skillMatchScores, v => typeof v === 'number' ? v : null);
    landingDeduction = num(d.landingDeduction);
    landingThumbnail = safeThumb(d.landingThumbnail);
    landingMatchScore = typeof d.landingMatchScore === 'number' ? d.landingMatchScore : null;
    skillsPerformed = Math.min(max, Math.max(0, num(d.skillsPerformed)));
    currentSkillIndex = Math.min(max, Math.max(0, num(d.skillIndex)));

    if (d.phase === 'review') {
      enterReviewPhase();
      currentRoutineTitle = String(d.title || '');
      renderReviewSummary();
      saveDraft();
      return;
    }
    if (currentSkillIndex >= max) {
      phase = 'landing';
      phaseBadge.textContent = 'Landing';
      phaseBadge.className = 'phase-badge badge-landing';
      if (currentInterface === 'grid') renderGrid(LANDING_PRESET);
    }
    const last = skillDeductions[currentSkillIndex - 1] || 0;
    if (currentInterface === 'swipe') updateSwipeDisplay(last, 'Routine resumed');
    else if (currentInterface === 'multitouch') updateMultiTouchDisplay(last, 'Routine resumed');
    else if (currentInterface === 'recognizer') updateRecognizerDisplay(last, 'Routine resumed');
    updateCounter();
    saveDraft();
  }

  function resumeDD(d) {
    ddRole('difficulty');
    startRoutine('difficulty');
    RtDD.resume(d);
    currentSkillIndex = Math.min(getMaxSkills(), d.entries.length);
    if (d.phase === 'review') { enterReviewPhase(); currentRoutineTitle = String(d.title || ''); renderReviewSummary(); }
    updateCounter();
    saveDraft();
  }

  function safeThumb(v) { return typeof v === 'string' && v.indexOf('data:image/png') === 0 ? v : null; }

  function discardDraft() {
    clearDraft();
    renderResumeCard();
  }

  /* ==========================================================================
     CANVAS BOUNDING BOX CROPPING UTILITY
     ========================================================================== */
  function createCroppedThumbnail(sourceCanvas, minX, minY, maxX, maxY, padding = 20) {
    if (!sourceCanvas || !isFinite(minX) || !isFinite(maxX) || !isFinite(minY) || !isFinite(maxY)) {
      return sourceCanvas ? sourceCanvas.toDataURL('image/png') : null;
    }

    const width = sourceCanvas.width;
    const height = sourceCanvas.height;

    let x1 = Math.max(0, Math.floor(minX - padding));
    let y1 = Math.max(0, Math.floor(minY - padding));
    let x2 = Math.min(width, Math.ceil(maxX + padding));
    let y2 = Math.min(height, Math.ceil(maxY + padding));

    let cropWidth = x2 - x1;
    let cropHeight = y2 - y1;

    if (cropWidth <= 5 || cropHeight <= 5) {
      return sourceCanvas.toDataURL('image/png');
    }

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = cropWidth;
    cropCanvas.height = cropHeight;
    const cropCtx = cropCanvas.getContext('2d');

    cropCtx.drawImage(sourceCanvas, x1, y1, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
    return cropCanvas.toDataURL('image/png');
  }

  /* ==========================================================================
     AUDIO & HAPTIC FEEDBACK WITH PITCH STEPPING
     ========================================================================== */
  /* Audio + haptic feedback is shared: js/judgle-utils.js */
  function triggerFeedback(type = 'tap') {
    if (isDD() && phase !== 'setup') return;   // difficulty: no sounds, only its own buzz
    JudgleFeedback.trigger(type, { step: currentSkillIndex, steps: getMaxSkills() });
  }

  function showUndoToast(msg) {
    const existing = document.querySelector('.undo-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'undo-toast';
    toast.textContent = `↩️ ${msg}`;
    document.querySelector('.app-wrapper').appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, 1250);
  }

  /* A message with one button (e.g. Undo after deleting a log entry). Stays until tapped or the time is up. */
  function showNotice(msg, actionLabel, action, ms = 7000) {
    document.querySelectorAll('.rt-notice').forEach(n => n.remove());
    const box = document.createElement('div');
    box.className = 'rt-notice';
    box.setAttribute('role', 'status');
    const text = document.createElement('span');
    text.textContent = msg;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => { box.remove(); action(); });
    box.append(text, btn);
    document.querySelector('.app-wrapper').appendChild(box);
    setTimeout(() => box.remove(), ms);
  }

  /* ==========================================================================
     QUICK UNDO MECHANISM (Undo button in the header, all methods)
     ========================================================================== */
  let lastTwoFingerTapTime = 0;

  document.addEventListener('touchstart', (e) => {
    if (phase !== 'routine' && phase !== 'landing') return;
    // Two-finger double-tap works in Swipe and Number Recognition only: Multi-Touch scores two fingers as 0.2, and a Grid
    // tap scores as soon as it lands. The Undo button works everywhere.
    if (currentInterface === 'multitouch' || currentInterface === 'grid' || isDD()) return;

    if (e.touches.length === 2) {
      if (currentInterface === 'swipe') cancelSwipe();   // two fingers are never a deduction
      const now = Date.now();
      if (now - lastTwoFingerTapTime < 450) {
        e.preventDefault();
        performUndo();
        lastTwoFingerTapTime = 0;
      } else {
        lastTwoFingerTapTime = now;
      }
    }
  }, { passive: false });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (phase === 'routine' || phase === 'landing') {
        e.preventDefault();
        performUndo();
      }
    }
  });

  function performUndo() {
    if (isDD()) { RtDD.undo(); return; }
    clearPendingRecognizerState();
    const maxSkills = getMaxSkills();

    if (phase === 'landing') {
      phase = 'routine';
      currentSkillIndex = maxSkills - 1;
      landingDeduction = 0;
      landingThumbnail = null;
      landingMatchScore = null;

      skillDeductions[maxSkills - 1] = 0;
      skillThumbnails[maxSkills - 1] = null;
      skillMatchScores[maxSkills - 1] = null;

      phaseBadge.textContent = 'Routine';
      phaseBadge.className = 'phase-badge badge-routine';

      if (currentInterface === 'grid') {
        renderGrid(activeRoutineZones);
      } else if (currentInterface === 'swipe') {
        updateSwipeDisplay(0.0, `Undone: Reverted to Skill ${maxSkills}`);
      } else if (currentInterface === 'multitouch') {
        updateMultiTouchDisplay(0.0, `Undone: Reverted to Skill ${maxSkills}`);
      } else if (currentInterface === 'recognizer') {
        updateRecognizerDisplay(0.0, `Undone: Reverted to Skill ${maxSkills}`);
      }

      updateCounter();
      saveDraft();
      triggerFeedback('transition');
      showUndoToast(`Undone Skill ${maxSkills}`);
      return;
    }

    if (phase === 'routine') {
      if (currentSkillIndex > 0) {
        currentSkillIndex--;
        const undoneSkillNum = currentSkillIndex + 1;
        skillDeductions[currentSkillIndex] = 0;
        skillThumbnails[currentSkillIndex] = null;
        skillMatchScores[currentSkillIndex] = null;

        if (currentInterface === 'swipe') {
          updateSwipeDisplay(0.0, `Undone Skill ${undoneSkillNum}`);
        } else if (currentInterface === 'multitouch') {
          updateMultiTouchDisplay(0.0, `Undone Skill ${undoneSkillNum}`);
        } else if (currentInterface === 'recognizer') {
          updateRecognizerDisplay(0.0, `Undone Skill ${undoneSkillNum}`);
        }

        updateCounter();
        saveDraft();
        triggerFeedback('transition');
        showUndoToast(`Undone Skill ${undoneSkillNum}`);
      } else {
        showUndoToast('Already at Skill 1');
      }
    }
  }

  function selectDiscipline(discKey, el) {
    currentDiscipline = discKey;
    document.getElementById('discTrpCard').classList.remove('selected');
    document.getElementById('discDmtCard').classList.remove('selected');
    document.getElementById('discTumCard').classList.remove('selected');
    el.classList.add('selected');
    RtDD.setup();
  }

  function selectPreset(key, el) {
    currentPresetKey = key;
    activeRoutineZones = [...PRESETS[key]];
    document.getElementById('presetWgymCard').classList.remove('selected');
    document.getElementById('presetFlippedCard').classList.remove('selected');
    el.classList.add('selected');
  }

  function renderGrid(values) {
    for (let i = 0; i < 6; i++) {
      const btn = document.getElementById(`zone${i}`);
      const val = values[i];
      btn.querySelector('.val').textContent = typeof val === 'number' ? val.toFixed(1) : val;
    }
  }

  function updateSwipeDisplay(recordedVal = 0, lastActionName = '') {
    const feedbackLabel = document.getElementById('swipeFeedbackLabel');
    const feedbackVal   = document.getElementById('swipeFeedbackVal');
    const lastActionEl  = document.getElementById('swipeLastAction');
    const maxSkills     = getMaxSkills();

    if (phase === 'routine') {
      feedbackLabel.textContent = `Skill ${currentSkillIndex + 1} / ${maxSkills}`;
      feedbackVal.textContent = typeof recordedVal === 'number' ? `-${recordedVal.toFixed(1)}` : recordedVal;
    } else if (phase === 'landing') {
      feedbackLabel.textContent = `Landing Deduction`;
      feedbackVal.textContent = typeof recordedVal === 'number' ? `-${recordedVal.toFixed(1)}` : recordedVal;
    }

    if (lastActionName) {
      lastActionEl.textContent = lastActionName;
    }
  }

  function updateMultiTouchDisplay(recordedVal = 0, lastActionName = '') {
    const feedbackLabel = document.getElementById('mtFeedbackLabel');
    const feedbackVal   = document.getElementById('mtFeedbackVal');
    const lastActionEl  = document.getElementById('mtLastAction');
    const maxSkills     = getMaxSkills();

    if (phase === 'routine') {
      feedbackLabel.textContent = `Skill ${currentSkillIndex + 1} / ${maxSkills}`;
      feedbackVal.textContent = typeof recordedVal === 'number' ? `-${recordedVal.toFixed(1)}` : recordedVal;
    } else if (phase === 'landing') {
      feedbackLabel.textContent = `Landing Deduction`;
      feedbackVal.textContent = typeof recordedVal === 'number' ? `-${recordedVal.toFixed(1)}` : recordedVal;
    }

    if (lastActionName) {
      lastActionEl.textContent = lastActionName;
    }
  }

  function updateRecognizerDisplay(recordedVal = 0, lastActionName = '') {
    syncQuickButtons();
    const feedbackLabel = document.getElementById('recFeedbackLabel');
    const feedbackVal   = document.getElementById('recFeedbackVal');
    const lastActionEl  = document.getElementById('recLastAction');
    const maxSkills     = getMaxSkills();

    if (phase === 'routine') {
      feedbackLabel.textContent = `Skill ${currentSkillIndex + 1} / ${maxSkills}`;
      feedbackVal.textContent = typeof recordedVal === 'number' ? `-${recordedVal.toFixed(1)}` : recordedVal;
    } else if (phase === 'landing') {
      feedbackLabel.textContent = `Landing Deduction`;
      feedbackVal.textContent = typeof recordedVal === 'number' ? `-${recordedVal.toFixed(1)}` : recordedVal;
    }

    if (lastActionName) {
      lastActionEl.textContent = lastActionName;
    }
  }

  function clearPendingRecognizerState() {
    if (recognizerTimer) {
      clearTimeout(recognizerTimer);
      recognizerTimer = null;
    }
    accumulatedRecPoints = [];
    currentStrokeId = 0;
    if (recCtx && recCanvas) {
      recCtx.clearRect(0, 0, recCanvas.width, recCanvas.height);
    }
  }

  function getNextRoutineNumber() {
    return routineLogHistory.length > 0
      ? (Math.max(...routineLogHistory.map(r => r.routineNum)) + 1)
      : 1;
  }

  function startRoutine(mode) {
    document.querySelectorAll('.rt-notice').forEach(n => n.remove());
    if (mode) {
      currentInterface = mode;
    }
    const maxSkills = getMaxSkills();
    phase = 'routine';
    currentSkillIndex = 0;
    currentViewingLogIndex = -1;
    currentRoutineTitle = '';
    skillDeductions = new Array(maxSkills).fill(0);
    skillThumbnails = new Array(maxSkills).fill(null);
    skillMatchScores = new Array(maxSkills).fill(null);
    landingDeduction = 0;
    landingThumbnail = null;
    landingMatchScore = null;
    skillsPerformed = maxSkills;

    clearPendingRecognizerState();

    setupScreen.classList.add('hidden');
    reviewScreen.classList.add('hidden');
    gridScreen.classList.add('hidden');
    swipeScreen.classList.add('hidden');
    multiTouchScreen.classList.add('hidden');
    recognizerScreen.classList.add('hidden');
    ddScreen.classList.add('hidden');

    draftIsCurrent = false;   // an older unfinished routine stays until this one has an entry
    document.documentElement.setAttribute('data-rt-input', currentInterface);
    if (btnUndo) btnUndo.classList.remove('hidden');
    if (btnFinishRoutine) btnFinishRoutine.classList.remove('hidden');
    if (btnHeaderLog) btnHeaderLog.classList.add('hidden');
    if (skillCounter) skillCounter.classList.remove('hidden');

    if (currentInterface === 'grid') {
      gridScreen.classList.remove('hidden');
      renderGrid(activeRoutineZones);
    } else if (currentInterface === 'swipe') {
      swipeScreen.classList.remove('hidden');
      updateSwipeDisplay(0.0, 'Ready for gesture input');
      setTimeout(initCanvasSize, 50);
    } else if (currentInterface === 'multitouch') {
      multiTouchScreen.classList.remove('hidden');
      updateMultiTouchDisplay(0.0, 'Tap with 1 to 5 fingers or long swipe for 0.0');
      setTimeout(initMtCanvasSize, 50);
    } else if (currentInterface === 'recognizer') {
      recognizerScreen.classList.remove('hidden');
      updateRecognizerDisplay(0.0, 'Draw digit on canvas');
      setTimeout(initRecCanvasSize, 50);
    } else if (isDD()) {
      ddScreen.classList.remove('hidden');
      RtDD.begin();
    }

    phaseBadge.textContent = 'Routine';
    phaseBadge.className = 'phase-badge badge-routine';
    updateCounter();

    requestWakeLock();
    triggerFeedback('transition');
  }

  function finishRoutineEarly() {
    if (isDD()) RtDD.flush();
    if (phase === 'routine' && currentSkillIndex === 0) {
      showNotice('No skills entered yet.', 'Back to Setup', resetToSetup, 5000);
      return;
    }
    triggerFeedback('tap');
    clearPendingRecognizerState();

    if (phase === 'routine') {
      skillsPerformed = currentSkillIndex;
    }

    enterReviewPhase();
  }

  function enterReviewPhase() {
    phase = 'review';
    if (isDD()) RtDD.review();
    releaseWakeLock();

    gridScreen.classList.add('hidden');
    swipeScreen.classList.add('hidden');
    multiTouchScreen.classList.add('hidden');
    recognizerScreen.classList.add('hidden');
    ddScreen.classList.add('hidden');
    reviewScreen.classList.remove('hidden');

    if (btnUndo) btnUndo.classList.add('hidden');
    if (btnFinishRoutine) btnFinishRoutine.classList.add('hidden');
    if (btnHeaderLog) btnHeaderLog.classList.remove('hidden');

    phaseBadge.textContent = 'Review';
    phaseBadge.className = 'phase-badge badge-review';
    updateCounter();

    currentViewingLogIndex = -1;
    currentRoutineTitle = '';

    renderReviewSummary();
    saveDraft();
    triggerFeedback('complete');
  }

  function confirmAndNextRoutine() {
    saveCurrentReviewToLog();
    routineCounter = routineLogHistory.length + 1;
    startRoutine();
  }

  function updateCounter() {
    const maxSkills = getMaxSkills();
    if (phase === 'routine') {
      skillCounter.textContent = `Skill ${Math.min(currentSkillIndex + 1, maxSkills)} / ${maxSkills}`;
    } else if (phase === 'landing') {
      skillCounter.textContent = 'Landing';
    } else if (phase === 'review') {
      skillCounter.textContent = `Complete`;
    }
  }

  const zoneButtons = document.querySelectorAll('.zone-btn');
  zoneButtons.forEach((btn, index) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('active-touch');
      handleZoneInput(index);
    });

    btn.addEventListener('pointerup', () => btn.classList.remove('active-touch'));
    btn.addEventListener('pointerleave', () => btn.classList.remove('active-touch'));
  });

  function handleZoneInput(zoneIndex, actionLabel = '', thumbnailData = null, matchScore = null) {
    const activeSet = (phase === 'landing') ? LANDING_PRESET : activeRoutineZones;
    const val = activeSet[zoneIndex];
    const maxSkills = getMaxSkills();

    if (phase === 'routine') {
      triggerFeedback('tap');

      skillDeductions[currentSkillIndex] = val;
      if (thumbnailData) skillThumbnails[currentSkillIndex] = thumbnailData;
      if (matchScore !== null && matchScore !== undefined) skillMatchScores[currentSkillIndex] = matchScore;

      currentSkillIndex++;

      if (currentSkillIndex >= maxSkills) {
        phase = 'landing';
        if (currentInterface === 'grid') {
          renderGrid(LANDING_PRESET);
        } else if (currentInterface === 'swipe') {
          updateSwipeDisplay(val, actionLabel ? `${actionLabel} (Skill ${maxSkills})` : '');
        } else if (currentInterface === 'multitouch') {
          updateMultiTouchDisplay(val, actionLabel ? `${actionLabel} (Skill ${maxSkills})` : '');
        } else if (currentInterface === 'recognizer') {
          updateRecognizerDisplay(val, actionLabel ? `${actionLabel} (Skill ${maxSkills})` : '');
        }
        phaseBadge.textContent = 'Landing';
        phaseBadge.className = 'phase-badge badge-landing';
        triggerFeedback('landing');
      } else {
        if (currentInterface === 'swipe') {
          updateSwipeDisplay(val, actionLabel ? `${actionLabel} (Skill ${currentSkillIndex})` : '');
        } else if (currentInterface === 'multitouch') {
          updateMultiTouchDisplay(val, actionLabel ? `${actionLabel} (Skill ${currentSkillIndex})` : '');
        } else if (currentInterface === 'recognizer') {
          updateRecognizerDisplay(val, actionLabel ? `${actionLabel} (Skill ${currentSkillIndex})` : '');
        }
      }
      updateCounter();
      saveDraft();

    } else if (phase === 'landing') {
      landingDeduction = val;
      if (thumbnailData) landingThumbnail = thumbnailData;
      if (matchScore !== null && matchScore !== undefined) landingMatchScore = matchScore;

      enterReviewPhase();
    }
  }

  /* ==========================================================================
     SWIPE GESTURE RECOGNITION ENGINE
     ========================================================================== */
  let pointerPoints = [];
  let isPointerDown = false;

  function initCanvasSize() {
    if (!canvas || !swipeScreen) return;
    canvas.width = swipeScreen.offsetWidth || window.innerWidth;
    canvas.height = swipeScreen.offsetHeight || window.innerHeight;
  }

  window.addEventListener('resize', () => {
    initCanvasSize();
    initMtCanvasSize();
    initRecCanvasSize();
    initTrainerCanvas();
  });

  if (swipeScreen) {
    swipeScreen.addEventListener('pointerdown', (e) => {
      if (phase !== 'routine' && phase !== 'landing') return;
      e.preventDefault();
      try { swipeScreen.setPointerCapture(e.pointerId); } catch(err) {}
      isPointerDown = true;
      pointerPoints = [{ x: e.clientX, y: e.clientY, t: Date.now() }];
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.beginPath();
        ctx.moveTo(e.clientX, e.clientY);
        ctx.strokeStyle = inkColour();
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
    });

    swipeScreen.addEventListener('pointermove', (e) => {
      if (!isPointerDown) return;
      e.preventDefault();
      pointerPoints.push({ x: e.clientX, y: e.clientY, t: Date.now() });
      if (ctx) {
        ctx.lineTo(e.clientX, e.clientY);
        ctx.stroke();
      }
    });

    swipeScreen.addEventListener('pointerup', (e) => {
      if (!isPointerDown) return;
      e.preventDefault();
      isPointerDown = false;
      try { swipeScreen.releasePointerCapture(e.pointerId); } catch(err) {}

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      let pathLen = 0;

      pointerPoints.forEach((p, idx) => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
        if (idx > 0) {
          const dx = p.x - pointerPoints[idx - 1].x;
          const dy = p.y - pointerPoints[idx - 1].y;
          pathLen += Math.sqrt(dx * dx + dy * dy);
        }
      });

      // Decorate thumbnail stroke with origin dot + directional arrowhead at release end
      if (ctx && pointerPoints.length > 0) {
        const startPt = pointerPoints[0];
        const endPt = pointerPoints[pointerPoints.length - 1];

        ctx.fillStyle = inkColour();
        ctx.strokeStyle = inkColour();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (pathLen < 30) {
          ctx.beginPath();
          ctx.arc(startPt.x, startPt.y, 10, 0, Math.PI * 2);
          ctx.fill();
          minX = Math.min(minX, startPt.x - 10);
          maxX = Math.max(maxX, startPt.x + 10);
          minY = Math.min(minY, startPt.y - 10);
          maxY = Math.max(maxY, startPt.y + 10);
        } else {
          ctx.beginPath();
          ctx.arc(startPt.x, startPt.y, 6, 0, Math.PI * 2);
          ctx.fill();

          let refPt = pointerPoints[0];
          for (let i = pointerPoints.length - 2; i >= 0; i--) {
            const dx = endPt.x - pointerPoints[i].x;
            const dy = endPt.y - pointerPoints[i].y;
            if (Math.sqrt(dx * dx + dy * dy) >= 12) {
              refPt = pointerPoints[i];
              break;
            }
          }

          const angle = Math.atan2(endPt.y - refPt.y, endPt.x - refPt.x);
          const headLen = 20;
          const wingAngle = Math.PI / 5.5;

          const leftX = endPt.x - headLen * Math.cos(angle - wingAngle);
          const leftY = endPt.y - headLen * Math.sin(angle - wingAngle);
          const rightX = endPt.x - headLen * Math.cos(angle + wingAngle);
          const rightY = endPt.y - headLen * Math.sin(angle + wingAngle);

          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(leftX, leftY);
          ctx.lineTo(endPt.x, endPt.y);
          ctx.lineTo(rightX, rightY);
          ctx.stroke();

          minX = Math.min(minX, leftX, rightX);
          maxX = Math.max(maxX, leftX, rightX);
          minY = Math.min(minY, leftY, rightY);
          maxY = Math.max(maxY, leftY, rightY);
        }
      }

      const thumbData = createCroppedThumbnail(canvas, minX, minY, maxX, maxY, 20);

      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      processGesturePoints(pointerPoints, thumbData);
    });

    swipeScreen.addEventListener('pointercancel', cancelSwipe);
  }

  function cancelSwipe() {
    isPointerDown = false;
    pointerPoints = [];
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  /* Every input method resolves to a deduction value (rules in js/judgle-rules.js), then to a slot on the active scale */
  function handleDeductionValue(val, actionLabel = '', thumbnailData = null, matchScore = null) {
    const set = (phase === 'landing') ? LANDING_PRESET : activeRoutineZones;
    let idx = set.findIndex(v => Math.abs(v - val) < 0.001);
    if (idx === -1) {
      idx = set.reduce((best, v, i) => Math.abs(v - val) < Math.abs(set[best] - val) ? i : best, 0);
    }
    handleZoneInput(idx, actionLabel, thumbnailData, matchScore);
  }

  function processGesturePoints(points, thumbData = null) {
    const dir = JudgleGestures.classifySwipe(points);
    if (!dir) return;
    const val = JudgleRules.swipeValue(dir, phase === 'landing');
    handleDeductionValue(val, `${JudgleRules.SWIPE_LABELS[dir]} (-${val.toFixed(1)})`, thumbData);
  }

  /* ==========================================================================
     MULTI-TOUCH RECOGNITION ENGINE (LONGER SWIPE=0.0, 1 FINGER=.1, 2 FINGERS=.2, etc.)
     ========================================================================== */
  let mtMaxFingers = 0;
  let mtIsSwiped = false;
  let mtStartTouchesMap = {};
  let mtTouchPoints = [];
  let mtActive = false;

  const MULTITOUCH_SWIPE_THRESHOLD_PX = 85;

  function initMtCanvasSize() {
    if (!mtCanvas || !multiTouchScreen) return;
    mtCanvas.width = multiTouchScreen.offsetWidth || window.innerWidth;
    mtCanvas.height = multiTouchScreen.offsetHeight || window.innerHeight;
  }

  if (multiTouchScreen) {
    multiTouchScreen.addEventListener('touchstart', (e) => {
      if (phase !== 'routine' && phase !== 'landing') return;
      e.preventDefault();

      const rect = mtCanvas.getBoundingClientRect();

      if (!mtActive) {
        mtActive = true;
        mtMaxFingers = e.touches.length;
        mtIsSwiped = false;
        mtStartTouchesMap = {};
        mtTouchPoints = [];
        Array.from(e.touches).forEach(t => {
          mtStartTouchesMap[t.identifier] = { x: t.clientX, y: t.clientY };
          mtTouchPoints.push({ x: t.clientX - rect.left, y: t.clientY - rect.top });
        });
        if (mtCtx) mtCtx.clearRect(0, 0, mtCanvas.width, mtCanvas.height);
      } else {
        mtMaxFingers = Math.max(mtMaxFingers, e.touches.length);
        Array.from(e.touches).forEach(t => {
          if (!mtStartTouchesMap[t.identifier]) {
            mtStartTouchesMap[t.identifier] = { x: t.clientX, y: t.clientY };
          }
          mtTouchPoints.push({ x: t.clientX - rect.left, y: t.clientY - rect.top });
        });
      }

      if (mtCtx) {
        mtCtx.fillStyle = inkColour();
        Array.from(e.touches).forEach(t => {
          mtCtx.beginPath();
          mtCtx.arc(t.clientX - rect.left, t.clientY - rect.top, 24, 0, 2 * Math.PI);
          mtCtx.fill();
        });
      }
    }, { passive: false });

    multiTouchScreen.addEventListener('touchmove', (e) => {
      if (!mtActive) return;
      e.preventDefault();

      const rect = mtCanvas.getBoundingClientRect();
      Array.from(e.touches).forEach(t => {
        mtTouchPoints.push({ x: t.clientX - rect.left, y: t.clientY - rect.top });
        const start = mtStartTouchesMap[t.identifier];
        if (start) {
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.sqrt(dx * dx + dy * dy) > MULTITOUCH_SWIPE_THRESHOLD_PX) {
            mtIsSwiped = true;
          }
        }
      });
    }, { passive: false });

    multiTouchScreen.addEventListener('touchend', (e) => {
      if (!mtActive) return;
      e.preventDefault();

      if (e.touches.length === 0) {
        mtActive = false;

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        mtTouchPoints.forEach(p => {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        });

        const thumbData = createCroppedThumbnail(mtCanvas, minX, minY, maxX, maxY, 30);
        if (mtCtx) mtCtx.clearRect(0, 0, mtCanvas.width, mtCanvas.height);

        processMultiTouchInput(mtIsSwiped, mtMaxFingers, thumbData);
      }
    }, { passive: false });

    multiTouchScreen.addEventListener('touchcancel', () => {
      mtActive = false;
      if (mtCtx) mtCtx.clearRect(0, 0, mtCanvas.width, mtCanvas.height);
    });
  }

  function processMultiTouchInput(isSwiped, fingerCount, thumbData) {
    const val = JudgleRules.multitouchValue(fingerCount, isSwiped, phase === 'landing');
    const label = isSwiped
      ? 'Long Swipe (-0.0)'
      : `${Math.min(5, Math.max(1, fingerCount))} Finger Tap (-${val.toFixed(1)})`;
    handleDeductionValue(val, label, thumbData);
  }

  /* ==========================================================================
     NUMBER RECOGNITION INTERFACE ($P POINT SPACE ENGINE)
     ========================================================================== */
  let accumulatedRecPoints = [];
  let currentStrokeId = 0;
  let isRecPointerDown = false;
  let recognizerTimer = null;

  function initRecCanvasSize() {
    if (!recCanvas || !recognizerScreen) return;
    recCanvas.width = recognizerScreen.offsetWidth || window.innerWidth;
    recCanvas.height = recognizerScreen.offsetHeight || window.innerHeight;
  }

  if (recCanvas) {
    recCanvas.addEventListener('pointerdown', (e) => {
      if (phase !== 'routine' && phase !== 'landing') return;
      e.preventDefault();
      try { recCanvas.setPointerCapture(e.pointerId); } catch(err) {}

      if (recognizerTimer) {
        clearTimeout(recognizerTimer);
        recognizerTimer = null;
      }

      isRecPointerDown = true;
      currentStrokeId++;

      const rect = recCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      accumulatedRecPoints.push(new Point(x, y, currentStrokeId));

      if (recCtx) {
        recCtx.beginPath();
        recCtx.moveTo(x, y);
        recCtx.strokeStyle = inkColour();
        recCtx.lineWidth = 8;
        recCtx.lineCap = 'round';
        recCtx.lineJoin = 'round';
      }
    });

    recCanvas.addEventListener('pointermove', (e) => {
      if (!isRecPointerDown) return;
      e.preventDefault();

      const rect = recCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      accumulatedRecPoints.push(new Point(x, y, currentStrokeId));

      if (recCtx) {
        recCtx.lineTo(x, y);
        recCtx.stroke();
      }
    });

    recCanvas.addEventListener('pointerup', (e) => {
      if (!isRecPointerDown) return;
      e.preventDefault();
      isRecPointerDown = false;
      try { recCanvas.releasePointerCapture(e.pointerId); } catch(err) {}

      recognizerTimer = setTimeout(() => {
        finalizeRecognizerDrawing();
      }, 250);
    });

    recCanvas.addEventListener('pointercancel', () => {
      isRecPointerDown = false;
      clearPendingRecognizerState();
    });
  }

  function finalizeRecognizerDrawing() {
    recognizerTimer = null;
    if (!accumulatedRecPoints || accumulatedRecPoints.length < 3) {
      clearPendingRecognizerState();
      return;
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    accumulatedRecPoints.forEach(p => {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    });

    const thumbData = createCroppedThumbnail(recCanvas, minX, minY, maxX, maxY, 24);

    if (recCtx) {
      recCtx.clearRect(0, 0, recCanvas.width, recCanvas.height);
    }

    const pointsToRecognize = [...accumulatedRecPoints];
    accumulatedRecPoints = [];
    currentStrokeId = 0;

    processNumberRecognition(pointsToRecognize, thumbData);
  }

  function processNumberRecognition(points, thumbData) {
    if (!points || points.length < 3) return;
    const result = dollarRecognizer.Recognize(points);
    const matchedName = result ? result.Name : "0";
    const scorePct = result ? Math.round(result.Score * 100) : 0;
    const val = JudgleRules.digitValue(matchedName, phase === 'landing');
    if (val === null) return;
    handleDeductionValue(val, `Recognized "${matchedName}" (-${val.toFixed(1)})`, thumbData, scorePct);
  }

  /* Quick buttons are positional: slot N is the Nth value on the active scale (skill or landing) */
  function quickSelectRecognized(slot) {
    clearPendingRecognizerState();
    const scale = (phase === 'landing') ? JudgleRules.LANDING_SCALE : JudgleRules.SKILL_SCALE;
    const val = scale[slot];
    if (val === undefined) return;
    handleDeductionValue(val, `Quick ${val.toFixed(1)}`);
  }

  function syncQuickButtons() {
    const scale = (phase === 'landing') ? JudgleRules.LANDING_SCALE : JudgleRules.SKILL_SCALE;
    document.querySelectorAll('.quick-btn').forEach((btn, i) => {
      if (scale[i] !== undefined) btn.textContent = scale[i].toFixed(1);
    });
  }

  /* ==========================================================================
     REVIEW TITLE & DYNAMIC RECENT-NAME CHIPS (ROLLING LAST 4, SINGLE ROW)
     ========================================================================== */
  function syncTitleFieldControls() {
    const hasText = routineTitleInput && routineTitleInput.value.trim().length > 0;
    if (titleEditBadge) {
      titleEditBadge.classList.toggle('hidden', hasText);
    }
    if (btnClearTitle) {
      btnClearTitle.classList.toggle('hidden', !hasText);
    }
  }

  function handleRoutineTitleInput() {
    if (!routineTitleInput) return;
    currentRoutineTitle = routineTitleInput.value;
    syncTitleFieldControls();
    saveDraft();

    if (currentViewingLogIndex >= 0 && currentViewingLogIndex < routineLogHistory.length) {
      const fallbackTitle = `Routine #${routineLogHistory[currentViewingLogIndex].routineNum}`;
      routineLogHistory[currentViewingLogIndex].title = currentRoutineTitle.trim() || fallbackTitle;
      persistLogsToStorage();
    }
  }

  function clearRoutineTitleInput() {
    if (!routineTitleInput) return;
    routineTitleInput.value = '';
    currentRoutineTitle = '';
    syncTitleFieldControls();
    if (currentViewingLogIndex >= 0 && currentViewingLogIndex < routineLogHistory.length) {
      routineLogHistory[currentViewingLogIndex].title = `Routine #${routineLogHistory[currentViewingLogIndex].routineNum}`;
      persistLogsToStorage();
    }
    saveDraft();
    routineTitleInput.focus();
  }

  function applyTitleChip(label) {
    if (!routineTitleInput) return;
    routineTitleInput.value = label;
    currentRoutineTitle = label;
    syncTitleFieldControls();
    saveDraft();
    triggerFeedback('transition');
    if (currentViewingLogIndex >= 0 && currentViewingLogIndex < routineLogHistory.length) {
      routineLogHistory[currentViewingLogIndex].title = label;
      persistLogsToStorage();
    }
  }

  function renderRecentTitleChips() {
    if (!recentTitleChips) return;

    const seen = new Set();
    const uniqueNames = [];

    for (let i = routineLogHistory.length - 1; i >= 0; i--) {
      const title = (routineLogHistory[i].title || '').trim();
      if (!title) continue;
      if (/^Routine #\d+$/i.test(title)) continue;

      const lowerKey = title.toLowerCase();
      if (!seen.has(lowerKey)) {
        seen.add(lowerKey);
        uniqueNames.push(title);
      }
      if (uniqueNames.length >= 4) break;
    }

    if (uniqueNames.length === 0) {
      recentTitleChips.classList.add('hidden');
      recentTitleChips.innerHTML = '';
      return;
    }

    recentTitleChips.innerHTML = '';
    uniqueNames.forEach(name => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'title-chip';
      chip.textContent = name;
      chip.title = name;
      chip.onclick = () => applyTitleChip(name);
      recentTitleChips.appendChild(chip);
    });
    recentTitleChips.classList.remove('hidden');
  }

  /* ==========================================================================
     DEDUCTION SEVERITY COLOUR MAPPING (0/1 = Green, 2/3 = Orange, 4/5/10 = Red)
     ========================================================================== */
  function getDeductionColorClass(val) {
    return 'deduct-col-' + JudgleRules.severity(val);
  }

  function adjustSkillsCount(delta) {
    triggerFeedback('transition');
    const maxSkills = getMaxSkills();
    skillsPerformed = Math.min(maxSkills, Math.max(0, skillsPerformed + delta));
    renderReviewSummary();
    keepReviewEdit();
  }

  function renderReviewSummary() {
    const maxSkills = getMaxSkills();
    document.getElementById('skillsCountDisplay').textContent = skillsPerformed;
    document.getElementById('execBanner').classList.toggle('hidden', isDD());
    document.getElementById('ddBanner').classList.toggle('hidden', !isDD());

    if (routineTitleInput) {
      routineTitleInput.value = currentRoutineTitle;
    }
    syncTitleFieldControls();
    renderRecentTitleChips();
    if (isDD()) { RtDD.render(); return; }

    const isLandingActive = (skillsPerformed === maxSkills);

    const { totalDeduct, netScore } = JudgleRules.computeRoutine(currentDiscipline, skillsPerformed, skillDeductions, landingDeduction);
    const showThumbnails = currentInterface === 'recognizer' || currentInterface === 'swipe' || currentInterface === 'multitouch';

    document.getElementById('totalDeductDisplay').textContent = totalDeduct.toFixed(1);
    document.getElementById('netScoreDisplay').textContent = netScore.toFixed(1);

    updateReviewLogHeader();

    const listContainer = document.getElementById('reviewList');
    listContainer.innerHTML = '';

    skillDeductions.forEach((val, i) => {
      const isPerformed = i < skillsPerformed;
      const row = document.createElement('div');
      row.className = `review-row ${isPerformed ? '' : 'disabled-row'}`;

      const thumbUrl = skillThumbnails[i];
      const matchScore = skillMatchScores[i];
      const scoreStr = (matchScore !== null && matchScore !== undefined) ? `${matchScore}%` : '';
      const valColorClass = isPerformed ? getDeductionColorClass(val) : '';

      row.innerHTML = `
        <span class="sk-lbl">Skill ${i + 1} ${isPerformed ? '' : '<small>(Excl)</small>'}</span>
        ${showThumbnails ? `
          <div style="display:flex; align-items:center; gap:6px;">
            <div class="review-thumb-box">
              ${thumbUrl ? `<img src="${thumbUrl}" class="review-thumb-img" alt="S${i+1}">` : '<span class="review-thumb-empty">—</span>'}
            </div>
            <span class="review-score-tag">${scoreStr}</span>
          </div>
        ` : ''}
        <div class="value-controls-group">
          ${isPerformed ? `<button class="btn-step" data-on-click='["stepSkillValue", ${i}, -1]'>−</button>` : ''}
          <span class="sk-val ${valColorClass}">${isPerformed ? `-${val.toFixed(1)}` : '—'}</span>
          ${isPerformed ? `<button class="btn-step" data-on-click='["stepSkillValue", ${i}, 1]'>+</button>` : ''}
        </div>
      `;
      listContainer.appendChild(row);
    });

    const landingRow = document.createElement('div');
    landingRow.className = `review-row landing-row ${isLandingActive ? '' : 'disabled-row'}`;
    const landingScoreStr = (landingMatchScore !== null && landingMatchScore !== undefined) ? `${landingMatchScore}%` : '';
    const landingColorClass = isLandingActive ? getDeductionColorClass(landingDeduction) : '';

    landingRow.innerHTML = `
      <span class="sk-lbl">Landing ${isLandingActive ? '' : '<small>(Excl)</small>'}</span>
      ${showThumbnails ? `
        <div style="display:flex; align-items:center; gap:6px;">
          <div class="review-thumb-box">
            ${landingThumbnail ? `<img src="${landingThumbnail}" class="review-thumb-img" alt="Landing">` : '<span class="review-thumb-empty">—</span>'}
          </div>
          <span class="review-score-tag">${landingScoreStr}</span>
        </div>
      ` : ''}
      <div class="value-controls-group">
        ${isLandingActive ? `<button class="btn-step" data-on-click='["stepLandingValue", -1]'>−</button>` : ''}
        <span class="sk-val ${landingColorClass}">${isLandingActive ? `-${landingDeduction.toFixed(1)}` : '—'}</span>
        ${isLandingActive ? `<button class="btn-step" data-on-click='["stepLandingValue", 1]'>+</button>` : ''}
      </div>
    `;
    listContainer.appendChild(landingRow);
  }

  function updateReviewLogHeader() {
    const totalLogs = routineLogHistory.length;
    const btnPrev = document.getElementById('btnNavPrev');
    const btnNext = document.getElementById('btnNavNext');
    const logTitle = document.getElementById('logNavTitle');

    if (totalLogs === 0) {
      logTitle.innerHTML = `<span>📋</span> Unsaved Routine (<span id="logNavDisc">${currentDiscipline}</span>)`;
      if (btnPrev) btnPrev.disabled = true;
      if (btnNext) btnNext.disabled = true;
      return;
    }

    if (currentViewingLogIndex >= 0 && currentViewingLogIndex < totalLogs) {
      const activeEntry = routineLogHistory[currentViewingLogIndex];
      const displayNum = activeEntry ? activeEntry.routineNum : (currentViewingLogIndex + 1);
      const disc = activeEntry ? activeEntry.discipline : currentDiscipline;

      logTitle.innerHTML = `<span>📋</span> Routine #${displayNum} of ${totalLogs} (${disc})`;
      if (btnPrev) btnPrev.disabled = (currentViewingLogIndex <= 0);
      if (btnNext) btnNext.disabled = (currentViewingLogIndex >= totalLogs - 1);
    } else {
      logTitle.innerHTML = `<span>📋</span> Unsaved Routine (<span id="logNavDisc">${currentDiscipline}</span>)`;
      if (btnPrev) btnPrev.disabled = (totalLogs === 0);
      if (btnNext) btnNext.disabled = true;
    }
  }

  function cycleLogEntry(delta) {
    if (phase !== 'review') return;
    saveCurrentReviewToLog();

    if (routineLogHistory.length === 0) return;

    let targetIndex = currentViewingLogIndex;
    if (targetIndex === -1) {
      targetIndex = routineLogHistory.length - 1;
    } else {
      targetIndex += delta;
    }

    if (targetIndex >= 0 && targetIndex < routineLogHistory.length) {
      loadLogEntryToReview(targetIndex, false);
      triggerFeedback('transition');
    }
  }

  function stepSkillValue(index, direction) {
    triggerFeedback('transition');
    let currentVal = skillDeductions[index];
    let sortedPreset = [...new Set(activeRoutineZones)].sort((a,b) => a - b);
    let matchIdx = sortedPreset.indexOf(currentVal);

    if (matchIdx !== -1) {
      let newIdx = Math.min(sortedPreset.length - 1, Math.max(0, matchIdx + direction));
      skillDeductions[index] = sortedPreset[newIdx];
    } else {
      let updated = Math.round((currentVal + (direction * 0.1)) * 10) / 10;
      skillDeductions[index] = Math.min(0.5, Math.max(0.0, updated));
    }
    renderReviewSummary();
    keepReviewEdit();
  }

  /* An edit on Review is kept straight away: in the log entry being viewed, or in the draft if it isn't logged yet. */
  function keepReviewEdit() {
    if (currentViewingLogIndex >= 0) saveCurrentReviewToLog();
    else saveDraft();
  }

  function stepLandingValue(direction) {
    triggerFeedback('transition');
    let currentIdx = LANDING_PRESET.indexOf(landingDeduction);
    if (currentIdx === -1) {
      currentIdx = LANDING_PRESET.reduce((closest, val, idx) => 
        Math.abs(val - landingDeduction) < Math.abs(LANDING_PRESET[closest] - landingDeduction) ? idx : closest, 0);
    }

    let newIdx = Math.min(LANDING_PRESET.length - 1, Math.max(0, currentIdx + direction));
    landingDeduction = LANDING_PRESET[newIdx];

    renderReviewSummary();
    keepReviewEdit();
  }

  /* ==========================================================================
     ROUTINE LOG HISTORY MANAGEMENT
     ========================================================================== */
  function updateLogBadges() {
    const countStr = routineLogHistory.length.toString();
    if (headerLogCountBadge) headerLogCountBadge.textContent = countStr;
    if (reviewLogCountBadge) reviewLogCountBadge.textContent = countStr;
  }

  function saveCurrentReviewToLog() {
    if (phase !== 'review') return;

    const maxSkills = getMaxSkills();
    const isLandingActive = (skillsPerformed === maxSkills);
    const { totalDeduct, netScore } = JudgleRules.computeRoutine(currentDiscipline, skillsPerformed, skillDeductions, landingDeduction);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const rawTitleInput = routineTitleInput ? routineTitleInput.value.trim() : currentRoutineTitle.trim();

    if (isDD()) {
      const viewing = currentViewingLogIndex >= 0 && currentViewingLogIndex < routineLogHistory.length;
      const base = viewing ? routineLogHistory[currentViewingLogIndex] : { routineNum: getNextRoutineNumber(), time: timeStr };
      const saved = { ...base, ...RtDD.logged(), title: rawTitleInput || `Routine #${base.routineNum}` };
      if (viewing) routineLogHistory[currentViewingLogIndex] = saved;
      else { routineLogHistory.push(saved); currentViewingLogIndex = routineLogHistory.length - 1; }
      RtDD.trimInk(routineLogHistory);
    } else if (currentViewingLogIndex >= 0 && currentViewingLogIndex < routineLogHistory.length) {
      const existingEntry = routineLogHistory[currentViewingLogIndex];
      const finalTitle = rawTitleInput || `Routine #${existingEntry.routineNum}`;
      routineLogHistory[currentViewingLogIndex] = {
        ...existingEntry,
        title: finalTitle,
        discipline: currentDiscipline,
        skillsPerformed: skillsPerformed,
        maxSkills: maxSkills,
        skillDeductions: [...skillDeductions],
        skillThumbnails: [...skillThumbnails],
        skillMatchScores: [...skillMatchScores],
        landingDeduction: isLandingActive ? landingDeduction : 0.0,
        landingThumbnail: landingThumbnail,
        landingMatchScore: landingMatchScore,
        totalDeductions: totalDeduct,
        netScore: netScore
      };
    } else {
      const nextNum = getNextRoutineNumber();
      const finalTitle = rawTitleInput || `Routine #${nextNum}`;
      const logEntry = {
        routineNum: nextNum,
        title: finalTitle,
        time: timeStr,
        discipline: currentDiscipline,
        interface: currentInterface.toUpperCase(),
        skillsPerformed: skillsPerformed,
        maxSkills: maxSkills,
        skillDeductions: [...skillDeductions],
        skillThumbnails: [...skillThumbnails],
        skillMatchScores: [...skillMatchScores],
        landingDeduction: isLandingActive ? landingDeduction : 0.0,
        landingThumbnail: landingThumbnail,
        landingMatchScore: landingMatchScore,
        totalDeductions: totalDeduct,
        netScore: netScore
      };
      routineLogHistory.push(logEntry);
      currentViewingLogIndex = routineLogHistory.length - 1;
    }

    updateLogBadges();
    if (persistLogsToStorage() && draftIsCurrent) clearDraft();
  }

  function loadLogEntryToReview(logIndex, closeModal = true) {
    if (logIndex < 0 || logIndex >= routineLogHistory.length) return;

    const entry = routineLogHistory[logIndex];
    draftIsCurrent = false;
    currentViewingLogIndex = logIndex;
    currentDiscipline = entry.discipline;
    if (entry.kind === 'dd') { currentInterface = 'difficulty'; RtDD.load(entry); }
    else if (isDD()) currentInterface = String(entry.interface || 'grid').toLowerCase();
    skillsPerformed = entry.skillsPerformed;

    const rawSavedTitle = (entry.title || '').trim();
    currentRoutineTitle = /^Routine #\d+$/i.test(rawSavedTitle) ? '' : rawSavedTitle;

    const maxSkills = getMaxSkills();
    skillDeductions = new Array(maxSkills).fill(0);
    skillThumbnails = new Array(maxSkills).fill(null);
    skillMatchScores = new Array(maxSkills).fill(null);

    for (let i = 0; i < Math.min(maxSkills, entry.skillDeductions.length); i++) {
      skillDeductions[i] = entry.skillDeductions[i] || 0;
      if (entry.skillThumbnails) skillThumbnails[i] = entry.skillThumbnails[i] || null;
      if (entry.skillMatchScores) skillMatchScores[i] = entry.skillMatchScores[i] || null;
    }

    landingDeduction = entry.landingDeduction !== null ? entry.landingDeduction : 0.0;
    landingThumbnail = entry.landingThumbnail || null;
    landingMatchScore = entry.landingMatchScore || null;

    if (closeModal) {
      closeLogModal();
    }

    phase = 'review';
    releaseWakeLock();

    setupScreen.classList.add('hidden');
    gridScreen.classList.add('hidden');
    swipeScreen.classList.add('hidden');
    multiTouchScreen.classList.add('hidden');
    recognizerScreen.classList.add('hidden');
    ddScreen.classList.add('hidden');
    reviewScreen.classList.remove('hidden');

    if (btnUndo) btnUndo.classList.add('hidden');
    if (btnFinishRoutine) btnFinishRoutine.classList.add('hidden');
    if (btnHeaderLog) btnHeaderLog.classList.remove('hidden');

    phaseBadge.textContent = 'Review';
    phaseBadge.className = 'phase-badge badge-review';
    updateCounter();

    renderReviewSummary();
  }

  function openLogModal() {
    triggerFeedback('tap');
    if (phase === 'review') {
      saveCurrentReviewToLog();
    }
    renderLogList();
    logModal.classList.remove('hidden');
  }

  function closeLogModal() {
    logModal.classList.add('hidden');
  }

  function escapeHtml(str) { return JudgleUtils.escapeHtml(str); }

  function renderLogList() {
    logListContainer.innerHTML = '';

    if (routineLogHistory.length === 0) {
      logListContainer.innerHTML = `<div class="log-empty-msg">No completed routines recorded yet.</div>`;
      return;
    }

    [...routineLogHistory].reverse().forEach((entry, reverseIdx) => {
      const actualIndex = routineLogHistory.length - 1 - reverseIdx;
      const card = document.createElement('div');
      card.className = 'log-entry-card';
      card.onclick = () => loadLogEntryToReview(actualIndex, true);

      const defaultTitle = `Routine #${entry.routineNum}`;
      const displayTitle = escapeHtml(entry.title || defaultTitle);
      const hasCustomTitle = entry.title && entry.title.trim() !== defaultTitle;

      let breakdownStr = entry.skillDeductions.slice(0, entry.skillsPerformed).map((d, idx) => `S${idx+1}: -${d.toFixed(1)}`).join(' | ');
      if (entry.skillsPerformed === entry.maxSkills && entry.landingDeduction !== null) {
        breakdownStr += ` | L: -${entry.landingDeduction.toFixed(1)}`;
      }
      const dd = entry.kind === 'dd';
      if (dd) breakdownStr = entry.codes.map(escapeHtml).join(' | ');

      card.innerHTML = `
        <div class="log-entry-header">
          <div class="log-num-badge">
            <span>${displayTitle}</span>
            ${hasCustomTitle ? `<span class="log-sub-num">#${entry.routineNum}</span>` : ''}
            <span class="log-disc-tag">${entry.discipline}${dd ? ' DD' : ''}</span>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
            <span class="log-time">🕒 ${entry.time}</span>
            <button class="btn-delete-log" data-on-click='["deleteLogEntry", "$event", ${actualIndex}]' title="Delete routine">🗑️</button>
          </div>
        </div>
        <div class="log-score-row">
          <div>
            <div style="font-size:0.65rem; color:var(--text-sub); text-transform:uppercase;">${dd ? 'Total DD' : 'Net Score'}</div>
            <div class="log-score-val">${(dd ? entry.ddTotal : entry.netScore).toFixed(1)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:0.65rem; color:var(--text-sub); text-transform:uppercase;">${dd ? 'Skills' : 'Total Deductions'}</div>
            <div class="log-deduct-val">${dd ? entry.skillsPerformed + (entry.missing ? ` (${entry.missing} missing)` : '') : '-' + entry.totalDeductions.toFixed(1)}</div>
          </div>
        </div>
        <div class="log-breakdown">${breakdownStr}</div>
        <div class="log-card-footer">
          <span class="btn-load-log">Load into Review ➔</span>
        </div>
      `;
      logListContainer.appendChild(card);
    });
  }

  function deleteLogEntry(event, index) {
    if (event) event.stopPropagation();

    if (index < 0 || index >= routineLogHistory.length) return;

    const removed = routineLogHistory[index];
    const removedLabel = removed.title || `Routine #${removed.routineNum}`;
    const wasViewing = currentViewingLogIndex === index;
    routineLogHistory.splice(index, 1);

    if (currentViewingLogIndex === index) {
      currentViewingLogIndex = -1;
    } else if (currentViewingLogIndex > index) {
      currentViewingLogIndex--;
    }

    updateLogBadges();
    persistLogsToStorage();
    renderLogList();

    if (phase === 'review') {
      renderReviewSummary();
    }

    triggerFeedback('transition');
    showNotice(`${removedLabel} deleted`, 'Undo', () => {
      const at = Math.min(index, routineLogHistory.length);
      routineLogHistory.splice(at, 0, removed);
      if (wasViewing && phase === 'review' && currentViewingLogIndex === -1) currentViewingLogIndex = at;
      else if (currentViewingLogIndex >= at) currentViewingLogIndex++;
      updateLogBadges();
      persistLogsToStorage();
      renderLogList();
      if (phase === 'review') renderReviewSummary();
    });
  }

  function clearLogHistory() {
    if (routineLogHistory.length === 0) return;
    if (confirm("Are you sure you want to clear all routine logs?")) {
      document.querySelectorAll('.rt-notice').forEach(n => n.remove());
      routineLogHistory = [];
      routineCounter = 1;
      currentViewingLogIndex = -1;
      updateLogBadges();
      persistLogsToStorage();
      renderLogList();
      if (phase === 'review') {
        renderReviewSummary();
      }
      triggerFeedback('transition');
      showUndoToast("Log Cleared");
    }
  }

  function exportLogCSV() {
    if (phase === 'review') {
      saveCurrentReviewToLog();
    }

    if (routineLogHistory.length === 0) {
      alert("No routine log entries available to export.");
      return;
    }

    let csvContent = "Routine #,Title,Time,Discipline,Interface,Skills Performed,Max Skills,Total Deductions,Net Score,Deduction Breakdown,Judging,Total DD,DD Bonus,DD Codes,Skills Missing\n";

    routineLogHistory.forEach(entry => {
      let breakdownStr = entry.skillDeductions.slice(0, entry.skillsPerformed).map((d, idx) => `S${idx+1}:-${d.toFixed(1)}`).join(' ');
      if (entry.skillsPerformed === entry.maxSkills && entry.landingDeduction !== null) {
        breakdownStr += ` L:-${entry.landingDeduction.toFixed(1)}`;
      }

      const dd = entry.kind === 'dd';
      const safeTitle = (entry.title || `Routine #${entry.routineNum}`).replace(/"/g, '""');

      const row = [
        entry.routineNum,
        `"${safeTitle}"`,
        `"${entry.time}"`,
        entry.discipline,
        entry.interface,
        entry.skillsPerformed,
        entry.maxSkills,
        dd ? '' : entry.totalDeductions.toFixed(1),
        dd ? '' : entry.netScore.toFixed(1),
        `"${breakdownStr}"`,
        dd ? 'Difficulty' : 'Execution',
        dd ? entry.ddTotal.toFixed(1) : '',
        dd ? entry.ddBonus.toFixed(1) : '',
        dd ? `"${entry.codes.join(' ').replace(/"/g, '""')}"` : '',
        dd ? entry.missing : ''
      ];

      csvContent += row.join(",") + "\n";
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `judgle_routine_log_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerFeedback('complete');
  }

  function resetToSetup() {
    if (phase === 'review') {
      saveCurrentReviewToLog();
    } else if (phase === 'routine' || phase === 'landing') {
      if (currentSkillIndex > 0 &&
          !confirm(`Reset this routine? The ${currentSkillIndex} skill${currentSkillIndex === 1 ? '' : 's'} entered so far will be lost.`)) return;
      if (draftIsCurrent) clearDraft();
    }

    phase = 'setup';
    RtDD.stop();
    releaseWakeLock();

    currentViewingLogIndex = -1;
    const maxSkills = getMaxSkills();
    skillsPerformed = maxSkills;
    clearPendingRecognizerState();
    closeTemplateTrainer();
    closeLogModal();
    setupScreen.classList.remove('hidden');
    gridScreen.classList.add('hidden');
    swipeScreen.classList.add('hidden');
    multiTouchScreen.classList.add('hidden');
    recognizerScreen.classList.add('hidden');
    ddScreen.classList.add('hidden');
    reviewScreen.classList.add('hidden');
    if (btnUndo) btnUndo.classList.add('hidden');
    if (btnFinishRoutine) btnFinishRoutine.classList.add('hidden');
    if (btnHeaderLog) btnHeaderLog.classList.remove('hidden');
    if (skillCounter) skillCounter.classList.add('hidden');
    phaseBadge.textContent = 'Setup';
    phaseBadge.className = 'phase-badge badge-routine';
    skillCounter.textContent = `Skill 1 / ${maxSkills}`;
    document.documentElement.removeAttribute('data-rt-input');
    renderResumeCard();
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  // Restore saved custom digit patterns and routine history logs on startup
  loadLogsFromStorage();
  renderResumeCard();
