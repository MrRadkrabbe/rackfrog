/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – projects.js
 * Several projects in one browser: a project list ('rackfrog.projects.v1') plus one storage slot per
 * project ('rackfrog.p.<id>.v1'). The library (templates, categories …) stays shared by all projects.
 * Up to v0.8.0-beta1 there was one slot ('rackfrog.project.v1'); it is COPIED into the list once and
 * never deleted, so older versions keep working with their own data.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */

const LS_PIDX = 'rackfrog.projects.v1';
/** Rough size of the browser storage per site (browsers allow about 5 MB). */
const STORE_LIMIT = 5 * 1024 * 1024;
/** Project list { active, list: [{ id, name, savedAt, rooms, racks, items, ui }] }. */
let PIDX = { active: null, list: [] };
/** Id of the project that is open (null = none yet). */
let CUR_PID = null;

const projKey = (id) => 'rackfrog.p.' + id + '.v1';

/** Reads the project list; copies the single project of older versions into it once. */
function loadProjects() {
  try {
    const x = JSON.parse(localStorage.getItem(LS_PIDX));
    if (x && Array.isArray(x.list)) PIDX = { active: x.active || null, list: x.list };
  } catch (e) {}
  if (!localStorage.getItem(LS_PIDX)) {
    let old = null;
    try {
      old = JSON.parse(localStorage.getItem(LS_KEY));
    } catch (e) {}
    if (old && old.aisles && old.aisles.length) {
      const id = uid();
      try {
        localStorage.setItem(projKey(id), JSON.stringify(old));
        PIDX.list.push({ id, ...projMeta(old) });
        PIDX.active = id;
      } catch (e) {}
    }
    saveIdx();
  }
  // drop entries whose data is gone
  PIDX.list = PIDX.list.filter((e) => localStorage.getItem(projKey(e.id)) != null);
}
/** Writes the project list. */
function saveIdx() {
  try {
    localStorage.setItem(LS_PIDX, JSON.stringify(PIDX));
  } catch (e) {}
}
/** Key figures of a project for the start page. */
function projMeta(p) {
  const racks = Object.values(p.racks || {});
  const rooms = (p.rooms && p.rooms.length) || (p.aisles && p.aisles.length ? 1 : 0);
  return {
    name: p.name || 'Gestellplan',
    savedAt: p.savedAt || Date.now(),
    rooms,
    racks: racks.filter((r) => !r.form).length,
    places: racks.filter((r) => r.form).length,
    items: racks.reduce((a, r) => a + (r.items || []).length, 0),
  };
}
/** Reads a stored project (null if missing or broken). */
function readProject(id) {
  try {
    return JSON.parse(localStorage.getItem(projKey(id)));
  } catch (e) {
    return null;
  }
}
/** Saves the open project into its slot and updates the list. Throws when the storage is full. */
function saveCurrentProject() {
  if (!CUR_PID) CUR_PID = uid();
  S.savedAt = Date.now();
  localStorage.setItem(projKey(CUR_PID), JSON.stringify(S));
  const meta = { id: CUR_PID, ...projMeta(S), ui: { room: UI.room || null, view: UI.view, face: UI.face } };
  const i = PIDX.list.findIndex((e) => e.id === CUR_PID);
  if (i < 0) PIDX.list.push(meta);
  else PIDX.list[i] = meta;
  PIDX.active = CUR_PID;
  localStorage.setItem(LS_PIDX, JSON.stringify(PIDX));
}
/** Saves the open project if one is open (errors are ignored). */
function flushProject() {
  if (!STARTED || !CUR_PID) return;
  clearTimeout(saveT);
  try {
    saveCurrentProject();
  } catch (e) {}
}
/**
 * Starts a new project slot for S (new plan, opened JSON file, Excel import from the start page).
 * The project open before is saved first and stays in the list.
 */
