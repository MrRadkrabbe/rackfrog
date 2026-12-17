/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – excel-export.js
 * Excel export (rack layout sheet, lists, ports, open points, project data for lossless re-import).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
const XL = {
  dev: 'FFFFC000',
  patchL: 'FFD9D9D9',
  patchC: 'FFE2EFDA',
  power: 'FFFCE4D6',
  reserve: 'FFFFFF00',
  umzug: 'FFDDEBF7',
  hdr: 'FF1F2937',
  hersteller: 'FFDDEBF7',
  schaetzung: 'FFFFC000',
  gemessen: 'FFE2EFDA',
};
/** Excel column letter for a column number. */
const colL = (n) => {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};
/* ---- Excel export settings (stored per project in S.settings.excel) ---- */
/** Default Excel export options. */
function excelDefaults() {
  return {
    fontSize: 10.5, // base font size in pt; smaller/larger texts scale with it
    rowHeight: 17, // minimum height of one rack unit row in the layout sheet (pt)
    layout: 'narrow', // 'narrow' = narrow racks, text wraps (taller rows) | 'wide' = wide racks, no wrapping
    power: 'total', // 'total' = one power column | 'circuits' = one column per power circuit (device list, racks)
    rooms: 'separate', // 'separate' = one Excel file per room | 'combined' = one file with a layout sheet per room
    padding: 'subtle', // space above/below texts: subtle | clear
    colW: { name: 30, type: 34, note: 18 }, // column widths (characters) of each rack block
    colorBy: 'row', // row | rack | func | cat | status | none
    intensity: 'strong', // strong | subtle
    sheets: {
      layout: true,
      devices: true,
      racks: true,
      connections: true,
      ports: true,
      cables: true,
      devports: true,
      material: true,
      todos: true,
    },
    cols: { side: true, klima: true, elec: true, note: true }, // columns of each rack block in the layout sheet
    rear: 'mixed', // mixed (one column block, B/F marker) | columns | sheet | omit
    print: 'setup', // none (no page setup) | setup
    paper: 'A3', // A4 | A3
    orientation: 'landscape', // landscape | portrait
    fitWidth: true, // fit all columns on one page width
    header: false, // page header with project name and date
    repeatRows: true, // repeat the header row of list sheets on every page
    sums: 'formula', // formula | values
    freeGrey: false, // grey background for free rack units
    fileName: '{Projekt}', // tokens: {Projekt} {Datum} {Zeit} {Version}
    lang: 'ui', // language of sheet names and texts: ui (as the interface) | de | en
  };
}
/** Excel options of the current project merged with the defaults. */
function excelOpts() {
  const d = excelDefaults(),
    o = (S.settings && S.settings.excel) || {};
  return {
    ...d,
    ...o,
    sheets: { ...d.sheets, ...(o.sheets || {}) },
    cols: { ...d.cols, ...(o.cols || {}) },
    colW: { ...d.colW, ...(o.colW || {}) },
  };
}
/** Builds the export file name from the pattern in the settings. */
function excelFileName(o = excelOpts(), room = null) {
  const now = new Date(),
    p2 = (n) => String(n).padStart(2, '0');
  const name = String(o.fileName || '{Projekt}')
    .replace(/\{Projekt\}/gi, S.name || 'Rackfrog')
    .replace(/\{Datum\}/gi, `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`)
    .replace(/\{Zeit\}/gi, `${p2(now.getHours())}-${p2(now.getMinutes())}`)
    .replace(/\{Version\}/gi, 'v' + APP_VER);
  return safeName(room ? `${name} - ${room.name}` : name) + '.xlsx';
}
/** '#rrggbb' → 'FFRRGGBB' for ExcelJS. */
const argbOf = (hex) =>
  'FF' +
  String(hex || '#4797ff')
    .slice(1, 7)
    .toUpperCase();
/** Colour pairs [header, tint] used for colouring by row, rack or function. */
const XL_PAL = [
  ['FF1D4ED8', 'FFDBEAFE'],
  ['FF15803D', 'FFDCFCE7'],
  ['FF6D28D9', 'FFEDE9FE'],
  ['FF0F766E', 'FFCCFBF1'],
  ['FFB45309', 'FFFEF3C7'],
  ['FFBE123C', 'FFFFE4E6'],
  ['FF0369A1', 'FFE0F2FE'],
  ['FF4D7C0F', 'FFECFCCB'],
];
/** Item fill colours when colouring by status. */
const XL_STATUS = {
  geplant: 'FFBFDBFE',
  bestand: 'FFBBF7D0',
  reserve: 'FFE5E7EB',
  umzug: 'FFDDD6FE',
  rueckbau: 'FFFECACA',
};
/** Mixes two ARGB colours (t = share of b). */
const mix = (a, b, t) => {
  const p = (h) => [2, 4, 6].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a),
    B = p(b);
  return (
    'FF' +
    A.map((v, i) =>
      Math.round(v * (1 - t) + B[i] * t)
        .toString(16)
        .padStart(2, '0'),
    )
      .join('')
      .toUpperCase()
  );
};

/**
 * Builds and downloads the Excel export: the room shown, or – for "all rooms" – one file per room
 * (or one file with a layout sheet per room, option "Räume: eine gemeinsame Datei").
 */
