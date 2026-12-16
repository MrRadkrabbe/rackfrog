/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog build script
 *
 * Produces one self-contained, offline HTML file: dist/Rackfrog_v<version>.html
 *   1. src/index.html is the page skeleton.
 *   2. All CSS files in src/styles are inlined at <!-- @styles --> (file-name order).
 *   3. ExcelJS (node_modules/exceljs/dist/exceljs.min.js) and all files in src/js
 *      (file-name order, concatenated into ONE strict-mode script) are inlined at <!-- @scripts -->.
 * The version is read from APP_VER in src/js/000-core.js.
 *
 * Usage: npm install && npm run build
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const read = (p) => readFileSync(p, 'utf8');
/** Per-file MPL notice; the built page carries it once at the top instead. */
const stripNotice = (s) => s.replace(/^\/\*\n \* Copyright \(c\)[^]*?MPL\/2\.0\/\.\n \*\/\n/, '');
const listDir = (dir, ext) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .sort();

// Styles
const css = listDir(join(src, 'styles'), '.css')
  .map((f) => `/* ---- ${f} ---- */\n` + stripNotice(read(join(src, 'styles', f))))
  .join('\n');

// Application scripts (one shared scope)
const js = listDir(join(src, 'js'), '.js')
  .map((f) => `/* ==== ${f} ==== */\n` + stripNotice(read(join(src, 'js', f))))
  .join('\n');

// Top-level functions share one script: a second function with the same name would silently replace the first.
{
  const seen = new Map();
  for (const m of js.matchAll(/^(?:async )?function (\w+)\(/gm)) {
    if (seen.has(m[1])) throw new Error(`Duplicate top-level function "${m[1]}" – rename one of them`);
    seen.set(m[1], true);
  }
}

// Third-party library: ExcelJS browser build (MIT, see THIRD_PARTY_LICENSES.txt)
const exceljs = read(join(root, 'node_modules/exceljs/dist/exceljs.min.js'))
  .replace('//# sourceMappingURL=exceljs.min.js.map', '')
  .replace(/<\/script/gi, '<\\/script');

const version = (js.match(/const APP_VER\s*=\s*'([\w.-]+)'/) || [])[1];
if (!version) throw new Error('APP_VER not found in src/js');

// License texts shown in the app (menu ⋮ → "Über Rackfrog / Lizenzen"), so every copy of the page carries them
const plain = (id, text) =>
  `<script type="text/plain" id="${id}">\n${text.replace(/<\/script/gi, '<\\/script')}\n</script>\n`;
const licenses =
  plain('lic-own', read(join(root, 'LICENSE'))) +
  plain('lic-third', read(join(root, 'THIRD_PARTY_LICENSES.txt')));

const html = read(join(src, 'index.html'))
  .replace('<!-- @styles -->', () => `<style>\n${css}\n</style>`)
  .replace(
    '<!-- @scripts -->',
    () =>
      licenses +
      `<script>/* ExcelJS 4.4.0 – MIT License – https://github.com/exceljs/exceljs (full notices: #lic-third) */\n${exceljs}</script>\n` +
      `<script>\n"use strict";\n${js}\n</script>`,
  );

mkdirSync(join(root, 'dist'), { recursive: true });
const out = join(root, 'dist', `Rackfrog_v${version}.html`);
writeFileSync(out, html);
console.log(`Built ${out} (${(html.length / 1024).toFixed(0)} KB)`);
