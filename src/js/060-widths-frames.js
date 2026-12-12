/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – widths-frames.js
 * Partial widths (½, ⅓), card frames, range selection, E2000 import question and connector symbols.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
const WSPAN = { L: [0, 3], R: [3, 6], T1: [0, 2], T2: [2, 4], T3: [4, 6] };
/** Horizontal span of a width position in sixths of 19". */
const wspan = (h) => WSPAN[h] || [0, 6];
/** True for one-third width positions. */
const isThird = (h) => !!h && h[0] === 'T';
/** Mirrors a width position (front ↔ rear view). */
const mirrorPos = (h) => ({ L: 'R', R: 'L', T1: 'T3', T3: 'T1' })[h] || h;
const POSTXT = { L: '½ links', R: '½ rechts', T1: '⅓ links', T2: '⅓ Mitte', T3: '⅓ rechts' };
/** Readable width position. */
const posTxt = (h) => POSTXT[h] || '19"';
/** Compact width position label. */
const posShort = (h) => (h ? ' ' + { L: '½L', R: '½R', T1: '⅓L', T2: '⅓M', T3: '⅓R' }[h] : '');
/** Width position from the mouse x position inside a rack. */
function posFromX(frac, half, face) {
  const p = isThird(half) ? (frac < 1 / 3 ? 'T1' : frac < 2 / 3 ? 'T2' : 'T3') : frac < 0.5 ? 'L' : 'R';
  return face === 'B' ? mirrorPos(p) : p;
}

