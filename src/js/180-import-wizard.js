/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – import-wizard.js
 * Import assistant: lists import issues and offers fixes.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
const KIND = {
  height: { l: 'Gestellhöhe', bulk: 'Alle auf Soll-Höhe erweitern', primary: 'Unten anfügen' },
  numbering: { l: 'HE-Nummerierung', bulk: 'Alle bestätigen', primary: 'Verstanden' },
  overlap: { l: 'Überlappung', primary: 'Position übernehmen' },
  fibers: { l: 'Faser-/Portangabe', bulk: 'Alle: Steckerzahl verwenden', primary: 'Steckerzahl verwenden' },
  patch: { l: 'Patchfeld', bulk: 'Alle bestätigen', primary: 'Verstanden' },
  power: { l: 'Fehlende Leistung', bulk: 'Alle als offenen Punkt merken', primary: 'Wert übernehmen' },
  klimaElec: { l: 'Klima → Elektro', bulk: 'Alle bestätigen', primary: 'Verstanden' },
  half: { l: 'Halbe Breite', bulk: 'Alle halbbreit rechts', primary: 'Halbbreit rechts' },
  note: { l: 'Hinweis / Frage', bulk: 'Alle als offenen Punkt', primary: 'Als offenen Punkt übernehmen' },
  move: { l: 'Umzug', bulk: 'Alle als Umzug markieren', primary: 'Als Umzug markieren' },
  info: { l: 'Info', bulk: 'Alle bestätigen', primary: 'Verstanden' },
  placeform: { l: 'Bauform', bulk: 'Alle Vorschläge übernehmen', primary: 'Bauform übernehmen' },
  placefurn: { l: 'Möbel-Zuordnung', bulk: 'Alle so lassen', primary: 'Zuordnen' },
};
let WZ = { cur: null, filter: 'open' };
/** Opens the import assistant. */
function openWizard(id) {
  if (!S.issues.length) {
    toast('Keine Import-Hinweise vorhanden');
    return;
  }
  const ord = sortedIssues();
  WZ.cur = id || ord.find((i) => i.status === 'open')?.id || ord[0].id;
  const bg = modal(
    `${ic('wand', 'i', 'vertical-align:-3px')} Import-Assistent`,
    '<div id="wizBody"></div>',
    [{ label: 'Schließen' }],
    true,
  );
  bg.querySelector('.modal').style.width = 'min(1120px,96vw)';
  bg.querySelector('.modal-b').style.overflow = 'hidden';
  renderWizard();
  bg.querySelector('#wizBody').addEventListener('click', wizClick);
  bg.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.target.matches('textarea')) {
      e.preventDefault();
      wizAct('primary');
    }
  });
}
/** Import issues sorted by rack and height. */
function sortedIssues() {
  const order = new Map(rackList().map((r, i) => [r.id, i]));
  return S.issues
    .map((x, k) => ({ x, k }))
    .sort((p, q) => {
      const x = p.x,
        y = q.x;
      const ox = order.has(x.rack) ? order.get(x.rack) : 1e6,
        oy = order.has(y.rack) ? order.get(y.rack) : 1e6;
      if (ox !== oy) return ox - oy;
      const ix = x.item ? findItem(x.item)?.item : null,
        iy = y.item ? findItem(y.item)?.item : null;
      if (!ix !== !iy) return ix ? 1 : -1;
      if (ix && iy && ix.u !== iy.u) return iy.u - ix.u;
      return p.k - q.k;
    })
    .map((p) => p.x);
}
/** Context line for an import issue. */
function issueCtx(is) {
  const r = S.racks[is.rack];
  const it = is.item && findItem(is.item)?.item;
  return { r, it };
}
/** Renders the import assistant. */
function renderWizard() {
  const box = $('#wizBody');
  if (!box) return;
  const all = S.issues;
  const done = all.filter((i) => i.status !== 'open').length;
  const list = sortedIssues().filter((i) => WZ.filter === 'all' || i.status === 'open' || i.id === WZ.cur);
  const groups = new Map();
  for (const is of list) {
    const k = is.rack || '_';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(is);
  }
  let L = '';
  for (const [k, arr] of groups) {
    L += `<div class="wgrp">${esc(S.racks[k]?.name || 'Allgemein')} · ${arr.filter((i) => i.status === 'open').length} offen</div>`;
    for (const is of arr) {
      const it = is.item ? findItem(is.item)?.item : null;
      L += `<div class="wi ${is.id === WZ.cur ? 'on' : ''} ${is.status !== 'open' ? 'done' : ''}" data-is="${is.id}"><span class="st">${is.status === 'open' ? ic('circle', 'i', 'width:14px;height:14px;color:var(--warn)') : is.status === 'done' ? ic('ok', 'i', 'width:14px;height:14px;color:var(--ok)') : ic('skip', 'i', 'width:14px;height:14px;color:var(--text3)')}</span><div><div><span class="kc">${esc(KIND[is.kind]?.l || is.kind)}</span></div><div>${esc(is.title)}</div><div class="s">${it ? 'HE ' + it.u + (it.h > 1 ? '–' + (it.u + it.h - 1) : '') : 'Gestell'}</div></div></div>`;
    }
  }
  if (!list.length) L = '<div class="empty">Alles erledigt 🎉</div>';
  const is = all.find((i) => i.id === WZ.cur);
  let R = '';
  if (is) {
    const { r, it } = issueCtx(is);
    const K = KIND[is.kind] || KIND.info;
    const same = all.filter((x) => x.kind === is.kind && x.status === 'open').length;
    R = `<div class="inline" style="gap:10px"><span class="kindchip">${K.l}</span><span class="wctx">${esc(r?.name || '')}${it ? ' · HE ' + it.u + (it.h > 1 ? '–' + (it.u + it.h - 1) : '') + ' · ' + (it.side === 'F' ? 'Vorderseite' : 'Rückseite') : ''}</span>
      <span class="grow"></span><span class="chip">${is.status === 'open' ? 'offen' : is.status === 'done' ? 'erledigt' : 'übersprungen'}</span></div>
      <h3 style="margin:12px 0 4px;font-size:16px">${esc(is.title)}</h3><div class="wbox">${esc(is.text)}</div>${wizFields(is, r, it)}
      <div class="actions" style="margin-top:14px">
        <button class="btn primary" data-wa="primary">${ic('ok')}${K.primary}</button>
        ${is.kind === 'power' ? `<button class="btn" data-wa="todo">${ic('check')}Als offenen Punkt merken</button>` : ''}
        ${is.kind === 'half' ? `<button class="btn" data-wa="alt">Volle Breite lassen</button>` : ''}
        ${is.kind === 'overlap' && it ? `<button class="btn danger" data-wa="delete">${ic('trash')}Eintrag löschen</button>` : ''}
        <button class="btn" data-wa="skip">${ic('skip')}Überspringen</button>
        ${it || r ? `<button class="btn ghost" data-wa="show">${ic('rack')}Im Gestell zeigen</button>` : ''}
      </div>
      ${K.bulk && same > 1 ? `<div class="actions" style="margin-top:8px"><button class="btn ghost" data-wa="bulk">${ic('wand')}${K.bulk} (${same})</button></div>` : ''}
      <div class="inline" style="margin-top:22px;gap:8px"><button class="btn ghost" data-wa="prev">${ic('left')}Zurück</button><button class="btn ghost" data-wa="next">Weiter${ic('right')}</button><span class="wctx">Enter = ${K.primary}</span></div>`;
  }
  const oldL = box.querySelector('.wiz-l');
  const keepTop = oldL ? oldL.scrollTop : 0;
  box.innerHTML = `<div class="inline" style="gap:12px;margin-bottom:10px"><span class="wctx">${done} von ${all.length} erledigt</span><div class="prog"><i style="width:${all.length ? (done / all.length) * 100 : 0}%"></i></div>
    <div class="seg"><button data-wf="open" class="${WZ.filter === 'open' ? 'on' : ''}">Offen</button><button data-wf="all" class="${WZ.filter === 'all' ? 'on' : ''}">Alle</button></div></div>
    <div class="wiz"><div class="wiz-l">${L}</div><div class="wiz-r">${R}</div></div>`;
  const nl = box.querySelector('.wiz-l');
  nl.scrollTop = keepTop;
  const on = nl.querySelector('.wi.on');
  if (on) {
    const t = on.offsetTop,
      b = t + on.offsetHeight;
    if (t < nl.scrollTop + 10) nl.scrollTop = Math.max(0, t - 40);
    else if (b > nl.scrollTop + nl.clientHeight - 10) nl.scrollTop = b - nl.clientHeight + 40;
  }
  box.querySelector('.wiz-r').scrollTop = 0;
}
/** Input fields for one import issue. */
function wizFields(is, r, it) {
  const f = (l, h) => `<div class="fld"><label>${l}</label>${h}</div>`;
  const i = (k, v, t = 'text', x = '') =>
    `<input data-w="${k}" type="${t}" value="${esc(v ?? '')}" ${x} style="background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:7px 9px;width:100%">`;
  if (is.kind === 'power' && it)
    return `<div class="grid2">${f('Elektro (W)', i('elec', it.elec, 'number', 'min="0" autofocus'))}${f(
      'Wertquelle',
      `<select data-w="src" style="background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:7px">${Object.entries(
        SRC,
      )
        .map(([k, v]) => `<option value="${k}" ${it.src === k ? 'selected' : ''}>${v}</option>`)
        .join('')}</select>`,
    )}</div>`;
  if (is.kind === 'overlap' && it)
    return `<div class="grid3">${f('Position (unterste HE)', i('u', it.u, 'number', 'min="1"'))}${f('Höhe (HE)', i('h', it.h, 'number', 'min="1"'))}${f('Seite', `<select data-w="side" style="background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:7px"><option value="F" ${it.side === 'F' ? 'selected' : ''}>Vorderseite</option><option value="B" ${it.side === 'B' ? 'selected' : ''}>Rückseite</option></select>`)}</div><div class="wctx">Freie Bereiche in ${esc(r.name)}: ${freeRanges(r, it).join(', ') || 'keine'}</div>`;
  if (is.kind === 'move' && it)
    return `<div class="grid2">${f('Zielgestell', i('moveTo', is.data.target || it.moveTo, 'text', 'list="dlRacks" placeholder="z. B. G33"'))}${f('Ziel-HE (optional)', i('moveU', it.moveU, 'number', 'min="1" placeholder="auto"'))}</div>`;
  if (is.kind === 'note') return f('Text des offenen Punkts', i('text', is.data.text || ''));
  const sl = (k, opts, cur) =>
    `<select data-w="${k}" style="background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:7px;width:100%">${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  if (is.kind === 'placeform' && r)
    return f(
      'Bauform',
      sl(
        'form',
        Object.entries(PLACE_FORMS).map(([k, x]) => [k, x.l]),
        r.form || is.data.form,
      ),
    );
  if (is.kind === 'placefurn' && r) {
    const room = rackRoom(r);
    const fs = S.aisles.filter((a) => isFurn(a) && a.room === room?.id);
    return f(
      'Möbel',
      sl(
        'furn',
        fs.map((a) => [a.id, `${a.name} (${a.short})`]),
        rackAisle(r)?.id,
      ),
    );
  }
  if (is.kind === 'height' && r)
    return f('Soll-Höhe (HE)', i('to', is.data.to || S.settings.defaultHeight, 'number', 'min="1" max="60"'));
  return '';
}
/** Free unit ranges in a rack. */
function freeRanges(r, ign) {
  const occd = new Set();
  for (const it of r.items) if (it.id !== ign.id) for (let u = it.u; u < it.u + it.h; u++) occd.add(u);
  const out = [];
  let s = null;
  for (let u = 1; u <= r.height + 1; u++) {
    const f = u <= r.height && !occd.has(u);
    if (f && s == null) s = u;
    if (!f && s != null) {
      out.push(s === u - 1 ? `${s}` : `${s}–${u - 1}`);
      s = null;
    }
  }
  return out;
}
/** Handles clicks in the import assistant. */
function wizClick(e) {
  const wi = e.target.closest('[data-is]');
  if (wi) {
    WZ.cur = wi.dataset.is;
    renderWizard();
    return;
  }
  const wf = e.target.closest('[data-wf]');
  if (wf) {
    WZ.filter = wf.dataset.wf;
    renderWizard();
    return;
  }
  const wa = e.target.closest('[data-wa]');
  if (wa) wizAct(wa.dataset.wa);
}
/** Reads a value from the assistant form. */
function wizVal(k) {
  const el = $(`#wizBody [data-w=${k}]`);
  return el ? el.value : null;
}
/** Applies a fix to an import issue. */
function fixIssue(is, act, vals, silent) {
  const { r, it } = issueCtx(is);
  switch (is.kind) {
    case 'height': {
      if (act !== 'primary' && act !== 'bulk') break;
      const to = num(vals?.to) || is.data.to || S.settings.defaultHeight;
      const err = growRack(r, to, 'bottom');
      if (err) {
        if (!silent) toast(`${r.name}: ${err}`, 'err');
        return false;
      }
      break;
    }
    case 'overlap': {
      if (act === 'delete') {
        r.items = r.items.filter((x) => x !== it);
        break;
      }
      if (act !== 'primary') break;
      const c = {
        ...it,
        u: Math.round(num(vals.u) || it.u),
        h: Math.round(num(vals.h) || it.h),
        side: vals.side || it.side,
      };
      if (!fits(r, c, it.id)) {
        toast('Position ist belegt oder außerhalb', 'err');
        return false;
      }
      Object.assign(it, { u: c.u, h: c.h, side: c.side });
      break;
    }
    case 'power': {
      if (act === 'todo' || act === 'bulk') {
        addTodo(`Leistungsaufnahme klären: ${it.name}`, r.id, it.id, 'import');
        break;
      }
      if (act === 'primary') {
        const v = num(vals?.elec);
        if (v == null) {
          toast('Bitte Wert eingeben oder „Als offenen Punkt merken“', 'err');
          return false;
        }
        it.elec = v;
        it.klimaAuto = true;
        if (vals.src != null) it.src = vals.src;
      }
      break;
    }
    case 'half': {
      if (act === 'primary' || act === 'bulk') {
        const c = { ...it, half: 'R' };
        if (fits(r, c, it.id)) it.half = 'R';
      }
      break;
    }
    case 'note': {
      if (act === 'primary' || act === 'bulk')
        addTodo((vals && vals.text) || is.data.text, r?.id, it?.id, 'import');
      break;
    }
    case 'placeform': {
      if (act !== 'primary' && act !== 'bulk') break;
      const f = (vals && vals.form) || r.form || is.data.form;
      if (PLACE_FORMS[f]) r.form = f;
      break;
    }
    case 'placefurn': {
      if (act !== 'primary') break;
      const to = S.aisles.find((a) => a.id === vals?.furn);
      const from = rackAisle(r);
      if (!to || to === from) break;
      from.rows[0].rackIds = from.rows[0].rackIds.filter((id) => id !== r.id);
      to.rows[0].rackIds.push(r.id);
      const nn = nextPlaceName(to, r.form);
      renamePlaceTargets(r, r.name, nn);
      r.name = nn;
      // an emptied piece of furniture (the import's collection) is removed
      if (!from.rows[0].rackIds.length) S.aisles = S.aisles.filter((a) => a !== from);
      break;
    }
    case 'move': {
      if (act === 'primary' || act === 'bulk') {
        it.status = 'umzug';
        it.moveTo = (vals && vals.moveTo != null ? vals.moveTo : is.data.target) || '';
        it.moveU = num(vals?.moveU);
        if (!resolveRack(it.moveTo))
          addTodo(
            `Umzugsziel klären: ${it.name}${it.moveTo ? ' → ' + it.moveTo : ''}`,
            r.id,
            it.id,
            'import',
          );
      }
      break;
    }
  }
  is.status = act === 'skip' ? 'skipped' : 'done';
  return true;
}
/** Executes an assistant action. */
function wizAct(a) {
  const is = S.issues.find((i) => i.id === WZ.cur);
  if (!is) return;
  const ord = sortedIssues();
  const pos = ord.indexOf(is);
  if (a === 'prev' || a === 'next') {
    const list = ord.filter((i) => WZ.filter === 'all' || i.status === 'open' || i.id === WZ.cur);
    const k = list.indexOf(is);
    const n = list[k + (a === 'next' ? 1 : -1)];
    if (n) {
      WZ.cur = n.id;
      renderWizard();
    }
    return;
  }
  if (a === 'show') {
    closeModal();
    UI.sel = is.item && findItem(is.item) ? { t: 'item', id: is.item } : { t: 'rack', id: is.rack };
    const f = is.item && findItem(is.item);
    if (f && UI.face !== 'FB' && f.item.side !== UI.face && !f.item.full) UI.face = f.item.side;
    UI.view = 'racks';
    UI.phase = 'ist';
    renderAll();
    scrollToSel();
    return;
  }
  commit();
  if (a === 'bulk') {
    let n = 0,
      fail = 0;
    for (const x of S.issues.filter((i) => i.kind === is.kind && i.status === 'open')) {
      if (fixIssue(x, 'bulk', null, true)) n++;
      else fail++;
    }
    toast(`${n} erledigt${fail ? `, ${fail} nicht möglich` : ''}`, fail ? 'err' : 'ok');
  } else {
    const vals = {};
    $$('#wizBody [data-w]').forEach((el) => (vals[el.dataset.w] = el.value));
    if (!fixIssue(is, a, vals)) {
      hist.pop();
      return;
    }
  }
  const ord2 = sortedIssues();
  const p2 = ord2.indexOf(is);
  const next =
    (a === 'bulk' ? null : ord2.slice(p2 + 1).find((i) => i.status === 'open')) ||
    ord2.slice(Math.max(0, p2)).find((i) => i.status === 'open') ||
    ord2.find((i) => i.status === 'open');
  if (next) WZ.cur = next.id;
  renderAll();
  renderWizard();
  if (!next) toast('Import-Assistent: alles abgearbeitet', 'ok');
}
