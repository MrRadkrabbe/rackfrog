/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog smoke tests (end-to-end in a real browser).
 *
 *   npm run build && npm test
 *
 * Uses Playwright with Chromium. Either run `npx playwright install chromium` once,
 * or point CHROME_PATH to an installed Chrome/Chromium binary.
 */
import { chromium } from 'playwright';
import { readdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ExcelJS from 'exceljs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const distFile = readdirSync(join(root, 'dist'))
  .filter((f) => /^Rackfrog_v[\w.-]+\.html$/.test(f))
  .map((f) => ({
    f,
    v: f
      .match(/v([\d.]+)/)[1]
      .split('.')
      .filter(Boolean)
      .map(Number),
  }))
  .sort((a, b) => {
    for (let i = 0; i < 4; i++) if ((a.v[i] || 0) !== (b.v[i] || 0)) return (a.v[i] || 0) - (b.v[i] || 0);
    return 0;
  })
  .map((x) => x.f)
  .pop();
if (!distFile) throw new Error('No build found – run "npm run build" first.');
const url = pathToFileURL(join(root, 'dist', distFile)).href;
const tmp = mkdtempSync(join(tmpdir(), 'rackfrog-'));

let failed = 0;
const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    results.push(`  ✗ ${name}\n      ${e.message}`);
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
const context = await browser.newContext({
  viewport: { width: 1600, height: 1000 },
  acceptDownloads: true,
  locale: 'de-DE', // the tests read German texts; English is tested separately
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => page.waitForTimeout(ms);

await test('page loads without errors and shows the start screen', async () => {
  await page.goto(url);
  await wait(500);
  assert((await page.title()) === 'Rackfrog', 'title');
  assert(await page.isVisible('#startScreen'), 'start screen not visible');
  assert(errors.length === 0, errors.join('; '));
});

await test('browser storage of v0.1 is copied, not moved', async () => {
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'gestellplan.templates.v1',
      JSON.stringify([{ name: 'Alte Vorlage', cat: 'patch', h: 1, panel: 'zvk', segs: [] }]),
    );
  });
  await page.reload();
  await wait(500);
  const r = await page.evaluate(() => ({
    tpl: TPL.find((t) => t.name === 'Alte Vorlage')?.panel,
    old: localStorage.getItem('gestellplan.templates.v1') !== null,
  }));
  assert(r.tpl === 'block', 'legacy template not converted: ' + r.tpl);
  assert(r.old, 'old storage key was removed');
});

await test('ships without vendors; templates are generic', async () => {
  const r = await page.evaluate(() => ({
    v: DEFAULT_VENDORS.length,
    withVendor: DEFAULT_TEMPLATES.filter((t) => t.vendor).length,
  }));
  assert(r.v === 0 && r.withVendor === 0, JSON.stringify(r));
});

await test('new plan creates the example project', async () => {
  await page.click('[data-st=new]');
  await wait(300);
  await page.click('.modal-f .btn.primary');
  await wait(400);
  const n = await page.evaluate(() => rackList().length);
  assert(n > 0, 'no racks');
});

await test('project JSON from v0.1 opens and is converted', async () => {
  await page.setInputFiles('#fileJson', join(root, 'tests/fixtures/legacy-v0.1-project.json'));
  await wait(500);
  const r = await page.evaluate(() => {
    const it = rackList()[0].items;
    const by = (n) => it.find((x) => x.name === n);
    return [
      by('Block-Patch').panel,
      by('Patchfeld').panel,
      by('Breakout').panel,
      by('Breakout').segs[0].conn,
      fibersOf(by('Breakout')),
    ];
  });
  assert(r.join(',') === 'block,generic,breakout,CASS,24', 'conversion: ' + r.join(','));
});

await test('import abbreviations are recognised', async () => {
  const r = await page.evaluate(() => {
    IMPORT_ALIASES = { block: 'MB', generic: 'PF, Feld', breakout: 'BK' };
    return [
      'MB 24x LCDU',
      'PF 12x SCDU',
      'Feld 6x BNC',
      'BK 6x MPO',
      'Modulares Blocksystem 12x CAT',
      'unbekannt 12x LCDU',
    ].map((t) => panelFromText(t)?.panel || '-');
  });
  assert(r.join(',') === 'block,generic,generic,breakout,block,-', r.join(','));
  const labels = await page.evaluate(() => {
    const a = ['block', 'generic', 'breakout'].map((k) => panelName(k));
    S.settings.panelLabels = { generic: 'Eigenes PF' };
    const b = [panelName('generic'), panelFromText('Eigenes PF 12x LCDU')?.panel];
    S.settings.panelLabels = {};
    return [...a, ...b].join(',');
  });
  assert(labels === 'MB,PF,BK,Eigenes PF,generic', 'panel labels: ' + labels);
});

let exported;
let itemsBefore = 0;
await test('settings dialog opens from the menu', async () => {
  await page.click('#menuBtn');
  await wait(200);
  await page.click('.ctx >> text=Einstellungen');
  await wait(300);
  await page.click('#setBody [data-sv="ui:tab"][data-val="excel"]');
  await wait(200);
  assert(await page.isVisible('#setBody [data-s="x:fontSize"]'), 'Excel tab not shown');
  await page.click('.modal-f .btn.primary');
  await wait(200);
});

