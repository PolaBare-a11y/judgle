/* Position Analyser: TRP 13.2 shape and joint analyser (photo / video frame / sample silhouette) plus quiz.
   Shape rules come from JudgleRules.classifyPosition (js/judgle-rules.js).
   Pose detection uses MediaPipe Pose, loaded from a CDN in position.html; without it the page falls back to manual joint markers. */
// DOM References
const imageUpload = document.getElementById('imageUpload');
const dropZone = document.getElementById('dropZone');
const emptyState = document.getElementById('emptyState');
const poseCanvas = document.getElementById('poseCanvas');
const ctx = poseCanvas.getContext('2d');
const processingOverlay = document.getElementById('processingOverlay');
const modelStatus = document.getElementById('modelStatus');

const toolbarActionsGroup = document.getElementById('toolbarActionsGroup');
const toolbarDemoBtn = document.getElementById('toolbarDemoBtn');
const toolbarQuizBtn = document.getElementById('toolbarQuizBtn');
const emptyDemoBtn = document.getElementById('emptyDemoBtn');
const emptyQuizBtn = document.getElementById('emptyQuizBtn');
const quizOverlayBar = document.getElementById('quizOverlayBar');
const quizPromptText = document.getElementById('quizPromptText');
const quizScoreBadge = document.getElementById('quizScoreBadge');
const quizChoicesGroup = document.getElementById('quizChoicesGroup');
const quizNextGroup = document.getElementById('quizNextGroup');
const quizFeedbackPill = document.getElementById('quizFeedbackPill');
const nextQuizBtn = document.getElementById('nextQuizBtn');
const exitQuizBtn = document.getElementById('exitQuizBtn');
const quizGuessButtons = document.querySelectorAll('.quiz-guess-btn');
const flashButtons = document.querySelectorAll('.flash-btn');
const replayFlashBtn = document.getElementById('replayFlashBtn');
const quizBorderlineToggle = document.getElementById('quizBorderlineToggle');
const resetJointsBtn = document.getElementById('resetJointsBtn');
const clearImageBtn = document.getElementById('clearImageBtn');
const exportSnapshotBtn = document.getElementById('exportSnapshotBtn');
const drawBoxBtn = document.getElementById('drawBoxBtn');
const invertCheckToggle = document.getElementById('invertCheckToggle');
const temporalToggleLabel = document.getElementById('temporalToggleLabel');
const temporalSmoothToggle = document.getElementById('temporalSmoothToggle');
const cropButtons = document.querySelectorAll('.crop-btn');
const sideButtons = document.querySelectorAll('.side-btn');
const silhouetteToggle = document.getElementById('silhouetteToggle');
const thresholdGuidesToggle = document.getElementById('thresholdGuidesToggle');
const clockOverlayToggle = document.getElementById('clockOverlayToggle');
const flipClockDirBtn = document.getElementById('flipClockDirBtn');
const rotateLeftBtn = document.getElementById('rotateLeftBtn');
const rotateRightBtn = document.getElementById('rotateRightBtn');
const zoomInBtn = document.getElementById('zoomInBtn');
const zoomOutBtn = document.getElementById('zoomOutBtn');
const resetViewBtn = document.getElementById('resetViewBtn');
const zoomLevelLabel = document.getElementById('zoomLevelLabel');
const exportModal = document.getElementById('exportModal');
const exportPreviewImg = document.getElementById('exportPreviewImg');
const exportDownloadLink = document.getElementById('exportDownloadLink');
const closeExportModalBtn = document.getElementById('closeExportModalBtn');
const underCanvasDock = document.getElementById('underCanvasDock');
const aiOptionsRow = document.getElementById('aiOptionsRow');
const photoFrameActions = document.getElementById('photoFrameActions');
// Video Stage DOM References
const videoStage = document.getElementById('videoStage');
const sourceVideo = document.getElementById('sourceVideo');
const videoPlayPauseBtn = document.getElementById('videoPlayPauseBtn');
const stepBackBtn = document.getElementById('stepBackBtn');
const stepForwardBtn = document.getElementById('stepForwardBtn');
const videoScrubber = document.getElementById('videoScrubber');
const videoTimeLabel = document.getElementById('videoTimeLabel');
const analyzeFrameBtn = document.getElementById('analyzeFrameBtn');
const backToVideoBtn = document.getElementById('backToVideoBtn');
const speedButtons = document.querySelectorAll('.speed-btn');
// Readout DOM References
const confidenceBadge = document.getElementById('confidenceBadge');
const shapeResult = document.getElementById('shapeResult');
const shapeTitle = document.getElementById('shapeTitle');
const shapeSubtitle = document.getElementById('shapeSubtitle');
const hipAngleValue = document.getElementById('hipAngleValue');
const hipAngleBar = document.getElementById('hipAngleBar');
const kneeAngleValue = document.getElementById('kneeAngleValue');
const kneeAngleBar = document.getElementById('kneeAngleBar');

const ruleStraightCard = document.getElementById('ruleStraightCard');
const rulePikeCard = document.getElementById('rulePikeCard');
const ruleTuckCard = document.getElementById('ruleTuckCard');
const ruleStraightTag = document.getElementById('ruleStraightTag');
const rulePikeTag = document.getElementById('rulePikeTag');
const ruleTuckTag = document.getElementById('ruleTuckTag');

// Application State
let pose = null;
let isModelReady = false;
let currentImage = null;          // HTMLImageElement or offscreen canvas
let currentVideoUrl = null;       // Object URL for local video playback
let currentPlaybackRate = 1.0;    // Active video playback rate (0.25x, 0.5x, 1x)
let isFromVideoFrame = false;     // Whether current canvas came from a video clip
let isDemoMode = false;           // Tracks if active scene is the interactive sample silhouette
let isQuizMode = false;           // Tracks if Judging Quiz Mode is active
let isQuizRevealed = false;       // Whether the current quiz silhouette's angles/results are revealed
let isCurrentQuizBorderline = false; // Whether the active quiz round was generated in the 130°-140° borderline zone
let quizScore = { correct: 0, total: 0, borderlineCorrect: 0, borderlineTotal: 0 };
let quizFlashDurationMs = 0;      // 0 = Unlimited view, 1000 = 1.0s flash, 500 = 0.5s flash
let isQuizSilhouetteHidden = false; // True after the flash timer expires
let quizFlashTimerId = null;      // Active setTimeout handle for flash mode
let rawLandmarks = null;          // Full 33 landmarks mapped to full-canvas normalized coordinates
let activeCropRatio = 0.65;       // Top-of-frame detection ROI ratio (0.65 = top 65% to ignore coaches)
let customRoiBox = null;          // Optional user-drawn normalized ROI { x, y, w, h }
let isDrawingBoxMode = false;     // True when user toggled "Draw Box"
let boxDragStartNorm = null;      // Normalized anchor while dragging custom ROI box
let pendingPoseResolver = null;   // Promise resolver for sequential multi-pass inference
let lastPassInfo = '';            // Badge suffix showing orientation / smoothing metadata
let activeSideMode = 'auto';      // 'auto' | 'left' | 'right'
let joints = {};                  // { shoulder, hip, knee, ankle } normalized [0..1]
let initialJointsSnapshot = null; // For "Re-snap AI Estimate"
let draggingJointKey = null;
let hoveredJointKey = null;
let clockDirection = 1;           // +1 = clockwise (1 o'clock to the right), -1 = counter-clockwise (11 o'clock to the left)

// Viewport Pan & Zoom State (in canvas pixel coordinates)
let viewZoom = 1.0;
let viewPanX = 0;
let viewPanY = 0;
let isPanningCanvas = false;
let panStartClient = { x: 0, y: 0 };
let panStartOffset = { x: 0, y: 0 };

// Multi-touch Pinch-to-Zoom State
let pinchStartDist = 0;
let pinchStartZoom = 1.0;
let pinchStartMidCanvas = { x: 0, y: 0 };
let pinchStartPan = { x: 0, y: 0 };

const JOINT_META = {
  shoulder: { label: 'Shoulder', color: '#a78bfa', ring: 'rgba(167, 139, 250, 0.35)' },
  hip:      { label: 'Hip',      color: '#fbbf24', ring: 'rgba(251, 191, 36, 0.40)'  },
  knee:     { label: 'Knee',     color: '#22d3ee', ring: 'rgba(34, 211, 238, 0.40)'  },
  ankle:    { label: 'Ankle',    color: '#34d399', ring: 'rgba(52, 211, 153, 0.35)'  }
};

// Enable/disable viewport & rotation buttons
function setViewportControlsEnabled(enabled) {
  [rotateLeftBtn, rotateRightBtn, zoomInBtn, zoomOutBtn, resetViewBtn, exportSnapshotBtn].forEach(btn => {
    btn.disabled = !enabled;
  });
}

function setToolbarActionsVisible(visible) {
  if (visible) {
    toolbarActionsGroup.classList.remove('hidden');
    underCanvasDock.classList.remove('hidden');
  } else {
    toolbarActionsGroup.classList.add('hidden');
    underCanvasDock.classList.add('hidden');
  }
}

function setAiOptionsVisible(visible) {
  if (visible) {
    aiOptionsRow.classList.remove('hidden');
    photoFrameActions.classList.remove('hidden');
  } else {
    aiOptionsRow.classList.add('hidden');
    photoFrameActions.classList.add('hidden');
  }
}

function resetViewport() {
  viewZoom = 1.0;
  viewPanX = 0;
  viewPanY = 0;
  zoomLevelLabel.textContent = '100%';
}

