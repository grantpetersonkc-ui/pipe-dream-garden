// Generates all 150 levels (seeded, deterministic) and embeds them in index.html.
// Usage: node tools/build-levels.js
'use strict';
const fs = require('fs'), path = require('path');
const core = require('./core.js');
const TOTAL = 150;
const out = [];
const t0 = Date.now();
for (let n = 1; n <= TOTAL; n++) out.push(core.encodeLevel(core.generateLevel(n)));
const json = JSON.stringify(out);
fs.writeFileSync(path.join(__dirname, 'levels.json'), json);
const html = path.join(__dirname, '..', 'index.html');
if (fs.existsSync(html)) {
  const src = fs.readFileSync(html, 'utf8');
  const re = /\/\*LEVELS_START\*\/[\s\S]*?\/\*LEVELS_END\*\//;
  if (!re.test(src)) throw new Error('LEVELS markers not found in index.html');
  fs.writeFileSync(html, src.replace(re, () => '/*LEVELS_START*/' + json + '/*LEVELS_END*/'));
}
console.log(`Generated ${TOTAL} levels in ${Date.now() - t0} ms, ${json.length} bytes`);
