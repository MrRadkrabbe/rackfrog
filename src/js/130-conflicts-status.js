/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – conflicts-status.js
 * Per-rack conflict dialog and port status (per block / group / segment).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Counterpart conflicts of one rack. */
function rackConflicts(rid, CL) {
  CL = CL || connections();
  const seen = new Set(),
    out = [];
  for (const c of CL) {
    if (!['diff', 'missing', 'dangling', 'ack'].includes(c.state)) continue;
    if (c.a !== rid && c.b !== rid) continue;
    const k = c.b ? connKeyOf(c.a, c.b) : c.a + '|x|' + c.target;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}
/** Opens the conflict dialog of a rack. */
function openRackConflicts(rid) {
  const bg = modal(
    `${ic('warn', 'i', 'vertical-align:-3px')} Konflikte`,
    '<div id="rcBody"></div>',
    [{ label: 'Schließen' }],
    true,
  );
  bg.querySelector('.modal').style.width = 'min(900px,96vw)';
  const body = bg.querySelector('#rcBody');
  const render = () => renderRackConflicts(rid);
  body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rc]');
    if (!b) return;
    const [act, a1, a2] = b.dataset.rc.split('|');
    if (act === 'cmp') {
      openCompare(a1, a2);
    } else if (act === 'show') {
      closeModal();
      UI.sel = a2 ? { t: 'item', id: a2 } : { t: 'rack', id: a1 };
      UI.msel = [];
      UI.view = 'racks';
      UI.phase = 'ist';
      renderAll();
      scrollToSel();
    } else if (act === 'wiz') {
      closeModal();
      openWizard(a1);
    }
  });
  body.addEventListener('change', (e) => {
    const cb = e.target.closest('[data-rtodo]');
    if (!cb) return;
    const t = S.todos.find((x) => x.id === cb.dataset.rtodo);
    if (t) {
      commit();
      t.done = cb.checked;
      renderAll();
      render();
    }
  });
  render();
}
/** Renders the conflict dialog content. */
function renderRackConflicts(rid) {
  const body = $('#rcBody');
  const r = S.racks[rid];
  if (!body || !r) return;
  const CC = rackConflicts(rid);
  const W = checks().filter((w) => w.rack === rid && w.kind !== 'conn');
  const IS = S.issues.filter((i) => i.rack === rid && i.status === 'open');
  const TD = S.todos.filter((t) => t.rack === rid && !t.done);
  const sec = (t, n) =>
    `<div class="sec-h" style="margin:16px 0 8px"><h3>${t}</h3><span class="chip">${n}</span></div>`;
  let h = `<div class="wctx" style="margin-top:-4px">${esc(r.name)}${r.func ? ' · ' + esc(r.func) : ''}</div>`;
  h += sec('Gegenstellen', CC.length) + '<div class="warnlist">';
  if (!CC.length)
    h += `<div class="w">${ic('ok', 'i', 'color:var(--ok)')}<div>Alle Gegenstellen passen.</div></div>`;
  for (const c of CC) {
    const A = S.racks[c.a];
    const other = c.b ? S.racks[c.b] : null;
    const [t] = STATE_TXT[c.state];
    const txt = c.b
      ? `${shortRack(A)} → ${shortRack(other)}: ${countsTxt(countsBetween(c.a, c.b))} · ${shortRack(other)} → ${shortRack(A)}: ${countsTxt(countsBetween(c.b, c.a))}`
      : `${shortRack(A)} → „${c.target}“: ${countsTxt(c.counts)}`;
    h += `<div class="w ${c.state === 'ack' ? '' : 'warn'}" style="cursor:default"><span class="ic">${ic(c.state === 'ack' ? 'check' : 'warn')}</span><div style="flex:1"><b>${esc(t)}</b><div class="s">${esc(txt)}</div></div>
      ${c.b ? `<button class="btn" data-rc="cmp|${c.a}|${c.b}">${ic('link')}Vergleichen</button>` : `<button class="btn" data-rc="show|${c.a}">${ic('rack')}Zeigen</button>`}</div>`;
  }
  h += '</div>' + sec('Weitere Hinweise', W.length) + '<div class="warnlist">';
  if (!W.length)
    h += `<div class="w">${ic('ok', 'i', 'color:var(--ok)')}<div>Keine weiteren Hinweise.</div></div>`;
  for (const w of W)
    h += `<div class="w ${w.lvl}" style="cursor:default"><span class="ic">${ic('warn')}</span><div style="flex:1">${esc(w.t)}</div><button class="btn ghost" data-rc="show|${rid}|${w.item || ''}">${ic('rack')}Zeigen</button></div>`;
  h += '</div>';
  if (IS.length) {
    h +=
      sec('Offene Import-Hinweise', IS.length) +
      '<div class="warnlist">' +
      IS.map(
        (i) =>
          `<div class="w" style="cursor:default"><span class="ic">${ic('wand')}</span><div style="flex:1">${esc(i.title)}</div><button class="btn ghost" data-rc="wiz|${i.id}">${ic('wand')}Im Assistenten</button></div>`,
      ).join('') +
      '</div>';
  }
  if (TD.length) {
    h +=
      sec('Offene Punkte', TD.length) +
      TD.map(
        (t) =>
          `<label class="todo" style="cursor:pointer"><input type="checkbox" data-rtodo="${t.id}"><span>${esc(t.text)}</span><span></span></label>`,
      ).join('');
  }
  body.innerHTML = h;
}

/* ---------- Port status (per block / group / segment) ---------- */
const PSTATUS = {
  geplant: { l: 'Geplant', c: '#8e9197' },
  reserve: { l: 'Reserve', c: '#f5a524' },
  gebaut: { l: 'Gebaut', c: '#4797ff' },
  betrieb: { l: 'In Betrieb', c: '#3ccf8e' },
  abgenommen: { l: 'Gemessen/Abgenommen', c: '#14b8a6' },
  defekt: { l: 'Defekt', c: '#f0525c' },
  gesperrt: { l: 'Gesperrt', c: '#c026d3' },
};
/** Status of a segment (or of a breakout group). */
const segSt = (s, g) => (g == null ? s.st : s.gst && s.gst[g]) || 'geplant';
/** Colour of a port status. */
const stCol = (k) => (PSTATUS[k] || PSTATUS.geplant).c;
const BADST = new Set(['defekt', 'gesperrt']);
/** True if a segment is defective or blocked. */
function segBad(it, s) {
  if (!s.conn) return false;
  if (it.panel === 'breakout') return [0, 1, 2].some((g) => BADST.has(segSt(s, g)));
  return BADST.has(segSt(s));
}
/** Status counts of a patch panel. */
function stCounts(it) {
  const c = {};
  for (const s of it.segs || []) {
    if (!s.conn) continue;
    if (it.panel === 'breakout')
      for (let g = 0; g < 3; g++) {
        const k = segSt(s, g);
        c[k] = (c[k] || 0) + 1;
      }
    else {
      const k = segSt(s);
      c[k] = (c[k] || 0) + 1;
    }
  }
  return c;
}
/** Sets the status of the selected segments/groups. */
function setStatus(it, sel, grp, val) {
  if (!val || !sel.size) return;
  commit();
  for (const i of sel) {
    const s = it.segs[i];
    if (!s || !s.conn) continue;
    if (it.panel === 'breakout') {
      s.gst = s.gst || ['geplant', 'geplant', 'geplant'];
      for (const g of grp && grp.size ? grp : [0, 1, 2]) s.gst[g] = val;
    } else s.st = val;
  }
  renderAll();
  toast(`Status „${PSTATUS[val].l}“ gesetzt`, 'ok');
}
