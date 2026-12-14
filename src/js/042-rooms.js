/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – rooms.js
 * Rooms of a project: rack rooms (aisles → rows → racks, as before) and functional rooms
 * (furniture such as workplaces → mounting places such as desk housings or under-desk containers).
 *
 * Data model: S.rooms = [{ id, name, kind: 'rack' | 'func' }]; every aisle carries a.room.
 * A piece of furniture is stored as an aisle with type 'furn' and exactly one row, so all rack logic
 * (items, power, interfaces, patch targets, Excel blocks) works for mounting places unchanged.
 * Furniture: { id, room, type: 'furn', name, short (e.g. "AP1"), circuits, rows: [{ rackIds }] }.
 * A mounting place is a rack with r.form (key of PLACE_FORMS).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */

/** Mounting place forms: label, letter for the name, default size, whether it has a usable rear side. */
const PLACE_FORMS = {
  hutze_s: { l: 'Tischhutze schräg', k: 'H', h: 4, d: 30, w: 60, rear: false },
  hutze_g: { l: 'Tischhutze gerade', k: 'H', h: 4, d: 30, w: 60, rear: false },
  container: { l: 'Untertisch-Container', k: 'C', h: 12, d: 60, w: 60, rear: true },
  wall: { l: 'Wandgehäuse', k: 'W', h: 9, d: 40, w: 60, rear: false },
  stand: { l: 'Stand-Rack', k: 'R', h: 20, d: 60, w: 60, rear: true },
};
/** Kinds of rooms. */
const ROOM_KINDS = { rack: 'Gestellraum', func: 'Funktionsraum' };

/** Makes sure a project has rooms and every aisle belongs to one (old projects get one rack room). */
function ensureRooms(p) {
  if (!Array.isArray(p.rooms) || !p.rooms.length)
    p.rooms = [{ id: 'room_' + uid(), name: trf('Geräteraum'), kind: 'rack' }];
  const first = p.rooms.find((r) => r.kind === 'rack') || p.rooms[0];
  for (const a of p.aisles || []) if (!a.room || !p.rooms.some((r) => r.id === a.room)) a.room = first.id;
}
/** Room by id. */
const roomById = (id) => (S.rooms || []).find((r) => r.id === id) || null;
/** Room of an aisle / piece of furniture. */
const aisleRoom = (a) => roomById(a && a.room);
/** True if the aisle is a piece of furniture of a functional room. */
const isFurn = (a) => !!a && a.type === 'furn';
/** Aisle (or furniture) containing a rack. */
const rackAisle = (r) =>
  r ? S.aisles.find((a) => a.rows.some((rw) => rw.rackIds.includes(r.id))) || null : null;
/** Room containing a rack. */
const rackRoom = (r) => aisleRoom(rackAisle(r));
/** True if a rack is a mounting place in a functional room. */
const isPlace = (r) => !!r && !!r.form && isFurn(rackAisle(r));
/** The room shown at the moment, or null for "all rooms". */
function curRoom() {
  if (UI.room === 'all') return null;
  return roomById(UI.room) || (S.rooms && S.rooms[0]) || null;
}
/** Aisles / furniture of the room shown (all aisles for "all rooms"). */
function viewAisles() {
  const r = curRoom();
  return r ? S.aisles.filter((a) => a.room === r.id) : S.aisles;
}
/** Racks / mounting places of a room. */
const roomRacks = (roomId) =>
  S.aisles
    .filter((a) => a.room === roomId)
    .flatMap((a) => a.rows.flatMap((rw) => rw.rackIds.map((id) => S.racks[id]).filter(Boolean)));
/** Racks of all rack rooms (G-numbers like "G03" are resolved only among these). */
const rackRoomRacks = () =>
  S.aisles
    .filter((a) => !isFurn(a) && aisleRoom(a)?.kind !== 'func')
    .flatMap((a) => a.rows.flatMap((rw) => rw.rackIds.map((id) => S.racks[id]).filter(Boolean)));
/** Short label of a mounting place form. */
const formLabel = (f) => PLACE_FORMS[f]?.l || 'Gestell';
/** True if a rack has a usable rear side (desk housings and wall cabinets have none). */
const hasRear = (r) => !r.form || !!PLACE_FORMS[r.form]?.rear;

/** Devices mounted at the rear only (not full depth) – hidden when a place has no rear side. */
const rearOnly = (r) => r.items.filter((i) => i.side === 'B' && !i.full);
/**
 * After a place was switched to a form without rear side: offers to move rear devices to the front
 * (same height if free, else the first free space). Returns the number of devices that did not fit.
 */
