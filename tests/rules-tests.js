/* Rules test cases. Used by tests/rules-test.html (browser) and `node tests/run.js`. */
function runRulesTests(R) {
  var results = [];
  function eq(name, actual, expected) {
    var ok = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ name: name, ok: ok, detail: ok ? '' : 'expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual) });
  }
  var none = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  // Disciplines
  eq('skill counts', R.SKILL_COUNTS, { TRP: 10, DMT: 2, TUM: 8, HD: 10 });
  eq('landing scale', R.LANDING_SCALE, [0, 0.1, 0.2, 0.3, 0.5, 1.0]);
  eq('skill scale', R.SKILL_SCALE, [0, 0.1, 0.2, 0.3, 0.4, 0.5]);

  // Base scores
  eq('TRP base 10 skills', R.baseScore('TRP', 10), 10);
  eq('TRP base 7 skills (incomplete)', R.baseScore('TRP', 7), 7);
  eq('DMT base 2 skills', R.baseScore('DMT', 2), 10);
  eq('DMT base 1 skill', R.baseScore('DMT', 1), 8);
  eq('DMT base 0 skills', R.baseScore('DMT', 0), 0);
  eq('TUM base 8 skills', R.baseScore('TUM', 8), 10);
  eq('TUM base 0 skills', R.baseScore('TUM', 0), 0);

  // Routine totals
  eq('clean TRP routine', R.computeRoutine('TRP', 10, none, 0).netScore, 10);
  eq('TRP with deductions', R.computeRoutine('TRP', 10, [0.1, 0.2, 0, 0, 0, 0, 0, 0, 0, 0], 0.3).netScore, 9.4);
  eq('float sum is clean (0.1+0.2)', R.computeRoutine('TRP', 10, [0.1, 0.2, 0, 0, 0, 0, 0, 0, 0, 0], 0).totalDeduct, 0.3);
  eq('landing ignored when routine incomplete', R.computeRoutine('TRP', 9, none, 1.0).totalDeduct, 0);
  eq('landing counts when complete', R.computeRoutine('TRP', 10, none, 1.0).totalDeduct, 1);
  eq('net score never below 0', R.computeRoutine('DMT', 2, [0.5, 0.5], 1.0).netScore, 8.0);
  eq('TUM complete', R.computeRoutine('TUM', 8, [0, 0, 0, 0, 0, 0, 0, 0.5], 1.0).netScore, 8.5);
  eq('empty DMT routine', R.computeRoutine('DMT', 0, [], 0).netScore, 0);

  // Severity colour bands
  eq('severity 0.0', R.severity(0), 'green');
  eq('severity 0.1', R.severity(0.1), 'green');
  eq('severity 0.2', R.severity(0.2), 'orange');
  eq('severity 0.3', R.severity(0.3), 'orange');
  eq('severity 0.4', R.severity(0.4), 'red');
  eq('severity 1.0', R.severity(1.0), 'red');

  // Input mappings: handwriting
  eq('digit 3 skill', R.digitValue('3', false), 0.3);
  eq('digit 4 skill', R.digitValue('4', false), 0.4);
  eq('digit 5 skill', R.digitValue('5', false), 0.5);
  eq('digit 10 skill', R.digitValue('10', false), 0.5);
  eq('digit 5 landing (0.5, not 1.0)', R.digitValue('5', true), 0.5);
  eq('digit 4 landing reads as 0.5', R.digitValue('4', true), 0.5);
  eq('digit 10 landing', R.digitValue('10', true), 1.0);
  eq('digit 7 invalid', R.digitValue('7', false), null);
  // Swipe
  eq('swipe left skill', R.swipeValue('left', false), 0.4);
  eq('swipe left landing', R.swipeValue('left', true), 0.5);
  eq('circle skill', R.swipeValue('circle', false), 0.5);
  eq('circle landing', R.swipeValue('circle', true), 1.0);
  eq('tap', R.swipeValue('tap', true), 0);
  // Multi-touch
  eq('5 fingers skill', R.multitouchValue(5, false, false), 0.5);
  eq('4 fingers landing', R.multitouchValue(4, false, true), 0.5);
  eq('5 fingers landing', R.multitouchValue(5, false, true), 1.0);
  eq('long swipe', R.multitouchValue(3, true, false), 0);
  // Keyboard
  eq('key 4 landing blocked', R.keyboardValue('4', true), null);
  eq('key 9 landing', R.keyboardValue('9', true), 1.0);
  eq('key 5 landing', R.keyboardValue('5', true), 0.5);
  eq('key 6 skill blocked', R.keyboardValue('6', false), null);
  eq('key 4 skill', R.keyboardValue('4', false), 0.4);


  // TRA landing: single deduction for the greater fault only (Newsletter 31 / TRA 20.2.2)
  eq('TRP outbounce 0.1 + movements 0.2 = 0.3', R.trpLanding(0.1, 0.2).total, 0.3);
  eq('TRP outbounce 0.1 + hand touch 0.5 = 0.5 (not 0.6)', R.trpLanding(0.1, 0.5).total, 0.5);
  eq('TRP outbounce 0.1 + fall 1.0 = 1.0', R.trpLanding(0.1, 1.0).total, 1.0);
  eq('TRP outbounce absorbed by greater fault', R.trpLanding(0.1, 0.5).outbounce, 0);
  eq('TRP stick + clean outbounce = 0', R.trpLanding(0, 0).total, 0);
  eq('TRP outbounce + movements never above 0.3', R.trpLanding(0.1, 0.3).total, 0.3);

  // Horizontal displacement: scale in force from 1 Nov 2026
  eq('HD scale', R.HD_SCALE, { centre: 0, inner: 0.1, edge: 0.3, corner: 0.5 });
  eq('HD centre', R.hdDeduction(0, 0), 0);
  eq('HD inner side box', R.hdDeduction(80, 10), 0.1);
  eq('HD side edge', R.hdDeduction(180, 20), 0.3);
  eq('HD top middle', R.hdDeduction(30, 90), 0.3);
  eq('HD corner', R.hdDeduction(190, 95), 0.5);
  eq('HD negative coords', R.hdDeduction(-190, -95), 0.5);
  eq('HD best/worst 10 skills range 5.0 to 10.0', [10 - 10 * R.HD_SCALE.corner, 10 - 10 * R.HD_SCALE.centre], [5, 10]);

  // DMT / TUM zones
  eq('DMT: zone A or B straight to the floor, no zone change (NL31)', [R.exitZoneChange('DMT', 1, 1), R.exitZoneChange('DMT', 2, 2)], [0, 0]);
  eq('DMT: zone A to the floor touching zone B or C', [R.exitZoneChange('DMT', 1, 2), R.exitZoneChange('DMT', 1, 3)], [0.2, 0.2]);
  eq('DMT: zone C to the floor', R.exitZoneChange('DMT', 3, 3), 0);
  eq('TUM: landing zone to the floor (NL31)', R.exitZoneChange('TUM', 1, 1), 0.2);
  eq('TUM: track or landing area to the floor', [R.exitZoneChange('TUM', 2, 2), R.exitZoneChange('TUM', 3, 3)], [0, 0]);
  eq('DMT zone changes A-B, A-C, B-C, B-A', [R.zoneChange('DMT', 1, 2), R.zoneChange('DMT', 1, 3), R.zoneChange('DMT', 2, 3), R.zoneChange('DMT', 2, 1)], [0.2, 0.2, 0.2, 0]);
  eq('TUM zone changes: zone-track, zone-area, track-area', [R.zoneChange('TUM', 1, 2), R.zoneChange('TUM', 1, 3), R.zoneChange('TUM', 2, 3)], [0.2, 0.2, 0]);
  eq('TUM track penalty', R.TUM_TRACK_PENALTY, 0.4);
  eq('CoP status', R.COP.status, 'verified');


  // Body positions (TRA 13.2)
  eq('open hip is straight', R.classifyPosition(150, 180), 'straight');
  eq('straight even with bent knees (hip rule only)', R.classifyPosition(150, 90), 'straight');
  eq('hip exactly 135 is not straight', R.classifyPosition(135, 180), 'pike');
  eq('hip 136 is straight', R.classifyPosition(136, 100), 'straight');
  eq('folded hip, extended knee = pike', R.classifyPosition(90, 136), 'pike');
  eq('folded hip, knee exactly 135 = tuck', R.classifyPosition(90, 135), 'tuck');
  eq('hip and knee 135 = tuck', R.classifyPosition(135, 135), 'tuck');
  eq('deep tuck', R.classifyPosition(60, 60), 'tuck');
  eq('position limit', R.POSITION_LIMIT, 135);

  // HD bed map
  eq('HD map has 11 cells', R.HD_CELLS.length, 11);
  eq('HD map: 1 centre, 2 inner, 4 edge, 4 corner cells', ['centre', 'inner', 'edge', 'corner'].map(function (z) { return R.HD_CELLS.filter(function (c) { return c.zone === z; }).length; }), [1, 2, 4, 4]);
  eq('HD map: only the middle cell is 0.0', R.hdCellsForValue(0).map(function (c) { return c.label; }), ['Centre']);
  eq('HD map: 0.1 is either side of the centre', R.hdCellsForValue(0.1).map(function (c) { return c.label; }), ['Inner Left', 'Inner Right']);
  eq('HD map: 0.3 is the top and bottom edges and the two ends', R.hdCellsForValue(0.3).map(function (c) { return c.label; }), ['Top Edge', 'Left End', 'Right End', 'Bottom Edge']);
  eq('HD map: the top edge is one cell across the middle three columns', R.hdCellByLabel('Top Edge').colSpan, 3);
  eq('HD map: 0.5 is the four corners', R.hdCellsForValue(0.5).map(function (c) { return c.label; }), ['Top Left Corner', 'Top Right Corner', 'Bottom Left Corner', 'Bottom Right Corner']);
  eq('HD map widths and heights cover the bed', [R.HD_MAP_COLS, R.HD_MAP_ROWS].map(function (a) { return Math.round(a.reduce(function (x, y) { return x + y; }, 0) * 100) / 100; }), [1, 1]);
  eq('HD map: every cell agrees with the zone geometry across its whole area', R.HD_CELLS.every(function (c) {
    var u0 = 0, w = 0, v0 = 0, i;
    for (i = 0; i < c.col; i++) u0 += R.HD_MAP_COLS[i];
    for (i = c.col; i < c.col + c.colSpan; i++) w += R.HD_MAP_COLS[i];
    for (i = 0; i < c.row; i++) v0 += R.HD_MAP_ROWS[i];
    var h = R.HD_MAP_ROWS[c.row];
    return [0.06, 0.5, 0.94].every(function (fx) { return [0.06, 0.5, 0.94].every(function (fy) {
      var u = (u0 + w * fx) * 2 - 1, v = 1 - (v0 + h * fy) * 2;
      return R.hdDeduction(u * 214, v * 107, 214, 107) === c.value; }); }); }), true);
  eq('HD map: label lookup ignores case and spaces', R.hdCellByLabel('  inner left ').id, 'r1c1');
  eq('HD map: older saved names for the split top and bottom edge still load', ['Top Left', 'Top Centre', 'Top Right', 'Bottom Right'].map(function (l) { return R.hdCellByLabel(l).label; }), ['Top Edge', 'Top Edge', 'Top Edge', 'Bottom Edge']);
  eq('HD map: unknown label is null', R.hdCellByLabel('Shape'), null);
  eq('HD map: tag list finds the zone', R.hdCellFromTags(['Shape', 'Top Right Corner']).value, 0.5);
  eq('HD map: no zone tag gives null', R.hdCellFromTags([]), null);

  // HD discipline: 10 skills, no landing, no fault tags
  eq('HD has 10 skills', R.maxSkills('HD'), 10);
  eq('HD has no landing', R.hasLanding('HD'), false);
  eq('HD has no fault pills', R.hasFaultPills('HD'), false);
  eq('only HD has the zone map', ['TRP', 'HD', 'DMT', 'TUM'].map(R.hasZoneMap), [false, true, false, false]);
  eq('TRP still has landing and fault pills', [R.hasLanding('TRP'), R.hasFaultPills('TRP')], [true, true]);
  eq('DMT and TUM still have landings', [R.hasLanding('DMT'), R.hasLanding('TUM')], [true, true]);
  eq('HD landing never active', R.isLandingActive('HD', 10), false);
  eq('TRP landing active on a full routine', R.isLandingActive('TRP', 10), true);
  eq('HD scale', R.HD_SKILL_SCALE, [0.0, 0.1, 0.3, 0.5]);
  eq('HD skill scale lookup', R.skillScale('HD'), [0.0, 0.1, 0.3, 0.5]);
  eq('TRP skill scale unchanged', R.skillScale('TRP'), R.SKILL_SCALE);
  eq('HD clean routine scores 10.0', R.computeRoutine('HD', 10, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0).netScore, 10.0);
  eq('HD ignores any landing value', R.computeRoutine('HD', 10, [0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0.5], 1.0).netScore, 9.4);
  eq('HD landing not counted in deductions', R.computeRoutine('HD', 10, [0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0.5], 1.0).totalDeduct, 0.6);
  eq('TRP landing still counts', R.computeRoutine('TRP', 10, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0.5).netScore, 9.5);
  eq('HD digits 0, 1, 3, 5', ['0', '1', '3', '5'].map(function (d) { return R.digitValue(d, false, 'HD'); }), [0.0, 0.1, 0.3, 0.5]);
  eq('HD rejects digits 2 and 4', [R.digitValue('2', false, 'HD'), R.digitValue('4', false, 'HD')], [null, null]);
  eq('HD keyboard 0, 1, 3, 5 only', ['0', '1', '2', '3', '4', '5', '9'].map(function (k) { return R.keyboardValue(k, false, 'HD'); }), [0.0, 0.1, null, 0.3, null, 0.5, null]);
  eq('HD swipes', ['tap', 'up', 'down', 'circle'].map(function (d) { return R.swipeValue(d, false, 'HD'); }), [0.0, 0.1, 0.3, 0.5]);
  eq('HD ignores sideways swipes', [R.swipeValue('left', false, 'HD'), R.swipeValue('right', false, 'HD')], [null, null]);
  eq('HD multi-touch', [1, 2, 3, 5].map(function (n) { return R.multitouchValue(n, false, false, 'HD'); }), [0.1, 0.3, 0.5, 0.5]);
  eq('other disciplines keep the normal scale', [R.digitValue('2', false, 'TRP'), R.keyboardValue('4', false, 'DMT'), R.swipeValue('right', false, 'TUM')], [0.2, 0.4, 0.2]);

  return results;
}
if (typeof module !== 'undefined') module.exports = runRulesTests;