/* ---- Card frames ---- */
/** Fills defaults for a card in a card frame. */
function normCard(c) {
  return Object.assign(
    {
      id: uid(),
      name: 'Karte',
      type: '',
      vendor: '',
      elec: null,
      klima: null,
      klimaAuto: true,
      src: '',
      status: 'geplant',
      note: '',
    },
    c || {},
  );
}
/** Creates a card from a template. */
function cardFromTpl(t) {
  return normCard({
    name: t.name,
    type: t.type,
    vendor: t.vendor || '',
    elec: t.elec,
    klima: t.klima,
    klimaAuto: t.klimaAuto !== false,
    src: t.src,
    note: t.note,
  });
}
/** Recalculates a card frame: slot list and total power (base load + cards). */
function syncFrame(it) {
  if (!it || !it.frame) return;
  it.slots = Math.max(1, Math.min(8, Math.round(+it.slots || 5)));
  const cs = Array.isArray(it.cards) ? it.cards : [];
  it.cards = Array.from({ length: it.slots }, (_, i) => (cs[i] ? normCard(cs[i]) : null));
  if (it.fKlimaAuto == null) it.fKlimaAuto = true;
  if (it.fElec === undefined) it.fElec = null;
  const fac = (S && S.settings && S.settings.klimaFactor) || 0.8;
  const cards = it.cards.filter(Boolean);
  const es = [it.fElec, ...cards.map((c) => c.elec)].filter((x) => x != null);
  it.elec = es.length ? es.reduce((a, b) => a + b, 0) : null;
  const fk = it.fKlimaAuto ? (it.fElec == null ? null : it.fElec * fac) : it.fKlima;
  if (it.fKlimaAuto && cards.every((c) => c.klimaAuto)) {
    it.klimaAuto = true;
    it.klima = null;
  } else {
    const ks = [
      fk,
      ...cards.map((c) => (c.klimaAuto ? (c.elec == null ? null : c.elec * fac) : c.klima)),
    ].filter((x) => x != null);
    it.klimaAuto = false;
    it.klima = ks.length ? ks.reduce((a, b) => a + b, 0) : null;
  }
  it.full = true;
  it.half = null;
}
/** Runs syncFrame for every frame. */
const syncAllFrames = () => {
  for (const r of Object.values(S.racks || {})) for (const it of r.items) if (it.frame) syncFrame(it);
};
/** Slot grid of a card frame inside the rack view. */
function frameHtml(it, drag) {
  let h = `<div class="frm" style="grid-template-columns:repeat(${it.slots},1fr)">`;
  it.cards.forEach((c, k) => {
    const sel = UI.sel && UI.sel.t === 'card' && UI.sel.id === it.id && UI.sel.slot === k;
    h +=
      `<div class="fslot" data-cslot="${it.id}:${k}">` +
      (c
        ? `<div class="fcard ${sel ? 'sel' : ''} ${c.status === 'reserve' ? 'reserve' : ''}" draggable="${drag}" data-card="${it.id}:${k}" title="Slot ${k + 1}: ${esc(c.name)}${c.type ? ' – ' + esc(c.type) : ''}${c.elec != null ? '&#10;' + fmtW(c.elec) : ''}"><span>${esc(c.name)}</span></div>`
        : `<span class="fnum">${k + 1}</span>`) +
      '</div>';
  });
  return h + '</div>';
}
/** Inspector section for card frames. */
function inspFrame(it) {
  const fac = S.settings.klimaFactor;
  const cards = it.cards.filter(Boolean);
  const ce = cards.reduce((a, c) => a + (c.elec || 0), 0);
  const fk = it.fKlimaAuto ? (it.fElec == null ? '' : Math.round(it.fElec * fac * 10) / 10) : it.fKlima;
  return `<h4>Karten-Frame</h4>${fld('Anzahl Slots (1–8)', inp('slots', it.slots, 'number', 'min="1" max="8"'))}
    ${it.cards.map((c, k) => `<div class="statline" style="cursor:pointer" data-cpick="${k}"><span>Slot ${k + 1}</span><b style="font-weight:${c ? 600 : 400};color:${c ? 'var(--text)' : 'var(--text3)'}">${c ? esc(c.name) + (c.elec != null ? ' · ' + fmtW(c.elec) : '') : 'leer'}</b></div>`).join('')}
    <div class="wctx" style="margin-top:6px">Karten aus der Vorlagenleiste („Karten für Frames“) in einen Slot ziehen. Alt + Ziehen kopiert eine Karte.</div>
    <h4>Leistungsaufnahme</h4>
    <div class="grid2">${fld('Grundlast Elektro (W)', inp('fElec', it.fElec, 'number', 'min="0" step="1" placeholder="0"'))}${fld('Grundlast Klima (W)', inp('fKlima', fk, 'number', `min="0" step="1" ${it.fKlimaAuto ? 'disabled' : ''}`))}</div>
    ${tog('fKlimaAuto', it.fKlimaAuto, `Klima automatisch = ${fac.toLocaleString(LOCALE())} × Elektro`)}
    <div class="statline"><span>Karten (${cards.length})</span><b>${fmtW(ce)}</b></div>
    <div class="statline"><span>Gesamt Elektro</span><b>${it.elec != null ? fmtW(it.elec) : '?'}</b></div>
    <div class="statline"><span>Gesamt Klima</span><b>${klimaOf(it) != null ? fmtW(klimaOf(it)) : '?'}</b></div>
    ${fld('Wertquelle', sel('src', it.src, SRC))}
    ${psuEditor(it, findItem(it.id)?.rack || { maxW: 0 })}`;
}
/** Inspector for one card. */
function inspCard(r, fr, c, k) {
  const kl = klimaOf(c);
  const venOpts = { '': '—', ...Object.fromEntries(VEN.map((v) => [v.name, v.name])) };
  if (c.vendor && !venOpts[c.vendor]) venOpts[c.vendor] = c.vendor;
  const col = itemColor(fr);
  return (
    inspHead('dt_other', c.name, `${fr.name} · Slot ${k + 1} · ${r.name}`, col, vendorBadge(c.vendor, true)) +
    `<div class="insp" data-scope="card">
    ${fld('Name', inp('name', c.name))}${fld('Kartentyp / Modell', inp('type', c.type, 'text', 'placeholder="z. B. Verteilverstärker"'))}
    <div class="grid2">${fld('Hersteller', sel('vendor', c.vendor || '', venOpts))}${fld('Status', sel('status', c.status, STATUS))}</div>
    <h4>Leistungsaufnahme</h4>
    <div class="grid2">${fld('Elektro (W)', inp('elec', c.elec, 'number', 'min="0" step="1" placeholder="?"'))}${fld('Klima (W)', inp('klima', c.klimaAuto ? (kl == null ? '' : Math.round(kl * 10) / 10) : c.klima, 'number', `min="0" step="1" ${c.klimaAuto ? 'disabled' : ''}`))}</div>
    ${tog('klimaAuto', c.klimaAuto, `Klima automatisch = ${S.settings.klimaFactor.toLocaleString(LOCALE())} × Elektro`)}
    ${fld('Wertquelle', sel('src', c.src, SRC))}
    <h4>Sonstiges</h4>${fld('Notiz', `<textarea data-k="note">${esc(c.note)}</textarea>`)}
    <div class="actions"><button class="btn" data-act="cardFrame">${ic('rack')}Zum Frame</button><button class="btn" data-act="cardTpl">${ic('star')}Als Vorlage speichern</button><button class="btn danger" data-act="cardDel">${ic('trash')}Karte entfernen</button></div>
    <div class="wctx" style="margin-top:8px">Die Leistung der Karte wird zur Leistung des Frames addiert. Karte per Ziehen in einen anderen Slot oder Frame verschieben.</div></div>`
  );
}
/** Inserts a card template into the first free slot of the selected frame. */
function placeCardTpl(t) {
  const s = resolveSel();
  let fr = null;
  if (s && s.item && s.item.frame && s.item.cards.some((c) => !c)) fr = s.item;
  if (!fr) {
    const r = s && s.rack ? s.rack : null;
    const pool = r ? r.items : Object.values(S.racks).flatMap((x) => x.items);
    fr = pool.find((i) => i.frame && i.cards.some((c) => !c));
  }
  if (!fr) {
    toast('Kein Frame mit freiem Slot gefunden – Karte in einen Slot ziehen', 'err');
    return;
  }
  const k = fr.cards.findIndex((c) => !c);
  commit();
  fr.cards[k] = cardFromTpl(t);
  syncFrame(fr);
  UI.sel = { t: 'card', id: fr.id, slot: k };
  UI.msel = [];
  renderAll();
  toast(`${t.name} → ${fr.name}, Slot ${k + 1}`, 'ok');
}

