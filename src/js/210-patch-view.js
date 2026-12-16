/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – patch-view.js
 * Patch panel detail view (true-to-scale drawing, editing, statuses).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
const PVC = {
  os2: '#f2c21b',
  om3: '#00c2c7',
  om4: '#b07cff',
  rj: '#3b82f6',
  mpo: '#22c55e',
  other: '#9aa0a6',
};
let PV = null;
/** Internal/external state of the target fields in the detail view bar (null = from the first selected segment). */
let PV_EXT = null;
/**
 * Moves segment i to position j. Blocks and cassettes have fixed places: the two places swap their content.
 * Generic segments are re-ordered. Returns the new index of the moved segment.
 */
function moveSeg(it, i, j) {
  if (i === j || j < 0 || j >= it.segs.length) return i;
  if (it.panel === 'generic') {
    const [sg] = it.segs.splice(i, 1);
    it.segs.splice(j, 0, sg);
  } else [it.segs[i], it.segs[j]] = [it.segs[j], it.segs[i]];
  return j;
}
/** Port colour by fibre/medium type. */
function fiberCol(it, sg) {
  const m = (sg && sg.media) || it.media || '';
  return m.includes('OM3') ? PVC.om3 : m.includes('OM4') ? PVC.om4 : PVC.os2;
}
/** Short medium name for labels: "SMF (OS2)" → "OS2". */
const mediaShort = (m) => (String(m).match(/\(([^)]+)\)/) || [])[1] || m;
/** All media used by a patch panel (panel default plus segment overrides). */
function mediaOf(it) {
  const set = new Set();
  for (const sg of it.segs || []) if (sg && sg.conn) set.add(sg.media || it.media || '');
  if (!set.size && it.media) set.add(it.media);
  return [...set].filter(Boolean);
}
/** SVG: LC duplex port (horizontal). */
const lcd = (x, y, c) =>
  `<rect x="${x}" y="${y}" width="13.4" height="9.4" rx=".9" fill="${c}"/><rect x="${x + 1.5}" y="${y + 2.2}" width="4.6" height="5" rx=".5" fill="#111"/><rect x="${x + 7.3}" y="${y + 2.2}" width="4.6" height="5" rx=".5" fill="#111"/><circle cx="${x + 3.8}" cy="${y + 4.7}" r=".9" fill="#e8e8e8"/><circle cx="${x + 9.6}" cy="${y + 4.7}" r=".9" fill="#e8e8e8"/>`;
/** SVG: SC duplex port (horizontal). */
const scd = (x, y, c) =>
  `<rect x="${x}" y="${y}" width="25" height="11" rx="1" fill="${c}"/><rect x="${x + 2}" y="${y + 2}" width="9.5" height="7" rx=".6" fill="#111"/><rect x="${x + 13.5}" y="${y + 2}" width="9.5" height="7" rx=".6" fill="#111"/><circle cx="${x + 6.75}" cy="${y + 5.5}" r="1.2" fill="#e8e8e8"/><circle cx="${x + 18.25}" cy="${y + 5.5}" r="1.2" fill="#e8e8e8"/>`;
/** SVG: RJ45 port. */
const rj45 = (x, y) =>
  `<rect x="${x}" y="${y}" width="13.4" height="11.8" rx=".9" fill="${PVC.rj}"/><rect x="${x + 1.7}" y="${y + 1.8}" width="10" height="7.2" rx=".4" fill="#0d0e10"/><rect x="${x + 4.7}" y="${y + 9}" width="4" height="1.6" fill="#0d0e10"/>`;
/** SVG: MPO port. */
const mpoS = (x, y) =>
  `<rect x="${x}" y="${y}" width="14" height="8" rx=".8" fill="${PVC.mpo}"/><rect x="${x + 2}" y="${y + 2.6}" width="10" height="2.8" rx=".4" fill="#111"/><rect x="${x + 6}" y="${y + 0.6}" width="2" height="1.4" fill="#111"/>`;