await test('partial widths and fixed values survive export and table re-import', async () => {
  await page.evaluate(() => {
    const r = rackList()[0];
    r.items.push(normItem({ name: 'Drittel A', cat: 'device', u: 20, h: 1, half: 'T1', elec: 10 }));
    r.items.push(
      normItem({ name: 'Drittel B', cat: 'device', u: 20, h: 1, half: 'T2', elec: 20, isNew: true }),
    );
    r.items.push(normItem({ name: 'Neues Gerät', cat: 'device', u: 18, h: 1, isNew: true }));
    S.settings.blankStyle = 'transparent';
    S.settings.excel = Object.assign(excelDefaults(), { sums: 'values', rear: 'columns' });
    renderAll();
  });
});

await test('Excel export contains all sheets', async () => {
  itemsBefore = await page.evaluate(() => rackList().flatMap((r) => r.items).length);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportBtn')]);
  exported = join(tmp, 'export.xlsx');
  await dl.saveAs(exported);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(exported);
  const names = wb.worksheets.map((w) => w.name);
  for (const s of [
    'Gestellplanung',
    'Geräteliste',
    'Gestelle',
    'Ports',
    'Kabelliste',
    'Geräte-Ports',
    'Material',
    '_rackfrog',
  ])
    assert(names.includes(s), 'missing sheet ' + s);
  // font sizes stay sane (shared ExcelJS styles once multiplied them into invalid values)
  const ws = wb.getWorksheet('Gestellplanung');
  let maxSize = 0,
    neon = 0;
  ws.eachRow((row) =>
    row.eachCell((c) => {
      maxSize = Math.max(maxSize, (c.font && c.font.size) || 0);
      if (c.fill && c.fill.fgColor && c.fill.fgColor.argb === 'FFF2FF00') neon++;
    }),
  );
  assert(maxSize > 0 && maxSize < 40, 'font size out of range: ' + maxSize);
  assert(neon > 0, 'no neon-yellow area for new devices');
});

await test('exported Excel can be read back as table layout', async () => {
  await page.setInputFiles('#fileXlsx', exported);
  await wait(1500);
  await page.click('.modal-f .btn >> text=Tabellenlayout neu einlesen');
  await wait(600);
  await page.click('.modal-f .btn.primary');
  await wait(1500);
  if (await page.locator('.modal').filter({ hasText: 'E2000' }).count()) {
    await page.click('.modal-f .btn.primary');
    await wait(1000);
  }
  await page.keyboard.press('Escape');
  const panels = await page.evaluate(() =>
    rackList()
      .flatMap((r) => r.items)
      .filter((i) => i.cat === 'patch')
      .map((i) => i.panel)
      .sort()
      .join(','),
  );
  assert(panels === 'block,breakout,generic', 'panels after re-import: ' + panels);
  // coloured empty rack units must stay empty (no 'Unbenannt' items, no oversized items)
  const after = await page.evaluate(() => rackList().flatMap((r) => r.items));
  assert(after.length === itemsBefore, `items before ${itemsBefore}, after ${after.length}`);
  assert(!after.some((i) => i.name === 'Unbenannt'), 'unnamed items created');
  // with "fixed values" a shared cell only holds the total, so it is split evenly on re-import
  const th = after.filter((i) => /^Drittel/.test(i.name)).sort((a, b) => a.name.localeCompare(b.name));
  const pos = th.map((i) => i.name + ':' + i.half).join(',');
  assert(pos === 'Drittel A:T1,Drittel B:T2', 'thirds after re-import: ' + pos);
  assert(th.reduce((q, i) => q + i.elec, 0) === 30, 'total power of the thirds changed');
  const news = after
    .filter((i) => i.isNew)
    .map((i) => i.name)
    .sort()
    .join(',');
  assert(news === 'Drittel B,Neues Gerät', '"new in the plan" after re-import: ' + news);
});

await test('template backup includes vendors, categories and abbreviations', async () => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#tplExport')]);
  const f = join(tmp, 'tpl.json');
  await dl.saveAs(f);
  const j = JSON.parse(readFileSync(f, 'utf8'));
  assert(Array.isArray(j.templates) && j.templates.some((t) => t.name === 'Alte Vorlage'), 'templates');
  assert(Array.isArray(j.vendors) && Array.isArray(j.categories), 'vendors/categories');
  assert(j.importAliases && j.importAliases.generic === 'PF, Feld', 'aliases');
});

await test('v0.5: sidebars, categories, presets, sorted dropdowns, file names', async () => {
  const r = await page.evaluate(() => {
    const out = {};
    setSide('left', false);
    out.lc = $('#app').classList.contains('lc');
    setSide('left', true);
    const rack = rackList()[0];
    const it = normItem({ name: 'Kat-Test', cat: 'device', u: 2, h: 1 });
    rack.items.push(it);
    UI.sel = { t: 'item', id: it.id };
    renderAll();
    out.rightOpen = !$('#app').classList.contains('rc');
    UCATS.push({ id: 'uc_test', name: 'Aaa Test', color: '#123456' });
    setItemCat(it, 'u:uc_test');
    out.color = itemColor(it);
    out.label = catLabel(it);
    out.dt = DEVTYPES[addDevtype('Zzz Typ')];
    renderInspector();
    out.dtLast = [...document.querySelectorAll('#inspector [data-k=devtype] option')]
      .map((o) => o.value)
      .slice(-2);
    out.statusFirst = document.querySelector('#inspector [data-k=status] option').value;
    UI.sel = null;
    renderAll();
    out.rightClosed = $('#app').classList.contains('rc');
    out.stamp = /^\d{4}-\d\d-\d\d_\d{4}$/.test(fileStamp());
    return out;
  });
  assert(r.lc && r.rightOpen && r.rightClosed, 'sidebar states ' + JSON.stringify(r));
  assert(r.color === '#123456' && r.label === 'Aaa Test', 'own category ' + JSON.stringify(r));
  assert(r.dt === 'Zzz Typ', 'own device type');
  assert(r.dtLast.join() === 'other,__newdt', 'device type order ' + r.dtLast);
  assert(r.statusFirst === 'geplant', 'status must keep its order');
  assert(r.stamp, 'file stamp');
});

