const D = require('../js/dd-rules.js');
const res = require('./dd-tests.js')(D);
let fail = 0;
res.forEach(r => { if (!r.ok) { fail++; console.log('FAIL', r.name, r.detail); } });
console.log(res.length - fail + '/' + res.length + ' difficulty tests passed');
process.exit(fail ? 1 : 0);