/** Opens the patch panel detail view. */
function openPatchView(id) {
  const f = findItem(id);
  if (!f) return;
  PV = { id, face: 'front', sel: new Set(), grp: null };
  PV_EXT = null;
  const bg = modal(
    `${ic('patch', 'i', 'vertical-align:-3px')} Patchfeld – Detailansicht`,
    '<div class="pv" id="pvBody"></div>',
    [{ label: 'Schließen' }],
    true,
  );
  bg.querySelector('.modal').style.width = 'min(1340px,97vw)';
  bg.querySelector('#pvBody').addEventListener('click', pvClick);
  bg.querySelector('#pvBody').addEventListener('change', (e) => {
    if (!e.target.matches('.pvStat')) return;
    const f = findItem(PV.id);
    if (f) setStatus(f.item, PV.sel, PV.grp, e.target.value);
    renderPV();
  });
  // keys go to the document (the dialog itself has no focus); capture so the rack shortcuts do not act
  const onKey = (e) => {
    if (!document.body.contains(bg)) return document.removeEventListener('keydown', onKey, true);
    if (e.key === 'Enter' && e.target.closest('.pvbar')) {
      e.preventDefault();
      e.target.closest('.pvbar').querySelector('[data-pa=apply]')?.click();
      return;
    }
    if (e.target.matches('input, select, textarea')) return;
    const f = findItem(PV.id);
    if (!f || !PV.sel.size) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      PV.sel = pvAct(f.item, PV.sel, 'clear', bg) || new Set();
      renderPV();
    } else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && PV.sel.size === 1) {
      e.preventDefault();
      e.stopPropagation();
      const i = [...PV.sel][0];
      commit();
      const j = moveSeg(f.item, i, i + (e.key === 'ArrowLeft' ? -1 : 1));
      if (j === i) hist.pop();
      PV.sel = new Set([j]);
      renderAll();
      renderPV();
    }
  };
  document.addEventListener('keydown', onKey, true);
  // drag a segment / block onto another place to move it
  const body = bg.querySelector('#pvBody');
  let drag = null;
  body.addEventListener('mousedown', (e) => {
    const sl = e.target.closest('.pvsvg [data-slot]');
    if (!sl || e.button !== 0) return;
    drag = { i: +sl.dataset.slot, x: e.clientX, y: e.clientY, on: false };
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
      drag.on = true;
      body.classList.add('pvdragging');
    }
    if (!drag.on) return;
    body.querySelectorAll('.dropslot').forEach((x) => x.classList.remove('dropslot'));
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pvsvg [data-slot]');
    if (over && +over.dataset.slot !== drag.i) over.classList.add('dropslot');
  });
  window.addEventListener('mouseup', (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    body.classList.remove('pvdragging');
    if (!d.on) return;
    PV.noClick = true; // the click that may follow the drag must not change the selection
    setTimeout(() => PV && (PV.noClick = false), 0);
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pvsvg [data-slot]');
    const f = findItem(PV.id);
    if (!over || !f) return renderPV();
    const j = +over.dataset.slot;
    if (j === d.i) return renderPV();
    commit();
    PV.sel = new Set([moveSeg(f.item, d.i, j)]);
    PV.grp = null;
    renderAll();
    renderPV();
    toast('Verschoben', 'ok');
  });
  renderPV();
}
/** Shortens text for SVG labels. */
function pvTxt(t, max) {
  t = t || '';
  return esc(t.length > max ? t.slice(0, max - 1) + '…' : t);
}
/** SVG group wrapper for a clickable slot. */
function slotG(i, o) {
  const dim = o.hl && !o.hl.has(i);
  return `<g class="slot-g${dim ? ' dimslot' : ''}" data-slot="${i}">`;
}
/** Detail drawing of a "Modulares Blocksystem" panel. */
function pvBlock(it, X0, UW, HE, o) {
  let g = '';
  const mw = UW / 8;
  const fc = fiberCol(it);
  it.segs.forEach((s, i) => {
    const row = Math.floor(i / 8),
      col = i % 8;
    const x = X0 + col * mw + 1,
      y = row * HE + 2.2,
      w = mw - 2,
      h = HE - 4.4;
    const sel = o.sel.has(i),
      hl = o.hl && o.hl.has(i);
    g +=
      slotG(i, o) +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2" fill="${s.conn ? (hl ? '#16263f' : '#18191c') : 'url(#pvh)'}" stroke="${sel ? '#4797ff' : hl ? '#6aa9ff' : '#3a3d44'}" stroke-width="${sel ? 1.1 : hl ? 0.7 : 0.35}"/>
      <text x="${x + 1.6}" y="${y + 4.6}" font-size="3" fill="#8b8e96" font-weight="700">B${i + 1}${s.media && s.media !== it.media ? ' · ' + esc(mediaShort(s.media)) : ''}</text>`;
    if (s.conn) {
      const t = s.target || '';
      const tc = !t ? '#6f727a' : resolveRack(t) ? '#ffffff' : looksRack(t) ? '#ff8b92' : '#c9ccd3';
      g += `<rect x="${x + 1}" y="${y + h - 2.4}" width="${w - 2}" height="1.7" rx=".6" fill="${stCol(segSt(s))}"><title>${esc(PSTATUS[segSt(s)].l)}</title></rect><text x="${x + w - 1.6}" y="${y + 4.6}" font-size="3.4" fill="${tc}" text-anchor="end" font-weight="700">${pvTxt(t || 'ohne Ziel', 13)}</text>`;
      const cat = s.conn === 'CAT';
      const pw = 13.4,
        gap = (w - 3 * pw) / 4;
      const ry = cat ? [y + 9.2, y + 24.6] : [y + 11, y + 25];
      const sfc = fiberCol(it, s);
      for (let k = 0; k < 6; k++) {
        const cx = x + gap + (k % 3) * (pw + gap),
          cy = ry[k < 3 ? 0 : 1];
        g +=
          `<g class="ppt" data-pport="${i}:${k}"><title>${esc(o.pn?.get(`${i}:${k}`) || '')}</title><text x="${cx + pw / 2}" y="${cy - 0.9}" font-size="2.5" fill="#a4a7ae" text-anchor="middle">${k + 1}</text>` +
          (cat ? rj45(cx, cy) : lcd(cx, cy, sfc)) +
          '</g>';
      }
    } else
      g += `<text x="${x + w / 2}" y="${y + h / 2 + 2.5}" font-size="3.4" fill="#6f727a" text-anchor="middle">leer</text>`;
    g += '</g>';
  });
  return g;
}
/* Breakout cassette: 3 groups (one MPO each) stacked, 4× LC duplex per group, numbered 1–4 within each group */
/** Detail drawing of a breakout cassette carrier. */
function pvBreakout(it, X0, UW, HE, rear, o) {
  let g = '';
  const cw = UW / 4;
  const fc = fiberCol(it);
  it.segs.forEach((s, i) => {
    const row = Math.floor(i / 4),
      col = i % 4;
    const x = X0 + col * cw + 1,
      y = row * HE + 2.2,
      w = cw - 2,
      h = HE - 4.4,
      sel = o.sel.has(i),
      hl = o.hl && o.hl.has(i);
    g +=
      slotG(i, o) +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2" fill="${s.conn ? (hl ? '#16263f' : '#18191c') : 'url(#pvh)'}" stroke="${sel ? '#4797ff' : hl ? '#6aa9ff' : '#3a3d44'}" stroke-width="${sel ? 1.1 : hl ? 0.7 : 0.35}"/>
      <text x="${x + 1.6}" y="${y + 4.3}" font-size="2.9" fill="#8b8e96" font-weight="700">K${i + 1}${s.media && s.media !== it.media ? ' · ' + esc(mediaShort(s.media)) : ''}</text>`;
    if (s.conn) {
      g += `<text x="${x + w - 1.6}" y="${y + 4.3}" font-size="3.2" fill="#ffffff" text-anchor="end" font-weight="700">${pvTxt(s.target || 'ohne Ziel', 24)}</text>`;
      const rows = [y + 6.4, y + 17.6, y + 28.8];
      for (let gr = 0; gr < 3; gr++) {
        const ry = rows[gr];
        const gsel = sel && o.grp && o.grp.has(gr);
        g += `<rect data-grp="${gr}" x="${x + 0.6}" y="${ry - 0.9}" width="${w - 1.2}" height="10.9" rx=".8" fill="${gsel ? 'rgba(71,151,255,.16)' : 'rgba(0,0,0,0)'}" stroke="${gsel ? '#4797ff' : 'none'}" stroke-width=".5"/><rect x="${x + 0.9}" y="${ry}" width="1.4" height="9.4" rx=".5" fill="${stCol(segSt(s, gr))}" pointer-events="none"><title>${esc(PSTATUS[segSt(s, gr)].l)}</title></rect><text x="${x + 3}" y="${ry + 6.6}" font-size="3.2" fill="#e9eaee" font-weight="800" pointer-events="none">G${gr + 1}</text>`;
        if (rear) {
          g +=
            `<g class="ppt" data-pport="${i}:${gr}:mpo"><title>${esc(o.pn?.get(`${i}:${gr}:mpo`) || '')}</title>` +
            mpoS(x + 12, ry + 0.7) +
            `<text x="${x + 28}" y="${ry + 6.2}" font-size="2.6" fill="#a4a7ae">MPO8 · 4× LCDU</text></g>`;
        } else {
          const pw = 13.4,
            x0 = x + 10.5,
            step = (w - 12.5) / 4;
          for (let k = 0; k < 4; k++) {
            const cx = x0 + k * step + 2.6;
            g +=
              `<g class="ppt" data-pport="${i}:${gr}:${k}"><title>${esc(o.pn?.get(`${i}:${gr}:${k}`) || '')}</title><text x="${cx - 1.2}" y="${ry + 6.2}" font-size="2.5" fill="#a4a7ae" text-anchor="end">${k + 1}</text>` +
              lcd(cx, ry, fiberCol(it, s)) +
              '</g>';
          }
        }
      }
    } else
      g += `<text x="${x + w / 2}" y="${y + h / 2 + 2.5}" font-size="3.4" fill="#6f727a" text-anchor="middle">leer</text>`;
    g += '</g>';
  });
  return g;
}
/** Detail drawing of a generic 19" patch panel. */
function pvGeneric(it, X0, UW, HE, o) {
  const H = it.h * HE;
  const segs = it.segs || [];
  let g = '';
  const fc = fiberCol(it);
  const dims = (c) => PDIM[c] || PDIM.LCDU;
  const tot = segs.reduce((a, s) => a + (+s.n || 0), 0);
  if (!tot)
    return `<text x="${X0 + UW / 2}" y="${H / 2 + 1.5}" text-anchor="middle" font-size="4" fill="#6f727a">Keine Ports – „Segment“ anlegen</text>`;
  const ph = Math.max(...segs.filter((s) => +s.n).map((s) => dims(s.conn)[1]));
  const maxRows = Math.max(1, Math.floor((H - 7) / (ph + 3.6)));
  const widthFor = (rws) =>
    segs.reduce((a, s) => {
      const n = +s.n || 0;
      if (!n) return a;
      const [pw] = dims(s.conn);
      return a + Math.ceil(n / rws) * (pw + 2.2) + 4;
    }, 0);
  let rows = 1;
  while (rows < maxRows && widthFor(rows) > UW) rows++;
  const sc = Math.min(1, UW / widthFor(rows));
  // Ports keep their real size. If there is spare room, every segment is stretched in proportion
  // to its natural width and its ports are spread evenly, so the segments always fill the panel width.
  const used = segs.filter((s) => +s.n);
  const gap = 4 * sc;
  const natural = used.reduce((a, s) => a + Math.ceil(+s.n / rows) * (dims(s.conn)[0] + 2.2) * sc, 0);
  const stretch = Math.max(1, (UW - gap * (used.length - 1)) / natural);
  let x = X0 + (UW - (natural * stretch + gap * (used.length - 1))) / 2;
  let nr = 1;
  const band = (H - 7) / rows;
  segs.forEach((s, i) => {
    const n = +s.n || 0;
    if (!n) return;
    const [pw, sh] = dims(s.conn);
    const cols = Math.ceil(n / rows);
    const step = (pw + 2.2) * sc * stretch; // horizontal pitch of one port column
    const gw = cols * step;
    const sel = o.sel.has(i),
      hl = o.hl && o.hl.has(i);
    g +=
      slotG(i, o) +
      `<rect x="${x - 1.2}" y="1" width="${gw + 1}" height="${H - 2}" rx="1" fill="${sel ? 'rgba(71,151,255,.14)' : hl ? 'rgba(71,151,255,.08)' : 'rgba(0,0,0,0)'}" stroke="${sel ? '#4797ff' : hl ? '#6aa9ff' : '#4a4d55'}" stroke-width="${sel ? 0.7 : 0.35}"/>
      <rect x="${x - 0.6}" y="6.1" width="${gw - 0.2}" height="1.2" rx=".5" fill="${stCol(segSt(s))}"/><text x="${x + gw / 2 - 1}" y="5" font-size="3.3" fill="${s.target ? '#ffffff' : '#6f727a'}" font-weight="700" text-anchor="middle">${pvTxt(s.target || 'ohne Ziel', Math.max(6, Math.floor(gw / 2.1)))}</text>`;
    const port = genericPort(s, fiberCol(it, s));
    for (let rr = 0; rr < rows; rr++)
      for (let c = 0; c < cols; c++) {
        const k = rr * cols + c;
        if (k >= n) break;
        const cx = x + c * step + (step - (pw + 2.2) * sc) / 2,
          cy = 7 + rr * band + Math.max(0, (band - sh * sc) / 2) + 1.2;
        g += `<g class="ppt" data-pport="${i}:${k}" transform="translate(${cx} ${cy}) scale(${sc})"><title>${esc(o.pn?.get(`${i}:${k}`) || '')}</title><text x="${pw / 2}" y="-.9" font-size="2.5" fill="#a4a7ae" text-anchor="middle">${nr + k}</text>${port}</g>`;
      }
    nr += n;
    x += gw + gap;
    g += '</g>';
  });
  return g;
}
/** Complete detail SVG of a patch panel. */
function pvSvg(it, rear, o) {
  ensureSlots(it);
  o = { ...o, pn: new Map(panelPorts(it).map((p) => [p.key, p.name])) };
  const W = 482.6,
    HE = 44.45,
    H = it.h * HE;
  let g = `<defs><pattern id="pvh" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="3" fill="#1b1c20"/><rect width="1.3" height="3" fill="#24262b"/></pattern>
    <linearGradient id="pvp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#36383e"/><stop offset="1" stop-color="#26282d"/></linearGradient></defs>
    <rect x="0" y="0" width="${W}" height="${H}" rx="1.5" fill="url(#pvp)"/>`;
  for (const x of [0, W - 15.9]) {
    g += `<rect x="${x}" y="0" width="15.9" height="${H}" fill="#2d2f34" stroke="#1a1b1e" stroke-width=".3"/>`;
    for (let u = 0; u < it.h; u++)
      for (const dy of [6.35, 22.225, 38.1])
        g += `<rect x="${x + 4.5}" y="${u * HE + dy - 1.6}" width="6.9" height="3.2" rx="1.6" fill="#0d0e10"/>`;
  }
  const X0 = 19,
    UW = W - 38;
  if (rear && it.panel !== 'breakout')
    g += `<rect x="${X0}" y="2" width="${UW}" height="${H - 4}" rx="1" fill="#202226" stroke="#3a3d44" stroke-width=".4"/><text x="${W / 2}" y="${H / 2 + 1.6}" text-anchor="middle" font-size="4.2" fill="#8b8e96">Rückseite – geschlossene Rückwand</text>`;
  else if (it.panel === 'block') g += pvBlock(it, X0, UW, HE, o);
  else if (it.panel === 'breakout') g += pvBreakout(it, X0, UW, HE, rear, o);
  else g += pvGeneric(it, X0, UW, HE, o);
  return `<svg class="pvsvg" data-pvitem="${it.id}" viewBox="-2 -2 ${W + 4} ${H + 4}" font-family="Lato,Inter,Segoe UI,Arial,sans-serif">${g}</svg>`;
}
/** Renders the detail view dialog. */
function renderPV() {
  const box = $('#pvBody');
  if (!box || !PV) return;
  const f = findItem(PV.id);
  if (!f) {
    closeModal();
    return;
  }
  const it = f.item,
    r = f.rack;
  const rear = PV.face === 'rear';
  const p = portsOf(it);
  const numTxt =
    it.panel === 'block'
      ? 'je Block: erst obere, dann untere Reihe'
      : it.panel === 'breakout'
        ? 'je Gruppe (G1–G3 = je ein MPO): Ports 1–4'
        : 'je Segment: erst obere, dann untere Reihe';
  box.innerHTML = `<div class="inline" style="gap:12px;margin-bottom:10px"><div><b style="font-size:15px">${esc(it.name)}</b><div class="wctx">${esc(r.name)} · HE ${it.u}${it.h > 1 ? '–' + (it.u + it.h - 1) : ''} · im Gestell ${it.side === 'F' ? 'vorne' : 'hinten'} montiert · ${panelName(it.panel)} · Maßstab 19" = 482,6 mm</div></div><span class="grow"></span>
    <div class="seg" id="pvFace"><button data-pf="front" class="${!rear ? 'on' : ''}">Vorderseite</button><button data-pf="rear" class="${rear ? 'on' : ''}">Rückseite</button></div></div>
    ${pvSvg(it, rear, { sel: PV.sel, hl: null, grp: PV.grp })}
    <div class="pvleg">${(mediaOf(it).length ? mediaOf(it) : [it.media || '']).map((m) => `<span><i style="background:${fiberCol(it, { media: m })}"></i>LC/SC · ${esc(m)}</span>`).join('')}<span><i style="background:${PVC.rj}"></i>RJ45</span><span><i style="background:${PVC.mpo}"></i>MPO</span><span>Nummerierung ${numTxt}</span>
    <span style="margin-left:auto">${
      Object.entries(p)
        .map(([k, v]) => v + '× ' + k)
        .join(' · ') || 'unbestückt'
    } · ${fibersOf(it)} SM-Fasern</span></div>${stLegend(it)}${pvBar(it, PV.sel, PV.grp)}`;
}
/** Status legend with counts. */
function stLegend(it) {
  const c = stCounts(it);
  const unit = it.panel === 'block' ? 'Blöcke' : it.panel === 'breakout' ? 'Gruppen' : 'Segmente';
  return `<div class="pvleg" style="margin-top:6px"><span style="color:var(--text3)">Status (${unit}):</span>${Object.entries(
    PSTATUS,
  )
    .map(([k, v]) => (c[k] ? `<span><i style="background:${v.c}"></i>${esc(v.l)} ${c[k]}</span>` : ''))
    .join('')}</div>`;
}
/** Edit bar below the detail drawing. */
function pvBar(it, selSet, grp) {
  const n = selSet.size;
  const lbl = it.panel === 'block' ? 'Blöcke' : it.panel === 'breakout' ? 'Kassetten' : 'Segmente';
  const first = n ? it.segs[[...selSet][0]] : null;
  const dis = n ? '' : 'disabled';
  let h = `<div class="pvbar" data-baritem="${it.id}"><b>${n ? `${n} ${n === 1 ? { Blöcke: 'Block', Kassetten: 'Kassette', Segmente: 'Segment' }[lbl] : lbl} ausgewählt` : `${lbl} anklicken (Shift = mehrere) · ziehen verschiebt · Entf ${it.panel === 'generic' ? 'löscht' : 'leert'}`}</b>`;
  if (it.panel === 'block')
    h += `<select class="pvType" ${dis}><option value="LCDU" ${first?.conn === 'LCDU' ? 'selected' : ''}>LCDU (6×)</option><option value="CAT" ${first?.conn === 'CAT' ? 'selected' : ''}>CAT (6×)</option><option value="" ${first && !first.conn ? 'selected' : ''}>leer</option></select>`;
  else if (it.panel === 'breakout')
    h += `<select class="pvType" ${dis}><option value="CASS" ${first?.conn ? 'selected' : ''}>bestückt (3 Gruppen · 12× LCDU / 3× MPO)</option><option value="" ${first && !first.conn ? 'selected' : ''}>leer</option></select>`;
  else
    h += `<select class="pvType" ${dis}>${Object.keys(CONN)
      .map((k) => `<option value="${k}" ${first?.conn === k ? 'selected' : ''}>${k}</option>`)
      .join(
        '',
      )}</select><input class="pvN" type="number" min="1" max="96" value="${first ? first.n : ''}" style="width:72px" ${n === 1 ? '' : 'disabled'} title="Anzahl Ports">`;
  if (first) normSegTarget(first);
  const ext = PV_EXT ?? !!first?.ext;
  h += `<select class="pvMedia" ${dis} title="Medium der Auswahl"><option value="">Medium wie Patchfeld (${esc(mediaShort(it.media || '–'))})</option>${MEDIA.map((m) => `<option value="${esc(m)}" ${first?.media === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
    <button type="button" class="tgx ${ext ? 'ext' : ''}" data-pa="ext" ${dis} title="${ext ? 'Extern (anderer Raum) – klicken für intern' : 'Intern (dieser Geräteraum) – klicken für extern'}">${ic(ext ? 'extern' : 'home')}</button>${
      ext
        ? `<input class="pvRoom" list="dlRooms" placeholder="Raum *" value="${esc(first?.ext ? first.room || '' : '')}" style="width:130px" ${dis}><input class="pvXr" placeholder="Gestell" value="${esc(first?.ext ? first.xr || '' : first?.target || '')}" style="width:70px" ${dis}>`
        : `<input class="pvTarget" list="dlRacks" placeholder="Gestell (z. B. G03)" value="${esc(first && !first.ext ? first.target || '' : '')}" style="width:150px" ${dis}>`
    }<button class="btn primary" data-pa="apply" ${dis}>${ic('ok')}Übernehmen</button>
    <select class="pvStat" ${dis} title="Status für die Auswahl setzen"><option value="">Status setzen${
      it.panel === 'breakout'
        ? grp && grp.size
          ? ' (G' +
            [...grp]
              .map((g) => g + 1)
              .sort()
              .join(', G') +
            ')'
          : ' (alle Gruppen)'
        : ''
    } …</option>${Object.entries(PSTATUS)
      .map(([k, v]) => `<option value="${k}">${esc(v.l)}</option>`)
      .join('')}</select>
    ${it.panel === 'generic' && [...selSet].some((i) => it.segs[i]?.conn === 'XLR') ? `<span class="seg"><button data-pa="xlrF" class="${[...selSet].every((i) => it.segs[i]?.conn !== 'XLR' || (it.segs[i].xlr || 'F') === 'F') ? 'on' : ''}">Female</button><button data-pa="xlrM" class="${[...selSet].every((i) => it.segs[i]?.conn !== 'XLR' || it.segs[i].xlr === 'M') ? 'on' : ''}">Male</button></span>` : ''}
    <span class="grow"></span><button class="btn ghost" data-pa="all">Alle</button><button class="btn ghost" data-pa="none">Keine</button>`;
  if (it.panel === 'generic')
    h += `<button class="btn" data-pa="add">${ic('plus')}Segment</button><button class="btn danger icon" data-pa="del" title="Ausgewählte Segmente löschen" ${dis}>${ic('trash')}</button>`;
  return h + '</div>';
}
/* Shared edit logic for detail view and compare dialog; returns the new selection or null */
/** Edit actions shared by detail view and compare view. */
function pvAct(it, selSet, a, root) {
  if (a === 'all') return new Set(it.segs.map((_, i) => i));
  if (a === 'none') return new Set();
  if (a === 'ext') {
    // switches the target fields of the bar between internal and external (applied with "Übernehmen")
    const first = it.segs[[...selSet][0]];
    PV_EXT = !(PV_EXT ?? !!first?.ext);
    return selSet;
  }
  commit();
  if (a === 'clear') {
    // Delete key: fixed places (blocks, cassettes) are emptied, generic segments are removed
    if (it.panel === 'generic') it.segs = it.segs.filter((_, i) => !selSet.has(i));
    else
      for (const i of selSet)
        if (it.segs[i]) it.segs[i] = { conn: '', n: it.segs[i].n, target: '', ext: false };
    toast(it.panel === 'generic' ? `${selSet.size} gelöscht` : `${selSet.size} geleert`, 'ok');
    renderAll();
    return new Set();
  }
  if (a === 'apply') {
    const ty = root.querySelector('.pvType').value,
      ext = !!root.querySelector('.pvRoom'),
      tg = ext ? '' : root.querySelector('.pvTarget').value.trim(),
      room = ext ? root.querySelector('.pvRoom').value.trim() : '',
      xr = ext ? root.querySelector('.pvXr').value.trim() : '',
      media = root.querySelector('.pvMedia').value,
      ne = root.querySelector('.pvN'),
      nv = ne ? num(ne.value) : null;
    if (ext && !room && ty) {
      toast('Bitte einen Raum für das externe Ziel angeben', 'err');
      hist.pop();
      return null;
    }
    for (const i of selSet) {
      const s = it.segs[i];
      if (!s) continue;
      s.conn = ty;
      s.media = media === it.media ? '' : media;
      if (!ty) {
        s.target = '';
        s.ext = false;
      } else if (ext) {
        Object.assign(s, { ext: true, room, xr });
        s.target = composeExt(s);
      } else Object.assign(s, { ext: false, target: tg });
      if (it.panel === 'generic' && nv != null && selSet.size === 1) s.n = Math.max(0, Math.round(nv));
    }
    if (ext && room) S.extRooms = [...new Set([...(S.extRooms || []), room])];
    PV_EXT = null;
    toast(`${selSet.size} übernommen`, 'ok');
    renderAll();
    return selSet;
  }
  if (a === 'xlrF' || a === 'xlrM') {
    for (const i of selSet) {
      const sg = it.segs[i];
      if (sg && sg.conn === 'XLR') sg.xlr = a === 'xlrM' ? 'M' : 'F';
    }
    renderAll();
    return selSet;
  }
  if (a === 'add') {
    it.segs.push({ conn: 'LCDU', n: 12, target: '' });
    renderAll();
    return new Set([it.segs.length - 1]);
  }
  if (a === 'del') {
    it.segs = it.segs.filter((_, i) => !selSet.has(i));
    renderAll();
    return new Set();
  }
  hist.pop();
  return null;
}
/** Selection logic for breakout groups. */
function grpToggle(sel, grp, i, g, e) {
  if (e.shiftKey || e.ctrlKey || e.metaKey) {
    const s2 = new Set(sel);
    s2.add(i);
    const g2 = new Set(grp || []);
    g2.has(g) ? g2.delete(g) : g2.add(g);
    return { sel: s2, grp: g2.size ? g2 : null };
  }
  return { sel: new Set([i]), grp: new Set([g]) };
}
/** Selection logic for slots (click, Shift, Ctrl). */
const slotToggle = (set, i, e) => {
  if (e.shiftKey || e.ctrlKey || e.metaKey) {
    const n = new Set(set);
    n.has(i) ? n.delete(i) : n.add(i);
    return n;
  }
  return new Set(set.size === 1 && set.has(i) ? [] : [i]);
};
/** Click handling in the detail view. */
function pvClick(e) {
  if (PV.noClick) {
    PV.noClick = false;
    return;
  }
  const f = findItem(PV.id);
  if (!f) return;
  const it = f.item;
  const pf = e.target.closest('[data-pf]');
  if (pf) {
    PV.face = pf.dataset.pf;
    renderPV();
    return;
  }
  const gr = e.target.closest('[data-grp]'),
    sl = e.target.closest('[data-slot]');
  if (gr && sl) {
    const r = grpToggle(PV.sel, PV.grp, +sl.dataset.slot, +gr.dataset.grp, e);
    PV.sel = r.sel;
    PV.grp = r.grp;
    PV_EXT = null;
    renderPV();
    return;
  }
  if (sl) {
    PV.sel = slotToggle(PV.sel, +sl.dataset.slot, e);
    PV.grp = null;
    PV_EXT = null;
    renderPV();
    return;
  }
  const pa = e.target.closest('[data-pa]');
  if (!pa || pa.disabled) return;
  const ns = pvAct(it, PV.sel, pa.dataset.pa, pa.closest('.pvbar'));
  if (ns) PV.sel = ns;
  renderPV();
}
