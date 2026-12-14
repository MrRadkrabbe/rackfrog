/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – print.js
 * Printable rack sheet (browser print / PDF).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Dialog for the printable rack sheet. */
function printDialog() {
  const s = resolveSel();
  const cur = s && s.rack;
  const racks = rackList();
  const body = `<p style="color:var(--text2);margin-top:0">Je Gestell eine Seite mit Vorder- und Rückansicht, Leistung und Verbindungen, danach die Geräteliste und offene Punkte. Im Druckdialog „Als PDF speichern“ wählen.</p>
    <div id="prOpts">${cur ? `<div class="opt on" data-p="cur">${ic('rack')}<div><b>${esc(cur.name)}</b><div class="s">Ausgewähltes Gestell</div></div></div>` : ''}
    ${S.aisles.flatMap((a) => a.rows.filter((r) => r.rackIds.length).map((rw) => `<div class="opt" data-p="row:${rw.id}">${ic('fill')}<div><b>${esc(a.name)} · ${esc(rw.name)}</b><div class="s">${rw.rackIds.length} Gestelle</div></div></div>`)).join('')}
    <div class="opt ${cur ? '' : 'on'}" data-p="all">${ic('file')}<div><b>Alle Gestelle</b><div class="s">${racks.length} Gestelle</div></div></div></div>`;
  let pick = cur ? 'cur' : 'all';
  const bg = modal('Gestellblätter drucken / PDF', body, [
    { label: 'Abbrechen' },
    {
      label: 'Drucken',
      primary: true,
      fn: () => {
        let ids;
        if (pick === 'cur') ids = [cur.id];
        else if (pick === 'all') ids = racks.map((r) => r.id);
        else ids = S.aisles.flatMap((a) => a.rows).find((r) => 'row:' + r.id === pick).rackIds;
        setTimeout(() => printRacks(ids), 50);
      },
    },
  ]);
  bg.querySelector('#prOpts').onclick = (e) => {
    const o = e.target.closest('.opt');
    if (!o) return;
    pick = o.dataset.p;
    $$('.opt', bg).forEach((x) => x.classList.toggle('on', x === o));
  };
}
/** Builds the printable rack sheets. */
function printRacks(ids) {
  const keepSel = UI.sel,
    keepHi = UI.hilite;
  UI.sel = null;
  UI.hilite = '';
  let h = '';
  const CL = connections();
  for (const id of ids) {
    const r = S.racks[id];
    if (!r) continue;
    const st = rackStats(r);
    const loc = rackLoc(r.id);
    const conns = CL.filter((c) => c.a === r.id);
    const todos = S.todos.filter((t) => t.rack === r.id && !t.done);
    h += `<section class="sheet"><h1>${esc(r.name)}${r.func ? ' – ' + esc(r.func) : ''}</h1>
      <div class="sub">${esc(S.name)} · ${esc(loc?.aisle.name || '')} · ${esc(loc?.row.name || '')} · Stand ${new Date().toLocaleDateString(LOCALE())}</div>
      <div class="meta"><span>${r.width}×${r.depth} cm</span><span>${r.height} HE</span><span>${st.used} HE belegt / ${st.free} frei</span><span>Elektro ${fmtW(st.e)}</span><span>Klima ${fmtW(st.k)}</span><span>Grenzwert ${fmtW(r.maxW)}</span><span>${st.fib} SM-Fasern</span></div>
      <div class="els">${renderElev(r, 'F', true, 'ist')}${renderElev(r, 'B', true, 'ist')}${renderPwr(r, 'ist')}</div></section>
      <section class="sheet"><h1 style="font-size:14px">${esc(r.name)} – Verbindungen, offene Punkte, Geräteliste</h1>
      <div class="two"><div class="sumbox"><b>Verbindungen</b><br>${conns.map((c) => `${esc(c.target)}: ${esc(countsTxt(c.counts))}${c.state === 'ok' ? ' ✓' : c.state === 'ext' ? '' : ' ⚠ ' + esc(STATE_TXT[c.state][0])}`).join('<br>') || '–'}</div>
      <div class="sumbox"><b>Offene Punkte</b><br>${todos.map((t) => '☐ ' + esc(t.text)).join('<br>') || '–'}</div></div>
      <table><thead><tr><th>HE</th><th>Seite</th><th>Name</th><th>Typ / Patchfeld</th><th>Ziele</th><th>Elektro</th><th>Klima</th><th>Status</th></tr></thead><tbody>
      ${[...r.items]
        .sort((a, b) => b.u - a.u)
        .map(
          (it) =>
            `<tr><td>${it.u}${it.h > 1 ? '–' + (it.u + it.h - 1) : ''}</td><td>${it.side === 'F' ? 'V' : 'R'}${posShort(it.half)}</td><td>${esc(it.name)}</td><td>${esc(it.cat === 'patch' ? patchDesc(it) : it.type)}</td><td>${esc(targetsTxt(it))}</td><td>${it.elec != null ? fmtW(it.elec) : ''}</td><td>${klimaOf(it) != null ? fmtW(klimaOf(it)) : ''}</td><td>${STATUS[it.status]}${it.status === 'umzug' ? ' → ' + esc(it.moveTo) : ''}</td></tr>` +
            (it.frame
              ? it.cards
                  .map((c, k) =>
                    c
                      ? `<tr style="color:#555"><td></td><td></td><td>└ Slot ${k + 1}: ${esc(c.name)}</td><td>${esc(c.type)}</td><td>Teil von ${esc(it.name)}</td><td>${c.elec != null ? fmtW(c.elec) : ''}</td><td>${klimaOf(c) != null ? fmtW(klimaOf(c)) : ''}</td><td>${STATUS[c.status]}</td></tr>`
                      : '',
                  )
                  .join('')
              : ''),
        )
        .join('')}
      </tbody></table></section>`;
  }
  UI.sel = keepSel;
  UI.hilite = keepHi;
  const pa = $('#printArea');
  pa.innerHTML = h;
  document.body.classList.add('printing');
  const done = () => {
    document.body.classList.remove('printing');
    pa.innerHTML = '';
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 80);
}
/** Patch targets of an item as text. */
function targetsTxt(it) {
  if (it.cat !== 'patch') return '';
  const m = new Map();
  const unit = it.panel === 'block' ? 'Bl.' : it.panel === 'breakout' ? 'Kass.' : '';
  for (const s of it.segs || []) {
    if (!s.conn) continue;
    const k = s.target || '–';
    const n = it.panel === 'generic' ? +s.n || 0 : 1;
    const key = k + '|' + (it.panel === 'block' ? s.conn : it.panel === 'generic' ? s.conn : '');
    m.set(key, (m.get(key) || 0) + n);
  }
  return [...m.entries()]
    .map(([k, n]) => {
      const [t, c] = k.split('|');
      return `${t} (${n}${unit ? ' ' + unit : '×'}${c ? ' ' + c : ''})`;
    })
    .join(', ');
}