await test('v0.6: patch targets internal/external, video gateway, icons', async () => {
  const r = await page.evaluate(() => {
    const segs = ['G01', 'G99', 'Regie 2', 'Raum 1.04 · G05'].map((target) =>
      normSegTarget({ conn: 'LCDU', target }),
    );
    return {
      segs: segs.map((s) => [s.ext, s.room || '', s.xr || '']),
      vgw: guessType({ cat: 'device', name: 'Gateway SDI zu IP', type: '' }),
      icon: devIcon({ cat: 'device', devtype: 'switch', icon: 'ix_camera' }),
      split: splitPatchLabel('Anbindung Regie · ' + panelName('block') + ' 48x LCDU'),
    };
  });
  assert(
    JSON.stringify(r.segs) ===
      JSON.stringify([
        [false, '', ''],
        [false, '', ''],
        [true, 'Regie 2', ''],
        [true, 'Raum 1.04', 'G05'],
      ]),
    'targets ' + JSON.stringify(r.segs),
  );
  assert(r.vgw === 'vgw', 'video gateway type ' + r.vgw);
  assert(r.icon === 'ix_camera', 'own icon');
  assert(r.split.label === 'Anbindung Regie', 'label split ' + JSON.stringify(r.split));
});

await test('v0.6: wide Excel layout does not wrap device texts', async () => {
  await page.evaluate(() => (S.settings.excel = { ...excelOpts(), layout: 'wide' }));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportBtn')]);
  const f = join(tmp, 'wide.xlsx');
  await dl.saveAs(f);
  await page.evaluate(() => (S.settings.excel.layout = 'narrow'));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(f);
  const ws = wb.getWorksheet('Gestellplanung');
  let wrapped = 0,
    texts = 0;
  ws.eachRow((row) =>
    row.eachCell((c) => {
      const col = (c.col - 3) % 18;
      if (c.col < 3 || col < 1 || col > 12 || !c.value || (c.isMerged && c.master !== c)) return;
      texts++;
      if (c.alignment && c.alignment.wrapText) wrapped++;
    }),
  );
  assert(texts > 0 && wrapped === 0, wrapped + ' of ' + texts + ' device cells wrapped in wide layout');
});

await test('v0.7: power circuits, power supplies and network interfaces', async () => {
  const r = await page.evaluate(() => {
    const rack = rackList()[1];
    const single = circuitStats(rack).length;
    rack.circuits = [
      { id: 'A', name: 'A', maxW: 1000, src: '' },
      { id: 'cB', name: 'B', maxW: 1000, src: '' },
    ];
    rack.items.push(
      normItem({ name: 'Dual', cat: 'server', u: 10, h: 1, elec: 400, psus: [{ c: 'A' }, { c: 'cB' }] }),
      normItem({ name: 'Single', cat: 'device', u: 12, h: 1, elec: 100 }),
      normItem({
        name: 'Nics',
        cat: 'network',
        u: 14,
        h: 1,
        nics: [
          { n: 4, form: 'SFP28', kind: 'moipA' },
          { n: 1, form: 'RJ45', kind: 'mgmt' },
        ],
      }),
    );
    renderAll();
    const st = circuitStats(rack).map((x) => [x.c.name, x.normal, x.worst]);
    return {
      single,
      st,
      text: nicText(rack.items.at(-1)),
      strip: document.querySelectorAll('.dev .nics').length,
      dots: document.querySelectorAll('.dev .psud i').length,
    };
  });
  assert(r.single === 1, 'default is one circuit');
  assert(
    JSON.stringify(r.st) ===
      JSON.stringify([
        ['A', 300, 500],
        ['B', 200, 400],
      ]),
    'circuit load ' + JSON.stringify(r.st),
  );
  assert(r.text === '4× SFP28 MoIP Amber, 1× RJ45 Management', 'interface text ' + r.text);
  assert(r.strip > 0 && r.dots >= 3, 'rack view shows ports and supply dots');
});

await test('v0.7: dialogs stay open when a text selection ends outside', async () => {
  await page.evaluate(() => modal('Test', '<input id="mtest" value="abc">', [{ label: 'OK' }]));
  const bb = await page.locator('#mtest').boundingBox();
  await page.mouse.move(bb.x + 5, bb.y + 5);
  await page.mouse.down();
  await page.mouse.move(3, 3, { steps: 4 });
  await page.mouse.up();
  const open = await page.locator('.modal').count();
  await page.evaluate(() => closeModal());
  assert(open === 1, 'dialog closed while selecting text');
});