/* ---- Range selection (Shift+click) ---- */
/** Shift+click: selects all items between the anchor and the clicked item (same rack and side). */
function rangeSelect(id) {
  const a = UI.anchor && findItem(UI.anchor),
    b = findItem(id);
  const plain = () => {
    UI.anchor = id;
    UI.msel = [];
    UI.sel = { t: 'item', id };
    afterSelect();
  };
  if (!a || !b) return plain();
  if (a.rack !== b.rack) {
    toast('Bereichsauswahl nur innerhalb eines Gestells – neuer Startpunkt gesetzt');
    return plain();
  }
  const side = a.item.side;
  const lo = Math.min(a.item.u, b.item.u),
    hi = Math.max(a.item.u + a.item.h - 1, b.item.u + b.item.h - 1);
  const ids = a.rack.items
    .filter((x) => x.side === side && x.u <= hi && x.u + x.h - 1 >= lo)
    .sort((x, y) => y.u - x.u)
    .map((x) => x.id);
  if (!ids.includes(id)) ids.push(id);
  UI.msel = ids.length > 1 ? ids : [];
  UI.sel = { t: 'item', id };
  renderMain();
  renderInspector();
}

/* ---- E2000 question during import ---- */
let IMP_E2K = 1;
/** Finds E2000 entries in an Excel sheet (for the import question). */
function sheetE2K(ws) {
  const ex = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    row.eachCell((c) => {
      const t = cText(c);
      if (/E\s?2000/i.test(t) && ex.length < 4 && !ex.includes(t)) ex.push(t);
    });
  });
  return ex;
}
/** Asks how E2000 quantities in the Excel are meant. */
function askE2K(ex, go) {
  modal(
    'E2000 in der Excel gefunden',
    `<p>E2000 wird ab jetzt als <b>Simplex</b> geführt: ein Port = eine Faser.</p><p>Wie sind die Mengenangaben bei E2000 in dieser Excel gemeint?</p>
    <div class="wbox" style="font-size:12px">${ex.map((x) => `„${esc(x)}“`).join('<br>')}</div>
    <p style="color:var(--text3);font-size:12px">„Einzelne Ports“: 12x E2000 → 12 Ports, 12 Fasern.<br>„Paare“: 12x E2000 → 24 Ports, 24 Fasern (alte Zählweise wie bei Duplex).<br>LC Duplex und alle anderen Stecker bleiben unverändert.</p>`,
    [
      { label: 'Angabe = Paare (×2)', fn: () => go(2) },
      { label: 'Angabe = einzelne Ports', primary: true, fn: () => go(1) },
    ],
  );
}

/* ---- Connector symbols (detail view, generic patch panel) ---- */
const PDIM = {
  LCDU: [9.4, 13.4],
  SCDU: [11, 25],
  CAT: [13.4, 11.8],
  MPO: [14, 8],
  E2000: [9.6, 12.6],
  BNC: [12, 12],
  XLR: [26, 31],
};
const E2K_COL = '#1fa34a';
/** SVG: LC duplex port, vertical. */
const lcdV = (x, y, c) =>
  `<rect x="${x}" y="${y}" width="9.4" height="13.4" rx=".9" fill="${c}"/><rect x="${x + 2.2}" y="${y + 1.5}" width="5" height="4.6" rx=".5" fill="#111"/><rect x="${x + 2.2}" y="${y + 7.3}" width="5" height="4.6" rx=".5" fill="#111"/><circle cx="${x + 4.7}" cy="${y + 3.8}" r=".9" fill="#e8e8e8"/><circle cx="${x + 4.7}" cy="${y + 9.6}" r=".9" fill="#e8e8e8"/>`;
