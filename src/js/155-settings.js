/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – settings.js
 * Settings dialog (menu ⋮ → Einstellungen): project defaults, import abbreviations and Excel export options.
 * Project settings and Excel options are stored in the project (S.settings), import abbreviations in the browser.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
Object.assign(ICONS, {
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
});

/** Currently shown tab of the settings dialog. */
let SET_TAB = 'project';
/** True after the first change in an open dialog (one undo step per dialog session). */
let SET_DIRTY = false;

/** Opens the settings dialog, optionally on a given tab ('project' | 'import' | 'excel'). */
function openSettings(tab) {
  if (tab) SET_TAB = tab;
  SET_DIRTY = false;
  const bg = modal(
    `${ic('gear', 'i', 'vertical-align:-3px')} Einstellungen`,
    '<div id="setBody"></div>',
    [
      {
        label: `${ic('down')}Excel jetzt exportieren`,
        fn: () => {
          $('#exportBtn').click();
          return false;
        },
      },
      { label: 'Fertig', primary: true },
    ],
    true,
  );
  const body = bg.querySelector('#setBody');
  body.addEventListener('click', settingsClick);
  body.addEventListener('input', settingsInput);
  body.addEventListener('change', settingsInput);
  renderSettings();
}

/** Small form helpers for the settings dialog (data-s = "group:path"). */
const sRow = (label, ctl, hint = '') =>
  `<div class="fld"><label>${label}</label>${ctl}${hint ? `<div class="wctx" style="margin-top:4px">${hint}</div>` : ''}</div>`;
const sNum = (key, v, attrs = '') => `<input type="number" data-s="${key}" value="${esc(v ?? '')}" ${attrs}>`;
const sTxt = (key, v, ph = '') =>
  `<input type="text" data-s="${key}" value="${esc(v ?? '')}" placeholder="${esc(ph)}">`;
const sSel = (key, v, opts) =>
  `<select data-s="${key}">${Object.entries(opts)
    .map(([k, l]) => `<option value="${k}" ${String(v) === k ? 'selected' : ''}>${esc(l)}</option>`)
    .join('')}</select>`;
const sSeg = (key, v, opts) =>
  `<div class="seg full">${Object.entries(opts)
    .map(
      ([k, l]) =>
        `<button type="button" data-sv="${key}" data-val="${k}" class="${String(v) === k ? 'on' : ''}">${esc(l)}</button>`,
    )
    .join('')}</div>`;
const sChk = (key, v, label) =>
  `<label class="setchk"><input type="checkbox" data-s="${key}" ${v ? 'checked' : ''}><span>${label}</span></label>`;

