/* Checks every stylesheet (css/*.css and <style> blocks in the pages) for bracket mistakes:
   a { with no matching }, a } with no matching {, or a comment that is never closed.
   A browser doesn't report these: it quietly skips the rules after the mistake.
   Run: node tests/css-check.js */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let bad = 0, checked = 0;
const fail = m => { console.log('FAIL ' + m); bad++; };

function lineAt(text, i) { return text.slice(0, i).split('\n').length; }

function check(name, css, firstLine) {
  checked++;
  const off = firstLine - 1;
  let depth = 0, open = [];
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end === -1) { fail(name + ': comment at line ' + (lineAt(css, i) + off) + ' is never closed'); return; }
      i = end + 1; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c && css[j] !== '\n') j += css[j] === '\\' ? 2 : 1;
      i = j; continue;
    }
    if (c === '{') { depth++; open.push(i); }
    else if (c === '}') {
      if (depth === 0) { fail(name + ': extra } at line ' + (lineAt(css, i) + off) + ' (browsers then skip the next rule)'); return; }
      depth--; open.pop();
    }
  }
  if (depth > 0) fail(name + ': { at line ' + (lineAt(css, open[open.length - 1]) + off) + ' is never closed');
}

for (const f of fs.readdirSync(path.join(root, 'css')).filter(f => f.endsWith('.css'))) {
  check('css/' + f, fs.readFileSync(path.join(root, 'css', f), 'utf8'), 1);
}
for (const page of fs.readdirSync(root).filter(f => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    check(page + ' <style>', m[1], lineAt(html, m.index + m[0].indexOf('>') + 1));
  }
}

// The checker must itself catch the mistakes it looks for
const before = bad;
const quiet = console.log; console.log = () => {};
check('self-test 1', '@media (x) { a { b: c; } } }', 1);
check('self-test 2', '@media (x) { a { b: c; }', 1);
check('self-test 3', 'a { b: "}"; } /* open', 1);
console.log = quiet;
if (bad - before !== 3) { console.log('FAIL the checker missed one of its own test mistakes'); bad = before + 1; }
else bad = before;

if (bad) { console.log(bad + ' stylesheet problem(s)'); process.exit(1); }
console.log('css check passed (' + (checked - 3) + ' stylesheets)');
