/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – floor-plan.js
 * Floor plan: aisle blocks, reordering, mirroring and doors.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
const FSC = 1.6,
  FPAD = 56;
/** Floor plan configuration (block order, mirroring, doors). */
function floorCfg() {
  const f = S.floor || (S.floor = { order: [], mirror: {}, doors: [] });
  f.mirror = f.mirror || {};
  f.doors = f.doors || [];
  f.order = f.order || [];
  const ids = S.aisles.filter((a) => !isFurn(a)).map((a) => a.id); // furniture has no floor plan
  f.order = [...f.order.filter((id) => ids.includes(id)), ...ids.filter((id) => !f.order.includes(id))];
  f.doors = f.doors.filter((d) => ids.includes(d.aisle));
  return f;
}
/** Rows of an aisle as shown in the floor plan. */
function rowsDisplayFloor(a) {
  const m = floorCfg().mirror[a.id] || {};
  const [r1, r2, ...rest] = a.rows;
  if (!r2) return a.rows;
  return m.v ? [r1, r2, ...rest] : [r2, r1, ...rest];
}
/** One aisle block in the floor plan. */
function floorBlock(a) {
  const F = floorCfg();
  const m = F.mirror[a.id] || {};
  const warm = a.type === 'warm';
  const aisleW = S.settings.aisleWidth || 120;
  const light = UI.theme === 'light';
  const fg = light ? '#1c1e22' : '#f2f3f5',
    fg2 = light ? '#5c6068' : '#a4a7ae',
    fg3 = light ? '#90949c' : '#6f727a';
  const rowW = (rw) => (rw ? rw.rackIds.reduce((s, id) => s + (S.racks[id]?.width || 0), 0) * FSC : 0);
  const BW = Math.max(280, ...a.rows.map(rowW));
  let g = '',
    y = 0;
  const drawRow = (rw, yy, alignBottom, reverse, frontTop) => {
    const ids = rw.rackIds.filter((id) => S.racks[id]);
    let ord = reverse ? [...ids].reverse() : ids;
    const maxD = Math.max(40, ...ids.map((id) => S.racks[id].depth * FSC));
    let x = m.h ? BW - rowW(rw) : 0;
    for (const id of ord) {
      const r = S.racks[id];
      const st = rackStats(r);
      const w = r.width * FSC,
        d = r.depth * FSC;
      const ry = alignBottom ? yy + maxD - d : yy;
      const sel = UI.sel && UI.sel.t === 'rack' && UI.sel.id === r.id;
      const fy = frontTop ? ry : ry + d - 4;
      const lc = loadColor(st.e / r.maxW);
      g += `<g data-rack="${r.id}" style="cursor:pointer"><rect x="${x + 1}" y="${ry}" width="${w - 2}" height="${d}" rx="4" fill="${lc}" fill-opacity=".22" stroke="${sel ? '#4797ff' : lc}" stroke-width="${sel ? 2.5 : 1.2}"/>
        <rect x="${x + 1}" y="${fy}" width="${w - 2}" height="4" fill="${fg}" opacity=".75"/>
        <text x="${x + w / 2}" y="${ry + d / 2 - 6}" text-anchor="middle" font-size="12" font-weight="700" fill="${fg}">${esc(shortRack(r))}</text>
        <text x="${x + w / 2}" y="${ry + d / 2 + 9}" text-anchor="middle" font-size="10" fill="${fg2}">${fmtKW(st.e)} kW</text>
        <text x="${x + w / 2}" y="${ry + d / 2 + 22}" text-anchor="middle" font-size="9" fill="${fg3}">${r.width}×${r.depth}</text></g>`;
      x += w;
    }
    if (!ids.length)
      g += `<text x="${m.h ? BW : 0}" y="${yy + 24}" text-anchor="${m.h ? 'end' : 'start'}" font-size="11" fill="${fg3}">${esc(rw.name)}: keine Gestelle</text>`;
    g += `<text x="-12" y="${yy + maxD / 2}" text-anchor="middle" font-size="10" fill="${fg3}" transform="rotate(-90 -12 ${yy + maxD / 2})">${esc(rw.name)}</text>`;
    return maxD;
  };
  const rows = rowsDisplayFloor(a);
  const [top, bot, ...rest] = rows.length > 1 ? rows : [null, rows[0]];
  let aisleY = null;
  if (top) {
    y += drawRow(top, y, true, !m.h, warm);
  }
  aisleY = y;
  g += `<rect x="0" y="${y}" width="${BW}" height="${aisleW * FSC}" rx="6" fill="${warm ? 'rgba(255,107,74,.10)' : 'rgba(67,165,255,.10)'}" stroke="${warm ? 'rgba(255,107,74,.45)' : 'rgba(67,165,255,.45)'}" stroke-dasharray="6 4"/>
    <text x="${BW / 2}" y="${y + (aisleW * FSC) / 2 + 4}" text-anchor="middle" font-size="12" font-weight="700" letter-spacing="2" fill="${warm ? '#ff6b4a' : '#43a5ff'}">${warm ? 'WARMGANG' : 'KALTGANG'} · ${aisleW} cm</text>`;
  y += aisleW * FSC;
  if (bot) {
    y += drawRow(bot, y, false, !!m.h, !warm);
  }
  for (const rw of rest) {
    y += 10;
    y += drawRow(rw, y, false, !!m.h, !warm);
  }
  const BWc = BW / FSC,
    BHc = y / FSC;
  // Doors (stored in the unmirrored block coordinate system, cm)
  for (const d of F.doors.filter((d) => d.aisle === a.id)) {
    const xc = m.h ? BWc - d.x : d.x,
      yc = m.v ? BHc - d.y : d.y;
    g += doorSvg(d, xc * FSC, yc * FSC, UI.sel && UI.sel.t === 'door' && UI.sel.id === d.id, fg);
  }
  return { svg: g, w: BW, h: y, BWc, BHc, m, aisleY };
}
/** SVG for a two-part sliding door. */
function doorSvg(d, px, py, sel, fg) {
  const L = (d.len || 140) * FSC,
    c = sel ? '#4797ff' : fg,
    rot = d.rot === 90 ? 90 : 0;
  const half = L / 2;
  return `<g data-door="${d.id}" transform="translate(${px} ${py}) rotate(${rot})" style="cursor:move">
    <rect x="${-half - 6}" y="-12" width="${L + 12}" height="24" fill="transparent"/>
    <line x1="${-half}" y1="0" x2="${half}" y2="0" stroke="${c}" stroke-width="1" stroke-dasharray="3 3" opacity=".7"/>
    <rect x="${-half}" y="-5" width="${half + 3}" height="3.5" rx="1" fill="${c}"/>
    <rect x="-3" y="1.5" width="${half + 3}" height="3.5" rx="1" fill="${c}"/>
    <path d="M${-half + 4} -9 l-4 2.5 4 2.5M${-half} -6.5h12" stroke="${c}" stroke-width="1.2" fill="none"/>
    <path d="M${half - 4} 9 l4 -2.5 -4 -2.5M${half} 6.5h-12" stroke="${c}" stroke-width="1.2" fill="none"/>
    <rect x="${-half - 2}" y="-7" width="2.5" height="14" fill="${c}"/><rect x="${half - 0.5}" y="-7" width="2.5" height="14" fill="${c}"/>
    <text x="0" y="${rot ? -14 : -12}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${c}" transform="rotate(${-rot} 0 ${rot ? -14 : -12})">${esc(d.label || 'Tür')}</text></g>`;
}
/** Renders the floor plan. */
function renderFloor() {
  const F = floorCfg();
  const aisleW = S.settings.aisleWidth || 120;
  let h = `<div class="fp"><div class="legend"><b style="color:var(--text)">Grundriss (Draufsicht)</b>
    <button class="btn ${UI.doorMode ? 'primary' : ''}" data-fdoor="1" title="Danach in den Grundriss klicken, um eine Tür zu setzen">${ic('plus')}${UI.doorMode ? 'Klick in den Plan setzt eine Tür …' : 'Tür setzen'}</button>
    <button class="btn" data-act="addAisle" data-faisle="1">${ic('plus')}Gang hinzufügen</button>
    <span><i style="background:rgb(60,207,142)"></i>niedrige Last</span><span><i style="background:#f5a524"></i>&gt; 85 %</span><span><i style="background:#f0525c"></i>über Grenzwert</span>
    <span><i style="background:var(--text);height:4px"></i>Vorderseite</span>
    <span>Gangbreite <input id="aisleW" type="number" value="${aisleW}" style="width:64px;background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:3px 6px"> cm</span></div>`;
  const shown = new Set(viewAisles().map((a) => a.id));
  F.order.forEach((id, k) => {
    const a = S.aisles.find((x) => x.id === id);
    if (!a || !shown.has(id)) return;
    const B = floorBlock(a);
    const m = B.m;
    h += `<div class="fblock ${UI.sel && UI.sel.t === 'aisle' && UI.sel.id === a.id ? 'sel' : ''}" data-fblock="${a.id}"><div class="fbh"><span class="pill ${a.type}">${a.type === 'warm' ? 'Warmgang' : 'Kaltgang'}</span><b data-fsel="${a.id}" style="cursor:pointer">${esc(a.name)}</b>
      <span class="wctx">${F.doors.filter((d) => d.aisle === a.id).length} Tür(en)</span><span class="grow"></span>
      <button class="btn ghost icon" data-fo="up" data-aisle="${a.id}" ${k === 0 ? 'disabled' : ''} title="Block nach oben">${ic('up')}</button>
      <button class="btn ghost icon" data-fo="down" data-aisle="${a.id}" ${k === F.order.length - 1 ? 'disabled' : ''} title="Block nach unten">${ic('down')}</button>
      <button class="btn ${m.v ? 'on2' : 'ghost'}" data-fm="v" data-aisle="${a.id}" title="Reihen oben/unten tauschen">⇅ Spiegeln</button>
      <button class="btn ${m.h ? 'on2' : 'ghost'}" data-fm="h" data-aisle="${a.id}" title="Gestellreihenfolge links/rechts spiegeln">⇄ Spiegeln</button></div>
      <svg class="fsvg" data-fsvg="${a.id}" width="${B.w + FPAD * 2}" height="${B.h + 30}" style="${UI.doorMode ? 'cursor:crosshair' : ''}"><g transform="translate(${FPAD} 14)">${B.svg}</g></svg></div>`;
  });
  return (
    h +
    `<div class="wctx" style="margin-top:4px">Die Lage der Blöcke gilt nur für den Grundriss. In der Gestellansicht kann die Anordnung über „Anordnung“ übernommen werden.</div></div>`
  );
}
/** Mouse position in floor plan coordinates. */
function floorLocal(svg, aisleId, e) {
  const r = svg.getBoundingClientRect();
  const a = S.aisles.find((x) => x.id === aisleId);
  const B = floorBlock(a);
  const px = e.clientX - r.left - FPAD,
    py = e.clientY - r.top - 14;
  let xc = px / FSC,
    yc = py / FSC;
  if (B.m.h) xc = B.BWc - xc;
  if (B.m.v) yc = B.BHc - yc;
  return { xc, yc, B };
}
let DDRAG = null;
$('#main').addEventListener('mousedown', (e) => {
  if (UI.view !== 'floor') return;
  const dg = e.target.closest('[data-door]');
  if (!dg) return;
  e.preventDefault();
  const d = floorCfg().doors.find((x) => x.id === dg.dataset.door);
  if (!d) return;
  const m = floorCfg().mirror[d.aisle] || {};
  DDRAG = {
    d,
    sx: e.clientX,
    sy: e.clientY,
    x0: d.x,
    y0: d.y,
    mh: m.h ? -1 : 1,
    mv: m.v ? -1 : 1,
    moved: false,
    snap: JSON.stringify(S),
  };
});
window.addEventListener('mousemove', (e) => {
  if (!DDRAG) return;
  const dx = (e.clientX - DDRAG.sx) / FSC / UI_FLOORZ(),
    dy = (e.clientY - DDRAG.sy) / FSC / UI_FLOORZ();
  if (Math.abs(dx) + Math.abs(dy) > 1) DDRAG.moved = true;
  DDRAG.d.x = Math.round((DDRAG.x0 + dx * DDRAG.mh) / 5) * 5;
  DDRAG.d.y = Math.round((DDRAG.y0 + dy * DDRAG.mv) / 5) * 5;
  requestAnimationFrame(() => {
    if (UI.view === 'floor') renderMain();
  });
});
window.addEventListener('mouseup', () => {
  if (!DDRAG) return;
  const D = DDRAG;
  DDRAG = null;
  if (D.moved) {
    hist.push(D.snap);
    fut = [];
    persist();
    renderHeader();
  }
  UI.sel = { t: 'door', id: D.d.id };
  UI.doorMode = false;
  renderMain();
  renderInspector();
});
const UI_FLOORZ = () => 1;
/** Click handling in the floor plan. */
function floorClick(e) {
  const t = e.target;
  if (t.closest('[data-faisle]')) {
    addAisle();
    return true;
  }
  if (t.closest('[data-fdoor]')) {
    UI.doorMode = !UI.doorMode;
    renderMain();
    return true;
  }
  const fo = t.closest('[data-fo]');
  if (fo) {
    const F = floorCfg();
    const i = F.order.indexOf(fo.dataset.aisle),
      ni = i + (fo.dataset.fo === 'up' ? -1 : 1);
    if (ni < 0 || ni >= F.order.length) return true;
    commit();
    F.order.splice(i, 1);
    F.order.splice(ni, 0, fo.dataset.aisle);
    renderAll();
    return true;
  }
  const fm = t.closest('[data-fm]');
  if (fm) {
    const F = floorCfg();
    commit();
    const m = (F.mirror[fm.dataset.aisle] = F.mirror[fm.dataset.aisle] || {});
    m[fm.dataset.fm] = !m[fm.dataset.fm];
    renderAll();
    return true;
  }
  const fs = t.closest('[data-fsel]');
  if (fs) {
    UI.sel = { t: 'aisle', id: fs.dataset.fsel };
    renderMain();
    renderInspector();
    return true;
  }
  if (t.closest('[data-door]')) return true;
  const svg = t.closest('[data-fsvg]');
  if (svg && UI.doorMode) {
    const aid = svg.dataset.fsvg;
    const { xc, yc, B } = floorLocal(svg, aid, e);
    const aisleTop = B.m.v ? B.BHc - B.aisleY / FSC - (S.settings.aisleWidth || 120) : B.aisleY / FSC;
    const inAisle = yc >= aisleTop - 10 && yc <= aisleTop + (S.settings.aisleWidth || 120) + 10;
    commit();
    const F = floorCfg();
    const n = F.doors.filter((d) => d.aisle === aid).length + 1;
    const d = {
      id: uid(),
      aisle: aid,
      x: Math.round(xc / 5) * 5,
      y: Math.round(yc / 5) * 5,
      len: inAisle ? S.settings.aisleWidth || 120 : 140,
      rot: inAisle ? 90 : 0,
      label: 'Tür ' + n,
    };
    F.doors.push(d);
    UI.doorMode = false;
    UI.sel = { t: 'door', id: d.id };
    renderAll();
    toast('Tür gesetzt – zum Verschieben ziehen', 'ok');
    return true;
  }
  return false;
}
/** Inspector for a door. */
function inspDoor(d) {
  const a = S.aisles.find((x) => x.id === d.aisle);
  return (
    inspHead('aisle', d.label || 'Tür', 'Zweiteilige Schiebetür · ' + (a ? a.name : '')) +
    `<div class="insp" data-scope="door">
    ${fld('Bezeichnung', inp('label', d.label))}
    ${fld('Breite der Öffnung (cm)', inp('len', d.len, 'number', 'min="40" step="10"'))}
    ${fld('Ausrichtung', `<div class="seg full"><button data-set="rot" data-val="0" class="${d.rot !== 90 ? 'on' : ''}">Waagerecht</button><button data-set="rot" data-val="90" class="${d.rot === 90 ? 'on' : ''}">Senkrecht</button></div>`)}
    <div class="grid2">${fld('Position X (cm)', inp('x', d.x, 'number', 'step="5"'))}${fld('Position Y (cm)', inp('y', d.y, 'number', 'step="5"'))}</div>
    <div class="wctx">Im Grundriss mit der Maus verschieben. Position relativ zum Gang-Block (ungespiegelt).</div>
    <div class="actions"><button class="btn danger" data-act="delDoor">${ic('trash')}Tür löschen</button></div></div>`
  );
}