await test('v0.8: rooms, furniture, mounting places and targets across rooms', async () => {
  const r = await page.evaluate(() => {
    const gr = curRoom();
    const room = addRoom('func', 'Testregie');
    const a = addFurniture(
      room.id,
      furnTemplates().find((t) => t.id === 'ft_ap'),
    );
    const places = roomRacks(room.id);
    const t = TPL.find((x) => x.cat === 'patch' && x.panel === 'block');
    const p1 = cloneItem(t);
    p1.u = 2;
    p1.name = 'Panel AP';
    p1.segs[0].conn = 'LCDU';
    p1.segs[0].target = shortRack(rackRoomRacks()[0]);
    places[1].items.push(normItem(p1));
    const p2 = cloneItem(t);
    p2.u = 30;
    p2.name = 'Panel Raum';
    p2.segs[0].conn = 'LCDU';
    p2.segs[0].target = 'Testregie · ' + places[1].name;
    rackRoomRacks()[0].items.push(normItem(p2));
    renderAll();
    const conns = connections()
      .filter((c) => c.b)
      .map((c) => c.state);
    const out = {
      names: places.map((x) => x.name),
      furn: isFurn(a),
      conns,
      g1: resolveRack('G01') === rackRoomRacks()[0],
      floorAisles: floorCfg().order.includes(a.id),
    };
    setRoom(gr.id);
    return out;
  });
  assert(r.names.join() === 'AP1-H1,AP1-C1', 'place names ' + r.names);
  assert(r.furn && !r.floorAisles, 'furniture is not in the floor plan');
  assert(r.g1, 'G01 resolves to the rack room');
  assert(r.conns.length === 2 && r.conns.every((s) => s === 'ok'), 'cross-room counterparts ' + r.conns);
});

await test('v0.8: power supplies in templates are spread over the circuits', async () => {
  const r = await page.evaluate(() => {
    const rack = rackRoomRacks()[0];
    rack.circuits = [
      { id: 'A', name: 'A', maxW: 3000, src: '' },
      { id: 'cB', name: 'B', maxW: 3000, src: '' },
    ];
    const t = normTpl({ name: 'Doppel-Server', cat: 'device', h: 1, elec: 400, psuN: 3 });
    TPL.push(t);
    const it = itemFromTpl(t, rack, { u: 40, side: 'F' });
    rack.items.push(it);
    // older device without template link, matched by name, with fewer supplies
    rack.items.push(normItem({ name: 'Doppel-Server', cat: 'device', u: 38, h: 1, elec: 400 }));
    const warn = checks().filter((w) => /Netzteil/.test(w.t)).length;
    const out = {
      psus: it.psus.map((p) => p.c).join(),
      linked: it.tplId === t.id,
      noLeak: !('psuN' in it),
      warn,
    };
    rack.items = rack.items.filter((x) => x.name !== 'Doppel-Server');
    TPL = TPL.filter((x) => x !== t);
    renderAll();
    return out;
  });
  assert(r.psus === 'A,cB,A', 'round robin ' + r.psus);
  assert(r.linked && r.noLeak, 'template link');
  assert(r.warn === 1, 'check for older device ' + r.warn);
});

await test('v0.8: several projects – switch, keep and delete', async () => {
  await page.evaluate(() => {
    flushProject();
  });
  const before = await page.evaluate(() => ({
    n: PIDX.list.length,
    name: S.name,
    racks: rackList().length,
    id: CUR_PID,
  }));
  await page.evaluate(() => newPlanDialog());
  await wait(300);
  await page.fill('[data-n=name]', 'Zweites Projekt');
  await page.click('.modal-f .btn.primary');
  await wait(500);
  const r = await page.evaluate((firstId) => {
    const second = CUR_PID;
    goStart();
    openProject(firstId);
    const back = { name: S.name, racks: rackList().length };
    goStart();
    const rows = document.querySelectorAll('.st-proj').length;
    openProject(second);
    return { n: PIDX.list.length, back, rows, now: S.name, stored: !!localStorage.getItem(projKey(second)) };
  }, before.id);
  assert(r.n === before.n + 1, 'project count ' + r.n);
  assert(r.back.name === before.name && r.back.racks === before.racks, 'first project unchanged');
  assert(r.rows === r.n, 'start page lists all projects');
  assert(r.now === 'Zweites Projekt' && r.stored, 'second project stored');
  page.once('dialog', (d) => d.accept());
  const left = await page.evaluate(() => {
    const id = CUR_PID;
    goStart();
    deleteProject(id);
    return { n: PIDX.list.length, gone: localStorage.getItem(projKey(id)) === null };
  });
  assert(left.n === before.n && left.gone, 'delete ' + JSON.stringify(left));
  await page.evaluate((id) => openProject(id), before.id);
  await wait(300);
});

