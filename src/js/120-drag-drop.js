/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – drag-drop.js
 * Drag & drop of items and groups (Alt = copy), clipboard (Ctrl+C/V), multi-selection.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
let DRAG = null;
/** Pixel height of one rack unit at the current zoom. */
const HEPX = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--he')) * UI.zoom;
/** True if an item is selected (single or multi). */
const isSel = (id) => (UI.sel && UI.sel.t === 'item' && UI.sel.id === id) || UI.msel.includes(id);
/** Ids of all selected items. */
function selIds() {
  if (UI.msel.length > 1) return UI.msel.filter((id) => findItem(id));
  return UI.sel && UI.sel.t === 'item' && findItem(UI.sel.id) ? [UI.sel.id] : [];
}
/** Copy of an item with new ids; patch targets and statuses are cleared. */
function cloneItem(it) {
  const c = normItem({
    ...clone(it),
    id: uid(),
    moveTo: '',
    moveU: null,
    status: it.status === 'umzug' ? 'geplant' : it.status,
    isNew: it.cat !== 'blank', // copies are new in the plan
  });
  if (c.cat === 'patch')
    c.segs.forEach((s) => {
      s.target = '';
      delete s.st;
      delete s.gst;
    });
  if (c.frame) c.cards = c.cards.map((x) => (x ? { ...x, id: uid() } : null));
  return c;
}
$('#main').addEventListener('dragstart', (e) => {
  const cd = e.target.closest('[data-card]');
  if (cd) {
    if (cd.getAttribute('draggable') !== 'true') {
      e.preventDefault();
      return;
    }
    const [fid, k] = cd.dataset.card.split(':');
    DRAG = { kind: 'card', fid, slot: +k, copy: e.altKey };
    e.dataTransfer.setData('text/plain', 'card');
    e.dataTransfer.effectAllowed = e.altKey ? 'copy' : 'copyMove';
    e.stopPropagation();
    return;
  }
  const dv = e.target.closest('.dev[data-item]');
  if (dv) {
    if (dv.getAttribute('draggable') !== 'true') {
      e.preventDefault();
      return;
    }
    const f = findItem(dv.dataset.item);
    const rect = dv.getBoundingClientRect();
    const grab = Math.max(0, Math.floor((e.clientY - rect.top) / HEPX()));
    const ids = UI.msel.length > 1 && UI.msel.includes(f.item.id) ? selIds() : [f.item.id];
    DRAG = { kind: 'items', ids, anchor: f.item.id, grab, copy: e.altKey };
    e.dataTransfer.setData('text/plain', 'item');
    e.dataTransfer.effectAllowed = e.altKey ? 'copy' : 'copyMove';
    if (ids.length === 1) {
      UI.sel = { t: 'item', id: f.item.id };
      UI.msel = [];
      renderInspector();
    }
    return;
  }
  const rh = e.target.closest('.rack-h');
  if (rh) {
    DRAG = { kind: 'rack', id: rh.closest('[data-rack]').dataset.rack };
    e.dataTransfer.setData('text/plain', 'rack');
    e.dataTransfer.effectAllowed = 'move';
  }
});
/** Calculates drop positions and collisions while dragging. */
function dropCalc(e, bay) {
  const r = S.racks[bay.dataset.bay];
  const face = bay.dataset.face;
  const rect = bay.getBoundingClientRect();
  const he = rect.height / r.height;
  const yHe = Math.floor((e.clientY - rect.top) / he);
  const copy = DRAG.copy || e.altKey;
  if (DRAG.kind === 'tpl') {
    let u = r.height - yHe - DRAG.h + 1;
    u = Math.max(1, Math.min(r.height - DRAG.h + 1, u));
    let half = null;
    if (DRAG.half) half = posFromX((e.clientX - rect.left) / rect.width, DRAG.half, face);
    const cand = normItem({ ...clone(DRAG.tpl), id: '__new', u, side: face, half });
    return { r, face, cands: [cand], ok: fits(r, cand, null), copy: true };
  }
  const A = findItem(DRAG.anchor).item;
  const flip = face !== A.side;
  let ua = r.height - yHe + (DRAG.grab || 0) - A.h + 1;
  const cands = DRAG.ids.map((id) => {
    const it = findItem(id).item;
    let half = it.half;
    if (DRAG.ids.length === 1 && it.half)
      half = posFromX((e.clientX - rect.left) / rect.width, it.half, face);
    return {
      ...it,
      id: copy ? '__c' + id : id,
      u: ua + (it.u - A.u),
      side: flip ? (it.side === 'F' ? 'B' : 'F') : it.side,
      half,
    };
  });
  const minU = Math.min(...cands.map((c) => c.u)),
    maxT = Math.max(...cands.map((c) => c.u + c.h - 1));
  let sh = 0;
  if (minU < 1) sh = 1 - minU;
  if (maxT + sh > r.height) sh = r.height - maxT;
  cands.forEach((c) => (c.u += sh));
  const others = r.items.filter((o) => copy || !DRAG.ids.includes(o.id));
  const ok = cands.every(
    (c) =>
      c.u >= 1 &&
      c.u + c.h - 1 <= r.height &&
      !others.some((o) => occ(c, o)) &&
      !cands.some((o) => o !== c && occ(c, o)),
  );
  return { r, face, cands, ok, copy };
}
/** Draws the green/red drop previews. */
function showGhosts(bay, c) {
  bay.querySelectorAll('.dropghost').forEach((g) => g.remove());
  for (const x of c.cands) {
    if (x.side !== c.face && !x.full) continue;
    const g = document.createElement('div');
    let half = x.half;
    if (half && c.face === 'B') half = mirrorPos(half);
    g.className =
      'dropghost' + (c.ok ? '' : ' bad') + (c.copy && c.ok ? ' copy' : '') + (half ? ' half ' + half : '');
    g.style.top = `calc(var(--he)*${c.r.height - (x.u + x.h - 1)})`;
    g.style.height = `calc(var(--he)*${x.h})`;
    bay.appendChild(g);
  }
}
/** Removes drop previews. */
function clearGhosts() {
  $$('.dropghost').forEach((g) => g.remove());
  $$('.dropbefore,.addrack.drop').forEach((x) => x.classList.remove('dropbefore', 'drop'));
}
/** True while a card (or card template) is dragged. */
const isCardDrag = () => DRAG && (DRAG.kind === 'card' || (DRAG.kind === 'tpl' && DRAG.tpl.card));
/** True if a frame slot can take the dragged card. */
function cardSlotOk(sl) {
  const [fid, k] = sl.dataset.cslot.split(':');
  const f = findItem(fid);
  if (!f || !f.item.frame) return false;
  const c = f.item.cards[+k];
  return !c || (DRAG.kind === 'card' && !DRAG.copy && DRAG.fid === fid && DRAG.slot === +k);
}
$('#main').addEventListener('dragover', (e) => {
  if (!DRAG) return;
  if (isCardDrag()) {
    $$('.fslot.cdrop').forEach((x) => x.classList.remove('cdrop', 'bad'));
    if (UI.phase === 'ziel') return;
    const sl = e.target.closest('[data-cslot]');
    if (!sl) return;
    const ok = cardSlotOk(sl);
    sl.classList.add('cdrop');
    if (!ok) sl.classList.add('bad');
    e.preventDefault();
    e.dataTransfer.dropEffect = ok
      ? DRAG.copy || e.altKey || DRAG.kind === 'tpl'
        ? 'copy'
        : 'move'
      : 'none';
    return;
  }
  if (DRAG.kind === 'rack') {
    const rk = e.target.closest('.rack');
    const ad = e.target.closest('.addrack');
    if (rk || ad) {
      e.preventDefault();
      clearGhosts();
      (rk || ad).classList.add(rk ? 'dropbefore' : 'drop');
    }
    return;
  }
  if (UI.phase === 'ziel') return;
  const bay = e.target.closest('.bay');
  $$('.dropghost').forEach((g) => {
    if (g.parentElement !== bay) g.remove();
  });
  if (!bay) return;
  e.preventDefault();
  const c = dropCalc(e, bay);
  showGhosts(bay, c);
  e.dataTransfer.dropEffect = c.ok ? (c.copy ? 'copy' : 'move') : 'none';
});
$('#main').addEventListener('dragleave', (e) => {
  if (!e.relatedTarget || !$('#main').contains(e.relatedTarget)) clearGhosts();
});
$('#main').addEventListener('drop', (e) => {
  if (!DRAG) return;
  e.preventDefault();
  if (isCardDrag()) {
    $$('.fslot.cdrop').forEach((x) => x.classList.remove('cdrop', 'bad'));
    const sl = e.target.closest('[data-cslot]');
    if (!sl || !cardSlotOk(sl)) {
      if (sl) toast('Slot ist bereits belegt', 'err');
      DRAG = null;
      return;
    }
    const [fid, k] = sl.dataset.cslot.split(':');
    const fr = findItem(fid).item;
    commit();
    if (DRAG.kind === 'tpl') fr.cards[+k] = cardFromTpl(DRAG.tpl);
    else {
      const src = findItem(DRAG.fid).item;
      const c = src.cards[DRAG.slot];
      if (DRAG.copy || e.altKey) fr.cards[+k] = normCard({ ...clone(c), id: uid() });
      else {
        src.cards[DRAG.slot] = null;
        fr.cards[+k] = c;
        syncFrame(src);
      }
    }
    syncFrame(fr);
    UI.sel = { t: 'card', id: fid, slot: +k };
    UI.msel = [];
    const nm = fr.cards[+k].name;
    DRAG = null;
    renderAll();
    toast(`${nm} → ${fr.name}, Slot ${+k + 1}`, 'ok');
    return;
  }
  if (DRAG.kind === 'rack') {
    const rk = e.target.closest('.rack');
    const ad = e.target.closest('.addrack');
    // racks stay in rack rooms, mounting places in furniture
    const tRow = rk ? rackLoc(rk.dataset.rack)?.row.id : ad?.dataset.row;
    const tAisle = tRow && S.aisles.find((a) => a.rows.some((r) => r.id === tRow));
    if (tAisle && isFurn(tAisle) !== isPlace(S.racks[DRAG.id])) {
      toast(
        isFurn(tAisle) ? 'Gestelle lassen sich nicht in Möbel verschieben' : 'Einbauplätze bleiben in Möbeln',
        'err',
      );
      DRAG = null;
      clearGhosts();
      renderAll();
      return;
    }
    if (rk && rk.dataset.rack !== DRAG.id) {
      commit();
      const loc = rackLoc(rk.dataset.rack);
      if (rowMirrored(loc.row.id)) {
        // shown right to left: "before" on screen is "after" in the stored order
        const ids = loc.row.rackIds.filter((x) => x !== DRAG.id);
        moveRackToRow(DRAG.id, loc.row.id, ids[ids.indexOf(rk.dataset.rack) + 1]);
      } else moveRackToRow(DRAG.id, loc.row.id, rk.dataset.rack);
    } else if (ad) {
      commit();
      if (rowMirrored(ad.dataset.row)) {
        const rw = S.aisles.flatMap((a) => a.rows).find((r) => r.id === ad.dataset.row);
        moveRackToRow(
          DRAG.id,
          ad.dataset.row,
          rw.rackIds.find((x) => x !== DRAG.id),
        );
      } else moveRackToRow(DRAG.id, ad.dataset.row);
    }
    DRAG = null;
    clearGhosts();
    renderAll();
    return;
  }
  const bay = e.target.closest('.bay');
  if (!bay) {
    DRAG = null;
    clearGhosts();
    return;
  }
  const c = dropCalc(e, bay);
  clearGhosts();
  if (!c.ok) {
    toast('Kein Platz an dieser Position', 'err');
    DRAG = null;
    return;
  }
  commit();
  if (DRAG.kind === 'tpl' && DRAG.tpl.card) {
    DRAG = null;
    return;
  }
  if (DRAG.kind === 'tpl') {
    const x = c.cands[0];
    const it = itemFromTpl(DRAG.tpl, c.r, { u: x.u, side: x.side, half: x.half });
    it.isNew = it.cat !== 'blank'; // dragged in from the templates = new in the plan
    c.r.items.push(it);
    UI.sel = { t: 'item', id: it.id };
    UI.msel = [];
    toast(`${it.name} → ${c.r.name}, HE ${it.u}`, 'ok');
  } else if (c.copy) {
    const nids = [];
    DRAG.ids.forEach((id, k) => {
      const n = cloneItem(findItem(id).item);
      const x = c.cands[k];
      Object.assign(n, { u: x.u, side: x.side, half: x.half });
      c.r.items.push(n);
      nids.push(n.id);
    });
    UI.sel = { t: 'item', id: nids[0] };
    UI.msel = nids.length > 1 ? nids : [];
    toast(`${nids.length} kopiert → ${c.r.name}`, 'ok');
  } else {
    DRAG.ids.forEach((id, k) => {
      const f = findItem(id);
      const x = c.cands[k];
      if (f.rack !== c.r) {
        f.rack.items = f.rack.items.filter((o) => o !== f.item);
        c.r.items.push(f.item);
        S.todos.forEach((t) => {
          if (t.item === f.item.id) t.rack = c.r.id;
        });
      }
      Object.assign(f.item, { u: x.u, side: x.side, half: x.half });
    });
    if (DRAG.ids.length === 1) {
      UI.sel = { t: 'item', id: DRAG.ids[0] };
    }
  }
  DRAG = null;
  renderAll();
});
document.addEventListener('dragend', () => {
  DRAG = null;
  clearGhosts();
  $$('.fslot.cdrop').forEach((x) => x.classList.remove('cdrop', 'bad'));
});