function beginNewProject() {
  flushProject();
  CUR_PID = uid();
}
/** Empty project (before a plan is created or imported). */
function blankProject() {
  const p = {
    version: 2,
    name: '',
    settings: defaults(),
    aisles: [],
    racks: {},
    todos: [],
    issues: [],
    connAck: {},
  };
  ensureRooms(p);
  return p;
}
/** Opens a stored project. */
function openProject(id) {
  if (id === CUR_PID && STARTED) {
    $('#startScreen').classList.add('hidden');
    return;
  }
  const p = readProject(id);
  if (!p) {
    toast('Projekt konnte nicht gelesen werden', 'err');
    return;
  }
  flushProject();
  migrate(p);
  S = p;
  CUR_PID = id;
  const e = PIDX.list.find((x) => x.id === id);
  STARTED = false; // startDone resets undo and selection
  startDone();
  // remembered room and view of this project
  if (e && e.ui) {
    if (e.ui.room && S.rooms.some((r) => r.id === e.ui.room)) UI.room = e.ui.room;
    else UI.room = S.rooms[0]?.id || null;
    if (e.ui.view && !(e.ui.view === 'floor' && curRoom()?.kind === 'func')) UI.view = e.ui.view;
    if (e.ui.face) UI.face = e.ui.face;
  } else UI.room = S.rooms[0]?.id || null;
  renderAll();
  persist();
}
/** Back to the start page (the open project is saved first). */
function goStart() {
  flushProject();
  STARTED = false;
  showStart();
}
/** Renames a stored project. */
function renameProject(id) {
  const e = PIDX.list.find((x) => x.id === id);
  if (!e) return;
  const n = prompt('Neuer Projektname:', e.name);
  if (n == null || !n.trim()) return;
  const p = id === CUR_PID && STARTED ? S : readProject(id);
  if (!p) return;
  p.name = n.trim();
  try {
    localStorage.setItem(projKey(id), JSON.stringify(p));
    if (id === CUR_PID) S.name = p.name;
    e.name = p.name;
    saveIdx();
  } catch (err) {
    toast('Speichern fehlgeschlagen – Browser-Speicher voll?', 'err');
  }
  showStart();
}
/** Copies a stored project under a new name. */
function duplicateProject(id) {
  if (id === CUR_PID) flushProject();
  const p = readProject(id);
  if (!p) return;
  p.name = (p.name || 'Gestellplan') + ' (Kopie)';
  p.savedAt = Date.now();
  const nid = uid();
  try {
    localStorage.setItem(projKey(nid), JSON.stringify(p));
    const e = PIDX.list.find((x) => x.id === id);
    PIDX.list.push({ id: nid, ...projMeta(p), ui: e?.ui });
    saveIdx();
    toast(`„${p.name}“ angelegt`, 'ok');
  } catch (err) {
    toast('Kopie nicht möglich – Browser-Speicher voll', 'err');
  }
  showStart();
}
/** Deletes a stored project after asking. */
function deleteProject(id) {
  const e = PIDX.list.find((x) => x.id === id);
  if (!e) return;
  if (
    !confirm(
      `Projekt „${e.name}“ wirklich löschen?\n\nEs wird aus diesem Browser entfernt und kann nicht wiederhergestellt werden. Sichere es vorher als JSON, wenn du es noch brauchst.`,
    )
  )
    return;
  try {
    localStorage.removeItem(projKey(id));
  } catch (err) {}
  PIDX.list = PIDX.list.filter((x) => x.id !== id);
  if (PIDX.active === id) PIDX.active = null;
  if (CUR_PID === id) {
    CUR_PID = null;
    STARTED = false;
  }
  saveIdx();
  toast(`„${e.name}“ gelöscht`);
  showStart();
}
/** Downloads a stored project as JSON (same format as "Projekt sichern"). */
function exportProject(id) {
  if (id === CUR_PID) flushProject();
  const p = readProject(id);
  if (!p) return;
  download(
    new Blob([JSON.stringify({ ...p, templates: TPL, vendors: VEN, ucats: UCATS, library: LIB }, null, 1)], {
      type: 'application/json',
    }),
    safeName(p.name || 'Rackfrog') + '_' + fileStamp() + '.json',
  );
}
/** Used browser storage in bytes (strings count two bytes per character). */
function storageUsed() {
  let n = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      n += (k.length + (localStorage.getItem(k) || '').length) * 2;
    }
  } catch (e) {}
  return n;
}
let storeWarned = false;
/** Warns once per session when the storage is more than 80 % full. */
function checkStorage() {
  const pct = storageUsed() / STORE_LIMIT;
  if (pct > 0.8 && !storeWarned) {
    storeWarned = true;
    toast(
      `Browser-Speicher zu ${Math.round(pct * 100)} % belegt – alte Projekte als JSON sichern und auf der Startseite löschen`,
      'err',
    );
  }
}

/* ---------- Second tab ---------- */
/** Warns when Rackfrog is open in another tab of this browser (both write the same storage). */
const TAB_CH = typeof BroadcastChannel === 'function' ? new BroadcastChannel('rackfrog') : null;
let tabWarned = false;
function warnOtherTab() {
  if (tabWarned) return;
  tabWarned = true;
  const show = () =>
    modal(
      'Rackfrog ist bereits geöffnet',
      `<p>Rackfrog ist in einem anderen Tab oder Fenster dieses Browsers geöffnet. Beide Tabs speichern in denselben Browser-Speicher und können sich gegenseitig Änderungen überschreiben.</p><p>Arbeite am besten nur in einem Tab weiter und schließe den anderen.</p>`,
      [{ label: 'Verstanden', primary: true }],
    );
  if (typeof modal === 'function') setTimeout(show, 0);
}
if (TAB_CH) {
  TAB_CH.onmessage = (e) => {
    if (e.data === 'hello') {
      TAB_CH.postMessage('here');
      warnOtherTab();
    } else if (e.data === 'here') warnOtherTab();
  };
  TAB_CH.postMessage('hello');
}