async function exportXlsx() {
  if (typeof ExcelJS === 'undefined') throw Error('ExcelJS nicht geladen');
  const o = excelOpts();
  const rooms = curRoom() ? [curRoom()] : S.rooms.filter((r) => roomRacks(r.id).length);
  if (!rooms.length) return toast('Keine Gestelle zum Exportieren', 'err');
  if (o.rooms === 'combined' || rooms.length === 1)
    await buildXlsx(rooms, o, S.rooms.length > 1 && rooms.length === 1 ? rooms[0] : null);
  else for (const r of rooms) await buildXlsx([r], o, r);
  toast(
    rooms.length > 1 && o.rooms !== 'combined'
      ? `${rooms.length} Excel-Dateien exportiert (je Raum eine)`
      : 'Excel exportiert',
    'ok',
  );
}
/** Builds one workbook with the given rooms and downloads it; fileRoom adds the room to the file name. */
async function buildXlsx(roomList, o, fileRoom) {
  const wb = new ExcelJS.Workbook();
  // aisles / furniture and racks / mounting places of the rooms in this file
  const XA = S.aisles.filter((a) => roomList.some((r) => r.id === a.room));
  const XR = XA.flatMap((a) => a.rows.flatMap((rw) => rw.rackIds.map((id) => S.racks[id]).filter(Boolean)));
  let LA = XA; // aisles of the layout sheet being written
  const XL = o.lang === 'de' || o.lang === 'en' ? o.lang : LANG; // language of this file
  wb.creator = 'Rackfrog ' + APP_VER;
  wb.created = new Date();
  const thin = { style: 'thin', color: { argb: 'FF9CA3AF' } },
    med = { style: 'medium', color: { argb: 'FF111827' } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };
  const fill = (a) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: a } });
  const fac = S.settings.klimaFactor;
  /** Formula cell, or only the value when the user chose "values instead of formulas". */
  const F = (formula, result) => (o.sums === 'formula' ? { formula, result } : result);
  const subtle = o.intensity === 'subtle';
  const byGroup = ['row', 'rack', 'func'].includes(o.colorBy);
  const funcs = [...new Set(XR.map((r) => r.func || ''))];

  /** Header and tint colour of a rack, depending on the colouring mode. */
  const rackColors = (r, rowIdx, rackIdx) => {
    if (!byGroup) return ['FF374151', null];
    const i = o.colorBy === 'row' ? rowIdx : o.colorBy === 'rack' ? rackIdx : funcs.indexOf(r.func || '');
    const [h, t] = XL_PAL[i % XL_PAL.length];
    return [h, subtle ? mix(t, 'FFFFFFFF', 0.55) : t];
  };

  /* ---- Text fitting in the layout sheet ----
     Excel does not grow rows for wrapped text in merged cells, so the needed height is estimated here
     from the text width (Calibri metrics, with a small safety margin). */
  const scale = (+o.fontSize || 10.5) / 10.5;
  const pad = o.padding === 'clear' ? 5 : 1.5; // pt above and below the text
  /** Approximate width of one character in "digit widths" of Calibri 11 pt (= Excel column width unit). */
  const charW = (ch) =>
    /[\s.,:;|!'`il]/.test(ch)
      ? 0.45
      : /[fjrtI()[\]/\-]/.test(ch)
        ? 0.6
        : /[mwMW@%]/.test(ch)
          ? 1.45
          : /[A-ZÄÖÜ0-9#&]/.test(ch)
            ? 1.05
            : 0.92;
  /** Number of lines a text needs in a column of the given width (greedy word wrap). */
  const wrapLines = (text, colWidth, fontPt, bold) => {
    const k = (fontPt / 11) * (bold ? 1.07 : 1);
    const avail = Math.max(1, colWidth - 0.9);
    let lines = 0;
    for (const para of String(text).split('\n')) {
      lines++;
      let cur = 0;
      for (const word of para.split(/(\s+)/)) {
        if (!word) continue;
        const w = [...word].reduce((a, ch) => a + charW(ch), 0) * k;
        if (cur + w <= avail) cur += w;
        else if (/^\s+$/.test(word)) cur = 0;
        else if (w > avail) {
          lines += cur > 0 ? Math.ceil(w / avail) : Math.ceil(w / avail) - 1;
          cur = w % avail;
        } else {
          lines++;
          cur = w;
        }
      }
    }
    return lines;
  };
  /**
   * Sets one common height for rows `from`..`to` (all racks of a row share these Excel rows):
   * the highest need of any text, at least the configured minimum. Text cells are wrapped,
   * left-aligned and vertically centred, so the extra height becomes equal space above and below.
   */
  /** Row ranges waiting for the column widths of the wide layout (filled while a sheet is written). */
  let pendingRows = null;
  /** Width of a text in column-width units (one line, no wrapping). */
  const textWidth = (text, fontPt, bold) =>
    Math.max(
      ...String(text)
        .split('\n')
        .map((l) => [...l].reduce((a, ch) => a + charW(ch), 0)),
    ) *
      (fontPt / 11) *
      (bold ? 1.07 : 1) +
    1.2;
  /**
   * Wide layout: makes the device columns wide enough for the longest text of any device (all racks of the
   * sheet the same width) and the notes column wide enough for its texts, at most about 60 characters.
   */
  const widenColumns = (ws, calls, maxBlocks) => {
    const Wn = Math.max(0.5, o.colW.name / 6),
      Wt = Math.max(0.5, o.colW.type / 6);
    const cells = [];
    let noteW = 8;
    for (const { from, to, blocks } of calls)
      for (const c of blocks)
        for (let r = from; r <= to; r++)
          for (let col = c + 1; col <= c + 16; col++) {
            if (col > c + 12 && col !== c + 16) continue;
            const cell = ws.getCell(r, col);
            if (cell.isMerged && cell.master !== cell) continue;
            const text = cText(cell);
            if (!text) continue;
            const w = textWidth(text, (cell.font?.size || 10.5) * scale, cell.font?.bold);
            if (col === c + 16) {
              noteW = Math.max(noteW, Math.min(w, textWidth('x'.repeat(60), 10.5 * scale)));
              continue;
            }
            let a = 0,
              b = 0,
              k = 0;
            do {
              if (col + k <= c + 6) a++;
              else b++;
              k++;
            } while (cell.isMerged && col + k <= c + 12 && ws.getCell(r, col + k).master === cell);
            cells.push({ a, b, w });
          }
    // at least 10 units per half, 8 % safety margin against font differences between Excel and the estimate
    let fn = 10 / (6 * Wn),
      ft = 10 / (6 * Wt);
    for (const x of cells) x.w *= 1.08;
    for (const x of cells) {
      if (!x.b) fn = Math.max(fn, x.w / (x.a * Wn));
      if (!x.a) ft = Math.max(ft, x.w / (x.b * Wt));
    }
    for (const x of cells)
      if (x.a && x.b) {
        const have = x.a * fn * Wn + x.b * ft * Wt;
        if (have < x.w) {
          fn *= x.w / have;
          ft *= x.w / have;
        }
      }
    for (let bI = 0; bI < maxBlocks; bI++) {
      const c = 3 + bI * BW;
      for (let k = 1; k <= 6; k++) ws.getColumn(c + k).width = Math.round(fn * Wn * 100) / 100;
      for (let k = 7; k <= 12; k++) ws.getColumn(c + k).width = Math.round(ft * Wt * 100) / 100;
      ws.getColumn(c + 16).width = Math.ceil(noteW);
    }
  };
  const fitRowHeights = (ws, from, to, blocks, final) => {
    const wide = o.layout === 'wide';
    if (wide && !final) {
      pendingRows.push({ from, to, blocks });
      return;
    }
    let need = o.rowHeight;
    const noteNeed = [];
    for (const c of blocks)
      for (let col = c + 1; col <= c + 16; col++) {
        if (col > c + 12 && col !== c + 16) continue; // device area and notes only
        for (let r = from; r <= to; r++) {
          const cell = ws.getCell(r, col);
          if (cell.isMerged && cell.master !== cell) continue;
          const text = cText(cell);
          if (!text) continue;
          const isNote = col === c + 16;
          cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: !wide || isNote };
          // width of the (merged) cell = sum of its visible columns; height = number of rows it spans
          let width = 0,
            span = 1,
            k = 0;
          do {
            const column = ws.getColumn(col + k);
            if (!column.hidden) width += column.width || 10;
            k++;
          } while (cell.isMerged && ws.getCell(r, col + k).master === cell);
          if (!width) continue;
          if (cell.isMerged) while (r + span <= to && ws.getCell(r + span, col).master === cell) span++;
          const fs = (cell.font?.size || 10.5) * scale;
          const lines =
            wide && !isNote ? String(text).split('\n').length : wrapLines(text, width, fs, cell.font?.bold);
          const hNeed = (lines * fs * 1.3 + 2 * pad) / span;
          // wide layout: a long note only makes its own rows taller, not every unit of the rack row
          if (wide && isNote) noteNeed.push({ r, span, h: hNeed });
          else need = Math.max(need, hNeed);
        }
      }
    const h = Math.min(409, Math.ceil(need * 2) / 2); // 409 pt is Excel's maximum row height
    for (let r = from; r <= to; r++) ws.getRow(r).height = h;
    for (const x of noteNeed)
      if (x.h > h)
        for (let r = x.r; r < x.r + x.span; r++) ws.getRow(r).height = Math.min(409, Math.ceil(x.h * 2) / 2);
  };

  /* ---- Rack layout sheet(s) ---- */
  const legendGroups = new Map();
  let rackIdx = -1;
  /**
   * Writes one layout sheet.
   * faces: one entry per column block of a rack – null (both sides, B/F marker), 'F' or 'B'.
   */
  /*
   * Layout of one rack block (BW = 18 columns):
   *   +0 B/F | +1 … +12 device area (12 sub-columns, 2 per sixth of 19") | +13 HE | +14 Klima | +15 Elektro | +16 Notes | +17 gap
   * A device occupies the sub-columns of its width position (full, ½, ⅓). The left half of that area holds the
   * name, the right half the type, side by side; both share one fill colour and one strong outline.
   */
  const BW = 18;
  const NEON = 'FFF2FF00';
  const writeLayout = (ws, faces, title) => {
    pendingRows = [];
    writeLayoutSheet(ws, faces, title);
    if (o.layout === 'wide' && pendingRows.length) {
      const maxBlocks = Math.max(1, ...LA.flatMap((a) => a.rows.map((r) => r.rackIds.length))) * faces.length;
      widenColumns(ws, pendingRows, maxBlocks);
      for (const p of pendingRows) fitRowHeights(ws, p.from, p.to, p.blocks, true);
    }
    pendingRows = null;
  };
  const writeLayoutSheet = (ws, faces, title) => {
    const sideLabel = { F: 'Vorderseite', B: 'Rückseite' };
    ws.getColumn(1).width = 6;
    ws.getColumn(2).width = 2;
    const maxBlocks = Math.max(1, ...LA.flatMap((a) => a.rows.map((r) => r.rackIds.length))) * faces.length;
    for (let b = 0; b < maxBlocks; b++) {
      const c = 3 + b * BW;
      ws.getColumn(c).width = 4;
      for (let k = 1; k <= 6; k++) ws.getColumn(c + k).width = Math.max(1, o.colW.name / 6);
      for (let k = 7; k <= 12; k++) ws.getColumn(c + k).width = Math.max(1, o.colW.type / 6);
      [4, 8, 8, o.colW.note, 3].forEach((w, k) => (ws.getColumn(c + 13 + k).width = w));
      // optional columns are hidden (not removed), so formulas and re-import keep working
      if (!o.cols.side) ws.getColumn(c).hidden = true;
      if (!o.cols.klima) ws.getColumn(c + 14).hidden = true;
      if (!o.cols.elec) ws.getColumn(c + 15).hidden = true;
      if (!o.cols.note) ws.getColumn(c + 16).hidden = true;
    }
    let R = 2;
    const sumCells = { e: [], k: [] };
    let gRow = -1;
    rackIdx = -1;
    for (const a of LA) {
      const aTop = R;
      for (const rw of a.rows) {
        const racks = rw.rackIds.map((id) => S.racks[id]).filter(Boolean);
        if (!racks.length) continue;
        gRow++;
        const H = Math.max(...racks.map((r) => r.height));
        const blocks = []; // first column of every rack block in this row (for the row height calculation)
        racks.forEach((r, bIdx) => {
          rackIdx++;
          const [PH, PT] = rackColors(r, gRow, rackIdx);
          if (byGroup) {
            const key =
              o.colorBy === 'row'
                ? `${a.name} · ${rw.name}`
                : o.colorBy === 'rack'
                  ? r.name
                  : r.func || '(ohne Funktion)';
            legendGroups.set(key, [PH, PT]);
          }
          faces.forEach((face, fIdx) => {
            const c = 3 + (bIdx * faces.length + fIdx) * BW;
            blocks.push(c);
            const cBF = c,
              cD0 = c + 1, // first device sub-column
              cD1 = c + 12, // last device sub-column
              cHE = c + 13,
              cK = c + 14,
              cE = c + 15,
              cX = c + 16;
            /** Sub-column range [first, last] for a width position, split into name and type halves. */
            const areaOf = (half) => {
              const [s0, s1] = wspan(half);
              const x0 = cD0 + s0 * 2,
                x1 = c + s1 * 2,
                mid = x0 + (x1 - x0 + 1) / 2;
              return { x0, x1, n1: mid - 1, t0: mid };
            };
            /** Sets a border on one cell. A new style object is used because merged cells share their style. */
            const setBorder = (cell, bd) => {
              cell.style = { ...cell.style, border: bd };
            };
            /** Merges a rectangle if it is larger than one cell. */
            const merge = (t, l, b, rr) => {
              if (b > t || rr > l) ws.mergeCells(t, l, b, rr);
            };
            /** Draws an outline around a rectangle (style per edge), keeping inner cells borderless. */
            const outline = (t, l, b, rr, style, inner) => {
              for (let y = t; y <= b; y++)
                for (let x = l; x <= rr; x++) {
                  const bd = {};
                  if (y === t) bd.top = style;
                  if (y === b) bd.bottom = style;
                  if (x === l) bd.left = style;
                  if (x === rr) bd.right = style;
                  if (inner && x === inner) bd.left = thin;
                  if (inner && x === inner - 1) bd.right = thin;
                  setBorder(ws.getCell(y, x), bd);
                }
            };
            ws.getCell(R, cK).value = 'Last';
            ws.getCell(R, cK).font = { bold: true, size: 9 };
            const rl = (rw.name.match(/\d+/) || [''])[0];
            const faceTxt = face && (faces.length > 1 || title) ? ' – ' + sideLabel[face] : '';
            // mounting places carry form and furniture in brackets, so the table re-import can rebuild them
            const plTxt = isPlace(r) ? ` [${tr(formLabel(r.form), XL)} · ${rackAisle(r)?.name || ''}]` : '';
            ws.getCell(R + 1, cD0).value = isPlace(r)
              ? `${r.name} |  ${r.width}x${r.depth}${plTxt}${r.func ? ' (' + r.func + ')' : ''}${faceTxt}`
              : `${r.name}${rl ? ' R' + rl : ''} |  ${r.width}x${r.depth}${r.func ? ' (' + r.func + ')' : ''}${faceTxt}`;
            ws.mergeCells(R + 1, cD0, R + 1, cD1);
            for (let cc = cBF; cc <= cX; cc++) {
              const x = ws.getCell(R + 1, cc);
              x.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
              x.fill = fill(PH);
              x.border = box;
              x.alignment = { vertical: 'middle' };
            }
            ws.getRow(R + 1).height = Math.max(18, Math.round(o.rowHeight * 1.4));
            ws.getCell(R + 1, cBF).value = 'B/F';
            ws.getCell(R + 1, cHE).value = 'HE'; // marks the sub-column layout for the re-import
            ws.getCell(R + 1, cK).value = 'Klima';
            ws.getCell(R + 1, cE).value = 'Elektro';
            ws.getCell(R + 1, cX).value = 'Ziele / Notiz';
            const rowOf = (u) => R + 2 + (H - u);
            const freeFill = o.freeGrey ? 'FFE5E7EB' : PT;
            for (let u = H; u >= 1; u--) {
              const rr = rowOf(u);
              const x = ws.getCell(rr, cHE);
              x.value = u <= r.height ? u : null;
              x.alignment = { horizontal: 'center', vertical: 'middle' };
              x.font = { size: 9, color: { argb: 'FF4B5563' } };
              for (let cc = cBF; cc <= cE; cc++) {
                const y = ws.getCell(rr, cc);
                const inDev = cc >= cD0 && cc <= cD1;
                // empty units: only a frame per half, no lines between the sub-columns
                y.border = inDev
                  ? {
                      top: thin,
                      bottom: thin,
                      ...(cc === cD0 || cc === cD0 + 6 ? { left: thin } : {}),
                      ...(cc === cD1 || cc === cD0 + 5 ? { right: thin } : {}),
                    }
                  : box;
                const fc =
                  cc === cK || cc === cE ? (PT ? mix(PT, 'FFFFFFFF', 0.5) : null) : inDev ? freeFill : PT;
                if (fc) y.fill = fill(fc);
              }
              ws.getRow(rr).height = o.rowHeight;
            }
            /** Fill colour of an item according to the colouring mode (null = no fill). */
            const itemFill = (it, base) => {
              if (it.isNew && it.cat !== 'blank') return NEON;
              if (it.cat === 'blank') return S.settings.blankStyle === 'transparent' ? null : 'FFF1F2F4';
              if (o.colorBy === 'none') return null;
              if (o.colorBy === 'status') {
                const sc = XL_STATUS[it.status] || XL_STATUS.geplant;
                return subtle ? mix(sc, 'FFFFFFFF', 0.5) : sc;
              }
              if (o.colorBy === 'cat' && groupOf(it)) base = argbOf(groupOf(it).color); // own category = own colour group
              if (!base) return PT;
              if (o.colorBy === 'cat') return subtle ? mix(base, 'FFFFFFFF', 0.5) : base;
              return mix(base, PT, subtle ? 0.6 : it.cat === 'patch' ? 0.2 : 0.4);
            };
            /** Base colour of an item by category / connector (before mixing with the rack colour). */
            const baseOf = (it) => {
              const pp = portsOf(it);
              const fib = (pp['LC Duplex'] || 0) + (pp['SC Duplex'] || 0) + (pp['E2000'] || 0);
              if (it.status === 'reserve') return 'FFD9D9D9';
              if (it.status === 'umzug') return 'FFD9D2E9';
              if (it.cat === 'patch')
                return it.panel === 'breakout'
                  ? 'FF92D050'
                  : (pp['RJ45'] || 0) > fib
                    ? 'FF9DC3E6'
                    : 'FFFFE066';
              if (it.cat === 'power') return 'FFF8CBAD';
              if (it.cat === 'cable' || it.cat === 'blank') return null;
              return 'FFFFC000';
            };
            const items = [...r.items]
              .filter((x) => !face || x.side === face)
              .sort(
                (x, y) =>
                  y.u - x.u ||
                  (x.side === y.side ? 0 : x.side === 'F' ? -1 : 1) ||
                  wspan(x.half)[0] - wspan(y.half)[0],
              );
            const used = {}; // row -> Set of occupied sixths
            const isFree = (t, b, s0, s1) => {
              for (let y = t; y <= b; y++)
                for (let s = s0; s < s1; s++) if (used[y] && used[y].has(s)) return false;
              return true;
            };
            const occupy = (t, b, s0, s1) => {
              for (let y = t; y <= b; y++)
                for (let s = s0; s < s1; s++) (used[y] = used[y] || new Set()).add(s);
            };
            const byTop = new Map(); // top row -> items (for power and notes of devices sharing units)
            const notesAt = (row) => {
              if (!byTop.has(row)) byTop.set(row, { items: [], notes: [] });
              return byTop.get(row);
            };
            for (const it of items) {
              const top = rowOf(it.u + it.h - 1),
                bot = rowOf(it.u);
              if (top < R + 2 || bot > R + 1 + H) continue;
              const [s0, s1] = wspan(it.half);
              if (!isFree(top, bot, s0, s1)) {
                notesAt(top).notes.push(`${it.side}: ${it.name}`);
                continue;
              }
              occupy(top, bot, s0, s1);
              const ar = areaOf(it.half);
              ws.getCell(top, cBF).value = it.side;
              ws.getCell(top, cBF).alignment = { horizontal: 'center', vertical: 'top' };
              const isBlank = it.cat === 'blank';
              const strong =
                isBlank && S.settings.blankStyle === 'transparent'
                  ? { style: 'dashed', color: { argb: 'FF9CA3AF' } }
                  : med;
              if (it.frame) {
                // card frame: frame row on top, one row per card below (name area: card, type area: card type)
                const ff = itemFill(it, 'FFFFC000'),
                  fcd = ff && ff !== NEON ? mix(ff, 'FFFFFFFF', 0.45) : ff;
                for (let rr = top; rr <= bot; rr++) {
                  merge(rr, ar.x0, rr, ar.n1);
                  merge(rr, ar.t0, rr, ar.x1);
                  for (let x = ar.x0; x <= ar.x1; x++) {
                    const fx = rr === top ? ff : fcd;
                    if (fx) ws.getCell(rr, x).fill = fill(fx);
                    const bd = {};
                    if (rr === top) bd.top = med;
                    if (rr === bot) bd.bottom = med;
                    if (x === ar.x0) bd.left = med;
                    if (x === ar.x1) bd.right = med;
                    if (x === ar.t0) bd.left = thin;
                    if (x === ar.n1) bd.right = thin;
                    setBorder(ws.getCell(rr, x), bd);
                  }
                }
                ws.getCell(top, ar.x0).value = it.name;
                ws.getCell(top, ar.x0).font = { bold: true };
                ws.getCell(top, ar.t0).value = it.type || 'Karten-Frame';
                ws.getCell(top, ar.t0).font = { italic: true };
                {
                  const ec = ws.getCell(top, cE),
                    kc = ws.getCell(top, cK);
                  if (it.fElec != null) {
                    ec.value = it.fElec;
                    if (it.fKlimaAuto) kc.value = F(`${colL(cE)}${top}*${fac}`, it.fElec * fac);
                  }
                  if (!it.fKlimaAuto && it.fKlima != null) kc.value = it.fKlima;
                }
                const cards = it.cards.map((cd, k) => (cd ? { c: cd, k } : null)).filter(Boolean);
                const avail = bot - top;
                const groups = [];
                if (avail > 0) {
                  if (cards.length <= avail) cards.forEach((x) => groups.push([x]));
                  else {
                    cards.slice(0, avail - 1).forEach((x) => groups.push([x]));
                    groups.push(cards.slice(avail - 1));
                  }
                }
                groups.forEach((g, gi) => {
                  const rr = top + 1 + gi;
                  const a0 = g[0].k + 1,
                    b0 = g[g.length - 1].k + 1;
                  const L2 = g.map((x) => x.c);
                  ws.getCell(rr, ar.x0).value =
                    `└ Slot ${a0 === b0 ? a0 : a0 + '–' + b0}: ${L2.map((x) => x.name).join(' / ')}`;
                  ws.getCell(rr, ar.x0).font = { size: 9, bold: true };
                  ws.getCell(rr, ar.t0).value =
                    L2.map((x) => x.type)
                      .filter(Boolean)
                      .join(' / ') || null;
                  ws.getCell(rr, ar.t0).font = { size: 9, italic: true, color: { argb: 'FF4B5563' } };
                  const es = L2.map((x) => x.elec),
                    def = es.filter((x) => x != null),
                    sum = def.reduce((q, w) => q + w, 0);
                  const ec = ws.getCell(rr, cE),
                    kc = ws.getCell(rr, cK);
                  if (def.length) ec.value = def.length > 1 ? F(def.join('+'), sum) : sum;
                  else ec.value = '?';
                  if (L2.every((x) => x.klimaAuto) && def.length)
                    kc.value = F(`${colL(cE)}${rr}*${fac}`, sum * fac);
                  else {
                    const ks = L2.map((x) => klimaOf(x)).filter((x) => x != null);
                    if (ks.length)
                      kc.value =
                        ks.length > 1
                          ? F(
                              ks.map((v) => Math.round(v * 10) / 10).join('+'),
                              ks.reduce((q, w) => q + w, 0),
                            )
                          : ks[0];
                  }
                  const sf = XL[L2[0].src];
                  if (sf && def.length) {
                    ec.fill = fill(sf);
                    kc.fill = fill(sf);
                  }
                  const nx = ws.getCell(rr, cX);
                  nx.value = ['Teil von ' + it.name, ...L2.map((x) => x.note).filter(Boolean)].join(' · ');
                  nx.font = { size: 8, italic: true, color: { argb: 'FF6B7280' } };
                });
                const extraC = avail > 0 ? '' : cards.map((x) => `Slot ${x.k + 1}: ${x.c.name}`).join(', ');
                notesAt(top).notes.push(
                  ...[
                    it.isNew ? 'Neu in der Planung' : '',
                    `Karten-Frame · ${cards.length}/${it.slots} Slots belegt (Karten in den Zeilen darunter)`,
                    extraC,
                    it.status === 'umzug' ? 'Umzug → ' + it.moveTo : '',
                    it.note,
                  ].filter(Boolean),
                );
                continue;
              }
              // normal device / patch panel / cable / blank: name area + type area side by side
              merge(top, ar.x0, bot, ar.n1);
              merge(top, ar.t0, bot, ar.x1);
              const f = itemFill(it, baseOf(it));
              for (let y = top; y <= bot; y++)
                for (let x = ar.x0; x <= ar.x1; x++) if (f) ws.getCell(y, x).fill = fill(f);
              outline(top, ar.x0, bot, ar.x1, strong, ar.t0);
              const nc = ws.getCell(top, ar.x0),
                tc = ws.getCell(top, ar.t0);
              nc.value = it.name;
              tc.value =
                it.cat === 'patch'
                  ? it.subShow === 'label' && it.type
                    ? it.type + ' · ' + patchDesc(it)
                    : patchDesc(it)
                  : it.type || null;
              // name bold, type / model italic; blank panels and cable management italic and grey
              const strike = it.status === 'rueckbau';
              nc.font = { bold: true, strike };
              tc.font = { italic: true, strike };
              if (it.cat === 'cable' || isBlank)
                nc.font = { italic: true, strike, color: { argb: 'FF6B7280' } };
              if (isBlank) tc.font = { italic: true, strike, color: { argb: 'FF9CA3AF' } };
              notesAt(top).items.push(it);
              notesAt(top).notes.push(
                ...[
                  it.isNew ? 'Neu in der Planung' : '',
                  it.cat === 'patch' ? targetsTxt(it) : '',
                  it.status === 'umzug' ? 'Umzug → ' + it.moveTo : '',
                  it.note,
                ].filter(Boolean),
              );
            }
            // power and notes per top row (devices sharing units are summed)
            for (const [top, g] of byTop) {
              const els = g.items;
              if (els.length) {
                const e = els.reduce((s, x) => (x.elec != null ? s + x.elec : s), 0),
                  hasE = els.some((x) => x.elec != null);
                const ec = ws.getCell(top, cE),
                  kc = ws.getCell(top, cK);
                const multi = els.length > 1;
                if (hasE)
                  ec.value =
                    multi && els.every((x) => x.elec != null) ? F(els.map((x) => x.elec).join('+'), e) : e;
                else if (els.some((x) => ACTIVE.has(x.cat) && x.status !== 'reserve')) ec.value = '?';
                if (els.every((x) => x.klimaAuto) && hasE) kc.value = F(`${colL(cE)}${top}*${fac}`, e * fac);
                else {
                  const kls = els.map(klimaOf);
                  if (multi && kls.every((x) => x != null))
                    kc.value = F(
                      kls.map((v) => Math.round(v * 10) / 10).join('+'),
                      kls.reduce((q, w) => q + w, 0),
                    );
                  else {
                    const kv = kls.reduce((s, k) => (k != null ? s + k : s), 0);
                    if (kv) kc.value = kv;
                  }
                }
                const sf = XL[els[0].src];
                if (sf && (hasE || kc.value)) {
                  ec.fill = fill(sf);
                  kc.fill = fill(sf);
                }
              }
              if (g.notes.length) {
                const x = ws.getCell(top, cX);
                x.value = [cText(x), ...g.notes].filter(Boolean).join(' · ');
                x.font = { size: 8, color: { argb: 'FF4B5563' } };
                if (els.some((i) => i.isNew && i.cat !== 'blank')) x.fill = fill(NEON);
              }
            }
            // full-depth devices mounted on the other side (only shown when the sides are split)
            if (face)
              for (const it of r.items.filter((x) => x.side !== face && x.full)) {
                const top = rowOf(it.u + it.h - 1),
                  bot = rowOf(it.u);
                const [s0, s1] = wspan(it.half);
                if (top < R + 2 || bot > R + 1 + H || !isFree(top, bot, s0, s1)) continue;
                occupy(top, bot, s0, s1);
                const ar = areaOf(it.half);
                merge(top, ar.x0, bot, ar.x1);
                const x = ws.getCell(top, ar.x0);
                x.value = `(${it.name} – volle Tiefe, ${sideLabel[it.side]})`;
                x.font = { italic: true, size: 9, color: { argb: 'FF6B7280' } };
              }
            const sr = R + 2 + H;
            const first = R + 2,
              last = sr - 1;
            const sk = ws.getCell(sr, cK),
              se = ws.getCell(sr, cE);
            const inFace = (x) => !face || x.side === face;
            const se0 = r.items.filter(inFace).reduce((q, x) => q + (x.elec || 0), 0);
            const sk0 = r.items.filter(inFace).reduce((q, x) => q + (klimaOf(x) || 0), 0);
            sk.value = F(`SUM(${colL(cK)}${first}:${colL(cK)}${last})`, Math.round(sk0));
            se.value = F(`SUM(${colL(cE)}${first}:${colL(cE)}${last})`, Math.round(se0));
            for (const x of [sk, se]) {
              x.font = { bold: true };
              x.border = { top: med, bottom: med, left: thin, right: thin };
              x.numFmt = '#,##0';
            }
            sumCells.k.push([`${colL(cK)}${sr}`, sk0]);
            sumCells.e.push([`${colL(cE)}${sr}`, se0]);
            for (let rr = first; rr <= last; rr++) {
              ws.getCell(rr, cK).numFmt = '#,##0';
              ws.getCell(rr, cE).numFmt = '#,##0';
            }
          });
        });
        fitRowHeights(ws, R + 2, R + 1 + H, blocks);
        R = R + 2 + H + 1 + 3;
      }
      if (R - 1 > aTop) {
        ws.mergeCells(aTop, 1, R - 4, 1);
        const ac = ws.getCell(aTop, 1);
        ac.value = a.name.toUpperCase();
        ac.alignment = { textRotation: 90, vertical: 'middle', horizontal: 'center' };
        ac.font = { bold: true, size: 14, color: { argb: a.type === 'warm' ? 'FFC2410C' : 'FF1D4ED8' } };
        ac.fill = fill(a.type === 'warm' ? 'FFFDE8E1' : 'FFE0EDFF');
      }
    }
    // totals and legend
    R += 1;
    const tot = (list) =>
      list.length ? F(list.map((x) => x[0]).join('+'), Math.round(list.reduce((q, x) => q + x[1], 0))) : 0;
    ws.getCell(R, 12).value = 'Gesamtlast Klima:';
    ws.getCell(R, 14).value = tot(sumCells.k);
    ws.getCell(R, 15).value = 'W';
    ws.getCell(R + 1, 12).value = 'Gesamtlast Elektro:';
    ws.getCell(R + 1, 14).value = tot(sumCells.e);
    ws.getCell(R + 1, 15).value = 'W';
    [ws.getCell(R, 14), ws.getCell(R + 1, 14)].forEach((x) => {
      x.numFmt = '#,##0';
      x.font = { bold: true };
    });
    [
      ['hersteller', 'Herstellerangabe'],
      ['schaetzung', 'Schätzung'],
      ['gemessen', 'gemessene Werte'],
    ].forEach(([k, l], i) => {
      const x = ws.getCell(R + i, 19);
      x.value = l;
      x.fill = fill(XL[k]);
      x.border = box;
    });
    ws.getCell(R + 3, 19).value =
      `Klima = ${String(fac).replace('.', ',')} × Elektro (sofern nicht abweichend angegeben)`;
    ws.getCell(R + 3, 19).font = { italic: true, size: 9 };
    const legend =
      o.colorBy === 'status'
        ? Object.entries(XL_STATUS).map(([k, c]) => [subtle ? mix(c, 'FFFFFFFF', 0.5) : c, STATUS[k]])
        : o.colorBy === 'none'
          ? []
          : [
              ['FFFFE066', 'LWL (OS2) – gelb'],
              ['FF9DC3E6', 'Kupfer RJ45 – blau'],
              ['FF92D050', 'MPO / Breakout-Kassetten – grün'],
              ['FFFFC000', 'aktive Geräte'],
              ...(o.colorBy === 'cat'
                ? UCATS.filter((c) => XR.some((r) => r.items.some((it) => it.group === c.id))).map((c) => [
                    subtle ? mix(argbOf(c.color), 'FFFFFFFF', 0.5) : argbOf(c.color),
                    c.name,
                  ])
                : []),
            ];
    legend.forEach(([c, l], i) => {
      const x = ws.getCell(R + i, 22);
      x.value = l;
      x.fill = fill(c);
      x.border = box;
    });
    [...legendGroups.entries()].forEach(([name, [h, t]], i) => {
      const x = ws.getCell(R + 5 + i, 4);
      x.value = name;
      x.fill = fill(t);
      x.font = { bold: true, color: { argb: h } };
    });
  };
  if (o.sheets.layout)
    for (const room of roomList) {
      LA = XA.filter((a) => a.room === room.id);
      if (!LA.length) continue;
      // one room per file keeps the classic sheet name (re-import); several rooms get their room name
      const base = roomList.length > 1 ? sheetName(room.name, wb) : 'Gestellplanung';
      const view = { views: [{ state: 'frozen', xSplit: 1, zoomScale: 85 }] };
      legendGroups.clear();
      if (o.rear === 'sheet') {
        writeLayout(wb.addWorksheet(base, view), ['F'], true);
        legendGroups.clear();
        writeLayout(wb.addWorksheet(sheetName(base + ' Rückseite', wb), view), ['B'], true);
      } else {
        const faces = o.rear === 'columns' ? ['F', 'B'] : o.rear === 'omit' ? ['F'] : [null];
        writeLayout(wb.addWorksheet(base, view), faces, false);
      }
    }
  LA = XA;

  // power per circuit: one column per circuit name (option "Elektro je Kreis"), otherwise the total
  const byCirc = o.power === 'circuits';
  const circNames = byCirc ? [...new Set(XR.flatMap((r) => circuitsOf(r).map((c) => c.name)))] : [];
  /** Share of a device's load per circuit name (evenly over its supplies). */
  const circShare = (it, r) => {
    const out = Object.fromEntries(circNames.map((n) => [n, null]));
    const e = it.frame ? it.elec : it.elec;
    if (e == null) return out;
    const ps = psusOf(it, r);
    for (const p of ps) {
      const n = circuitsOf(r).find((c) => c.id === p.c)?.name;
      if (n != null) out[n] = Math.round(((out[n] || 0) + e / ps.length) * 10) / 10;
    }
    return out;
  };
  const gl = wb.addWorksheet('Geräteliste', { views: [{ state: 'frozen', ySplit: 1 }] });
  gl.columns = [
    ['Raum', 16],
    ['Gang / Möbel', 16],
    ['Reihe', 10],
    ['Gestell', 14],
    ['Funktion', 22],
    ['HE von', 7],
    ['HE bis', 7],
    ['Höhe HE', 8],
    ['Seite', 7],
    ['Breite', 10],
    ['Volle Tiefe', 10],
    ['Name', 32],
    ['Typ / Patchfeld', 36],
    ['Hersteller', 20],
    ['Gerätetyp', 18],
    ['Kategorie', 14],
    ['Status', 13],
    ['Umzug nach', 11],
    ['Bauart', 10],
    ['LC Duplex', 9],
    ['RJ45', 7],
    ['MPO8', 7],
    ['SM-Fasern', 9],
    ['Ziele', 40],
    ['Medium', 14],
    ...(byCirc ? circNames.map((n) => ['Elektro ' + n + ' W', 11]) : [['Elektro W', 10]]),
    ['Netzteile', 10],
    ['Klima W', 10],
    ['Wertquelle', 15],
    ['Luftstrom', 14],
    ['Schnittstellen', 40],
    ['Notiz', 40],
  ].map(([header, width]) => ({ header, width }));
  for (const a of XA)
    for (const rw of a.rows)
      for (const id of rw.rackIds) {
        const r = S.racks[id];
        if (!r) continue;
        for (const it of [...r.items].sort((x, y) => y.u - x.u)) {
          const p = portsOf(it);
          gl.addRow([
            aisleRoom(a)?.name || '',
            a.name,
            rw.name,
            r.name,
            r.func,
            it.u,
            it.u + it.h - 1,
            it.h,
            it.side === 'F' ? 'Vorne' : 'Hinten',
            posTxt(it.half),
            it.full ? 'ja' : 'nein',
            it.name,
            it.cat === 'patch' ? patchDesc(it) : it.type,
            it.vendor || '',
            ACTIVE.has(it.cat) ? DEVTYPES[it.devtype] || '' : '',
            catLabel(it),
            STATUS[it.status],
            it.status === 'umzug' ? it.moveTo : '',
            it.cat === 'patch' ? panelName(it.panel) : '',
            p['LC Duplex'] || null,
            p['RJ45'] || null,
            p['MPO8'] || null,
            fibersOf(it) || null,
            targetsTxt(it),
            it.cat === 'patch' ? mediaOf(it).join(', ') || it.media || '' : '',
            ...(byCirc ? Object.values(circShare(it, r)) : [it.frame ? it.fElec : it.elec]),
            it.elec != null && it.cat !== 'patch' && it.cat !== 'blank' ? psuText(it, r) : '',
            it.frame
              ? it.fKlimaAuto
                ? it.fElec == null
                  ? null
                  : Math.round(it.fElec * S.settings.klimaFactor * 10) / 10
                : it.fKlima
              : klimaOf(it) != null
                ? Math.round(klimaOf(it) * 10) / 10
                : null,
            SRC[it.src] || '',
            ACTIVE.has(it.cat) ? AIRFLOW[it.airflow] : '',
            nicText(it),
            it.frame
              ? ['Karten-Frame: Leistung = Grundlast, Karten in eigenen Zeilen', it.note]
                  .filter(Boolean)
                  .join(' · ')
              : it.note,
          ]);
          if (it.frame)
            it.cards.forEach((c, k) => {
              if (!c) return;
              const row = gl.addRow([
                aisleRoom(a)?.name || '',
                a.name,
                rw.name,
                r.name,
                r.func,
                null,
                null,
                null,
                it.side === 'F' ? 'Vorne' : 'Hinten',
                'Karte',
                '',
                `└ Slot ${k + 1}: ${c.name}`,
                c.type,
                c.vendor || '',
                '',
                'Karte',
                STATUS[c.status],
                '',
                '',
                null,
                null,
                null,
                null,
                '',
                '',
                ...(byCirc ? circNames.map(() => null) : [c.elec]),
                '',
                klimaOf(c) != null ? Math.round(klimaOf(c) * 10) / 10 : null,
                SRC[c.src] || '',
                '',
                nicText(c),
                ['Teil von Frame ' + it.name, c.note].filter(Boolean).join(' · '),
              ]);
              row.font = { size: 10, color: { argb: 'FF374151' } };
              row._cardRow = true;
            });
        }
      }
  styleTable(gl);
  const racks = XR;
  const gs = wb.addWorksheet('Gestelle', { views: [{ state: 'frozen', ySplit: 1 }] });
  gs.columns = [
    ['Raum', 16],
    ['Gang / Möbel', 16],
    ['Reihe', 10],
    ['Gestell', 14],
    ['Funktion', 24],
    ['Breite cm', 10],
    ['Tiefe cm', 10],
    ['Höhe HE', 9],
    ['HE belegt', 10],
    ['HE frei', 9],
    ['Elektro W', 11],
    ['Klima W', 11],
    ['Grenzwert W', 12],
    ['Auslastung %', 13],
    ['LC Duplex', 10],
    ['RJ45', 8],
    ['MPO8', 8],
    ['SM-Fasern', 10],
    ['Offene Punkte', 13],
    ...circNames.flatMap((n) => [
      ['Kreis ' + n + ' normal W', 13],
      ['Kreis ' + n + ' bei Ausfall W', 15],
      ['Kreis ' + n + ' Grenzwert W', 14],
    ]),
  ].map(([header, width]) => ({ header, width }));
  for (const a of XA)
    for (const rw of a.rows)
      for (const id of rw.rackIds) {
        const r = S.racks[id];
        if (!r) continue;
        const s = rackStats(r);
        gs.addRow([
          aisleRoom(a)?.name || '',
          a.name,
          rw.name,
          r.name,
          r.func,
          r.width,
          r.depth,
          r.height,
          s.used,
          s.free,
          Math.round(s.e),
          Math.round(s.k),
          r.maxW,
          r.maxW ? Math.round((s.e / r.maxW) * 1000) / 10 : null,
          s.ports['LC Duplex'] || null,
          s.ports['RJ45'] || null,
          s.ports['MPO8'] || null,
          s.fib || null,
          S.todos.filter((t) => t.rack === r.id && !t.done).length || null,
          ...(byCirc
            ? (() => {
                const cst = circuitStats(r);
                return circNames.flatMap((n) => {
                  const x = cst.find((y) => y.c.name === n);
                  return x
                    ? [Math.round(x.normal), Math.round(x.worst), x.c.maxW ?? null]
                    : [null, null, null];
                });
              })()
            : []),
        ]);
      }
  styleTable(gs);
  const vb = wb.addWorksheet('Verbindungen', { views: [{ state: 'frozen', ySplit: 1 }] });
  vb.columns = [
    ['Von', 14],
    ['Nach', 22],
    ['LC Duplex', 10],
    ['RJ45', 8],
    ['MPO8', 8],
    ['SM-Fasern', 10],
    ['Gegenstelle', 22],
    ['Gegenseite', 30],
  ].map(([header, width]) => ({ header, width }));
  for (const c of connections().sort(
    (x, y) =>
      rackNo(S.racks[x.a]) - rackNo(S.racks[y.a]) ||
      String(x.target).localeCompare(y.target, 'de', { numeric: true }),
  ))
    vb.addRow([
      S.racks[c.a].name,
      c.target,
      c.counts['LC Duplex'] || null,
      c.counts['RJ45'] || null,
      c.counts['MPO8'] || null,
      c.fibers || null,
      STATE_TXT[c.state][0],
      c.state === 'diff' ? countsTxt(c.rev.counts) : '',
    ]);
  styleTable(vb);
  const pt = wb.addWorksheet('Ports', { views: [{ state: 'frozen', ySplit: 1 }] });
  pt.columns = [
    ['Gang', 14],
    ['Reihe', 9],
    ['Gestell', 13],
    ['Patchfeld', 34],
    ['HE', 6],
    ['Seite', 7],
    ['Bauart', 10],
    ['Block/Kassette', 13],
    ['Gruppe', 8],
    ['Port', 6],
    ['Stecker', 11],
    ['Ziel', 22],
    ['Status', 20],
    ['Kabel', 12],
    ['Gegenstelle', 34],
  ].map(([header, width]) => ({ header, width }));
  // patch cable and far end of a panel port
  const cabOf = (it, port) => {
    const c = cableAt(it.id, port);
    if (!c) return ['', ''];
    const o = endInfo(sameEnd(c.a, { item: it.id, port }) ? c.b : c.a) || {};
    return [c.no, `${o.dev || ''} ${o.name || ''}`.trim()];
  };
  for (const a of XA)
    for (const rw of a.rows)
      for (const id of rw.rackIds) {
        const r = S.racks[id];
        if (!r) continue;
        for (const it of [...r.items].filter((i) => i.cat === 'patch').sort((x, y) => y.u - x.u)) {
          const base = [
            a.name,
            rw.name,
            r.name,
            it.name,
            it.u,
            it.side === 'F' ? 'Vorne' : 'Hinten',
            panelName(it.panel),
          ];
          if (it.panel === 'block')
            it.segs.forEach((sg, i) => {
              if (!sg.conn) return;
              for (let p = 1; p <= 6; p++)
                pt.addRow([
                  ...base,
                  'B' + (i + 1),
                  '',
                  p,
                  sg.conn === 'CAT' ? 'RJ45' : 'LC Duplex',
                  sg.target,
                  PSTATUS[segSt(sg)].l,
                  ...cabOf(it, `${i}:${p - 1}`),
                ]);
            });
          else if (it.panel === 'breakout')
            it.segs.forEach((sg, i) => {
              if (!sg.conn) return;
              for (let g = 0; g < 3; g++) {
                pt.addRow([
                  ...base,
                  'K' + (i + 1),
                  'G' + (g + 1),
                  'MPO',
                  'MPO8',
                  sg.target,
                  PSTATUS[segSt(sg, g)].l,
                  ...cabOf(it, `${i}:${g}:mpo`),
                ]);
                for (let p = 1; p <= 4; p++)
                  pt.addRow([
                    ...base,
                    'K' + (i + 1),
                    'G' + (g + 1),
                    p,
                    'LC Duplex',
                    sg.target,
                    PSTATUS[segSt(sg, g)].l,
                    ...cabOf(it, `${i}:${g}:${p - 1}`),
                  ]);
              }
            });
          else {
            let nr = 1;
            it.segs.forEach((sg, i) => {
              if (!sg.conn) return;
              for (let p = 0; p < (+sg.n || 0); p++)
                pt.addRow([
                  ...base,
                  'S' + (i + 1),
                  '',
                  nr++,
                  (CONN[sg.conn]?.l || sg.conn) +
                    (sg.conn === 'XLR' ? ' ' + (sg.xlr === 'M' ? 'Male' : 'Female') : ''),
                  sg.target,
                  PSTATUS[segSt(sg)].l,
                  ...cabOf(it, `${i}:${p}`),
                ]);
            });
          }
        }
      }
  styleTable(pt);
  writeCableSheets(wb, XA);
  const op = wb.addWorksheet('Offene Punkte', { views: [{ state: 'frozen', ySplit: 1 }] });
  op.columns = [
    ['Erledigt', 9],
    ['Gestell', 14],
    ['Gerät', 30],
    ['Punkt', 60],
    ['Quelle', 10],
  ].map(([header, width]) => ({ header, width }));
  for (const t of S.todos) {
    const f = t.item ? findItem(t.item) : null;
    op.addRow([
      t.done ? 'ja' : '',
      S.racks[t.rack]?.name || '',
      f ? f.item.name : '',
      t.text,
      t.src === 'import' ? 'Import' : 'manuell',
    ]);
  }
  styleTable(op);
  const hid = wb.addWorksheet('_rackfrog', { state: 'veryHidden' });
  const json = JSON.stringify({ ...S, vendors: VEN, ucats: UCATS, library: LIB });
  for (let i = 0; i < json.length; i += 30000) hid.addRow([json.slice(i, i + 30000)]);
  // sheets the user switched off
  const SHEET_KEYS = {
    Geräteliste: 'devices',
    Gestelle: 'racks',
    Verbindungen: 'connections',
    Ports: 'ports',
    Kabelliste: 'cables',
    'Geräte-Ports': 'devports',
    Material: 'material',
    'Offene Punkte': 'todos',
  };
  for (const [name, key] of Object.entries(SHEET_KEYS)) {
    const sh = wb.getWorksheet(name);
    if (sh && !o.sheets[key]) wb.removeWorksheet(sh.id);
  }
  // fonts: every size scales with the chosen base size (scale is defined above)
  wb.eachSheet((sh) => {
    if (sh.name === '_rackfrog') return;
    sh.eachRow({ includeEmpty: false }, (row) =>
      row.eachCell({ includeEmpty: false }, (c) => {
        // Assign a NEW style object: ExcelJS shares style objects between cells, so scaling a shared font
        // in place multiplied the size once per cell (cause of Excel's "repair" message in v0.4).
        const f = c.font || {};
        c.style = {
          ...c.style,
          font: { ...f, name: 'Calibri', size: Math.round((f.size || 10.5) * scale * 2) / 2 },
        };
      }),
    );
    // page setup for printing (or none at all: "nur Excel")
    if (o.print === 'setup') {
      sh.pageSetup = {
        paperSize: o.paper === 'A4' ? 9 : 8,
        orientation: o.orientation === 'portrait' ? 'portrait' : 'landscape',
        fitToPage: !!o.fitWidth,
        fitToWidth: o.fitWidth ? 1 : undefined,
        fitToHeight: o.fitWidth ? 0 : undefined,
        margins: { left: 0.4, right: 0.4, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
      };
      if (o.repeatRows && !/^Gestellplanung/.test(sh.name)) sh.pageSetup.printTitlesRow = '1:1';
      if (o.header) {
        const now = new Date().toLocaleDateString(LOCALE());
        sh.headerFooter = {
          oddHeader: `&L${(S.name || 'Rackfrog').replace(/&/g, '&&')} – ${sh.name}&R${now}`,
          oddFooter: '&RSeite &P von &N',
        };
      }
    } else sh.pageSetup = {};
  });
  if (XL === 'en') translateWorkbook(wb, (s) => tr(s, 'en'));
  const buf = await wb.xlsx.writeBuffer();
  download(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    excelFileName(o, fileRoom),
  );
}
/**
 * Translates sheet names, texts and page headers of a workbook (Excel language English, or back to German
 * before an import). The hidden project sheet is left alone; formulas and numbers stay as they are.
 */
function translateWorkbook(wb, fn) {
  const used = new Set();
  wb.eachSheet((ws) => {
    if (ws.name.startsWith('_')) return;
    let n = String(fn(ws.name))
      .replace(/[[\]:*?/\\]/g, '-')
      .slice(0, 31);
    if (used.has(n.toLowerCase())) n = ws.name;
    used.add(n.toLowerCase());
    ws.name = n;
    const hf = ws.headerFooter;
    if (hf && hf.oddFooter) hf.oddFooter = fn(hf.oddFooter);
    ws.eachRow({ includeEmpty: false }, (row) =>
      row.eachCell({ includeEmpty: false }, (c) => {
        if (c.isMerged && c.master !== c) return;
        const v = c.value;
        if (typeof v === 'string') {
          const t = fn(v);
          if (t !== v) c.value = t;
        } else if (v && Array.isArray(v.richText)) {
          c.value = { richText: v.richText.map((r) => ({ ...r, text: fn(r.text) })) };
        }
      }),
    );
  });
}
/** True if a workbook looks like an English Rackfrog export (sheet names or the "RU" column marker). */
function isEnglishWorkbook(wb) {
  const names = ['Rack layout', 'Rack layout rear', 'Device list', 'Racks', 'Connections', 'Open items'];
  let en = false;
  wb.eachSheet((ws) => {
    if (names.includes(ws.name)) en = true;
  });
  if (en) return true;
  wb.eachSheet((ws) => {
    if (en || ws.name.startsWith('_')) return;
    const maxR = Math.min(ws.rowCount, 60),
      maxC = Math.min(ws.columnCount, 200);
    for (let r = 1; r <= maxR && !en; r++)
      for (let c = 1; c <= maxC; c++)
        if (cText(ws.getCell(r, c)) === 'B/F' && cText(ws.getCell(r, c + 13)) === 'RU') {
          en = true;
          break;
        }
  });
  return en;
}
/** Valid, unique worksheet name (max. 31 characters, no []:*?/\). */
function sheetName(name, wb) {
  let n = String(name || 'Raum')
    .replace(/[[\]:*?/\\]/g, '-')
    .slice(0, 31);
  let i = 2;
  while (wb.getWorksheet(n)) n = String(name).slice(0, 27) + ' (' + i++ + ')';
  return n;
}
/** Header style for list sheets. */
function styleTable(ws) {
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
  h.height = 20;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };
  ws.eachRow((row, i) => {
    if (i > 1 && i % 2 === 0)
      row.eachCell(
        { includeEmpty: true },
        (c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } }),
      );
  });
}

