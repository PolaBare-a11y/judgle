/* ==========================================================================
   ELECTRONIC JUDGING INTERFACE: DIFFICULTY (rtinput.html)
   The judge writes each DD code by hand, eyes on the athlete. Reading the ink and the totals: js/dd-live-rules.js. The pad: js/dd-ink.js.
   js/rtinput.js runs the page (setup, header, review, log) and hands over to window.RtDD when currentInterface is 'difficulty'.
   A live routine has no answers: the review is the judge's own codes, their DD, repeats and the total.
   ========================================================================== */
(function () {
  'use strict';
  var L = window.DDLive, P = window.DDPadRules, S = window.JudgleStorage, K = S.KEYS, esc = window.JudgleUtils.escapeHtml;
  var $ = function (id) { return document.getElementById(id); };
  var RULES = { TRP: 'TRA', DMT: 'DMT', TUM: 'TUM' };
  var END_MS = 2200, END_UNSURE_MS = 4000;     // finish by itself this long after the last skill; longer if any are blank. Longer than a skill takes,
                                               // so a count that is wrong can't end the routine early
  var PASS_READ_MS = 200;                      // tumbling: read the pass again when the finger has been up this long
  var KEEP_INK = 20;                           // logged routines that keep their ink
  var TEACH_EACH = 2, TEACH_MS = 700, THUMB = [76, 44];
  var SAY = { '-': 'a dash (no twist)', 'o': 'tuck (your circle)', '<': 'pike (however you write it)', '/': 'straight (your stroke)', '(': 'round-off (', f: 'flic-flac f', '^': 'whipback ^' };

  var prefs = S.getJSON(K.rtDdPrefs, null) || {}, reader = null, timer = null;
  var rec = null;        // the routine on screen: { disc, athlete, entries: [{ code, first, sure, strokes, typed, notRepeat, why }] }
  var live = null;       // while writing: { open: strokes of the skill being written, reading, ink: every stroke of a tumbling pass, read: strokes read so far }
  var lesson = null;     // while teaching: { marks, step, strokes, samples }
  function list(key) { var v = S.getJSON(key, []); return Array.isArray(v) ? v : []; }
  function fmt(tenths) { return (tenths / 10).toFixed(1); }
  function rules() { return RULES[rec ? rec.disc : currentDiscipline]; }
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }      // no sounds: other judges are working

  // Standard marks, the ones taught, the ones from DD Pad routines, and the misreads put right here
  function ready() {
    var marks = list(K.ddPadMarks);
    reader = L.reader(marks.concat(P.learn(list(K.ddPadTries), marks), list(K.ddLearnt)));
  }

  /* ---------- Setup ---------- */
  function role(kind) {
    var dd = kind === 'difficulty';
    prefs.role = dd ? kind : 'execution'; S.setJSON(K.rtDdPrefs, prefs);
    $('roleExecCard').classList.toggle('selected', !dd); $('roleDdCard').classList.toggle('selected', dd);
    $('execSetup').classList.toggle('hidden', dd); $('ddSetup').classList.toggle('hidden', !dd);
    ['TRP', 'DMT', 'TUM'].forEach(function (d) { $({ TRP: 'discTrpCard', DMT: 'discDmtCard', TUM: 'discTumCard' }[d]).querySelector('p').textContent = JudgleRules.SKILL_COUNTS[d] + ' Skills' + (dd ? '' : ' + Landing'); });
    setup();
  }
  function setup() {
    var taught = list(K.ddPadMarks).length > 0;
    $('ddPause').value = prefs.pause || '400'; $('ddAthlete').value = prefs.athlete || 'female';
    $('ddAthleteField').classList.toggle('hidden', currentDiscipline === 'DMT');
    $('ddTaught').textContent = taught ? 'Judgle knows your writing.' : 'Judgle reads you best once it knows your writing. It takes about a minute.';
    $('ddTeach').textContent = taught ? 'Teach my marks again' : 'Teach my marks';
    $('ddForget').classList.toggle('hidden', !taught && !list(K.ddLearnt).length);
  }
  function pref(name, value) { prefs[name] = value; S.setJSON(K.rtDdPrefs, prefs); }

  /* ---------- Writing ---------- */
  var pad = DDInk.pad($('ddCanvas'), $('ddPadBox'), {
    ready: function () { return !!(lesson || live); },
    dots: function () { return !lesson && rules() === 'TUM'; },
    stroke: function (s) {
      if (lesson) { lesson.strokes.push(s); return; }
      if (rules() === 'TUM') { live.ink.push(s); return; }
      live.open.push(s);
      live.reading = reader.skill(live.open, rules(), L.landed(rules(), rec.entries));
    }
  });

  // Called by startRoutine() once the page has switched to the pad
  function begin(entries) {
    ready();
    rec = { disc: currentDiscipline, athlete: prefs.athlete || 'female', entries: entries || [] };
    live = { open: [], reading: null, ink: [], read: 0 };
    if (rules() === 'TUM' && entries) live.ink = entries.reduce(function (a, e) { return a.concat(e.strokes || []); }, []);
    $('ddPrompt').classList.add('hidden');
    pad.fresh(); pad.lifted = performance.now();
    setTimeout(pad.size, 50);
    run(tick); status();
  }
  function run(fn) { clearInterval(timer); timer = setInterval(fn, 30); }
  function stop() { clearInterval(timer); timer = null; live = null; lesson = null; }

  function tick() {
    if (!live || pad.busy()) return;
    var quiet = performance.now() - pad.lifted, max = getMaxSkills(), n = rec.entries.length;
    if (rules() === 'TUM') {
      if (live.read !== live.ink.length && quiet > PASS_READ_MS) readPass();
      var last = rec.entries[rec.entries.length - 1], landed = last && !live.left && !/^[(f^]$/.test(last.code);
      if (landed && quiet > (n >= max ? END_MS : END_UNSURE_MS) && n > 2) finishRoutineEarly();
      return;
    }
    if (live.open.length && P.finished(live.reading, quiet, Number(prefs.pause || 400))) endSkill();
    else if (!live.open.length && n >= max && quiet > (rec.entries.every(function (e) { return e.code; }) ? END_MS : END_UNSURE_MS)) finishRoutineEarly();
  }
  // The pause always moves on. A skill that can't be read is left blank, with its ink.
  function endSkill() {
    var e = L.entry(live.reading, live.open);
    rec.entries = L.rejoin(reader, rules(), rec.entries.concat([e]));
    buzz(e.sure ? 30 : [40, 70, 40]);
    live.open = []; live.reading = null; pad.show([]);
    changed();
  }
  function readPass() {
    var r = reader.pass(live.ink), before = rec.entries.length;
    live.read = live.ink.length; live.left = r.open.length;
    rec.entries = r.elements.map(function (x) { return { code: x.code, first: x.code, sure: x.sure, strokes: x.strokes }; });
    if (rec.entries.length > before) buzz(30);
    pad.show(r.open);
    changed();
  }
  function changed() { currentSkillIndex = Math.min(rec.entries.length, getMaxSkills()); updateCounter(); status(); saveDraft(); }
  function status() {
    var t = L.totals(rules(), rec.entries, rec.athlete), n = rec.entries.length, r = t.rows[n - 1];
    $('ddStatus').textContent = !n ? 'Write the first ' + (rules() === 'TUM' ? 'element' : 'skill') : n + '   ' + (r.own === null ? '?' : r.full) + (r.repeatOf >= 0 ? '   repeat' : '') + '   DD ' + fmt(t.total);
  }

  // Finish tapped or reached: whatever is on the pad counts
  function flush() {
    if (!live) return;
    if (rules() === 'TUM') { if (live.read !== live.ink.length) readPass(); if (live.left && live.ink.length) leftover(); }
    else if (live.open.length) endSkill();
  }
  function leftover() {                                          // the end of a pass that made no whole element: kept as a blank, with its ink
    var used = rec.entries.reduce(function (a, e) { return a + e.strokes.length; }, 0), rest = live.ink.slice(used);
    if (rest.length) { rec.entries.push({ code: '', first: '', sure: false, strokes: rest }); live.left = 0; changed(); }
  }
  function undo() {
    if (!live) return;
    if (rules() === 'TUM') {
      var e = rec.entries[rec.entries.length - 1], n = live.left || (e ? e.strokes.length : 0);
      if (!n) { showUndoToast('Nothing to undo'); return; }
      live.ink = live.ink.slice(0, live.ink.length - n); live.read = -1; readPass(); showUndoToast('Undone'); return;
    }
    if (live.open.length) { live.open = []; live.reading = null; pad.show([]); showUndoToast('Cleared'); return; }
    if (!rec.entries.length) { showUndoToast('Already at Skill 1'); return; }
    rec.entries.pop(); showUndoToast('Undone Skill ' + (rec.entries.length + 1)); pad.lifted = performance.now(); changed();
  }

  /* ---------- Review ---------- */
  var tools = -1;                                               // the row whose Insert and Remove buttons are showing
  function render() {
    var t = L.totals(rules(), rec.entries, rec.athlete), short = rec.entries.length;
    $('ddBanner').innerHTML = '<div class="score-box"><span class="score-lbl">Skills</span><div class="dd-count">' + short + '</div></div>' +
      (rec.disc === 'DMT' ? '' : '<div class="score-box"><span class="score-lbl">Bonus</span><div class="dd-count">' + fmt(t.bonus) + '</div>' +
        '<select class="dd-who" data-on-change=\'["ddWho", "$value"]\' aria-label="Athlete, for the bonus"><option value="female">Women</option><option value="male"' + (rec.athlete === 'male' ? ' selected' : '') + '>Men</option></select></div>') +
      '<div class="score-box"><span class="score-lbl">Total DD</span><div class="score-val' + (t.missing ? ' dd-part' : '') + '" id="ddTotal">' + fmt(t.total) + '</div>' +
      (t.missing ? '<div class="dd-missing" id="ddMissing">' + t.missing + (t.missing === 1 ? ' skill' : ' skills') + ' missing</div>' : '') + '</div>';
    $('reviewList').innerHTML = rec.entries.map(function (e, i) { return row(e, t.rows[i], i, t); }).join('') +
      '<button type="button" class="dd-add" data-on-click=\'["ddInsert", ' + rec.entries.length + ']\'>+ Add a skill</button>';
    $('reviewList').querySelectorAll('[data-ink]').forEach(function (c) { DDInk.thumb(c, rec.entries[+c.getAttribute('data-ink')].strokes, THUMB[0], THUMB[1]); });
    updateReviewLogHeader();
  }
  function act(fn, i, label) { return '<button type="button" class="dd-act" data-on-click=\'["' + fn + '", ' + i + ']\'>' + label + '</button>'; }
  function row(e, r, i) {
    var bits = '', edited = e.typed && e.strokes && e.strokes.length && e.code !== e.first;
    if (r.repeatOf >= 0) bits += '<span class="dd-rep">Repeat of skill ' + (r.repeatOf + 1) + ': ' + fmt(r.own) + ' not counted</span>' + (rec.disc === 'TUM' ? '' : act('ddNotRepeat', i, 'Not a repeat'));
    else if (e.notRepeat) bits += '<span class="dd-note">Counted: not a repeat</span>' + act('ddNotRepeat', i, 'Undo');
    if (edited && !e.why) bits += act('ddMisread', i, 'Misread') + act('ddMine', i, 'I wrote it wrong');
    else if (edited) bits += '<span class="dd-note">' + (e.why === 'misread' ? 'Misread: Judgle will learn from it' : 'You wrote ' + (esc(e.first) || 'something else')) + '</span>';
    if (r.own === null) bits += '<span class="dd-note">' + (e.code ? 'Not a code Judgle knows' : e.strokes && e.strokes.length ? 'Couldn\'t read this: type it' : 'Type the code') + '</span>';
    if (tools === i) bits += act('ddInsert', i, 'Insert above') + act('ddRemove', i, 'Remove');
    return '<div class="dd-row' + (r.repeatOf >= 0 ? ' repeat' : '') + (r.own === null ? ' blank' : !e.sure && !e.typed ? ' unsure' : '') + '">' +
      '<button type="button" class="dd-num" data-on-click=\'["ddTools", ' + i + ']\' aria-label="Skill ' + (i + 1) + ': insert or remove">' + (i + 1) + '</button>' +
      (e.strokes && e.strokes.length ? '<canvas class="dd-ink" data-ink="' + i + '" role="img" aria-label="Your writing"></canvas>' : '<span class="dd-ink"></span>') +
      '<input type="text" class="dd-code" value="' + esc(r.own === null ? e.code : r.full) + '" data-on-change=\'["ddEdit", ' + i + ', "$value"]\' autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="DD code, skill ' + (i + 1) + '">' +
      '<span class="dd-val">' + (r.dd === null ? '?' : fmt(r.dd)) + (r.bonus ? '<small class="dd-bonus">+' + fmt(r.bonus) + '</small>' : '') + '<small class="dd-sum">' + fmt(r.sum) + '</small></span>' +
      (bits ? '<div class="dd-bits">' + bits + '</div>' : '') + '</div>';
  }
  function update() { render(); keepReviewEdit(); }
  function edit(i, value) {
    var e = rec.entries[i], was = L.totals(rules(), rec.entries, rec.athlete).rows[i], v = String(value).trim();
    if (v === (was.own === null ? e.code : was.full)) return;
    e.code = v; e.typed = true; e.why = null; e.notRepeat = false; update();
  }
  // Only a misread teaches Judgle: a judge's own slip would teach it that their 3 is a 1
  function misread(i) {
    var e = rec.entries[i], got = [];
    e.why = 'misread'; ready();
    if (e.strokes) got = L.marksOf(reader, e.strokes, rules(), e.code);
    if (got.length) S.setJSON(K.ddLearnt, L.keepMarks(list(K.ddLearnt), got));
    update();
  }

  /* ---------- Log and the unfinished routine ---------- */
  function light(e) { var o = {}; ['code', 'first', 'sure', 'typed', 'notRepeat', 'why', 'strokes'].forEach(function (k) { if (e[k] !== undefined) o[k] = e[k]; }); return o; }
  // The parts of a log entry that are about difficulty. The execution fields stay, empty, so nothing that reads the log trips over them.
  function logged() {
    var t = L.totals(rules(), rec.entries, rec.athlete);
    return { kind: 'dd', discipline: rec.disc, interface: 'DIFFICULTY', athlete: rec.athlete, entries: rec.entries.map(light), skillsPerformed: rec.entries.length, maxSkills: JudgleRules.SKILL_COUNTS[rec.disc],
      codes: t.rows.map(function (r) { return r.own === null ? '?' : r.full + (r.repeatOf >= 0 ? ' (repeat)' : ''); }), ddTotal: t.total / 10, ddBonus: t.bonus / 10, missing: t.missing,
      skillDeductions: [], landingDeduction: null, totalDeductions: 0, netScore: 0 };
  }
  function trimInk(log) {
    var n = 0;
    for (var i = log.length - 1; i >= 0; i--) if (log[i].kind === 'dd' && ++n > KEEP_INK) log[i].entries.forEach(function (e) { delete e.strokes; });
  }
  function load(entry) { stop(); tools = -1; rec = { disc: entry.discipline, athlete: entry.athlete || 'female', entries: (entry.entries || []).map(light) }; }
  function draft() { return { kind: 'dd', phase: phase, discipline: rec.disc, athlete: rec.athlete, title: currentRoutineTitle, skillIndex: rec.entries.length, entries: rec.entries.map(light) }; }
  function goodDraft(d) { return d && d.kind === 'dd' && RULES[d.discipline] && Array.isArray(d.entries) && (d.phase === 'routine' || d.phase === 'review'); }

  /* ---------- Teaching ---------- */
  function teach() {
    lesson = { marks: L.TEACH[RULES[currentDiscipline]], step: 0, strokes: [], samples: [] };
    $('setupScreen').classList.add('hidden'); $('ddScreen').classList.remove('hidden'); $('ddPrompt').classList.remove('hidden'); $('ddStatus').textContent = '';
    pad.fresh(); setTimeout(pad.size, 50); ask(); run(teachTick);
  }
  function ask(note) {
    var name = lesson.marks[Math.floor(lesson.step / TEACH_EACH)];
    $('ddAsk').textContent = 'Write: ' + (SAY[name] || name);
    $('ddAskNote').textContent = note || (lesson.step % TEACH_EACH + 1) + ' of ' + TEACH_EACH + '. Mark ' + (Math.floor(lesson.step / TEACH_EACH) + 1) + ' of ' + lesson.marks.length;
  }
  function teachTick() {
    if (!lesson || !lesson.strokes.length || pad.busy() || performance.now() - pad.lifted < TEACH_MS) return;
    var s = lesson.strokes; lesson.strokes = []; pad.show([]);
    if (s.length > 2) { buzz([40, 70, 40]); ask('One mark at a time, in one or two strokes. Try again.'); return; }
    lesson.samples.push({ name: lesson.marks[Math.floor(lesson.step / TEACH_EACH)], strokes: s.map(function (x) { return x.pts; }) });
    lesson.step++; buzz(30);
    if (lesson.step < lesson.marks.length * TEACH_EACH) { ask(); return; }
    // marks this lesson didn't cover (tumbling has three more) are kept
    var known = lesson.marks; S.setJSON(K.ddPadMarks, lesson.samples.concat(list(K.ddPadMarks).filter(function (m) { return known.indexOf(m.name) < 0; })));
    teachEnd();
  }
  function teachEnd() {
    lesson = null; stop(); $('ddPrompt').classList.add('hidden'); $('ddScreen').classList.add('hidden'); $('setupScreen').classList.remove('hidden'); setup();
  }

  window.ddRole = role;
  window.ddPref = function (name, value) { pref(name, value); };
  window.ddTeach = teach; window.ddTeachEnd = teachEnd;
  window.ddForget = function () { if (confirm('Forget the marks you taught Judgle, and what it has learned from your corrections?')) { S.remove(K.ddPadMarks); S.remove(K.ddLearnt); setup(); } };
  window.ddWho = function (v) { rec.athlete = v; pref('athlete', v); update(); };
  window.ddEdit = edit; window.ddMisread = misread;
  window.ddMine = function (i) { rec.entries[i].why = 'mine'; update(); };
  window.ddNotRepeat = function (i) { rec.entries[i].notRepeat = !rec.entries[i].notRepeat; update(); };
  window.ddTools = function (i) { tools = tools === i ? -1 : i; render(); };
  window.ddInsert = function (i) { rec.entries.splice(i, 0, { code: '', first: '', sure: true, typed: true }); tools = -1; update(); var box = $('reviewList').querySelectorAll('.dd-code')[i]; if (box) box.focus(); };
  window.ddRemove = function (i) { rec.entries.splice(i, 1); tools = -1; update(); };

  window.RtDD = {
    begin: begin, stop: stop, flush: flush, undo: undo, render: render, logged: logged, trimInk: trimInk, load: load, draft: draft, goodDraft: goodDraft, setup: setup,
    count: function () { return rec ? rec.entries.length : 0; }, review: function () { stop(); tools = -1; },
    resume: function (d) { rec = { disc: d.discipline, athlete: d.athlete || 'female', entries: d.entries.map(light) }; if (d.phase === 'routine') begin(rec.entries); else stop(); }
  };
  role(prefs.role);
  renderResumeCard();                                          // an unfinished difficulty routine can only be offered now
})();
