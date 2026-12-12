/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – state.js
 * Project state: creation, loading, browser storage, undo/redo.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
let S, TPL;
let UI = {
  msel: [],
  rackOrder: 'std',
  doorMode: false,
  view: 'racks',
  face: 'F',
  phase: 'ist',
  zoom: 1,
  sel: null,
  closedCats: {},
  theme: 'dark',
  heightMode: 'bottom',
  todoFilter: 'open',
  todoRack: '',
  connRack: '',
};
let hist = [],
  fut = [];

/** Default project settings. */
function defaults() {
  return {
    klimaFactor: 0.8,
    defaultMaxW: 3000,
    defaultHeight: 47,
    defaultWidth: 60,
    defaultDepth: 120,
    aisleWidth: 120,
  };
}
/** Creates the example project shown for "Neuer Plan". */
function newProject() {
  const p = {
    version: 2,
    name: 'Neue Gestellplanung',
    settings: defaults(),
    aisles: [],
    racks: {},
    todos: [],
    issues: [],
    rooms: [{ id: 'room_' + uid(), name: 'Geräteraum', kind: 'rack' }],
  };
  const a = {
    id: uid(),
    room: p.rooms[0].id,
    name: 'Warmgang 1',
    type: 'warm',
    rows: [
      { id: uid(), name: 'Reihe 1', rackIds: [] },
      { id: uid(), name: 'Reihe 2', rackIds: [] },
    ],
  };
  p.aisles.push(a);
  for (let i = 1; i <= 3; i++) a.rows[0].rackIds.push(mkRack(p, 'Gestell 0' + i).id);
  for (let i = 1; i <= 3; i++) a.rows[1].rackIds.push(mkRack(p, 'Gestell 1' + i).id);
  const r0 = p.racks[a.rows[0].rackIds[0]],
    r1 = p.racks[a.rows[1].rackIds[0]];
  r0.func = 'Beispiel – Netzwerk';
  r0.width = 80;
  r0.items.push(normItem({ name: 'Kabeldurchführung', cat: 'cable', u: 47, h: 1, airflow: 'none' }));
  r0.items.push(
    normItem({
      name: 'LWL-Patch Gestell 11 / 12',
      cat: 'patch',
      u: 46,
      h: 1,
      panel: 'block',
      segs: [
        { conn: 'LCDU', n: 6, target: 'G11' },
        { conn: 'LCDU', n: 6, target: 'G12' },
        { conn: 'CAT', n: 6, target: 'G11' },
      ],
      airflow: 'none',
    }),
  );
  r0.items.push(
    normItem({
      name: 'LWL-Patch Verteiler A',
      cat: 'patch',
      u: 45,
      h: 1,
      panel: 'generic',
      segs: [{ conn: 'LCDU', n: 24, target: 'Verteiler A' }],
      airflow: 'none',
    }),
  );
  r0.items.push(normItem({ name: 'Kabelführung', cat: 'cable', u: 44, h: 1, airflow: 'none' }));
  r0.items.push(
    normItem({
      name: 'Core-Switch A',
      type: 'Switch 32× 400G',
      cat: 'network',
      u: 42,
      h: 1,
      devtype: 'switch',
    }),
  );
  r0.items.push(
    normItem({
      name: 'Breakout Core-Switch A',
      cat: 'patch',
      u: 40,
      h: 1,
      panel: 'breakout',
      segs: [
        { conn: 'CASS', n: 12, target: 'Core A' },
        { conn: 'CASS', n: 12, target: 'Core A' },
      ],
      airflow: 'none',
    }),
  );
  r0.items.push(
    normItem({ name: 'Stromverteilung', type: 'PDU', cat: 'power', u: 1, h: 3, airflow: 'none' }),
  );
  r1.items.push(
    normItem({
      name: 'LWL-Patch Gestell 01',
      cat: 'patch',
      u: 46,
      h: 1,
      panel: 'block',
      segs: [
        { conn: 'LCDU', n: 6, target: 'G01' },
        { conn: 'CAT', n: 6, target: 'G01' },
      ],
      airflow: 'none',
    }),
  );
  r1.items.push(
    normItem({ name: 'Stromverteilung', type: 'PDU', cat: 'power', u: 1, h: 3, airflow: 'none' }),
  );
  return p;
}
/** Creates an empty rack with the project defaults and registers it. */
function mkRack(p, name) {
  const st = p.settings || defaults();
  const r = {
    id: uid(),
    name: name || 'Gestell',
    func: '',
    width: st.defaultWidth || 60,
    depth: st.defaultDepth || 120,
    height: st.defaultHeight || 47,
    maxW: st.defaultMaxW || 3000,
    note: '',
    items: [],
  };
  p.racks[r.id] = r;
  return r;
}
/* Storage keys up to v0.1 started with "gestellplan.". On first start the old
   values are COPIED (never moved or deleted), so v0.1 keeps working with its own data. */
