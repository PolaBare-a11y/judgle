#!/usr/bin/env node
/* Prints the DMT_PATTERNS and TUM_PATTERNS_REAL tables of js/dd-rules.js from data/dd-real.json: the DD of each skill in real passes
   and how many times it was done (twice or more). Run: node tools/dd-real/patterns.js, then paste the output into js/dd-rules.js.
   A new table changes what links with v=2 give, so raise the link version with it. */
'use strict';
const all = require('../../data/dd-real.json').routines;
const count = l => { const o = {}; l.forEach(k => { o[k] = (o[k] || 0) + 1; }); return Object.entries(o).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); };
// A tumbling pass starts with a round-off (0.1) or barani (0.8), and every skill has a value
const tumOk = d => d.length === 8 && (d[0] === 1 || d[0] === 8) && d.every(v => v > 0) && d[7] >= 5 && d.slice(1).every(v => v <= 2 || v >= 5);
const wrap = (name, list) => {
  const lines = []; let line = '';
  list.forEach(s => { if ((line + ' ' + s).length > 125) { lines.push(line); line = ''; } line += (line ? ' ' : '') + s; });
  return '  var ' + name + ' = (' + lines.concat(line).map((l, i, a) => "'" + l + (i < a.length - 1 ? ' ' : '') + "'").join(' +\n    ') + ").split(' ');";
};
console.log(wrap('DMT_PATTERNS', count(all.filter(x => x.d === 'DMT' && x.dd[0] >= 5 && x.dd[1] >= 5).map(x => x.dd.join('/'))).map(x => x.join('x'))));
console.log(wrap('TUM_PATTERNS_REAL', count(all.filter(x => x.d === 'TUM' && tumOk(x.dd)).map(x => x.dd.join('/'))).map(x => x.join('x'))));