/** Renders the dialog content for the current tab. */
function renderSettings() {
  const body = $('#setBody');
  if (!body) return;
  const st = S.settings,
    o = excelOpts();
  const tabs = sSeg('ui:tab', SET_TAB, {
    project: 'Projekt',
    import: 'Bauarten & Kürzel',
    cats: 'Kategorien',
    ports: 'Ports & Kabel',
    excel: 'Excel-Export',
  });
  let h = `<div style="margin-bottom:16px">${tabs}</div>`;
  if (SET_TAB === 'project') {
    h += `<div class="wctx" style="margin:0 0 12px">Gilt für dieses Projekt und wird mit ihm gespeichert.</div>
      ${sRow('Klimafaktor (Klima = Faktor × Elektro)', sNum('p:klimaFactor', st.klimaFactor, 'step="0.05" min="0"'))}
      <div class="grid2">${sRow('Standard-Höhe neuer Gestelle (HE)', sNum('p:defaultHeight', st.defaultHeight, 'min="1" max="60"'))}${sRow('Standard-Grenzwert (W)', sNum('p:defaultMaxW', st.defaultMaxW, 'step="100" min="0"'))}</div>
      ${sRow('Blindplatten', sSeg('p:blankStyle', st.blankStyle || 'subtle', { subtle: 'Dezent', transparent: 'Transparent' }), 'Gilt in der App und in der Excel.')}
      <div class="grid2">${sRow('Standard-Breite (cm)', sNum('p:defaultWidth', st.defaultWidth, 'step="10"'))}${sRow('Standard-Tiefe (cm)', sNum('p:defaultDepth', st.defaultDepth, 'step="10"'))}</div>`;
  } else if (SET_TAB === 'cats') {
    h += catsSettingsHtml();
  } else if (SET_TAB === 'ports') {
    const pn = portNameSet(),
      d = portNameDefaults();
    h += `<div class="wctx" style="margin:0 0 12px">Gilt für dieses Projekt und wird mit ihm gespeichert. Namen von Ports im Gerät, in Patchfeldern und Kassetten – Platzhalter: {B} Block, {P} Port im Block, {N} laufende Nummer, {K} Kassette, {G} Gruppe, {L} LC-Port.</div>
      <div class="setpanel"><div class="setpanel-h">Switches und Router</div>
        ${sRow('Präfix der Ports', sTxt('n:sw', pn.sw, d.sw), 'Port 1 heißt dann ' + esc(pn.sw) + '1, ein Breakout ' + esc(pn.sw) + '1/1 bis /4. Je Schnittstelle im Inspector änderbar.')}</div>
      <div class="setpanel"><div class="setpanel-h">Patchfelder</div>
        <div class="grid2">${sRow('Blocksystem', sTxt('n:block', pn.block, d.block), 'Beispiel: ' + esc(fillPortPat(pn.block, { B: 3, P: 4, N: 16 })))}${sRow('Generisches Patchfeld', sTxt('n:generic', pn.generic, d.generic), 'Beispiel: ' + esc(fillPortPat(pn.generic, { B: 1, P: 7, N: 7 })))}</div></div>
      <div class="setpanel"><div class="setpanel-h">Kabelnummern</div>
        ${sRow('Muster', sTxt('c:cableNo', S.settings.cableNo || '', 'K-{Nr:4}'), 'Platzhalter: {Nr} laufende Nummer ({Nr:4} vierstellig), {GestellA} {PortA} {GeraetA}, {GestellB} {PortB} {GeraetB}, {Typ}. Gilt für neue Kabel.')}</div>
      <div class="setpanel"><div class="setpanel-h">Breakout-Kassetten</div>
        <div class="grid2">${sRow('LC-Port vorne', sTxt('n:cass', pn.cass, d.cass), 'Beispiel: ' + esc(fillPortPat(pn.cass, { K: 2, G: 1, L: 3 })))}${sRow('MPO hinten', sTxt('n:mpo', pn.mpo, d.mpo), 'Beispiel: ' + esc(fillPortPat(pn.mpo, { K: 2, G: 1 })))}</div></div>`;
  } else if (SET_TAB === 'import') {
    const lbl = st.panelLabels || {};
    const row = (k, ph) => `<div class="setpanel"><div class="setpanel-h">${esc(PANELS[k])}</div>
        <div class="grid2">${sRow('Bezeichnung in App und Excel (dieses Projekt)', sTxt('l:' + k, lbl[k] || '', aliasList(k)[0] || PANELS[k]), lbl[k] ? '' : 'Leer = ' + esc(aliasList(k)[0] ? 'erstes Kürzel' : 'ausgeschriebener Name'))}
        ${sRow('Kürzel für den Import (alle Projekte)', sTxt('a:' + k, IMPORT_ALIASES[k], ph))}</div></div>`;
    h += `<div class="wctx" style="margin:0 0 12px">Die <b>Bezeichnung</b> erscheint im Gestell, in Auswahllisten und in der Excel. Ist sie leer, wird das erste Kürzel verwendet.
      <b>Kürzel</b> werden beim Excel-Import erkannt (mehrere mit Komma trennen); die ausgeschriebenen Namen und die Bezeichnung werden immer erkannt.</div>
      ${row('block', 'z. B. MBS')}${row('generic', 'z. B. PF')}${row('breakout', 'z. B. BK')}`;
  } else {
    const pr = o.print === 'setup';
    h += `<div class="wctx" style="margin:0 0 12px">Gilt für dieses Projekt und wird mit ihm gespeichert. Das versteckte Projektblatt für den verlustfreien Re-Import wird immer mit exportiert.</div>
      <div class="setgrid">
      <section><h4>Darstellung</h4>
        <div class="grid2">${sRow('Schriftgröße (pt)', sNum('x:fontSize', o.fontSize, 'min="6" max="20" step="0.5"'))}${sRow('Mindest-Zeilenhöhe je HE (pt)', sNum('x:rowHeight', o.rowHeight, 'min="10" max="60" step="1"'))}</div>
        ${sRow('Einfärbung', sSel('x:colorBy', o.colorBy, { row: 'nach Reihe', rack: 'nach Gestell', func: 'nach Funktion', cat: 'nach Kategorie', status: 'nach Status', none: 'keine Farbe' }))}
        ${sRow('Intensität', sSeg('x:intensity', o.intensity, { strong: 'Kräftig', subtle: 'Dezent' }))}
        ${sRow('Gestell-Layout', sSeg('x:layout', o.layout || 'narrow', { narrow: 'Schmal mit Umbruch', wide: 'Breit ohne Umbruch' }), 'Breit: Spalten so breit wie der längste Text, alle Gestelle gleich breit, jede HE eine Zeile hoch – weniger Scrollen auf breiten Bildschirmen. Notizen brechen nach ca. 60 Zeichen um; nur deren Zeile wird dann höher.')}
        ${sRow('Sprache', sSeg('x:lang', o.lang || 'ui', { ui: 'Wie Oberfläche', de: 'Deutsch', en: 'English' }))}
        ${sRow('Räume', sSeg('x:rooms', o.rooms || 'separate', { separate: 'Je Raum eine Datei', combined: 'Eine Datei, ein Blatt je Raum' }), 'Gilt beim Export mit „Alle Räume“. Ist ein Raum gewählt, wird nur dieser exportiert. Jede Datei enthält das ganze Projekt für „Projekt wiederherstellen“.')}
        ${sRow('Elektro in Geräteliste und Gestellen', sSeg('x:power', o.power || 'total', { total: 'Gesamtlast', circuits: 'Je Stromkreis eine Spalte' }), 'Je Kreis: Anteil jedes Geräts pro Kreis (gleichmäßig auf seine Netzteile verteilt) und je Gestell Last normal / bei Ausfall / Grenzwert. Das Blatt Gestellplanung zeigt weiter die Gesamtlast.')}
        ${sRow('Innenabstand oben/unten', sSeg('x:padding', o.padding, { subtle: 'Dezent', clear: 'Deutlich' }), 'Zeilen werden so hoch, dass alle Texte vollständig lesbar sind; alle HE einer Reihe gleich hoch.')}
        <label class="setlbl">Spaltenbreiten (Zeichen)</label>
        <div class="grid3">${sRow('Name', sNum('x:colW.name', o.colW.name, 'min="8" max="120" step="1"'))}${sRow('Typ / Patchfeld', sNum('x:colW.type', o.colW.type, 'min="8" max="120" step="1"'))}${sRow('Ziele / Notiz', sNum('x:colW.note', o.colW.note, 'min="8" max="120" step="1"'))}</div>
        ${sChk('x:freeGrey', o.freeGrey, 'Freie HE grau hinterlegen')}
        ${sRow('Summen', sSeg('x:sums', o.sums, { formula: 'Als Formeln', values: 'Als feste Werte' }))}
      </section>
      <section><h4>Umfang</h4>
        <label class="setlbl">Blätter</label>
        ${sChk('x:sheets.layout', o.sheets.layout, 'Gestellplanung')}${sChk('x:sheets.devices', o.sheets.devices, 'Geräteliste')}${sChk('x:sheets.racks', o.sheets.racks, 'Gestelle')}
        ${sChk('x:sheets.connections', o.sheets.connections, 'Verbindungen')}${sChk('x:sheets.ports', o.sheets.ports, 'Ports')}${sChk('x:sheets.cables', o.sheets.cables, 'Kabelliste')}${sChk('x:sheets.devports', o.sheets.devports, 'Geräte-Ports')}${sChk('x:sheets.material', o.sheets.material, 'Material')}${sChk('x:sheets.todos', o.sheets.todos, 'Offene Punkte')}
        <label class="setlbl" style="margin-top:12px">Spalten je Gestell (Gestellplanung)</label>
        ${sChk('x:cols.side', o.cols.side, 'Einbauseite (B/F)')}${sChk('x:cols.elec', o.cols.elec, 'Elektro')}${sChk('x:cols.klima', o.cols.klima, 'Klima')}${sChk('x:cols.note', o.cols.note, 'Ziele / Notiz')}
        ${sRow('Rückseite', sSel('x:rear', o.rear, { mixed: 'Gemeinsam mit Vorderseite (B/F-Kennung)', columns: 'Eigene Spalten neben der Vorderseite', sheet: 'Eigenes Blatt', omit: 'Weglassen' }))}
      </section>
      <section><h4>Druck</h4>
        ${sRow('Druckeinrichtung', sSeg('x:print', o.print, { none: 'Keine (nur Excel)', setup: 'Einrichten' }))}
        <div class="${pr ? '' : 'dim'}">
        <div class="grid2">${sRow('Papier', sSeg('x:paper', o.paper, { A4: 'A4', A3: 'A3' }))}${sRow('Ausrichtung', sSeg('x:orientation', o.orientation, { landscape: 'Quer', portrait: 'Hoch' }))}</div>
        ${sChk('x:fitWidth', o.fitWidth, 'Auf Seitenbreite anpassen')}${sChk('x:header', o.header, 'Kopfzeile mit Projektname und Datum')}${sChk('x:repeatRows', o.repeatRows, 'Kopfzeile der Listen auf jeder Seite wiederholen')}
        </div>
      </section>
      <section><h4>Datei</h4>
        ${sRow('Dateiname', sTxt('x:fileName', o.fileName, '{Projekt}'), 'Platzhalter: {Projekt} {Datum} {Zeit} {Version}')}
        <div class="wctx">Vorschau: <b id="setFname">${esc(excelFileName(o))}</b></div>
        <button class="btn ghost" style="margin-top:12px" data-sreset="excel">${ic('left')}Excel-Optionen zurücksetzen</button>
      </section>
      </div>`;
  }
  body.innerHTML = h;
}

