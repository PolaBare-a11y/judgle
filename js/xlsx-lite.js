/* XLSX LITE - reads the first sheet of an .xlsx file into rows of text, with no library (the suite loads nothing
   from a CDN). An .xlsx is a zip of XML files: this finds the sheet in the zip, unpacks it with the browser's own
   DecompressionStream and reads the cells with DOMParser.
   XlsxLite.read(arrayBuffer) -> Promise of [[cell text, ...], ...]. Rejects with a plain-English Error.
   XlsxLite.read(arrayBuffer, { sheet: 'Tab name' }) reads that tab instead (the first if there's none by that name).
   The rows also carry .sheets (every tab's name, in order) and .sheet (the tab read). */
(function (root) {
  'use strict';

  function u16(v, o) { return v.getUint16(o, true); }
  function u32(v, o) { return v.getUint32(o, true); }

  // name -> { method, size, start } for every file in the zip
  function entries(buf) {
    var v = new DataView(buf), n = buf.byteLength, eocd = -1;
    for (var i = n - 22; i >= Math.max(0, n - 66000); i--) { if (u32(v, i) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error("That doesn't look like an .xlsx file.");
    var count = u16(v, eocd + 10), p = u32(v, eocd + 16), out = {}, dec = new TextDecoder();
    for (var k = 0; k < count; k++) {
      if (u32(v, p) !== 0x02014b50) break;
      var method = u16(v, p + 10), size = u32(v, p + 20), nameLen = u16(v, p + 28), extraLen = u16(v, p + 30), commentLen = u16(v, p + 32), local = u32(v, p + 42);
      var name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
      var start = local + 30 + u16(v, local + 26) + u16(v, local + 28);
      out[name] = { method: method, size: size, start: start };
      p += 46 + nameLen + extraLen + commentLen;
    }
    return out;
  }
  function unpack(buf, e) {
    var bytes = new Uint8Array(buf, e.start, e.size);
    if (e.method === 0) return Promise.resolve(new TextDecoder().decode(bytes));
    if (e.method !== 8 || typeof DecompressionStream === 'undefined') return Promise.reject(new Error("This browser can't open .xlsx files. Save the sheet as CSV, or paste the rows."));
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  }
  function xml(text) { return new DOMParser().parseFromString(text, 'application/xml'); }
  function byTag(node, tag) { return Array.prototype.slice.call(node.getElementsByTagName(tag)); }
  function colIndex(ref) {
    var m = /^([A-Z]+)/.exec(ref || ''), n = 0;
    if (!m) return -1;
    for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64);
    return n - 1;
  }

  function read(buf, opts) {
    var files;
    try { files = entries(buf); } catch (e) { return Promise.reject(e); }
    function get(name) { return files[name] ? unpack(buf, files[name]) : Promise.resolve(''); }
    return Promise.all([get('xl/workbook.xml'), get('xl/_rels/workbook.xml.rels'), get('xl/sharedStrings.xml')]).then(function (r) {
      if (!r[0]) throw new Error("That doesn't look like an .xlsx file.");
      var all = byTag(xml(r[0]), 'sheet'), want = opts && opts.sheet;
      var sheet = all.filter(function (x) { return want && x.getAttribute('name') === want; })[0] || all[0], target = 'xl/worksheets/sheet1.xml';
      if (sheet && r[1]) {
        var rid = sheet.getAttribute('r:id') || sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        byTag(xml(r[1]), 'Relationship').forEach(function (rel) {
          if (rel.getAttribute('Id') !== rid) return;
          var t = rel.getAttribute('Target') || '';
          target = t.charAt(0) === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '');
        });
      }
      var shared = r[2] ? byTag(xml(r[2]), 'si').map(function (si) { return byTag(si, 't').map(function (t) { return t.textContent; }).join(''); }) : [];
      return get(target).then(function (text) {
        if (!text) throw new Error('The first sheet is empty.');
        var rows = byTag(xml(text), 'row').map(function (row) {
          var cells = [];
          byTag(row, 'c').forEach(function (c, i) {
            var at = colIndex(c.getAttribute('r')); if (at < 0) at = i;
            var t = c.getAttribute('t'), v = byTag(c, 'v')[0], val = '';
            if (t === 's') val = shared[+(v && v.textContent)] || '';
            else if (t === 'inlineStr') val = byTag(c, 't').map(function (x) { return x.textContent; }).join('');
            else if (t === 'b') val = v && v.textContent === '1' ? 'TRUE' : 'FALSE';
            else val = v ? v.textContent : '';
            while (cells.length < at) cells.push('');
            cells[at] = val;
          });
          return cells;
        });
        rows.sheets = all.map(function (x) { return x.getAttribute('name'); });
        rows.sheet = sheet ? sheet.getAttribute('name') : '';
        return rows;
      });
    });
  }

  root.XlsxLite = { read: read };
})(this);
