/* ==========================================================================
   DIFFICULTY TRAINER (dd.html)
   Builds a routine (TRA) or pass (DMT) in a chosen DD range, asks for the DD code and DD
   of each skill, and marks the answers. Rules and generation live in js/dd-rules.js.
   ========================================================================== */
(function () {
  'use strict';
  var D = window.DDRules;
  var $ = function (id) { return document.getElementById(id); };

  var PRESETS = {
    TRA: [['Novice', 2, 4], ['Intermediate', 5, 8], ['Advanced', 9, 12], ['Elite', 13, 17]],
    DMT: [['Novice', 1, 2.5], ['Intermediate', 2.5, 4.5], ['Advanced', 4.5, 7], ['Elite', 7, 11]],
    TUM: [['Novice', 1.5, 3.5], ['Intermediate', 3.5, 6], ['Advanced', 6, 9], ['Elite', 9, 12.5]]
  };
  var DEFAULT = { TRA: [5, 8], DMT: [2.5, 4.5], TUM: [3.5, 6] };
  var PREF_KEY = JudgleStorage.KEYS.ddPrefs;

  var state = { disc: 'TRA', athlete: 'random', level: 0, routine: 1, round: null, scored: null, checked: false };
  var RULES_V = 2;               // today's rules for made-up routines and passes (js/dd-rules.js). A link without v= was made before them
  var SHOW_ALP_LEVELS = false;   // ALP levels are off the menu (owner, Dec 2026). Links to a level still open; true puts them back

  /* ---------- Preferences ---------- */
  function loadPrefs() {
    return JudgleStorage.getJSON(PREF_KEY, null) || {};
  }
  function savePrefs() {
    var p = loadPrefs();
    p.disc = state.disc; p.athlete = state.athlete; p.routine = state.routine;
    p[state.disc] = { level: state.level, real: !!state.real, prog: !!state.prog, custom: !!state.custom, min: $('ddMin').value, max: $('ddMax').value, repeats: $('optRepeats').checked, pair: $('optPair').checked };
    JudgleStorage.setJSON(PREF_KEY, p);
  }

  /* ---------- Setup controls ---------- */
  function setSeg(attr, value) {
    document.querySelectorAll('[' + attr + ']').forEach(function (b) { b.classList.toggle('on', b.getAttribute(attr) === value); });
  }
  function setDisc(disc, keepRange) {
    state.disc = disc;
    setSeg('data-disc', disc);
    var p = loadPrefs()[disc] || {};
    if (!keepRange) {
      $('ddMin').value = p.min || DEFAULT[disc][0];
      $('ddMax').value = p.max || DEFAULT[disc][1];
      $('optRepeats').checked = !!p.repeats;
      $('optPair').checked = !!p.pair;
      state.custom = !!p.custom;
      state.level = SHOW_ALP_LEVELS ? p.level || 0 : 0;
      state.real = !!p.real || !!p.level && !SHOW_ALP_LEVELS;      // a level saved before they went off the menu: real routines instead
      state.prog = disc === 'TRA' && !!p.prog;
    }
    $('optPairWrap').classList.toggle('hidden', disc !== 'DMT');
    buildPicker();
    syncLevel();
  }
  /* One dropdown picks what to practise: real competition routines (first in the list: owner, Dec 2026), an ALP level and routine (trampoline), a preset DD range, or a
     custom range (shows the min/max boxes). */
  function buildPicker() {
    var sel = $('ddLevel'), html = levelOptions();
    if (!SHOW_ALP_LEVELS) html = html.replace(/<optgroup label="ALP levels.*?<\/optgroup>/, '');
    html += '<optgroup label="DD range">';
    PRESETS[state.disc].forEach(function (pr, i) { html += '<option value="P' + i + '">' + pr[0] + ' · DD ' + pr[1].toFixed(1) + '–' + pr[2].toFixed(1) + '</option>'; });
    html += '<option value="custom">Custom DD range…</option></optgroup>';
    sel.innerHTML = html;
  }
  // A link to a level that is off the menu: the menu names it while it is open, and drops it once something else is picked.
  function nameLinkedLevel(v) {
    var old = $('ddLevel').querySelector('[data-linked]');
    if (old) old.remove();
    if (v.charAt(0) !== 'L' || $('ddLevel').querySelector('option[value="' + v + '"]')) return;
    var box = document.createElement('div'); box.innerHTML = '<select>' + levelOptions() + '</select>';
    var o = box.querySelector('option[value="' + v + '"]');
    if (o) { o.setAttribute('data-linked', ''); $('ddLevel').appendChild(o); }
  }
  // Everything in the menu above the DD ranges, ALP levels included
  function levelOptions() {
    var html = '';
    if (state.disc === 'TUM') {
      html += '<optgroup label="Real passes"><option value="R">Real competition passes</option></optgroup><optgroup label="ALP levels">';
      for (var tl = 1; tl <= 3; tl++) for (var tp = 1; tp <= 2; tp++) html += '<option value="L' + tl + '-' + tp + '">Level ' + tl + ' · pass ' + tp + '</option>';
      html += '</optgroup>';
    } else if (state.disc === 'TRA') {
      html += '<optgroup label="Real routines"><option value="R">Real competition routines</option></optgroup><optgroup label="ALP levels">';
      for (var l = 1; l <= 10; l++) {
        if (l < 3) html += '<option value="L' + l + '-1">Level ' + l + ' · compulsory</option>';
        else html += '<option value="L' + l + '-1">Level ' + l + ' · 1st routine' + (l === 3 ? ' (set)' : '') + '</option>' +
          '<option value="L' + l + '-2">Level ' + l + ' · 2nd routine</option>';
      }
      html += '</optgroup><optgroup label="Watch and learn"><option value="G">Skill progression</option></optgroup>';
    } else {
      html += '<optgroup label="Real passes"><option value="R">Real competition passes (mixed)</option></optgroup><optgroup label="ALP levels (2 passes)">';
      for (var d = 1; d <= 10; d++) html += '<option value="L' + d + '-1">Level ' + d + '</option>';
      html += '</optgroup>';
    }
    return html;
  }
  function currentPick() {
    if (state.prog) return 'G';
    if (state.real) return 'R';
    var lvl = activeLevel();
    if (lvl) return 'L' + lvl + '-' + (state.disc !== 'TUM' && lvl < 3 || state.disc === 'DMT' ? 1 : state.routine);
    var lo = parseFloat($('ddMin').value), hi = parseFloat($('ddMax').value), v = 'custom';
    PRESETS[state.disc].forEach(function (pr, i) { if (pr[1] === lo && pr[2] === hi && !state.custom) v = 'P' + i; });
    return v;
  }
  function applyPick(v) {
    state.custom = v === 'custom'; state.real = v === 'R'; state.prog = v === 'G';
    if (v === 'R' || v === 'G') state.level = 0;
    else if (v.charAt(0) === 'L') { var m = v.match(/^L(\d+)-(\d)$/); state.level = +m[1]; state.routine = +m[2]; }
    else {
      state.level = 0;
      if (v.charAt(0) === 'P') { var pr = PRESETS[state.disc][+v.slice(1)]; $('ddMin').value = pr[1]; $('ddMax').value = pr[2]; }
    }
    syncLevel(); savePrefs();
  }
  /* ALP levels (trampoline only): the level sets the DD band and, for 1st routines, the requirements. */
  function activeLevel() { return state.level || 0; }
  function syncLevel() {
    var v = currentPick();
    nameLinkedLevel(v);
    $('ddLevel').value = v;
    $('ddMain').classList.toggle('dd-prog', v === 'G');      // the progression is for watching: no answer boxes or routine buttons
    $('rangeField').classList.toggle('hidden', v !== 'custom');
    syncRepeatOption();
  }
  // DMT repetitions only exist across two passes (§13.1), so the option needs the pair.
  function syncRepeatOption() {
    var dmt = state.disc === 'DMT', usable = (!dmt || $('optPair').checked) && !activeLevel() && state.disc !== 'TUM';
    $('optRepeatsText').textContent = dmt ? 'Repeats across the two passes' : 'Repeats & look-alikes';
    $('optRepeatsWrap').classList.toggle('hidden', !usable);
    $('optRoutineField').classList.toggle('hidden', !usable && !dmt);      // nothing to set: no empty heading
  }

  function readRange() {
    var lo = parseFloat($('ddMin').value), hi = parseFloat($('ddMax').value);
    if (isNaN(lo)) lo = DEFAULT[state.disc][0];
    if (isNaN(hi)) hi = DEFAULT[state.disc][1];
    if (hi < lo) { var t = lo; lo = hi; hi = t; }
    if (hi - lo < 0.5) hi = lo + 0.5;                 // a little room so the generator can land in range
    $('ddMin').value = lo; $('ddMax').value = hi;
    return [lo, hi];
  }

  /* ---------- Build a round ---------- */
  function newSeed() { return 1 + Math.floor(Math.random() * 999999); }
  function build(seed, overrides) {
    var range = readRange(), o = overrides || {};
    var lvl = activeLevel();
    var opts = {
      disc: state.disc, min: range[0], max: range[1], seed: seed, v: o.v || RULES_V,
      level: lvl || undefined, real: !!state.real, routine: lvl ? state.routine : undefined,
      repeats: !lvl && $('optRepeats').checked && !$('optRepeatsWrap').classList.contains('hidden'),
      pair: state.disc === 'DMT' && $('optPair').checked,
      athlete: o.athlete || (state.athlete === 'random' ? null : state.athlete)
    };
    state.round = state.prog ? D.progressionRound(seed, opts.athlete) : D.generate(opts);
    state.scored = D.scoreRound(state.round);
    state.checked = false;
    savePrefs();
    render();
    history.replaceState(null, '', '?' + shareQuery());
  }

  function shareQuery() {
    var r = state.round;
    if (r.progression) return 'd=TRA&prog=1&seed=' + r.seed + '&ath=' + r.athlete;
    if (r.real) return 'd=' + r.disc + '&real=1&seed=' + r.seed + '&ath=' + r.athlete;
    if (r.level) return 'd=' + r.disc + '&lvl=' + r.level + (r.disc !== 'DMT' ? '&rt=' + r.routine : '') + '&seed=' + r.seed + '&ath=' + r.athlete;
    return 'd=' + r.disc + '&min=' + r.min + '&max=' + r.max + '&seed=' + r.seed +
      (r.repeats ? '&rep=1' : '') + (r.pair ? '&pair=1' : '') + (r.disc === 'TRA' ? '&ath=' + r.athlete : '') + (r.v ? '&v=' + r.v : '');
  }

  /* ---------- Render ---------- */
  var esc = JudgleUtils.escapeHtml;   // shared (js/judgle-utils.js)

  var writing = null;                 // Write it: js/dd-write.js
  function render() {
    var r = state.round;
    if (viewer) unpinVideo();
    $('quiz').classList.remove('hidden');
    $('summary').classList.add('hidden');
    var title = r.disc === 'TUM' ? 'Tumbling pass' : r.disc === 'TRA' ? 'Trampoline routine' : r.pair ? 'Double mini: two passes' : 'Double mini pass';
    if (r.real) title = r.disc === 'DMT' ? 'Real competition passes' : r.disc === 'TUM' ? 'Real competition pass' : 'Real competition routine';
    else if (r.level && r.disc === 'DMT') title = 'Level ' + r.level + ' double mini: two passes';
    else if (r.level && r.disc === 'TUM') title = 'Level ' + r.level + ' tumbling: pass ' + r.routine;
    else if (r.level) title = 'Level ' + r.level + (r.level < 3 ? ' compulsory routine' : r.fixed ? ' set routine' : r.routine === 1 ? ' 1st routine' : ' 2nd routine');
    if (r.progression) title = 'Skill progression';
    $('quizTitle').textContent = title + (r.fixed || r.progression ? '' : ' #' + r.seed);
    $('seedInput').value = r.seed;
    var meta = r.progression ? '' : r.real ? (r.disc === 'DMT' ? 'Two real competition passes' : r.disc === 'TUM' ? 'A real competition pass' : 'A real competition routine') : r.combined ? 'Combined DD ' + r.min.toFixed(1) + '–' + r.max.toFixed(1) + ' (both passes)' : r.requirements ? 'Built to the requirements, DD up to ' + r.max.toFixed(1) : r.fixed ? 'Set by the ALP, DD ' + r.min.toFixed(1) : 'DD ' + r.min.toFixed(1) + '–' + r.max.toFixed(1);
    if (r.realPick) meta += ' · a real routine';
    if (!r.progression && (r.disc !== 'DMT' || r.combined)) meta += ' · ' + r.athlete + ' athlete';
    if (r.repeats) meta += ' · may include repeats';
    if (!r.inRange && !r.progression) meta += ' · closest routine found (range is hard to hit)';
    $('quizMeta').textContent = meta;
    if (r.requirements) $('quizMeta').innerHTML = esc(meta) + '<details class="dd-reqs-box"><summary>Level ' + r.level + ' requirements (' + r.requirements.length + ')</summary><ul class="dd-reqs">' +
      r.requirements.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul></details>';

    var html = '', n = 0;
    r.passes.forEach(function (pass, p) {
      if (r.disc === 'DMT') html += '<h3 class="dd-pass">' + (r.pair ? 'Pass ' + (p + 1) : 'Pass') + '</h3>';
      pass.forEach(function (el, i) {
        n++;
        var role = r.disc === 'DMT' ? 'Skill ' + (i + 1) : '';      // the numbered title only: which part of the pass it is, is for the judge to see
        html += '<div class="dd-skill' + (role ? ' dd-has-role' : '') + '" data-i="' + (n - 1) + '">' +
          '<div class="dd-num">' + (r.disc === 'TRA' ? n : (i + 1)) + '</div>' +
          '<button type="button" class="dd-play" data-play="' + (n - 1) + '" title="Watch this skill" aria-label="Watch skill ' + n + '"><i class="fas fa-play"></i></button>' +
          '<div class="dd-desc">' + (role ? '<span class="dd-role">' + role + '</span>' : '') + '</div>' +
          '<div class="dd-inputs">' +
            '<input class="dd-code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + (r.level && r.disc === 'TUM' ? 'Skill' : 'DD code') + '" aria-label="' + (r.level && r.disc === 'TUM' ? 'Skill name' : 'DD code') + ' for skill ' + n + '">' +
            '<input class="dd-dd" type="text" inputmode="decimal" autocomplete="off" placeholder="DD" aria-label="DD for skill ' + n + '">' +
          '</div>' +
          '<div class="dd-ans"></div><div class="dd-result"></div>' +
        '</div>';
      });
    });
    $('skills').innerHTML = html;
    $('skills').classList.toggle('dd-names', !!r.level && r.disc === 'TUM');      // the answers are skill names, not codes
    $('quiz').classList.remove('revealed');
    $('skills').querySelectorAll('[data-play]').forEach(function (b) {
      b.addEventListener('click', function () { if (viewer) { restoreRoutine(); pinVideo(b.closest('.dd-skill')); viewer.playSkill(+b.getAttribute('data-play')); } });
    });
    if (r.progression) {                                     // each skill's DD code and DD, straight away
      var boxes = $('skills').querySelectorAll('.dd-ans');
      rows().forEach(function (row, i) { boxes[i].innerHTML = answerHtml(row.code, row.full); });
    }
    loadViewer();
    if (writing) writing.fresh();
    var inputs = $('skills').querySelectorAll('input');
    inputs.forEach(function (inp, k) {
      inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (inputs[k + 1]) inputs[k + 1].focus(); else check(false);
      });
    });
  }

  // A new routine: the video and its controls come into view. The cursor stays out of the answer boxes: judges watch and write on
  // paper first, then type (owner, Dec 2026).
  function newRoutine() {
    build(newSeed());
    var a = document.activeElement; if (a && /INPUT|SELECT/.test(a.tagName)) a.blur();
    var head = headerBottom() + 8, box = $('viewerBox').getBoundingClientRect(), card = $('quiz').getBoundingClientRect();
    if (box.top >= head && box.bottom <= window.innerHeight) return;                          // already all on screen
    var top = box.bottom - card.top + head <= window.innerHeight ? card.top : box.top;           // with the title if it fits
    window.scrollTo({ top: window.pageYOffset + top - head, behavior: 'smooth' });
  }

  /* ---------- Small video ----------
     Watching a skill from its row when the video has scrolled off the screen: the video is pinned, smaller, under the
     header, so the judge can watch and type together. It goes back when closed or when its own place scrolls into view. */
  function headerBottom() { var h = document.querySelector('.jg-header'); return h ? Math.max(0, h.getBoundingClientRect().bottom) : 0; }
  function slotShows() { var r = $('viewerSlot').getBoundingClientRect(); return Math.min(r.bottom, window.innerHeight) - Math.max(r.top, headerBottom()) > r.height * 0.6; }
  function pinned() { return $('viewerStage').classList.contains('dd-pinned'); }
  function pinVideo(row) {
    if (!pinned()) {
      if (slotShows()) return;
      $('viewerSlot').style.height = $('viewerStage').offsetHeight + 'px';      // keeps its place, so the page doesn't move
      $('viewerStage').classList.add('dd-pinned');
      $('viewerStage').style.top = headerBottom() + 'px';
      viewer.resize();
    }
    var gap = row.getBoundingClientRect().top - ($('viewerStage').getBoundingClientRect().bottom + 8);
    if (gap < 0) window.scrollBy(0, gap);                                        // the row stays clear of the video
  }
  function unpinVideo() {
    if (!pinned()) return;
    $('viewerStage').classList.remove('dd-pinned'); $('viewerStage').style.top = ''; $('viewerSlot').style.height = '';
    viewer.resize();
  }

  function answerHtml(code, dd) { return '<b>' + esc(code) + '</b><span>DD ' + D.fmt(dd) + '</span>'; }
  function rows() { return state.scored.reduce(function (a, p) { return a.concat(p.rows); }, []); }

  /* ---------- Marking ---------- */
  function check(revealOnly) {
    var all = rows(), boxes = $('skills').querySelectorAll('.dd-skill'), codeOk = 0, ddOk = 0, w = !revealOnly && writing && writing.written();      // w: written by hand, codes only
    state.checked = true;
    $('quiz').classList.add('revealed');
    all.forEach(function (row, i) {
      var box = boxes[i], codeIn = box.querySelector('.dd-code'), ddIn = box.querySelector('.dd-dd');
      var cOk = w ? writing.ok(i) : D.codeMatches(state.round.disc, row.el, codeIn.value);
      var typed = D.parseDD(ddIn.value), dOk = typed !== null && typed === row.dd;
      if (cOk) codeOk++; if (dOk) ddOk++;
      codeIn.classList.toggle('ok', !revealOnly && cOk); codeIn.classList.toggle('bad', !revealOnly && !cOk);
      ddIn.classList.toggle('ok', !revealOnly && dOk); ddIn.classList.toggle('bad', !revealOnly && !dOk);
      var note = '';
      if (row.repeatOf) note = '<span class="dd-rep">Repeat of skill ' + row.repeatOf + ': DD not counted (would be ' + D.fmt(row.full) + ')</span>';
      else if (!w && !revealOnly && cOk && !dOk) note = explainDD(row);
      // the answer sits on the same line as the boxes; only a repeat or a DD explanation takes a line of its own
      box.querySelector('.dd-ans').innerHTML = answerHtml(row.code, row.dd);
      box.querySelector('.dd-result').innerHTML = note + (w ? writing.note(i) : '');
    });
    if (w) writing.drawn();
    var sum = '', total = all.length;
    if (w) sum += writing.extra();
    else if (!revealOnly) sum += '<div class="dd-score"><span>' + (state.round.level && state.round.disc === 'TUM' ? 'Skills' : 'DD codes') + ' <b>' + codeOk + '/' + total + '</b></span><span>DD <b>' + ddOk + '/' + total + '</b></span></div>';
    state.scored.forEach(function (p, i) {
      var label = state.round.disc === 'TRA' ? 'Routine' : (state.round.pair ? 'Pass ' + (i + 1) : 'Pass');
      sum += '<div class="dd-total">' + label + ' DD <b>' + D.fmt(p.total) + '</b>' +
        (p.bonus ? ' <span class="dd-note">(skills ' + D.fmt(p.elementTotal) + (state.round.disc === 'TUM' ? ' + bonus ' + D.fmt(p.bonus) + ', ' + (state.round.athlete === 'male' ? '§16.1.8: 2nd and later elements of 4.4+' : '§16.1.7: 2nd and later elements of 2.0+') : ' + triple bonus ' + D.fmt(p.bonus) + ', §17.1.7') + ')</span>' : '') + '</div>';
    });
    sum += '<div class="dd-actions">' + (w ? '<button type="button" class="dd-btn dd-btn-primary" id="btnWriteNext"><i class="fas fa-pen"></i> Write the next one</button>' : '') + '<button type="button" class="dd-btn ' + (w ? 'dd-btn-ghost' : 'dd-btn-primary') + '" id="btnNext"><i class="fas fa-shuffle"></i> Next routine</button></div>';
    $('summary').innerHTML = sum;
    $('summary').classList.remove('hidden');
    $('btnNext').addEventListener('click', newRoutine);
    if (w) $('btnWriteNext').addEventListener('click', function () { build(newSeed()); writing.start(); });
  }

  // A short breakdown when the code was right but the DD was not (sums from js/dd-rules.js).
  function explainDD(row) { return '<span class="dd-why">' + esc(D.explainDD(state.round.disc, row.el)) + '</span>'; }

  /* ---------- 3D viewer ---------- */
  var viewer = null, labDir = 'B', playing = false;
  // Copies of the round's elements for the viewer. Outside easy mode each twisting skill gets its own
  // "how far they open to twist" (some hit straight, some stay near the shape), fixed by the routine number.
  function allElements() {
    if (state.round.progression) return state.round.passes[0];      // clean skills on the spot, whatever the options
    var r = D.rng(state.round.seed * 31 + 7), easy = $('optEasy').checked;
    // Travel (trampoline): where each skill lands. A drift carries on for a few skills (no yo-yo from end to end),
    // the athlete is pulled back towards the cross (more the further out, so they can overshoot a little), and now
    // and then one skill travels further, sometimes out of the box. Mostly along the bed, less across it; never off
    // the bed. Tuned by simulation: about 1 landing in 10 outside the box, about 2 in 100 near the bed's edge.
    // Its own random stream, so the execution draws below stay the same for a routine number.
    var tr = D.rng(state.round.seed * 53 + 11), px = 0, pz = 0, vx = 0, vz = 0, amt = easy ? 0.8 : 1;
    function gauss() { return (tr() + tr() + tr() - 1.5) * 2; }   // about -1..1, bunched round 0
    // The athlete's own style (its own random stream too): how far the arms follow the legs, arch or hollow, how much the head
    // leads, how close the arms are carried. Smaller in easy mode.
    var sr = D.rng(state.round.seed * 97 + 23), am = easy ? 0.4 : 1;
    var style = { lag: 1 + 0.7 * am * (sr() * 2 - 1), arch: am * (sr() * 2 - 1), head: 1 + 0.4 * am * (sr() * 2 - 1), arms: 9 * am * (sr() * 2 - 1) };
    // arms in a twist, by the sides or on the chest (armsDown in js/dd-viewer.js); easy mode does what most athletes do
    var tq = sr(); style.twist = easy ? 0.5 : tq;
    var air = state.round.disc === 'TRA' ? D.airTime(state.scored[0].total, state.round.athlete) : 0;      // easier routines are lower, as in real life
    var low = state.round.disc === 'TRA' && state.round.level && state.round.level <= 3 && !easy ? D.levelFaults(state.round.passes[0], state.round.seed) : null;   // Levels 1 to 3 have their own faults
    var lands = [];                                            // double mini and tumbling: where the last skill of each pass lands
    state.round.passes.forEach(function (p, pi) { p.forEach(function (el, i) { lands.push(i === p.length - 1 ? D.landingSpot(state.round.disc, state.round.seed, pi, el) : null); }); });
    return state.round.passes.reduce(function (a, p) { return a.concat(p); }, []).map(function (el, n) {
      var c = {}; for (var k in el) c[k] = el[k];
      if (lands[n]) c.land = lands[n];
      if (state.round.disc === 'TRA') {
        var kick = tr() < 0.15 ? (tr() < 0.5 ? -1 : 1) * (0.3 + 0.4 * tr()) * amt : 0, side = tr() < 0.5 ? -1 : 1;
        vx = 0.5 * vx + 0.2 * amt * gauss() - 0.2 * px + kick;
        vz = 0.5 * vz + 0.09 * amt * gauss() - 0.2 * pz + 0.35 * kick * side;
        // sitting or lying the whole body has to fit on the bed, so those landings stay nearer the middle
        var maxX = el.to === 'feet' ? 1.55 : 0.7, maxZ = el.to === 'feet' ? 0.75 : 0.4;
        var nx = Math.max(-maxX, Math.min(maxX, px + vx)), nz = Math.max(-maxZ, Math.min(maxZ, pz + vz));
        vx = nx - px; vz = nz - pz;
        c.club = state.round.level > 0 && state.round.level <= 3;      // Levels 1 to 3 land as club athletes do (js/dd-viewer.js)
        c.air = air; c.travel = [vx, vz]; px = nx; pz = nz;
      }
      c.style = style;
      c.open = easy ? 1 : 0.35 + 0.65 * r();
      var b = r(); c.bend = easy || b > 0.35 ? 0 : 0.35 + 1.85 * b;    // about a third of drops go in with bent legs
      var lt = r(); c.late = easy || lt > 0.3 ? 0 : 0.4 + 2 * lt;      // now and then the twist finishes late
      // Execution faults (CoP 20.2.1), drawn every time so the routine number always gives the same athlete
      var k1 = r(), k2 = r(), k3 = r(), k4 = r(), k5 = r(), k6 = r();
      c.exec = easy ? null : {
        kick: k1 < 0.1 ? 11 : k1 < 0.5 ? 12 : k1 < 0.72 ? 1 : k1 < 0.88 ? 2 : k1 < 0.96 ? 3 : 'never',
        knees: k2 < 0.25 ? 0.4 + 2.4 * k2 : 0,                  // bent knees in pike and straight
        pikeDown: k3 < 0.15 ? 0.5 + 3 * k3 : 0,                 // piking down after opening
        arms: k4 < 0.2, feet: k5 < 0.1, toes: k6 < 0.1
      };
      var g = r(); c.tight = easy ? 0.65 + 0.35 * g : 1 - 0.9 * g * g;   // shapes range from loose to tight (always within the shape)
      if (low) { c.tight = low[n].tight; c.bend = low[n].bend; c.late = low[n].late; c.exec = low[n].exec; }
      return c;
    });
  }
  function lookFor(round) {
    var sex = round.disc !== 'DMT' || round.combined ? round.athlete : null;   // wherever the page names the athlete; a double mini DD range doesn't
    var l = viewer.randomLook(round.seed, sex);
    l.easy = $('optEasy').checked;
    l.aid = $('optTwist').checked;                             // Twist help: Easy mode's chest and back colours, faults kept
    return l;
  }
  // Double mini: a backward first element is a spotter element (spotter jump first); forward is a mount.
  function spotterPasses(r) {
    if (r.disc !== 'DMT') return null;
    return r.passes.map(function (ps) { return ps[0].dir !== 'F'; });   // a jump first is a spotter element too
  }
  function loadViewer() {
    if (!viewer) return;
    var r = state.round;
    viewer.load(allElements(), lookFor(r), { disc: r.disc, passLens: r.passes.map(function (ps) { return ps.length; }), spotters: spotterPasses(r), bounces: r.disc === 'TRA' && !r.progression });
    viewer.resize();
    $('vSkill').textContent = 'Ready';
  }
  function setupViewer() {
    if (!window.DDViewer) return;
    viewer = window.DDViewer.create($('viewerMount'), { fixedView: true, simple: /[?&]simple=1/.test(location.search) || Date.now() - (loadPrefs().simple3dB || 0) < 30 * 864e5,   // the 3D stopped here in the last month (B: stops before the Windows fix of 23 Dec 2026 don't count)
      onSimple: function () { var p = loadPrefs(); p.simple3dB = Date.now(); storePrefs(p); } });   // the judges' view only
    window.__ddViewer = viewer;          // handy for checking frames from the browser console
    if (!viewer) { $('vBig').classList.add('hidden'); document.querySelectorAll('#viewerBox .dd-vbar, .dd-lab').forEach(function (e) { e.classList.add('hidden'); }); return; }
    var prefs = loadPrefs();
    if (prefs.easy === false) $('optEasy').checked = false;
    $('optTwist').checked = !!prefs.twistHelp; $('optSlowTwist').checked = !!prefs.slowTwists;
    function syncTwist() { $('optTwist').disabled = $('optEasy').checked; }   // Easy mode already has the colours
    syncTwist(); viewer.setSlowTwists($('optSlowTwist').checked);
    var SPEEDS = [1, 0.5, 0.25], speed = prefs.speed || 0.5;
    function showSpeed() { $('vSpeed').innerHTML = { 1: '1&times;', 0.5: '&frac12;&times;', 0.25: '&frac14;&times;' }[speed]; }
    viewer.setSpeed(speed); showSpeed();
    $('vSpeed').addEventListener('click', function () {
      speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; viewer.setSpeed(speed); showSpeed();
      var p = loadPrefs(); p.speed = speed; storePrefs(p);
    });
    // Zoom: a close camera that follows the athlete (big routines look small in the still, whole-routine view)
    function showZoom() {
      var on = viewer.zoom;
      $('vZoom').setAttribute('aria-pressed', on ? 'true' : 'false');
      $('vZoom').title = on ? 'Zoom out: the whole routine in a still shot' : 'Zoom in: the camera follows the athlete';
      $('vZoom').innerHTML = '<i class="fas fa-magnifying-glass-' + (on ? 'minus' : 'plus') + '"></i>';
    }
    viewer.setZoom(!!prefs.zoom); showZoom();
    $('vZoom').addEventListener('click', function () {
      viewer.setZoom(!viewer.zoom); showZoom();
      var p = loadPrefs(); p.zoom = viewer.zoom; storePrefs(p);
    });
    $('vUnpin').addEventListener('click', function () { viewer.pause(); unpinVideo(); });
    window.addEventListener('scroll', function () { if (pinned() && slotShows()) unpinVideo(); }, { passive: true });
    $('vBig').addEventListener('click', function () { if ($('vSkill').dataset.lab === '1') viewer.toggle(); else if (viewer.time <= 0.05 || viewer.time >= viewer.total - 0.05) { restoreRoutine(); viewer.playAll(); } else viewer.toggle(); });

    viewer.on('time', function (t) { if (!scrubbing) $('vScrub').value = Math.round(1000 * t / (viewer.total || 1)); });
    viewer.on('state', function (playing) {
      $('vToggle').innerHTML = playing ? '<i class="fas fa-pause"></i>' : '<i class="fas fa-play"></i>';
      $('vBig').classList.toggle('hidden', playing);
      $('vBig').innerHTML = '<i class="fas fa-play"></i>'; $('vBig').classList.remove('dd-big-label');      // also on a new routine: "Pass 2" (below) is only for the stop between passes
    });
    viewer.on('break', function (pass) {
      $('vBig').innerHTML = '<i class="fas fa-play"></i> Pass ' + pass; $('vBig').classList.add('dd-big-label');
      $('vSkill').textContent = 'Ready for pass ' + pass;
    });
    viewer.on('skill', function (k) {
      var lab = !state.round || $('vSkill').dataset.lab === '1';
      $('vSkill').textContent = k >= 0 ? (!lab && state.round.progression ? rows()[k].code + ' \u00b7 ' + (k + 1) + '/' + viewer.skills.length : lab ? (labCodes ? labCodes[k] + ' \u00b7 ' + (k + 1) + '/' + labCodes.length : 'Skill lab') : 'Skill ' + (k + 1) + ' of ' + viewer.skills.length) : (viewer.time > beforeFirst() ? (!lab && state.round.disc === 'TRA' ? 'Finished' : 'Landed') : 'Ready');
      document.querySelectorAll('.dd-skill').forEach(function (row, i) { row.classList.toggle('now', !lab && i === k); });
    });
    var scrubbing = false;
    $('vScrub').addEventListener('input', function () { scrubbing = true; viewer.pause(); viewer.seek(viewer.total * this.value / 1000); });
    $('vScrub').addEventListener('change', function () { scrubbing = false; });
    $('vPlayAll').addEventListener('click', function () { restoreRoutine(); viewer.playAll(); });
    $('vToggle').addEventListener('click', function () { viewer.toggle(); });
    $('vReplay').addEventListener('click', function () { viewer.playSkill(Math.max(0, currentSkill())); });
    $('vPrev').addEventListener('click', function () { skillBy(-1); });
    $('vNext').addEventListener('click', function () { skillBy(1); });
    // Loop one skill, and a frame at a time (hold the button to keep stepping)
    $('vLoop').addEventListener('click', function () { viewer.setLoop(!viewer.loop, Math.max(0, currentSkill())); });
    viewer.on('loop', function (on) { $('vLoop').setAttribute('aria-pressed', on ? 'true' : 'false'); $('vLoop').title = on ? 'Stop looping (L)' : 'Loop this skill (L)'; });
    [['vBack', -1], ['vFwd', 1]].forEach(function (b) {
      var el = $(b[0]), wait = null, again = null, held = false;
      function stop() { clearTimeout(wait); clearInterval(again); }
      el.addEventListener('pointerdown', function () { held = false; stop(); wait = setTimeout(function () { held = true; again = setInterval(function () { viewer.step(b[1]); }, 110); }, 400); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { el.addEventListener(n, stop); });
      el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      el.addEventListener('click', function () { if (!held) viewer.step(b[1]); held = false; });
    });
    // Swipe the video: left for the next skill, right for the one before (up and down still scroll the page)
    var trail = null, stage = $('viewerStage');
    function spot(e) { var t = e.touches[0]; trail.push({ x: t.clientX, y: t.clientY }); }
    stage.addEventListener('touchstart', function (e) { trail = e.touches.length === 1 ? [] : null; if (trail) spot(e); }, { passive: true });
    stage.addEventListener('touchmove', function (e) { if (trail) spot(e); }, { passive: true });
    stage.addEventListener('touchcancel', function () { trail = null; });
    stage.addEventListener('touchend', function () {
      var way = trail && trail.length > 1 && window.JudgleGestures.classifySwipe(trail), a = trail && trail[0], z = trail && trail[trail.length - 1]; trail = null;
      if ((way !== 'left' && way !== 'right') || Math.abs(z.x - a.x) < 45) return;
      skillBy(way === 'left' ? 1 : -1);
    });
    document.querySelectorAll('[data-view]').forEach(function (b) {
      b.addEventListener('click', function () { viewer.setView(b.getAttribute('data-view')); setSeg('data-view', b.getAttribute('data-view')); });
    });
    viewer.on('view', function () { setSeg('data-view', 'none'); });
    $('optEasy').addEventListener('change', function () {
      var p = loadPrefs(); p.easy = this.checked; storePrefs(p); syncTwist();
      if (state.round && $('vSkill').dataset.lab !== '1') loadViewer(); else viewer.setEasy(this.checked);
    });
    $('optTwist').addEventListener('change', function () {
      var p = loadPrefs(); p.twistHelp = this.checked; storePrefs(p); viewer.setAthlete({ aid: this.checked });
    });
    // Slow twists plays at normal speed and slows only while the athlete twists; the speed button still works
    $('optSlowTwist').addEventListener('change', function () {
      var p = loadPrefs(); p.slowTwists = this.checked;
      viewer.setSlowTwists(this.checked);
      if (this.checked) { speed = 1; viewer.setSpeed(1); showSpeed(); p.speed = 1; }
      storePrefs(p);
    });
    document.querySelectorAll('[data-labdir]').forEach(function (b) {
      b.addEventListener('click', function () { labDir = b.getAttribute('data-labdir'); setSeg('data-labdir', labDir); });
    });
    $('labPlay').addEventListener('click', playLab);
    $('labCode').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); playLab(); } });
    document.addEventListener('keydown', function (e) {
      if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
      if (e.key === ' ') { e.preventDefault(); viewer.toggle(); }
      if (e.key === ',' || e.key === '.') viewer.step(e.key === '.' ? 1 : -1);
      if (e.key === 'l' || e.key === 'L') $('vLoop').click();
      if (e.key === 'r' || e.key === 'R') viewer.playSkill(Math.max(0, currentSkill()));
    });
  }
  function beforeFirst() { return viewer.skills.length ? viewer.skills[0].start - 0.01 : 0.1; }   // the bounce or run-up before skill 1
  // The next or previous skill; before the routine has started, "next" is the first one.
  function skillBy(d) { var k = viewer.time < beforeFirst() && d > 0 ? 0 : currentSkill() + d; viewer.playSkill(Math.max(0, Math.min(viewer.skills.length - 1, k))); }
  function currentSkill() {
    var t = viewer.time, k = 0;
    viewer.skills.forEach(function (sk, i) { if (t >= sk.start - 0.01) k = i; });
    return k;
  }
  var LAB_TOO_MUCH = 'Nobody does that many somersaults or twists. Check the DD code.';
  // Skill lab: watch any code without changing the quiz.
  // Several codes play one after another on the trampoline, clean, with each code shown as it plays.
  var labCodes = null;
  function showVideo() { if (!slotShows()) $('viewerSlot').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  function playList(text) {
    var l = D.labList(text);
    if (l.bad != null) { $('labInfo').textContent = 'Could not play ' + l.bad + '. Lists take whole-somersault trampoline skills, e.g. 41 43 803o.'; return; }
    labCodes = l.els.map(function (el) { return D.code('TRA', el); });
    $('labInfo').textContent = '';
    $('vSkill').dataset.lab = '1';
    viewer.load(l.els, state.round ? lookFor(state.round) : null, { disc: 'TRA' });
    showVideo(); viewer.playAll();
  }
  function playLab() {
    if (state.disc !== 'TUM' && /\S[\s,]+\S/.test($('labCode').value) && !D.parseCode($('labCode').value)) { playList($('labCode').value); return; }
    labCodes = null;
    if (state.disc === 'TUM') {
      var tp = D.parseTUM($('labCode').value);
      if (!tp) { $('labInfo').textContent = 'Could not read that DD code. Try (, F, ^, 2., 00/, 22/, 200<.'; return; }
      if (!D.possible('TUM', tp)) { $('labInfo').textContent = LAB_TOO_MUCH; return; }
      $('labInfo').textContent = D.codeTUM(tp) + ' · TUM DD ' + D.fmt(D.ddTUM(tp));
      $('vSkill').dataset.lab = '1';
      showVideo(); viewer.load([tp], state.round ? lookFor(state.round) : null, { disc: 'TUM' });
      viewer.playAll();
      return;
    }
    var p = D.parseCode($('labCode').value);
    if (!p) { $('labInfo').textContent = 'Could not read that DD code. Try 40o, 42/, 801<, 12000o.'; return; }
    var el = { q: p.q, tw: p.tw, dir: labDir, shape: p.shape, from: 'feet', to: 'feet' };
    if (p.q % 4) { $('labInfo').textContent = 'The lab plays feet-to-feet skills (whole somersaults) for now.'; return; }
    if (!D.possible(state.disc, el)) { $('labInfo').textContent = LAB_TOO_MUCH; return; }
    $('labInfo').textContent = D.describe('TRA', el) + ' · TRA DD ' + D.fmt(D.dd('TRA', el)) + ' · DMT DD ' + D.fmt(D.dd('DMT', el));
    $('vSkill').dataset.lab = '1';
    showVideo(); viewer.load([el], state.round ? lookFor(state.round) : null, { disc: state.disc });
    viewer.playAll();
  }
  function restoreRoutine() {
    if ($('vSkill').dataset.lab === '1') { $('vSkill').dataset.lab = ''; if (state.round) loadViewer(); }
  }
  function storePrefs(p) { JudgleStorage.setJSON(PREF_KEY, p); }

  /* ---------- Toast and sharing ---------- */
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast.timer); toast.timer = setTimeout(function () { t.classList.add('hidden'); }, 1800);
  }
  function share() {
    var url = location.origin + location.pathname + '?' + shareQuery();
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Link copied'); }, function () { toast(url); });
    else toast(url);
  }

  /* ---------- Start ---------- */
  function init() {
    var prefs = loadPrefs(), qs = new URLSearchParams(location.search);
    state.athlete = 'random';   // athlete is always random (a shared link can still name one)
    state.routine = prefs.routine === 2 ? 2 : 1;
    setSeg('data-ath', state.athlete);
    setDisc(/^(TRA|DMT|TUM)$/.test(qs.get('d')) ? qs.get('d') : (/^(TRA|DMT|TUM)$/.test(prefs.disc) ? prefs.disc : 'TRA'));

    document.querySelectorAll('[data-disc]').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = b.getAttribute('data-disc'), changed = d !== state.disc;
        savePrefs(); setDisc(d); savePrefs();
        if (changed && state.round) newRoutine();        // a new routine on the apparatus just picked, so the 3D view matches
      });
    });
    document.querySelectorAll('[data-ath]').forEach(function (b) {
      b.addEventListener('click', function () { state.athlete = b.getAttribute('data-ath'); setSeg('data-ath', state.athlete); savePrefs(); });
    });
    $('optPair').addEventListener('change', function () { syncRepeatOption(); savePrefs(); });
    ['optRepeats', 'ddMin', 'ddMax'].forEach(function (id) { $(id).addEventListener('change', savePrefs); });
    $('btnGenerate').addEventListener('click', newRoutine);
    $('btnGenerate2').addEventListener('click', newRoutine);
    $('btnLoadSeed').addEventListener('click', function () {
      var s = parseInt($('seedInput').value, 10);
      if (s > 0) build(s); else toast('Type a routine number first');
    });
    $('btnCheck').addEventListener('click', function () { check(false); });
    $('btnReveal').addEventListener('click', function () { check(true); });
    $('btnShare').addEventListener('click', share);

    $('ddLevel').addEventListener('change', function () {
      applyPick(this.value);
      if (this.value === 'custom') $('ddMin').focus(); else newRoutine();      // a level or preset starts a routine straight away
    });
    ['ddMin', 'ddMax'].forEach(function (id) { $(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') newRoutine(); }); });

    setupViewer();
    if (window.DDWrite && viewer) {
      viewer.on('state', function (on) { playing = on; });
      writing = window.DDWrite({ state: state, viewer: function () { return viewer; }, rows: rows, check: function () { check(false); }, restore: function () { unpinVideo(); restoreRoutine(); }, playing: function () { return playing; }, speed: function () { return loadPrefs().speed || 0.5; } });
    } else $('writeBox').classList.add('hidden');
    // A shared link rebuilds the same routine.
    if (qs.get('seed')) {
      if (qs.get('min')) $('ddMin').value = qs.get('min');
      if (qs.get('max')) $('ddMax').value = qs.get('max');
      $('optRepeats').checked = qs.get('rep') === '1';
      $('optPair').checked = qs.get('pair') === '1';
      state.prog = false; syncRepeatOption();
      if (qs.get('real') === '1') { var dr = /^(DMT|TUM)$/.test(qs.get('d')) ? qs.get('d') : 'TRA'; state.disc = dr; setDisc(dr, true); state.real = true; state.level = 0; syncLevel(); }
      var lv = parseInt(qs.get('lvl'), 10);
      if (lv >= 1 && lv <= (qs.get('d') === 'TUM' ? 3 : 10)) { var dq = /^(DMT|TUM)$/.test(qs.get('d')) ? qs.get('d') : 'TRA'; state.disc = dq; setDisc(dq, true); state.level = lv; state.real = false; state.routine = qs.get('rt') === '2' ? 2 : 1; syncLevel(); }
      else if (qs.get('min')) { state.level = 0; state.custom = false; state.real = false; syncLevel(); }
      if (qs.get('prog') === '1') { state.disc = 'TRA'; setDisc('TRA', true); applyPick('G'); }
      var ath = qs.get('ath');
      build(parseInt(qs.get('seed'), 10) || newSeed(), { athlete: ath === 'female' || ath === 'male' ? ath : null, v: qs.get('v') === '2' ? 2 : 1 });
    } else build(newSeed());             // open straight onto a routine
  }
  init();
})();