function offerRearToFront(r) {
  const rear = rearOnly(r);
  if (!rear.length || hasRear(r)) return 0;
  const n = rear.length;
  if (
    !confirm(
      `${n === 1 ? '1 Gerät ist' : n + ' Geräte sind'} in ${r.name} hinten montiert, die Bauform „${PLACE_FORMS[r.form].l}“ hat aber keine Rückseite.\n\nNach vorne verschieben, wo Platz ist?`,
    )
  )
    return n;
  let left = 0;
  for (const it of rear) {
    const same = { ...it, side: 'F' };
    if (fits(r, same, it.id)) {
      it.side = 'F';
      continue;
    }
    const pos = firstFree({ ...r, items: r.items.filter((o) => o !== it) }, it, 'F');
    if (pos) Object.assign(it, { u: pos.u, side: 'F', half: pos.half });
    else left++;
  }
  toast(
    left
      ? `${n - left} von ${n} nach vorne verschoben – ${left} passen nicht (siehe Prüfung)`
      : `${n} nach vorne verschoben`,
    left ? 'err' : 'ok',
  );
  return left;
}
/** Adds a room and shows it. */
function addRoom(kind, name) {
  commit();
  const n = S.rooms.filter((r) => r.kind === kind).length + 1;
  const room = {
    id: 'room_' + uid(),
    name: name || (kind === 'func' ? trf('Funktionsraum {}', n) : trf('Gestellraum {}', n)),
    kind,
  };
  S.rooms.push(room);
  UI.room = room.id;
  UI.sel = null;
  if (UI.view === 'floor' && kind === 'func') UI.view = 'racks';
  renderAll();
  return room;
}
/** Next free workplace number in a room ("AP1", "AP2", …). */
function nextFurnShort(roomId) {
  const used = new Set(S.aisles.filter((a) => a.room === roomId && isFurn(a)).map((a) => a.short));
  let i = 1;
  while (used.has('AP' + i)) i++;
  return 'AP' + i;
}
/** Suggested name of a new mounting place: "AP1-H2". */
function nextPlaceName(a, form) {
  const k = PLACE_FORMS[form]?.k || 'P';
  const names = new Set(a.rows[0].rackIds.map((id) => S.racks[id]?.name));
  let i = 1;
  while (names.has(`${a.short}-${k}${i}`)) i++;
  return `${a.short}-${k}${i}`;
}
/** Creates a mounting place in a piece of furniture. */
function addPlace(a, form, opts = {}) {
  const F = PLACE_FORMS[form] || PLACE_FORMS.container;
  const r = mkRack(S, opts.name || nextPlaceName(a, form));
  Object.assign(r, {
    form,
    height: opts.height || F.h,
    depth: opts.depth || F.d,
    width: opts.width || F.w,
    func: opts.func || '',
  });
  a.rows[0].rackIds.push(r.id);
  return r;
}
/** Creates a piece of furniture in a functional room, optionally from a furniture template. */
function addFurniture(roomId, tpl) {
  commit();
  const short = nextFurnShort(roomId);
  const a = {
    id: uid(),
    room: roomId,
    type: 'furn',
    name: tpl ? tr(tpl.name).replace(/\s*\([^)]*\)\s*$/, '') : trf('Arbeitsplatz {}', short.slice(2)),
    short,
    circuits:
      tpl && tpl.circuits
        ? clone(tpl.circuits).map((c) => ({ ...c, id: c.id === 'A' ? 'A' : 'c_' + uid() }))
        : undefined,
    rows: [{ id: uid(), name: tr('Einbauplätze'), rackIds: [] }],
  };
  if (!a.circuits) delete a.circuits;
  S.aisles.push(a);
  for (const p of (tpl && tpl.places) || []) addPlace(a, p.form, p);
  UI.sel = { t: 'aisle', id: a.id };
  renderAll();
  toast(`${a.name} (${a.short}) angelegt`, 'ok');
  return a;
}

