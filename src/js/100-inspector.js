/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – inspector.js
 * Inspector (right side): forms for project settings, aisles, racks, items; applying edits.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Form field wrapper with label. */
function fld(label, html) {
  return `<div class="fld"><label>${label}</label>${html}</div>`;
}
/** Input element bound to a property. */
function inp(k, v, type = 'text', extra = '') {
  return `<input data-k="${k}" type="${type}" value="${esc(v ?? '')}" ${extra}>`;
}
/** Select element bound to a property. */
function sel(k, v, opts) {
  return `<select data-k="${k}">${(k === 'status' ? Object.entries(opts) : sortOpts(opts))
    .map(
      ([a, b]) => `<option value="${esc(a)}" ${String(v) === String(a) ? 'selected' : ''}>${esc(b)}</option>`,
    )
    .join('')}</select>`;
}
/** Category options: base categories, own categories and optionally "new category". */
function catOpts(withNew = true) {
  return {
    ...Object.fromEntries(Object.entries(CATS).map(([k, v]) => [k, v.label])),
    ...Object.fromEntries(UCATS.map((c) => ['u:' + c.id, c.name])),
    ...(withNew ? { __newcat: '＋ Neue Kategorie …' } : {}),
  };
}
/** Category value of an item for the dropdown ("u:<id>" for own categories). */
const catVal = (it) => (groupOf(it) ? 'u:' + it.group : it.cat);
/** Sets the category of an item: own category (keeps the base category) or base category. */
function setItemCat(it, v) {
  if (v.startsWith('u:')) {
    it.group = v.slice(2);
    return;
  }
  it.group = '';
  it.cat = v;
  if (ACTIVE.has(v) && !it.devtype) it.devtype = guessType(it);
  if (v === 'patch') {
    if (!it.panel) {
      it.panel = 'generic';
      it.segs = [];
    }
    ensureSlots(it);
  }
  if (['patch', 'cable', 'power', 'blank'].includes(v)) it.airflow = 'none';
  else if (it.airflow === 'none') it.airflow = 'f2b';
}
/** Device type options including "new device type". */
const devtypeOpts = () => ({ ...DEVTYPES, __newdt: '＋ Neuer Gerätetyp …' });
/** Small dialog asking for the name of a new device type; calls back with its id. */
function newDevtypeDialog(done) {
  const bg = modal(
    'Neuer Gerätetyp',
    `${fld('Name', '<input id="dtName" placeholder="z. B. Glasfaser-Konverter">')}<div class="wctx">Eigene Gerätetypen gelten für alle Projekte und lassen sich unter Einstellungen → Kategorien umbenennen oder löschen.</div>`,
    [
      { label: 'Abbrechen' },
      {
        label: 'Anlegen',
        primary: true,
        fn: (bg) => {
          const id = addDevtype(bg.querySelector('#dtName').value);
          if (!id) {
            toast('Bitte einen Namen eingeben', 'err');
            return false;
          }
          done(id);
        },
      },
    ],
  );
  const f = bg.querySelector('#dtName');
  setTimeout(() => f.focus(), 30);
  f.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') bg.querySelector('.modal-f .btn.primary').click();
  });
}
/** Turns an array into select options. */
const arrOpts = (a) => Object.fromEntries(a.map((x) => [x, x]));
/** Toggle switch bound to a property. */
function tog(k, v, label) {
  return `<label class="toggle"><input type="checkbox" data-k="${k}" ${v ? 'checked' : ''}><span class="sw"></span>${label}</label>`;
}