/** Writes one setting. key = "p:<name>" project, "a:<type>" import abbreviation, "x:<path>" Excel option. */
function setSetting(key, val) {
  const [grp, path] = key.split(':');
  if (grp === 'ui') {
    SET_TAB = val;
    renderSettings();
    return;
  }
  if (grp === 'a') {
    IMPORT_ALIASES[path] = String(val || '');
    persist();
    renderMainSoon(); // labels may fall back to the first abbreviation
    return;
  }
  if (!SET_DIRTY) {
    commit();
    SET_DIRTY = true;
  }
  if (grp === 'p') {
    if (val == null) return;
    S.settings[path] = val;
  } else if (grp === 'c') {
    if (String(val ?? '').trim()) S.settings[path] = String(val);
    else delete S.settings[path];
  } else if (grp === 'n') {
    S.settings.portNames = { ...(S.settings.portNames || {}), [path]: String(val ?? '') };
    if (!S.settings.portNames[path].trim()) delete S.settings.portNames[path];
  } else if (grp === 'l') {
    S.settings.panelLabels = { ...(S.settings.panelLabels || {}), [path]: String(val || '').trim() };
  } else if (grp === 'x') {
    const x = (S.settings.excel = excelOpts());
    const [a, b] = path.split('.');
    if (b) x[a][b] = val;
    else x[a] = val;
  }
  persist();
  renderMainSoon();
}
/** Click handling: segmented buttons and reset. */
function settingsClick(e) {
  if (catsClick(e)) return;
  const b = e.target.closest('[data-sv]');
  if (b) {
    setSetting(b.dataset.sv, b.dataset.val);
    renderSettings();
    return;
  }
  if (e.target.closest('[data-sreset]')) {
    if (!SET_DIRTY) {
      commit();
      SET_DIRTY = true;
    }
    S.settings.excel = excelDefaults();
    persist();
    renderSettings();
    toast('Excel-Optionen zurückgesetzt');
  }
}
/** Input handling: text, number, select and checkbox fields. */
function settingsInput(e) {
  const t = e.target;
  if (catsInput(e)) return;
  if (!t.dataset || !t.dataset.s) return;
  let v;
  if (t.type === 'checkbox') v = t.checked;
  else if (t.type === 'number') v = num(t.value);
  else v = t.value;
  if (t.type === 'number' && v == null) return;
  if (e.type === 'input' && (t.type === 'checkbox' || t.tagName === 'SELECT')) return; // handled on change
  setSetting(t.dataset.s, v);
  if (t.dataset.s === 'x:fileName') {
    const f = $('#setFname');
    if (f) f.textContent = excelFileName();
  }
  if (e.type === 'change' && (t.type === 'checkbox' || t.tagName === 'SELECT')) renderSettings();
}