// Rotate entire skeleton & silhouette cleanly around the Hip Center without altering joint angles
function rotateSilhouette(deltaDeg) {
  if (!joints.hip) return;
  const W = poseCanvas.width;
  const H = poseCanvas.height;
  const rad = (deltaDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const hipPx = { x: joints.hip.x * W, y: joints.hip.y * H };
  Object.keys(joints).forEach(key => {
    if (key === 'hip') return;
    const px = joints[key].x * W - hipPx.x;
    const py = joints[key].y * H - hipPx.y;
    const rx = px * cos - py * sin + hipPx.x;
    const ry = px * sin + py * cos + hipPx.y;
    joints[key] = {
      x: Math.max(0.02, Math.min(0.98, rx / W)),
      y: Math.max(0.02, Math.min(0.98, ry / H))
    };
  });
  renderScene();
}

// Initialize MediaPipe Pose locally in browser memory (Heavy complexity = 2 for maximum landmark accuracy)
function initPoseModel() {
  try {
    if (typeof Pose === 'undefined') {
      throw new Error('MediaPipe Pose library not loaded');
    }
    pose = new Pose({
      locateFile: (file) => `vendor/mediapipe/pose/${file}`
    });
    pose.setOptions({
      modelComplexity: 2,
      smoothLandmarks: false,
      enableSegmentation: false,
      minDetectionConfidence: 0.45,
      minTrackingConfidence: 0.45
    });
    pose.onResults((results) => {
      if (pendingPoseResolver) {
        const resolve = pendingPoseResolver;
        pendingPoseResolver = null;
        resolve(results);
      } else {
        onPoseResults(results);
      }
    });
    isModelReady = true;

    modelStatus.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400"></span> Pose Ready`;
    modelStatus.className = 'inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20';
  } catch (err) {
    console.warn('MediaPipe Pose fallback mode active:', err);
    isModelReady = false;
    modelStatus.innerHTML = `<span class="w-2 h-2 rounded-full bg-cyan-400"></span> Manual Marker Mode`;
    modelStatus.className = 'inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20';
  }
}

// Route uploaded File to Image or Video pipeline (zero server storage)
function processUploadedFile(file) {
  if (!file) return;
  if (file.type.startsWith('video/')) {
    loadVideoFile(file);
    return;
  }
  if (!file.type.startsWith('image/')) return;

  cleanupVideoState();
  exitQuizMode();
  silhouetteToggle.checked = false;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => analyzeMediaFrame(img, img.naturalWidth, img.naturalHeight, false);
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function cleanupVideoState() {
  if (currentVideoUrl) {
    URL.revokeObjectURL(currentVideoUrl);
    currentVideoUrl = null;
  }
  sourceVideo.pause();
  sourceVideo.removeAttribute('src');
  sourceVideo.load();
  videoStage.classList.add('hidden');
  backToVideoBtn.classList.add('hidden');
  temporalToggleLabel.classList.add('hidden');
}

// Promise wrapper for a single MediaPipe Pose inference pass (resets tracker state first for clean detection)
function sendPoseBuffer(canvasBuffer) {
  return new Promise((resolve, reject) => {
    if (!pose || !isModelReady) {
      reject(new Error('Model not ready'));
      return;
    }
    try {
      if (typeof pose.reset === 'function') {
        pose.reset();
      }
    } catch (resetErr) {
      console.warn('Pose reset warning:', resetErr);
    }
    pendingPoseResolver = resolve;
    pose.send({ image: canvasBuffer }).catch(err => {
      pendingPoseResolver = null;
      reject(err);
    });
  });
}

// Score landmark visibility across key chain joints (shoulders, hips, knees, ankles)
function scoreLandmarkChain(landmarks) {
  if (!landmarks || landmarks.length < 29) return -1;
  const keyIndices = [11, 12, 23, 24, 25, 26, 27, 28];
  return keyIndices.reduce((acc, idx) => acc + (landmarks[idx]?.visibility || 0), 0) / keyIndices.length;
}

// Run upright (0°) and optionally inverted (180°) inference on an ROI crop and map back to full-frame [0..1]
async function detectLandmarksWithOrientationCheck(sourceDrawable, roiNorm) {
  const srcW = sourceDrawable.naturalWidth || sourceDrawable.width;
  const srcH = sourceDrawable.naturalHeight || sourceDrawable.height;

  const sx = Math.max(0, Math.round(roiNorm.x * srcW));
  const sy = Math.max(0, Math.round(roiNorm.y * srcH));
  const sw = Math.max(40, Math.round(roiNorm.w * srcW));
  const sh = Math.max(40, Math.round(roiNorm.h * srcH));

  const roiCanvas = document.createElement('canvas');
  roiCanvas.width = sw;
  roiCanvas.height = sh;
  const rctx = roiCanvas.getContext('2d');
  rctx.drawImage(sourceDrawable, sx, sy, sw, sh, 0, 0, sw, sh);

  const res0 = await sendPoseBuffer(roiCanvas);
  const lms0 = res0?.poseLandmarks || null;
  const score0 = scoreLandmarkChain(lms0);

  let chosenLms = lms0;
  let usedInverted = false;

  if (invertCheckToggle.checked) {
    const invCanvas = document.createElement('canvas');
    invCanvas.width = sw;
    invCanvas.height = sh;
    const ictx = invCanvas.getContext('2d');
    ictx.translate(sw / 2, sh / 2);
    ictx.rotate(Math.PI);
    ictx.drawImage(roiCanvas, -sw / 2, -sh / 2);

    const res180 = await sendPoseBuffer(invCanvas);
    const lms180 = res180?.poseLandmarks || null;
    const score180 = scoreLandmarkChain(lms180);

    if (score180 > score0 + 0.03 && lms180) {
      chosenLms = lms180.map(lm => ({
        ...lm,
        x: 1 - lm.x,
        y: 1 - lm.y
      }));
      usedInverted = true;
    }
  }

  if (!chosenLms || chosenLms.length < 29) return null;

  const mapped = chosenLms.map(lm => ({
    ...lm,
    x: roiNorm.x + lm.x * roiNorm.w,
    y: roiNorm.y + lm.y * roiNorm.h
  }));

  return { landmarks: mapped, usedInverted };
}

// Grab an offscreen canvas at a specific timestamp of sourceVideo
function seekAndGrabVideoFrame(timeSec) {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(sourceVideo.duration || 0, timeSec));
    if (Math.abs(sourceVideo.currentTime - clamped) < 0.002) {
      const c = document.createElement('canvas');
      c.width = sourceVideo.videoWidth;
      c.height = sourceVideo.videoHeight;
      c.getContext('2d').drawImage(sourceVideo, 0, 0, c.width, c.height);
      resolve(c);
      return;
    }
    const onSeeked = () => {
      sourceVideo.removeEventListener('seeked', onSeeked);
      const c = document.createElement('canvas');
      c.width = sourceVideo.videoWidth;
      c.height = sourceVideo.videoHeight;
      c.getContext('2d').drawImage(sourceVideo, 0, 0, c.width, c.height);
      resolve(c);
    };
    sourceVideo.addEventListener('seeked', onSeeked);
    sourceVideo.currentTime = clamped;
  });
}

// Average multiple landmark arrays together to reduce single-frame jitter
function averageLandmarkSets(sets) {
  if (!sets || sets.length === 0) return null;
  if (sets.length === 1) return sets[0];
  const count = sets[0].length;
  const avg = [];
  for (let i = 0; i < count; i++) {
    let sx = 0, sy = 0, sz = 0, sv = 0;
    sets.forEach(s => {
      sx += s[i].x;
      sy += s[i].y;
      sz += (s[i].z || 0);
      sv += (s[i].visibility || 0);
    });
    avg.push({
      x: sx / sets.length,
      y: sy / sets.length,
      z: sz / sets.length,
      visibility: sv / sets.length
    });
  }
  return avg;
}

// Run MediaPipe Pose on active ROI (Custom Box or Top-ROI) with 0°/180° & optional 3-frame smoothing
async function runPoseDetectionOnCurrentImage(temporalFrameCanvases = null) {
  if (!currentImage) return;
  if (isModelReady && pose) {
    processingOverlay.classList.remove('hidden');
    try {
      const roiNorm = customRoiBox
        ? customRoiBox
        : { x: 0, y: 0, w: 1, h: activeCropRatio };

      const framesToRun = (temporalFrameCanvases && temporalFrameCanvases.length > 1)
        ? temporalFrameCanvases
        : [currentImage];

      const detectedSets = [];
      let anyInverted = false;

      for (const frameSrc of framesToRun) {
        const res = await detectLandmarksWithOrientationCheck(frameSrc, roiNorm);
        if (res && res.landmarks) {
          detectedSets.push(res.landmarks);
          if (res.usedInverted) anyInverted = true;
        }
      }

      processingOverlay.classList.add('hidden');

      if (detectedSets.length > 0) {
        rawLandmarks = averageLandmarkSets(detectedSets);
        const tags = [];
        if (anyInverted) tags.push('180° Inverted');
        if (detectedSets.length > 1) tags.push(`${detectedSets.length}f Avg`);
        lastPassInfo = tags.length ? ` • ${tags.join(' • ')}` : '';
        applySideSelection();
      } else {
        applyFallbackJoints();
      }
      renderScene();
    } catch (err) {
      console.warn('Pose inference failed, falling back to default markers:', err);
      applyFallbackJoints();
      processingOverlay.classList.add('hidden');
      renderScene();
    }
  } else {
    applyFallbackJoints();
    processingOverlay.classList.add('hidden');
    renderScene();
  }
}

// Load a local video file for frame-by-frame scrubbing
function loadVideoFile(file) {
  cleanupVideoState();
  exitQuizMode();
  silhouetteToggle.checked = false;
  currentImage = null;
  isDemoMode = false;
  rawLandmarks = null;
  customRoiBox = null;
  isDrawingBoxMode = false;

  currentVideoUrl = URL.createObjectURL(file);
  sourceVideo.src = currentVideoUrl;
  sourceVideo.playbackRate = currentPlaybackRate;
  sourceVideo.load();

  emptyState.classList.add('hidden');
  poseCanvas.classList.add('hidden');
  videoStage.classList.remove('hidden');
  setToolbarActionsVisible(true);
  setAiOptionsVisible(true);
  clearImageBtn.disabled = false;
  resetJointsBtn.disabled = true;
  setViewportControlsEnabled(false);

  confidenceBadge.textContent = 'Video Scrubber';
  confidenceBadge.className = 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30';
  shapeTitle.textContent = 'Scrub & Pause Video';
  shapeTitle.className = 'text-2xl font-extrabold tracking-tight text-slate-200';
  shapeSubtitle.textContent = 'Pause at the peak of the skill and click "Analyze This Frame".';
}

// Shared pipeline to run MediaPipe Pose on either an uploaded image or a captured video frame
async function analyzeMediaFrame(drawableSource, srcW, srcH, fromVideo = false, temporalFrames = null) {
  currentImage = drawableSource;
  isDemoMode = false;
  isFromVideoFrame = fromVideo;
  rawLandmarks = null;
  resetViewport();

  const maxDim = 1100;
  let targetW = srcW;
  let targetH = srcH;
  if (targetW > maxDim || targetH > maxDim) {
    const scale = maxDim / Math.max(targetW, targetH);
    targetW = Math.round(targetW * scale);
    targetH = Math.round(targetH * scale);
  }

  poseCanvas.width = targetW;
  poseCanvas.height = targetH;
  emptyState.classList.add('hidden');
  videoStage.classList.add('hidden');
  poseCanvas.classList.remove('hidden');
  setToolbarActionsVisible(true);
  setAiOptionsVisible(true);
  resetJointsBtn.disabled = false;
  clearImageBtn.disabled = false;
  setViewportControlsEnabled(true);
  if (fromVideo) {
    backToVideoBtn.classList.remove('hidden');
    temporalToggleLabel.classList.remove('hidden');
  } else {
    backToVideoBtn.classList.add('hidden');
    temporalToggleLabel.classList.add('hidden');
  }

  await runPoseDetectionOnCurrentImage(temporalFrames);
}

// Capture the paused video frame (plus optional -1f / +1f neighbors for temporal smoothing)
async function captureAndAnalyzeVideoFrame() {
  if (!sourceVideo.videoWidth || !sourceVideo.videoHeight) return;
  sourceVideo.pause();
  videoPlayPauseBtn.textContent = 'Play';
  processingOverlay.classList.remove('hidden');

  const centerTime = sourceVideo.currentTime;
  const centerCanvas = await seekAndGrabVideoFrame(centerTime);
  let temporalFrames = [centerCanvas];

  if (temporalSmoothToggle.checked && sourceVideo.duration > 0.1) {
    const dt = 1 / 30;
    const prevCanvas = await seekAndGrabVideoFrame(centerTime - dt);
    const nextCanvas = await seekAndGrabVideoFrame(centerTime + dt);
    await seekAndGrabVideoFrame(centerTime);
    temporalFrames = [prevCanvas, centerCanvas, nextCanvas];
  }

  await analyzeMediaFrame(centerCanvas, centerCanvas.width, centerCanvas.height, true, temporalFrames);
}