/** Renders the right-hand inspector. */
function renderInspector() {
  const el = $('#inspector');
  syncInspectorSide(!!((UI.msel.length > 1 && selIds().length > 1) || resolveSel()));
  if (UI.msel.length > 1 && selIds().length > 1) {
    el.innerHTML = inspMulti();
    return;
  }
  const s = resolveSel();
  if (!s) {
    el.innerHTML = inspEmpty();
    return;
  }
  if (s.card) el.innerHTML = inspCard(s.rack, s.item, s.card, s.slot);
  else if (s.item) el.innerHTML = inspItem(s.rack, s.item);
  else if (s.rack) el.innerHTML = inspRack(s.rack);
  else if (s.aisle) el.innerHTML = inspAisle(s.aisle);
  else if (s.door) el.innerHTML = inspDoor(s.door);
}
/** Inspector without selection: shortcuts and project settings. */
function inspEmpty() {
  return `<div class="side-h"><h3>Eigenschaften</h3></div><div class="empty">
    ${ic('rack', 'i', 'width:34px;height:34px;opacity:.4')}<br>Wähle ein Gestell, ein Gerät oder einen Gang aus.<br>Vorlagen links per Drag &amp; Drop ins Gestell ziehen.
    <div class="shortcuts"><span class="kbd">Entf</span><span>Gerät löschen</span><span class="kbd">Strg D</span><span>Duplizieren</span>
    <span class="kbd">↑ ↓</span><span>Gerät um 1 HE verschieben</span><span class="kbd">Strg Z / Y</span><span>Rückgängig / Wiederholen</span>
    <span class="kbd">F</span><span>Vorder-/Rückseite</span><span class="kbd">/</span><span>Suche</span><span class="kbd">Rechtsklick</span><span>Kontextmenü</span></div>
    <div style="margin-top:24px;text-align:left">
      <button class="btn" data-opensettings="project" style="width:100%;justify-content:center">${ic('gear')}Einstellungen …</button>
      <div class="wctx" style="margin-top:6px;text-align:center">Projekt, Import-Kürzel und Excel-Export · auch über das Menü ⋮</div>
    </div></div>`;
}
/** Inspector header with icon, title and subtitle. */
function inspHead(icon, t, s, color, right = '') {
  return `<div class="insp-head"><div class="ic" ${color ? `style="color:${color};background:color-mix(in srgb,${color} 15%,transparent)"` : ''}>${ic(icon)}</div><div style="min-width:0;flex:1"><div class="t">${esc(t)}</div><div class="s">${esc(s)}</div></div>${right ? `<div class="ihr">${right}</div>` : ''}</div>`;
}
/** Inspector for an aisle. */
function inspAisle(a) {
  if (isFurn(a)) return inspFurn(a);
  return (
    inspHead('aisle', a.name, a.type === 'warm' ? 'Warmgang' : 'Kaltgang') +
    `<div class="insp" data-scope="aisle">
    ${fld('Name', inp('name', a.name))}
    ${fld('Gangtyp', `<div class="seg full"><button data-set="type" data-val="warm" class="${a.type === 'warm' ? 'on' : ''}">Warmgang</button><button data-set="type" data-val="cold" class="${a.type === 'cold' ? 'on' : ''}">Kaltgang</button></div>`)}
    <h4>Reihen</h4>${a.rows.map((rw) => `<div class="inline" style="margin-bottom:6px"><input data-row="${rw.id}" value="${esc(rw.name)}" style="flex:1;background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:6px 8px"><span class="chip">${rw.rackIds.length}</span><button class="btn ghost icon" data-act="rowAddRack" data-row="${rw.id}" title="Gestell zu dieser Reihe hinzufügen">${ic('plus')}</button><button class="btn ghost icon" data-act="sortRow" data-row="${rw.id}" title="Nach Gestellnummer sortieren">${ic('down')}</button>${a.rows.length > 1 && !rw.rackIds.length ? `<button class="btn ghost icon" data-act="delRow" data-row="${rw.id}">${ic('x')}</button>` : ''}</div>`).join('')}
    <div class="actions"><button class="btn" data-act="addRow">${ic('plus')}Reihe</button></div>
    <h4>Gang</h4><div class="actions">
    <button class="btn ghost" data-act="aisleUp">${ic('up')}Nach oben</button><button class="btn ghost" data-act="aisleDown">${ic('down')}Nach unten</button>
    <button class="btn danger" data-act="delAisle">${ic('trash')}Gang löschen</button></div></div>`
  );
}
/** Inspector for a piece of furniture (functional room). */
function inspFurn(a) {
  const places = a.rows[0].rackIds.map((id) => S.racks[id]).filter(Boolean);
  const cst = furnCircuitStats(a);
  return (
    inspHead('aisle', a.name, `${a.short} · ${aisleRoom(a)?.name || ''}`) +
    `<div class="insp" data-scope="aisle">
    ${fld('Name', inp('name', a.name))}
    ${fld('Kürzel (Arbeitsplatz)', `<input data-furnshort="1" value="${esc(a.short || '')}" placeholder="AP1">`)}
    <div class="minihint">Ändern benennt die Einbauplätze mit um (AP1-H1 → AP2-H1).</div>
    ${circuitEditor(null, furnCircuits(a))}
    ${cst.length > 1 ? cst.map((x, i) => `<div class="statline"><span><i class="cdot" style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:${CIRC_COLORS[i % CIRC_COLORS.length]}"></i>Kreis ${esc(x.c.name)}</span><b>${fmtW(x.normal)} · bei Ausfall ${fmtW(x.worst)}</b></div>`).join('') : ''}
    <h4>Einbauplätze</h4>
    ${places.map((r) => `<div class="statline" style="cursor:pointer" data-pickrack="${r.id}"><span>${esc(r.name)} · ${esc(formLabel(r.form))}</span><b>${r.height} HE · ${rackStats(r).used} belegt</b></div>`).join('') || '<div class="wctx">Noch keine Einbauplätze.</div>'}
    <div class="inline" style="margin:8px 0 12px"><select id="placeForm" style="flex:1;background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:6px">${Object.entries(
      PLACE_FORMS,
    )
      .map(([k, f]) => `<option value="${k}">${esc(f.l)} (${f.h} HE)</option>`)
      .join('')}</select><button class="btn" data-act="furnAddPlace">${ic('plus')}Einbauplatz</button></div>
    <h4>Möbel</h4><div class="actions">
    <button class="btn" data-act="furnSaveTpl">${ic('star')}Als Möbel-Vorlage speichern</button>
    <button class="btn ghost" data-act="furnCopy">${ic('copy')}Kopieren</button><button class="btn ghost" data-act="furnToProj">${ic('filedl')}In anderes Projekt …</button>
    <button class="btn ghost" data-act="aisleUp">${ic('up')}Nach oben</button><button class="btn ghost" data-act="aisleDown">${ic('down')}Nach unten</button>
    <button class="btn danger" data-act="delAisle">${ic('trash')}Möbel löschen</button></div></div>`
  );
}
/** Inspector for a rack. */
function inspRack(r) {
  const st = rackStats(r);
  const loc = rackLoc(r.id);
  const aOpts = {};
  const place = isPlace(r);
  // a mounting place moves between furniture of functional rooms, a rack between rows of rack rooms
  S.aisles
    .filter((a) => isFurn(a) === place)
    .forEach((a) =>
      a.rows.forEach(
        (rw) => (aOpts[rw.id] = place ? aisleRoom(a)?.name + ' · ' + a.name : a.name + ' · ' + rw.name),
      ),
    );
  const CL = connections().filter((c) => c.a === r.id);
  return (
    inspHead('rack', r.name, loc ? loc.aisle.name + ' · ' + loc.row.name : '') +
    `<div class="insp" data-scope="rack">
    ${fld('Name', inp('name', r.name))}
    ${place ? fld('Bauform', sel('form', r.form, Object.fromEntries(Object.entries(PLACE_FORMS).map(([k, f]) => [k, f.l])))) : ''}
    ${fld('Funktion / Beschreibung', inp('func', r.func, 'text', 'placeholder="z. B. MoIP Video"'))}
    <div class="grid3">${fld('Breite (cm)', inp('width', r.width, 'number', 'min="40" step="10" list="dlW"'))}${fld('Tiefe (cm)', inp('depth', r.depth, 'number', 'min="40" step="10" list="dlD"'))}${fld('Höhe (HE)', `<input data-hgt="1" type="number" value="${r.height}" min="1" max="60">`)}</div>
    <datalist id="dlW"><option value="60"><option value="80"><option value="100"></datalist><datalist id="dlD"><option value="100"><option value="120"></datalist>
    ${fld('Höhe ändern', `<div class="seg full"><button data-hm="bottom" class="${UI.heightMode === 'bottom' ? 'on' : ''}">HE unten anfügen/entfernen</button><button data-hm="top" class="${UI.heightMode === 'top' ? 'on' : ''}">oben</button></div>`)}
    ${fld('Grenzwert Klima/Elektro (W)', inp('maxW', r.maxW, 'number', 'min="0" step="100"'))}
    ${
      place
        ? `<h4>Stromkreise</h4><div class="statline" style="cursor:pointer" data-pickaisle="${rackAisle(r).id}"><span>vom Möbel ${esc(rackAisle(r).name)}</span><b>${circuitsOf(
            r,
          )
            .map((c) => esc(c.name))
            .join(', ')}</b></div>`
        : circuitEditor(r)
    }
    ${fld(
      'Position',
      `<div class="inline"><select data-move="row" style="flex:1;background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:7px">${Object.entries(
        aOpts,
      )
        .map(
          ([k, v]) => `<option value="${k}" ${loc && loc.row.id === k ? 'selected' : ''}>${esc(v)}</option>`,
        )
        .join('')}</select>
      <button class="btn icon" data-act="rackLeft" title="nach links">${ic('left')}</button><button class="btn icon" data-act="rackRight" title="nach rechts">${ic('right')}</button></div>`,
    )}
    ${fld('Notiz', `<textarea data-k="note">${esc(r.note)}</textarea>`)}
    <h4>Auslastung</h4>
    <div class="statline"><span>Höheneinheiten</span><b>${st.used} / ${r.height} HE (${st.free} frei)</b></div>
    <div class="statline"><span>Elektro</span><b>${fmtW(st.e)}</b></div>
    <div class="statline"><span>Klima</span><b>${fmtW(st.k)}</b></div>
    ${Object.entries(st.ports)
      .map(([c, n]) => `<div class="statline"><span>${esc(c)}</span><b>${n} Ports</b></div>`)
      .join('')}
    <div class="statline"><span>SM-Fasern</span><b>${st.fib}</b></div>
    <h4>Verbindungen</h4>${
      CL.length
        ? CL.map((c) => {
            const [t, col, icn] = STATE_TXT[c.state];
            return `<div class="statline click" style="cursor:pointer" data-conn="${esc(c.a + '|' + (c.b || '') + '|' + c.target)}" title="${esc(t)}"><span style="color:${col}">${ic(icn, 'i', 'width:12px;height:12px;vertical-align:-2px')} ${esc(c.target)}</span><b>${esc(countsTxt(c.counts))}</b></div>`;
          }).join('')
        : '<div class="wctx">Keine Ziele eingetragen.</div>'
    }
    ${todoBlock(r.id, null)}
    <h4>Aktionen</h4><div class="actions">
      <button class="btn" data-act="cabling">${ic('cable')}Patchen …${rackCables(r).length ? ` <span class="wctx">${rackCables(r).length} Kabel</span>` : ''}</button>
      <button class="btn" data-act="printRack">${ic('print')}Gestellblatt (PDF)</button>
      <button class="btn" data-act="dupRack">${ic('copy')}Duplizieren</button>
      <button class="btn" data-act="fillBlank">${ic('fill')}Lücken mit Blindplatten füllen</button>
      <button class="btn danger" data-act="delRack">${ic('trash')}Gestell löschen</button></div></div>`
  );
}
/** Segment editor for patch panels. */
function patchEditor(it) {
  const p = it.panel;
  let h =
    `<div class="actions" style="margin:0 0 10px"><button class="btn" data-act="patchView">${ic('patch')}Detailansicht (Doppelklick)</button></div>` +
    fld(
      'Bauart',
      `<div class="seg full">${Object.keys(PANELS)
        .map(
          (k) =>
            `<button data-panel="${k}" class="${p === k ? 'on' : ''}" title="${esc(PANELS[k])}">${esc(panelName(k))}</button>`,
        )
        .join('')}</div>`,
    ) +
    `<div class="wctx" style="margin:-4px 0 10px">${PANEL_INFO[p] || ''}</div>`;
  const segs = it.segs || [];
  if (p === 'block') {
    h += `<div class="slots">${segs.map((s, i) => `<div class="slot"><span>B${i + 1}</span><select data-seg="${i}" data-sf="conn"><option value="" ${!s.conn ? 'selected' : ''}>leer</option><option value="LCDU" ${s.conn === 'LCDU' ? 'selected' : ''}>LCDU</option><option value="CAT" ${s.conn === 'CAT' ? 'selected' : ''}>CAT</option></select>${tgtField(s, i, !!s.conn)}<span class="${tgtState(s.target)}" title="${esc(tgtTitle(s))}">${s.conn && s.target ? ic(tgtIcon(s), 'i', 'width:13px;height:13px') : ''}</span></div>`).join('')}</div>
      <div class="inline" style="margin-bottom:10px"><select id="fillConn" style="background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:5px"><option value="LCDU">LCDU</option><option value="CAT">CAT</option></select><input id="fillTarget" placeholder="Ziel" list="dlRacks" style="flex:1;min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:5px 6px"><input id="fillN" type="number" value="1" min="1" max="8" style="width:46px;background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:5px"><button class="btn" data-act="fillBlocks" title="Nächste freie Blöcke belegen">Belegen</button></div>`;
  } else if (p === 'breakout') {
    h += `<div class="slots">${segs.map((s, i) => `<div class="slot brk"><span>K${i + 1}</span><input type="checkbox" data-seg="${i}" data-sf="used" ${s.conn ? 'checked' : ''} title="Kassette bestückt">${tgtField(s, i, !!s.conn)}</div>`).join('')}</div>`;
  } else {
    h += `<div class="slots">${segs
      .map(
        (s, i) =>
          `<div class="slot dw"><select data-seg="${i}" data-sf="conn">${Object.entries(CONN)
            .map(([k, v]) => `<option value="${k}" ${s.conn === k ? 'selected' : ''}>${k}</option>`)
            .join(
              '',
            )}</select><input type="number" data-seg="${i}" data-sf="n" value="${s.n}" min="0" max="96">${tgtField(s, i, true)}<button class="minibtn" data-act="delSeg" data-i="${i}">${ic('x', 'i', 'width:13px;height:13px')}</button></div>`,
      )
      .join('')}</div>
      <div class="actions" style="margin:0 0 10px"><button class="btn" data-act="addSeg">${ic('plus')}Segment (Ziel)</button></div>`;
  }
  const pp = portsOf(it);
  h += `${Object.entries(pp)
    .map(([k, v]) => `<div class="statline"><span>${esc(k)}</span><b>${v}</b></div>`)
    .join('')}<div class="statline"><span>SM-Fasern</span><b>${fibersOf(it)}</b></div>
    <div class="statline"><span>Excel-Text</span><b style="font-weight:400">${esc(patchDesc(it))}</b></div>`;
  h += fld('Medium', sel('media', it.media, arrOpts(MEDIA)));
  return h;
}
/** Consistency state of one patch target. */
const tgtState = (t) => (!t ? '' : resolveRack(t) ? 'ok' : looksRack(t) ? 'warn' : 'ext');
/** Icon of a patch target: link (rack in the plan), house (equipment room, not in the plan yet), arrow out (external). */
const tgtIcon = (s) => (s.ext ? 'extern' : resolveRack(s.target) ? 'link' : 'home');
/** Tooltip of a patch target state. */
const tgtTitle = (s) =>
  !s.target
    ? ''
    : s.ext
      ? 'Externer Bereich: ' + s.target
      : resolveRack(s.target)
        ? 'Gestell im Plan'
        : 'Gestell im Geräteraum – noch nicht im Plan';
/** Target input of a patch segment with the internal/external switch. */
function tgtField(s, i, on) {
  normSegTarget(s);
  const sw = `<button type="button" class="tgx ${s.ext ? 'ext' : ''}" data-seg="${i}" data-sf="ext" ${on ? '' : 'disabled'} title="${s.ext ? 'Extern (anderer Raum) – klicken für intern' : 'Intern (dieser Geräteraum) – klicken für extern'}">${ic(s.ext ? 'extern' : 'home')}</button>`;
  return s.ext
    ? `<div class="tgt">${sw}<input class="room" data-seg="${i}" data-sf="room" value="${esc(s.room || '')}" placeholder="Raum *" list="dlRooms" ${on ? '' : 'disabled'}><input class="xr" data-seg="${i}" data-sf="xr" value="${esc(s.xr || '')}" placeholder="Gestell" ${on ? '' : 'disabled'}></div>`
    : `<div class="tgt">${sw}<input data-seg="${i}" data-sf="target" value="${esc(s.target)}" placeholder="Gestell (z. B. G03)" list="dlRacks" ${on ? '' : 'disabled'}></div>`;
}
/** Inspector for a device or patch panel. */
function inspItem(r, it) {
  const c = it.color || CATS[it.cat].color;
  const kl = klimaOf(it);
  const venOpts = { '': '—', ...Object.fromEntries(VEN.map((v) => [v.name, v.name])) };
  if (it.vendor && !venOpts[it.vendor]) venOpts[it.vendor] = it.vendor;
  venOpts.__new = '＋ Hersteller verwalten …';
  return (
    inspHead(
      devIcon(it),
      it.name,
      `${r.name} · HE ${it.u}${it.h > 1 ? '–' + (it.u + it.h - 1) : ''}`,
      c,
      vendorBadge(it.vendor, true),
    ) +
    `<div class="insp" data-scope="item">
    ${fld('Name', inp('name', it.name))}
    ${fld(it.cat === 'patch' ? 'Bezeichnung / Excel-Text' : 'Gerätetyp / Modell', inp('type', it.type, 'text', it.cat === 'patch' ? 'placeholder="z. B. Anbindung Regie 2"' : 'placeholder="z. B. Switch 48× 10G"'))}
    ${it.cat === 'patch' ? fld('Zweite Zeile im Gerät', `<div class="seg full"><button data-set="subShow" data-val="label" class="${it.subShow === 'label' ? 'on' : ''}" ${it.type ? '' : 'title="Noch keine Bezeichnung – es wird die Bauart angezeigt"'}>Bezeichnung</button><button data-set="subShow" data-val="kind" class="${it.subShow !== 'label' ? 'on' : ''}" title="${esc(patchShort(it))}">Bauart</button></div>`) : ''}
    ${it.cat !== 'blank' ? fld('Icon', `<button type="button" class="btn ghost iconbtn" data-act="pickIcon">${ic(devIcon(it))}<span>${it.icon ? esc(ICON_LABELS[it.icon] || DEVTYPES_DEF[it.icon.replace(/^dt_/, '')] || 'Eigenes Icon') : 'Automatisch'}</span></button>`) : ''}
    ${it.cat !== 'cable' && it.cat !== 'blank' ? `<div class="grid2">${fld('Hersteller', sel('vendor', it.vendor || '', venOpts))}${ACTIVE.has(it.cat) ? fld('Gerätetyp', sel('devtype', it.devtype || 'other', devtypeOpts())) : '<div></div>'}</div>` : ''}
    <div class="grid2">${fld('Kategorie', sel('catx', catVal(it), catOpts()))}${fld('Status', sel('status', it.status, STATUS))}</div>
    ${
      it.status === 'umzug'
        ? `<div class="wbox" style="margin-top:0">${ic('move', 'i', 'width:14px;height:14px;vertical-align:-2px')} <b>Umzug</b>
      <div class="grid2" style="margin-top:8px">${fld('Zielgestell', inp('moveTo', it.moveTo, 'text', 'list="dlRacks" placeholder="z. B. G33"'))}${fld('Ziel-HE (unten)', inp('moveU', it.moveU, 'number', 'min="1" placeholder="auto"'))}</div>
      <button class="btn" data-act="doMove">${ic('move')}Umzug jetzt durchführen</button></div>`
        : ''
    }
    <h4>Einbau</h4>
    ${fld('Einbauseite', `<div class="seg full"><button data-set="side" data-val="F" class="${it.side === 'F' ? 'on' : ''}">Vorderseite</button><button data-set="side" data-val="B" class="${it.side === 'B' ? 'on' : ''}">Rückseite</button></div>`)}
    <div class="grid2">${fld('Position (unterste HE)', inp('u', it.u, 'number', `min="1" max="${r.height}"`))}${fld('Höhe (HE)', inp('h', it.h, 'number', 'min="1" max="60"'))}</div>
    ${it.frame ? '' : tog('full', it.full, 'Volle Bautiefe (belegt Vorder- und Rückseite)')}
    ${it.cat !== 'blank' ? tog('isNew', !!it.isNew, 'Neu in der Planung (Etikett „NEU“, in der Excel neongelb)') : ''}
    ${it.frame ? '' : fld('Breite', `<div class="seg full"><button data-set="half" data-val="" class="${!it.half ? 'on' : ''}">19" voll</button><button data-set="half" data-val="L" class="${it.half === 'L' ? 'on' : ''}">½ links</button><button data-set="half" data-val="R" class="${it.half === 'R' ? 'on' : ''}">½ rechts</button></div><div class="seg full" style="margin-top:6px">${['T1', 'T2', 'T3'].map((p) => `<button data-set="half" data-val="${p}" class="${it.half === p ? 'on' : ''}">${POSTXT[p]}</button>`).join('')}</div>`)}
    ${ACTIVE.has(it.cat) ? tog('frame', !!it.frame, 'Karten-Frame (Slots für Karten)') : ''}
    ${ACTIVE.has(it.cat) ? fld('Luftstrom', sel('airflow', it.airflow, AIRFLOW)) : ''}
    ${it.cat === 'patch' ? `<h4>Patchfeld</h4>${patchEditor(it)}` : ''}
    ${it.cat === 'patch' && cabledEnds(it).length ? `<div class="nicbtns"><button class="btn ghost" data-act="devPath">${ic('link')}Signalpfad verfolgen</button></div>` : ''}
    ${it.frame ? inspFrame(it) : ''}
    ${
      !it.frame && it.cat !== 'patch' && it.cat !== 'cable' && it.cat !== 'blank'
        ? `<h4>Leistungsaufnahme</h4>
    <div class="grid2">${fld('Elektro (W)', inp('elec', it.elec, 'number', 'min="0" step="1" placeholder="?"'))}${fld('Klima (W)', inp('klima', it.klimaAuto ? (kl == null ? '' : Math.round(kl * 10) / 10) : it.klima, 'number', `min="0" step="1" ${it.klimaAuto ? 'disabled' : ''}`))}</div>
    ${tog('klimaAuto', it.klimaAuto, `Klima automatisch = ${S.settings.klimaFactor.toLocaleString(LOCALE())} × Elektro`)}
    ${fld('Wertquelle', sel('src', it.src, SRC))}
    ${it.card ? '' : psuEditor(it, r)}`
        : ''
    }
    ${it.cat !== 'patch' && it.cat !== 'cable' && it.cat !== 'blank' && !it.frame ? `<h4>Netzwerkschnittstellen</h4>${nicEditor(it)}` : ''}
    ${todoBlock(r.id, it.id)}
    <h4>Sonstiges</h4>
    ${fld('Farbe', `<div class="inline" style="align-items:flex-start">${colorField(c, 'data-k="color"', 'width:44px;height:32px;padding:2px;background:var(--panel);border:1px solid var(--line);border-radius:7px')}<button class="btn ghost" data-act="resetColor">Standard</button></div>`)}
    ${fld('Notiz', `<textarea data-k="note">${esc(it.note)}</textarea>`)}
    <div class="actions">
      <button class="btn" data-act="saveTpl">${ic('star')}Als Vorlage speichern</button>
      <button class="btn" data-act="dupItem">${ic('copy')}Duplizieren</button>
      <button class="btn danger" data-act="delItem">${ic('trash')}Löschen</button></div></div>`
  );
}

// Inspector: input handling
const NUMK = new Set([
  'slots',
  'fElec',
  'fKlima',
  'len',
  'x',
  'y',
  'width',
  'depth',
  'maxW',
  'u',
  'h',
  'elec',
  'klima',
  'klimaFactor',
  'defaultMaxW',
  'defaultHeight',
  'defaultWidth',
  'defaultDepth',
  'moveU',
]);
let snap = null;
/** Ends a typing session so the next edit gets its own undo step. */
function flushSnap() {
  if (snap !== null && JSON.stringify(S) !== snap) {
    hist.push(snap);
    if (hist.length > 150) hist.shift();
    fut = [];
  }
  snap = null;
}
$('#inspector').addEventListener('focusin', (e) => {
  if (e.target.matches('input,textarea,select')) snap = JSON.stringify(S);
});
$('#inspector').addEventListener('focusout', () => {
  flushSnap();
  renderHeader();
  renderFooter();
});
let mainT;
const renderMainSoon = () => {
  clearTimeout(mainT);
  mainT = setTimeout(() => {
    _zielCache = null;
    renderMain();
    renderFooter();
  }, 120);
};
$('#inspector').addEventListener('input', (e) => {
  const t = e.target;
  if (
    t.closest('[data-todo]') ||
    t.id === 'todoNew' ||
    t.id === 'fillTarget' ||
    t.id === 'fillN' ||
    t.dataset.hgt
  )
    return;
  if (t.dataset.row) {
    const rw = S.aisles.flatMap((a) => a.rows).find((r) => r.id === t.dataset.row);
    if (rw) {
      rw.name = t.value;
      renderMainSoon();
      persist();
    }
    return;
  }
  if (t.dataset.seg != null) {
    const s = resolveSel();
    if (!s || !s.item) return;
    const sg = s.item.segs[+t.dataset.seg];
    const f = t.dataset.sf;
    if (f === 'target') {
      sg.target = t.value;
      sg.ext = false;
    } else if (f === 'room' || f === 'xr') {
      sg[f] = t.value;
      sg.ext = true;
      sg.target = composeExt(sg);
    } else if (f === 'n') {
      sg.n = Math.max(0, Math.round(num(t.value) || 0));
    } else return;
    renderMainSoon();
    persist();
    return;
  }
  const k = t.dataset.k;
  if (!k) return;
  const scope = t.closest('[data-scope]')?.dataset.scope;
  let v = t.type === 'checkbox' ? t.checked : t.value;
  if (NUMK.has(k)) v = num(v);
  applyProp(scope, k, v, t);
});
$('#inspector').addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.mk) {
    if (t.value === '__mixed') return;
    snap = null;
    commit();
    const k = t.dataset.mk;
    let n = 0;
    for (const id of selIds()) {
      const it = findItem(id).item;
      if (k === 'vendor' && (it.cat === 'cable' || it.cat === 'blank')) continue;
      if (k === 'catx') setItemCat(it, t.value);
      else it[k] = t.value;
      n++;
    }
    renderAll();
    toast(`${n} Geräte geändert`, 'ok');
    return;
  }
  if (t.dataset.k === 'catx' && t.value === '__newcat') {
    const s0 = resolveSel();
    t.value = s0?.item ? catVal(s0.item) : '';
    snap = null;
    if (s0?.item)
      ucatEditor(null, (c) => {
        const f = findItem(s0.item.id);
        if (!f) return;
        commit();
        f.item.group = c.id;
        renderAll();
      });
    return;
  }
  if (t.dataset.k === 'devtype' && t.value === '__newdt') {
    const s0 = resolveSel();
    const tgt = s0?.card || s0?.item;
    t.value = (tgt && tgt.devtype) || 'other';
    snap = null;
    if (tgt)
      newDevtypeDialog((id) => {
        commit();
        tgt.devtype = id;
        renderAll();
      });
    return;
  }
  if (t.dataset.k === 'vendor' && t.value === '__new') {
    const s0 = resolveSel();
    t.value = (s0?.card ? s0.card.vendor : s0?.item?.vendor) || '';
    snap = null;
    vendorManager(true);
    return;
  }
  if (todoEvent(e)) return;
  if (t.dataset.hgt) {
    const s = resolveSel();
    if (!s || !s.rack) return;
    const v = num(t.value);
    snap = null;
    commit();
    const err = growRack(s.rack, v, UI.heightMode);
    if (err) {
      hist.pop();
      toast(err, 'err');
      t.value = s.rack.height;
      return;
    }
    renderAll();
    toast(`${s.rack.name}: ${s.rack.height} HE`, 'ok');
    return;
  }
  if (t.dataset.move === 'row') {
    snap = null;
    commit();
    const s = resolveSel();
    moveRackToRow(s.rack.id, t.value);
    renderAll();
    return;
  }
  if (t.dataset.seg != null) {
    const s = resolveSel();
    const sg = s.item.segs[+t.dataset.seg];
    const f = t.dataset.sf;
    if (f === 'conn') {
      sg.conn = t.value;
    } else if (f === 'used') {
      sg.conn = t.checked ? 'CASS' : '';
      if (!t.checked) sg.target = '';
    } else if (f === 'room' && t.value.trim()) {
      // remember external rooms per project for the suggestion list
      S.extRooms = [...new Set([...(S.extRooms || []), t.value.trim()])];
      updateDatalist();
    }
    flushSnap();
    renderMain();
    renderInspector();
    renderFooter();
    persist();
    return;
  }
  if (t.matches('select,input[type=checkbox],input[type=color]')) {
    flushSnap();
    renderInspector();
    renderMain();
  }
  if (
    [
      'h',
      'u',
      'status',
      'moveTo',
      'moveU',
      'vendor',
      'devtype',
      'slots',
      'fElec',
      'fKlima',
      'elec',
      'klima',
    ].includes(t.dataset.k)
  ) {
    flushSnap();
    renderInspector();
    renderMain();
  }
});
$('#inspector').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'todoNew') {
    e.preventDefault();
    $('#inspector [data-act=todoAdd]').click();
  }
});
/** Writes an inspector input back into the data. */
function applyProp(scope, k, v, el) {
  const s = resolveSel();
  if (scope === 'settings') {
    if (v != null) S.settings[k] = v;
    renderMainSoon();
    persist();
    return;
  }
  if (scope === 'aliases') {
    IMPORT_ALIASES[k] = String(v || '');
    persist();
    return;
  }
  if (!s) return;
  if (scope === 'aisle') {
    s.aisle[k] = v;
  } else if (scope === 'door') {
    if (['len', 'x', 'y'].includes(k)) {
      if (v == null) return;
    }
    s.door[k] = v;
  } else if (scope === 'rack') {
    const r = s.rack;
    if ((k === 'width' || k === 'depth' || k === 'maxW') && (v == null || v < 0)) return;
    if (k === 'name' && isPlace(r)) renamePlaceTargets(r, r.name, v);
    r[k] = v;
    if (k === 'form') {
      offerRearToFront(r);
      renderAll();
    }
  } else if (scope === 'card') {
    const c = s.card;
    if (k === 'vendor' && v === '__new') return;
    if (k === 'klimaAuto') {
      if (!v) c.klima = klimaOf(c);
      c.klimaAuto = v;
    } else c[k] = v;
    syncFrame(s.item);
    const h = $('.insp-head .t');
    if (h && k === 'name') h.textContent = v;
  } else if (scope === 'item') {
    const { rack, item } = s;
    if (k === 'slots') {
      if (v == null) return;
      const n = Math.max(1, Math.min(8, Math.round(v)));
      if (item.cards.slice(n).some(Boolean)) {
        el.style.borderColor = 'var(--bad)';
        el.title = 'In den wegfallenden Slots stecken noch Karten';
        return;
      }
      el.style.borderColor = '';
      item.slots = n;
      syncFrame(item);
      renderMainSoon();
      persist();
      return;
    }
    if (k === 'fKlimaAuto') {
      if (!v) item.fKlima = item.fElec == null ? null : item.fElec * S.settings.klimaFactor;
      item.fKlimaAuto = v;
      syncFrame(item);
      renderMainSoon();
      persist();
      return;
    }
    if (k === 'fElec' || k === 'fKlima') {
      item[k] = v;
      syncFrame(item);
      renderMainSoon();
      persist();
      return;
    }
    if (k === 'frame') {
      if (v) {
        const cand = { ...item, full: true, half: null };
        if (!fits(rack, cand, item.id)) {
          toast('Ein Frame belegt die volle Breite und Tiefe – hier kollidiert etwas', 'err');
          el.checked = false;
          return;
        }
        item.frame = true;
        item.fElec = item.elec;
        item.fKlimaAuto = item.klimaAuto;
        item.fKlima = item.klima;
        item.slots = item.slots || 5;
        item.cards = [];
        syncFrame(item);
      } else {
        if ((item.cards || []).some(Boolean)) {
          toast('Bitte zuerst die Karten entfernen', 'err');
          el.checked = true;
          return;
        }
        item.frame = false;
        item.elec = item.fElec;
        item.klimaAuto = item.fKlimaAuto !== false;
        item.klima = item.fKlima;
        delete item.cards;
        delete item.slots;
      }
      renderAll();
      return;
    }
    if (k === 'u' || k === 'h') {
      if (v == null || v < 1) return;
      const cand = { ...item, [k]: Math.round(v) };
      if (!fits(rack, cand, item.id)) {
        el.style.borderColor = 'var(--bad)';
        el.title = 'Kollision oder außerhalb des Gestells';
        return;
      }
      el.style.borderColor = '';
      item[k] = Math.round(v);
      if (k === 'h') ensureSlots(item);
    } else if (k === 'klimaAuto') {
      if (!v) item.klima = klimaOf(item);
      item.klimaAuto = v;
    } else if (k === 'full') {
      const cand = { ...item, full: v };
      if (!fits(rack, cand, item.id)) {
        toast('Volle Tiefe kollidiert mit einem Gerät auf der anderen Seite', 'err');
        el.checked = !v;
        return;
      }
      item.full = v;
    } else if (k === 'vendor' && v === '__new') {
      return;
    } else if (k === 'type' && item.cat === 'patch') {
      item.type = v;
      item.subShow = v.trim() ? 'label' : 'kind'; // a written label is shown, an empty field shows the kind
    } else if (k === 'catx') {
      if (v === '__newcat') return;
      setItemCat(item, v);
    } else if (k === 'devtype' && v === '__newdt') {
      return;
    } else item[k] = v;
    const h = $('.insp-head .t');
    if (h && k === 'name') h.textContent = v;
  }
  renderMainSoon();
  persist();
}
/** Changes the type of a patch panel and converts its segments. */
function switchPanel(it, p) {
  const pts = portsOf(it);
  const lc = pts['LC Duplex'] || 0,
    cat = pts['RJ45'] || 0;
  const tg = (it.segs || []).find((s) => s.target)?.target || '';
  it.panel = p;
  if (p === 'block') {
    const b1 = Math.ceil(lc / 6),
      b2 = Math.ceil(cat / 6);
    it.segs = [
      ...Array(b1)
        .fill(0)
        .map(() => ({ conn: 'LCDU', n: 6, target: tg })),
      ...Array(b2)
        .fill(0)
        .map(() => ({ conn: 'CAT', n: 6, target: tg })),
    ];
  } else if (p === 'breakout') {
    const c = Math.min(4 * it.h, Math.ceil(lc / 12));
    it.segs = Array(c)
      .fill(0)
      .map(() => ({ conn: 'CASS', n: 12, target: tg }));
  } else {
    it.segs = [];
    if (lc) it.segs.push({ conn: 'LCDU', n: lc, target: tg });
    if (cat) it.segs.push({ conn: 'CAT', n: cat, target: tg });
    if (!it.segs.length) it.segs.push({ conn: 'LCDU', n: 24, target: '' });
  }
  ensureSlots(it);
}
$('#inspector').addEventListener('click', (e) => {
  if (todoEvent(e)) return;
  const os = e.target.closest('[data-opensettings]');
  if (os) {
    openSettings(os.dataset.opensettings);
    return;
  }
  const ms = e.target.closest('[data-mside]');
  if (ms) {
    const ids = selIds();
    commit();
    let skip = 0;
    for (const id of ids) {
      const f = findItem(id);
      const c = { ...f.item, side: ms.dataset.mside };
      if (fits(f.rack, c, f.item.id)) f.item.side = c.side;
      else skip++;
    }
    renderAll();
    if (skip) toast(`${skip} Gerät(e) passen nicht auf die andere Seite`, 'err');
    return;
  }
  const mn = e.target.closest('[data-mnew]');
  if (mn) {
    const v = mn.dataset.mnew === '1';
    commit();
    let n = 0;
    for (const id of selIds()) {
      const it = findItem(id).item;
      if (it.cat === 'blank') continue;
      it.isNew = v;
      n++;
    }
    renderAll();
    toast(`${n} Geräte: „Neu in der Planung“ ${v ? 'an' : 'aus'}`, 'ok');
    return;
  }
  const mf = e.target.closest('[data-mfull]');
  if (mf) {
    const v = mf.dataset.mfull === '1';
    const ids = selIds();
    commit();
    let skip = 0,
      n = 0;
    for (const id of ids) {
      const f = findItem(id);
      if (!!f.item.full === v) continue;
      const c = { ...f.item, full: v };
      if (fits(f.rack, c, f.item.id)) {
        f.item.full = v;
        n++;
      } else skip++;
    }
    renderAll();
    toast(
      skip
        ? `${n} geändert, ${skip} übersprungen (Kollision auf der Gegenseite)`
        : `${n} Geräte: volle Tiefe ${v ? 'an' : 'aus'}`,
      skip ? 'err' : 'ok',
    );
    return;
  }
  const tx = e.target.closest('button[data-sf="ext"]');
  if (tx) {
    const s0 = resolveSel();
    const sg = s0?.item?.segs?.[+tx.dataset.seg];
    if (!sg) return;
    commit();
    if (sg.ext) {
      // external -> internal: the rack there becomes the target
      sg.ext = false;
      sg.target = looksRack(sg.xr) ? sg.xr.trim() : '';
    } else {
      sg.ext = true;
      sg.room = '';
      sg.xr = sg.target || '';
      sg.target = '';
    }
    renderAll();
    const f = $(`#inspector [data-seg="${tx.dataset.seg}"][data-sf="${sg.ext ? 'room' : 'target'}"]`);
    if (f) f.focus();
    return;
  }
  const cp = e.target.closest('[data-cpick]');
  if (cp) {
    const s0 = resolveSel();
    if (s0 && s0.item && s0.item.frame) {
      const k = +cp.dataset.cpick;
      if (s0.item.cards[k]) {
        UI.sel = { t: 'card', id: s0.item.id, slot: k };
        afterSelect();
      }
    }
    return;
  }
  const mp = e.target.closest('[data-mpick]');
  if (mp) {
    UI.msel = [];
    UI.sel = { t: 'item', id: mp.dataset.mpick };
    renderAll();
    scrollToSel();
    return;
  }
  const cn = e.target.closest('[data-conn]');
  if (cn) {
    connClick(cn.dataset.conn);
    return;
  }
  const b = e.target.closest('button');
  if (!b) return;
  const s = resolveSel();
  if (b.dataset.hm) {
    UI.heightMode = b.dataset.hm;
    renderInspector();
    persist();
    return;
  }
  if (b.dataset.panel) {
    commit();
    switchPanel(s.item, b.dataset.panel);
    renderAll();
    return;
  }
  if (b.dataset.set) {
    commit();
    const k = b.dataset.set;
    const v = b.dataset.val;
    if (s.item) {
      const cand = { ...s.item, [k]: k === 'half' ? v || null : v };
      if (!fits(s.rack, cand, s.item.id)) {
        hist.pop();
        toast('An dieser Stelle ist kein Platz', 'err');
        return;
      }
      s.item[k] = k === 'half' ? v || null : v;
    } else if (s.aisle) {
      s.aisle[k] = v;
    } else if (s.door) {
      s.door[k] = k === 'rot' ? +v : v;
    }
    renderAll();
    return;
  }
  const act = b.dataset.act;
  if (!act) return;
  if (act.startsWith('m') && UI.msel.length > 1) {
    actions(act, null, b);
    return;
  }
  actions(act, s, b);
});
/** Handles inspector buttons (data-act). */
function actions(act, s, b) {
  switch (act) {
    case 'delItem':
      commit();
      s.rack.items = s.rack.items.filter((x) => x !== s.item);
      S.todos = S.todos.filter((t) => t.item !== s.item.id);
      UI.sel = { t: 'rack', id: s.rack.id };
      renderAll();
      toast('Gerät gelöscht');
      break;
    case 'dupItem':
      duplicateItem(s.rack, s.item);
      break;
    case 'saveTpl': {
      const t = normTpl({ ...clone(s.item), id: uid(), status: 'geplant', moveTo: '', moveU: null });
      if (t.segs) t.segs.forEach((x) => (x.target = ''));
      const np = psusOf(s.item, s.rack).length;
      if (np > 1) t.psuN = Math.min(8, np);
      TPL.push(t);
      s.item.tplId = t.id;
      UI.closedCats[t.cat] = false;
      renderTemplates();
      persist();
      toast(`Vorlage „${t.name}“ gespeichert`, 'ok');
      break;
    }
    case 'pickIcon':
      iconPicker(b, s.item.icon || '', (k) => {
        const f = findItem(s.item.id);
        if (!f) return;
        commit();
        f.item.icon = k;
        renderAll();
      });
      break;
    case 'addCirc': {
      commit();
      const own = circOwner(s);
      const cs = own.cs();
      const used = new Set(cs.map((c) => c.name));
      const name = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((x) => !used.has(x)) || 'K' + (cs.length + 1);
      cs.push({ id: 'c_' + uid(), name, maxW: cs[0].maxW ?? S.settings.defaultMaxW ?? 3000, src: '' });
      renderAll();
      break;
    }
    case 'delCirc': {
      const own = circOwner(s);
      const cs = own.cs();
      const c = cs[+b.dataset.i];
      if (!c || cs.length < 2) break;
      const items = own.items();
      const n = items.filter((it) => (it.psus || []).some((p) => p.c === c.id)).length;
      if (
        n &&
        !confirm(
          `Kreis ${c.name} versorgt ${n} Gerät(e). Diese Netzteile hängen danach am ersten verbleibenden Kreis. Entfernen?`,
        )
      )
        break;
      commit();
      cs.splice(+b.dataset.i, 1);
      for (const it of items)
        if (it.psus) it.psus = it.psus.map((p) => (p.c === c.id ? { ...p, c: cs[0].id } : p));
      if (cs.length === 1 && cs[0].id === 'A' && !cs[0].src && cs[0].name === 'A') {
        if (!own.furn) own.obj.maxW = cs[0].maxW ?? own.obj.maxW;
        delete own.obj.circuits; // back to the plain single circuit
      }
      renderAll();
      break;
    }
    case 'furnAddPlace': {
      commit();
      const r = addPlace(s.aisle, $('#placeForm').value);
      UI.sel = { t: 'rack', id: r.id };
      renderAll();
      break;
    }
    case 'furnSaveTpl':
      saveFurnTemplate(s.aisle);
      break;
    case 'furnCopy':
      UI.sel = { t: 'aisle', id: s.aisle.id };
      copySel();
      break;
    case 'furnToProj':
      UI.sel = { t: 'aisle', id: s.aisle.id };
      copyToProjectDialog();
      break;
    case 'addPsu': {
      commit();
      const cs = circuitsOf(s.rack);
      const ps = psusOf(s.item, s.rack).map((p) => ({ ...p }));
      // next supply on the next circuit not used yet (A, B, …), else round robin
      const free = cs.find((c) => !ps.some((p) => p.c === c.id)) || cs[ps.length % cs.length];
      ps.push({ c: free.id });
      s.item.psus = ps;
      renderAll();
      break;
    }
    case 'delPsu': {
      const ps = psusOf(s.item, s.rack).map((p) => ({ ...p }));
      if (ps.length < 2) break;
      commit();
      ps.splice(+b.dataset.i, 1);
      s.item.psus = ps;
      renderAll();
      break;
    }
    case 'addNic': {
      commit();
      const last = (s.item.nics || []).at(-1);
      s.item.nics = [
        ...(s.item.nics || []),
        { n: 1, form: last?.form || 'RJ45', kind: last?.kind || 'mgmt' },
      ];
      renderAll();
      break;
    }
    case 'delNic':
      commit();
      s.item.nics = (s.item.nics || []).filter((_, i) => i !== +b.dataset.i);
      renderAll();
      break;
    case 'nicView':
      break;
    case 'portEdit':
      openNicView(s.item.id);
      break;
    case 'devPath':
      openDevicePaths(s.item.id);
      break;
    case 'resetColor':
      commit();
      s.item.color = '';
      renderAll();
      break;
    case 'delRack':
      if (!confirm(`${s.rack.name} mit ${s.rack.items.length} Geräten löschen?`)) return;
      commit();
      deleteRack(s.rack.id);
      UI.sel = null;
      renderAll();
      break;
    case 'dupRack': {
      commit();
      const loc = rackLoc(s.rack.id);
      const n = clone(s.rack);
      n.id = uid();
      n.name = s.rack.name + ' (Kopie)';
      n.items.forEach((i) => (i.id = uid()));
      S.racks[n.id] = n;
      loc.row.rackIds.splice(loc.idx + 1, 0, n.id);
      UI.sel = { t: 'rack', id: n.id };
      renderAll();
      break;
    }
    case 'fillBlank': {
      commit();
      let c = 0;
      const r = s.rack;
      for (let u = r.height; u >= 1; u--) {
        const p = normItem({
          name: 'Blindplatte',
          cat: 'blank',
          u,
          h: 1,
          side: 'F',
          full: true,
          airflow: 'none',
        });
        if (fits(r, p, null)) {
          r.items.push(p);
          c++;
        }
      }
      renderAll();
      toast(c + ' Blindplatten eingefügt', 'ok');
      break;
    }
    case 'rackLeft':
    case 'rackRight': {
      const loc = rackLoc(s.rack.id);
      const ni = loc.idx + ((act === 'rackLeft') !== rowMirrored(loc.row.id) ? -1 : 1);
      if (ni < 0 || ni >= loc.row.rackIds.length) return;
      commit();
      loc.row.rackIds.splice(loc.idx, 1);
      loc.row.rackIds.splice(ni, 0, s.rack.id);
      renderAll();
      break;
    }
    case 'rowAddRack': {
      commit();
      const rw = s.aisle.rows.find((r) => r.id === b.dataset.row);
      const r = mkRack(S, nextRackName());
      rw.rackIds.push(r.id);
      renderAll();
      toast(`${r.name} → ${rw.name}`, 'ok');
      break;
    }
    case 'addRow':
      commit();
      s.aisle.rows.push({ id: uid(), name: trf('Reihe {}', s.aisle.rows.length + 1), rackIds: [] });
      renderAll();
      break;
    case 'delRow':
      commit();
      s.aisle.rows = s.aisle.rows.filter((r) => r.id !== b.dataset.row);
      renderAll();
      break;
    case 'sortRow': {
      commit();
      const rw = s.aisle.rows.find((r) => r.id === b.dataset.row);
      rw.rackIds.sort((x, y) => rackNo(S.racks[x]) - rackNo(S.racks[y]));
      renderAll();
      break;
    }
    case 'delAisle': {
      const n = s.aisle.rows.reduce((a, r) => a + r.rackIds.length, 0);
      if (!confirm(`${s.aisle.name} mit ${n} Gestellen löschen?`)) return;
      commit();
      s.aisle.rows.forEach((rw) => rw.rackIds.forEach((id) => delete S.racks[id]));
      S.aisles = S.aisles.filter((a) => a !== s.aisle);
      UI.sel = null;
      renderAll();
      break;
    }
    case 'aisleUp':
    case 'aisleDown': {
      const i = S.aisles.indexOf(s.aisle),
        ni = i + (act === 'aisleUp' ? -1 : 1);
      if (ni < 0 || ni >= S.aisles.length) return;
      commit();
      S.aisles.splice(i, 1);
      S.aisles.splice(ni, 0, s.aisle);
      renderAll();
      break;
    }
    case 'addSeg':
      commit();
      s.item.segs.push({ conn: 'LCDU', n: 12, target: '' });
      renderAll();
      break;
    case 'delSeg':
      commit();
      s.item.segs.splice(+b.dataset.i, 1);
      renderAll();
      break;
    case 'fillBlocks': {
      const k = $('#fillConn').value,
        t = $('#fillTarget').value.trim(),
        n = Math.max(1, num($('#fillN').value) || 1);
      commit();
      let c = 0;
      for (const sg of s.item.segs) {
        if (c >= n) break;
        if (!sg.conn) {
          sg.conn = k;
          sg.target = t;
          c++;
        }
      }
      if (!c) {
        hist.pop();
        toast('Keine freien Blöcke', 'err');
        return;
      }
      renderAll();
      toast(`${c} Block/Blöcke → ${t || 'ohne Ziel'}`, 'ok');
      break;
    }
    case 'todoAdd': {
      const v = $('#todoNew').value;
      if (!v.trim()) return;
      commit();
      addTodo(v, b.dataset.rack, b.dataset.itemid || '');
      renderAll();
      setTimeout(() => $('#todoNew')?.focus(), 20);
      break;
    }
    case 'doMove':
      doMove(s);
      break;
    case 'printRack':
      printRacks([s.rack.id]);
      break;
    case 'cabling':
      openCablingView(s.rack.id);
      break;
    case 'patchView':
      openPatchView(s.item.id);
      break;
    case 'mCopy':
      copySel();
      break;
    case 'cardDel': {
      commit();
      s.item.cards[s.slot] = null;
      syncFrame(s.item);
      UI.sel = { t: 'item', id: s.item.id };
      renderAll();
      toast('Karte entfernt');
      break;
    }
    case 'cardFrame':
      UI.sel = { t: 'item', id: s.item.id };
      afterSelect();
      break;
    case 'cardTpl': {
      const t = normTpl({
        name: s.card.name,
        type: s.card.type,
        cat: 'device',
        vendor: s.card.vendor,
        card: true,
        h: 1,
        elec: s.card.elec,
        klima: s.card.klima,
        klimaAuto: s.card.klimaAuto,
        src: s.card.src,
      });
      TPL.push(t);
      UI.closedCats.cards = false;
      renderTemplates();
      persist();
      toast(`Vorlage „${t.name}“ gespeichert`, 'ok');
      break;
    }
    case 'mDup':
      multiDuplicate();
      break;
    case 'mDel':
      multiDelete();
      break;
    case 'delDoor':
      commit();
      S.floor.doors = S.floor.doors.filter((d) => d !== s.door);
      UI.sel = null;
      renderAll();
      break;
  }
}
/** Executes a planned move of an item. */
function doMove(s) {
  const t = resolveRack(s.item.moveTo);
  if (!t) return toast('Zielgestell unbekannt', 'err');
  let pos = null;
  if (s.item.moveU) {
    const c = { ...s.item, u: s.item.moveU };
    if (fits(t, c, s.item.id)) pos = c;
  }
  if (!pos) pos = firstFree(t, s.item, s.item.side);
  if (!pos) return toast(`Kein Platz in ${t.name}`, 'err');
  commit();
  s.rack.items = s.rack.items.filter((x) => x !== s.item);
  Object.assign(s.item, {
    u: pos.u,
    half: pos.half,
    status: 'geplant',
    note: [s.item.note, `Umgezogen aus ${s.rack.name}`].filter(Boolean).join(' · '),
    moveTo: '',
    moveU: null,
  });
  t.items.push(s.item);
  S.todos.forEach((x) => {
    if (x.item === s.item.id) x.rack = t.id;
  });
  renderAll();
  toast(`${s.item.name} → ${t.name}, HE ${pos.u}`, 'ok');
}
/** Duplicates an item into the next free position. */
function duplicateItem(rack, it) {
  const n = cloneItem(it);
  const pos = firstFree(rack, n, it.side);
  if (!pos) {
    toast('Kein freier Platz im Gestell', 'err');
    return;
  }
  commit();
  Object.assign(n, { u: pos.u, half: pos.half, side: pos.side });
  rack.items.push(n);
  UI.sel = { t: 'item', id: n.id };
  UI.msel = [];
  renderAll();
  toast('Dupliziert → HE ' + n.u + (it.cat === 'patch' ? ' (Ziele geleert)' : ''), 'ok');
}
/** Deletes a rack. */
function deleteRack(id) {
  for (const a of S.aisles) for (const rw of a.rows) rw.rackIds = rw.rackIds.filter((x) => x !== id);
  delete S.racks[id];
  S.todos = S.todos.filter((t) => t.rack !== id);
}
/** True if the rack view currently shows this row right to left (floor plan order with left/right mirroring). */
function rowMirrored(rowId) {
  if (UI.rackOrder !== 'floor') return false;
  const a = S.aisles.find((x) => x.rows.some((r) => r.id === rowId));
  return !!(a && (floorCfg().mirror[a.id] || {}).h);
}
/** Moves a rack into another row (optionally before another rack). */
function moveRackToRow(rackId, rowId, beforeId) {
  for (const a of S.aisles) for (const rw of a.rows) rw.rackIds = rw.rackIds.filter((x) => x !== rackId);
  const rw = S.aisles.flatMap((a) => a.rows).find((r) => r.id === rowId);
  if (!rw) return;
  const i = beforeId ? rw.rackIds.indexOf(beforeId) : -1;
  if (i >= 0) rw.rackIds.splice(i, 0, rackId);
  else rw.rackIds.push(rackId);
}

