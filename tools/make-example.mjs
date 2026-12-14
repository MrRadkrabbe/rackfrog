/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Creates examples/Beispiel-Gestellplanung.xlsx – a fictional plan exported by Rackfrog.
 * It can be imported again ("Tabellenlayout neu einlesen" or "Projekt wiederherstellen").
 *
 *   npm run build && node tools/make-example.mjs
 */
import { chromium } from 'playwright';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = readdirSync(join(root, 'dist'))
  .filter((f) => /^Rackfrog_v[\d.]+\.html$/.test(f))
  .sort()
  .pop();
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
const page = await (await browser.newContext({ acceptDownloads: true, locale: 'de-DE' })).newPage();
await page.goto(pathToFileURL(join(root, 'dist', dist)).href);
await page.waitForTimeout(500);
await page.evaluate(() => {
  S = newProject();
  S.name = 'Beispiel-Gestellplanung';
  migrate(S);
  const R = rackList();
  const add = (r, o) => r.items.push(normItem(o));
  // Row 1: network and servers
  R[1].func = 'Server';
  add(R[1], {
    name: 'Server A',
    type: 'Rack-Server',
    cat: 'server',
    u: 40,
    h: 2,
    elec: 450,
    src: 'hersteller',
  });
  add(R[1], {
    name: 'Server B',
    type: 'Rack-Server',
    cat: 'server',
    u: 38,
    h: 2,
    elec: 450,
    src: 'hersteller',
  });
  add(R[1], {
    name: 'Access-Switch 1',
    type: 'Switch 48× 1G',
    cat: 'network',
    u: 44,
    h: 1,
    elec: 120,
    src: 'schaetzung',
  });
  add(R[1], { name: 'KVM-Sender', type: 'KVM', cat: 'device', u: 36, h: 1, half: 'L', elec: 8 });
  add(R[1], { name: 'KVM-Empfänger', type: 'KVM', cat: 'device', u: 36, h: 1, half: 'R', elec: 8 });
  R[2].func = 'Medientechnik';
  add(R[2], {
    name: 'Video-Patchfeld',
    cat: 'patch',
    u: 46,
    h: 2,
    panel: 'generic',
    segs: [
      { conn: 'BNC', n: 16, target: 'Regie' },
      { conn: 'XLR', n: 8, target: 'Regie', xlr: 'F' },
    ],
  });
  add(R[2], {
    name: 'Karten-Frame 1',
    type: 'Karten-Frame',
    cat: 'device',
    u: 30,
    h: 6,
    frame: true,
    slots: 5,
    fElec: 80,
    cards: [
      { name: 'Verteilverstärker 1', elec: 15 },
      { name: 'Verteilverstärker 2', elec: 15 },
      null,
      { name: 'Wandler', elec: 20 },
      null,
    ],
  });
  add(R[2], { name: 'Monitor', type: 'Rack-Monitor', cat: 'device', u: 26, h: 2, elec: 40 });
  // Row 2: counterpart of the example patch panels
  add(R[3], {
    name: 'LWL-Patch Gestell 01',
    cat: 'patch',
    u: 45,
    h: 1,
    panel: 'generic',
    segs: [{ conn: 'LCDU', n: 24, target: 'G01' }],
  });
  add(R[3], {
    name: 'Core-Switch B',
    type: 'Switch 32× 400G',
    cat: 'network',
    u: 42,
    h: 1,
    elec: 600,
    src: 'hersteller',
  });
  markStarted();
  renderAll();
});
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportBtn')]);
const out = join(root, 'examples', 'Beispiel-Gestellplanung.xlsx');
await dl.saveAs(out);
await browser.close();
console.log('written', out);