await test('v0.9: copy racks and furniture, also into another project', async () => {
  const r = await page.evaluate(() => {
    flushProject();
    const srcId = CUR_PID;
    const g = rackRoomRacks()[0];
    g.circuits = [
      { id: 'A', name: 'A', maxW: 3000, src: '' },
      { id: 'cU', name: 'USV', maxW: 2000, src: '' },
    ];
    g.items.push(
      normItem({
        name: 'Copy-Server',
        cat: 'device',
        u: 45,
        h: 1,
        elec: 300,
        psus: [{ c: 'A' }, { c: 'cU' }],
      }),
    );
    const room = addRoom('func', 'Copy-Regie');
    addFurniture(
      room.id,
      furnTemplates().find((t) => t.id === 'ft_ap'),
    );
    const furn = S.aisles.filter(isFurn).at(-1);
    // same project: rack copy gets "(Kopie)"
    setRoom(rackRoom(g).id);
    UI.sel = { t: 'rack', id: g.id };
    copySel(true);
    pasteClip();
    const kopie = rackRoomRacks().some((x) => x.name === g.name + ' (Kopie)');
    // another project: device keeps both circuits, furniture gets its room
    UI.msel = [];
    UI.sel = { t: 'item', id: g.items.find((i) => i.name === 'Copy-Server').id };
    copySel(true);
    const dev = CLIP;
    UI.sel = { t: 'aisle', id: furn.id };
    copySel(true);
    const fur = CLIP;
    goStart();
    S = blankProject();
    beginNewProject();
    S.name = 'Copy-Ziel';
    const a = {
      id: uid(),
      name: 'Warmgang 1',
      type: 'warm',
      room: S.rooms[0].id,
      rows: [{ id: uid(), name: 'Reihe 1', rackIds: [] }],
    };
    S.aisles.push(a);
    a.rows[0].rackIds.push(mkRack(S, 'Gestell 01').id);
    STARTED = false;
    startDone();
    CLIP = dev;
    UI.sel = { t: 'rack', id: rackList()[0].id };
    HOVER = null;
    pasteClip();
    const it = rackList()[0].items.find((i) => i.name === 'Copy-Server');
    const circs = circuitsOf(rackList()[0])
      .map((c) => c.name)
      .join();
    CLIP = fur;
    pasteClip();
    const fr = S.rooms.find((x) => x.name === 'Copy-Regie');
    const out = {
      kopie,
      psus: it?.psus?.length,
      circs,
      froom: fr?.kind,
      places: fr ? roomRacks(fr.id).length : 0,
    };
    const tmp = CUR_PID;
    goStart();
    PIDX.list = PIDX.list.filter((e) => e.id !== tmp);
    localStorage.removeItem(projKey(tmp));
    saveIdx();
    openProject(srcId);
    return out;
  });
  assert(r.kopie, 'same-project copy name');
  assert(r.psus === 2 && r.circs === 'A,USV', 'circuits in other project ' + JSON.stringify(r));
  assert(r.froom === 'func' && r.places > 0, 'furniture room ' + JSON.stringify(r));
});

await test('v0.9: rear devices move to the front when a place loses its rear side', async () => {
  page.once('dialog', (d) => d.accept());
  const r = await page.evaluate(() => {
    const room = addRoom('func', 'Rear-Test');
    const a = addFurniture(room.id, null);
    const pl = addPlace(a, 'container');
    pl.items.push(normItem({ name: 'Rear-Dev', cat: 'device', u: 2, h: 1, side: 'B', full: false }));
    pl.form = 'wall';
    offerRearToFront(pl);
    return pl.items[0].side;
  });
  assert(r === 'F', 'moved to front: ' + r);
});

await test('v0.9: table re-import turns mounting places into furniture', async () => {
  const r = await page.evaluate(() => {
    const mk = (name, place, h) => ({
      id: uid(),
      name,
      width: 60,
      depth: 30,
      height: h,
      items: [],
      _place: place,
    });
    const a = mk('AP3-H1', { form: 'Tischhutze gerade', furn: 'Regietisch' }, 4),
      b = mk('AP3-C1', null, 12),
      c = mk('AP4-H1', null, 4),
      d = mk('Kiste', { form: '', furn: '' }, 9);
    const res = {
      racks: Object.fromEntries([a, b, c, d].map((x) => [x.id, x])),
      aisles: [
        {
          id: uid(),
          name: 'Regietisch',
          rows: [{ id: uid(), name: 'R', rackIds: [a.id, b.id, c.id, d.id] }],
        },
      ],
      issues: [],
    };
    const fx = furnishImport(res);
    return {
      furn: fx.furn
        .map((f) => f.short + ':' + f.rows[0].rackIds.map((id) => res.racks[id].form).join('/'))
        .join(' '),
      kinds: res.issues
        .map((i) => i.kind)
        .sort()
        .join(),
      left: res.aisles.length,
    };
  });
  assert(r.furn === 'AP3:hutze_g/container AP4:hutze_s AP1:container', 'furniture ' + r.furn);
  assert(r.kinds === 'placeform,placeform,placefurn', 'issues ' + r.kinds);
  assert(r.left === 0, 'aisles left');
});

await test('v0.9: English interface and English Excel export', async () => {
  const r = await page.evaluate(async () => {
    setLang('en');
    await new Promise((res) => setTimeout(res, 50));
    const ui = {
      tab: document.querySelector('#viewSeg [data-v=overview]')?.textContent.trim(),
      t1: tr('{} Gestelle · {} kW'.replace(/\{\}/g, '3')),
      t2: tr('Kein Platz für 2 HE in G05'),
      name: trf('Gestell {}', '07'),
    };
    // Excel in English: sheet names translated, translated back before reading
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('Geräteliste').getCell(1, 1).value = 'Kategorie';
    translateWorkbook(wb, (x) => tr(x, 'en'));
    const en = [wb.worksheets[0].name, wb.worksheets[0].getCell(1, 1).value];
    const isEn = isEnglishWorkbook(wb);
    translateWorkbook(wb, trBack);
    const back = [wb.worksheets[0].name, wb.worksheets[0].getCell(1, 1).value];
    setLang('de');
    await new Promise((res) => setTimeout(res, 50));
    const de = document.querySelector('#viewSeg [data-v=overview]')?.textContent.trim();
    return { ui, en, isEn, back, de };
  });
  assert(r.ui.tab === 'Overview' && r.de === 'Übersicht', 'tab text ' + JSON.stringify(r));
  assert(r.ui.t1 === '3 racks · 3 kW', 'pattern ' + r.ui.t1);
  assert(r.ui.t2 === 'No space for 2 RU in G05', 'pattern 2 ' + r.ui.t2);
  assert(r.ui.name === 'Rack 07', 'name ' + r.ui.name);
  assert(r.en.join() === 'Device list,Category' && r.isEn, 'excel en ' + r.en);
  assert(r.back.join() === 'Geräteliste,Kategorie', 'excel back ' + r.back);
});