/* ---------- Clipboard (Ctrl+C / Ctrl+V) ---------- */
let CLIP = null,
  HOVER = null;
$('#main').addEventListener('mousemove', (e) => {
  const bay = e.target.closest('.bay');
  if (!bay) {
    HOVER = null;
    return;
  }
  const r = S.racks[bay.dataset.bay];
  if (!r) return;
  const rect = bay.getBoundingClientRect();
  const yHe = Math.floor((e.clientY - rect.top) / (rect.height / r.height));
  HOVER = { rack: r.id, face: bay.dataset.face, u: Math.max(1, Math.min(r.height, r.height - yHe)) };
});
/**
 * Ctrl+C: copies the selected devices – or, with a rack or a piece of furniture selected, that one
 * (see transfer.js). The clipboard stays when another project is opened.
 */
function copySel(silent) {
  const ids = selIds();
  if (!ids.length) return copyStruct(silent);
  const its = ids.map((id) => findItem(id));
  const base = Math.min(...its.map((x) => x.item.u));
  CLIP = {
    kind: 'items',
    pid: CUR_PID,
    items: its.map(({ item, rack }) => ({
      ...clone(item),
      du: item.u - base,
      // circuits of the supplies by name, to find or create them in another project
      _ps: psusOf(item, rack).map((p) => {
        const c = circuitsOf(rack).find((x) => x.id === p.c) || {};
        return { name: c.name || 'A', maxW: c.maxW ?? null, src: c.src || '' };
      }),
    })),
    side0: its[0].item.side,
  };
  if (!silent) toast(`${ids.length} Gerät(e) kopiert`, 'ok');
  return true;
}
/** True if a group of items fits at the given positions. */
function placeGroup(r, cands) {
  return cands.every(
    (c) =>
      c.u >= 1 &&
      c.u + c.h - 1 <= r.height &&
      !r.items.some((o) => occ(c, o)) &&
      !cands.some((o) => o !== c && occ(c, o)),
  );
}
/** Ctrl+V: pastes at the mouse position or the first free space. */
function pasteClip() {
  if (!CLIP) {
    toast('Zwischenablage ist leer', 'err');
    return;
  }
  if (CLIP.kind === 'rack' || CLIP.kind === 'furn') return pasteStruct();
  const cross = CLIP.pid !== CUR_PID; // from another project: targets and circuits are kept
  const top = Math.max(...CLIP.items.map((i) => i.du + i.h - 1));
  const mk = (r, base, face) =>
    CLIP.items.map((i, k) => ({
      ...i,
      id: '__p' + k,
      u: base + i.du,
      side: face && face !== CLIP.side0 ? (i.side === 'F' ? 'B' : 'F') : i.side,
    }));
  let r = null,
    cands = null;
  if (HOVER && S.racks[HOVER.rack]) {
    r = S.racks[HOVER.rack];
    const base = HOVER.u - top;
    const c = mk(r, base, HOVER.face);
    if (placeGroup(r, c)) cands = c;
  }
  if (!cands) {
    const s = resolveSel();
    r = s && s.rack ? s.rack : (HOVER ? S.racks[HOVER.rack] : null) || rackList()[0];
    if (!r) return;
    for (let base = r.height - top; base >= 1; base--) {
      const c = mk(r, base, null);
      if (placeGroup(r, c)) {
        cands = c;
        break;
      }
    }
  }
  if (!cands) {
    toast(`Kein Platz in ${r.name} für ${CLIP.items.length} Gerät(e)`, 'err');
    return;
  }
  commit();
  const nids = [];
  CLIP.items.forEach((i, k) => {
    const n = cross ? cloneItemKeep(i) : cloneItem(i);
    delete n.du;
    delete n._ps;
    if (cross) mapSupplies(n, i._ps, r);
    Object.assign(n, { u: cands[k].u, side: cands[k].side });
    r.items.push(n);
    nids.push(n.id);
  });
  UI.sel = { t: 'item', id: nids[0] };
  UI.msel = nids.length > 1 ? nids : [];
  renderAll();
  toast(`${nids.length} eingefügt → ${r.name}, ab HE ${Math.min(...cands.map((c) => c.u))}`, 'ok');
}

