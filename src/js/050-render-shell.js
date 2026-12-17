/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – render-shell.js
 * Top-level rendering: header, footer, saved indicator.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Available designs: light and three dark greys (A is the default dark design). */
const THEMES = [
  ['light', 'Hell'],
  ['dark', 'Dunkel A – Graphit'],
  ['darkB', 'Dunkel B – Mittelgrau'],
  ['darkC', 'Dunkel C – Schiefer'],
];
/** Switches the design and remembers the last dark variant (used by the start screen toggle). */
function setTheme(key) {
  UI.theme = key;
  if (key !== 'light') UI.lastDark = key;
  document.documentElement.dataset.theme = key;
  persist();
  renderAll();
}
/** Applies the collapsed state of the left and right sidebar. */
function applySides() {
  const a = $('#app');
  if (!a) return;
  a.classList.toggle('lc', !!UI.leftCollapsed);
  a.classList.toggle('rc', !!UI.rightCollapsed);
}
/** Opens or collapses a sidebar ('left' | 'right'); on = true opens it. */
function setSide(side, open) {
  if (side === 'left') UI.leftCollapsed = !open;
  else UI.rightCollapsed = !open;
  applySides();
  persist();
}
$('#roomBtn').onclick = (e) => {
  e.stopPropagation();
  if ($('.ctx.roommenu')) return closeCtx();
  roomMenu(e.currentTarget);
};
$('#togLeft').onclick = () => setSide('left', !!UI.leftCollapsed);
$('#togRight').onclick = () => setSide('right', !!UI.rightCollapsed);
$$('.sidestrip').forEach((s) => (s.onclick = () => setSide(s.dataset.side, true)));
/** Selection state seen by the inspector last time (null = not rendered yet). */
let INSP_HAD_SEL = null;
/** Opens the inspector when something gets selected and collapses it when the selection is cleared. */
function syncInspectorSide(has) {
  if (INSP_HAD_SEL !== null && has !== INSP_HAD_SEL) {
    UI.rightCollapsed = !has;
    applySides();
  }
  INSP_HAD_SEL = has;
}
/** Re-renders the whole UI. */
function renderAll() {
  _zielCache = null;
  pruneCables();
  syncAllFrames();
  renderHeader();
  renderTemplates();
  renderMain();
  renderInspector();
  renderFooter();
  updateDatalist();
  persist();
}
/** Header: project name, buttons, counters. */
function renderHeader() {
  $('#projName').value = S.name;
  $('#roomLbl').textContent = roomLabel();
  // functional rooms have no floor plan
  $('#viewSeg [data-v=floor]').classList.toggle('disabledv', curRoom()?.kind === 'func');
  $$('#viewSeg button').forEach((b) => b.classList.toggle('on', b.dataset.v === UI.view));
  $('#undoBtn').disabled = !hist.length;
  $('#redoBtn').disabled = !fut.length;
  const w = checks();
  const b = $('#warnBadge');
  b.textContent = w.length;
  b.classList.toggle('ok', !w.length);
  const t = S.todos.filter((x) => !x.done).length;
  const tb = $('#todoBadge');
  tb.textContent = t;
  tb.style.display = t ? '' : 'none';
  document.documentElement.dataset.theme = UI.theme;
  applySides();
}
/** Footer status line. */
function renderFooter() {
  const racks = rackList();
  let e = 0,
    k = 0,
    used = 0,
    tot = 0,
    fib = 0;
  for (const r of racks) {
    const s = rackStats(r);
    e += s.e;
    k += s.k;
    used += s.used;
    tot += r.height;
    fib += s.fib;
  }
  const oi = S.issues.filter((i) => i.status === 'open').length;
  $('#footer').innerHTML =
    `<span><span class="dot" id="saveDot"></span><span id="saveTxt">Lokal gespeichert</span></span>
   <span>Gänge <b>${S.aisles.filter((a) => !isFurn(a)).length}</b></span>${S.aisles.some(isFurn) ? `<span>Möbel <b>${S.aisles.filter(isFurn).length}</b></span>` : ''}<span>Gestelle <b>${racks.length}</b></span>
   <span>HE belegt <b>${used}</b> / ${tot}</span><span>${ic('bolt', 'i', 'width:12px;height:12px;vertical-align:-2px')} Elektro <b>${fmtKW(e)} kW</b></span>
   <span>${ic('snow', 'i', 'width:12px;height:12px;vertical-align:-2px')} Klima <b>${fmtKW(k)} kW</b></span><span>SM-Fasern <b>${fib}</b></span>
   ${oi ? `<span style="cursor:pointer;color:var(--warn)" id="footWiz">${ic('wand', 'i', 'width:12px;height:12px;vertical-align:-2px')} Import-Assistent: <b>${oi}</b> offen</span>` : ''}
   <span class="grow"></span><span>Klima = ${S.settings.klimaFactor.toLocaleString(LOCALE())} × Elektro</span><span style="color:var(--text3)">Rackfrog v${APP_VER}</span>`;
  const fw = $('#footWiz');
  if (fw) fw.onclick = () => openWizard();
}
/** Updates the "saved" indicator. */
function setSaved(ok) {
  const d = $('#saveDot'),
    t = $('#saveTxt');
  if (!d) return;
  d.style.background = ok ? 'var(--ok)' : 'var(--bad)';
  t.textContent = ok ? 'Lokal gespeichert' : 'Speichern fehlgeschlagen';
}
/** Fills the rack-name suggestions used by target inputs. */
function updateDatalist() {
  const set = new Set(rackList().map(shortRack));
  rackList().forEach((r) =>
    r.items.forEach((it) =>
      (it.segs || []).forEach((s) => {
        if (s.target) set.add(s.target);
      }),
    ),
  );
  // external rooms: from all targets plus the project's room list
  const rooms = new Set([...(S.extRooms || []), ...(S.rooms || []).map((r) => r.name)]);
  rackList().forEach((r) =>
    r.items.forEach((it) =>
      (it.segs || []).forEach((s) => {
        if (s.ext && s.room) rooms.add(s.room.trim());
      }),
    ),
  );
  $('#dlRooms').innerHTML = [...rooms]
    .sort((a, b) => a.localeCompare(b, 'de', { numeric: true }))
    .map((x) => `<option value="${esc(x)}">`)
    .join('');
  for (const t of [...set]) if (isExtTarget(t)) set.delete(t);
  $('#dlRacks').innerHTML = [...set]
    .sort((a, b) => a.localeCompare(b, 'de', { numeric: true }))
    .map((x) => `<option value="${esc(x)}">`)
    .join('');
}
