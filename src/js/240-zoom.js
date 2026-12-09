/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – zoom.js
 * Zoom and the magnified single-rack view.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
const ZSTEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
/** Zoom percentage label. */
function zoomLabel() {
  const b = $('#zoomLbl');
  if (b) b.textContent = Math.round(UI.zoom * 100) + ' %';
}
/** Sets the zoom level. */
function setZoom(z, mx, my) {
  z = Math.max(0.25, Math.min(4, +z.toFixed(3)));
  if (WS) {
    cancelAnimationFrame(WS.raf);
    WS = null;
  }
  const m = $('#main'),
    cv = $('#main .canvas');
  if (!cv) {
    UI.zoom = z;
    return;
  }
  const r = m.getBoundingClientRect();
  const px = mx == null ? r.width / 2 : mx - r.left,
    py = my == null ? r.height / 2 : my - r.top;
  const cx = (m.scrollLeft + px) / UI.zoom,
    cy = (m.scrollTop + py) / UI.zoom;
  UI.zoom = z;
  cv.style.zoom = z;
  m.scrollLeft = cx * z - px;
  m.scrollTop = cy * z - py;
  zoomLabel();
  persist();
}
/** Zooms one step in or out. */
function zoomStep(dir) {
  const z = UI.zoom;
  const n = dir > 0 ? ZSTEPS.find((s) => s > z + 0.001) : [...ZSTEPS].reverse().find((s) => s < z - 0.001);
  if (n) setZoom(n);
}
/** Fits racks to the window width. */
function zoomFit() {
  const m = $('#main'),
    cv = $('#main .canvas');
  if (!cv) return;
  const natW = cv.scrollWidth,
    natH = cv.scrollHeight;
  const z = (m.clientWidth - 40) / natW;
  setZoom(Math.max(0.25, Math.min(2, z)));
  m.scrollLeft = 0;
  m.scrollTop = 0;
}
let wheelAcc = null;
/** Own scroll target of the rack view (null = none running). */
let WS = null;
/**
 * Mouse wheel in the rack view: the wheel scrolls only vertically, Shift + wheel or a tilted wheel only
 * horizontally. Scrolling is animated here instead of by the browser, so no smooth-scroll animation of the
 * browser can run on after a sideways scroll and let the view drift diagonally.
 */