// Handle MediaPipe Pose Landmark Results
function onPoseResults(results) {
  processingOverlay.classList.add('hidden');
  if (results && results.poseLandmarks && results.poseLandmarks.length >= 29) {
    rawLandmarks = results.poseLandmarks.map(lm => ({
      ...lm,
      y: lm.y * activeCropRatio
    }));
    applySideSelection();
  } else {
    applyFallbackJoints();
  }
  renderScene();
}

// Pick Left vs Right anatomical chain based on visibility or user toggle
function applySideSelection() {
  if (!rawLandmarks) return;
  const leftIdx = { shoulder: 11, hip: 23, knee: 25, ankle: 27 };
  const rightIdx = { shoulder: 12, hip: 24, knee: 26, ankle: 28 };

  const leftVis = ['shoulder', 'hip', 'knee', 'ankle']
    .reduce((sum, k) => sum + (rawLandmarks[leftIdx[k]]?.visibility || 0), 0) / 4;
  const rightVis = ['shoulder', 'hip', 'knee', 'ankle']
    .reduce((sum, k) => sum + (rawLandmarks[rightIdx[k]]?.visibility || 0), 0) / 4;

  let chosenSide = activeSideMode;
  if (chosenSide === 'auto') {
    chosenSide = leftVis >= rightVis ? 'left' : 'right';
  }

  const map = chosenSide === 'left' ? leftIdx : rightIdx;
  const avgVis = chosenSide === 'left' ? leftVis : rightVis;

  joints = {
    shoulder: { x: rawLandmarks[map.shoulder].x, y: rawLandmarks[map.shoulder].y },
    hip:      { x: rawLandmarks[map.hip].x,      y: rawLandmarks[map.hip].y },
    knee:     { x: rawLandmarks[map.knee].x,     y: rawLandmarks[map.knee].y },
    ankle:    { x: rawLandmarks[map.ankle].x,    y: rawLandmarks[map.ankle].y }
  };
  initialJointsSnapshot = JSON.parse(JSON.stringify(joints));

  const pct = Math.round(avgVis * 100);
  confidenceBadge.textContent = `${chosenSide.toUpperCase()} • ${pct}% Pose${lastPassInfo}`;
  confidenceBadge.className = 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30';
}

// Default markers if user uploads an abstract image or wants manual placement
function applyFallbackJoints() {
  joints = {
    shoulder: { x: 0.38, y: 0.28 },
    hip:      { x: 0.45, y: 0.50 },
    knee:     { x: 0.62, y: 0.48 },
    ankle:    { x: 0.76, y: 0.62 }
  };
  initialJointsSnapshot = JSON.parse(JSON.stringify(joints));
  confidenceBadge.textContent = 'Manual Placement';
  confidenceBadge.className = 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30';
}

// Calculate interior angle ABC (in degrees, 0° to 180°) with B as the vertex
function calculateAngleDegrees(A, B, C) {
  const v1x = A.x - B.x;
  const v1y = A.y - B.y;
  const v2x = C.x - B.x;
  const v2y = C.y - B.y;
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 === 0 || mag2 === 0) return 0;
  const cosTheta = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)));
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

// Evaluate WGYM TRP 13.2 Position Rules. The 135 degree limits live in js/judgle-rules.js (JudgleRules.classifyPosition).
function evaluateTRP13_2(hipAngle, kneeAngle) {
  const shape = JudgleRules.classifyPosition(hipAngle, kneeAngle);
  if (shape === 'straight') {
    return {
      code: '13.2.1',
      name: 'Straight Position',
      desc: `Hip angle (${hipAngle.toFixed(1)}°) is greater than 135°.`,
      accent: 'emerald'
    };
  }
  if (shape === 'pike') {
    return {
      code: '13.2.2',
      name: 'Pike Position',
      desc: `Hip angle (${hipAngle.toFixed(1)}°) ≤ 135° and knee angle (${kneeAngle.toFixed(1)}°) > 135°.`,
      accent: 'indigo'
    };
  }
  return {
    code: '13.2.3',
    name: 'Tuck Position',
    desc: `Both hip (${hipAngle.toFixed(1)}°) and knee (${kneeAngle.toFixed(1)}°) angles are ≤ 135°.`,
    accent: 'cyan'
  };
}