/* ---------- Power circuits, power supplies and network interfaces in the inspector ---------- */
/** Circuit list of a rack (name, limit, protection / source). */
function circuitEditor(r, list) {
  const cs = list || circuitsOf(r);
  return `<h4>Stromkreise</h4>${cs
    .map(
      (c, i) =>
        `<div class="circrow"><span class="cdot" style="background:${CIRC_COLORS[i % CIRC_COLORS.length]}"></span><input data-circf="name" data-ci="${i}" value="${esc(c.name)}" placeholder="Name"><input data-circf="maxW" data-ci="${i}" type="number" min="0" step="100" value="${c.maxW ?? ''}" placeholder="W" title="Grenzwert in W"><input data-circf="src" data-ci="${i}" value="${esc(c.src || '')}" placeholder="Absicherung / Herkunft"><button class="minibtn" data-act="delCirc" data-i="${i}" ${cs.length > 1 ? '' : 'disabled'} title="Kreis entfernen">${ic('x', 'i', 'width:13px;height:13px')}</button></div>`,
    )
    .join('')}<button class="btn ghost" data-act="addCirc">${ic('plus')}Stromkreis</button>
    ${cs.length > 1 ? '<div class="minihint">Geprüft wird die Last bei Ausfall eines anderen Kreises gegen den Grenzwert des Kreises.</div>' : ''}`;
}
/** Power supplies of a device with their circuit. */
function psuEditor(it, r) {
  const cs = circuitsOf(r),
    ps = psusOf(it, r);
  const per = it.elec != null ? fmtW(it.elec / ps.length) : '? W';
  return `<h4 style="margin-top:12px">Netzteile</h4>${ps
    .map(
      (p, i) =>
        `<div class="psurow"><span>NT ${i + 1}</span><span class="inline" style="gap:6px"><span class="cdot" style="background:${circColor(r, p.c)}"></span><select data-psu="${i}" style="flex:1">${cs.map((c) => `<option value="${esc(c.id)}" ${c.id === p.c ? 'selected' : ''}>Kreis ${esc(c.name)}</option>`).join('')}</select></span><span class="inline" style="gap:4px"><span class="wctx" style="margin:0">${per}</span><button class="minibtn" data-act="delPsu" data-i="${i}" ${ps.length > 1 ? '' : 'disabled'} title="Netzteil entfernen">${ic('x', 'i', 'width:13px;height:13px')}</button></span></div>`,
    )
    .join('')}<button class="btn ghost" data-act="addPsu">${ic('plus')}Netzteil</button>
    ${ps.length > 1 && it.elec != null ? `<div class="minihint">Bei Ausfall eines Kreises tragen die übrigen Netzteile die volle Last (${fmtW(it.elec)}).</div>` : ''}`;
}
/** Interface list of a device plus its front view (double click enlarges). */
function nicEditor(it) {
  const forms = Object.keys(PORT_FORMS);
  const kinds = [{ id: '', name: 'Ohne Funktion' }, ...portKinds()];
  const dpre = defaultPortPre(it);
  return `${nicsOf(it).length ? `<div class="nicview" data-act="nicView" title="Doppelklick: Ports bearbeiten">${nicSvg(it)}</div>` : ''}${(
    it.nics || []
  )
    .map(
      (x, i) =>
        `<div class="nicrow"><input type="number" min="0" max="128" data-nic="${i}" data-nf="n" value="${x.n ?? ''}" title="Anzahl"><select data-nic="${i}" data-nf="form">${forms.map((f) => `<option ${f === x.form ? 'selected' : ''}>${f}</option>`).join('')}</select><select data-nic="${i}" data-nf="kind">${kinds.map((k) => `<option value="${esc(k.id)}" ${k.id === x.kind ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}<option value="__newkind">＋ Neue Art …</option></select><button class="minibtn" data-act="delNic" data-i="${i}" title="Zeile entfernen">${ic('x', 'i', 'width:13px;height:13px')}</button><input class="nicpre" data-nic="${i}" data-nf="pre" value="${esc(x.pre ?? '')}" placeholder="${esc(dpre || 'Präfix')}" title="Präfix der Portnamen (leer = ${esc(dpre || 'keins')})"><input class="nicstart" type="number" min="0" data-nic="${i}" data-nf="start" value="${x.start ?? ''}" placeholder="auto" title="Erste Portnummer (leer = fortlaufend)"></div>`,
    )
    .join(
      '',
    )}<div class="nicbtns"><button class="btn ghost" data-act="addNic">${ic('plus')}Schnittstelle</button>${nicsOf(it).length ? `<button class="btn ghost" data-act="portEdit">${ic('edit')}Ports & Transceiver …</button>` : ''}${cabledEnds(it).length ? `<button class="btn ghost" data-act="devPath">${ic('link')}Signalpfad verfolgen</button>` : ''}</div>${txText(it) ? `<div class="wctx">${esc(txText(it))}</div>` : ''}`;
}
/** Dialog for a new port kind; calls back with its id. */
function newPortKindDialog(done) {
  const bg = modal(
    'Neue Port-Art',
    `<div class="grid2">${fld('Name', '<input id="pkName" placeholder="z. B. ST 2110 Red">')}${fld('Farbe', colorField('#2fb3a3', 'id="pkColor"'))}</div><div class="wctx">Eigene Port-Arten gelten für alle Projekte und lassen sich unter Einstellungen → Kategorien bearbeiten.</div>`,
    [
      { label: 'Abbrechen' },
      {
        label: 'Anlegen',
        primary: true,
        fn: (bg) => {
          const name = bg.querySelector('#pkName').value.trim();
          if (!name) {
            toast('Bitte einen Namen eingeben', 'err');
            return false;
          }
          const ex = portKinds().find((k) => k.name.toLowerCase() === name.toLowerCase());
          const id = ex ? ex.id : 'pk_' + uid();
          if (!ex) LIB.portKinds.push({ id, name, color: bg.querySelector('#pkColor').value });
          saveLib();
          done(id);
        },
      },
    ],
  );
  setTimeout(() => bg.querySelector('#pkName').focus(), 30);
}
$('#inspector').addEventListener('input', (e) => {
  const t = e.target;
  const s0 = resolveSel();
  if (t.dataset.circf && (s0?.rack || s0?.aisle) && !s0.item) {
    const c = circOwner(s0).cs()[+t.dataset.ci];
    if (!c) return;
    if (t.dataset.circf === 'maxW') c.maxW = t.value === '' ? null : Math.max(0, +t.value);
    else c[t.dataset.circf] = t.value;
    renderMainSoon();
  } else if (t.dataset.nic && s0?.item && t.dataset.nf === 'n') {
    const x = s0.item.nics?.[+t.dataset.nic];
    if (x) x.n = Math.max(0, Math.min(128, Math.round(+t.value || 0)));
    renderMainSoon();
  } else if (t.dataset.nic && s0?.item && (t.dataset.nf === 'pre' || t.dataset.nf === 'start')) {
    const x = s0.item.nics?.[+t.dataset.nic];
    if (!x) return;
    if (t.dataset.nf === 'pre') {
      if (t.value === '') delete x.pre;
      else x.pre = t.value;
    } else if (t.value !== '' && +t.value >= 0) x.start = Math.round(+t.value);
    else delete x.start;
    renderMainSoon();
  }
});
$('#inspector').addEventListener('change', (e) => {
  const t = e.target;
  const s0 = resolveSel();
  if (t.dataset.psu && s0?.item) {
    const it = s0.item;
    it.psus = psusOf(it, s0.rack).map((p) => ({ ...p }));
    it.psus[+t.dataset.psu].c = t.value;
    flushSnap();
    renderAll();
  } else if (t.dataset.nic && s0?.item && !['n', 'pre', 'start'].includes(t.dataset.nf)) {
    const x = s0.item.nics?.[+t.dataset.nic];
    if (!x) return;
    if (t.value === '__newkind') {
      t.value = x.kind;
      snap = null;
      newPortKindDialog((id) => {
        commit();
        x.kind = id;
        renderAll();
      });
      return;
    }
    x[t.dataset.nf] = t.value;
    flushSnap();
    renderAll();
  } else if (t.dataset.nic || t.dataset.circf) {
    flushSnap();
    renderAll();
  }
});
$('#inspector').addEventListener('dblclick', (e) => {
  if (!e.target.closest('[data-act=nicView]')) return;
  const s0 = resolveSel();
  if (s0?.item) openNicView(s0.item.id);
});

/**
 * Owner of the circuits for the current selection: a rack, or the piece of furniture of a mounting place
 * (or the selected furniture). cs() returns the real, editable circuit list; items() all devices fed by it.
 */
function circOwner(s) {
  const a = s.aisle && isFurn(s.aisle) ? s.aisle : s.rack && isPlace(s.rack) ? rackAisle(s.rack) : null;
  if (a) {
    const places = () => a.rows[0].rackIds.map((id) => S.racks[id]).filter(Boolean);
    return {
      furn: true,
      obj: a,
      cs: () => (a.circuits && a.circuits.length ? a.circuits : (a.circuits = clone(furnCircuits(a)))),
      items: () => places().flatMap((r) => r.items),
    };
  }
  return { furn: false, obj: s.rack, cs: () => materializeCircuits(s.rack), items: () => s.rack.items };
}

$('#inspector').addEventListener('click', (e) => {
  const pr = e.target.closest('[data-pickrack]');
  const pa = e.target.closest('[data-pickaisle]');
  if (!pr && !pa) return;
  UI.sel = pr ? { t: 'rack', id: pr.dataset.pickrack } : { t: 'aisle', id: pa.dataset.pickaisle };
  afterSelect();
});
$('#inspector').addEventListener('change', (e) => {
  const t = e.target;
  if (!t.dataset.furnshort) return;
  const s0 = resolveSel();
  const a = s0?.aisle;
  if (!a || !isFurn(a)) return;
  const old = a.short,
    nu = t.value.trim() || old;
  if (nu === old) return;
  // rename the mounting places that follow the old scheme
  for (const id of a.rows[0].rackIds) {
    const r = S.racks[id];
    if (r && r.name.startsWith(old + '-')) {
      const nn = nu + r.name.slice(old.length);
      renamePlaceTargets(r, r.name, nn);
      r.name = nn;
    }
  }
  a.short = nu;
  flushSnap();
  renderAll();
});