/** Sheets of the cabling: cable list, device ports (with transceivers) and material. */
function writeCableSheets(wb, XA) {
  const rackIds = [];
  for (const a of XA) for (const rw of a.rows) for (const id of rw.rackIds) if (S.racks[id]) rackIds.push(id);
  const inExport = new Set(rackIds);
  const kindName = (k) => portKinds().find((x) => x.id === k)?.name || '';
  // cable list
  const kl = wb.addWorksheet('Kabelliste', { views: [{ state: 'frozen', ySplit: 1 }] });
  kl.columns = [
    ['Kabelnr.', 12],
    ['Typ', 18],
    ['Länge (m)', 10],
    ['Status', 11],
    ['Von Gestell', 14],
    ['Von Gerät', 28],
    ['Von HE', 7],
    ['Von Port', 14],
    ['Nach Gestell', 14],
    ['Nach Gerät', 28],
    ['Nach HE', 7],
    ['Nach Port', 14],
    ['Funktion', 14],
    ['Notiz', 24],
  ].map(([header, width]) => ({ header, width }));
  const cs = cablesOf()
    .filter((c) => {
      const f = findItem(c.a.item),
        g = findItem(c.b.item);
      return (f && inExport.has(f.rack.id)) || (g && inExport.has(g.rack.id));
    })
    .sort((x, y) => String(x.no).localeCompare(String(y.no), 'de', { numeric: true }));
  for (const c of cs) {
    const a = endInfo(c.a) || {},
      b = endInfo(c.b) || {};
    kl.addRow([
      c.no,
      CABLE_TYPES[c.type]?.l || c.type,
      +c.len > 0 ? +c.len : null,
      CABLE_ST[c.st] || '',
      a.rack?.name || '',
      a.dev || '',
      a.it?.u ?? null,
      a.name || '',
      b.rack?.name || '',
      b.dev || '',
      b.it?.u ?? null,
      b.name || '',
      kindName(a.kind || b.kind),
      c.note || '',
    ]);
  }
  styleTable(kl);
  // device ports
  const dp = wb.addWorksheet('Geräte-Ports', { views: [{ state: 'frozen', ySplit: 1 }] });
  dp.columns = [
    ['Gestell', 14],
    ['Gerät', 28],
    ['HE', 6],
    ['Port', 14],
    ['Bauform', 10],
    ['Funktion', 14],
    ['Transceiver', 20],
    ['Geschwindigkeit', 14],
    ['Portstatus', 11],
    ['Kabel', 12],
    ['Gegenstelle', 34],
    ['Notiz', 24],
  ].map(([header, width]) => ({ header, width }));
  for (const id of rackIds) {
    const r = S.racks[id];
    for (const it of [...r.items].filter((i) => i.cat !== 'patch').sort((x, y) => y.u - x.u))
      for (const p of devPorts(it)) {
        const c = cableAt(it.id, p.key);
        const o = c ? endInfo(sameEnd(c.a, { item: it.id, port: p.key }) ? c.b : c.a) || {} : null;
        const t = TX_TYPES[p.tx];
        dp.addRow([
          r.name,
          it.name,
          it.u,
          p.name,
          p.form,
          kindName(p.kind),
          p.tx || '',
          t ? (t.bo ? `${t.speed}G (${t.bo.n}× ${t.bo.speed}G)` : `${t.speed}G`) : '',
          PORT_ST[p.st] || '',
          c ? c.no : '',
          o ? `${o.dev || ''} ${o.name || ''}`.trim() : '',
          p.note || '',
        ]);
      }
  }
  styleTable(dp);
  // material
  const m = materialList();
  const ma = wb.addWorksheet('Material', { views: [{ state: 'frozen', ySplit: 1 }] });
  ma.columns = [
    ['Art', 14],
    ['Bezeichnung', 26],
    ['Länge (m)', 10],
    ['Stecker', 10],
    ['Anzahl', 9],
  ].map(([header, width]) => ({ header, width }));
  for (const x of m.cables) ma.addRow(['Patchkabel', x.label, x.len, CABLE_TYPES[x.type]?.conn || '', x.n]);
  for (const x of m.txs) ma.addRow(['Transceiver', x.tx, null, x.conn, x.n]);
  styleTable(ma);
}