/** Copies browser storage from v0.1 keys ("gestellplan.*") to the current keys once. */
function migrateStorage() {
  try {
    if (localStorage.getItem('rackfrog.migrated')) return;
    for (const k of ['project', 'templates', 'ui', 'vendors', 'tplcats']) {
      const o = localStorage.getItem('gestellplan.' + k + '.v1'),
        n = 'rackfrog.' + k + '.v1';
      if (o != null && localStorage.getItem(n) == null) localStorage.setItem(n, o);
    }
    localStorage.setItem('rackfrog.migrated', '1');
  } catch (e) {}
}
/** Loads templates, vendors, categories, import abbreviations and UI state from browser storage. */
function load() {
  migrateStorage();
  loadLib();
  try {
    const a = JSON.parse(localStorage.getItem(LS_ALIAS));
    if (a && typeof a === 'object')
      IMPORT_ALIASES = Object.assign({ block: '', generic: '', breakout: '' }, a);
  } catch (e) {}
  try {
    const v = JSON.parse(localStorage.getItem(LS_VEN));
    if (Array.isArray(v) && v.length) VEN = v;
  } catch (e) {}
  try {
    const u = JSON.parse(localStorage.getItem(LS_UC));
    if (Array.isArray(u)) UCATS = u;
  } catch (e) {}
  try {
    SAVED = JSON.parse(localStorage.getItem(LS_KEY));
  } catch (e) {
    SAVED = null;
  }
  S = {
    version: 2,
    name: '',
    settings: defaults(),
    aisles: [],
    racks: {},
    todos: [],
    issues: [],
    connAck: {},
  };
  ensureRooms(S);
  try {
    TPL = JSON.parse(localStorage.getItem(LS_TPL));
  } catch (e) {}
  if (!Array.isArray(TPL)) TPL = DEFAULT_TEMPLATES.map(normTpl);
  else TPL = TPL.map(normTpl);
  try {
    Object.assign(UI, JSON.parse(localStorage.getItem(LS_UI)) || {});
  } catch (e) {}
  UI.sel = null;
  UI.hl = null;
  UI.msel = [];
}
/** Upgrades a loaded project to the current data format. */
function migrate(p) {
  p.settings = Object.assign(defaults(), p.settings || {});
  p.todos = p.todos || [];
  p.issues = p.issues || [];
  p.connAck = p.connAck || {};
  p.floor = p.floor || { order: [], mirror: {}, doors: [] };
  ensureRooms(p);
  for (const r of Object.values(p.racks)) {
    r.items = (r.items || []).map(normItem);
  }
  p.version = 2;
}
let saveT;
/** Debounced save of project, templates and UI state to browser storage. */
function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try {
      localStorage.setItem(LS_VEN, JSON.stringify(VEN));
      localStorage.setItem(LS_UC, JSON.stringify(UCATS));
      localStorage.setItem(LS_LIB, JSON.stringify(LIB));
      localStorage.setItem(LS_TPL, JSON.stringify(TPL));
      localStorage.setItem(LS_ALIAS, JSON.stringify(IMPORT_ALIASES));
    } catch (e) {}
    if (!STARTED) return;
    try {
      S.savedAt = Date.now();
      localStorage.setItem(LS_KEY, JSON.stringify(S));
      localStorage.setItem(LS_TPL, JSON.stringify(TPL));
      const u = { ...UI };
      delete u.sel;
      delete u.hilite;
      delete u.hl;
      delete u.msel;
      localStorage.setItem(LS_UI, JSON.stringify(u));
      setSaved(true);
    } catch (e) {
      setSaved(false);
    }
  }, 250);
}
/** Pushes an undo snapshot; call before every change. */
function commit() {
  hist.push(JSON.stringify(S));
  if (hist.length > 150) hist.shift();
  fut = [];
}
/** Restores the previous snapshot. */
function undo() {
  if (!hist.length) return;
  fut.push(JSON.stringify(S));
  S = JSON.parse(hist.pop());
  validateSel();
  renderAll();
  toast('Rückgängig');
}
/** Re-applies an undone change. */
function redo() {
  if (!fut.length) return;
  hist.push(JSON.stringify(S));
  S = JSON.parse(fut.pop());
  validateSel();
  renderAll();
  toast('Wiederholt');
}
/** Clears the selection if it points to something that no longer exists. */
function validateSel() {
  if (UI.sel && !resolveSel()) UI.sel = null;
}