await test('v0.10: Cisco port names, transceivers with breakout, panel port names', async () => {
  const r = await page.evaluate(() => {
    const sw = normItem({
      name: 'Port-Test',
      cat: 'network',
      devtype: 'switch',
      u: 1,
      h: 1,
      nics: [
        { n: 4, form: 'QSFP28', kind: 'moipA' },
        { n: 2, form: 'QSFP-DD', kind: 'moipB' },
        { n: 1, form: 'RJ45', kind: 'mgmt', pre: 'mgmt' },
      ],
    });
    setPortProps(sw, ['g0.0'], { tx: 'QSFP-100G-PSM4-S' });
    setPortProps(sw, ['g0.1'], { st: 'res' });
    const ps = devPorts(sw);
    const bk = normItem({
      name: 'K',
      cat: 'patch',
      panel: 'breakout',
      h: 1,
      segs: [{ conn: 'CASS', n: 12, target: '' }],
    });
    const bl = normItem({
      name: 'B',
      cat: 'patch',
      panel: 'block',
      h: 1,
      segs: [
        { conn: '', n: 0 },
        { conn: 'LCDU', n: 6 },
      ],
    });
    return {
      names: ps.map((p) => p.name).join(),
      sub: ps[0].sub.map((x) => x.name).join(),
      fits:
        ['QDD-400G-DR4-S', 'QSFP-100G-PSM4-S', 'QSFP-4X10G-LR-S'].every((t) =>
          txFor('QSFP-DD').includes(t),
        ) &&
        !txFor('SFP28').includes('QSFP-100G-PSM4-S') &&
        !txFor('QSFP28').includes('QDD-400G-DR4-S'),
      st: ps[1].st,
      tx: txText(sw),
      cass: panelPorts(bk)
        .slice(0, 5)
        .map((p) => p.name)
        .join(),
      block: panelPorts(bl).map((p) => p.name)[0],
    };
  });
  assert(r.names === 'Eth1/1,Eth1/2,Eth1/3,Eth1/4,Eth1/5,Eth1/6,mgmt1', 'names ' + r.names);
  assert(r.sub === 'Eth1/1/1,Eth1/1/2,Eth1/1/3,Eth1/1/4', 'breakout ' + r.sub);
  assert(r.fits && r.st === 'res' && r.tx === '1× QSFP-100G-PSM4-S', 'tx ' + JSON.stringify(r));
  assert(r.cass === 'K1-G1-1,K1-G1-2,K1-G1-3,K1-G1-4,K1-G1-MPO', 'cassette ' + r.cass);
  assert(r.block === 'B2-1', 'block ' + r.block);
});

await test('v0.10: Nexus templates and front panel', async () => {
  const r = await page.evaluate(() => {
    const t = TPL.find((x) => x.id === 'tpl_n9k_93180yc_fx3');
    const it = itemFromTpl(t, rackRoomRacks()[0], { u: 1 });
    const div = document.createElement('div');
    div.innerHTML = faceplateSvg(it, { px: 1 });
    const g = TPL.find((x) => x.id === 'tpl_n9k_9332d_gx2b');
    const ps = devPorts(itemFromTpl(g, null, {}));
    return {
      n: TPL.filter((x) => /^tpl_n9k_/.test(x.id)).length,
      face: isFaceDev(it),
      ports: div.querySelectorAll('[data-port]').length,
      first: ps
        .map((p) => p.name)
        .slice(0, 3)
        .join(),
      mgmt: ps.at(-1).name,
    };
  });
  assert(r.n === 5 && r.face && r.ports === 55, 'templates/front panel ' + JSON.stringify(r));
  assert(r.first === 'Eth1/33,Eth1/34,Eth1/1' && r.mgmt === 'mgmt0', 'names ' + JSON.stringify(r));
});