/* ---------- Furniture templates (all projects, stored in the library) ---------- */
/** Built-in furniture templates. */
const FURN_TPL_DEF = [
  {
    id: 'ft_regie',
    name: 'Regietisch (3 Hutzen, 2 Container)',
    places: [
      { form: 'hutze_s' },
      { form: 'hutze_s' },
      { form: 'hutze_s' },
      { form: 'container' },
      { form: 'container' },
    ],
  },
  {
    id: 'ft_ap',
    name: 'Arbeitsplatz (1 Hutze, 1 Container)',
    places: [{ form: 'hutze_s' }, { form: 'container' }],
  },
  { id: 'ft_wall', name: 'Wandgehäuse', places: [{ form: 'wall' }] },
  { id: 'ft_stand', name: 'Stand-Rack', places: [{ form: 'stand' }] },
];
/** All furniture templates: own ones first, then the built-in ones. */
const furnTemplates = () => [...((typeof LIB !== 'undefined' && LIB.furnTpl) || []), ...FURN_TPL_DEF];
/** Saves a piece of furniture (its mounting places and circuits, without devices) as a template. */
function saveFurnTemplate(a) {
  const t = {
    id: 'ft_' + uid(),
    name: a.name,
    circuits: a.circuits ? clone(a.circuits) : undefined,
    places: a.rows[0].rackIds
      .map((id) => S.racks[id])
      .filter(Boolean)
      .map((r) => ({
        form: r.form || 'container',
        height: r.height,
        depth: r.depth,
        width: r.width,
        func: r.func || '',
      })),
  };
  if (!t.circuits) delete t.circuits;
  LIB.furnTpl = [...(LIB.furnTpl || []), t];
  saveLib();
  toast(`Möbel-Vorlage „${t.name}“ gespeichert`, 'ok');
}
/** Dialog: new furniture from a template (or empty). */
function furnDialog(roomId) {
  const list = furnTemplates();
  const bg = modal(
    'Möbel hinzufügen',
    `<div class="wctx" style="margin-bottom:10px">Ein Möbel (z. B. ein Arbeitsplatz) fasst Einbauplätze wie Tischhutzen und Untertisch-Container zusammen. Die Einbauplätze heißen nach Arbeitsplatz und Bauform, z. B. AP1-H1.</div>
    <div class="ftlist"><button type="button" class="ftpick" data-ft=""><b>Leeres Möbel</b><span>Einbauplätze danach im Inspector hinzufügen</span></button>${list
      .map(
        (t) =>
          `<div class="ftrow"><button type="button" class="ftpick" data-ft="${esc(t.id)}"><b>${esc(t.name)}</b><span>${esc(
            t.places.map((p) => formLabel(p.form)).join(' · '),
          )}</span></button>${String(t.id).startsWith('ft_') && !FURN_TPL_DEF.some((d) => d.id === t.id) ? `<button type="button" class="minibtn" data-ftdel="${esc(t.id)}" title="Vorlage löschen">${ic('trash', 'i', 'width:13px;height:13px')}</button>` : ''}</div>`,
      )
      .join('')}</div>`,
    [{ label: 'Abbrechen' }],
  );
  bg.addEventListener('click', (e) => {
    const d = e.target.closest('[data-ftdel]');
    if (d) {
      const t = (LIB.furnTpl || []).find((x) => x.id === d.dataset.ftdel);
      if (t && confirm(`Möbel-Vorlage „${t.name}“ löschen?`)) {
        LIB.furnTpl = LIB.furnTpl.filter((x) => x !== t);
        saveLib();
        d.closest('.ftrow').remove();
      }
      return;
    }
    const b = e.target.closest('[data-ft]');
    if (!b) return;
    closeModal();
    addFurniture(roomId, list.find((t) => t.id === b.dataset.ft) || null);
  });
}

