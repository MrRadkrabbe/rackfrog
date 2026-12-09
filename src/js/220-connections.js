/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – connections.js
 * Highlighting connections and the side-by-side compare dialog.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
let CUR_HL = null,
  CMP = null,
  CMP_MODE = 'racks';
const LBL2CONN = {
  'LC Duplex': 'LCDU',
  RJ45: 'CAT',
  'SC Duplex': 'SCDU',
  E2000: 'E2000',
  MPO: 'MPO',
  BNC: 'BNC',
  XLR: 'XLR',
};
/** Slots of a rack that point to a target. */
function slotsToward(rack, pred) {
  const items = new Set(),
    slots = new Map();
  for (const it of rack.items) {
    if (it.cat !== 'patch') continue;
    (it.segs || []).forEach((s, i) => {
      if (s.conn && s.target && pred(s.target)) {
        items.add(it.id);
        if (!slots.has(it.id)) slots.set(it.id, new Set());
        slots.get(it.id).add(i);
      }
    });
  }
  return { items, slots };
}
/** Slots to highlight for a connection. */
function hlFor(a, b, ext) {
  const A = S.racks[a];
  if (!A) return null;
  const pa = b
    ? (t) => resolveRack(t)?.id === b
    : (t) => t.trim().toLowerCase() === String(ext || '').toLowerCase();
  const r1 = slotsToward(A, pa);
  if (b && S.racks[b]) {
    const r2 = slotsToward(S.racks[b], (t) => resolveRack(t)?.id === a);
    r2.items.forEach((x) => r1.items.add(x));
    r2.slots.forEach((v, k) => r1.slots.set(k, v));
  }
  return r1;
}
/** Stable key for a rack pair. */
const connKeyOf = (a, b) => [a, b].sort().join('|');
/** Port counts from rack A towards rack B. */
function countsBetween(a, b) {
  const c = {};
  for (const it of S.racks[a]?.items || []) {
    if (it.status === 'rueckbau') continue;
    for (const s of segParts(it)) {
      if (resolveRack(s.target)?.id === b)
        for (const [k, v] of Object.entries(s.counts)) c[k] = (c[k] || 0) + v;
    }
  }
  return c;
}
/** Signature of a connection (for acknowledging). */
function sigOf(a, b) {
  const [x, y] = [a, b].sort();
  const o = (c) =>
    JSON.stringify(
      Object.keys(c)
        .sort()
        .map((k) => [k, c[k]]),
    );
  return o(countsBetween(x, y)) + '/' + o(countsBetween(y, x));
}
/** Click on a connection entry. */
function connClick(key) {
  const [a, b, t] = key.split('|');
  const c = connections().find((x) => x.a === a && (b ? x.b === b : !x.b && x.target === t));
  if (!c) return;
  if (['diff', 'missing', 'ack'].includes(c.state)) openCompare(c.a, c.b);
  else if (c.state === 'dangling') {
    UI.sel = { t: 'rack', id: c.a };
    UI.view = 'racks';
    renderAll();
    scrollToSel();
  } else showHL(c);
}
/** Highlights a connection in the rack view. */
function showHL(c) {
  UI.hl = { a: c.a, b: c.b || null, ext: c.b ? null : c.target, on: true };
  UI.view = 'racks';
  UI.phase = 'ist';
  const h = hlFor(c.a, c.b, UI.hl.ext);
  const sides = new Set();
  h.items.forEach((id) => {
    const f = findItem(id);
    if (f) sides.add(f.item.side);
  });
  UI.face = sides.size > 1 ? 'FB' : [...sides][0] || 'F';
  UI.sel = null;
  renderAll();
  setTimeout(() => hlGo('a'), 60);
}
/** Scrolls to a highlighted connection. */
function hlGo(w) {
  if (!UI.hl) return;
  const id = w === 'a' ? UI.hl.a : UI.hl.b;
  if (!id) return;
  const el = $(`#main .rack[data-rack="${id}"] .dev.hlpanel`) || $(`#main .rack[data-rack="${id}"]`);
  el && el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
}
/** Bar shown while a connection is highlighted. */
function hlBar() {
  const h = UI.hl;
  if (!h) return '';
  const A = S.racks[h.a],
    B = h.b ? S.racks[h.b] : null;
  if (!A) return '';
  const nb = B ? shortRack(B) : h.ext;
  return `<div class="hlbar">${ic('link')}<span>Verbindung <b>${esc(shortRack(A))}</b> ↔ <b>${esc(nb)}</b></span>
    <label class="toggle"><input type="checkbox" data-hltoggle ${h.on ? 'checked' : ''}><span class="sw"></span>Markierung</label>
    <button class="btn ghost" data-hlgo="a">zu ${esc(shortRack(A))}</button>${B ? `<button class="btn ghost" data-hlgo="b">zu ${esc(nb)}</button>` : ''}
    <button class="btn ghost icon" data-hlx title="Verbindung schließen">${ic('x')}</button></div>`;
}
/** Opens the side-by-side compare dialog of two racks. */
function openCompare(a, b) {
  if (!S.racks[a] || !S.racks[b]) return;
  CMP = { a, b, pending: null, msg: '', mode: CMP_MODE, pv: null };
  const bg = modal(
    `${ic('link', 'i', 'vertical-align:-3px')} Gegenstellen vergleichen`,
    '<div id="cmpBody"></div>',
    [{ label: 'Schließen' }],
    true,
  );
  bg.querySelector('.modal').style.width = 'min(1500px,98vw)';
  bg.querySelector('.modal-b').style.overflow = 'hidden';
  bg.querySelector('#cmpBody').addEventListener('click', cmpClick);
  bg.querySelector('#cmpBody').addEventListener('change', (e) => {
    if (!e.target.matches('.pvStat') || !CMP.pv) return;
    const f = findItem(CMP.pv.item);
    if (f) setStatus(f.item, CMP.pv.sel, CMP.pv.grp, e.target.value);
    renderCompare();
  });
  bg.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.closest('.pvbar')) {
      e.preventDefault();
      e.target.closest('.pvbar').querySelector('[data-pa=apply]')?.click();
    }
  });
  renderCompare(true);
}
/** One column of the compare dialog. */
function rackCmpCol(r) {
  const sides = new Set();
  for (const it of r.items) if (CUR_HL.items.has(it.id)) sides.add(it.side);
  const faces = sides.size ? [...sides].sort().reverse() : ['F'];
  return `<div class="cmprack" data-cr="${r.id}"><div class="nm">${esc(r.name)} <span class="wctx">${esc(r.func || '')} · ${faces.map((f) => (f === 'F' ? 'Vorderseite' : 'Rückseite')).join(' + ')}</span></div>
    <div class="cmpel">${faces.map((f) => renderElev(r, f, faces.length > 1, 'ist')).join('')}${renderPwr(r, 'ist')}</div></div>`;
}
/** Renders the compare dialog. */
function renderCompare(scroll) {
  const box = $('#cmpBody');
  if (!box || !CMP) return;
  const A = S.racks[CMP.a],
    B = S.racks[CMP.b];
  if (!A || !B) {
    closeModal();
    return;
  }
  const keepSel = UI.sel,
    keepHL = CUR_HL;
  UI.sel = null;
  CUR_HL = hlFor(A.id, B.id);
  const HLs = CUR_HL;
  const left = CMP.mode === 'panels' ? '' : rackCmpCol(A),
    right = CMP.mode === 'panels' ? '' : rackCmpCol(B);
  CUR_HL = keepHL;
  UI.sel = keepSel;
  const panels =
    CMP.mode === 'panels'
      ? [A, B]
          .map((R) => {
            const its = R.items.filter((x) => HLs.items.has(x.id)).sort((x, y) => y.u - x.u);
            return `<div class="cmpgrp"><div class="nm">${esc(R.name)} <span class="wctx">→ ${esc(shortRack(R === A ? B : A))} · ${its.length} Patchfeld(er)</span></div>${
              its
                .map((it) => {
                  const on = CMP.pv && CMP.pv.item === it.id;
                  return `<div class="cmppanel ${on ? 'on' : ''}"><div class="cpt"><b>${esc(it.name)}</b> <span class="wctx">HE ${it.u}${it.h > 1 ? '–' + (it.u + it.h - 1) : ''} · ${it.side === 'F' ? 'vorne' : 'hinten'} · ${panelName(it.panel)}</span></div>${pvSvg(it, false, { sel: on ? CMP.pv.sel : new Set(), hl: HLs.slots.get(it.id) || new Set(), grp: on ? CMP.pv.grp : null })}${on ? stLegend(it) + pvBar(it, CMP.pv.sel, CMP.pv.grp) : ''}</div>`;
                })
                .join('') || '<div class="wctx">Keine Patchfelder</div>'
            }</div>`;
          })
          .join('')
      : '';
  const ca = countsBetween(A.id, B.id),
    cb = countsBetween(B.id, A.id);
  const labels = [...new Set([...Object.keys(ca), ...Object.keys(cb)])];
  const ok = labels.every((l) => (ca[l] || 0) === (cb[l] || 0));
  const ak = S.connAck[connKeyOf(A.id, B.id)];
  const acked = !!(ak && ak.sig === sigOf(A.id, B.id));
  const nA = shortRack(A),
    nB = shortRack(B);
  const H4 = (t) =>
    `<h4 style="font-size:11px;text-transform:uppercase;color:var(--text3);letter-spacing:.8px;margin:16px 0 6px">${t}</h4>`;
  let side = `<h3 style="margin:2px 0 4px;font-size:17px">${esc(nA)} ↔ ${esc(nB)}</h3><div class="wctx">${ok ? '<span style="color:var(--ok)">Beide Seiten stimmen überein.</span>' : acked ? 'Abweichung ist als gewollt markiert' + (ak.note ? ': „' + esc(ak.note) + '“' : '') + '.' : '<span style="color:var(--warn)">Die beiden Seiten passen nicht zusammen.</span>'}</div>
    <table><thead><tr><th>Anschluss</th><th>${esc(nA)} → ${esc(nB)}</th><th>${esc(nB)} → ${esc(nA)}</th></tr></thead><tbody>${labels.map((l) => `<tr><td>${esc(l)}</td><td>${ca[l] || 0}</td><td style="${(ca[l] || 0) !== (cb[l] || 0) ? 'color:var(--warn);font-weight:700' : ''}">${cb[l] || 0}</td></tr>`).join('')}</tbody></table>`;
  if (CMP.pending) {
    const p = CMP.pending;
    const unit = p.kind === 'block' ? 'Blöcke' : p.kind === 'breakout' ? 'Kassetten' : 'Ports';
    side += `<div class="wbox"><b>Kein freier Steckplatz in ${esc(S.racks[p.rack].name)}</b><br>Es fehlen noch ${p.units} ${unit} (${esc(p.conn === 'CAT' ? 'CAT' : p.kind === 'breakout' ? 'LCDU/MPO' : p.conn)}) Richtung ${esc(p.target)}. Neuen ${panelName(p.kind)} (${p.h} HE) anlegen?
      <div class="grid2" style="margin-top:8px">${fld('Position (unterste HE)', `<input id="cmpU" type="number" min="1" value="${p.u || ''}" style="background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:6px">`)}${fld('Seite', `<select id="cmpSide" style="background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:6px"><option value="F" ${p.side === 'F' ? 'selected' : ''}>Vorderseite</option><option value="B" ${p.side === 'B' ? 'selected' : ''}>Rückseite</option></select>`)}</div>
      <div class="wctx" style="margin-bottom:8px">Freie HE in ${esc(S.racks[p.rack].name)}: ${freeRanges(S.racks[p.rack], { id: '' }).join(', ') || 'keine'}</div>
      <div class="actions"><button class="btn primary" data-cx="create">${ic('plus')}Träger anlegen</button><button class="btn" data-cx="cancel">Abbrechen</button></div></div>`;
  } else if (!ok) {
    side +=
      H4('Welche Seite ist maßgeblich?') +
      `
      <button class="btn opt2" data-cx="authA">${ic('ok')}<b>${esc(nA)}</b>&nbsp;ist maßgeblich – ${esc(nB)} anpassen</button>
      <button class="btn opt2" data-cx="authB">${ic('ok')}<b>${esc(nB)}</b>&nbsp;ist maßgeblich – ${esc(nA)} anpassen</button>
      <div class="wctx">Fehlen auf der angepassten Seite Ports, werden zuerst freie Steckplätze vorhandener Träger belegt. Reicht der Platz nicht, wirst du gefragt, ob ein neuer Träger angelegt werden soll.</div>` +
      H4('Weitere Möglichkeiten') +
      `
      <input id="cmpNote" placeholder="Notiz (optional)" style="width:100%;background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:7px 9px;margin-bottom:6px">
      <button class="btn opt2" data-cx="ack">${ic('check')}${acked ? 'Markierung „gewollt“ aufheben' : 'Abweichung ist gewollt'}</button>
      <button class="btn opt2" data-cx="todo">${ic('check')}Als offenen Punkt merken</button>`;
  }
  side +=
    H4('Bearbeiten') +
    `<div class="actions"><button class="btn" data-cx="editA">${ic('edit')}${esc(nA)} im Gestell</button><button class="btn" data-cx="editB">${ic('edit')}${esc(nB)} im Gestell</button></div>`;
  if (CMP.msg) side += `<div class="wbox">${esc(CMP.msg)}</div>`;
  const sc = box.querySelector('.cmpscroll');
  const keep = sc ? sc.scrollTop : 0;
  const keepMode = sc ? sc.dataset.mode : '';
  box.innerHTML = `<div class="cmpwrap"><div class="cmpleft"><div class="inline" style="gap:10px"><div class="seg"><button data-cm="racks" class="${CMP.mode !== 'panels' ? 'on' : ''}">${ic('rack', 'i', 'width:14px;height:14px')}Gestelle</button><button data-cm="panels" class="${CMP.mode === 'panels' ? 'on' : ''}">${ic('patch', 'i', 'width:14px;height:14px')}Patchfelder untereinander</button></div><span class="wctx">${CMP.mode === 'panels' ? 'Hervorgehoben: Blöcke/Kassetten zur Gegenstelle · Klick = auswählen (Shift = mehrere), dann Typ/Ziel setzen' : 'Doppelklick auf ein Patchfeld = Detailansicht'}</span></div>
    ${CMP.mode === 'panels' ? `<div class="cmppanels cmpscroll" data-mode="panels">${panels}</div>` : `<div class="cmpracks cmpscroll" data-mode="racks">${left}${right}</div>`}</div><div class="cmpside">${side}</div></div>`;
  const ns = box.querySelector('.cmpscroll');
  if (keepMode && keepMode !== CMP.mode) scroll = CMP.mode === 'racks';
  if (scroll) {
    setTimeout(() => {
      const el = ns.querySelector('.dev.hlpanel');
      if (el)
        ns.scrollTop = Math.max(
          0,
          el.getBoundingClientRect().top - ns.getBoundingClientRect().top + ns.scrollTop - 140,
        );
    }, 30);
  } else ns.scrollTop = keep;
}
/** Click handling in the compare dialog. */
function cmpClick(e) {
  const cm = e.target.closest('[data-cm]');
  if (cm) {
    CMP.mode = CMP_MODE = cm.dataset.cm;
    CMP.pv = null;
    renderCompare(CMP.mode === 'racks');
    return;
  }
  const svs = e.target.closest('svg[data-pvitem]');
  const slt = e.target.closest('[data-slot]');
  const sgr = e.target.closest('[data-grp]');
  if (svs && slt) {
    const id = svs.dataset.pvitem;
    const same = CMP.pv && CMP.pv.item === id;
    const prev = same ? CMP.pv.sel : new Set();
    if (sgr) {
      const r = grpToggle(prev, same ? CMP.pv.grp : null, +slt.dataset.slot, +sgr.dataset.grp, e);
      CMP.pv = { item: id, sel: r.sel, grp: r.grp };
    } else CMP.pv = { item: id, sel: slotToggle(prev, +slt.dataset.slot, e), grp: null };
    renderCompare();
    return;
  }
  const pa = e.target.closest('[data-pa]');
  if (pa && !pa.disabled && CMP.pv) {
    const f = findItem(CMP.pv.item);
    if (f) {
      const ns = pvAct(f.item, CMP.pv.sel, pa.dataset.pa, pa.closest('.pvbar'));
      if (ns) CMP.pv.sel = ns;
      CMP.msg = '';
      renderCompare();
    }
    return;
  }
  const dv = e.target.closest('.dev[data-item]');
  if (dv && e.detail === 2) {
    const f = findItem(dv.dataset.item);
    if (f && f.item.cat === 'patch') {
      openPatchView(f.item.id);
    }
    return;
  }
  const b = e.target.closest('[data-cx]');
  if (!b) return;
  const a = b.dataset.cx;
  const A = S.racks[CMP.a],
    B = S.racks[CMP.b];
  CMP.msg = '';
  if (a === 'editA' || a === 'editB') {
    const r = a === 'editA' ? A : B;
    const h = hlFor(CMP.a, CMP.b);
    const first = r.items.find((x) => h.items.has(x.id));
    closeModal();
    UI.hl = { a: CMP.a, b: CMP.b, ext: null, on: true };
    UI.sel = first ? { t: 'item', id: first.id } : { t: 'rack', id: r.id };
    UI.view = 'racks';
    UI.phase = 'ist';
    if (first && UI.face !== 'FB') UI.face = first.side;
    renderAll();
    scrollToSel();
    return;
  }
  if (a === 'authA' || a === 'authB') {
    const M = a === 'authA' ? A : B,
      T = a === 'authA' ? B : A;
    commit();
    const res = alignTo(M, T);
    CMP.pending = res.pending;
    CMP.msg = res.msg;
    renderAll();
    renderCompare();
    return;
  }
  if (a === 'create') {
    const p = CMP.pending;
    const u = num($('#cmpU').value),
      side = $('#cmpSide').value;
    commit();
    const err = createCarrier(p, u, side);
    if (err) {
      hist.pop();
      CMP.msg = err;
    } else {
      CMP.pending = null;
      CMP.msg = `Neuer Träger in ${S.racks[p.rack].name} auf HE ${u} angelegt.`;
    }
    renderAll();
    renderCompare();
    return;
  }
  if (a === 'cancel') {
    CMP.pending = null;
    renderCompare();
    return;
  }
  if (a === 'ack') {
    commit();
    const k = connKeyOf(A.id, B.id);
    const cur = S.connAck[k];
    if (cur && cur.sig === sigOf(A.id, B.id)) delete S.connAck[k];
    else S.connAck[k] = { sig: sigOf(A.id, B.id), note: $('#cmpNote')?.value || '', at: Date.now() };
    renderAll();
    renderCompare();
    return;
  }
  if (a === 'todo') {
    commit();
    const note = $('#cmpNote')?.value || '';
    addTodo(
      `Gegenstelle klären: ${shortRack(A)} → ${shortRack(B)}: ${countsTxt(countsBetween(A.id, B.id))} / ${shortRack(B)} → ${shortRack(A)}: ${countsTxt(countsBetween(B.id, A.id))}${note ? ' – ' + note : ''}`,
      A.id,
      '',
      'user',
    );
    CMP.msg = 'Offener Punkt angelegt.';
    renderAll();
    renderCompare();
    return;
  }
}
/** Segments of a rack towards a target. */
function segsToward(R, O) {
  const out = [];
  for (const it of R.items) {
    if (it.cat !== 'patch' || it.status === 'rueckbau') continue;
    (it.segs || []).forEach((s, i) => {
      if (s.conn && resolveRack(s.target)?.id === O.id) out.push({ it, i, s });
    });
  }
  return out;
}
/** Aligns the counterpart to the authoritative side. */
function alignTo(M, T) {
  const want = countsBetween(M.id, T.id),
    cur = countsBetween(T.id, M.id);
  const msgs = [];
  let pending = null;
  const mKind = (segsToward(M, T)[0] || {}).it?.panel || 'block';
  const tg = shortRack(M);
  for (const L of new Set([...Object.keys(want), ...Object.keys(cur)])) {
    if (L === 'MPO8') continue;
    const d = (want[L] || 0) - (cur[L] || 0);
    if (!d) continue;
    const conn = LBL2CONN[L] || 'LCDU';
    const mine = segsToward(T, M).filter((x) =>
      x.it.panel === 'breakout' ? L === 'LC Duplex' : x.s.conn === conn,
    );
    if (d < 0) {
      let rem = -d;
      for (const x of [...mine].reverse()) {
        if (rem <= 0) break;
        if (x.it.panel === 'generic') {
          const t = Math.min(+x.s.n || 0, rem);
          x.s.n = (+x.s.n || 0) - t;
          rem -= t;
        } else {
          const unit = x.it.panel === 'breakout' ? 12 : 6;
          if (rem >= unit) {
            x.s.conn = '';
            x.s.target = '';
            rem -= unit;
          }
        }
      }
      T.items.forEach((it) => {
        if (it.cat === 'patch' && it.panel === 'generic')
          it.segs = it.segs.filter((s) => !(s.conn && (+s.n || 0) === 0));
      });
      msgs.push(
        rem
          ? `${T.name}: ${-d - rem} ${L} zu ${tg} entfernt, ${rem} ließen sich nicht in ganzen Blöcken/Kassetten entfernen.`
          : `${T.name}: ${-d} ${L} zu ${tg} entfernt.`,
      );
    } else {
      const dw = mine.find((x) => x.it.panel === 'generic');
      if (dw) {
        dw.s.n = (+dw.s.n || 0) + d;
        msgs.push(`${T.name}: ${d} ${L} im Segment „${tg}“ ergänzt.`);
        continue;
      }
      const kind =
        mine[0]?.it.panel ||
        (L === 'LC Duplex' && mKind === 'breakout' ? 'breakout' : mKind === 'generic' ? 'generic' : 'block');
      if (kind === 'generic') {
        pending = { rack: T.id, kind: 'generic', conn, units: d, target: tg };
        continue;
      }
      const unit = kind === 'breakout' ? 12 : 6;
      let need = Math.ceil(d / unit);
      const total = need;
      if (d % unit)
        msgs.push(
          `${d} ${L} sind keine ganzen ${kind === 'breakout' ? 'Kassetten' : 'Blöcke'} – aufgerundet.`,
        );
      const toward = new Set(segsToward(T, M).map((x) => x.it));
      const panels = T.items
        .filter((it) => it.cat === 'patch' && it.panel === kind && it.status !== 'rueckbau')
        .sort((x, y) => (toward.has(y) ? 1 : 0) - (toward.has(x) ? 1 : 0));
      for (const p of panels) {
        ensureSlots(p);
        for (const s of p.segs) {
          if (need <= 0) break;
          if (!s.conn) {
            s.conn = kind === 'breakout' ? 'CASS' : conn;
            s.target = tg;
            need--;
          }
        }
      }
      if (total - need)
        msgs.push(
          `${T.name}: ${total - need} ${kind === 'breakout' ? 'Kassette(n)' : 'Block/Blöcke'} ${L} → ${tg} in freien Steckplätzen ergänzt.`,
        );
      if (need > 0) pending = { rack: T.id, kind, conn, units: need, target: tg };
    }
  }
  if (pending) {
    const R = S.racks[pending.rack];
    const h =
      pending.kind === 'block'
        ? Math.ceil(pending.units / 8)
        : pending.kind === 'breakout'
          ? Math.ceil(pending.units / 4)
          : 1;
    const sides = { F: 0, B: 0 };
    R.items.filter((i) => i.cat === 'patch').forEach((i) => sides[i.side]++);
    const side = sides.B > sides.F ? 'B' : 'F';
    const pos = firstFree(R, { h, full: true, half: null }, side);
    Object.assign(pending, { side, u: pos ? pos.u : '', h });
  }
  return { pending, msg: msgs.join(' ') || (pending ? '' : 'Keine Änderung nötig.') };
}
/** Creates a new patch carrier for missing ports. */
function createCarrier(p, u, side) {
  const R = S.racks[p.rack];
  const h = p.h || 1;
  let segs;
  if (p.kind === 'block')
    segs = Array.from({ length: 8 * h }, (_, i) => ({
      conn: i < p.units ? p.conn : '',
      n: 6,
      target: i < p.units ? p.target : '',
    }));
  else if (p.kind === 'breakout')
    segs = Array.from({ length: 4 * h }, (_, i) => ({
      conn: i < p.units ? 'CASS' : '',
      n: 12,
      target: i < p.units ? p.target : '',
    }));
  else segs = [{ conn: p.conn, n: p.units, target: p.target }];
  const it = normItem({
    name: `${p.kind === 'block' ? (p.conn === 'CAT' ? 'CAT' : 'LWL') + '-Patch' : p.kind === 'breakout' ? 'Breakout' : 'Patchfeld'} ${p.target}`,
    cat: 'patch',
    panel: p.kind,
    segs,
    h,
    u: Math.round(u || 0),
    side,
    full: true,
    airflow: 'none',
    media: p.conn === 'CAT' ? 'Kupfer' : 'SMF (OS2)',
  });
  if (!u || !fits(R, it, null)) return 'Die gewählte Position ist belegt oder ungültig.';
  R.items.push(it);
  return null;
}