await test('v0.10: patch cables between ports with checks and numbering', async () => {
  const r = await page.evaluate(() => {
    const rack = rackRoomRacks()[0];
    const sw = itemFromTpl(
      TPL.find((x) => x.id === 'tpl_n9k_93180yc_fx3'),
      rack,
      { u: 46, side: 'F' },
    );
    sw.u = 46;
    rack.items = rack.items.filter((i) => !(i.u >= 46 && i.u <= 46));
    rack.items.push(sw);
    setPortProps(sw, ['g0.0'], { tx: 'SFP-25G-LR-S' });
    const pp = normItem({
      name: 'C-Panel',
      cat: 'patch',
      panel: 'block',
      h: 1,
      u: 45,
      side: 'F',
      segs: [
        { conn: 'LCDU', n: 6, target: '' },
        { conn: 'CAT', n: 6, target: '' },
      ],
    });
    rack.items = rack.items.filter((i) => i.u !== 45);
    rack.items.push(pp);
    S.settings.cableNo = 'P-{Nr:3}';
    const n0 = cablesOf().length;
    const c = addCable({ item: sw.id, port: 'g0.0' }, { item: pp.id, port: '0:0' });
    const busy = checkCable({ item: sw.id, port: 'g0.0' }, { item: pp.id, port: '0:1' }).errs.length;
    const bad = checkCable({ item: sw.id, port: 'g2.0' }, { item: pp.id, port: '0:2' }).errs.join();
    const ok = checkCable({ item: sw.id, port: 'g2.0' }, { item: pp.id, port: '1:0' }).errs.length;
    const out = { no: c?.no, type: c?.type, len: c?.len, busy, bad, ok, n: cablesOf().length - n0 };
    rack.items = rack.items.filter((i) => i !== sw && i !== pp);
    pruneCables();
    delete S.settings.cableNo;
    renderAll();
    return { ...out, left: cablesOf().length - n0 };
  });
  assert(r.n === 1 && /^P-\d{3}$/.test(r.no) && r.type === 'LC' && r.len === 1, 'cable ' + JSON.stringify(r));
  assert(r.busy === 1 && /RJ45/.test(r.bad) && r.ok === 0, 'checks ' + JSON.stringify(r));
  assert(r.left === 0, 'pruned');
});

await test('v0.10: signal path through cassettes and fixed cabling with breakout check', async () => {
  const r = await page.evaluate(() => {
    const [A, B] = rackRoomRacks();
    const nameB = B.name;
    B.name = 'Testziel';
    const put = (rack, it) => {
      rack.items = rack.items.filter((i) => i.u + i.h - 1 < it.u || i.u > it.u + it.h - 1);
      rack.items.push(it);
      return it;
    };
    const sw = put(
      A,
      Object.assign(
        itemFromTpl(
          TPL.find((x) => x.id === 'tpl_n9k_9332d_gx2b'),
          A,
          {},
        ),
        { u: 46, side: 'F' },
      ),
    );
    const qdd = devPorts(sw).find((p) => p.form === 'QSFP-DD');
    setPortProps(sw, [qdd.key], { tx: 'QDD-400G-DR4-S' });
    const cas = put(
      A,
      normItem({
        name: 'Test-Kassette',
        cat: 'patch',
        panel: 'breakout',
        h: 1,
        u: 44,
        side: 'F',
        segs: [{ conn: 'CASS', n: 12, target: '' }],
      }),
    );
    const pa = put(
      A,
      normItem({
        name: 'Test-Feld A',
        cat: 'patch',
        panel: 'block',
        h: 1,
        u: 43,
        side: 'F',
        segs: [{ conn: 'LCDU', n: 6, target: B.name }],
      }),
    );
    const pb = put(
      B,
      normItem({
        name: 'Test-Feld B',
        cat: 'patch',
        panel: 'block',
        h: 1,
        u: 43,
        side: 'F',
        segs: [{ conn: 'LCDU', n: 6, target: A.name }],
      }),
    );
    const sw2 = put(
      B,
      Object.assign(
        itemFromTpl(
          TPL.find((x) => x.id === 'tpl_n9k_93600cd_gx'),
          B,
          {},
        ),
        { u: 46, side: 'F' },
      ),
    );
    const q28 = devPorts(sw2).filter((p) => p.form === 'QSFP28');
    setPortProps(sw2, [q28[0].key], { tx: 'QSFP-100G-DR-S' });
    setPortProps(sw2, [q28[1].key], { tx: 'QSFP-100G-LR4-S' });
    const n0 = cablesOf().length;
    addCable({ item: sw.id, port: qdd.key }, { item: cas.id, port: '0:0:mpo' });
    addCable({ item: cas.id, port: '0:0:0' }, { item: pa.id, port: '0:0' });
    addCable({ item: pb.id, port: '0:0' }, { item: sw2.id, port: q28[0].key });
    addCable({ item: cas.id, port: '0:0:1' }, { item: pa.id, port: '0:1' });
    addCable({ item: pb.id, port: '0:1' }, { item: sw2.id, port: q28[1].key });
    const paths = tracePaths({ item: sw.id, port: qdd.key });
    const ends = paths.map((p) => p.filter((s) => s.t === 'port').at(-1));
    const back = tracePaths({ item: sw2.id, port: q28[0].key });
    const out = {
      n: paths.length,
      first: ends[0] && ends[0].dev + ' ' + paths[0][0].name,
      ok0: pathNotes(paths[0]).some((x) => !x.bad && /Breakout/.test(x.txt)),
      bad1: pathNotes(paths[1]).some((x) => x.bad && /QSFP-100G-DR-S/.test(x.txt)),
      open2: paths[2].at(-1).t === 'end',
      backEnd: back[0].filter((s) => s.t === 'port').at(-1).name,
      trunk: paths[0].some((s) => s.t === 'trunk') && paths[0].some((s) => s.t === 'cass'),
      html: /spt-path/.test(pathHtml(paths)),
      sw2: sw2.name,
      sub: devPorts(sw).find((p) => p.key === qdd.key).sub[0].name,
    };
    for (const [rk, it] of [
      [A, sw],
      [A, cas],
      [A, pa],
      [B, pb],
      [B, sw2],
    ])
      rk.items = rk.items.filter((i) => i !== it);
    pruneCables();
    renderAll();
    return { ...out, left: cablesOf().length - n0 };
  });
  assert(r.n === 4, 'four lanes ' + JSON.stringify(r));
  assert(r.first === r.sw2 + ' ' + r.sub, 'lane 1 reaches the far switch ' + JSON.stringify(r));
  assert(r.ok0 && r.bad1 && r.open2 && r.trunk && r.html, 'notes ' + JSON.stringify(r));
  assert(r.backEnd === r.sub, 'backwards to the breakout sub-port ' + JSON.stringify(r));
  assert(r.left === 0, 'pruned');
});