/* ---------- Room selector and room management ---------- */
/** Label of the room selector in the header. */
function roomLabel() {
  const r = curRoom();
  return r ? r.name : 'Alle Räume';
}
/** Opens the room menu below the room selector. */
function roomMenu(anchor) {
  const r = anchor.getBoundingClientRect();
  const items = [
    ...S.rooms.map((room) => [
      room.kind === 'func' ? 'dt_audio' : 'rack',
      `${esc(room.name)} <span class="ctxdim">${ROOM_KINDS[room.kind]}</span>${curRoom()?.id === room.id ? '  ✓' : ''}`,
      () => setRoom(room.id),
    ]),
    ['aisle', `Alle Räume${!curRoom() ? '  ✓' : ''}`, () => setRoom('all')],
    '-',
    ['plus', 'Funktionsraum hinzufügen', () => addRoom('func')],
    ['plus', 'Gestellraum hinzufügen', () => addRoom('rack')],
    ['edit', 'Räume verwalten …', roomsDialog],
  ];
  ctxMenu(r.left, r.bottom + 6, items, 280, 'roommenu');
}
/** Shows a room (or 'all'). */
function setRoom(id) {
  UI.room = id;
  UI.sel = null;
  UI.circHl = null;
  if (UI.view === 'floor' && curRoom()?.kind === 'func') UI.view = 'racks';
  renderAll();
  persist();
}
/** Dialog to rename, retype, order and delete rooms. */
function roomsDialog() {
  const draw = () =>
    S.rooms
      .map((room, i) => {
        const n = roomRacks(room.id).length;
        return `<div class="roomrow" data-ri="${i}"><input data-rf="name" value="${esc(room.name)}"><span class="wctx" style="margin:0">${ROOM_KINDS[room.kind]} · ${n} ${room.kind === 'func' ? 'Einbauplätze' : 'Gestelle'}</span><button type="button" class="minibtn" data-rmv="-1" ${i ? '' : 'disabled'} title="nach oben">▲</button><button type="button" class="minibtn" data-rmv="1" ${i < S.rooms.length - 1 ? '' : 'disabled'} title="nach unten">▼</button><button type="button" class="minibtn" data-rdel ${S.rooms.length > 1 ? '' : 'disabled'} title="Raum löschen">${ic('trash', 'i', 'width:13px;height:13px')}</button></div>`;
      })
      .join('');
  const bg = modal(
    'Räume verwalten',
    `<div class="wctx" style="margin-bottom:10px">Gestellräume haben Gänge und Reihen, Funktionsräume Möbel mit Einbauplätzen. Der Raumname ist auch das Ziel externer Patchfeld-Verbindungen (z. B. „Regie 2 · AP1-H1“).</div><div id="roomRows">${draw()}</div>`,
    [{ label: 'Fertig', primary: true }],
  );
  commit();
  bg.addEventListener('input', (e) => {
    const row = e.target.closest('[data-ri]');
    if (!row || !e.target.dataset.rf) return;
    const room = S.rooms[+row.dataset.ri];
    const old = room.name;
    room.name = e.target.value;
    renameRoomTargets(old, room.name);
    renderAll();
  });
  bg.addEventListener('click', (e) => {
    const row = e.target.closest('[data-ri]');
    if (!row) return;
    const i = +row.dataset.ri;
    const mv = e.target.closest('[data-rmv]');
    if (mv) {
      const j = i + +mv.dataset.rmv;
      [S.rooms[i], S.rooms[j]] = [S.rooms[j], S.rooms[i]];
    } else if (e.target.closest('[data-rdel]')) {
      const room = S.rooms[i];
      const n = roomRacks(room.id).length;
      if (
        !confirm(
          `Raum „${room.name}“ ${n ? `mit ${n} ${room.kind === 'func' ? 'Einbauplätzen' : 'Gestellen'} und allen Geräten ` : ''}löschen?`,
        )
      )
        return;
      for (const a of S.aisles.filter((x) => x.room === room.id))
        for (const rw of a.rows) for (const id of rw.rackIds) delete S.racks[id];
      S.aisles = S.aisles.filter((x) => x.room !== room.id);
      S.rooms.splice(i, 1);
      if (UI.room === room.id) UI.room = S.rooms[0].id;
    } else return;
    bg.querySelector('#roomRows').innerHTML = draw();
    renderAll();
  });
}
/** Keeps external patch targets pointing at a room when the room is renamed. */
function renameRoomTargets(oldName, newName) {
  if (!oldName || oldName === newName) return;
  for (const r of rackList())
    for (const it of r.items)
      for (const sg of it.segs || [])
        if (
          sg &&
          sg.ext &&
          String(sg.room || '')
            .trim()
            .toLowerCase() === oldName.trim().toLowerCase()
        ) {
          sg.room = newName;
          sg.target = composeExt(sg);
        }
}
/** Keeps patch targets "Raum · Platz" pointing at a mounting place when the place is renamed. */
function renamePlaceTargets(r, oldName, newName) {
  const room = rackRoom(r);
  if (!room || !oldName || oldName === newName) return;
  const rn = room.name.trim().toLowerCase(),
    on = oldName.trim().toLowerCase();
  for (const x of rackList())
    for (const it of x.items)
      for (const sg of it.segs || [])
        if (
          sg &&
          sg.ext &&
          String(sg.room || '')
            .trim()
            .toLowerCase() === rn &&
          String(sg.xr || '')
            .trim()
            .toLowerCase() === on
        ) {
          sg.xr = newName;
          sg.target = composeExt(sg);
        }
}
