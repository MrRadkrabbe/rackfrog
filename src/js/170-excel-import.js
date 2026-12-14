/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – excel-import.js
 * Excel import: reading the rack layout sheet, patch descriptions, panel type keywords.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
$('#fileXlsx').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await f.arrayBuffer());
    // English exports are translated back first, so the reader only needs to know the German layout
    if (isEnglishWorkbook(wb)) translateWorkbook(wb, trBack);
    const hid = wb.getWorksheet('_rackfrog') || wb.getWorksheet('_gestellplan'); // '_gestellplan' = exports up to v0.1
    if (hid) {
      const txt = [];
      hid.eachRow((r) => {
        const v = r.getCell(1).value;
        if (typeof v === 'string') txt.push(v);
      });
      try {
        const p = JSON.parse(txt.join(''));
        if (p.aisles) {
          modal(
            'Rackfrog-Export erkannt',
            `<p>Die Datei <b>${esc(f.name)}</b> wurde mit dieser App exportiert und enthält das vollständige Projekt (Blöcke, Ziele, Umzüge, offene Punkte …).</p><p>Soll das Projekt verlustfrei wiederhergestellt werden?</p>`,
            [
              {
                label: 'Tabellenlayout neu einlesen',
                fn: () => {
                  setTimeout(() => chooseSheet(wb, f.name), 0);
                },
              },
              {
                label: 'Projekt wiederherstellen',
                primary: true,
                fn: () => {
                  absorbExtras(p);
                  beginNewProject(); // restored as a new project, nothing is overwritten
                  S = p;
                  migrate(S);
                  UI.room = S.rooms[0]?.id || null;
                  STARTED = false;
                  startDone();
                  persist();
                  toast('Projekt wiederhergestellt', 'ok');
                },
              },
            ],
          );
          return;
        }
      } catch (err) {
        console.warn(err);
      }
    }
    chooseSheet(wb, f.name);
  } catch (err) {
    console.error(err);
    toast('Import fehlgeschlagen: ' + err.message, 'err');
  }
};
/** Lets the user pick the worksheet to import (or restore a Rackfrog export). */
function chooseSheet(wb, fname) {
  const found = [];
  wb.eachSheet((ws) => {
    if (ws.name.startsWith('_')) return;
    const hs = findHeaders(ws);
    if (hs.length) found.push({ ws, n: hs.length });
  });
  if (!found.length) {
    toast('Keine Gestelle gefunden (erwartet: Kopfzeile „Gestell …“)', 'err');
    return;
  }
  const pref =
    found.find((x) => /gestelle\s*neu/i.test(x.ws.name)) ||
    found.find((x) => /gestellplanung/i.test(x.ws.name)) ||
    found[0];
  let pick = pref.ws.name,
    mode = 'replace';
  const body = `<p style="color:var(--text2);margin-top:0">${esc(fname)} – Tabellenblatt mit der Gestellplanung:</p>
    <div id="sheetOpts">${found.map((x) => `<div class="opt ${x === pref ? 'on' : ''}" data-s="${esc(x.ws.name)}">${ic('file')}<div><b>${esc(x.ws.name)}</b><div class="s">${x.n} Gestelle erkannt</div></div></div>`).join('')}</div>
    <h4 style="font-size:11px;text-transform:uppercase;color:var(--text3);letter-spacing:.8px;margin:16px 0 8px">Import-Modus</h4>
    <div class="seg full" id="modeSeg"><button data-m="replace" class="on">Projekt ersetzen</button><button data-m="append">Zum Projekt hinzufügen</button></div>
    <p style="color:var(--text3);font-size:12px;margin-bottom:0">Gefundene Unstimmigkeiten (Höhe, Nummerierung, Fasern, fehlende Leistung, Umzüge, offene Fragen …) werden anschließend im Import-Assistenten Schritt für Schritt abgearbeitet.</p>`;
  const bg = modal('Excel importieren', body, [
    { label: 'Abbrechen' },
    {
      label: 'Importieren',
      primary: true,
      fn: () => {
        const wsI = wb.getWorksheet(pick);
        const go = (e2k) => {
          IMP_E2K = e2k;
          try {
            // Rackfrog exports carry a hidden project sheet; their layout follows strict rules (see parseSheet)
            const ownExport = !!(wb.getWorksheet('_rackfrog') || wb.getWorksheet('_gestellplan'));
            // Rackfrog 0.4.1+ exports use sub-columns per rack; they are converted to the classic layout first
            const temp = [];
            const prep = (sh) => {
              if (!ownExport || !isSubcolumnLayout(sh)) return sh;
              const t = convertSubcolumnLayout(wb, sh);
              temp.push(t);
              return t;
            };
            let res = parseSheet(prep(wsI), { ownExport });
            const rearWs = ownExport && wb.getWorksheet('Gestellplanung Rückseite');
            if (rearWs && rearWs !== wsI)
              res = mergeRearRacks(res, parseSheet(prep(rearWs), { ownExport, rear: true }));
            temp.forEach((t) => wb.removeWorksheet(t.id));
            // mounting places (functional rooms) become furniture in a functional room
            const fx = furnishImport(res);
            const roomName = importRoomName(pick, fname);
            if (STARTED) commit();
            else {
              // imported from the start page: always a new project
              beginNewProject();
              S = blankProject();
            }
            if (mode === 'replace' || !STARTED) {
              S.aisles = res.aisles;
              S.racks = res.racks;
              S.rooms =
                fx && !res.aisles.length ? [{ id: 'room_' + uid(), name: roomName, kind: 'func' }] : [];
              ensureRooms(S);
              UI.room = (fx ? addImportedFurniture(fx.furn, roomName) : S.rooms[0]).id;
              S.name = fname.replace(/\.xlsx?m?$/i, '');
              S.todos = [];
              S.issues = res.issues;
              S.connAck = {};
            } else {
              // added to the rack room shown (or the first rack room)
              let target = curRoom()?.kind === 'rack' ? curRoom() : S.rooms.find((r) => r.kind === 'rack');
              if (!target && res.aisles.length) {
                target = { id: 'room_' + uid(), name: trf('Geräteraum'), kind: 'rack' };
                S.rooms.push(target);
              }
              res.aisles.forEach((a) => (a.room = target.id));
              S.aisles.push(...res.aisles);
              Object.assign(S.racks, res.racks);
              if (fx) UI.room = addImportedFurniture(fx.furn, roomName).id;
              S.issues = [...S.issues.filter((i) => i.status === 'open'), ...res.issues];
            }
            markStarted();
            UI.sel = null;
            UI.hl = null;
            UI.view = 'racks';
            renderAll();
            const ni = Object.values(res.racks).reduce((a, r) => a + r.items.length, 0);
            toast(`${Object.keys(res.racks).length} Gestelle, ${ni} Einträge importiert`, 'ok');
            if (res.issues.length) setTimeout(() => openWizard(), 250);
          } catch (err) {
            console.error(err);
            toast('Import fehlgeschlagen: ' + err.message, 'err');
          }
        };
        const ex = sheetE2K(wsI);
        if (ex.length) setTimeout(() => askE2K(ex, go), 0);
        else go(1);
      },
    },
  ]);
  bg.querySelector('#sheetOpts').onclick = (e) => {
    const o = e.target.closest('.opt');
    if (!o) return;
    pick = o.dataset.s;
    $$('.opt', bg).forEach((x) => x.classList.toggle('on', x === o));
  };
  bg.querySelector('#modeSeg').onclick = (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    mode = b.dataset.m;
    $$('#modeSeg button', bg).forEach((x) => x.classList.toggle('on', x === b));
  };
}
/** Text value of an Excel cell. */
function cText(cell) {
  let v = cell.value;
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v.richText) v = v.richText.map((t) => t.text).join('');
    else if (v.text != null) v = v.text;
    else if ('result' in v) v = v.result ?? '';
    else if (v instanceof Date) v = v.toLocaleDateString();
    else v = '';
  }
  return String(v).replace(/ /g, ' ').trim();
}
/** Cell text only if the cell is not part of a merge started elsewhere. */
function own(cell) {
  return cell.isMerged && cell.master && cell.master.address !== cell.address ? '' : cText(cell);
}
/** Formula of an Excel cell (if any). */
function cFormula(cell) {
  const v = cell.value;
  return v && typeof v === 'object' && (v.formula || v.sharedFormula)
    ? String(v.formula || v.sharedFormula)
    : null;
}
/** Numeric value of an Excel cell (evaluates simple formulas). */
function cNum(ws, cell, depth = 0) {
  const v = cell.value;
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const m = v
      .replace(/ /g, '')
      .trim()
      .match(/^(\d+(?:[.,]\d+)?)/);
    return m ? parseFloat(m[1].replace(',', '.')) : null;
  }
  if (typeof v === 'object') {
    if (typeof v.result === 'number') return v.result;
    const f = cFormula(cell);
    if (f && depth < 4) return evalFormula(ws, f, depth);
  }
  return null;
}
/** Evaluates simple arithmetic formulas. */
function evalFormula(ws, f, depth) {
  let expr = f.replace(/^=/, '');
  if (/SUM\(/i.test(expr)) return null;
  expr = expr.replace(/\$?([A-Z]{1,3})\$?(\d+)/g, (m, c, r) => {
    const n = cNum(ws, ws.getCell(c + r), depth + 1);
    return n == null ? 'NaN' : '(' + n + ')';
  });
  if (!/^[\d\s+\-*/().,NaN]+$/.test(expr)) return null;
  try {
    const r = Function('"use strict";return (' + expr.replace(/,/g, '.') + ')')();
    return isFinite(r) ? r : null;
  } catch (e) {
    return null;
  }
}
/** Fill colour key of a cell. */
function fillKey(cell) {
  const f = cell.fill;
  if (!f || f.type !== 'pattern' || !f.fgColor) return '';
  const c = f.fgColor;
  if (c.argb) return c.argb.toUpperCase().slice(-6) === 'FFFFFF' ? '' : c.argb.toUpperCase();
  if (c.theme != null) {
    if (c.theme === 0 && !c.tint) return '';
    return 'th' + c.theme + '_' + (c.tint || 0).toFixed(1);
  }
  return '';
}
/** True if a cell has a border on a side. */
const hasB = (cell, side) => !!(cell.border && cell.border[side] && cell.border[side].style);
/** Header of a mounting place in a Rackfrog export: "AP1-H1 |  60x30 [Tischhutze schräg · Regietisch] (func)". */
const PLACE_HDR_RE = /^(.+?)\s*\|\s*(\d+)\s*[x×]\s*(\d+)\s*(?:\[([^\]]*)\])?\s*(?:\((.*)\))?\s*$/;
const RACK_RE = /^((?:Gestell|Rack)\s*\d+)\s*(R\s*\d+)?\s*(?:\|\s*(\d+)\s*[x×]\s*(\d+))?\s*(?:\((.*)\))?/i;
/** Locates rack header blocks in the sheet. */
function findHeaders(ws) {
  const hs = [];
  const maxR = Math.min(ws.rowCount, 2000),
    maxC = Math.min(ws.columnCount, 400);
  for (let r = 1; r <= maxR; r++) {
    const row = ws.getRow(r);
    for (let c = 2; c <= maxC; c++) {
      const t = cText(row.getCell(c));
      if (!t) continue;
      const left = cText(row.getCell(c - 1)).toUpperCase();
      const isG = /^(?:Gestell|Rack)\s*\d+/i.test(t),
        isBF = left === 'B/F',
        isK = cText(row.getCell(c + 3)) === 'Klima' && t !== 'B/F' && t.length > 1;
      if (!(isG || isBF || isK)) continue;
      let ok = false;
      // racks lower than their neighbours in the same row start with empty unit rows (e.g. desk housings)
      for (let k = 1; k <= (isBF ? 61 : 3); k++) {
        const v = ws.getCell(r + k, c + 2).value;
        if (typeof v === 'number') {
          ok = true;
          break;
        }
        if (k > 3 && v != null && v !== '') break; // only empty unit rows above a lower rack
      }
      if (ok) hs.push({ r, c, t });
    }
  }
  return hs;
}
/** List of merged cell ranges. */
function mergeMap(ws) {
  const list = [];
  for (const m of (ws.model && ws.model.merges) || []) {
    const [a, b] = m.split(':');
    const A = ws.getCell(a),
      B = ws.getCell(b);
    list.push({ top: A.row, left: A.col, bottom: B.row, right: B.col });
  }
  return list;
}
/* ---- Import keywords for patch panel types ----
   Built-in names are always recognised. Users can add their own abbreviations
   (menu ⋮ → Einstellungen → Import), e.g. the short forms used in their Excel lists.
   The abbreviations are stored in the browser and in the template backup. */
