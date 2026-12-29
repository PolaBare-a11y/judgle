/* ==========================================================================
   ELECTRONIC JUDGING INTERFACE: DIFFICULTY (rtinput.html)
   The judge writes each DD code by hand, eyes on the athlete. Reading the ink and the totals: js/dd-live-rules.js. The pad,
   writing and teaching: js/dd-ink.js, shared with the Difficulty Trainer.
   js/rtinput.js runs the page (setup, header, review, log) and hands over to window.RtDD when currentInterface is 'difficulty'.
   A live routine has no answers: the review is the judge's own codes, their DD, repeats and the total.
   ========================================================================== */
(function () {
  'use strict';
  var L = window.DDLive, S = window.JudgleStorage, K = S.KEYS, esc = window.JudgleUtils.escapeHtml;
  var $ = function (id) { return document.getElementById(id); };
  var RULES = { TRP: 'TRA', DMT: 'DMT', TUM: 'TUM' };
  // Every skill written: finish as soon as the pause is up (owner, Dec 2026). But if a pause may have split a skill in two (one is blank, or two
  // were begun closer together than skills can be), the last skill may be still to come: wait longer than a skill takes.
  var SKILL_MS = 900, SPLIT_WAIT_MS = 2200;
  var REST_MS = 4000;                          // a tumbling pass can be read as fewer than eight elements, so it also ends after a rest
  var KEEP_INK = 20;                           // logged routines that keep their ink
  var THUMB = [76, 44];

  var prefs = S.getJSON(K.rtDdPrefs, null) || {}, timer = null;
  var rec = null;        // the routine on screen: { disc, athlete, entries: [{ code, first, sure, strokes, typed, notRepeat, why }] }
  var live = null;       // while writing: DDInk.writer
  var lesson = null;     // while teaching: DDInk.lesson
  function fmt(tenths) { return (tenths / 10).toFixed(1); }
  function rules() { return RULES[rec ? rec.disc : currentDiscipline]; }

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
    var taught = DDInk.taught();
    $('ddPause').value = prefs.pause || '400'; $('ddAthlete').value = prefs.athlete || 'female';
    $('ddAthleteField').classList.toggle('hidden', currentDiscipline === 'DMT');
    $('ddTaught').textContent = taught ? 'Judgle knows your writing.' : 'Judgle reads you best once it knows your writing. It takes about a minute.';
    $('ddTeach').textContent = taught ? 'Teach my marks again' : 'Teach my marks';
    $('ddForget').classList.toggle('hidden', !taught && !S.getJSON(K.ddLearnt, null));
  }
  function pref(name, value) { prefs[name] = value; S.setJSON(K.rtDdPrefs, prefs); }

  /* ---------- Writing ---------- */
  var pad = DDInk.pad($('ddCanvas'), $('ddPadBox'), {
    ready: function () { return !!(lesson || live); },
    dots: function () { return !lesson && rules() === 'TUM'; },
    stroke: function (s) { (lesson || live).stroke(s); }
  });

  // Called by startRoutine() once the page has switched to the pad
  function begin(entries) {
    rec = { disc: currentDiscipline, athlete: prefs.athlete || 'female', entries: entries || [] };
    live = DDInk.writer(pad, { disc: rules(), reader: DDInk.known(), pause: Number(prefs.pause || 400), entries: rec.entries, changed: changed });
    $('ddPrompt').classList.add('hidden');
    pad.fresh(); pad.lifted = performance.now();
    setTimeout(pad.size, 50);
    run(tick); status();
  }
  function run(fn) { clearInterval(timer); timer = setInterval(fn, 30); }
  function stop() { clearInterval(timer); timer = null; live = null; lesson = null; }

  function tick() {
    if (!live) return;
    live.tick();
    var max = getMaxSkills(), n = rec.entries.length;
    if (!live.settled()) return;
    var tum = rules() === 'TUM', wait = !tum && split() ? SPLIT_WAIT_MS : Number(prefs.pause || 400);
    if (n >= max ? live.quiet() >= wait : tum && n > 2 && live.quiet() > REST_MS) finishRoutineEarly();
  }
  function split() {
    return rec.entries.some(function (e, i) {
      var before = rec.entries[i - 1], a = before && before.strokes && before.strokes[0], b = e.strokes && e.strokes[0];
      return !e.code || !!a && !!b && b.t0 - a.t0 < SKILL_MS;
    });
  }
  function changed(entries) { rec.entries = entries; currentSkillIndex = Math.min(rec.entries.length, getMaxSkills()); updateCounter(); status(); saveDraft(); }
  function status() {
    var t = L.totals(rules(), rec.entries, rec.athlete), n = rec.entries.length, r = t.rows[n - 1];
    $('ddStatus').textContent = !n ? 'Write the first ' + (rules() === 'TUM' ? 'element' : 'skill') : n + '   ' + (r.own === null ? '?' : r.full) + (r.repeatOf >= 0 ? '   repeat' : '') + '   DD ' + fmt(t.total);
  }

  // Finish tapped or reached: whatever is on the pad counts
  function flush() { if (live) live.flush(); }
  function undo() {
    if (!live) return;
    var n = rec.entries.length, what = live.undo();
    showUndoToast(what === 'mark' ? 'Cleared' : what ? 'Undone Skill ' + n : 'Nothing to undo');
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
    var e = rec.entries[i];
    e.why = 'misread';
    if (e.strokes) DDInk.learn(L.marksOf(DDInk.known(), e.strokes, rules(), e.code));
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
    $('setupScreen').classList.add('hidden'); $('ddScreen').classList.remove('hidden'); $('ddPrompt').classList.remove('hidden'); $('ddStatus').textContent = '';
    pad.fresh(); setTimeout(pad.size, 50);
    lesson = DDInk.lesson(pad, { disc: RULES[currentDiscipline], ask: function (text, note) { $('ddAsk').textContent = text; $('ddAskNote').textContent = note; }, done: teachEnd });
    run(function () { if (lesson) lesson.tick(); });
  }
  function teachEnd() {
    lesson = null; stop(); $('ddPrompt').classList.add('hidden'); $('ddScreen').classList.add('hidden'); $('setupScreen').classList.remove('hidden'); setup();
  }

  window.ddRole = role;
  window.ddPref = function (name, value) { pref(name, value); };
  window.ddTeach = teach; window.ddTeachEnd = teachEnd;
  window.ddForget = function () { if (confirm('Forget the marks you taught Judgle, and what it has learned from your corrections?')) { DDInk.forget(); setup(); } };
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
  role(prefs.role); DDInk.warmUp();
  renderResumeCard();                                          // an unfinished difficulty routine can only be offered now
})();
