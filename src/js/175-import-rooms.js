/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – import-rooms.js
 * Table re-import of functional rooms: mounting places ("AP1-H1 …") are recognised by their header
 * (form and furniture in brackets, since 0.9) or by their name, grouped into furniture and put into a
 * functional room. Anything unclear (form, furniture) becomes an import issue for the assistant.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */

/** Name of a mounting place: short code of the furniture, form letter, number ("AP1-H2"). */
const PLACE_NAME_RE = /^([A-Za-zÄÖÜäöü]+\d+)-([A-Za-z])(\d+)$/;
/** Form keys by the letter used in place names. */
const FORMS_BY_LETTER = () => {
  const m = {};
  for (const [k, f] of Object.entries(PLACE_FORMS)) (m[f.k] = m[f.k] || []).push(k);
  return m;
};
/** Form key from its label (any case), or ''. */
function formFromLabel(l) {
  const t = String(l || '')
    .trim()
    .toLowerCase();
  if (!t) return '';
  return (
    Object.keys(PLACE_FORMS).find(
      (k) => PLACE_FORMS[k].l.toLowerCase() === t || String(tr(PLACE_FORMS[k].l, 'en')).toLowerCase() === t,
    ) || ''
  );
}
/** Room name for an imported functional room: the sheet name, else the part after " - " in the file name. */
function importRoomName(sheet, fname) {
  if (sheet && !/^gestellplanung/i.test(sheet)) return sheet;
  const m = String(fname || '')
    .replace(/\.xlsx?m?$/i, '')
    .match(/\s-\s(.+)$/);
  return m ? m[1].trim() : 'Funktionsraum';
}
/**
 * Turns the mounting places of a parse result into furniture. Returns null when the sheet has none,
 * else { furn: [aisles], placeIds } – the result's aisles keep only the ordinary racks.
 * Issues: "placeform" (form not clear) and "placefurn" (no furniture recognisable).
 */
function furnishImport(res) {
  const isPl = (r) => r._place || PLACE_NAME_RE.test(r.name);
  const places = Object.values(res.racks).filter(isPl);
  if (!places.length) {
    for (const r of Object.values(res.racks)) delete r._place;
    return null;
  }
  const byLetter = FORMS_BY_LETTER();
  const aisleOf = (id) => res.aisles.find((a) => a.rows.some((rw) => rw.rackIds.includes(id)));
  const iss = (kind, rack, title, text, data = {}) =>
    res.issues.push({ id: uid(), kind, rack: rack.id, item: '', title, text, data, status: 'open' });
  const groups = new Map();
  let loose = null;
  for (const r of places) {
    const pm = r.name.match(PLACE_NAME_RE);
    // form: from the header label, else from the letter in the name
    let form = formFromLabel(r._place?.form);
    if (!form) {
      const cand = pm ? byLetter[pm[2].toUpperCase()] || [] : [];
      form = cand[0] || 'container';
      if (cand.length !== 1)
        iss(
          'placeform',
          r,
          `${r.name}: Bauform nicht eindeutig`,
          cand.length
            ? `Der Name passt zu ${cand.map((k) => PLACE_FORMS[k].l).join(' oder ')}. Vorschlag: ${PLACE_FORMS[form].l}.`
            : `Aus Kopfzeile und Name lässt sich keine Bauform ablesen. Vorschlag: ${PLACE_FORMS[form].l}.`,
          { form },
        );
    }
    r.form = form;
    // the height comes from the sheet; a "too low" warning does not apply to mounting places
    res.issues = res.issues.filter((i) => !(i.rack === r.id && i.kind === 'height'));
    const furnName = r._place?.furn || titleCase(aisleOf(r.id)?.name || '');
    delete r._place;
    if (pm) {
      const short = pm[1].toUpperCase();
      if (!groups.has(short))
        groups.set(short, {
          short,
          name: furnName || trf('Arbeitsplatz {}', short.replace(/\D/g, '')),
          ids: [],
        });
      groups.get(short).ids.push(r.id);
    } else {
      if (!loose) loose = { short: '', name: furnName || 'Importierte Einbauplätze', ids: [] };
      loose.ids.push(r.id);
      iss(
        'placefurn',
        r,
        `${r.name}: keinem Möbel zuzuordnen`,
        'Der Name folgt nicht dem Schema „AP1-H1“. Der Einbauplatz liegt vorerst im Möbel „' +
          loose.name +
          '“. Wähle das Möbel, zu dem er gehört – er wird dann nach dessen Schema umbenannt.',
      );
    }
  }
  const used = new Set(groups.keys());
  if (loose) {
    let i = 1;
    while (used.has('AP' + i)) i++;
    loose.short = 'AP' + i;
    groups.set(loose.short, loose);
  }
  const furn = [...groups.values()].map((g) => ({
    id: uid(),
    type: 'furn',
    name: g.name,
    short: g.short,
    rows: [
      {
        id: uid(),
        name: tr('Einbauplätze'),
        rackIds: g.ids, // left to right as in the sheet
      },
    ],
  }));
  const placeIds = new Set(places.map((r) => r.id));
  for (const a of res.aisles)
    for (const rw of a.rows) rw.rackIds = rw.rackIds.filter((id) => !placeIds.has(id));
  res.aisles = res.aisles.filter((a) => (a.rows = a.rows.filter((rw) => rw.rackIds.length)).length);
  if (res.aisles.length)
    res.issues.push({
      id: uid(),
      kind: 'info',
      rack: '',
      item: '',
      title: 'Gestelle und Einbauplätze gemischt',
      text: 'Das Tabellenblatt enthält normale Gestelle und Einbauplätze. Die Gestelle kommen in einen Gestellraum, die Einbauplätze in einen Funktionsraum.',
      data: {},
      status: 'open',
    });
  return { furn, placeIds };
}
/**
 * Puts imported furniture into the functional room with the given name (created if missing). Clashing
 * short codes get the next free one; their places are renamed accordingly.
 */
function addImportedFurniture(furn, roomName) {
  let room = S.rooms.find(
    (r) => r.kind === 'func' && r.name.trim().toLowerCase() === roomName.trim().toLowerCase(),
  );
  if (!room) {
    room = { id: 'room_' + uid(), name: roomName, kind: 'func' };
    S.rooms.push(room);
  }
  for (const a of furn) {
    a.room = room.id;
    const usedS = new Set(S.aisles.filter((x) => x.room === room.id && isFurn(x)).map((x) => x.short));
    if (usedS.has(a.short)) {
      const old = a.short;
      a.short = nextFurnShort(room.id);
      for (const id of a.rows[0].rackIds) {
        const r = S.racks[id];
        if (r && r.name.startsWith(old + '-')) r.name = a.short + r.name.slice(old.length);
      }
    }
    S.aisles.push(a);
  }
  return room;
}
