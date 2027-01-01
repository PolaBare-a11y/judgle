/* JUDGLE STORAGE - one place for every localStorage key and safe read/write helpers. */
(function (root) {
  'use strict';
  var KEYS = {
    theme: 'judgle_theme',
    patterns: 'judgle_patterns_v2',                 // shared handwriting templates [{name, points}]
    patternsMigrated: 'judgle_patterns_migrated_v2',
    legacyPatternsJed: 'judgle_custom_pdollar_templates_v1',
    legacyPatternsRtinput: 'judgle_custom_templates_v1',
    routineLogs: 'judgle_routine_logs_v1',
    routineDraft: 'judgle_routine_draft_v1',       // routine being judged in rtinput and not in the log yet (offered again after a reload)
    branding: 'judgle_course_branding_v1',
    landingsPackage: 'wgym_landing_pkg_v1',
    legacyLandingsPackage: 'fig_landing_pkg_v1',   // read once and moved to landingsPackage
    landingsHistory: 'judgle_landings_history_v1',  // Landings Trainer: the last landings per discipline and the kinds still missed (js/landings-rules.js)
    watchedResources: 'watchedResources',
    helpSeen: 'judgle_help_seen_v1',
    sporttechProxy: 'judgle_integrity_proxy',      // proxy address, shared by integrity / qualify / athlete
    ddPrefs: 'judgle_dd_prefs',
    ddPadPrefs: 'judgle_ddpad_prefs',
    ddPadMarks: 'judgle_ddpad_marks',              // Writing DD codes: the judge's own marks, taught on the page [{name, strokes}]
    ddPadTries: 'judgle_ddpad_tries',              // Writing DD codes: the last routines written in the Difficulty Trainer, with the ink
    ddLearnt: 'judgle_dd_learnt',                  // the judge's marks learned from misreads put right (Electronic Judging, Difficulty)
    rtDdPrefs: 'judgle_rtinput_dd_prefs',          // Electronic Judging: execution or difficulty, the pause and the athlete
    qiraAudio: 'judgle_qira_audio',
    qiraVisited: 'judgle_qira_visited',            // Qira opened before: Guided is first, and already on, only on the first visit
    assessJudge: 'judgle_assess_judge',            // judge assessment sign-in: course code, name, GA number (js/judgle-signin.js)
    assessDrafts: 'judgle_assess_drafts',          // answers typed but not yet saved to the server, per course and judge
    assessAdmin: 'judgle_assess_admin',            // GA admin sign-in and name (js/judgle-signin.js); never the password
    assessPreview: 'judgle_assess_preview',        // exam pack the admin is previewing as a judge
    allocSignin: 'judgle_alloc_signin',            // judge allocation sign-in (js/judgle-signin.js); never the password
    allocCache: 'judgle_alloc_cache',              // judge allocation plan kept on this device while signed in (tab only, or 30 days)
    editorSignin: 'judgle_qualify_editor',         // editor sign-in (js/judgle-signin.js), shared by AGC Qualification, Events and Judge History
    squadSignin: 'judgle_squad_signin',            // Squad: a selector's sign-in (js/judgle-signin.js); never the password, and never the squad
    judgeHistoryFilters: 'judgle_judge_history_filters'  // Judge History filters (no judge data: panels are never kept on the device)
  };
  function getJSON(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw === null ? fallback : JSON.parse(raw); } catch (e) { return fallback; }
  }
  function setJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  function remove(key) { try { localStorage.removeItem(key); } catch (e) {} }

  /* One-time, non-destructive merge of patterns trained separately in jed and rtinput. */
  function migratePatterns() {
    if (getJSON(KEYS.patternsMigrated, false)) return;
    var merged = getJSON(KEYS.patterns, []);
    var jed = getJSON(KEYS.legacyPatternsJed, []);
    var rt = getJSON(KEYS.legacyPatternsRtinput, []);
    if (Array.isArray(jed)) jed.forEach(function (i) { if (i && i.name && Array.isArray(i.points)) merged.push({ name: String(i.name), points: i.points }); });
    if (Array.isArray(rt)) rt.forEach(function (i) { if (i && i.digit && Array.isArray(i.points)) merged.push({ name: String(i.digit), points: i.points }); });
    setJSON(KEYS.patterns, merged);
    setJSON(KEYS.patternsMigrated, true);
  }
  /* Move a value saved under an old key name to its new key (once; never overwrites newer data). */
  function migrateKey(oldKey, newKey) {
    try {
      var old = localStorage.getItem(oldKey);
      if (old !== null && localStorage.getItem(newKey) === null) localStorage.setItem(newKey, old);
      if (old !== null) localStorage.removeItem(oldKey);
    } catch (e) {}
  }
  migrateKey(KEYS.legacyLandingsPackage, KEYS.landingsPackage);

  root.JudgleStorage = { KEYS: KEYS, getJSON: getJSON, setJSON: setJSON, remove: remove, migratePatterns: migratePatterns, migrateKey: migrateKey };
})(window);