/* ---------- Tab "Kategorien": categories and own device types (all projects) ---------- */
/** Content of the categories tab. */
function catsSettingsHtml() {
  const keys = catOrder().filter((k) => k !== 'cards');
  const rows = keys
    .map((k, i) => {
      const own = k.startsWith('u:') ? UCATS.find((c) => 'u:' + c.id === k) : null;
      const name = own ? own.name : CATS[k].label,
        color = own ? own.color : CATS[k].color;
      const changed = !own && LIB.cats[k] && (LIB.cats[k].label || LIB.cats[k].color);
      return `<div class="catrow" data-ck="${esc(k)}">
        <div class="ord"><button type="button" data-cact="up" ${i ? '' : 'disabled'} title="Nach oben">▲</button><button type="button" data-cact="down" ${i < keys.length - 1 ? '' : 'disabled'} title="Nach unten">▼</button></div>
        <div class="catmid"><input type="text" data-cf="label" value="${esc(name)}" placeholder="${esc(own ? 'Name' : CATS_DEF[k].label)}">${colorField(color, 'data-cf="color"')}</div>
        <span class="kind">${own ? 'Eigene' : 'Grundkategorie'}</span>
        ${own ? `<button type="button" class="cbtn" data-cact="del" title="Kategorie löschen">${ic('trash', 'i', 'width:12px;height:12px')}</button>` : changed ? `<button type="button" class="cbtn" data-cact="reset" title="Name und Farbe zurücksetzen">${ic('left', 'i', 'width:12px;height:12px')}</button>` : '<span></span>'}
      </div>`;
    })
    .join('');
  const builtIn = Object.entries(DEVTYPES_DEF)
    .sort((a, b) => a[1].localeCompare(b[1], 'de'))
    .map(
      ([k, v]) =>
        `<span>${ic('dt_' + k, 'i', 'width:13px;height:13px;vertical-align:-2px')} ${esc(v)}</span>`,
    )
    .join('');
  const own = [...LIB.devtypes]
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .map(
      (d) =>
        `<div class="dtrow ico" data-dt="${esc(d.id)}"><button type="button" class="btn ghost iconbtn" data-cact="dticon" title="Icon wählen">${ic('dt_' + d.id)}</button><input type="text" data-dtf="name" value="${esc(d.name)}"><button type="button" class="btn ghost" data-cact="dtdel" title="Gerätetyp löschen">${ic('trash')}</button></div>`,
    )
    .join('');
  return `<div class="wctx" style="margin:0 0 12px">Gilt für alle Projekte in diesem Browser und wird mit der Vorlagen-Sicherung und der Projektdatei gespeichert.
      Grundkategorien steuern Funktionen (Strom, Ports, Patchfelder) – Name und Farbe sind änderbar. Eigene Kategorien ordnen Vorlagen und lassen sich Geräten im Inspector zuweisen.
      Die Reihenfolge gilt für die Seitenleiste (dort auch per Drag &amp; Drop).</div>
    <div class="setgrid"><section><h4>Kategorien</h4>${rows}
      <button type="button" class="btn" style="margin-top:12px" data-cact="add">${ic('plus')}Neue Kategorie</button></section>
    <section><h4>Gerätetypen</h4><label class="setlbl">Mitgeliefert</label><div class="dtchips">${builtIn}</div>
      <label class="setlbl">Eigene</label>${own || '<div class="wctx" style="margin-bottom:8px">Noch keine eigenen Gerätetypen.</div>'}
      <div class="dtrow" style="margin-top:8px"><input type="text" id="dtNew" placeholder="Neuer Gerätetyp …"><button type="button" class="btn" data-cact="dtadd">${ic('plus')}Hinzufügen</button></div>
      <h4 style="margin-top:18px">Port-Arten (Netzwerkschnittstellen)</h4><label class="setlbl">Mitgeliefert</label>
      <div class="dtchips">${PORT_KINDS_DEF.map((k) => `<span style="border-color:${k.color};color:${k.color}">${esc(k.name)}</span>`).join('')}</div>
      <label class="setlbl">Eigene</label>${
        LIB.portKinds
          .map(
            (k) =>
              `<div class="dtrow ico" data-pk="${esc(k.id)}"><input type="color" data-pkf="color" value="${k.color}" style="width:38px;height:30px;padding:2px;background:var(--panel);border:1px solid var(--line);border-radius:6px"><input type="text" data-pkf="name" value="${esc(k.name)}"><button type="button" class="btn ghost" data-cact="pkdel" title="Port-Art löschen">${ic('trash')}</button></div>`,
          )
          .join('') || '<div class="wctx" style="margin-bottom:8px">Noch keine eigenen Port-Arten.</div>'
      }
      <div class="dtrow" style="margin-top:8px"><input type="text" id="pkNew" placeholder="Neue Port-Art, z. B. ST 2110 Red"><button type="button" class="btn" data-cact="pkadd">${ic('plus')}Hinzufügen</button></div>
    </section></div>`;
}
/** Redraws everything that shows category names or colours. */
function catsChanged() {
  saveLib();
  persist();
  renderTemplates();
  renderMainSoon();
  renderInspector();
}
/** Clicks in the categories tab. Returns true if handled. */
function catsClick(e) {
  const b = e.target.closest('[data-cact]');
  if (!b) return false;
  const a = b.dataset.cact;
  const row = b.closest('[data-ck]');
  const k = row && row.dataset.ck;
  if (a === 'up' || a === 'down') {
    const o = catOrder();
    const vis = o.filter((x) => x !== 'cards');
    const j = vis.indexOf(k) + (a === 'up' ? -1 : 1);
    if (j >= 0 && j < vis.length) moveCat(k, vis[j], a === 'down');
    catsChanged();
  } else if (a === 'reset') {
    delete LIB.cats[k];
    applyLib();
    catsChanged();
  } else if (a === 'del') {
    const c = UCATS.find((x) => 'u:' + x.id === k);
    if (!c || !confirm(`Kategorie „${c.name}“ löschen? Vorlagen und Geräte behalten ihre Grundkategorie.`))
      return true;
    UCATS = UCATS.filter((x) => x !== c);
    TPL.forEach((t) => {
      if (t.group === c.id) t.group = '';
    });
    for (const r of Object.values(S.racks)) for (const it of r.items) if (it.group === c.id) it.group = '';
    renderAll();
    catsChanged();
  } else if (a === 'add') {
    const c = { id: 'uc_' + uid(), name: 'Neue Kategorie', color: LIB.presets[0]?.color || '#4797ff' };
    UCATS.push(c);
    catsChanged();
    renderSettings();
    const f = $(`[data-ck="u:${c.id}"] [data-cf=label]`);
    if (f) {
      f.focus();
      f.select();
    }
    return true;
  } else if (a === 'dtadd') {
    const f = $('#dtNew');
    if (!f || !f.value.trim()) {
      toast('Bitte einen Namen eingeben', 'err');
      return true;
    }
    addDevtype(f.value);
    catsChanged();
  } else if (a === 'pkadd') {
    const f = $('#pkNew');
    const name = f && f.value.trim();
    if (!name) {
      toast('Bitte einen Namen eingeben', 'err');
      return true;
    }
    if (!portKinds().some((k) => k.name.toLowerCase() === name.toLowerCase()))
      LIB.portKinds.push({
        id: 'pk_' + uid(),
        name,
        color: CIRC_COLORS[LIB.portKinds.length % CIRC_COLORS.length],
      });
    catsChanged();
  } else if (a === 'pkdel') {
    const id = b.closest('[data-pk]').dataset.pk;
    const k = LIB.portKinds.find((x) => x.id === id);
    if (
      !k ||
      !confirm(`Port-Art „${k.name}“ löschen? Schnittstellen dieser Art werden grau ohne Funktion angezeigt.`)
    )
      return true;
    LIB.portKinds = LIB.portKinds.filter((x) => x !== k);
    catsChanged();
  } else if (a === 'dticon') {
    const d = LIB.devtypes.find((x) => x.id === b.closest('[data-dt]').dataset.dt);
    if (d)
      iconPicker(
        b,
        d.icon || '',
        (k) => {
          d.icon = k;
          applyLib();
          catsChanged();
          renderSettings();
        },
        'Standard-Icon',
      );
    return true;
  } else if (a === 'dtdel') {
    const id = b.closest('[data-dt]').dataset.dt;
    const d = LIB.devtypes.find((x) => x.id === id);
    if (!d || !confirm(`Gerätetyp „${d.name}“ löschen? Geräte dieses Typs werden zu „Sonstiges“.`))
      return true;
    LIB.devtypes = LIB.devtypes.filter((x) => x !== d);
    TPL.forEach((t) => {
      if (t.devtype === id) t.devtype = 'other';
    });
    for (const r of Object.values(S.racks))
      for (const it of r.items) {
        if (it.devtype === id) it.devtype = 'other';
        for (const c of it.cards || []) if (c && c.devtype === id) c.devtype = 'other';
      }
    applyLib();
    catsChanged();
  }
  renderSettings();
  return true;
}
/** Text and colour changes in the categories tab. Returns true if handled. */
function catsInput(e) {
  const t = e.target;
  if (t.id === 'dtNew') {
    if (e.type === 'change' && t.value.trim()) $('[data-cact=dtadd]')?.click();
    return true;
  }
  if (t.id === 'pkNew') {
    if (e.type === 'change' && t.value.trim()) $('[data-cact=pkadd]')?.click();
    return true;
  }
  if (t.dataset.pkf) {
    const k = LIB.portKinds.find((x) => x.id === t.closest('[data-pk]').dataset.pk);
    if (k && t.value.trim()) {
      k[t.dataset.pkf] = t.value.trim();
      catsChanged();
    }
    return true;
  }
  if (t.dataset.dtf) {
    const d = LIB.devtypes.find((x) => x.id === t.closest('[data-dt]').dataset.dt);
    if (d && t.value.trim()) {
      d.name = t.value.trim();
      applyLib();
      catsChanged();
    }
    return true;
  }
  if (!t.dataset.cf) return false;
  const k = t.closest('[data-ck]').dataset.ck;
  const f = t.dataset.cf,
    v = t.value.trim();
  if (k.startsWith('u:')) {
    const c = UCATS.find((x) => 'u:' + x.id === k);
    if (c && v) c[f === 'label' ? 'name' : 'color'] = v;
  } else {
    const o = (LIB.cats[k] = { ...(LIB.cats[k] || {}) });
    o[f] = v && v !== CATS_DEF[k][f] ? v : '';
    if (!o.label && !o.color) delete LIB.cats[k];
    applyLib();
  }
  catsChanged();
  return true;
}