// Draw an articulated gymnast silhouette that bends and stretches dynamically with the joints
function drawArticulatedSilhouette(ctx, pts, isOverlayOnPhoto = false) {
  const { shoulder, hip, knee, ankle } = pts;

  const drawTaperedLimb = (p1, p2, r1, r2) => {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const nx = -dy / len;
    const ny = dx / len;

    ctx.beginPath();
    ctx.moveTo(p1.x + nx * r1, p1.y + ny * r1);
    ctx.lineTo(p2.x + nx * r2, p2.y + ny * r2);
    ctx.arc(p2.x, p2.y, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
    ctx.lineTo(p1.x - nx * r1, p1.y - ny * r1);
    ctx.arc(p1.x, p1.y, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  const torsoLen = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y);
  const thighLen = Math.hypot(knee.x - hip.x, knee.y - hip.y);
  const calfLen = Math.hypot(ankle.x - knee.x, ankle.y - knee.y);

  const torsoUx = torsoLen > 0 ? (shoulder.x - hip.x) / torsoLen : 0;
  const torsoUy = torsoLen > 0 ? (shoulder.y - hip.y) / torsoLen : -1;
  const calfUx = calfLen > 0 ? (ankle.x - knee.x) / calfLen : 1;
  const calfUy = calfLen > 0 ? (ankle.y - knee.y) / calfLen : 0;

  const shoulderR = Math.max(18, torsoLen * 0.14);
  const hipR = Math.max(17, torsoLen * 0.135);
  const kneeR = Math.max(11, thighLen * 0.09);
  const ankleR = Math.max(7, calfLen * 0.055);

  ctx.save();
  ctx.fillStyle = isOverlayOnPhoto ? 'rgba(99, 102, 241, 0.24)' : 'rgba(56, 189, 248, 0.22)';
  ctx.strokeStyle = isOverlayOnPhoto ? 'rgba(129, 140, 248, 0.55)' : 'rgba(125, 211, 252, 0.45)';
  ctx.lineWidth = 2.5;

  // Head & neck extending naturally along the torso axis
  const headCenter = {
    x: shoulder.x + torsoUx * (shoulderR * 1.45),
    y: shoulder.y + torsoUy * (shoulderR * 1.45)
  };
  drawTaperedLimb(shoulder, headCenter, shoulderR * 0.48, shoulderR * 0.42);
  ctx.beginPath();
  ctx.arc(headCenter.x, headCenter.y, Math.max(15, torsoLen * 0.12), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Upper arm reaching forward
  const armTarget = {
    x: shoulder.x + torsoUx * (torsoLen * 0.35) + calfUx * (torsoLen * 0.45),
    y: shoulder.y + torsoUy * (torsoLen * 0.35) + calfUy * (torsoLen * 0.45)
  };
  drawTaperedLimb(shoulder, armTarget, shoulderR * 0.55, ankleR * 0.9);

  // Torso, Thigh, Calf, and Pointed Gymnast Foot
  drawTaperedLimb(hip, shoulder, hipR, shoulderR);
  drawTaperedLimb(hip, knee, hipR * 0.95, kneeR);
  drawTaperedLimb(knee, ankle, kneeR, ankleR);

  const toeTip = {
    x: ankle.x + calfUx * Math.max(24, calfLen * 0.26),
    y: ankle.y + calfUy * Math.max(24, calfLen * 0.26)
  };
  drawTaperedLimb(ankle, toeTip, ankleR, 3.5);
  ctx.restore();
}

// Draw Code of Points Evaluation Clock Lines centered on the Hip (12:00, 1:00 Single, 90° Bwd Dbl, 135° Fwd Dbl) in screen space
function drawClockReferenceOverlay(ctx, hipScreenPt, W, H) {
  const maxSpan = Math.hypot(W, H);
  const dir = clockDirection; // +1 = clockwise (1 o'clock to the right), -1 = counter-clockwise (left side)

  // Angle helper where 0 deg = straight up (12 o'clock), positive = in direction of `dir`
  const clockRayEnd = (degFromTop) => {
    const rad = ((degFromTop * dir - 90) * Math.PI) / 180;
    return {
      x: hipScreenPt.x + Math.cos(rad) * maxSpan,
      y: hipScreenPt.y + Math.sin(rad) * maxSpan
    };
  };

  const ringR = Math.min(W, H) * 0.30;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();

  // Subtle shaded evaluation sector from 135° up to 12:00
  const startAngle = (-90 * Math.PI) / 180; // 12 o'clock
  const endAngle135 = ((135 * dir - 90) * Math.PI) / 180;
  ctx.beginPath();
  ctx.moveTo(hipScreenPt.x, hipScreenPt.y);
  ctx.arc(hipScreenPt.x, hipScreenPt.y, ringR, startAngle, endAngle135, dir < 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(251, 191, 36, 0.05)';
  ctx.fill();

  // Thin reference ring at hip
  ctx.beginPath();
  ctx.arc(hipScreenPt.x, hipScreenPt.y, ringR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const lines = [
    { deg: 0,   label: '12:00',          color: 'rgba(248, 250, 252, 0.50)', dash: [5, 5] },
    { deg: 30,  label: '1:00 (Single)',  color: 'rgba(52, 211, 153, 0.75)',  dash: [7, 5] },
    { deg: 90,  label: '90° (Bwd Dbl)',  color: 'rgba(251, 191, 36, 0.75)',  dash: [7, 5] },
    { deg: 135, label: '135° (Fwd Dbl)', color: 'rgba(129, 140, 248, 0.75)', dash: [7, 5] }
  ];

  ctx.font = '600 11px Inter, sans-serif';
  ctx.textBaseline = 'middle';

  lines.forEach(item => {
    const end = clockRayEnd(item.deg);
    ctx.beginPath();
    ctx.setLineDash(item.dash);
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 1.5;
    ctx.moveTo(hipScreenPt.x, hipScreenPt.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Keep pill label clamped comfortably inside visible canvas bounds
    const rad = ((item.deg * dir - 90) * Math.PI) / 180;
    const textW = ctx.measureText(item.label).width;
    const padX = 5;
    const boxH = 17;
    const halfW = textW / 2 + padX;
    const lx = Math.max(halfW + 6, Math.min(W - halfW - 6, hipScreenPt.x + Math.cos(rad) * ringR));
    const ly = Math.max(boxH / 2 + 6, Math.min(H - boxH / 2 - 48, hipScreenPt.y + Math.sin(rad) * ringR));

    ctx.fillStyle = 'rgba(9, 13, 24, 0.85)';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(lx - halfW, ly - boxH / 2, halfW * 2, boxH, 4);
    } else {
      ctx.rect(lx - halfW, ly - boxH / 2, halfW * 2, boxH);
    }
    ctx.fill();

    ctx.fillStyle = item.color.replace(/0\.\d+\)/, '0.95)');
    ctx.textAlign = 'center';
    ctx.fillText(item.label, lx, ly);
  });

  ctx.restore();
}

// Draw unobstructed bottom HUD bar showing Hip & Knee angles + TRP 13.2 shape
function drawBottomAngleHUD(ctx, W, H, hipAngle, kneeAngle, evaluation) {
  const compact = W < 560;
  const barH = Math.max(36, Math.round(H * 0.068));
  const padX = Math.max(10, Math.round(W * 0.02));
  const padBottom = Math.max(8, Math.round(H * 0.015));
  const y = H - barH - padBottom;

  ctx.save();
  ctx.fillStyle = 'rgba(9, 13, 24, 0.88)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(padX, y, W - padX * 2, barH, 10);
  } else {
    ctx.rect(padX, y, W - padX * 2, barH);
  }
  ctx.fill();
  ctx.stroke();

  const accentColors = {
    emerald: '#34d399',
    indigo: '#818cf8',
    cyan: '#22d3ee'
  };
  const evalColor = accentColors[evaluation.accent] || '#f8fafc';

  // Auto-scale font size cleanly relative to canvas width so labels never overlap
  const fontSize = Math.max(11, Math.min(16, Math.round(W * (compact ? 0.024 : 0.018))));
  ctx.font = `700 ${fontSize}px Inter, sans-serif`;
  ctx.textBaseline = 'middle';
  const midY = y + barH / 2;
  const innerPad = Math.max(10, Math.round(W * 0.02));

  // Left: Hip Angle
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(`HIP ${hipAngle.toFixed(1)}°`, padX + innerPad, midY);

  // Center: Knee Angle
  ctx.textAlign = 'center';
  ctx.fillStyle = '#22d3ee';
  ctx.fillText(`KNEE ${kneeAngle.toFixed(1)}°`, W / 2, midY);

  // Right: TRP 13.2 Position (short label on narrow portrait images)
  ctx.textAlign = 'right';
  // Right: Position Name (short label on narrow portrait images)
  ctx.textAlign = 'right';
  ctx.fillStyle = evalColor;
  const shapeShort = evaluation.name.replace(' Position', '');
  const rightLabel = compact ? shapeShort : evaluation.name;
  ctx.fillText(rightLabel, W - padX - innerPad, midY);
  ctx.restore();
}

// Build a standalone composite PNG canvas containing the annotated frame + Position Classification & Angle Gauges card
function buildAnnotatedExportCanvas() {
  const W = poseCanvas.width;
  const H = poseCanvas.height;

  const pts = {
    shoulder: { x: joints.shoulder.x * W, y: joints.shoulder.y * H },
    hip:      { x: joints.hip.x * W,      y: joints.hip.y * H },
    knee:     { x: joints.knee.x * W,     y: joints.knee.y * H },
    ankle:    { x: joints.ankle.x * W,    y: joints.ankle.y * H }
  };
  const hipAngle = calculateAngleDegrees(pts.shoulder, pts.hip, pts.knee);
  const kneeAngle = calculateAngleDegrees(pts.hip, pts.knee, pts.ankle);
  const evaluation = evaluateTRP13_2(hipAngle, kneeAngle);

  const scale = Math.max(0.85, Math.min(1.4, W / 780));
  const pad = Math.round(16 * scale);
  const gap = Math.round(12 * scale);
  const headerBoxH = Math.round(78 * scale);
  const gaugeBoxH = Math.round(86 * scale);
  const footerH = pad + headerBoxH + gap + gaugeBoxH + pad;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = W;
  outCanvas.height = H + footerH;
  const octx = outCanvas.getContext('2d');

  // 1. Draw the annotated frame at the top
  octx.drawImage(poseCanvas, 0, 0);

  // 2. Draw dark card background beneath the frame
  octx.fillStyle = '#0b0f19';
  octx.fillRect(0, H, W, footerH);

  octx.strokeStyle = '#1e293b';
  octx.lineWidth = Math.max(1, Math.round(1.5 * scale));
  octx.beginPath();
  octx.moveTo(0, H);
  octx.lineTo(W, H);
  octx.stroke();

  const drawCard = (x, y, w, h, fill, stroke) => {
    octx.save();
    octx.fillStyle = fill;
    octx.strokeStyle = stroke;
    octx.lineWidth = Math.max(1, Math.round(1.2 * scale));
    octx.beginPath();
    if (octx.roundRect) {
      octx.roundRect(x, y, w, h, Math.round(12 * scale));
    } else {
      octx.rect(x, y, w, h);
    }
    octx.fill();
    octx.stroke();
    octx.restore();
  };

  const accentColors = {
    emerald: '#34d399',
    indigo: '#818cf8',
    cyan: '#22d3ee'
  };
  const evalColor = accentColors[evaluation.accent] || '#f8fafc';

  // 3. Top Summary Box: Detected Position + Rule Description + Judgle Watermark
  const box1Y = H + pad;
  const boxW = W - pad * 2;
  drawCard(pad, box1Y, boxW, headerBoxH, '#090d16', '#1e293b');

  const innerX = pad + Math.round(14 * scale);
  octx.textBaseline = 'top';
  octx.textAlign = 'left';

  octx.fillStyle = '#94a3b8';
  octx.font = `600 ${Math.round(10 * scale)}px Inter, sans-serif`;
  octx.fillText('DETECTED POSITION', innerX, box1Y + Math.round(11 * scale));

  octx.fillStyle = evalColor;
  octx.font = `800 ${Math.round(21 * scale)}px Inter, sans-serif`;
  octx.fillText(evaluation.name, innerX, box1Y + Math.round(26 * scale));

  octx.fillStyle = '#94a3b8';
  octx.font = `400 ${Math.round(11 * scale)}px Inter, sans-serif`;
  octx.fillText(evaluation.desc, innerX, box1Y + Math.round(54 * scale));

  // Top-right subtle Judgle branding pill
  octx.textAlign = 'right';
  octx.fillStyle = '#64748b';
  octx.font = `700 ${Math.round(10 * scale)}px Inter, sans-serif`;
  octx.fillText('JUDGLE • 135° RULE', pad + boxW - Math.round(14 * scale), box1Y + Math.round(12 * scale));

  // 4. Bottom Two Boxes: Hip Angle & Knee Angle Gauges
  const box2Y = box1Y + headerBoxH + gap;
  const colW = (boxW - gap) / 2;

  const drawGaugeBox = (x, label, angleVal, subLabel, color) => {
    drawCard(x, box2Y, colW, gaugeBoxH, '#090d16', '#1e293b');
    const gx = x + Math.round(14 * scale);
    const gw = colW - Math.round(28 * scale);

    octx.textAlign = 'left';
    octx.textBaseline = 'top';
    octx.fillStyle = color;
    octx.font = `700 ${Math.round(10 * scale)}px Inter, sans-serif`;
    octx.fillText(label, gx, box2Y + Math.round(11 * scale));

    octx.textAlign = 'right';
    octx.fillStyle = '#64748b';
    octx.font = `500 ${Math.round(9.5 * scale)}px Inter, sans-serif`;
    octx.fillText('135° rule', x + colW - Math.round(14 * scale), box2Y + Math.round(11 * scale));

    octx.textAlign = 'left';
    octx.fillStyle = '#ffffff';
    octx.font = `800 ${Math.round(21 * scale)}px Inter, sans-serif`;
    octx.fillText(`${angleVal.toFixed(1)}°`, gx, box2Y + Math.round(26 * scale));

    octx.fillStyle = '#94a3b8';
    octx.font = `400 ${Math.round(10.5 * scale)}px Inter, sans-serif`;
    octx.fillText(subLabel, gx, box2Y + Math.round(52 * scale));

    // Progress bar
    const barY = box2Y + Math.round(70 * scale);
    const barH = Math.max(4, Math.round(5 * scale));
    octx.fillStyle = '#1e293b';
    octx.beginPath();
    if (octx.roundRect) {
      octx.roundRect(gx, barY, gw, barH, barH / 2);
    } else {
      octx.rect(gx, barY, gw, barH);
    }
    octx.fill();

    const pct = Math.max(0.02, Math.min(1, angleVal / 180));
    octx.fillStyle = color;
    octx.beginPath();
    if (octx.roundRect) {
      octx.roundRect(gx, barY, gw * pct, barH, barH / 2);
    } else {
      octx.rect(gx, barY, gw * pct, barH);
    }
    octx.fill();
  };

  drawGaugeBox(pad, 'HIP ANGLE', hipAngle, 'Upper body ↔ Thighs', '#fbbf24');
  drawGaugeBox(pad + colW + gap, 'KNEE ANGLE', kneeAngle, 'Thighs ↔ Lower legs', '#22d3ee');

  return outCanvas;
}

// Draw interior angle arc at a joint vertex
function drawAngleArc(ctx, vertex, p1, p2, color) {
  const r = 34;
  const a1 = Math.atan2(p1.y - vertex.y, p1.x - vertex.x);
  const a2 = Math.atan2(p2.y - vertex.y, p2.x - vertex.x);

  let diff = a2 - a1;
  while (diff <= -Math.PI) diff += Math.PI * 2;
  while (diff > Math.PI) diff -= Math.PI * 2;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(vertex.x, vertex.y);
  ctx.arc(vertex.x, vertex.y, r, a1, a1 + diff, diff < 0);
  ctx.closePath();
  ctx.fillStyle = color.replace('1)', '0.18)');
  ctx.fill();

  ctx.beginPath();
  ctx.arc(vertex.x, vertex.y, r, a1, a1 + diff, diff < 0);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5 / viewZoom;
  ctx.stroke();
  ctx.restore();
}

// Project the 135° limit (JudgleRules.POSITION_LIMIT) with Hip and Knee pinned in place
function drawThresholdGuides(ctx, pts) {
  const { shoulder, hip, knee, ankle } = pts;
  const targetRad = (JudgleRules.POSITION_LIMIT * Math.PI) / 180;

  // 1. Straight (135° limit): Pin Hip & Knee, project Shoulder ray at the limit from Thigh (Hip -> Knee)
  const thighVx = knee.x - hip.x;
  const thighVy = knee.y - hip.y;
  const torsoLen = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y);
  const thighAngle = Math.atan2(thighVy, thighVx);

  const torsoVx = shoulder.x - hip.x;
  const torsoVy = shoulder.y - hip.y;
  const crossHip = thighVx * torsoVy - thighVy * torsoVx;
  const hipSign = crossHip >= 0 ? 1 : -1;

  const targetShoulderAngle = thighAngle + hipSign * targetRad;
  const targetShoulder = {
    x: hip.x + Math.cos(targetShoulderAngle) * torsoLen,
    y: hip.y + Math.sin(targetShoulderAngle) * torsoLen
  };

  // 2. Pike (135° limit): Pin Hip & Knee, project Ankle ray at the limit from Thigh (Knee -> Hip)
  const revThighVx = hip.x - knee.x;
  const revThighVy = hip.y - knee.y;
  const calfLen = Math.hypot(ankle.x - knee.x, ankle.y - knee.y);
  const revThighAngle = Math.atan2(revThighVy, revThighVx);

  // Because revThigh points opposite to thigh, using +hipSign bends the lower leg naturally backward (hamstring flexion)
  const targetAnkleAngle = revThighAngle + hipSign * targetRad;
  const targetAnkle = {
    x: knee.x + Math.cos(targetAnkleAngle) * calfLen,
    y: knee.y + Math.sin(targetAnkleAngle) * calfLen
  };

  const drawGuideVector = (origin, target, color) => {
    ctx.save();
    ctx.setLineDash([7 / viewZoom, 5 / viewZoom]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 / viewZoom;
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(target.x, target.y, 5 / viewZoom, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  };

  drawGuideVector(hip, targetShoulder, '#34d399');
  drawGuideVector(knee, targetAnkle, '#22d3ee');
}

// Generate a clean synthetic gymnast backdrop & sample silhouette for instant testing
function loadSampleSilhouette() {
  cleanupVideoState();
  exitQuizMode();
  isDemoMode = true;
  isFromVideoFrame = false;
  rawLandmarks = null;
  customRoiBox = null;
  isDrawingBoxMode = false;
  silhouetteToggle.checked = true;
  resetViewport();
  const W = 900;
  const H = 640;
  const off = document.createElement('canvas');
  off.width = W;
  off.height = H;
  const octx = off.getContext('2d');

  const grad = octx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1e293b');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, W, H);

  octx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  octx.lineWidth = 1;
  for (let x = 0; x < W; x += 45) {
    octx.beginPath(); octx.moveTo(x, 0); octx.lineTo(x, H); octx.stroke();
  }
  for (let y = 0; y < H; y += 45) {
    octx.beginPath(); octx.moveTo(0, y); octx.lineTo(W, y); octx.stroke();
  }

  octx.fillStyle = '#334155';
  octx.fillRect(120, 560, 660, 14);
  octx.fillStyle = '#6366f1';
  octx.fillRect(220, 556, 460, 6);

  joints = {
    shoulder: { x: 0.37, y: 0.25 },
    hip:      { x: 0.44, y: 0.49 },
    knee:     { x: 0.62, y: 0.43 },
    ankle:    { x: 0.78, y: 0.50 }
  };
  initialJointsSnapshot = JSON.parse(JSON.stringify(joints));

  currentImage = off;
  poseCanvas.width = W;
  poseCanvas.height = H;
  emptyState.classList.add('hidden');
  poseCanvas.classList.remove('hidden');
  setToolbarActionsVisible(true);
  setAiOptionsVisible(false);
  resetJointsBtn.disabled = false;
  clearImageBtn.disabled = false;
  setViewportControlsEnabled(true);

  confidenceBadge.textContent = 'Sample Silhouette (Interactive)';
  confidenceBadge.className = 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30';

  renderScene();
}

// Judging Quiz Mode: Generate random aerial silhouettes (Straight, Pike, Tuck) & test user recognition
function exitQuizMode() {
  isQuizMode = false;
  isQuizRevealed = false;
  isQuizSilhouetteHidden = false;
  if (quizFlashTimerId) {
    clearTimeout(quizFlashTimerId);
    quizFlashTimerId = null;
  }
  replayFlashBtn.classList.add('hidden');
  quizOverlayBar.classList.add('hidden');
}

function triggerQuizFlash() {
  if (quizFlashTimerId) {
    clearTimeout(quizFlashTimerId);
    quizFlashTimerId = null;
  }
  isQuizSilhouetteHidden = false;
  if (quizFlashDurationMs > 0) {
    replayFlashBtn.classList.remove('hidden');
    quizFlashTimerId = setTimeout(() => {
      if (isQuizMode && !isQuizRevealed) {
        isQuizSilhouetteHidden = true;
        renderScene();
      }
    }, quizFlashDurationMs);
  } else {
    replayFlashBtn.classList.add('hidden');
  }
  renderScene();
}

function startNextQuizQuestion() {
  cleanupVideoState();
  isDemoMode = true;
  isQuizMode = true;
  isQuizRevealed = false;
  isFromVideoFrame = false;
  rawLandmarks = null;
  customRoiBox = null;
  isDrawingBoxMode = false;
  silhouetteToggle.checked = true;
  resetViewport();

  const W = 900;
  const H = 640;
  const off = document.createElement('canvas');
  off.width = W;
  off.height = H;
  const octx = off.getContext('2d');

  const grad = octx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1e293b');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, W, H);

  octx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  octx.lineWidth = 1;
  for (let x = 0; x < W; x += 45) {
    octx.beginPath(); octx.moveTo(x, 0); octx.lineTo(x, H); octx.stroke();
  }
  for (let y = 0; y < H; y += 45) {
    octx.beginPath(); octx.moveTo(0, y); octx.lineTo(W, y); octx.stroke();
  }

  // Randomly pick target category (Straight, Pike, or Tuck) including realistic borderline angles near 135°
  const categories = ['13.2.1', '13.2.2', '13.2.3'];
  const targetCat = categories[Math.floor(Math.random() * categories.length)];
  const randInt = (min, max) => Math.floor(min + Math.random() * (max - min + 1));
  const isBorderlineMode = quizBorderlineToggle.checked;
  isCurrentQuizBorderline = isBorderlineMode;

  let hipDeg, kneeDeg;
  if (isBorderlineMode) {
    // Knife-edge stress test: place the deciding joint within integer 130°–140° around the 135° threshold
    if (targetCat === '13.2.1') {
      hipDeg = randInt(136, 140);
      kneeDeg = randInt(158, 179);
    } else if (targetCat === '13.2.2') {
      hipDeg = randInt(130, 135);
      kneeDeg = randInt(136, 176);
    } else {
      // Tuck borderline: either hip is clearly ≤135° and knee is borderline ≤135°, or both are borderline ≤135°
      if (Math.random() < 0.5) {
        hipDeg = randInt(85, 130);
        kneeDeg = randInt(130, 135);
      } else {
        hipDeg = randInt(130, 135);
        kneeDeg = randInt(130, 135);
      }
    }
  } else {
    if (targetCat === '13.2.1') {
      hipDeg = randInt(139, 178);
      kneeDeg = randInt(158, 179);
    } else if (targetCat === '13.2.2') {
      hipDeg = randInt(50, 131);
      kneeDeg = randInt(145, 178);
    } else {
      hipDeg = randInt(50, 128);
      kneeDeg = randInt(48, 128);
    }
  }

  const torsoLen = 150;
  const thighLen = 142;
  const calfLen = 138;
  const flipDir = Math.random() < 0.5 ? 1 : -1;

  // Build anatomically natural pose in local space (torso up, thigh forward by flipDir, calf bending backward)
  const hipPx = { x: 0, y: 0 };
  const shoulderPx = { x: 0, y: -torsoLen };
  const hipRad = (hipDeg * Math.PI) / 180;
  const kneePx = {
    x: hipPx.x + flipDir * Math.sin(hipRad) * thighLen,
    y: hipPx.y - Math.cos(hipRad) * thighLen
  };

  // Vector from knee -> hip; rotating by (-flipDir * kneeDeg) bends the calf naturally behind the thigh
  const revThighAngle = Math.atan2(hipPx.y - kneePx.y, hipPx.x - kneePx.x);
  const kneeRad = (kneeDeg * Math.PI) / 180;
  const ankleAngle = revThighAngle - flipDir * kneeRad;
  const anklePx = {
    x: kneePx.x + Math.cos(ankleAngle) * calfLen,
    y: kneePx.y + Math.sin(ankleAngle) * calfLen
  };

  // Random aerial somersault rotation
  const rotRad = (randInt(-180, 180) * Math.PI) / 180;
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  const rotPt = (pt) => ({
    x: pt.x * cosR - pt.y * sinR,
    y: pt.x * sinR + pt.y * cosR
  });

  const rShoulder = rotPt(shoulderPx);
  const rHip = rotPt(hipPx);
  const rKnee = rotPt(kneePx);
  const rAnkle = rotPt(anklePx);

  // Compute full-body outer bounds (including head, reaching arm & pointed toes) so nothing ever clips
  const tUx = (rShoulder.x - rHip.x) / torsoLen;
  const tUy = (rShoulder.y - rHip.y) / torsoLen;
  const cUx = (rAnkle.x - rKnee.x) / calfLen;
  const cUy = (rAnkle.y - rKnee.y) / calfLen;

  const headExtent = {
    x: rShoulder.x + tUx * (22 * 1.45 + 22),
    y: rShoulder.y + tUy * (22 * 1.45 + 22)
  };
  const armExtent = {
    x: rShoulder.x + tUx * (torsoLen * 0.35) + cUx * (torsoLen * 0.45),
    y: rShoulder.y + tUy * (torsoLen * 0.35) + cUy * (torsoLen * 0.45)
  };
  const toeExtent = {
    x: rAnkle.x + cUx * (calfLen * 0.28),
    y: rAnkle.y + cUy * (calfLen * 0.28)
  };

  const allPts = [rShoulder, rHip, rKnee, rAnkle, headExtent, armExtent, toeExtent];
  const padMargin = 48;
  const minX = Math.min(...allPts.map(p => p.x)) - padMargin;
  const maxX = Math.max(...allPts.map(p => p.x)) + padMargin;
  const minY = Math.min(...allPts.map(p => p.y)) - padMargin;
  const maxY = Math.max(...allPts.map(p => p.y)) + padMargin;

  const boxW = Math.max(1, maxX - minX);
  const boxH = Math.max(1, maxY - minY);

  currentImage = off;
  poseCanvas.width = W;
  poseCanvas.height = H;
  emptyState.classList.add('hidden');
  poseCanvas.classList.remove('hidden');
  setToolbarActionsVisible(true);
  setAiOptionsVisible(false);
  resetJointsBtn.disabled = true;
  clearImageBtn.disabled = false;
  setViewportControlsEnabled(true);

  // Show Quiz Bar in Guessing Mode first so we can measure its exact rendered height
  quizOverlayBar.classList.remove('hidden');
  quizChoicesGroup.classList.remove('hidden');
  quizNextGroup.classList.add('hidden');
  const modePrefix = isBorderlineMode ? 'Borderline (130°–140°) — ' : '';
  quizPromptText.textContent = quizFlashDurationMs > 0
    ? `${modePrefix}Flash (${(quizFlashDurationMs / 1000).toFixed(1)}s) — Judge position:`
    : `${modePrefix}Judge this silhouette position:`;
  quizPromptText.className = 'text-xs sm:text-sm font-medium text-slate-200';
  const edgeText = quizScore.borderlineTotal > 0
    ? ` • Edge: ${quizScore.borderlineCorrect}/${quizScore.borderlineTotal}`
    : '';
  quizScoreBadge.textContent = `Score: ${quizScore.correct}/${quizScore.total}${edgeText}`;

  // Measure actual rendered height of the bottom quiz bar relative to the canvas so the silhouette never overlaps it
  const canvasRect = poseCanvas.getBoundingClientRect();
  const barRect = quizOverlayBar.getBoundingClientRect();
  const canvasScaleY = canvasRect.height > 0 ? (H / canvasRect.height) : 1;
  const measuredBarCanvasH = barRect.height > 0
    ? (barRect.height + 24) * canvasScaleY
    : (window.innerWidth < 640 ? 220 : 145);

  const safeTop = 36;
  const safeBottom = H - 36;
  const availW = W - 84;
  const availH = safeBottom - safeTop;
  const fitScale = Math.min(1.15, availW / boxW, availH / boxH);

  const offsetX = W / 2 - ((minX + maxX) / 2) * fitScale;
  const offsetY = (safeTop + safeBottom) / 2 - ((minY + maxY) / 2) * fitScale;

  // Uniform transform without per-joint clamping so generated limb lengths & angles stay exact
  const toNorm = (p) => ({
    x: (p.x * fitScale + offsetX) / W,
    y: (p.y * fitScale + offsetY) / H
  });

  joints = {
    shoulder: toNorm(rShoulder),
    hip:      toNorm(rHip),
    knee:     toNorm(rKnee),
    ankle:    toNorm(rAnkle)
  };
  initialJointsSnapshot = JSON.parse(JSON.stringify(joints));

  confidenceBadge.textContent = isBorderlineMode ? 'Borderline Quiz (Hidden)' : 'Judging Quiz (Hidden)';
  confidenceBadge.className = 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30';

  triggerQuizFlash();
}

function submitQuizGuess(guessedCode) {
  if (!isQuizMode || isQuizRevealed || !joints.hip) return;
  isQuizRevealed = true;
  isQuizSilhouetteHidden = false;
  if (quizFlashTimerId) {
    clearTimeout(quizFlashTimerId);
    quizFlashTimerId = null;
  }
  replayFlashBtn.classList.add('hidden');

  const W = poseCanvas.width;
  const H = poseCanvas.height;
  const pts = {
    shoulder: { x: joints.shoulder.x * W, y: joints.shoulder.y * H },
    hip:      { x: joints.hip.x * W,      y: joints.hip.y * H },
    knee:     { x: joints.knee.x * W,     y: joints.knee.y * H },
    ankle:    { x: joints.ankle.x * W,    y: joints.ankle.y * H }
  };

  const hipAngle = Math.round(calculateAngleDegrees(pts.shoulder, pts.hip, pts.knee));
  const kneeAngle = Math.round(calculateAngleDegrees(pts.hip, pts.knee, pts.ankle));
  const actual = evaluateTRP13_2(hipAngle, kneeAngle);
  const isCorrect = guessedCode === actual.code;

  quizScore.total += 1;
  if (isCorrect) quizScore.correct += 1;
  if (isCurrentQuizBorderline) {
    quizScore.borderlineTotal += 1;
    if (isCorrect) quizScore.borderlineCorrect += 1;
  }

  quizChoicesGroup.classList.add('hidden');
  quizNextGroup.classList.remove('hidden');
  const edgeText = quizScore.borderlineTotal > 0
    ? ` • Edge: ${quizScore.borderlineCorrect}/${quizScore.borderlineTotal}`
    : '';
  quizScoreBadge.textContent = `Score: ${quizScore.correct}/${quizScore.total}${edgeText}`;

  if (isCorrect) {
    quizPromptText.textContent = `Correct! ${actual.name}`;
    quizPromptText.className = 'text-xs sm:text-sm font-bold text-emerald-400';
    quizFeedbackPill.textContent = `✓ ${actual.name.replace(' Position', '')} (${hipAngle}° / ${kneeAngle}°)`;
    quizFeedbackPill.className = 'text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
  } else {
    quizPromptText.textContent = `Actual: ${actual.name}`;
    quizPromptText.className = 'text-xs sm:text-sm font-bold text-rose-400';
    quizFeedbackPill.textContent = `✕ ${actual.name.replace(' Position', '')} (${hipAngle}° / ${kneeAngle}°)`;
    quizFeedbackPill.className = 'text-xs font-bold px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40';
  }

  confidenceBadge.textContent = isCorrect ? `Quiz • ${actual.name.replace(' Position', '')}` : `Quiz • ${actual.name.replace(' Position', '')}`;
  confidenceBadge.className = isCorrect
    ? 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
    : 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30';

  renderScene();
}

// Main Render Loop (Canvas + Side Panel Readouts)
function renderScene() {
  if (!currentImage) return;
  const W = poseCanvas.width;
  const H = poseCanvas.height;

  ctx.clearRect(0, 0, W, H);

  // Apply Pan & Zoom Transform for image, silhouette, and skeleton
  ctx.save();
  ctx.translate(viewPanX, viewPanY);
  ctx.scale(viewZoom, viewZoom);

  ctx.drawImage(currentImage, 0, 0, W, H);

  // Show Custom Bounding Box or Top-ROI boundary line when AI Focus is restricted
  if (!isDemoMode && customRoiBox) {
    const bx = customRoiBox.x * W;
    const by = customRoiBox.y * H;
    const bw = customRoiBox.w * W;
    const bh = customRoiBox.h * H;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.rect(bx, by, bw, bh);
    ctx.fill('evenodd');

    ctx.setLineDash([7 / viewZoom, 5 / viewZoom]);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.lineWidth = 2 / viewZoom;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.setLineDash([]);

    const tagFont = Math.max(10, Math.round(11 / viewZoom));
    ctx.font = `600 ${tagFont}px Inter, sans-serif`;
    ctx.fillStyle = 'rgba(52, 211, 153, 0.95)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Custom Athlete Box', bx + 4 / viewZoom, Math.max(tagFont + 4, by - 4 / viewZoom));
    ctx.restore();
  } else if (!isDemoMode && activeCropRatio < 1.0) {
    const cropY = H * activeCropRatio;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.fillRect(0, cropY, W, H - cropY);

    ctx.setLineDash([8 / viewZoom, 6 / viewZoom]);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
    ctx.lineWidth = 1.5 / viewZoom;
    ctx.beginPath();
    ctx.moveTo(0, cropY);
    ctx.lineTo(W, cropY);
    ctx.stroke();
    ctx.setLineDash([]);

    const tagFont = Math.max(10, Math.round(11 / viewZoom));
    ctx.font = `600 ${tagFont}px Inter, sans-serif`;
    ctx.fillStyle = 'rgba(52, 211, 153, 0.9)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`Pose Focus Zone (Top ${Math.round(activeCropRatio * 100)}%)`, 10 / viewZoom, cropY - 5 / viewZoom);
    ctx.restore();
  }

  if (!joints.hip) {
    ctx.restore();
    return;
  }

  const pts = {
    shoulder: { x: joints.shoulder.x * W, y: joints.shoulder.y * H },
    hip:      { x: joints.hip.x * W,      y: joints.hip.y * H },
    knee:     { x: joints.knee.x * W,     y: joints.knee.y * H },
    ankle:    { x: joints.ankle.x * W,    y: joints.ankle.y * H }
  };

  const hideSilhouetteAfterFlash = isQuizMode && !isQuizRevealed && isQuizSilhouetteHidden;

  // Draw articulated silhouette that bends/stretches with the joints (unless hidden after flash timer expires)
  if (silhouetteToggle.checked && !hideSilhouetteAfterFlash) {
    drawArticulatedSilhouette(ctx, pts, !isDemoMode);
  } else if (hideSilhouetteAfterFlash) {
    ctx.save();
    ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
    ctx.font = `700 ${Math.max(16, Math.round(22 / viewZoom))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FLASH COMPLETE', W / 2, (H - 70) / 2 - 14);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.font = `500 ${Math.max(12, Math.round(14 / viewZoom))}px Inter, sans-serif`;
    ctx.fillText('Select Straight, Pike, or Tuck below to reveal', W / 2, (H - 70) / 2 + 16);
    ctx.restore();
  }

  // Compute TRP 13.2 Angles
  const hipAngle = calculateAngleDegrees(pts.shoulder, pts.hip, pts.knee);
  const kneeAngle = calculateAngleDegrees(pts.hip, pts.knee, pts.ankle);
  const hideAnswersForQuiz = isQuizMode && !isQuizRevealed;

  if (!hideAnswersForQuiz) {
    // Draw Angle Arcs at Hip and Knee Vertices
    drawAngleArc(ctx, pts.hip, pts.shoulder, pts.knee, 'rgba(251, 191, 36, 1)');
    drawAngleArc(ctx, pts.knee, pts.hip, pts.ankle, 'rgba(34, 211, 238, 1)');

    // Draw Wireframe Bone Segments
    const segments = [
      [pts.shoulder, pts.hip],
      [pts.hip, pts.knee],
      [pts.knee, pts.ankle]
    ];

    ctx.save();
    ctx.lineCap = 'round';
    // Outer dark contrast stroke
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 8 / viewZoom;
    segments.forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });

    // Inner bright wireframe line
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3.5 / viewZoom;
    segments.forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });
    ctx.restore();

    // Draw optional 135° Straight & Pike threshold guide vectors
    if (thresholdGuidesToggle.checked) {
      drawThresholdGuides(ctx, pts);
    }
  }

  ctx.restore(); // Restore to screen-space canvas coordinates for crisp joint handles

  // Draw optional Code of Points Clock Reference Overlay in screen space so zooming never lags or clips labels
  if (clockOverlayToggle.checked && !isQuizMode) {
    const hipScreen = { x: pts.hip.x * viewZoom + viewPanX, y: pts.hip.y * viewZoom + viewPanY };
    drawClockReferenceOverlay(ctx, hipScreen, W, H);
  }

  if (hideAnswersForQuiz) {
    // Mask sidebar angle readouts until the user locks in their guess
    hipAngleValue.textContent = '??.?°';
    hipAngleBar.style.width = '0%';
    kneeAngleValue.textContent = '??.?°';
    kneeAngleBar.style.width = '0%';
    shapeTitle.textContent = 'Make Your Call';
    shapeTitle.className = 'text-2xl font-extrabold tracking-tight text-amber-300';
    shapeSubtitle.textContent = 'Select Straight, Pike, or Tuck on the canvas to reveal the joint angles.';

    [ruleStraightCard, rulePikeCard, ruleTuckCard].forEach(c => {
      c.className = 'p-3.5 rounded-xl border border-slate-800 bg-slate-950/60 transition-all';
    });
    [ruleStraightTag, rulePikeTag, ruleTuckTag].forEach(t => t.classList.add('hidden'));
    return;
  }

  // Draw Joint Center Handles (Shoulder, Hip, Knee, Ankle) in screen space
  Object.entries(pts).forEach(([key, pt]) => {
    const sx = pt.x * viewZoom + viewPanX;
    const sy = pt.y * viewZoom + viewPanY;
    const meta = JOINT_META[key];
    const isActive = draggingJointKey === key || hoveredJointKey === key;
    const radius = isActive ? 12 : 9;

    // Translucent grab zone indicator so user can see generous hit target
    ctx.beginPath();
    ctx.arc(sx, sy, isActive ? 24 : 18, 0, Math.PI * 2);
    ctx.fillStyle = meta.ring;
    ctx.fill();

    // Main joint circle
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fillStyle = meta.color;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    // Exact center precision crosshair dot
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
  });

  // Evaluate TRP 13.2 & Draw Bottom Canvas Angle HUD (skip when quiz bar occupies bottom of canvas)
  const evaluation = evaluateTRP13_2(hipAngle, kneeAngle);
  if (!isQuizMode) {
    drawBottomAngleHUD(ctx, W, H, hipAngle, kneeAngle, evaluation);
  }

  // Update Sidebar Readout Cards
  const fmtAngle = (val) => isQuizMode ? `${Math.round(val)}°` : `${val.toFixed(1)}°`;
  hipAngleValue.textContent = fmtAngle(hipAngle);
  hipAngleBar.style.width = `${Math.min(100, (hipAngle / 180) * 100)}%`;

  kneeAngleValue.textContent = fmtAngle(kneeAngle);
  kneeAngleBar.style.width = `${Math.min(100, (kneeAngle / 180) * 100)}%`;

  shapeTitle.textContent = evaluation.name;
  shapeSubtitle.textContent = evaluation.desc;

  const accentMap = {
    emerald: 'text-emerald-400',
    indigo: 'text-indigo-400',
    cyan: 'text-cyan-400'
  };
  shapeTitle.className = `text-2xl font-extrabold tracking-tight ${accentMap[evaluation.accent]}`;

  // Highlight matching TRP 13.2 rule card
  const resetRuleStyle = (card, tag) => {
    card.className = 'p-3.5 rounded-xl border border-slate-800 bg-slate-950/60 transition-all';
    tag.classList.add('hidden');
  };
  resetRuleStyle(ruleStraightCard, ruleStraightTag);
  resetRuleStyle(rulePikeCard, rulePikeTag);
  resetRuleStyle(ruleTuckCard, ruleTuckTag);

  if (evaluation.code === '13.2.1') {
    ruleStraightCard.className = 'p-3.5 rounded-xl border border-emerald-500/50 bg-emerald-950/25 transition-all';
    ruleStraightTag.classList.remove('hidden');
  } else if (evaluation.code === '13.2.2') {
    rulePikeCard.className = 'p-3.5 rounded-xl border border-indigo-500/50 bg-indigo-950/25 transition-all';
    rulePikeTag.classList.remove('hidden');
  } else {
    ruleTuckCard.className = 'p-3.5 rounded-xl border border-cyan-500/50 bg-cyan-950/25 transition-all';
    ruleTuckTag.classList.remove('hidden');
  }
}

// Convert client screen coordinates to normalized image coordinates [0..1] accounting for pan & zoom
function clientToNormalizedImage(clientX, clientY) {
  const rect = poseCanvas.getBoundingClientRect();
  const canvasX = ((clientX - rect.left) / rect.width) * poseCanvas.width;
  const canvasY = ((clientY - rect.top) / rect.height) * poseCanvas.height;
  const imgX = (canvasX - viewPanX) / viewZoom;
  const imgY = (canvasY - viewPanY) / viewZoom;
  return {
    x: Math.max(0.01, Math.min(0.99, imgX / poseCanvas.width)),
    y: Math.max(0.01, Math.min(0.99, imgY / poseCanvas.height))
  };
}

// Generous screen-pixel hit radius so users grab joint handles cleanly without accidentally panning
function findNearestJoint(clientX, clientY, isTouch = false) {
  if (!joints.hip) return null;
  const rect = poseCanvas.getBoundingClientRect();
  const scaleX = poseCanvas.width / rect.width;
  const scaleY = poseCanvas.height / rect.height;
  const pointerCanvasX = (clientX - rect.left) * scaleX;
  const pointerCanvasY = (clientY - rect.top) * scaleY;

  let closestKey = null;
  let minDist = (isTouch ? 72 : 56) * scaleX;

  Object.entries(joints).forEach(([key, normPt]) => {
    const jx = normPt.x * poseCanvas.width * viewZoom + viewPanX;
    const jy = normPt.y * poseCanvas.height * viewZoom + viewPanY;
    const d = Math.hypot(jx - pointerCanvasX, jy - pointerCanvasY);
    if (d < minDist) {
      minDist = d;
      closestKey = key;
    }
  });
  return closestKey;
}

// Helper for two-finger pinch distance (in screen px) and midpoint (in canvas px)
function getTouchMetrics(touches) {
  const rect = poseCanvas.getBoundingClientRect();
  const scaleX = poseCanvas.width / rect.width;
  const scaleY = poseCanvas.height / rect.height;
  const screenDx = touches[1].clientX - touches[0].clientX;
  const screenDy = touches[1].clientY - touches[0].clientY;
  const x1 = (touches[0].clientX - rect.left) * scaleX;
  const y1 = (touches[0].clientY - rect.top) * scaleY;
  const x2 = (touches[1].clientX - rect.left) * scaleX;
  const y2 = (touches[1].clientY - rect.top) * scaleY;
  return {
    dist: Math.hypot(screenDx, screenDy),
    midCanvas: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }
  };
}

// Zoom centered on a specific canvas coordinate
function applyZoomAtPoint(newZoom, canvasPivotX, canvasPivotY) {
  const clamped = Math.max(0.5, Math.min(4.0, newZoom));
  const worldX = (canvasPivotX - viewPanX) / viewZoom;
  const worldY = (canvasPivotY - viewPanY) / viewZoom;
  viewZoom = clamped;
  viewPanX = canvasPivotX - worldX * viewZoom;
  viewPanY = canvasPivotY - worldY * viewZoom;
  zoomLevelLabel.textContent = `${Math.round(viewZoom * 100)}%`;
  renderScene();
}

// Mouse Wheel Zoom
poseCanvas.addEventListener('wheel', (e) => {
  if (!currentImage) return;
  e.preventDefault();
  const rect = poseCanvas.getBoundingClientRect();
  const cx = ((e.clientX - rect.left) / rect.width) * poseCanvas.width;
  const cy = ((e.clientY - rect.top) / rect.height) * poseCanvas.height;
  const factor = e.deltaY < 0 ? 1.15 : 0.87;
  applyZoomAtPoint(viewZoom * factor, cx, cy);
}, { passive: false });

// Mouse Events
poseCanvas.addEventListener('mousedown', (e) => {
  if (!currentImage) return;
  if (isDrawingBoxMode) {
    boxDragStartNorm = clientToNormalizedImage(e.clientX, e.clientY);
    customRoiBox = { x: boxDragStartNorm.x, y: boxDragStartNorm.y, w: 0.01, h: 0.01 };
    renderScene();
    return;
  }
  const hitKey = findNearestJoint(e.clientX, e.clientY, false);
  if (hitKey) {
    draggingJointKey = hitKey;
    poseCanvas.style.cursor = 'grabbing';
  } else {
    isPanningCanvas = true;
    panStartClient = { x: e.clientX, y: e.clientY };
    panStartOffset = { x: viewPanX, y: viewPanY };
    poseCanvas.style.cursor = 'move';
  }
});

window.addEventListener('mousemove', (e) => {
  if (!currentImage) return;
  if (isDrawingBoxMode && boxDragStartNorm) {
    const cur = clientToNormalizedImage(e.clientX, e.clientY);
    customRoiBox = {
      x: Math.min(boxDragStartNorm.x, cur.x),
      y: Math.min(boxDragStartNorm.y, cur.y),
      w: Math.max(0.04, Math.abs(cur.x - boxDragStartNorm.x)),
      h: Math.max(0.04, Math.abs(cur.y - boxDragStartNorm.y))
    };
    renderScene();
    return;
  }
  if (draggingJointKey) {
    joints[draggingJointKey] = clientToNormalizedImage(e.clientX, e.clientY);
    renderScene();
  } else if (isPanningCanvas) {
    const rect = poseCanvas.getBoundingClientRect();
    const scaleX = poseCanvas.width / rect.width;
    const scaleY = poseCanvas.height / rect.height;
    viewPanX = panStartOffset.x + (e.clientX - panStartClient.x) * scaleX;
    viewPanY = panStartOffset.y + (e.clientY - panStartClient.y) * scaleY;
    renderScene();
  } else {
    const prevHover = hoveredJointKey;
    hoveredJointKey = isDrawingBoxMode ? null : findNearestJoint(e.clientX, e.clientY, false);
    poseCanvas.style.cursor = isDrawingBoxMode ? 'crosshair' : (hoveredJointKey ? 'grab' : 'crosshair');
    if (prevHover !== hoveredJointKey) renderScene();
  }
});

window.addEventListener('mouseup', async () => {
  if (isDrawingBoxMode && boxDragStartNorm) {
    boxDragStartNorm = null;
    isDrawingBoxMode = false;
    drawBoxBtn.className = 'px-2 py-1 rounded-md font-semibold bg-emerald-600 text-white transition';
    if (!isDemoMode) {
      await runPoseDetectionOnCurrentImage();
    } else {
      renderScene();
    }
    return;
  }
  draggingJointKey = null;
  isPanningCanvas = false;
  if (currentImage) {
    poseCanvas.style.cursor = hoveredJointKey ? 'grab' : 'crosshair';
  }
});

// Touch Events (1-finger Joint Drag / Pan, 2-finger Pinch-to-Zoom)
poseCanvas.addEventListener('touchstart', (e) => {
  if (!currentImage) return;
  e.preventDefault();
  if (isDrawingBoxMode && e.touches.length === 1) {
    const t = e.touches[0];
    boxDragStartNorm = clientToNormalizedImage(t.clientX, t.clientY);
    customRoiBox = { x: boxDragStartNorm.x, y: boxDragStartNorm.y, w: 0.01, h: 0.01 };
    renderScene();
    return;
  }
  if (e.touches.length === 2) {
    draggingJointKey = null;
    isPanningCanvas = false;
    const { dist, midCanvas } = getTouchMetrics(e.touches);
    pinchStartDist = Math.max(10, dist);
    pinchStartZoom = viewZoom;
    pinchStartMidCanvas = midCanvas;
    pinchStartPan = { x: viewPanX, y: viewPanY };
  } else if (e.touches.length === 1) {
    const t = e.touches[0];
    const hitKey = findNearestJoint(t.clientX, t.clientY, true);
    if (hitKey) {
      draggingJointKey = hitKey;
      isPanningCanvas = false;
    } else {
      draggingJointKey = null;
      isPanningCanvas = true;
      panStartClient = { x: t.clientX, y: t.clientY };
      panStartOffset = { x: viewPanX, y: viewPanY };
    }
  }
}, { passive: false });

poseCanvas.addEventListener('touchmove', (e) => {
  if (!currentImage) return;
  e.preventDefault();
  if (isDrawingBoxMode && boxDragStartNorm && e.touches.length === 1) {
    const t = e.touches[0];
    const cur = clientToNormalizedImage(t.clientX, t.clientY);
    customRoiBox = {
      x: Math.min(boxDragStartNorm.x, cur.x),
      y: Math.min(boxDragStartNorm.y, cur.y),
      w: Math.max(0.04, Math.abs(cur.x - boxDragStartNorm.x)),
      h: Math.max(0.04, Math.abs(cur.y - boxDragStartNorm.y))
    };
    renderScene();
    return;
  }
  if (e.touches.length === 2) {
    const { dist, midCanvas } = getTouchMetrics(e.touches);
    if (pinchStartDist < 10) {
      pinchStartDist = Math.max(10, dist);
      pinchStartZoom = viewZoom;
      pinchStartMidCanvas = midCanvas;
      pinchStartPan = { x: viewPanX, y: viewPanY };
      return;
    }
    const scaleRatio = dist / pinchStartDist;
    const newZoom = Math.max(0.5, Math.min(4.0, pinchStartZoom * scaleRatio));
    const worldX = (pinchStartMidCanvas.x - pinchStartPan.x) / pinchStartZoom;
    const worldY = (pinchStartMidCanvas.y - pinchStartPan.y) / pinchStartZoom;
    viewZoom = newZoom;
    viewPanX = midCanvas.x - worldX * viewZoom;
    viewPanY = midCanvas.y - worldY * viewZoom;
    zoomLevelLabel.textContent = `${Math.round(viewZoom * 100)}%`;
    renderScene();
  } else if (e.touches.length === 1) {
    const t = e.touches[0];
    if (draggingJointKey) {
      joints[draggingJointKey] = clientToNormalizedImage(t.clientX, t.clientY);
      renderScene();
    } else if (isPanningCanvas) {
      const rect = poseCanvas.getBoundingClientRect();
      const scaleX = poseCanvas.width / rect.width;
      const scaleY = poseCanvas.height / rect.height;
      viewPanX = panStartOffset.x + (t.clientX - panStartClient.x) * scaleX;
      viewPanY = panStartOffset.y + (t.clientY - panStartClient.y) * scaleY;
      renderScene();
    }
  }
}, { passive: false });

poseCanvas.addEventListener('touchend', async (e) => {
  if (isDrawingBoxMode && boxDragStartNorm && e.touches.length === 0) {
    boxDragStartNorm = null;
    isDrawingBoxMode = false;
    drawBoxBtn.className = 'px-2 py-1 rounded-md font-semibold bg-emerald-600 text-white transition';
    if (!isDemoMode) {
      await runPoseDetectionOnCurrentImage();
    } else {
      renderScene();
    }
    return;
  }
  if (e.touches.length < 2) {
    pinchStartDist = 0;
  }
  if (e.touches.length === 0) {
    draggingJointKey = null;
    isPanningCanvas = false;
  } else if (e.touches.length === 1) {
    const t = e.touches[0];
    draggingJointKey = null;
    isPanningCanvas = true;
    panStartClient = { x: t.clientX, y: t.clientY };
    panStartOffset = { x: viewPanX, y: viewPanY };
  }
});

// File Upload & Drag-and-Drop Handlers
imageUpload.addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) {
    processUploadedFile(e.target.files[0]);
  }
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('border-indigo-500', 'bg-indigo-950/20');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('border-indigo-500', 'bg-indigo-950/20');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('border-indigo-500', 'bg-indigo-950/20');
  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
    processUploadedFile(e.dataTransfer.files[0]);
  }
});

// Video Scrubber Controls
sourceVideo.addEventListener('loadedmetadata', () => {
  videoScrubber.max = sourceVideo.duration || 100;
  videoScrubber.value = 0;
  videoTimeLabel.textContent = '0.00s';
  sourceVideo.playbackRate = currentPlaybackRate;
});

speedButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    speedButtons.forEach(b => {
      b.className = 'speed-btn px-1.5 py-1 rounded-md text-[11px] font-mono font-medium text-slate-300 hover:text-white transition';
    });
    btn.className = 'speed-btn px-1.5 py-1 rounded-md text-[11px] font-mono font-semibold bg-indigo-600 text-white transition';
    currentPlaybackRate = parseFloat(btn.dataset.speed);
    sourceVideo.playbackRate = currentPlaybackRate;
  });
});

function stepVideoByFrames(frameDelta) {
  if (videoStage.classList.contains('hidden') || !sourceVideo.duration) return;
  sourceVideo.pause();
  videoPlayPauseBtn.textContent = 'Play';
  const stepSec = frameDelta * (1 / 30);
  sourceVideo.currentTime = Math.max(0, Math.min(sourceVideo.duration, sourceVideo.currentTime + stepSec));
}

sourceVideo.addEventListener('timeupdate', () => {
  videoScrubber.value = sourceVideo.currentTime;
  videoTimeLabel.textContent = `${sourceVideo.currentTime.toFixed(2)}s`;
});

sourceVideo.addEventListener('ended', () => {
  videoPlayPauseBtn.textContent = 'Play';
});

videoPlayPauseBtn.addEventListener('click', () => {
  if (sourceVideo.paused) {
    sourceVideo.playbackRate = currentPlaybackRate;
    sourceVideo.play();
    videoPlayPauseBtn.textContent = 'Pause';
  } else {
    sourceVideo.pause();
    videoPlayPauseBtn.textContent = 'Play';
  }
});

stepBackBtn.addEventListener('click', () => stepVideoByFrames(-1));
stepForwardBtn.addEventListener('click', () => stepVideoByFrames(1));

// Left / Right Arrow keys step backward / forward 1 frame when video scrubber is visible
window.addEventListener('keydown', (e) => {
  if (videoStage.classList.contains('hidden')) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' && document.activeElement.type !== 'range') return;

  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    stepVideoByFrames(-1);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    stepVideoByFrames(1);
  }
});

videoScrubber.addEventListener('input', () => {
  sourceVideo.pause();
  videoPlayPauseBtn.textContent = 'Play';
  sourceVideo.currentTime = parseFloat(videoScrubber.value);
  videoTimeLabel.textContent = `${sourceVideo.currentTime.toFixed(2)}s`;
});

analyzeFrameBtn.addEventListener('click', captureAndAnalyzeVideoFrame);

backToVideoBtn.addEventListener('click', () => {
  if (!currentVideoUrl) return;
  currentImage = null;
  poseCanvas.classList.add('hidden');
  backToVideoBtn.classList.add('hidden');
  temporalToggleLabel.classList.add('hidden');
  videoStage.classList.remove('hidden');
  resetJointsBtn.disabled = true;
  setViewportControlsEnabled(false);
});

// Toolbar Controls
toolbarDemoBtn.addEventListener('click', loadSampleSilhouette);
toolbarQuizBtn.addEventListener('click', startNextQuizQuestion);
emptyDemoBtn.addEventListener('click', loadSampleSilhouette);
emptyQuizBtn.addEventListener('click', startNextQuizQuestion);
quizGuessButtons.forEach(btn => {
  btn.addEventListener('click', () => submitQuizGuess(btn.dataset.guess));
});
nextQuizBtn.addEventListener('click', startNextQuizQuestion);
exitQuizBtn.addEventListener('click', () => {
  exitQuizMode();
  renderScene();
});
flashButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    flashButtons.forEach(b => {
      b.className = 'flash-btn px-1.5 py-0.5 rounded text-[11px] font-medium text-slate-300 hover:text-white transition';
    });
    btn.className = 'flash-btn px-1.5 py-0.5 rounded text-[11px] font-semibold bg-amber-500 text-slate-950 transition';
    quizFlashDurationMs = parseInt(btn.dataset.flash, 10) || 0;
    if (isQuizMode && !isQuizRevealed) {
      triggerQuizFlash();
    }
  });
});
replayFlashBtn.addEventListener('click', () => {
  if (isQuizMode && !isQuizRevealed && quizFlashDurationMs > 0) {
    triggerQuizFlash();
  }
});
silhouetteToggle.addEventListener('change', renderScene);
thresholdGuidesToggle.addEventListener('change', renderScene);
clockOverlayToggle.addEventListener('change', () => {
  if (clockOverlayToggle.checked) {
    flipClockDirBtn.classList.remove('hidden');
  } else {
    flipClockDirBtn.classList.add('hidden');
  }
  renderScene();
});
flipClockDirBtn.addEventListener('click', () => {
  clockDirection *= -1;
  renderScene();
});
quizBorderlineToggle.addEventListener('change', () => {
  if (isQuizMode && !isQuizRevealed) {
    startNextQuizQuestion();
  }
});

// AI Focus Zone (Top 65% / Top 80% / Full Frame / Custom Bounding Box)
cropButtons.forEach(btn => {
  btn.addEventListener('click', async () => {
    cropButtons.forEach(b => {
      b.className = 'crop-btn px-2 py-1 rounded-md font-medium text-slate-300 hover:text-white transition';
    });
    drawBoxBtn.className = 'px-2 py-1 rounded-md font-medium text-slate-300 hover:text-white transition';
    btn.className = 'crop-btn px-2 py-1 rounded-md font-semibold bg-emerald-600 text-white transition';
    activeCropRatio = parseFloat(btn.dataset.crop);
    customRoiBox = null;
    isDrawingBoxMode = false;

    if (currentImage && !isDemoMode) {
      await runPoseDetectionOnCurrentImage();
    } else {
      renderScene();
    }
  });
});

drawBoxBtn.addEventListener('click', () => {
  if (!currentImage) return;
  isDrawingBoxMode = !isDrawingBoxMode;
  if (isDrawingBoxMode) {
    cropButtons.forEach(b => {
      b.className = 'crop-btn px-2 py-1 rounded-md font-medium text-slate-300 hover:text-white transition';
    });
    drawBoxBtn.className = 'px-2 py-1 rounded-md font-semibold bg-amber-500 text-slate-950 transition';
    poseCanvas.style.cursor = 'crosshair';
  } else {
    drawBoxBtn.className = customRoiBox
      ? 'px-2 py-1 rounded-md font-semibold bg-emerald-600 text-white transition'
      : 'px-2 py-1 rounded-md font-medium text-slate-300 hover:text-white transition';
  }
});

invertCheckToggle.addEventListener('change', async () => {
  if (currentImage && !isDemoMode) {
    await runPoseDetectionOnCurrentImage();
  }
});

// Export Annotated Snapshot locally as PNG (Blob download + modal preview fallback for sandboxed iframes)
exportSnapshotBtn.addEventListener('click', () => {
  if (!currentImage) return;
  renderScene();
  const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const filename = `judgle-position-analysis-${timestamp}.png`;
  const exportCanvas = buildAnnotatedExportCanvas();

  exportCanvas.toBlob((blob) => {
    if (!blob) return;
    const blobUrl = URL.createObjectURL(blob);

    // Trigger standard browser download
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Also open inline preview modal so users in sandboxed iframes or mobile webviews can always save
    exportPreviewImg.src = blobUrl;
    exportDownloadLink.href = blobUrl;
    exportDownloadLink.download = filename;
    exportModal.classList.remove('hidden');
    exportModal.classList.add('flex');
  }, 'image/png');
});

closeExportModalBtn.addEventListener('click', () => {
  exportModal.classList.add('hidden');
  exportModal.classList.remove('flex');
  if (exportPreviewImg.src && exportPreviewImg.src.startsWith('blob:')) {
    URL.revokeObjectURL(exportPreviewImg.src);
    exportPreviewImg.removeAttribute('src');
  }
});

rotateLeftBtn.addEventListener('click', () => rotateSilhouette(-15));
rotateRightBtn.addEventListener('click', () => rotateSilhouette(15));
zoomInBtn.addEventListener('click', () => {
  if (!currentImage) return;
  applyZoomAtPoint(viewZoom * 1.25, poseCanvas.width / 2, poseCanvas.height / 2);
});
zoomOutBtn.addEventListener('click', () => {
  if (!currentImage) return;
  applyZoomAtPoint(viewZoom * 0.8, poseCanvas.width / 2, poseCanvas.height / 2);
});
resetViewBtn.addEventListener('click', () => {
  if (!currentImage) return;
  resetViewport();
  renderScene();
});

sideButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    sideButtons.forEach(b => {
      b.className = 'side-btn px-2 py-1 rounded-md font-medium text-slate-300 hover:text-white transition';
    });
    btn.className = 'side-btn px-2 py-1 rounded-md font-semibold bg-indigo-600 text-white transition';
    activeSideMode = btn.dataset.side;
    if (rawLandmarks) {
      applySideSelection();
      renderScene();
    }
  });
});

resetJointsBtn.addEventListener('click', () => {
  if (initialJointsSnapshot) {
    joints = JSON.parse(JSON.stringify(initialJointsSnapshot));
    renderScene();
  }
});

clearImageBtn.addEventListener('click', () => {
  cleanupVideoState();
  exitQuizMode();
  currentImage = null;
  isDemoMode = false;
  isFromVideoFrame = false;
  rawLandmarks = null;
  customRoiBox = null;
  isDrawingBoxMode = false;
  joints = {};
  initialJointsSnapshot = null;
  imageUpload.value = '';
  resetViewport();
  poseCanvas.classList.add('hidden');
  emptyState.classList.remove('hidden');
  setToolbarActionsVisible(false);
  setAiOptionsVisible(true);
  resetJointsBtn.disabled = true;
  clearImageBtn.disabled = true;
  setViewportControlsEnabled(false);

  confidenceBadge.textContent = 'No Image';
  confidenceBadge.className = 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-400';
  shapeTitle.textContent = 'Awaiting Image';
  shapeTitle.className = 'text-2xl font-extrabold tracking-tight text-slate-300';
  shapeSubtitle.textContent = 'Upload an image or load the sample silhouette to calculate hip and knee angles.';
  hipAngleValue.textContent = '--°';
  kneeAngleValue.textContent = '--°';
  hipAngleBar.style.width = '0%';
  kneeAngleBar.style.width = '0%';
});

// Boot MediaPipe Pose on Load
window.addEventListener('DOMContentLoaded', initPoseModel);
  