const LS_ALIAS = 'rackfrog.importAliases.v1';
const PANEL_WORDS = {
  block: ['Modulares Blocksystem', 'Blocksystem'],
  generic: ['Generisches Patchfeld 19"', 'Generisches Patchfeld'],
  breakout: ['Breakout-Kassettenträger (MPO)', 'Breakout-Kassettenträger', 'Kassettenträger'],
};
let IMPORT_ALIASES = { block: '', generic: '', breakout: '' };
/** User abbreviations for one patch panel type. */
const aliasList = (k) =>
  String(IMPORT_ALIASES[k] || '')
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean);
/** Escapes text for a RegExp. */
const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Detects the patch panel type from the beginning of a text and returns {panel, len}.
 * Recognised: built-in names, the user's import abbreviations and the project's own type labels.
 */
function panelFromText(t) {
  t = String(t || '').trim();
  let best = null;
  for (const k of ['block', 'generic', 'breakout']) {
    const own = S && S.settings && S.settings.panelLabels && String(S.settings.panelLabels[k] || '').trim();
    for (const w of [...PANEL_WORDS[k], ...aliasList(k), ...(own ? [own] : [])]) {
      const m = t.match(new RegExp('^' + reEsc(w) + '(?![A-Za-z0-9ÄÖÜäöüß])', 'i'));
      if (m && (!best || m[0].length > best.len)) best = { panel: k, len: m[0].length };
    }
  }
  return best;
}
/**
 * Splits "own label · panel description" (patch type column of a Rackfrog export with a label shown)
 * into label and description; plain descriptions return an empty label.
 */