/* ---------- Multi-selection ---------- */
/** Ctrl/Cmd+click: adds or removes an item from the selection. */
function toggleMulti(id) {
  let m = UI.msel.length ? [...UI.msel] : UI.sel && UI.sel.t === 'item' ? [UI.sel.id] : [];
  m = m.includes(id) ? m.filter((x) => x !== id) : [...m, id];
  UI.msel = m.length > 1 ? m : [];
  UI.sel = m.length ? { t: 'item', id: m[m.length - 1] } : null;
  renderMain();
  renderInspector();
}
/** Deletes all selected items. */
function multiDelete() {
  const ids = selIds();
  if (!ids.length) return;
  commit();
  for (const r of Object.values(S.racks)) r.items = r.items.filter((i) => !ids.includes(i.id));
  S.todos = S.todos.filter((t) => !ids.includes(t.item));
  UI.sel = null;
  UI.msel = [];
  renderAll();
  toast(`${ids.length} gelöscht`);
}
/** Duplicates all selected items as a group. */
function multiDuplicate() {
  const ids = selIds();
  const its = ids.map((id) => findItem(id));
  const R = its[0].rack;
  const base = Math.min(...its.map((f) => f.item.u));
  const top = Math.max(...its.map((f) => f.item.u + f.item.h - 1)) - base;
  for (let b = R.height - top; b >= 1; b--) {
    const c = its.map((f) => ({ ...f.item, id: '__d' + f.item.id, u: b + f.item.u - base }));
    if (placeGroup(R, c)) {
      commit();
      const n = its.map((f, k) => {
        const x = cloneItem(f.item);
        x.u = c[k].u;
        R.items.push(x);
        return x.id;
      });
      UI.msel = n;
      UI.sel = { t: 'item', id: n[0] };
      renderAll();
      toast(`${n.length} dupliziert`, 'ok');
      return;
    }
  }
  toast('Kein Platz zum Duplizieren', 'err');
}
/** Moves all selected items by one unit. */
function multiMove(d) {
  const its = selIds().map((id) => findItem(id));
  const ids = its.map((f) => f.item.id);
  const ok = its.every((f) => {
    const c = { ...f.item, u: f.item.u + d };
    return (
      c.u >= 1 &&
      c.u + c.h - 1 <= f.rack.height &&
      !f.rack.items.some((o) => !ids.includes(o.id) && occ(c, o))
    );
  });
  if (!ok) return;
  commit();
  its.forEach((f) => (f.item.u += d));
  renderAll();
}
/** Inspector for multiple selected items (common fields, sums). */
function inspMulti() {
  const its = selIds()
    .map((id) => findItem(id))
    .filter(Boolean);
  const I = its.map((f) => f.item);
  const same = (k) =>
    k === 'full'
      ? I.every((x) => !!x.full === !!I[0].full)
        ? !!I[0].full
        : '__mixed'
      : I.every((x) => (x[k] || '') === (I[0][k] || ''))
        ? I[0][k] || ''
        : '__mixed';
  const S2 = (k, opts, label) => {
    const v =
      k === 'catx' ? (I.every((x) => catVal(x) === catVal(I[0])) ? catVal(I[0]) : '__mixed') : same(k);
    return fld(
      label,
      `<select data-mk="${k}">${v === '__mixed' ? '<option value="__mixed" selected>— (unterschiedlich)</option>' : ''}${(k ===
      'status'
        ? Object.entries(opts)
        : sortOpts(opts)
      )
        .map(([a, b]) => `<option value="${esc(a)}" ${v === a ? 'selected' : ''}>${esc(b)}</option>`)
        .join('')}</select>`,
    );
  };
  let e = 0,
    k = 0,
    h = 0;
  I.forEach((x) => {
    if (x.elec != null) e += x.elec;
    const kk = klimaOf(x);
    if (kk != null) k += kk;
    h += x.h;
  });
  const side = same('side');
  const venOpts = { '': '—', ...Object.fromEntries(VEN.map((v) => [v.name, v.name])) };
  return (
    inspHead('copy', `${I.length} Geräte ausgewählt`, 'Shift = Bereich · Strg/⌘ = einzeln dazu/ab') +
    `<div class="insp" data-scope="multi">
    <div class="statline"><span>Höheneinheiten</span><b>${h} HE</b></div><div class="statline"><span>Elektro</span><b>${fmtW(e)}</b></div><div class="statline"><span>Klima</span><b>${fmtW(k)}</b></div>
    <h4>Gemeinsam ändern</h4>
    ${S2('status', STATUS, 'Status')}${S2('vendor', venOpts, 'Hersteller')}${S2('catx', catOpts(false), 'Kategorie')}${S2('src', SRC, 'Wertquelle')}
    ${fld('Neu in der Planung', `<div class="seg full"><button data-mnew="1" class="${I.filter((x) => x.cat !== 'blank').every((x) => x.isNew) ? 'on' : ''}">Ja</button><button data-mnew="0" class="${I.filter((x) => x.cat !== 'blank').every((x) => !x.isNew) ? 'on' : ''}">Nein</button></div>`)}
    ${fld('Volle Tiefe', `<div class="seg full"><button data-mfull="1" class="${same('full') === true ? 'on' : ''}">Ja</button><button data-mfull="0" class="${same('full') === false ? 'on' : ''}">Nein</button></div>`)}
    ${fld('Einbauseite', `<div class="seg full"><button data-mside="F" class="${side === 'F' ? 'on' : ''}">Vorderseite</button><button data-mside="B" class="${side === 'B' ? 'on' : ''}">Rückseite</button></div>`)}
    <h4>Auswahl</h4>${its.map((f) => `<div class="statline" style="cursor:pointer" data-mpick="${f.item.id}"><span>${esc(f.item.name)}</span><b style="font-weight:400;color:var(--text2)">${esc(shortRack(f.rack))} · HE ${f.item.u}${f.item.h > 1 ? '–' + (f.item.u + f.item.h - 1) : ''}</b></div>`).join('')}
    <div class="actions" style="margin-top:12px"><button class="btn" data-act="mCopy">${ic('copy')}Kopieren (Strg+C)</button><button class="btn" data-act="mDup">${ic('copy')}Duplizieren</button><button class="btn danger" data-act="mDel">${ic('trash')}Löschen</button></div>
    <div class="wctx" style="margin-top:8px">Ziehen verschiebt alle markierten Geräte gemeinsam, Alt + Ziehen kopiert sie.</div></div>`
  );
}