await test('v0.10: cable checks, topology, overlay, material and Excel sheets', async () => {
  const r = await page.evaluate(async () => {
    UI.view = 'racks';
    renderAll();
    const A = S.racks[document.querySelector('.bay[data-bay]').dataset.bay];
    const put = (it) => {
      A.items = A.items.filter((i) => i.u + i.h - 1 < it.u || i.u > it.u + it.h - 1);
      A.items.push(it);
      return it;
    };
    const sw = put(
      Object.assign(
        itemFromTpl(
          TPL.find((x) => x.id === 'tpl_n9k_93180yc_fx3'),
          A,
          {},
        ),
        { u: 46, side: 'F', name: 'Leaf T' },
      ),
    );
    const up = devPorts(sw).find((p) => p.form === 'QSFP28');
    setPortProps(sw, [up.key], { tx: 'QSFP-100G-PSM4-S' });
    setPortProps(sw, ['g0.0'], { tx: 'SFP-25G-LR-S' });
    const cas = put(
      normItem({
        name: 'Kass T',
        cat: 'patch',
        panel: 'breakout',
        h: 1,
        u: 44,
        side: 'F',
        segs: [{ conn: 'CASS', n: 12, target: '' }],
      }),
    );
    const pp = put(
      normItem({
        name: 'Feld T',
        cat: 'patch',
        panel: 'block',
        h: 1,
        u: 43,
        side: 'F',
        segs: [{ conn: 'LCDU', n: 6, target: '' }],
      }),
    );
    const ep = put(normItem({ name: 'Encoder T', cat: 'device', h: 1, u: 40, side: 'F' }));
    ep.nics = [{ n: 2, form: 'SFP28', kind: 'moipA' }];
    setPortProps(ep, ['g0.0'], { tx: 'SFP-25G-LR-S' });
    setPortProps(ep, ['g0.1'], { tx: 'SFP-10G-LR' });
    const n0 = cablesOf().length;
    addCable({ item: sw.id, port: up.key }, { item: cas.id, port: '0:0:mpo' });
    addCable({ item: cas.id, port: '0:0:0' }, { item: ep.id, port: 'g0.0' });
    addCable({ item: cas.id, port: '0:0:1' }, { item: ep.id, port: 'g0.1' }); // wrong partner optic
    const open = addCable({ item: sw.id, port: 'g0.0' }, { item: pp.id, port: '0:0' }); // ends in the panel
    open.len = 0;
    const W = checks().filter((w) => w.kind === 'cable');
    const g = topoGraph('');
    const e = [...g.edges.values()][0];
    const mat = materialList();
    UI.view = 'racks';
    UI.cableOv = true;
    UI.zoom = 1.5;
    renderAll();
    const ov = document.querySelectorAll('.bay svg.cov .covw').length;
    UI.view = 'topo';
    renderAll();
    const nodes = document.querySelectorAll('#main .tp-n').length;
    UI.topoSel = sw.id;
    renderMain();
    const side = document.querySelectorAll('#main .tp-link').length;
    UI.view = 'racks';
    UI.cableOv = false;
    UI.topoSel = null;
    UI.zoom = 1;
    const out = {
      checks: W.map((w) => w.t),
      edges: g.edges.size,
      links: e?.links.length,
      nodes,
      side,
      ov,
      lc: mat.cables.find((x) => x.type === 'LC' && x.len === 1)?.n,
      noLen: mat.cables.some((x) => x.len == null),
      psm4: mat.txs.find((x) => x.tx === 'QSFP-100G-PSM4-S')?.n,
    };
    for (const it of [sw, cas, pp, ep]) A.items = A.items.filter((i) => i !== it);
    pruneCables();
    renderAll();
    return { ...out, left: cablesOf().length - n0 };
  });
  const has = (re) => r.checks.some((t) => re.test(t));
  assert(
    has(/ohne Länge/) && has(/Offenes Ende/) && has(/erwartet SFP-25G-LR-S/),
    'checks ' + JSON.stringify(r.checks),
  );
  assert(r.edges === 1 && r.links === 2 && r.nodes === 2 && r.side === 2, 'topology ' + JSON.stringify(r));
  assert(r.ov >= 3, 'overlay wires ' + r.ov);
  assert(r.lc >= 2 && r.noLen && r.psm4 >= 1, 'material ' + JSON.stringify(r));
  assert(r.left === 0, 'pruned');
});

await test('no runtime errors', async () => {
  assert(errors.length === 0, errors.join('; '));
});

await browser.close();
console.log(`Rackfrog ${distFile}\n` + results.join('\n'));
if (failed) {
  console.log(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('\nall tests passed');
