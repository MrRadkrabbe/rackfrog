/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – transfer.js
 * Copying racks and furniture (Ctrl+C / Ctrl+V), also into another project: the clipboard stays when
 * a project is switched, and "In anderes Projekt kopieren …" opens the target project and pastes there.
 * Copies keep their patch targets; missing rooms and circuits are created, clashing names renamed.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */

/** Gives an item (and the cards of a frame) new ids. */
function renewIds(it) {
  it.id = uid();
  if (it.frame && Array.isArray(it.cards)) it.cards = it.cards.map((x) => (x ? { ...x, id: uid() } : null));
  return it;
}
/** Copy of an item for another project: keeps targets and port states, only planned moves are cleared. */
function cloneItemKeep(it) {
  const c = normItem({
    ...clone(it),
    moveTo: '',
    moveU: null,
    status: it.status === 'umzug' ? 'geplant' : it.status,
  });
  return renewIds(c);
}
/**
 * Supplies of a pasted device: circuits are found by name in the target rack (or its furniture);
 * for devices with several supplies missing circuits are created with the source's name and limit.
 */
function mapSupplies(it, ps, r) {
  if (!ps || !ps.length) return;
  const find = (n) =>
    circuitsOf(r).find((c) => c.name.trim().toLowerCase() === String(n).trim().toLowerCase());
  it.psus = ps.map((p, i) => {
    let c = find(p.name);
    if (!c && ps.length > 1) {
      const list = materializeCircuits(r);
      c = find(p.name);
      if (!c) {
        c = {
          id: 'c_' + uid(),
          name: p.name,
          maxW: p.maxW ?? (S.settings.defaultMaxW || 3000),
          src: p.src || '',
        };
        list.push(c);
      }
    }
    const cs = circuitsOf(r);
    return { c: (c || cs[i % cs.length]).id };
  });
}
/** Ctrl+C with a rack or a piece of furniture selected. */
function copyStruct(silent) {
  const s = UI.sel;
  if (!s) return false;
  if (s.t === 'rack' && S.racks[s.id]) {
    const r = S.racks[s.id];
    if (isPlace(r)) {
      if (!silent) toast('Einbauplätze werden mit ihrem Möbel kopiert – wähle das Möbel aus', 'err');
      return false;
    }
    const room = rackRoom(r);
    CLIP = {
      kind: 'rack',
      pid: CUR_PID,
      room: { name: room?.name || trf('Geräteraum'), kind: 'rack' },
      rack: clone(r),
    };
    if (!silent) toast(`${r.name} kopiert`, 'ok');
    return true;
  }
  if (s.t === 'aisle') {
    const a = S.aisles.find((x) => x.id === s.id);
    if (!a || !isFurn(a)) return false;
    const room = aisleRoom(a);
    CLIP = {
      kind: 'furn',
      pid: CUR_PID,
      room: { name: room?.name || 'Funktionsraum', kind: 'func' },
      aisle: clone(a),
      places: a.rows[0].rackIds
        .map((id) => S.racks[id])
        .filter(Boolean)
        .map(clone),
    };
    if (!silent) toast(`${a.name} (${a.short}) kopiert`, 'ok');
    return true;
  }
  return false;
}
/** Room of the given kind for a paste: the room shown, one with the source's name, the first one, or a new one. */
function pasteRoom(kind, name) {
  const cur = curRoom();
  if (cur && cur.kind === kind) return cur;
  let room =
    S.rooms.find(
      (x) => x.kind === kind && x.name.trim().toLowerCase() === String(name).trim().toLowerCase(),
    ) || S.rooms.find((x) => x.kind === kind);
  if (!room) {
    room = { id: 'room_' + uid(), name: name || trf(kind === 'func' ? 'Funktionsraum' : 'Geräteraum'), kind };
    S.rooms.push(room);
    toast(`Raum „${room.name}“ angelegt`);
  }
  return room;
}
/** Name that is not used yet among the given names ("Name (2)", "Name (3)" …). */
function freeName(base, used) {
  if (!used.has(base.toLowerCase())) return base;
  let i = 2;
  while (used.has(`${base} (${i})`.toLowerCase())) i++;
  return `${base} (${i})`;
}
/** Ctrl+V of a copied rack or piece of furniture. */
function pasteStruct() {
  commit();
  const same = CLIP.pid === CUR_PID;
  if (CLIP.kind === 'rack') {
    const room = pasteRoom('rack', CLIP.room.name);
    const n = clone(CLIP.rack);
    n.id = uid();
    n.items.forEach(renewIds);
    const used = new Set(rackRoomRacks().map((r) => r.name.toLowerCase()));
    if (same) n.name = freeName(n.name + ' (Kopie)', used);
    else if (used.has(n.name.toLowerCase()))
      n.name = /^(?:Gestell|Rack) \d+$/i.test(n.name) ? nextRackName() : freeName(n.name, used);
    S.racks[n.id] = n;
    // after the selected rack of that room, else at the end of its last aisle (or a new aisle)
    const selR = UI.sel?.t === 'rack' ? S.racks[UI.sel.id] : null;
    const loc = selR && !isPlace(selR) && rackRoom(selR) === room ? rackLoc(selR.id) : null;
    if (loc) loc.row.rackIds.splice(loc.idx + 1, 0, n.id);
    else {
      let a = S.aisles.filter((x) => x.room === room.id && !isFurn(x)).at(-1);
      if (!a) {
        a = {
          id: uid(),
          name: trf('Warmgang {}', 1),
          type: 'warm',
          room: room.id,
          rows: [{ id: uid(), name: trf('Reihe {}', 1), rackIds: [] }],
        };
        S.aisles.push(a);
        if (S.floor && Array.isArray(S.floor.order)) S.floor.order.push(a.id);
      }
      a.rows.at(-1).rackIds.push(n.id);
    }
    UI.room = room.id;
    UI.sel = { t: 'rack', id: n.id };
    UI.msel = [];
    renderAll();
    toast(`${n.name} eingefügt → ${room.name}`, 'ok');
    return;
  }
  // piece of furniture with its mounting places
  const room = pasteRoom('func', CLIP.room.name);
  const a = clone(CLIP.aisle);
  a.id = uid();
  a.room = room.id;
  const old = a.short;
  const usedShort = new Set(S.aisles.filter((x) => x.room === room.id && isFurn(x)).map((x) => x.short));
  if (usedShort.has(a.short)) a.short = nextFurnShort(room.id);
  a.rows = [{ ...a.rows[0], id: uid(), rackIds: [] }];
  for (const p0 of CLIP.places) {
    const p = clone(p0);
    p.id = uid();
    p.items.forEach(renewIds);
    if (old !== a.short && p.name.startsWith(old + '-')) p.name = a.short + p.name.slice(old.length);
    S.racks[p.id] = p;
    a.rows[0].rackIds.push(p.id);
  }
  S.aisles.push(a);
  UI.room = room.id;
  UI.sel = { t: 'aisle', id: a.id };
  UI.msel = [];
  if (UI.view === 'floor') UI.view = 'racks';
  renderAll();
  toast(`${a.name} (${a.short}) eingefügt → ${room.name}`, 'ok');
}
/** Racks of a stored project for the target selection: [{ id, label }]. */
function projectRackOpts(p) {
  const out = [];
  for (const a of p.aisles || []) {
    const room = (p.rooms || []).find((r) => r.id === a.room);
    for (const rw of a.rows || [])
      for (const id of rw.rackIds || []) {
        const r = p.racks?.[id];
        if (r) out.push({ id, label: (room ? room.name + ' · ' : '') + r.name });
      }
  }
  return out;
}
/** "In anderes Projekt kopieren …": copies the selection, opens the chosen project and pastes there. */
function copyToProjectDialog() {
  if (!copySel(true)) {
    toast('Bitte zuerst Geräte, ein Gestell oder ein Möbel auswählen', 'err');
    return;
  }
  const others = [...PIDX.list]
    .filter((e) => e.id !== CUR_PID)
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  if (!others.length) {
    toast('Kein anderes Projekt vorhanden – lege zuerst auf der Startseite eines an', 'err');
    return;
  }
  const what =
    CLIP.kind === 'items'
      ? `${CLIP.items.length} Gerät${CLIP.items.length === 1 ? '' : 'e'}`
      : CLIP.kind === 'rack'
        ? `Gestell „${CLIP.rack.name}“`
        : `Möbel „${CLIP.aisle.name}“ mit ${CLIP.places.length} Einbauplätzen`;
  const projOpts = others.map((e) => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('');
  const body = `<p style="margin-top:0">${esc(what)} kopieren nach:</p>
    ${fld('Projekt', `<select id="ctpProj">${projOpts}</select>`)}
    ${CLIP.kind === 'items' ? fld('Ziel-Gestell', '<select id="ctpRack"></select>') : ''}
    <div class="wctx">${
      CLIP.kind === 'items'
        ? 'Die Geräte kommen an die erste freie Stelle im Ziel-Gestell.'
        : CLIP.kind === 'rack'
          ? 'Das Gestell kommt in den gleichnamigen Gestellraum (sonst den ersten, sonst einen neuen).'
          : 'Das Möbel kommt in den gleichnamigen Funktionsraum (sonst den ersten, sonst einen neuen).'
    } Patch-Ziele bleiben erhalten, gleichnamige Gestelle bzw. Kürzel werden umbenannt. Das Zielprojekt wird danach geöffnet.</div>`;
  const bg = modal('In anderes Projekt kopieren', body, [
    { label: 'Abbrechen' },
    {
      label: 'Kopieren und öffnen',
      primary: true,
      fn: (bg) => {
        const pid = bg.querySelector('#ctpProj').value;
        const rid = bg.querySelector('#ctpRack')?.value;
        if (CLIP.kind === 'items' && !rid) {
          toast('Das Zielprojekt hat noch kein Gestell', 'err');
          return false;
        }
        const keep = CLIP;
        setTimeout(() => {
          openProject(pid);
          CLIP = keep;
          if (CLIP.kind === 'items') {
            const r = S.racks[rid];
            if (!r) return;
            UI.room = rackRoom(r)?.id || UI.room;
            UI.sel = { t: 'rack', id: rid };
            HOVER = null;
          } else UI.sel = null;
          pasteClip();
          persist();
        }, 0);
      },
    },
  ]);
  const fillRacks = () => {
    const sel = bg.querySelector('#ctpRack');
    if (!sel) return;
    const p = readProject(bg.querySelector('#ctpProj').value);
    const opts = p ? projectRackOpts(p) : [];
    sel.innerHTML = opts.length
      ? opts.map((o) => `<option value="${esc(o.id)}">${esc(o.label)}</option>`).join('')
      : '<option value="">– kein Gestell –</option>';
  };
  bg.querySelector('#ctpProj').onchange = fillRacks;
  fillRacks();
}
