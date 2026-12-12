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
let STARTED = false,
  SAVED = null;
/** Shows the start screen. */
function showStart() {
  const sv = SAVED && SAVED.aisles && SAVED.aisles.length ? SAVED : null;
  const n = sv ? Object.keys(sv.racks || {}).length : 0,
    ni = sv ? Object.values(sv.racks || {}).reduce((a, r) => a + (r.items || []).length, 0) : 0;
  const when =
    sv && sv.savedAt
      ? new Date(sv.savedAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
      : '–';
  const el = $('#startScreen');
  el.classList.remove('hidden');
  const tile = (k, icn, t, s) =>
    `<button class="stile" data-st="${k}"><span class="sti">${ic(icn, 'i', 'width:22px;height:22px')}</span><b>${t}</b><span>${s}</span></button>`;
  el.innerHTML = `<header class="st-head"><div class="logo"><div class="mark">${LOGO}</div><div><b>Rackfrog</b><br><span class="st-ver">Version ${APP_VER} · lokal im Browser</span></div></div><span class="grow"></span>
      <button class="btn ghost icon" data-st="theme" title="Hell / Dunkel">${ic('sun')}</button></header>
    <div class="st-body"><div class="st-wrap">
      <div class="st-hello"><h1>Willkommen</h1><span>Wähle, womit du starten möchtest.</span></div>
      <div class="st-card"><div class="st-sec">Zuletzt geöffnet</div>
        ${
          sv
            ? `<div class="st-row" data-st="continue"><span class="sti sm">${ic('rack', 'i', 'width:18px;height:18px')}</span><div class="st-rt"><b>${esc(sv.name || 'Gestellplan')}</b><span>${sv.aisles.length} Gänge · ${n} Gestelle · ${ni} Einträge</span></div><span class="st-when">${when}</span><span class="st-go">${ic('right')}</span></div>`
            : `<div class="st-row none"><span class="sti sm">${ic('rack', 'i', 'width:18px;height:18px')}</span><div class="st-rt"><b>Noch kein Plan gespeichert</b><span>Lege einen neuen Plan an oder importiere eine Excel-Datei.</span></div></div>`
        }
      </div>
      <div class="st-card"><div class="st-sec">Starten</div><div class="st-tiles">
        ${tile('new', 'plus', 'Neuer Plan', 'Gänge, Reihen und Gestelle anlegen')}
        ${tile('xlsx', 'down', 'Excel importieren', 'Mit Import-Assistent')}
        ${tile('json', 'file', 'Projekt öffnen', 'Gesicherte .json-Datei')}
      </div></div>
      <div class="st-foot">Daten bleiben lokal in diesem Browser · Strg+S sichert das Projekt als JSON</div>
    </div></div>`;
}
$('#startScreen').addEventListener('click', (e) => {
  const c = e.target.closest('[data-st]');
  if (!c) return;
  const k = c.dataset.st;
  if (k === 'continue') {
    S = clone(SAVED);
    migrate(S);
    startDone();
  } else if (k === 'new') newPlanDialog();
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
   ${fld('Projektname', `<input data-n="name" value="Neue Gestellplanung">`)}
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
        if (
          STARTED &&
          rackList().length &&
          !confirm('Der aktuelle Plan wird ersetzt. Fortfahren? (Vorher ggf. als JSON sichern.)')
        )
          return false;
        const p = {
          version: 2,
          name: g('name') || 'Neue Gestellplanung',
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
          const ai = { id: uid(), name: (type === 'warm' ? 'Warmgang ' : 'Kaltgang ') + a, type, rows: [] };
          for (let r = 0; r < RW; r++) {
            rowNo++;
            const rw = { id: uid(), name: 'Reihe ' + rowNo, rackIds: [] };
            for (let k = 1; k <= RK; k++) {
              const nr = (rowNo - 1) * 10 + k;
              rw.rackIds.push(mkRack(p, 'Gestell ' + String(nr).padStart(2, '0')).id);
            }
            ai.rows.push(rw);
          }
          p.aisles.push(ai);
        }
        ensureRooms(p);
        S = p;
        UI.room = p.rooms[0].id;
        startDone();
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
