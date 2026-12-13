'use strict';

// Render one static file, with hashes over the exact inline text parsed by the browser.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const hash = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const engine = read('core.cjs');
const ui = read('web/ui.js');
const style = read('web/style.css');
if ([engine, ui, style].some(text => /<\/(?:script|style)/i.test(text))) {
  throw new Error('Inline source contains an end tag.');
}
const values = {
  ENGINE: engine, UI: ui, STYLE: style, VERSION: require('../package.json').version,
  STYLE_HASH: hash(style), SCRIPT_HASHES: hash(engine) + ' ' + hash(ui)
};
const html = read('web/template.html').replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!Object.hasOwn(values, key)) throw new Error('Unknown template key: ' + key);
  return values[key];
});
const out = 'chapter-timing-check.html';
if (process.argv.length === 2) {
  fs.writeFileSync(path.join(root, out), html);
} else if (process.argv.length === 3 && process.argv[2] === '--check') {
  if (read(out) !== html) throw new Error('Stale browser file. Run node tools/build.cjs.');
} else throw new Error('Usage: node tools/build.cjs [--check]');
