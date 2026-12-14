/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – start-screen.js
 * Start screen and "new plan" dialog.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
let STARTED = false;
/** Shows the start page with the project list. */
function showStart() {
  const el = $('#startScreen');
  el.classList.remove('hidden');
  const list = [...PIDX.list].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  const when = (t) =>
    t ? new Date(t).toLocaleString(LOCALE(), { dateStyle: 'medium', timeStyle: 'short' }) : '–';
  const tile = (k, icn, t, s) =>
    `<button class="stile" data-st="${k}"><span class="sti">${ic(icn, 'i', 'width:22px;height:22px')}</span><b>${t}</b><span>${s}</span></button>`;
  const pb = (k, icn, t, id) =>
    `<button class="minibtn" data-pact="${k}" data-pid="${esc(id)}" title="${t}">${ic(icn, 'i', 'width:14px;height:14px')}</button>`;
  const facts = (e) =>
    [
      e.rooms > 1 ? `${e.rooms} Räume` : '',
      `${e.racks || 0} ${e.racks === 1 ? 'Gestell' : 'Gestelle'}`,
      e.places ? `${e.places} ${e.places === 1 ? 'Einbauplatz' : 'Einbauplätze'}` : '',
      `${e.items || 0} ${e.items === 1 ? 'Eintrag' : 'Einträge'}`,
    ]
      .filter(Boolean)
      .join(' · ');
  const rows = list
    .map(
      (e) =>
        `<div class="st-row st-proj ${e.id === CUR_PID ? 'cur' : ''}" data-st="open" data-pid="${esc(e.id)}"><span class="sti sm">${ic('rack', 'i', 'width:18px;height:18px')}</span><div class="st-rt"><b>${esc(e.name)}${e.id === CUR_PID ? '<em class="st-open">zuletzt geöffnet</em>' : ''}</b><span>${facts(e)}</span></div><span class="st-when">${when(e.savedAt)}</span><span class="st-acts">${pb('rename', 'edit', 'Umbenennen', e.id)}${pb('dup', 'copy', 'Duplizieren', e.id)}${pb('json', 'filedl', 'Als JSON sichern', e.id)}${pb('del', 'trash', 'Löschen', e.id)}</span><span class="st-go">${ic('right')}</span></div>`,
    )
    .join('');
  const used = storageUsed(),
    pct = Math.min(100, Math.round((used / STORE_LIMIT) * 100));
  el.innerHTML = `<header class="st-head"><div class="logo"><div class="mark">${LOGO}</div><div><b>Rackfrog</b><br><span class="st-ver">Version ${APP_VER} · lokal im Browser</span></div></div><span class="grow"></span>
      <button class="btn ghost icon" data-st="theme" title="Hell / Dunkel">${ic('sun')}</button></header>
    <div class="st-body"><div class="st-wrap">
      <div class="st-hello"><h1>Willkommen</h1><span>Öffne ein Projekt oder lege ein neues an.</span></div>
      <div class="st-card"><div class="st-sec">Projekte${list.length ? ` <span class="st-cnt">${list.length}</span>` : ''}</div>
        ${
          rows ||
          `<div class="st-row none"><span class="sti sm">${ic('rack', 'i', 'width:18px;height:18px')}</span><div class="st-rt"><b>Noch kein Projekt gespeichert</b><span>Lege einen neuen Plan an oder importiere eine Excel-Datei.</span></div></div>`
        }
      </div>
      <div class="st-card"><div class="st-sec">Neues Projekt</div><div class="st-tiles">
        ${tile('new', 'plus', 'Neuer Plan', 'Gänge, Reihen und Gestelle anlegen')}
        ${tile('xlsx', 'down', 'Excel importieren', 'Mit Import-Assistent')}
        ${tile('json', 'file', 'Projekt öffnen', 'Gesicherte .json-Datei')}
      </div></div>
      <div class="st-store ${pct >= 80 ? 'full' : ''}" title="Alle Projekte, Vorlagen und Einstellungen zusammen"><span>Browser-Speicher</span><div class="st-bar"><i style="width:${Math.max(2, pct)}%"></i></div><span>${(used / 1048576).toFixed(1)} von ca. ${STORE_LIMIT / 1048576} MB · ${pct} %</span></div>
      ${pct >= 80 ? '<div class="st-warn">Der Speicher ist fast voll. Sichere alte Projekte als JSON und lösche sie hier, sonst kann Rackfrog bald nicht mehr speichern.</div>' : ''}
      <div class="st-foot">Daten bleiben lokal in diesem Browser · Strg+S sichert das Projekt als JSON · die JSON-Sicherung ist dein eigentliches Backup</div>
    </div></div>`;
}
$('#startScreen').addEventListener('click', (e) => {
  const a = e.target.closest('[data-pact]');
  if (a) {
    e.stopPropagation();
    const id = a.dataset.pid;
    ({ rename: renameProject, dup: duplicateProject, json: exportProject, del: deleteProject })[
      a.dataset.pact
    ](id);
    return;
  }
  const c = e.target.closest('[data-st]');
  if (!c) return;
  const k = c.dataset.st;
  if (k === 'open') openProject(c.dataset.pid);
  else if (k === 'new') newPlanDialog();
  else if (k === 'xlsx') $('#fileXlsx').click();
  else if (k === 'json') $('#fileJson').click();
  else if (k === 'theme') {
    setTheme(UI.theme === 'light' ? UI.lastDark || 'dark' : 'light');
    persist();
  }
});
/** Marks that the user left the start screen (enables saving). */
function markStarted() {
  if (!STARTED) {
    STARTED = true;
    hist = [];
    fut = [];
  }
  $('#startScreen').classList.add('hidden');
}
/** Closes the start screen. */
function startDone() {
  markStarted();
  hist = [];
  fut = [];
  UI.sel = null;
  UI.hl = null;
  UI.view = 'racks';
  renderAll();
}
/** Dialog for a new plan (aisles, rows, racks). */
function newPlanDialog() {
  const st = defaults();
  const body = `<div>
   ${fld('Projektname', `<input data-n="name" value="${esc(trf('Neue Gestellplanung'))}">`)}
   <div class="grid3">${fld('Anzahl Gänge', `<input data-n="aisles" type="number" min="1" max="8" value="2">`)}${fld('Reihen je Gang', `<input data-n="rows" type="number" min="1" max="4" value="2">`)}${fld('Gestelle je Reihe', `<input data-n="racks" type="number" min="1" max="9" value="4">`)}</div>
   ${fld('Gangtyp', `<div class="seg full" id="npType"><button data-t="warm" class="on">Warmgang</button><button data-t="cold">Kaltgang</button></div>`)}
   <div class="grid2">${fld('Breite (cm)', `<input data-n="width" type="number" step="10" value="${st.defaultWidth}">`)}${fld('Tiefe (cm)', `<input data-n="depth" type="number" step="10" value="${st.defaultDepth}">`)}</div>
   <div class="grid2">${fld('Höhe (HE)', `<input data-n="height" type="number" min="1" max="60" value="${st.defaultHeight}">`)}${fld('Grenzwert Klima/Elektro je Gestell (W)', `<input data-n="maxW" type="number" step="100" value="${st.defaultMaxW}">`)}</div>
   <div class="wctx">Nummerierung: Reihe 1 = G01, G02 …, Reihe 2 = G11, G12 …, Reihe 3 = G21 … – von links nach rechts mit Blick auf die Vorderseite. Breite, Tiefe, Höhe und Grenzwert lassen sich später je Gestell ändern.</div></div>`;
  let type = 'warm';
  const bg = modal('Neuer Plan', body, [
    { label: 'Abbrechen' },
    {
      label: 'Plan anlegen',
      primary: true,
      fn: (bg) => {
        const g = (k) => bg.querySelector(`[data-n=${k}]`).value;
        const A = Math.max(1, Math.min(8, num(g('aisles')) || 1)),
          RW = Math.max(1, Math.min(4, num(g('rows')) || 2)),
          RK = Math.max(1, Math.min(9, num(g('racks')) || 4));
        const p = {
          version: 2,
          name: g('name') || trf('Neue Gestellplanung'),
          settings: Object.assign(defaults(), {
            defaultWidth: num(g('width')) || 60,
            defaultDepth: num(g('depth')) || 120,
            defaultHeight: Math.max(1, Math.min(60, num(g('height')) || 47)),
            defaultMaxW: num(g('maxW')) || 3000,
          }),
          aisles: [],
          racks: {},
          todos: [],
          issues: [],
          connAck: {},
        };
        let rowNo = 0;
        for (let a = 1; a <= A; a++) {
          const ai = {
            id: uid(),
            name: trf(type === 'warm' ? 'Warmgang {}' : 'Kaltgang {}', a),
            type,
            rows: [],
          };
          for (let r = 0; r < RW; r++) {
            rowNo++;
            const rw = { id: uid(), name: trf('Reihe {}', rowNo), rackIds: [] };
            for (let k = 1; k <= RK; k++) {
              const nr = (rowNo - 1) * 10 + k;
              rw.rackIds.push(mkRack(p, trf('Gestell {}', String(nr).padStart(2, '0'))).id);
            }
            ai.rows.push(rw);
          }
          p.aisles.push(ai);
        }
        ensureRooms(p);
        beginNewProject(); // a new plan is a new project; the open one stays in the list
        S = p;
        UI.room = p.rooms[0].id;
        STARTED = false;
        startDone();
        persist();
        toast(`${Object.keys(p.racks).length} Gestelle angelegt`, 'ok');
      },
    },
  ]);
  bg.querySelector('#npType').onclick = (e) => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    type = b.dataset.t;
    $$('#npType button', bg).forEach((x) => x.classList.toggle('on', x === b));
  };
}