function splitPatchLabel(t) {
  const parts = String(t || '').split(/\s+·\s+/);
  for (let i = 1; i < parts.length; i++) {
    const desc = parts.slice(i).join(' · ');
    if (panelFromText(desc) || /\d+\s*x\s*(LCDU|SCDU|MPO|CAT|LC|SC|RJ45)/i.test(desc))
      return { label: parts.slice(0, i).join(' · '), desc };
  }
  return { label: '', desc: String(t || '') };
}
/** Guesses the item category from name and type. */
function classify(name, type) {
  const s = name + ' ' + type;
  if (/kabel(durch)?f(ü|ue)hrung|b(ü|ue)rstenleiste/i.test(name)) return 'cable';
  if (/netz-?ap|\bNAG\b|\bPDU\b|\bUSV\b|steckdosenleiste|stromverteil/i.test(s)) return 'power';
  if (/blind/i.test(name)) return 'blank';
  if (
    /patch|breakout|\bLWL-PF\b|\bCAT-PF\b|\d+\s*x\s*(LCDU|SCDU|MPO|CAT|LC|SC|RJ45)/i.test(s) ||
    panelFromText(type)
  )
    return 'patch';
  if (/switch|leaf|spine|router|gateway|\bKVM\b/i.test(s)) return 'network';
  if (/server|\bPC\b|client|workstation|srv/i.test(s)) return 'server';
  return 'device';
}
/* Patch panel from Excel text: type, segments with targets, fibre plausibility */
/** Parses an Excel patch description into panel type, segments and targets. */
function parsePatchCell(name, type) {
  const T = (type || '').trim(),
    N = (name || '').trim();
  const issues = [];
  const pf = panelFromText(T);
  let panel = pf ? pf.panel : /MPO/i.test(T) || /^Breakout/i.test(N) ? 'breakout' : 'generic';
  const up = T.toUpperCase();
  const conn = /MPO/.test(up)
    ? 'MPO'
    : /SCDU/.test(up)
      ? 'SCDU'
      : /LCDU/.test(up)
        ? 'LCDU'
        : /CAT|RJ45/.test(up)
          ? 'CAT'
          : /E2000/.test(up)
            ? 'E2000'
            : /LWL-PF/.test(up)
              ? 'LCDU'
              : /CAT-PF/.test(up)
                ? 'CAT'
                : 'LCDU';
  // Targets from the item name
  let core = N.replace(/^(LWL|CAT)-Patch\s*(\(SMF\))?\s*/i, '')
    .replace(/^Breakout\s*/i, '')
    .trim();
  let label = '';
  const pm = core.match(/^(.*?)\s*(\([^()]*\))\s*$/);
  if (pm && (/G\s*\d|\//.test(pm[1]) || !pm[1])) {
    core = pm[1].trim();
    label = pm[2];
  }
  let targets = core
    ? core
        .split(/\s*\/\s*/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  targets = targets.map((t, i) => {
    if (/^\d{1,2}$/.test(t) && i > 0 && /^G/i.test(targets[i - 1])) return 'G' + t.padStart(2, '0');
    return t;
  });
  // Counts from the type text (outside parentheses)
  const body = (pf ? T.slice(pf.len) : T).replace(/\([^)]*\)/g, '');
  const je = /\bje\b/i.test(body);
  const counts = [...body.matchAll(/(\d+)\s*x\s*([A-Za-zÄÖÜäöü]*)?\s*([A-Za-z]+)?/gi)].map((m) => ({
    n: +m[1],
    w: (m[2] || '') + ' ' + (m[3] || ''),
  }));
  const wConn = (w) => {
    const u = String(w || '')
      .toUpperCase()
      .trim();
    return /MPO/.test(u)
      ? 'MPO'
      : /\bSC/.test(u)
        ? 'SCDU'
        : /\bLC/.test(u)
          ? 'LCDU'
          : /CAT|RJ/.test(u)
            ? 'CAT'
            : /\bE\b|E2000/.test(u)
              ? 'E2000'
              : /BNC/.test(u)
                ? 'BNC'
                : /XLR/.test(u)
                  ? 'XLR'
                  : null;
  };
  counts.forEach((c) => (c.conn = wConn(c.w)));
  const subLabels = counts.map((c) => {
    const m = c.w.match(/\b(Amber|Blue|Blau|Rot|Red|Gelb|Grün)\b/i);
    return m ? m[1] : '';
  });
  if (counts.length > 1 && counts.length !== targets.length && /&/.test(core)) {
    targets = core.split(/\s*[\/&]\s*/).filter(Boolean);
  }
  let segs = [];
  if (panel === 'breakout') {
    const mpo = (T.match(/(\d+)\s*x\s*MPO/i) || [])[1];
    const lc = (T.match(/(\d+)\s*x\s*LCDU/i) || [])[1];
    const cass = mpo ? Math.ceil(+mpo / 3) : lc ? Math.ceil(+lc / 12) : 0;
    const tgt = targets.join(' / ') + (label && !targets.length ? label : '');
    segs = Array.from({ length: cass }, () => ({ conn: 'CASS', n: 12, target: tgt || core }));
    if (mpo && +mpo % 3) issues.push(`${mpo}× MPO ergibt keine ganzen Kassetten (3 MPO je Kassette)`);
  } else {
    let raw = [];
    if (!counts.length) {
      raw = [];
    } else if (je && targets.length > 1) raw = targets.map((t) => ({ n: counts[0].n, target: t }));
    else if (counts.length === targets.length)
      raw = counts.map((c, i) => ({ n: c.n, target: targets[i], conn: c.conn }));
    else if (counts.length === 1 && !targets.length)
      raw = [{ n: counts[0].n, target: '', conn: counts[0].conn }];
    else if (counts.length > 1 && targets.length <= 1)
      raw = counts.map((c, i) => ({
        n: c.n,
        conn: c.conn,
        target: [targets[0] || '', subLabels[i]].filter(Boolean).join(' '),
      }));
    else if (counts.length === 1 && targets.length > 1) {
      const n = counts[0].n;
      if (n % targets.length === 0) raw = targets.map((t) => ({ n: n / targets.length, target: t }));
      else {
        raw = [{ n, target: targets.join(' / ') }];
        issues.push(`${n} Ports lassen sich nicht gleichmäßig auf ${targets.join(', ')} verteilen`);
      }
    } else {
      raw = counts.map((c, i) => ({ n: c.n, conn: c.conn, target: targets[i] || targets[0] || '' }));
      issues.push('Anzahl der Ziele und Portangaben passen nicht zusammen');
    }
    if (IMP_E2K === 2)
      raw.forEach((x) => {
        if ((x.conn || conn) === 'E2000') x.n *= 2;
      });
    if (panel === 'block') {
      for (const s of raw) {
        const b = Math.ceil(s.n / 6);
        if (s.n % 6) issues.push(`${s.n} Ports sind keine ganzen 6er-Blöcke (aufgerundet auf ${b} Blöcke)`);
        for (let i = 0; i < b; i++) segs.push({ conn, n: 6, target: s.target });
      }
    } else segs = raw.map((s) => ({ conn: s.conn || conn, n: s.n, target: s.target }));
  }
  // Plausibility of fibre/port numbers in parentheses
  const br = [...T.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  let check = null;
  if (br.length) {
    const b = br.join(' ');
    const nums = [...b.matchAll(/(\d+)/g)].map((m) => +m[1]);
    const bjE = /\bje\b/i.test(b);
    let val = nums.reduce((a, x) => a + x, 0);
    if (bjE)
      val = nums[0] * Math.max(1, segs.length && panel !== 'block' ? segs.length : targets.length || 1);
    const tmp = { cat: 'patch', panel, segs };
    const ports = portsOf(tmp);
    const fib = fibersOf(tmp);
    if (panel === 'breakout') {
      if (/LCDU/i.test(b) && val !== (ports['LC Duplex'] || 0))
        check = { kind: 'LCDU', excel: val, calc: ports['LC Duplex'] || 0 };
    } else if (conn === 'CAT') {
      const p = ports['RJ45'] || 0;
      if (val && val !== p) check = { kind: 'Ports', excel: val, calc: p };
    } else if (CONN[conn]?.f) {
      if (val && val !== fib) check = { kind: 'Fasern', excel: val, calc: fib };
    }
  }
  return { panel, segs, issues, check, label };
}
/**
 * Rear column blocks/sheets of a split Rackfrog export are read as separate racks first.
 * This moves their devices into the front rack of the same name and removes the rear copies.
 * `extra` is an optional second parse result (the "Gestellplanung Rückseite" sheet).
 */
function mergeRearRacks(res, extra) {
  const all = extra ? [...Object.values(res.racks), ...Object.values(extra.racks)] : Object.values(res.racks);
  const front = new Map(all.filter((r) => !r._rear).map((r) => [r.name, r]));
  const gone = new Set();
  for (const r of all.filter((x) => x._rear)) {
    const f = front.get(r.name);
    if (!f) continue;
    for (const it of r.items) if (!f.items.some((o) => occ(o, it))) f.items.push(it);
    f.height = Math.max(f.height, r.height);
    gone.add(r.id);
  }
  const racks = {};
  for (const r of all) if (!gone.has(r.id)) racks[r.id] = r;
  for (const r of Object.values(racks)) delete r._rear;
  const aisles = [...res.aisles, ...((extra && extra.aisles) || [])];
  for (const a of aisles) for (const rw of a.rows) rw.rackIds = rw.rackIds.filter((id) => racks[id]);
  const keep = aisles.filter((a) => (a.rows = a.rows.filter((rw) => rw.rackIds.length)).length);
  const issues = [...res.issues, ...((extra && extra.issues) || [])].filter((i) => !gone.has(i.rack));
  return { aisles: keep, racks, issues };
}
/** True if a sheet uses the sub-column layout of Rackfrog 0.4.1+ ("B/F" and "HE" 13 columns apart in a header row). */
function isSubcolumnLayout(ws) {
  const maxR = Math.min(ws.rowCount, 400),
    maxC = Math.min(ws.columnCount, 600);
  for (let r = 1; r <= maxR; r++)
    for (let c = 1; c <= maxC; c++)
      if (cText(ws.getCell(r, c)) === 'B/F' && cText(ws.getCell(r, c + 13)) === 'HE') return true;
  return false;
}
/**
 * Converts a sheet in the sub-column layout (rack block = B/F, 12 device sub-columns, HE, Klima, Elektro, Notes)
 * into the classic layout read by parseSheet (B/F, Name, Typ, HE, Klima, Elektro, Notes) in a temporary
 * worksheet. Partial-width devices sharing units become "A | B" with explicit positions in the notes
 * ("½L", "⅓M", …). Returns the temporary worksheet; the caller removes it.
 */
function convertSubcolumnLayout(wb, src) {
  const dst = wb.addWorksheet('rfconv' + Math.random().toString(36).slice(2, 8));
  for (const m of mergeMap(src))
    if (m.left === 1) {
      dst.getCell(m.top, 1).value = src.getCell(m.top, 1).value;
      if (m.bottom > m.top) dst.mergeCells(m.top, 1, m.bottom, 1);
    }
  const heads = [];
  const maxR = Math.min(src.rowCount, 4000),
    maxC = Math.min(src.columnCount, 600);
  for (let r = 1; r <= maxR; r++)
    for (let c = 1; c <= maxC; c++)
      if (cText(src.getCell(r, c)) === 'B/F' && cText(src.getCell(r, c + 13)) === 'HE') heads.push({ r, c });
  const cols = [...new Set(heads.map((h) => h.c))].sort((a, b) => a - b);
  const POS = { L: '½L', R: '½R', T1: '⅓L', T2: '⅓M', T3: '⅓R' };
  const isMaster = (cell) => (cell.isMerged ? cell.master === cell : cText(cell) !== '');
  /** Formula references to the source Elektro column are moved to the classic Elektro column. */
  const moveRefs = (v, from, to) => {
    if (!v || typeof v !== 'object' || !v.formula) return v;
    return {
      ...v,
      formula: v.formula.replace(new RegExp('\\b' + colL(from) + '(\\d+)', 'g'), colL(to) + '$1'),
    };
  };
  for (const { r, c } of heads) {
    const c2 = 3 + cols.indexOf(c) * 8;
    dst.getCell(r, c2).value = 'B/F';
    dst.getCell(r, c2 + 1).value = src.getCell(r, c + 1).value;
    dst.getCell(r, c2 + 4).value = 'Klima';
    dst.getCell(r, c2 + 5).value = 'Elektro';
    dst.getCell(r, c2 + 6).value = 'Ziele / Notiz';
    let seenNum = false;
    for (let rr = r + 1; rr <= r + 80; rr++) {
      const he = src.getCell(rr, c + 13).value;
      if (typeof he === 'number') seenNum = true;
      else if (seenNum) break;
      dst.getCell(rr, c2 + 3).value = he;
      dst.getCell(rr, c2).value = src.getCell(rr, c).value;
      dst.getCell(rr, c2 + 4).value = moveRefs(src.getCell(rr, c + 14).value, c + 15, c2 + 5);
      dst.getCell(rr, c2 + 5).value = src.getCell(rr, c + 15).value;
      let note = cText(src.getCell(rr, c + 16));
      // device areas starting in this row (a name area followed by its type area of the same size)
      const areas = [];
      for (let x = c + 1; x <= c + 12; x++) {
        const cell = src.getCell(rr, x);
        if (!isMaster(cell)) continue;
        let x1 = x,
          y1 = rr;
        if (cell.isMerged) {
          while (x1 + 1 <= c + 12 && src.getCell(rr, x1 + 1).master === cell) x1++;
          while (src.getCell(y1 + 1, x).isMerged && src.getCell(y1 + 1, x).master === cell) y1++;
        }
        areas.push({ x0: x, x1, y1, cell });
        x = x1;
      }
      const devs = [];
      for (let k = 0; k < areas.length; k++) {
        const A = areas[k],
          N = areas[k + 1];
        const B = N && N.x0 === A.x1 + 1 && N.y1 === A.y1 && N.x1 - N.x0 === A.x1 - A.x0 ? N : null;
        if (B) k++;
        const s0 = (A.x0 - (c + 1)) / 2,
          s1 = ((B || A).x1 - c) / 2;
        const half = s1 - s0 >= 6 ? null : s1 - s0 === 3 ? (s0 === 0 ? 'L' : 'R') : 'T' + (s0 / 2 + 1);
        devs.push({
          name: cText(A.cell),
          type: B ? cText(B.cell) : '',
          half,
          y1: A.y1,
          border: A.cell.border,
          isNew: !!(A.cell.fill && A.cell.fill.fgColor && A.cell.fill.fgColor.argb === 'FFF2FF00'), // neon = new
        });
      }
      for (const d of devs.filter((x) => !x.half)) {
        const n = dst.getCell(rr, c2 + 1);
        if (d.name) n.value = d.name;
        if (d.type) dst.getCell(rr, c2 + 2).value = d.type;
        if (d.border) n.border = d.border; // card frames: inner rows have no separating lines
        if (d.y1 > rr) {
          dst.mergeCells(rr, c2 + 1, d.y1, c2 + 1);
          dst.mergeCells(rr, c2 + 2, d.y1, c2 + 2);
        }
      }
      const part = devs.filter((x) => x.half && x.name);
      if (part.length) {
        dst.getCell(rr, c2 + 1).value = part.map((d) => d.name).join(' | ');
        dst.getCell(rr, c2 + 2).value = part.map((d) => d.type || '–').join(' | ');
        note = [part.map((d) => POS[d.half] + (d.isNew ? '!' : '')).join(' | '), note]
          .filter(Boolean)
          .join(' · ');
        // a line around the shared name cell ends the devices here (no card-frame continuation)
        dst.getCell(rr, c2 + 1).border = { top: { style: 'thin' }, bottom: { style: 'thin' } };
        const y1 = Math.max(...part.map((d) => d.y1));
        if (y1 > rr) {
          dst.mergeCells(rr, c2 + 1, y1, c2 + 1);
          dst.mergeCells(rr, c2 + 2, y1, c2 + 2);
        }
      }
      if (note) dst.getCell(rr, c2 + 6).value = note;
    }
  }
  return dst;
}
/** Reads the rack layout sheet into racks, items and import issues. */
function parseSheet(ws, opts = {}) {
  // In Rackfrog exports every multi-unit device is a merged cell (card frames use "└ Slot" rows),
  // so a row without text is always an empty unit, whatever its colour.
  const ownExport = !!opts.ownExport;
  const hs = findHeaders(ws);
  const merges = mergeMap(ws);
  const issues = [];
  const defH = S.settings.defaultHeight || 47;
  const vMerge = (r, c) => merges.find((m) => m.top === r && m.left <= c && m.right >= c && m.bottom > m.top);
  const aisleRanges = merges
    .filter((m) => m.left === 1 && cText(ws.getCell(m.top, 1)))
    .map((m) => ({ ...m, name: cText(ws.getCell(m.top, 1)) }));
  for (let r = 1; r <= Math.min(ws.rowCount, 2000); r++) {
    const t = cText(ws.getCell(r, 1));
    if (/gang/i.test(t) && !aisleRanges.some((a) => a.top === r))
      aisleRanges.push({ top: r, bottom: r + 60, left: 1, right: 1, name: t });
  }
  const aisles = [],
    racks = {};
  const aisleById = {};
  const iss = (kind, rack, item, title, text, data = {}) =>
    issues.push({
      id: uid(),
      kind,
      rack: rack?.id || '',
      item: item?.id || '',
      title,
      text,
      data,
      status: 'open',
    });
  const getAisle = (r) => {
    const ar = aisleRanges.find((a) => r >= a.top && r <= a.bottom);
    const key = ar ? ar.name + '@' + ar.top : 'Import';
    if (!aisleById[key]) {
      const name = ar ? titleCase(ar.name) : tr('Importierte Gestelle');
      aisleById[key] = { id: uid(), name, type: /kalt/i.test(name) ? 'cold' : 'warm', rows: [], _rk: {} };
      aisles.push(aisleById[key]);
    }
    return aisleById[key];
  };
  for (const h of hs) {
    // Rackfrog exports may split a rack into "– Vorderseite" / "– Rückseite" column blocks or sheets
    const isRear = !!opts.rear || /[–-]\s*Rückseite\s*$/i.test(h.t);
    const m = h.t.replace(/\s*[–-]\s*(Vorderseite|Rückseite)\s*$/i, '').match(RACK_RE);
    const c = h.c;
    const rack = {
      id: uid(),
      name: m ? m[1].replace(/\s+/, ' ').replace(/^(Gestell|Rack)(\d)/i, '$1 $2') : h.t,
      func: m && m[5] ? m[5].trim() : '',
      width: m && m[3] ? +m[3] : S.settings.defaultWidth,
      depth: m && m[4] ? +m[4] : S.settings.defaultDepth,
      height: defH,
      maxW: S.settings.defaultMaxW || 3000,
      note: '',
      items: [],
      _rear: isRear,
    };
    if (!m) {
      const pm = h.t.replace(/\s*[–-]\s*(Vorderseite|Rückseite)\s*$/i, '').match(PLACE_HDR_RE);
      if (pm) {
        rack.name = pm[1].trim();
        rack.width = +pm[2];
        rack.depth = +pm[3];
        rack.func = pm[5] ? pm[5].trim() : '';
        const [fl, fn] = (pm[4] || '').split(' · ');
        rack._place = { form: (fl || '').trim(), furn: (fn || '').trim() };
      }
    }
    if (m && m[3] && +m[3] > 300) {
      rack.width = Math.round(+m[3] / 10);
      rack.depth = Math.round(+m[4] / 10);
    }
    // Rows that represent rack units
    const raw = [];
    for (let r = h.r + 1; r <= h.r + 70; r++) {
      const v = ws.getCell(r, c + 2).value;
      if (typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 60) {
        raw.push({ r, he: v });
      } else if (raw.length) break;
    }
    if (!raw.length) {
      iss('info', rack, null, `${rack.name}: keine HE-Spalte gefunden`, 'Gestell wurde übersprungen.');
      continue;
    }
    const okSeq = raw.every((x, i) => x.he === raw.length - i);
    let rowsHE = raw;
    if (!okSeq) {
      rowsHE = raw.map((x, i) => ({ r: x.r, he: raw.length - i }));
      iss(
        'numbering',
        rack,
        null,
        `${rack.name}: HE-Nummerierung fehlerhaft`,
        `In der Excel steht: ${raw.map((x) => x.he).join(', ')}. Die ${raw.length} Zeilen wurden von oben nach unten neu durchnummeriert (${raw.length} … 1).`,
      );
    }
    rack.height = rowsHE.length;
    if (ownExport) Object.defineProperty(rack, '_rows', { value: { rowsHE, c }, enumerable: false });
    // Background colour of this rack column: Rackfrog exports (and many hand-made lists) colour every row
    // of a rack, including empty units. A fill that appears on most rows without text is treated as
    // "no fill", so empty units are not mistaken for devices and devices do not grow into empty units.
    const bgCount = {};
    let emptyRows = 0;
    for (const { r: rr } of rowsHE) {
      if (own(ws.getCell(rr, c)) || own(ws.getCell(rr, c + 1))) continue;
      emptyRows++;
      const k = fillKey(ws.getCell(rr, c)) || fillKey(ws.getCell(rr, c + 1));
      if (k) bgCount[k] = (bgCount[k] || 0) + 1;
    }
    const bgFill = Object.entries(bgCount).find(([, n]) => n >= 3 && n >= emptyRows * 0.5)?.[0] || '';
    /** Fill key of a cell, ignoring the rack background colour. */
    const fillOf = (cell) => {
      const k = fillKey(cell);
      return k && k !== bgFill ? k : '';
    };
    let i = 0;
    while (i < rowsHE.length) {
      const { r } = rowsHE[i];
      const nc = ws.getCell(r, c),
        tc = ws.getCell(r, c + 1);
      let name = own(nc),
        type = own(tc);
      // reference rows of full-depth devices from the other side (split exports) are not devices
      if (ownExport && /^\(.+ – volle Tiefe, (Vorderseite|Rückseite)\)$/.test(name)) {
        const mg0 = vMerge(r, c);
        i += mg0 ? Math.min(mg0.bottom - r + 1, rowsHE.length - i) : 1;
        continue;
      }
      const fk = ownExport ? '' : fillOf(nc) || fillOf(tc);
      if (!name && !type && (!fk || ownExport)) {
        i++;
        continue;
      }
      let len = 1;
      const mg = vMerge(r, c) || vMerge(r, c + 1);
      if (mg) len = Math.min(mg.bottom - r + 1, rowsHE.length - i);
      else {
        while (i + len < rowsHE.length) {
          const rr = rowsHE[i + len].r;
          const n2 = ws.getCell(rr, c),
            t2 = ws.getCell(rr, c + 1),
            pr = ws.getCell(rowsHE[i + len - 1].r, c);
          if (vMerge(rr, c) || vMerge(rr, c + 1)) break;
          if (/^└\s*Slot/i.test(own(n2))) {
            len++;
            continue;
          }
          // Rackfrog export: inner rows of a card frame have no separating border lines
          if (ownExport && !own(n2) && !hasB(n2, 'top') && !hasB(pr, 'bottom')) {
            len++;
            continue;
          }
          if (own(n2) || ownExport) break;
          const tt = own(t2),
            f2 = fillOf(n2) || fillOf(t2);
          const noSep = !hasB(pr, 'bottom') && !hasB(n2, 'top');
          if (hasB(nc, 'top') && !hasB(nc, 'bottom') && noSep) {
            len++;
            continue;
          }
          if (fk && f2 === fk && !tt) {
            len++;
            continue;
          }
          if (fk && f2 === fk && tt && noSep && !hasB(nc, 'bottom')) {
            len++;
            continue;
          }
          break;
        }
      }
      const cardRows = [];
      const CR = /^└\s*Slot\s*(\d+)(?:\s*[–-]\s*(\d+))?\s*:\s*(.*)$/i;
      const extra = [];
      for (let k = 1; k < len; k++) {
        const rr = rowsHE[i + k].r;
        const cm = own(ws.getCell(rr, c)).match(CR);
        if (cm) {
          const a = +cm[1],
            b = +(cm[2] || cm[1]);
          const names = a === b ? [cm[3].trim()] : cm[3].split(/\s*\/\s*/);
          const types = own(ws.getCell(rr, c + 1)).split(/\s*\/\s*/);
          const ec = ws.getCell(rr, c + 4),
            kc = ws.getCell(rr, c + 3);
          const ef = cFormula(ec) || '';
          const parts = /^=?\s*\d+(?:[.,]\d+)?(\s*\+\s*\d+(?:[.,]\d+)?)+\s*$/.test(ef)
            ? ef.replace(/^=/, '').split('+').map(num)
            : null;
          const tot = cNum(ws, ec);
          for (let q = 0; q <= b - a && q < names.length; q++)
            cardRows.push({
              slot: a + q,
              name: names[q] || 'Karte',
              type: names.length === types.length ? types[q] : q === 0 ? types.join(' / ') : '',
              elec: parts ? (parts[q] ?? null) : q === 0 ? tot : null,
            });
          continue;
        }
        for (const x of [own(ws.getCell(rr, c)), own(ws.getCell(rr, c + 1))])
          if (x && x !== name && x !== type && !extra.includes(x)) extra.push(x);
      }
      const bottomHE = rowsHE[i + len - 1].he;
      const bf = cText(ws.getCell(r, c - 1)).toUpperCase();
      const side = bf === 'B' ? 'B' : 'F';
      const ecell = ws.getCell(r, c + 4),
        kcell = ws.getCell(r, c + 3);
      let elec = cNum(ws, ecell),
        klima = cNum(ws, kcell);
      const kf = cFormula(kcell) || '',
        ef = cFormula(ecell) || '';
      const unknown = /\?/.test(cText(ecell) + cText(kcell));
      const srcF = fillKey(ecell) || fillKey(kcell);
      const src = /^th4/.test(srcF)
        ? 'hersteller'
        : srcF === 'FFFFC000'
          ? 'schaetzung'
          : /^th6/.test(srcF)
            ? 'gemessen'
            : '';
      // Remarks in the type field (e.g. „Rücksprache nötig“) become notes
      let openTxt = '';
      if (/r(ü|ue)cksprache|kl(ä|ae)ren|\?\s*$/i.test(type) && !/\d+\s*x/i.test(type)) {
        openTxt = type;
        type = '';
      }
      const nameQ = /\?\s*$/.test(name);
      const base = { u: bottomHE, h: len, side, src, note: extra.join(', ') };
      const klimaRefsElec = kf && new RegExp(ecell.address.replace(/(\D+)(\d+)/, '$1\\$?$2'), 'i').test(kf);
      const pairF = [ef, kf].find(
        (x) =>
          /^=?\s*\d+(?:[.,]\d+)?\s*\*\s*2\s*$/.test(x) ||
          /^=?\s*\d+(?:[.,]\d+)?\s*\+\s*\d+(?:[.,]\d+)?\s*$/.test(x),
      );
      const created = [];
      const powerFix = (it, e, k) => {
        // Leistung: nur Klima vorhanden → als Elektro übernehmen
        if (e != null) {
          it.elec = e;
          it.klimaAuto = true;
        } else if (k != null) {
          it.elec = k;
          it.klimaAuto = true;
          iss(
            'klimaElec',
            rack,
            it,
            `${it.name}: Wert aus der Klima-Spalte`,
            `In der Excel stand ${fmtW(k)} nur in der Klima-Spalte. Der Wert wurde als Elektro übernommen, Klima wird berechnet (${fmtW(k * S.settings.klimaFactor)}).`,
          );
        }
      };
      // Rackfrog export: partial-width devices sharing units are listed as "A | B" with a width note ("½ | ½", "⅓ | ⅓ | ⅓")
      // explicit positions ("⅓M | ⅓R", written by the sub-column conversion) or plain widths ("½ | ½", up to v0.4)
      const wNote = ownExport
        ? cText(ws.getCell(r, c + 5)).match(/^([½⅓][LMR]!?(?:\s*\|\s*[½⅓][LMR]!?)*|[½⅓](?:\s*\|\s*[½⅓])+)/)
        : null;
      const explicit = !!(wNote && /[LMR]/.test(wNote[1]));
      const gNames = wNote
        ? explicit
          ? name.split(' | ')
          : [...name.split(' | '), ...(type ? type.split(' | ') : [])].filter(Boolean)
        : [];
      const gTypes = explicit ? String(type || '').split(' | ') : [];
      const gWidths = wNote ? wNote[1].split(/\s*\|\s*/) : [];
      if (wNote && gNames.length === gWidths.length) {
        const parts = (f, tot) => {
          const t = String(f || '')
            .replace(/^=/, '')
            .split('+')
            .map(num);
          if (t.length === gNames.length && t.every((x) => x != null)) return t;
          return gNames.map(() => (tot != null ? tot / gNames.length : null));
        };
        const pe = parts(ef, elec),
          pk = parts(klimaRefsElec ? '' : kf, klimaRefsElec ? null : klima);
        let pos = 0; // position in sixths of 19"
        const EXPLICIT_POS = { '½L': 'L', '½R': 'R', '⅓L': 'T1', '⅓M': 'T2', '⅓R': 'T3' };
        gNames.forEach((nm, q) => {
          const third = gWidths[q][0] === '⅓';
          const half = explicit
            ? EXPLICIT_POS[gWidths[q].replace('!', '')]
            : third
              ? 'T' + Math.min(3, Math.floor(pos / 2) + 1)
              : pos < 3
                ? 'L'
                : 'R';
          pos += third ? 2 : 3;
          const ty = explicit && gTypes[q] && gTypes[q] !== '–' ? gTypes[q] : '';
          const it = normItem({ ...base, note: '', name: nm, type: ty, cat: classify(nm, ty), half });
          if (explicit)
            Object.defineProperty(it, '_pos', { value: true, enumerable: false, configurable: true });
          if (explicit && gWidths[q].endsWith('!')) it.isNew = true;
          powerFix(it, pe[q], pk[q]);
          rack.items.push(it);
          created.push(it);
        });
      } else if (name && type && pairF && len <= 2) {
        const split = (f, tot) => {
          const mm = (f || '').match(/^=?\s*(\d+(?:[.,]\d+)?)\s*\+\s*(\d+(?:[.,]\d+)?)\s*$/);
          if (mm) return [num(mm[1]), num(mm[2])];
          const m2 = (f || '').match(/^=?\s*(\d+(?:[.,]\d+)?)\s*\*\s*2\s*$/);
          if (m2) return [num(m2[1]), num(m2[1])];
          return tot != null ? [tot / 2, tot / 2] : [null, null];
        };
        const pe = split(ef, elec),
          pk = split(klimaRefsElec ? '' : kf, klimaRefsElec ? null : klima);
        [
          [name, 'L'],
          [type, 'R'],
        ].forEach(([nm, hh], q) => {
          const it = normItem({ ...base, name: nm, type: '', cat: classify(nm, ''), half: hh });
          powerFix(it, pe[q], pk[q]);
          rack.items.push(it);
          created.push(it);
        });
      } else {
        let half = null;
        if (!name && type) {
          name = type;
          type = '';
          if (len === 1) half = '?R';
        }
        if (!name) name = 'Unbenannt';
        const spl = splitPatchLabel(type);
        const cat = classify(name, spl.desc);
        const it = normItem({ ...base, name, type, cat });
        if (cat === 'patch') {
          // a label written in front of the description is kept as the panel's own label
          if (spl.label) {
            type = spl.desc;
            it.type = spl.label;
            it.subShow = 'label';
          }
          const pp = parsePatchCell(name, type);
          it.panel = pp.panel;
          it.segs = pp.segs;
          ensureSlots(it);
          it.airflow = 'none';
          if (/^res$/i.test(name)) {
            it.status = 'reserve';
            it.name = 'Reserve ' + (type || 'Patchfeld');
            it.segs = it.panel === 'block' ? it.segs : [];
            ensureSlots(it);
          }
          if (pp.check)
            iss(
              'fibers',
              rack,
              it,
              `${it.name}: Klammerwert weicht ab`,
              `Excel: „${type}“. In der Klammer steht ${pp.check.excel} ${pp.check.kind}, aus der Steckerzahl berechnet: ${pp.check.calc} ${pp.check.kind}. Verwendet wird die Steckerzahl.`,
              { excel: pp.check.excel, calc: pp.check.calc },
            );
          for (const t of pp.issues)
            iss('patch', rack, it, `${it.name}: Patchfeld prüfen`, `Excel: „${type}“ – ${t}.`);
          if (/ausbaureserve/i.test(name + ' ' + type)) it.status = 'reserve';
        } else {
          if (['cable', 'power', 'blank'].includes(cat)) it.airflow = 'none';
          if (ACTIVE.has(cat)) {
            powerFix(it, elec, klimaRefsElec ? null : klima);
          }
          if (/ausbaureserve/i.test(name + ' ' + type)) it.status = 'reserve';
        }
        if (cardRows.length && !it.panel) {
          it.frame = true;
          it.fElec = it.elec;
          it.fKlimaAuto = true;
          it.slots = Math.min(8, Math.max(5, ...cardRows.map((x) => x.slot)));
          it.cards = [];
          cardRows.forEach((x) => {
            if (x.slot >= 1 && x.slot <= 8)
              it.cards[x.slot - 1] = normCard({ name: x.name, type: x.type, elec: x.elec });
          });
          syncFrame(it);
        }
        rack.items.push(it);
        created.push(it);
        if (half === '?R')
          iss(
            'half',
            rack,
            it,
            `${it.name}: steht nur in der rechten Spalte`,
            'Vermutlich ein halbbreites Gerät auf der rechten Hälfte (links ist frei).',
          );
      }
      for (const it of created) {
        if (ACTIVE.has(it.cat) && it.elec == null && it.status !== 'reserve')
          iss(
            'power',
            rack,
            it,
            `${it.name}: Leistung fehlt`,
            unknown ? 'In der Excel steht „?“ als Leistung.' : 'In der Excel ist keine Leistung eingetragen.',
          );
        const mv = (it.name + ' ' + it.type + ' ' + it.note + ' ' + openTxt).match(
          /wandert nach\s+(G\s*\d+)|geht\s+(?:evtl\.\s*)?in den\s+(\S+)|nach\s+(G\s*\d+)/i,
        );
        if (mv || /umzug/i.test(it.name + ' ' + it.type + ' ' + it.note))
          iss(
            'move',
            rack,
            it,
            `${it.name}: Umzug erkannt`,
            `Hinweis in der Excel: „${[it.name, it.type, it.note].filter(Boolean).join(' · ').trim()}“`,
            { target: mv ? (mv[1] || mv[3] || mv[2] || '').replace(/\s+/, '') : '' },
          );
        if (openTxt)
          iss(
            'note',
            rack,
            it,
            `${it.name}: „${openTxt}“`,
            'Hinweis aus der Excel – als offenen Punkt übernehmen?',
            { text: openTxt },
          );
        if (nameQ)
          iss(
            'note',
            rack,
            it,
            `${it.name}: Fragezeichen im Namen`,
            'Der Eintrag ist in der Excel mit „?“ markiert – als offenen Punkt übernehmen?',
            { text: `Klären: ${it.name}` },
          );
      }
      i += len;
    }
    // Overlaps
    for (let a = 0; a < rack.items.length; a++)
      for (let b = a + 1; b < rack.items.length; b++) {
        const A = rack.items[a],
          B = rack.items[b];
        if (occ(A, B))
          iss(
            'overlap',
            rack,
            B,
            `${B.name} überlappt ${A.name}`,
            `${A.name} (HE ${A.u}–${A.u + A.h - 1}) und ${B.name} (HE ${B.u}–${B.u + B.h - 1}) liegen auf derselben Position. Bitte Position korrigieren.`,
          );
      }
    if (rack.height < defH)
      iss(
        'height',
        rack,
        null,
        `${rack.name} hat nur ${rack.height} HE`,
        `Soll: ${defH} HE. Die fehlenden ${defH - rack.height} HE werden unten angefügt, Netz-AP/NAG/PDU bleibt auf den untersten HE.`,
        { to: defH },
      );
    racks[rack.id] = rack;
    const aisle = getAisle(h.r);
    const rkey = m && m[2] ? m[2].replace(/\s/g, '').toUpperCase() : 'Z' + h.r;
    if (!aisle._rk[rkey]) {
      const rw = {
        id: uid(),
        name: m && m[2] ? trf('Reihe {}', m[2].replace(/\D/g, '')) : trf('Reihe {}', aisle.rows.length + 1),
        rackIds: [],
      };
      aisle._rk[rkey] = rw;
      aisle.rows.push(rw);
    }
    aisle._rk[rkey].rackIds.push(rack.id);
  }
  // Rows: left to right by number (looking at the front)
  for (const a of aisles) {
    delete a._rk;
    for (const rw of a.rows) rw.rackIds.sort((x, y) => rackNo(racks[x]) - rackNo(racks[y]));
  }
  // a rear-only sheet is merged by the caller (mergeRearRacks with the front sheet)
  // "Neu in der Planung" in the notes column of a Rackfrog export becomes the flag again
  // (devices sharing units carry it per device as "!" in the position tokens instead)
  for (const rk of Object.values(racks)) {
    const info = rk._rows;
    if (!info) continue;
    for (const it of rk.items) {
      if (it._pos) continue;
      const row = info.rowsHE.find((x) => x.he === it.u + it.h - 1);
      if (row && /Neu in der Planung/.test(cText(ws.getCell(row.r, info.c + 5)))) it.isNew = true;
    }
  }
  return opts.rear ? { aisles, racks, issues } : mergeRearRacks({ aisles, racks, issues });
}
/** Capitalises words. */
function titleCase(s) {
  return s.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase());
}
