/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – main-clicks.js
 * Click handling in the main area (selection, double-click, header chips).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
$('#main').addEventListener('click', (e) => {
  const t = e.target;
  if (UI.view === 'todos') {
    if (todoEvent(e)) return;
    const tf = t.closest('[data-tf]');
    if (tf) {
      UI.todoFilter = tf.dataset.tf;
      renderMain();
      persist();
      return;
    }
    const go = t.closest('[data-goto]');
    if (go) {
      const td = S.todos.find((x) => x.id === go.dataset.goto);
      if (td) {
        UI.sel =
          td.item && findItem(td.item)
            ? { t: 'item', id: td.item }
            : td.rack
              ? { t: 'rack', id: td.rack }
              : null;
        UI.view = 'racks';
        renderAll();
        scrollToSel();
      }
      return;
    }
    if (t.closest('[data-act=todoAddMain]')) {
      const v = $('#todoNewMain').value;
      if (!v.trim()) return;
      commit();
      addTodo(v, UI.todoRack, '');
      renderAll();
      return;
    }
    return;
  }
  const zb = t.closest('[data-z]');
  if (zb) {
    const z = zb.dataset.z;
    if (z === 'fit') zoomFit();
    else if (z === '0') setZoom(1);
    else zoomStep(z === '+' ? 1 : -1);
    return;
  }
  if (UI.view === 'floor' && floorClick(e)) return;
  const cvo = t.closest('[data-cvopen]');
  if (cvo) {
    e.stopPropagation();
    openCablingView(cvo.dataset.cvopen);
    return;
  }
  const rcf = t.closest('[data-rconf]');
  if (rcf) {
    openRackConflicts(rcf.dataset.rconf);
    return;
  }
  const rhd = t.closest('.rack-h');
  if (rhd && UI.view === 'racks') {
    const rid = rhd.closest('[data-rack]').dataset.rack;
    const now = Date.now();
    if (LASTCLK.id === 'R' + rid && now - LASTCLK.t < 450) {
      LASTCLK = { id: null, t: 0 };
      openRackZoom(rid);
      return;
    }
    LASTCLK = { id: 'R' + rid, t: now };
  }
  const cm = t.closest('[data-circ]');
  if (cm) {
    // click on a circuit meter: highlight all devices fed by it (click again to end)
    const h = UI.circHl;
    UI.circHl =
      h && h.rack === cm.dataset.crack && h.id === cm.dataset.circ
        ? null
        : { rack: cm.dataset.crack, id: cm.dataset.circ };
    renderMain();
    return;
  }
  if (t.closest('[data-cov]')) {
    UI.cableOv = !UI.cableOv;
    renderMain();
    persist();
    return;
  }
  if (topoClick(e)) return;
  if (t.closest('[data-ghosts]')) {
    UI.hideGhosts = !UI.hideGhosts;
    renderMain();
    persist();
    toast(UI.hideGhosts ? 'Gegenseite ausgeblendet' : 'Gegenseite wird durchscheinend angezeigt');
    return;
  }
  const fb = t.closest('[data-f]');
  if (fb) {
    UI.face = fb.dataset.f;
    renderMain();
    persist();
    return;
  }
  const pb = t.closest('[data-ph]');
  if (pb) {
    UI.phase = pb.dataset.ph;
    _zielCache = null;
    renderMain();
    persist();
    return;
  }
  const hg = t.closest('[data-hlgo]');
  if (hg) {
    hlGo(hg.dataset.hlgo);
    return;
  }
  if (t.closest('[data-hlx]')) {
    UI.hl = null;
    renderMain();
    return;
  }
  const cn = t.closest('[data-conn]');
  if (cn) {
    connClick(cn.dataset.conn);
    return;
  }
  const ab = t.closest('[data-act]');
  const act = ab?.dataset.act;
  if (act === 'wizard') {
    openWizard();
    return;
  }
  if (act === 'rackOrder') {
    e.stopPropagation(); // otherwise the document click handler closes the menu right away
    const r = ab.getBoundingClientRect();
    ctxMenu(
      r.left,
      r.bottom + 6,
      [
        [
          'aisle',
          (UI.rackOrder !== 'floor' ? '✓ ' : '') + 'Gänge wie angelegt',
          () => {
            UI.rackOrder = 'std';
            renderMain();
            persist();
          },
        ],
        [
          'fill',
          (UI.rackOrder === 'floor' ? '✓ ' : '') + 'Gänge und Reihen wie im Grundriss',
          () => {
            UI.rackOrder = 'floor';
            renderMain();
            persist();
          },
        ],
      ],
      260,
    );
    return;
  }
  if (act === 'addAisle') {
    addAisle();
    $('#main').scrollTop = 1e6;
    return;
  }
  if (act === 'addFurn') {
    const rm = curRoom();
    if (rm) furnDialog(rm.id);
    return;
  }
  if (act === 'addPlace') {
    e.stopPropagation(); // keep the menu open
    const a = S.aisles.find((x) => x.id === ab.dataset.furn);
    const rr = ab.getBoundingClientRect();
    if (a)
      ctxMenu(
        rr.left,
        rr.top + 30,
        Object.entries(PLACE_FORMS).map(([k, f]) => [
          'rack',
          `${f.l} <span class="ctxdim">${f.h} HE · ${f.d} cm</span>`,
          () => {
            commit();
            const r = addPlace(a, k);
            UI.sel = { t: 'rack', id: r.id };
            renderAll();
          },
        ]),
        260,
      );
    return;
  }
  if (act === 'addRack') {
    commit();
    const rw = S.aisles.flatMap((a) => a.rows).find((r) => r.id === ab.dataset.row);
    const r = mkRack(S, nextRackName());
    rw.rackIds.push(r.id);
    UI.sel = { t: 'rack', id: r.id };
    renderAll();
    return;
  }
  if (act === 'print') {
    printDialog();
    return;
  }
  const cdc = t.closest('[data-card]');
  if (cdc && UI.view === 'racks' && !(e.shiftKey || e.ctrlKey || e.metaKey)) {
    const [fid, k] = cdc.dataset.card.split(':');
    UI.msel = [];
    UI.sel = { t: 'card', id: fid, slot: +k };
    afterSelect();
    return;
  }
  const dv = t.closest('[data-item]');
  if (dv && dv.dataset.item && UI.view === 'racks' && !(e.shiftKey || e.ctrlKey || e.metaKey)) {
    const now = Date.now();
    if (LASTCLK.id === dv.dataset.item && now - LASTCLK.t < 450) {
      LASTCLK = { id: null, t: 0 };
      itemDbl(dv.dataset.item);
      return;
    }
    LASTCLK = { id: dv.dataset.item, t: now };
  }
  if (dv && dv.dataset.item && UI.view === 'racks' && e.shiftKey) {
    rangeSelect(dv.dataset.item);
    return;
  }
  if (dv && dv.dataset.item && UI.view === 'racks' && (e.ctrlKey || e.metaKey)) {
    toggleMulti(dv.dataset.item);
    UI.anchor = dv.dataset.item;
    return;
  }
  if (dv && dv.dataset.item) {
    UI.msel = [];
    UI.anchor = dv.dataset.item;
    UI.sel = { t: 'item', id: dv.dataset.item };
    if (UI.view !== 'racks') {
      UI.view = 'racks';
      renderAll();
      scrollToSel();
    } else afterSelect();
    return;
  }
  const rk = t.closest('[data-rack]');
  if (rk && rk.dataset.rack) {
    UI.msel = [];
    UI.sel = { t: 'rack', id: rk.dataset.rack };
    if (UI.view === 'overview') {
      UI.view = 'racks';
      renderAll();
      scrollToSel();
    } else afterSelect();
    return;
  }
  if (act === 'selAisle') {
    UI.sel = { t: 'aisle', id: ab.closest('[data-aisle]').dataset.aisle };
    afterSelect();
    return;
  }
  if (t.closest('.canvas,.fp,.ov') && !t.closest('.rack')) {
    UI.sel = null;
    UI.msel = [];
    afterSelect();
  }
});
let LASTCLK = { id: null, t: 0 };
/** Double-click on an item: opens the patch detail view for patch panels. */
function itemDbl(id) {
  const f = findItem(id);
  if (f && f.item.cat === 'patch') {
    openPatchView(f.item.id);
    return;
  }
  if (f && isFaceDev(f.item)) {
    openNicView(f.item.id);
    return;
  }
  setTimeout(() => {
    const i = $('#inspector input[data-k=name]');
    i && (i.focus(), i.select());
  }, 10);
}
$('#main').addEventListener('change', (e) => {
  if (UI.view === 'todos') {
    if (todoEvent(e)) return;
    if (e.target.id === 'todoRack') {
      UI.todoRack = e.target.value;
      renderMain();
      persist();
    }
    return;
  }
  if (e.target.matches('[data-hltoggle]')) {
    if (UI.hl) UI.hl.on = e.target.checked;
    renderMain();
    return;
  }
  if (e.target.id === 'aisleW') {
    commit();
    S.settings.aisleWidth = num(e.target.value) || 120;
    renderMain();
    persist();
  }
  if (e.target.id === 'connFilter') {
    UI.connRack = e.target.value;
    renderMain();
    persist();
  }
});
$('#main').addEventListener('input', (e) => {
  if (e.target.id === 'todoQ') {
    UI.todoQ = e.target.value;
    const p = e.target.selectionStart;
    renderMain();
    const i = $('#todoQ');
    i.focus();
    i.setSelectionRange(p, p);
  }
});
$('#main').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'todoNewMain') {
    $('[data-act=todoAddMain]').click();
  }
});
/** Re-render after a selection change. */
function afterSelect() {
  if (UI.sel || UI.msel.length) {
    UI.rightCollapsed = false; // a click on an element always opens the inspector
    applySides();
  }
  renderMain();
  renderInspector();
}
/** Adds a warm aisle with two rows and selects it. */
function addAisle() {
  commit();
  const n = S.aisles.filter((x) => !isFurn(x)).length + 1;
  const a = {
    id: uid(),
    name: trf('Warmgang {}', n),
    type: 'warm',
    rows: [
      { id: uid(), name: trf('Reihe {}', n * 2 - 1), rackIds: [] },
      { id: uid(), name: trf('Reihe {}', n * 2), rackIds: [] },
    ],
  };
  // a new aisle belongs to the rack room shown (or the first rack room)
  const rm = curRoom()?.kind === 'rack' ? curRoom() : S.rooms.find((x) => x.kind === 'rack');
  if (!rm) {
    hist.pop();
    toast('Bitte zuerst einen Gestellraum anlegen', 'err');
    return;
  }
  a.room = rm.id;
  S.aisles.push(a);
  if (S.floor && Array.isArray(S.floor.order)) S.floor.order.push(a.id);
  UI.sel = { t: 'aisle', id: a.id };
  renderAll();
  toast(a.name + ' angelegt', 'ok');
}
/** Suggests the next free rack name. */
function nextRackName() {
  let m = 0;
  rackRoomRacks().forEach((r) => {
    const n = rackNo(r);
    if (n < 1e9) m = Math.max(m, n);
  });
  return trf('Gestell {}', String(m + 1).padStart(2, '0'));
}
/** Scrolls the selected item into view. */
function scrollToSel() {
  setTimeout(() => {
    const el = $(`#main .dev.sel`) || $(`#main .rack.sel`);
    el && el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  }, 30);
}