/** SVG: SC duplex port, vertical. */
const scdV = (x, y, c) =>
  `<rect x="${x}" y="${y}" width="11" height="25" rx="1" fill="${c}"/><rect x="${x + 2}" y="${y + 2}" width="7" height="9.5" rx=".6" fill="#111"/><rect x="${x + 2}" y="${y + 13.5}" width="7" height="9.5" rx=".6" fill="#111"/><circle cx="${x + 5.5}" cy="${y + 6.75}" r="1.2" fill="#e8e8e8"/><circle cx="${x + 5.5}" cy="${y + 18.25}" r="1.2" fill="#e8e8e8"/>`;
/** SVG: E2000 simplex port. */
const e2k = (x, y) =>
  `<rect x="${x}" y="${y}" width="9.6" height="12.6" rx=".9" fill="${E2K_COL}"/><rect x="${x + 3.3}" y="${y + 0.6}" width="3" height="1.3" rx=".3" fill="#0f1a12"/><rect x="${x + 1.6}" y="${y + 2.6}" width="6.4" height="8.2" rx=".6" fill="#0f1a12"/><rect x="${x + 2.2}" y="${y + 3.2}" width="5.2" height="7" rx=".4" fill="#2c7a4a"/><path d="M${x + 2.6} ${y + 9.6}L${x + 7} ${y + 3.8}" stroke="#4fd486" stroke-width=".45"/>`;
/** SVG: BNC jack. */
const bnc = (x, y) =>
  `<rect x="${x}" y="${y}" width="12" height="12" rx="1.4" fill="#26282c" stroke="#3c3f46" stroke-width=".3"/><rect x="${x - 0.3}" y="${y + 5.3}" width="1.6" height="1.4" rx=".3" fill="#c3c6cc"/><rect x="${x + 10.7}" y="${y + 5.3}" width="1.6" height="1.4" rx=".3" fill="#c3c6cc"/><circle cx="${x + 6}" cy="${y + 6}" r="5" fill="#c3c6cc"/><circle cx="${x + 6}" cy="${y + 6}" r="3.6" fill="#1b1c1f"/><circle cx="${x + 6}" cy="${y + 6}" r="2.1" fill="#ecebe6"/><circle cx="${x + 6}" cy="${y + 6}" r=".75" fill="#d4a72c"/>`;
/** SVG: XLR connector in D-size cutout (male or female). */
function xlrP(x, y, m) {
  const cx = x + 13,
    cy = y + 16.5;
  const pins = [
    [-3.4, -1.6],
    [3.4, -1.6],
    [0, 3.6],
  ];
  let g = `<rect x="${x}" y="${y}" width="26" height="31" rx="1.6" fill="#2a2c31" stroke="#4a4d55" stroke-width=".4"/><circle cx="${x + 3.4}" cy="${y + 3.4}" r="1.3" fill="#0d0e10"/><circle cx="${x + 22.6}" cy="${y + 27.6}" r="1.3" fill="#0d0e10"/><circle cx="${cx}" cy="${cy}" r="11" fill="#9a9da3"/>`;
  if (m === 'M') {
    g +=
      `<circle cx="${cx}" cy="${cy}" r="9.4" fill="#0d0e10"/><rect x="${cx - 1.3}" y="${cy - 10.2}" width="2.6" height="2.6" fill="#9a9da3"/>` +
      pins.map(([a, b]) => `<circle cx="${cx + a}" cy="${cy + b}" r="1.15" fill="#dcdee3"/>`).join('');
  } else {
    g +=
      `<circle cx="${cx}" cy="${cy}" r="9.4" fill="#2e3035"/><rect x="${cx - 2.8}" y="${y + 2.2}" width="5.6" height="3.2" rx=".8" fill="#c3c6cc"/>` +
      pins
        .map(
          ([a, b]) =>
            `<circle cx="${cx + a}" cy="${cy + b}" r="1.35" fill="#0d0e10" stroke="#5a5d63" stroke-width=".3"/>`,
        )
        .join('');
  }
  return (
    g +
    `<text x="${x + 25}" y="${y + 30}" font-size="2.6" fill="#8a8d93" text-anchor="end">${m === 'M' ? 'M' : 'F'}</text>`
  );
}
/** SVG port symbol for a segment of a generic patch panel. */
function genericPort(s, fc) {
  const c = s.conn;
  return c === 'CAT'
    ? rj45(0, 0)
    : c === 'MPO'
      ? mpoS(0, 0)
      : c === 'SCDU'
        ? scdV(0, 0, fc)
        : c === 'E2000'
          ? e2k(0, 0)
          : c === 'BNC'
            ? bnc(0, 0)
            : c === 'XLR'
              ? xlrP(0, 0, s.xlr || 'F')
              : lcdV(0, 0, fc);
}