function wheelScroll(e) {
  const m = $('#main');
  const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? m.clientHeight : 1;
  let dx = e.deltaX * unit,
    dy = e.deltaY * unit;
  if (e.shiftKey && !dx) {
    dx = dy;
    dy = 0;
  }
  const horiz = Math.abs(dx) > Math.abs(dy);
  e.preventDefault();
  const maxL = m.scrollWidth - m.clientWidth,
    maxT = m.scrollHeight - m.clientHeight;
  if (!WS) WS = { l: m.scrollLeft, t: m.scrollTop, raf: 0 };
  if (horiz) WS.l = Math.max(0, Math.min(maxL, WS.l + dx));
  else WS.t = Math.max(0, Math.min(maxT, WS.t + dy));
  if (WS.raf) return;
  const step = () => {
    if (!WS) return;
    const l = m.scrollLeft + (WS.l - m.scrollLeft) * 0.35,
      t = m.scrollTop + (WS.t - m.scrollTop) * 0.35;
    const done = Math.abs(WS.l - l) < 1 && Math.abs(WS.t - t) < 1;
    m.scrollTo({ left: done ? WS.l : l, top: done ? WS.t : t, behavior: 'instant' });
    if (done) WS = null;
    else WS.raf = requestAnimationFrame(step);
  };
  WS.raf = requestAnimationFrame(step);
}
// scrolling by other means (scrollbar, keyboard, zoom) ends our own animation
$('#main').addEventListener('mousedown', () => {
  if (WS) cancelAnimationFrame(WS.raf);
  WS = null;
});
$('#main').addEventListener(
  'wheel',
  (e) => {
    if (UI.view !== 'racks') return;
    if (!(e.ctrlKey || e.metaKey)) {
      wheelScroll(e);
      return;
    }
    e.preventDefault();
    const f = Math.exp(-e.deltaY * 0.0022);
    const z = UI.zoom * f;
    if (wheelAcc) cancelAnimationFrame(wheelAcc);
    wheelAcc = requestAnimationFrame(() => setZoom(z, e.clientX, e.clientY));
  },
  { passive: false },
);
let RZ = null;
/** Opens the magnified single-rack view. */
function openRackZoom(id) {
  if (!S.racks[id]) return;
  RZ = { id, face: 'FB', z: 1.5, sel: null };
  const bg = modal(
    `${ic('rack', 'i', 'vertical-align:-3px')} Gestell-Lupe`,
    '<div id="rzBody"></div>',
    [{ label: 'Schließen' }],
    true,
  );
  bg.querySelector('.modal').style.width = 'min(1500px,97vw)';
  bg.querySelector('.modal-b').style.overflow = 'hidden';
  const body = bg.querySelector('#rzBody');
  body.addEventListener('click', (e) => {
    const f = e.target.closest('[data-rf]');
    if (f) {
      RZ.face = f.dataset.rf;
      renderRackZoom();
      return;
    }
    const z = e.target.closest('[data-rz]');
    if (z) {
      RZ.z = +z.dataset.rz;
      renderRackZoom();
      return;
    }
    const dv = e.target.closest('.dev[data-item]');
    if (dv) {
      const it = findItem(dv.dataset.item);
      if (e.detail === 2 && it && it.item.cat === 'patch') {
        openPatchView(it.item.id);
        return;
      }
      RZ.sel = dv.dataset.item;
      UI.sel = { t: 'item', id: RZ.sel };
      renderInspector();
      renderRackZoom();
    }
  });
  body.addEventListener(
    'wheel',
    (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      RZ.z = Math.max(0.5, Math.min(4, RZ.z * Math.exp(-e.deltaY * 0.0022)));
      const el = body.querySelector('.rz');
      if (el) el.style.zoom = RZ.z;
      clearTimeout(RZ.t);
      RZ.t = setTimeout(renderRackZoom, 250);
    },
    { passive: false },
  );
  renderRackZoom(true);
}
/** Renders the magnified rack view. */
function renderRackZoom(first) {
  const body = $('#rzBody');
  if (!body || !RZ) return;
  const r = S.racks[RZ.id];
  if (!r) {
    closeModal();
    return;
  }
  const faces = RZ.face === 'FB' ? ['F', 'B'] : [RZ.face];
  const keepSel = UI.sel;
  UI.sel = RZ.sel ? { t: 'item', id: RZ.sel } : null;
  const els = faces.map((f) => renderElev(r, f, true, 'ist')).join('') + renderPwr(r, 'ist');
  UI.sel = keepSel;
  const st = rackStats(r);
  const si = RZ.sel ? findItem(RZ.sel)?.item : null;
  const wrap = body.querySelector('.rzwrap');
  const keep = wrap ? [wrap.scrollLeft, wrap.scrollTop] : null;
  body.innerHTML = `<div class="inline" style="gap:10px;margin-bottom:10px;flex-wrap:wrap"><div><b style="font-size:15px">${esc(r.name)}</b> <span class="wctx">${esc(r.func || '')} · ${r.width}×${r.depth} cm · ${r.height} HE · ${fmtW(st.e)}</span></div><span class="grow"></span>
    ${si ? `<span class="chip">${esc(si.name)} · HE ${si.u}${si.h > 1 ? '–' + (si.u + si.h - 1) : ''}${si.elec != null ? ' · ' + fmtW(si.elec) : ''}</span>` : '<span class="wctx">Klick = Gerät auswählen · Doppelklick auf Patchfeld = Detailansicht · Strg+Mausrad = Zoom</span>'}
    <div class="seg"><button data-rf="F" class="${RZ.face === 'F' ? 'on' : ''}">Vorne</button><button data-rf="B" class="${RZ.face === 'B' ? 'on' : ''}">Hinten</button><button data-rf="FB" class="${RZ.face === 'FB' ? 'on' : ''}">Beide</button></div>
    <div class="seg">${[1, 1.5, 2, 3].map((z) => `<button data-rz="${z}" class="${Math.abs(RZ.z - z) < 0.01 ? 'on' : ''}">${z * 100} %</button>`).join('')}${[1, 1.5, 2, 3].some((z) => Math.abs(RZ.z - z) < 0.01) ? '' : `<button class="on" id="rzLbl" style="min-width:58px;justify-content:center">${Math.round(RZ.z * 100)} %</button>`}</div></div>
    <div class="rzwrap"><div class="rz" style="zoom:${RZ.z}">${els}</div></div>`;
  const w = body.querySelector('.rzwrap');
  if (keep) {
    w.scrollLeft = keep[0];
    w.scrollTop = keep[1];
  }
}
