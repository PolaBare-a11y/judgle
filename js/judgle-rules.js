/* ==========================================================================
   JUDGLE RULES - single source of truth for scoring rules used across the suite.
   Edit values here; every tool picks them up. Run tests/rules-test.html after changes.

   STATUS: verified against the World Gymnastics (WGYM, formerly FIG) Trampoline Code of Points 2025-2028 and
   Newsletters 31, 32 and 33 (newsletters take precedence over the CoP text).
   ========================================================================== */
(function (root) {
  'use strict';

  var COP = {
    edition: 'World Gymnastics Trampoline Code of Points 2025-2028 (2 June 2025 edition, posted 21 July 2025), with Newsletters 31, 32 and 33',
    status: 'verified',
    note: 'Newsletters take precedence over the Code of Points text. HD uses the scale in force from 1 Nov 2026.',
    references: {
      skillScale:   'TRA 20.1, TUM 19.1, DMT 19.1 (0.0 to 0.5 per element)',
      landingScale: 'TRA 20.2.2, TUM 19.2.2, DMT 19.2.2 (0.1-0.3, 0.5, 1.0)',
      baseScore:    'Maximum mark for interrupted exercises (TRA 19.7, TUM 14.4, DMT 14.5)',
      greaterFault: 'TRA 20.2.2: a single deduction for the greater fault only',
      hd:           'TRA 22 and Newsletter 32 (0.1 / 0.3 / 0.5 from 1 Nov 2026)',
      zoneChange:   'TUM 18.8.2, DMT 18.8.3 (+0.2 stepping into a worse zone); Newsletter 31 Q&A (stepping straight to the floor)',
      tumTrack:     'TUM 15.3 (0.4 CJP penalty when the last element is not landed in the landing area)',
      position:     'TRA 13.2 (Straight / Pike / Tuck use a 135 degree limit at the hip and knee)',
      stability:    'Newsletter 32 Q&A 1 (turning before totally stable: 0.2 TRA, 0.3 TUM/DMT)'
    }
  };

  var DISCIPLINES = {
    TRP: { id: 'TRP', name: 'Trampoline',             fullName: 'TRAMPOLINE',            skills: 10 },
    DMT: { id: 'DMT', name: 'Double Mini-Trampoline', fullName: 'DOUBLE MINI TRAMPOLINE', skills: 2 },
    TUM: { id: 'TUM', name: 'Tumbling',               fullName: 'TUMBLING',               skills: 8 },
    // Horizontal displacement panel: one deduction per skill, no landing, no execution fault tags
    HD:  { id: 'HD',  name: 'Horizontal Displacement', fullName: 'HORIZONTAL DISPLACEMENT', skills: 10, landing: false, faultPills: false, zoneMap: true }
  };
  var SKILL_COUNTS = { TRP: 10, DMT: 2, TUM: 8, HD: 10 };

  /* Execution deduction scales (per skill, and landing) */
  var SKILL_SCALE   = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5];
  var LANDING_SCALE = [0.0, 0.1, 0.2, 0.3, 0.5, 1.0];
  /* HD deductions per skill (Newsletter 32 zones): centre, inner sides, edges, corners */
  var HD_SKILL_SCALE = [0.0, 0.1, 0.3, 0.5];

  var SWIPE_LABELS = { tap: 'Tap', up: 'Flick Up', down: 'Flick Down', right: 'Swipe Right', left: 'Swipe Left', circle: 'Circle' };

  function round1(n) { return Math.round(n * 10) / 10; }
  function maxSkills(disc) { return SKILL_COUNTS[disc] || 10; }
  function fullName(disc) { return (DISCIPLINES[disc] || DISCIPLINES.TRP).fullName; }
  function hasLanding(disc) { var d = DISCIPLINES[disc]; return !d || d.landing !== false; }
  function hasFaultPills(disc) { var d = DISCIPLINES[disc]; return !d || d.faultPills !== false; }
  function hasZoneMap(disc) { var d = DISCIPLINES[disc]; return !!(d && d.zoneMap); }
  function skillScale(disc) { return disc === 'HD' ? HD_SKILL_SCALE : SKILL_SCALE; }
  function isLandingActive(disc, performed) { return hasLanding(disc) && performed === maxSkills(disc); }

  /* Starting score for the skills actually performed */
  function baseScore(disc, performed) {
    performed = Math.max(0, performed | 0);
    if (disc === 'DMT') return performed >= 2 ? 10.0 : (performed === 1 ? 8.0 : 0.0);
    if (disc === 'TUM') return performed > 0 ? performed + 2.0 : 0.0;
    return performed * 1.0; // TRP
  }

  /* Routine total. Landing only counts when every skill was performed. */
  function computeRoutine(disc, performed, skillDeductions, landingDeduction) {
    performed = Math.max(0, Math.min(maxSkills(disc), performed | 0));
    var skillSum = 0;
    for (var i = 0; i < performed; i++) skillSum += Number(skillDeductions[i]) || 0;
    var landingActive = isLandingActive(disc, performed);
    var totalDeduct = round1(skillSum + (landingActive ? (Number(landingDeduction) || 0) : 0));
    var base = baseScore(disc, performed);
    return { base: base, totalDeduct: totalDeduct, netScore: Math.max(0, round1(base - totalDeduct)), landingActive: landingActive };
  }

  /* TRA landing: the outbounce and landing-movement deductions (together at most 0.3) are replaced
     by a single deduction when a greater fault occurs (hand touch 0.5, fall / off the bed 1.0). */
  function trpLanding(outbounce, stability) {
    var ob = round1(outbounce || 0), st = round1(stability || 0);
    if (st >= 0.5) return { outbounce: 0, stability: st, total: st, greaterFault: true };
    return { outbounce: ob, stability: st, total: round1(Math.min(0.3, ob + st)), greaterFault: false };
  }

  /* Horizontal displacement (TRA). Scale in force from 1 Nov 2026 (Newsletter 32).
     Zones as fractions of the half-length / half-width of the bed:
       centre |u|<=0.28 and |v|<=0.5 -> 0.0 ; inner sides 0.28<|u|<=0.5 (middle row) -> 0.1
       top/bottom middle and side middles -> 0.3 ; four corners -> 0.5 */
  var HD_SCALE = { centre: 0.0, inner: 0.1, edge: 0.3, corner: 0.5 };
  function hdZone(xCm, yCm, halfLengthCm, halfWidthCm) {
    var u = Math.abs(xCm) / (halfLengthCm || 214), v = Math.abs(yCm) / (halfWidthCm || 107);
    if (v > 0.5) return u > 0.5 ? 'corner' : 'edge';
    if (u > 0.5) return 'edge';
    return u > 0.28 ? 'inner' : 'centre';
  }
  function hdDeduction(xCm, yCm, halfLengthCm, halfWidthCm) { return HD_SCALE[hdZone(xCm, yCm, halfLengthCm, halfWidthCm)]; }

  /* HD bed map, seen from above (same lines as the Qira bed). Cells in a 5 x 3 grid; the top and bottom edge zones
     run straight across the middle three columns and are not split by the inner boxes.
       0.5 corners | 0.3 top, bottom and the two ends | 0.1 either side of the centre | 0.0 centre only
     Column widths are the zone boundaries as a fraction of the bed length; rows are 0.25 / 0.50 / 0.25 of its width. */
  var HD_MAP_COLS = [0.25, 0.11, 0.28, 0.11, 0.25];
  var HD_MAP_ROWS = [0.25, 0.50, 0.25];
  var HD_CELLS = (function () {
    var defs = [
      ['r0c0', 0, 0, 1, 'Top Left Corner'], ['r0c1', 0, 1, 3, 'Top Edge'], ['r0c4', 0, 4, 1, 'Top Right Corner'],
      ['r1c0', 1, 0, 1, 'Left End'], ['r1c1', 1, 1, 1, 'Inner Left'], ['r1c2', 1, 2, 1, 'Centre'], ['r1c3', 1, 3, 1, 'Inner Right'], ['r1c4', 1, 4, 1, 'Right End'],
      ['r2c0', 2, 0, 1, 'Bottom Left Corner'], ['r2c1', 2, 1, 3, 'Bottom Edge'], ['r2c4', 2, 4, 1, 'Bottom Right Corner']
    ];
    return defs.map(function (d) {
      var u0 = 0, w = 0, i, v0 = 0;
      for (i = 0; i < d[2]; i++) u0 += HD_MAP_COLS[i];
      for (i = d[2]; i < d[2] + d[3]; i++) w += HD_MAP_COLS[i];
      for (i = 0; i < d[1]; i++) v0 += HD_MAP_ROWS[i];
      var u = (u0 + w / 2) * 2 - 1, v = 1 - (v0 + HD_MAP_ROWS[d[1]] / 2) * 2;   // a point in the middle of the cell
      var zone = hdZone(u * 214, v * 107, 214, 107);
      return { id: d[0], row: d[1], col: d[2], colSpan: d[3], label: d[4], zone: zone, value: HD_SCALE[zone] };
    });
  })();
  /* Names saved before the edge zones were merged still load */
  var HD_LABEL_ALIASES = { 'top left': 'Top Edge', 'top centre': 'Top Edge', 'top right': 'Top Edge', 'bottom left': 'Bottom Edge', 'bottom centre': 'Bottom Edge', 'bottom right': 'Bottom Edge' };
  function hdCellByLabel(label) {
    var l = String(label || '').trim().toLowerCase();
    if (HD_LABEL_ALIASES[l]) l = HD_LABEL_ALIASES[l].toLowerCase();
    for (var i = 0; i < HD_CELLS.length; i++) if (HD_CELLS[i].label.toLowerCase() === l) return HD_CELLS[i];
    return null;
  }
  function hdCellsForValue(v) {
    var t = Math.round(Number(v) * 10);
    return HD_CELLS.filter(function (c) { return Math.round(c.value * 10) === t; });
  }
  /* The tagged cell for one skill (zone names are stored in the skill's fault list), or null */
  function hdCellFromTags(tags) {
    for (var i = 0; tags && i < tags.length; i++) { var c = hdCellByLabel(tags[i]); if (c) return c; }
    return null;
  }

  /* DMT / TUM zone changes. Zone ranks: 1 best (DMT zone A, TUM landing zone), 2 (DMT zone B, TUM track), 3 worst.
     Moving within the mat: DMT +0.2 for any worse zone (18.8.3); TUM +0.2 only for leaving the landing zone (18.8.2),
     so track to landing area adds nothing (owner, Dec 2026).
     Stepping out to the floor (Newsletter 31 Q&A): TUM +0.2 from the landing zone; DMT nothing, unless another
     worse zone is touched on the way. The 1.0 for leaving the landing area is separate (E judges, 19.2.2.5). */
  var ZONE_CHANGE_PENALTY = 0.2;
  var TUM_TRACK_PENALTY = 0.4;
  function zoneChange(disc, initialRank, touchedRank) {
    if (touchedRank <= initialRank || (disc === 'TUM' && initialRank !== 1)) return 0.0;
    return ZONE_CHANGE_PENALTY;
  }
  /* touchedRank: the worst zone touched on the way out (the starting zone's rank when none was) */
  function exitZoneChange(disc, initialRank, touchedRank) { return zoneChange(disc, initialRank, disc === 'TUM' ? 3 : touchedRank); }

  /* Body positions, TRA 13.2 (angles at the joints, using the central point of each joint):
       hip  = angle between upper body and thighs;  knee = angle between thighs and lower legs
       Straight: hip > 135 | Pike: hip <= 135 and knee > 135 | Tuck: hip <= 135 and knee <= 135 */
  var POSITION_LIMIT = 135;
  function classifyPosition(hipAngle, kneeAngle) {
    if (hipAngle > POSITION_LIMIT) return 'straight';
    return kneeAngle > POSITION_LIMIT ? 'pike' : 'tuck';
  }

  /* Colour band for a deduction: 0.0-0.1 green, 0.2-0.3 orange, above red */
  function severity(v) {
    var t = Math.round(v * 10);
    return t <= 1 ? 'green' : (t <= 3 ? 'orange' : 'red');
  }

  /* --- Input mappings (every input method resolves to a deduction value here) --- */
  function digitValue(digit, isLanding, disc) {
    var d = String(digit);
    if (disc === 'HD' && !isLanding) return /^[0135]$/.test(d) ? round1(parseInt(d, 10) / 10) : null;   // HD: 0, 1, 3, 5 only
    if (d === '10') return isLanding ? 1.0 : 0.5;
    if (!/^[0-5]$/.test(d)) return null;
    var n = parseInt(d, 10);
    if (isLanding && n === 4) return 0.5;     // 4 is not on the landing scale; read as 5
    return round1(n / 10);
  }
  function swipeValue(dir, isLanding, disc) {
    if (disc === 'HD' && !isLanding) {   // HD: tap 0.0, flick up 0.1, flick down 0.3, circle 0.5
      var hd = { tap: 0.0, up: 0.1, down: 0.3, circle: 0.5 };
      return Object.prototype.hasOwnProperty.call(hd, dir) ? hd[dir] : null;
    }
    switch (dir) {
      case 'tap':    return 0.0;
      case 'up':     return 0.1;
      case 'right':  return 0.2;
      case 'down':   return 0.3;
      case 'left':   return isLanding ? 0.5 : 0.4;
      case 'circle': return isLanding ? 1.0 : 0.5;
    }
    return null;
  }
  function multitouchValue(fingers, swiped, isLanding, disc) {
    if (swiped) return 0.0;
    if (disc === 'HD' && !isLanding) return [0.1, 0.1, 0.3, 0.5, 0.5, 0.5][Math.min(5, Math.max(1, fingers | 0))];   // 1 finger 0.1, 2 fingers 0.3, 3 or more 0.5
    var n = Math.min(5, Math.max(1, fingers | 0));
    return isLanding ? [0.0, 0.1, 0.2, 0.3, 0.5, 1.0][n] : round1(n / 10);
  }
  function keyboardValue(key, isLanding, disc) {
    var k = String(key);
    if (!/^[0-9]$/.test(k)) return null;
    if (disc === 'HD' && !isLanding) return ['0', '1', '3', '5'].indexOf(k) >= 0 ? round1(parseInt(k, 10) / 10) : null;
    if (isLanding) {
      if (k === '9') return 1.0;
      return ['0', '1', '2', '3', '5'].indexOf(k) >= 0 ? round1(parseInt(k, 10) / 10) : null;
    }
    return parseInt(k, 10) <= 5 ? round1(parseInt(k, 10) / 10) : null;
  }

  var api = {
    VERSION: '1.0.0', COP: COP, DISCIPLINES: DISCIPLINES, SKILL_COUNTS: SKILL_COUNTS,
    SKILL_SCALE: SKILL_SCALE, LANDING_SCALE: LANDING_SCALE, SWIPE_LABELS: SWIPE_LABELS,
    round1: round1, maxSkills: maxSkills, fullName: fullName, isLandingActive: isLandingActive, hasLanding: hasLanding, hasFaultPills: hasFaultPills, hasZoneMap: hasZoneMap, skillScale: skillScale, HD_SKILL_SCALE: HD_SKILL_SCALE,
    baseScore: baseScore, computeRoutine: computeRoutine, severity: severity,
    POSITION_LIMIT: POSITION_LIMIT, classifyPosition: classifyPosition,
    trpLanding: trpLanding, HD_SCALE: HD_SCALE, hdZone: hdZone, hdDeduction: hdDeduction, HD_CELLS: HD_CELLS, HD_MAP_COLS: HD_MAP_COLS, HD_MAP_ROWS: HD_MAP_ROWS, hdCellByLabel: hdCellByLabel, hdCellsForValue: hdCellsForValue, hdCellFromTags: hdCellFromTags,
    ZONE_CHANGE_PENALTY: ZONE_CHANGE_PENALTY, TUM_TRACK_PENALTY: TUM_TRACK_PENALTY, zoneChange: zoneChange, exitZoneChange: exitZoneChange,
    digitValue: digitValue, swipeValue: swipeValue, multitouchValue: multitouchValue, keyboardValue: keyboardValue,
    formatDeduction: function (v) { return '-' + Number(v).toFixed(1); },
    formatScore: function (v) { return Number(v).toFixed(1); }
  };
  root.JudgleRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
