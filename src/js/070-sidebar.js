/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – sidebar.js
 * Template sidebar (left): grouping, filtering, drag source.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Tiny height preview for template cards. */
function miniH(h) {
  return Math.min(26, 6 + h * 4);
}
/** Subtitle of a template card. */
function tplMeta(t) {
  if (t.card) return ['Karte für Frame', t.elec != null ? fmtW(t.elec) : ''].filter(Boolean).join(' · ');
  return [
    t.h + ' HE',
    t.frame ? (t.slots || 5) + ' Slots' : '',
    t.half ? (isThird(t.half) ? '⅓ Breite' : '½ Breite') : '',
    t.cat === 'patch' ? patchShort(t) : '',
    t.elec != null ? fmtW(t.elec) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
/** Renders the template sidebar. */
function renderTemplates() {
  const q = ($('#tplSearch').value || '').toLowerCase();
  const groups = [];
  const byKey = {};
  for (const c of UCATS) {
    const g = { key: 'u:' + c.id, label: c.name, color: c.color, custom: c, list: [] };
    groups.push(g);
    byKey[g.key] = g;
  }
  for (const k in CATS) {
    const g = { key: k, label: CATS[k].label, list: [] };
    groups.push(g);
    byKey[k] = g;
  }
  {
    const g = { key: 'cards', label: 'Karten für Frames', list: [] };
    groups.push(g);
    byKey.cards = g;
  }
  TPL.forEach((t) => {
    if (q && !(t.name + ' ' + t.type + ' ' + (t.vendor || '')).toLowerCase().includes(q)) return;
    const g =
      (t.group && byKey['u:' + t.group]) || (t.card ? byKey.cards : null) || byKey[t.cat] || byKey.device;
    g.list.push(t);
  });
  const ord = catOrder();
  groups.sort((a, b) => ord.indexOf(a.key) - ord.indexOf(b.key));
  let h = '';
  for (const g of groups) {
    if (!g.list.length && !g.custom) continue;
    const closed = UI.closedCats[g.key] && !q;
    h += `<div class="cat ${closed ? 'closed' : ''}" data-cat="${g.key}"><div class="cat-h" draggable="true" title="Ziehen ändert die Reihenfolge der Kategorien">${ic('chev', 'i chev', 'width:14px;height:14px')}${g.custom ? `<span class="cdot" style="background:${g.color}"></span>` : ''}<span>${esc(g.label)}</span>${g.custom ? `<button class="minibtn cedit" data-uc="${g.custom.id}" title="Kategorie bearbeiten">${ic('edit', 'i', 'width:12px;height:12px')}</button>` : ''}<span class="n">${g.list.length}</span></div><div class="tpls">`;
    if (!g.list.length) h += `<div class="tplempty">Leer – Vorlagen hierher ziehen</div>`;
    for (const t of g.list) {
      const c = itemColor(t);
      h += `<div class="tpl" draggable="true" data-tpl="${t.id}" title="Ins Gestell ziehen – Doppelklick fügt ins ausgewählte Gestell ein">
        <div class="tico" style="--c:${c}">${ic(devIcon(t), 'i', 'width:16px;height:16px')}</div>
        <div class="txt"><div class="t1">${esc(t.name)}</div><div class="t2">${esc([t.vendor, tplMeta(t)].filter(Boolean).join(' · '))}</div></div>
        <div class="acts"><button data-act="edit" title="Bearbeiten">${ic('edit', 'i', 'width:14px;height:14px')}</button><button data-act="del" title="Löschen">${ic('trash', 'i', 'width:14px;height:14px')}</button></div></div>`;
    }
    h += '</div></div>';
  }
  $('#tplList').innerHTML = h || '<div class="empty">Keine Vorlagen gefunden.</div>';
}
$('#tplList').addEventListener('click', (e) => {
  const ue = e.target.closest('[data-uc]');
  if (ue) {
    e.stopPropagation();
    const c = UCATS.find((x) => x.id === ue.dataset.uc);
    if (c) ucatEditor(c);
    return;
  }
  const ch = e.target.closest('.cat-h');
  if (ch) {
    const k = ch.parentElement.dataset.cat;
    UI.closedCats[k] = !UI.closedCats[k];
    renderTemplates();
    persist();
    return;
  }
  const btn = e.target.closest('button[data-act]');
  const tp = e.target.closest('.tpl');
  if (!tp || !btn) return;
  const t = TPL.find((x) => x.id === tp.dataset.tpl);
  if (!t) return;
  if (btn.dataset.act === 'del') {
    if (confirm(`Vorlage „${t.name}“ löschen?`)) {
      TPL = TPL.filter((x) => x !== t);
      renderTemplates();
      persist();
    }
  }
  if (btn.dataset.act === 'edit') tplEditor(t);
});
$('#tplList').addEventListener('dblclick', (e) => {
  const tp = e.target.closest('.tpl');
  if (!tp || e.target.closest('button')) return;
  insertTemplateIntoSelected(TPL.find((x) => x.id === tp.dataset.tpl));
});
/** Category header being dragged in the sidebar (reordering categories). */
let CATDRAG = null;
$('#tplList').addEventListener('dragstart', (e) => {
  const chd = e.target.closest('.cat-h');
  if (chd) {
    CATDRAG = chd.parentElement.dataset.cat;
    e.dataTransfer.setData('text/plain', 'cat');
    e.dataTransfer.effectAllowed = 'move';
    return;
  }
  const tp = e.target.closest('.tpl');
  if (!tp) return;
  const t = TPL.find((x) => x.id === tp.dataset.tpl);
  DRAG = { kind: 'tpl', tpl: t, h: t.h, half: t.half, grab: 0 };
  e.dataTransfer.setData('text/plain', 'tpl');
  e.dataTransfer.effectAllowed = 'copyMove';
});
/** Sidebar key of the category a template is currently shown in. */
const tplCatKey = (t) => (groupOf(t) ? 'u:' + t.group : t.card ? 'cards' : t.cat);
/** Can the template be moved into the category with the given key? Returns an error text or ''. */
function tplMoveErr(t, key) {
  if (key === tplCatKey(t)) return 'same';
  if (t.card || t.cat === 'patch' || t.cat === 'blank')
    return 'Patchfelder, Blindplatten und Frame-Karten bleiben in ihrer Kategorie';
  if (key.startsWith('u:') || MOVABLE_CATS.has(key)) return '';
  return 'In diese Kategorie können keine Vorlagen verschoben werden';
}
const clearSideDrop = () =>
  $$('#tplList .catdrop,#tplList .catbefore,#tplList .catafter').forEach((x) =>
    x.classList.remove('catdrop', 'catbefore', 'catafter'),
  );
$('#tplList').addEventListener('dragover', (e) => {
  const cat = e.target.closest('.cat');
  clearSideDrop();
  if (!cat) return;
  if (CATDRAG) {
    if (cat.dataset.cat === CATDRAG) return;
    const r = cat.querySelector('.cat-h').getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    cat.classList.add(after ? 'catafter' : 'catbefore');
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    return;
  }
  if (DRAG && DRAG.kind === 'tpl' && DRAG.tpl) {
    const err = tplMoveErr(DRAG.tpl, cat.dataset.cat);
    if (err === 'same') return;
    cat.classList.add('catdrop');
    if (err) cat.classList.add('bad');
    else cat.classList.remove('bad');
    e.preventDefault();
    e.dataTransfer.dropEffect = err ? 'none' : 'move';
  }
});
$('#tplList').addEventListener('dragleave', (e) => {
  if (!e.relatedTarget || !$('#tplList').contains(e.relatedTarget)) clearSideDrop();
});
$('#tplList').addEventListener('drop', (e) => {
  const cat = e.target.closest('.cat');
  const after = cat && cat.classList.contains('catafter');
  clearSideDrop();
  if (!cat) return;
  e.preventDefault();
  const key = cat.dataset.cat;
  if (CATDRAG) {
    if (key !== CATDRAG) {
      moveCat(CATDRAG, key, after);
      renderTemplates();
    }
    CATDRAG = null;
    return;
  }
  if (DRAG && DRAG.kind === 'tpl' && DRAG.tpl) {
    const t = DRAG.tpl;
    DRAG = null;
    const err = tplMoveErr(t, key);
    if (err === 'same') return;
    if (err) {
      toast(err, 'err');
      return;
    }
    if (key.startsWith('u:')) t.group = key.slice(2);
    else {
      t.group = '';
      t.cat = key;
      if (ACTIVE.has(key) && !t.devtype) t.devtype = guessType(t);
      if (['cable', 'power'].includes(key)) t.airflow = 'none';
      else if (t.airflow === 'none') t.airflow = 'f2b';
    }
    UI.closedCats[key] = false;
    renderTemplates();
    persist();
    toast(`„${t.name}“ → ${cat.querySelector('.cat-h span:not(.cdot):not(.n)')?.textContent || ''}`, 'ok');
  }
});
document.addEventListener('dragend', () => {
  CATDRAG = null;
  clearSideDrop();
});
$('#tplSearch').addEventListener('input', renderTemplates);
/** Double-click on a template: inserts it into the selected rack (or frame). */
function insertTemplateIntoSelected(t) {
  if (t && t.card) {
    placeCardTpl(t);
    return;
  }
  let rack = null;
  const s = resolveSel();
  if (s && s.rack) rack = s.rack;
  if (!rack) rack = rackList()[0];
  if (!rack) {
    toast('Bitte zuerst ein Gestell anlegen', 'err');
    return;
  }
  const proto = normItem({ ...clone(t), id: uid() });
  proto.isNew = proto.cat !== 'blank'; // inserted from the templates = new in the plan
  const side = UI.face === 'B' ? 'B' : 'F';
  const pos = firstFree(rack, proto, side);
  if (!pos) {
    toast(`Kein Platz für ${t.h} HE in ${rack.name}`, 'err');
    return;
  }
  commit();
  Object.assign(proto, { u: pos.u, side: pos.side, half: pos.half });
  rack.items.push(proto);
  UI.sel = { t: 'item', id: proto.id };
  renderAll();
  toast(`${t.name} → ${rack.name}, HE ${proto.u}`, 'ok');
}
