/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – view-overview.js
 * Overview tables and open points (todo list).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Colour for a load percentage. */
function loadColor(p) {
  if (p > 1) return '#f0525c';
  if (p > 0.85) return '#f5a524';
  const t = Math.max(0, Math.min(1, p / 0.85));
  const a = [60, 207, 142],
    b = [245, 197, 66];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t))})`;
}

/* ---------- Overview ---------- */
const STATE_TXT = {
  ok: ['Gegenstelle passt', 'var(--ok)', 'ok'],
  diff: ['Abweichung', 'var(--warn)', 'warn'],
  missing: ['Gegenstelle fehlt', 'var(--warn)', 'warn'],
  ext: ['extern', 'var(--text3)', 'link'],
  ack: ['Abweichung gewollt', 'var(--text3)', 'check'],
  dangling: ['Gestell unbekannt', 'var(--bad)', 'warn'],
};
/** Overview tables: racks, connections, checks, device list. */
function renderOverview() {
  const racks = curRoom() ? roomRacks(curRoom().id) : rackList();
  let E = 0,
    K = 0,
    U = 0,
    T = 0,
    F = 0;
  const ports = {};
  let maxW = 0;
  const rows = racks.map((r) => {
    const s = rackStats(r);
    E += s.e;
    K += s.k;
    U += s.used;
    T += r.height;
    maxW += r.maxW;
    F += s.fib;
    for (const [c, n] of Object.entries(s.ports)) ports[c] = (ports[c] || 0) + n;
    return { r, s, loc: rackLoc(r.id) };
  });
  const W = checks();
  const oi = S.issues.filter((i) => i.status === 'open').length;
  let h = `<div class="ov"><div class="cards">
    <div class="card"><div class="l">${ic('rack')}Gestelle</div><div class="v">${racks.length}</div><div class="sub">${viewAisles().filter((a) => !isFurn(a)).length} Gänge · ${viewAisles().filter(isFurn).length} Möbel${curRoom() ? ' · ' + esc(curRoom().name) : ' · alle Räume'}</div></div>
    <div class="card"><div class="l">${ic('fill')}Höheneinheiten</div><div class="v">${U}<small>/ ${T} HE</small></div><div class="sub">${T ? Math.round((U / T) * 100) : 0} % belegt · ${T - U} HE frei</div></div>
    <div class="card"><div class="l">${ic('bolt')}Elektro gesamt</div><div class="v">${fmtKW(E)}<small>kW</small></div><div class="sub">${maxW ? Math.round((E / maxW) * 100) : 0} % der Gestell-Grenzwerte</div></div>
    <div class="card"><div class="l">${ic('snow')}Klimalast gesamt</div><div class="v">${fmtKW(K)}<small>kW</small></div><div class="sub">Faktor ${S.settings.klimaFactor.toLocaleString(LOCALE())} wenn automatisch</div></div>
    <div class="card"><div class="l">${ic('patch')}SM-Fasern</div><div class="v">${F}</div><div class="sub">${ports['LC Duplex'] || 0}× LC-D · ${ports['RJ45'] || 0}× RJ45 · ${ports['MPO8'] || 0}× MPO8</div></div>
    <div class="card"><div class="l">${ic('warn')}Hinweise</div><div class="v" style="color:${W.length ? 'var(--warn)' : 'var(--ok)'}">${W.length}</div><div class="sub">${W.filter((w) => w.lvl === 'bad').length} kritisch${oi ? ` · ${oi} Import offen` : ''}</div></div>
  </div>`;
  const conns = Object.keys(ports);
  h += `<div class="sec-h"><h3>Gestelle</h3></div><table class="t"><thead><tr><th>Gestell</th><th>Gang / Reihe</th><th>Maße</th><th>Belegung</th><th>Elektro</th><th>Klima</th><th>Grenze</th>${conns.map((c) => `<th>${esc(c.replace(' Duplex', '-D'))}</th>`).join('')}<th>Fasern</th></tr></thead><tbody>`;
  for (const { r, s, loc } of rows) {
    const p = (s.e / r.maxW) * 100;
    h += `<tr class="click" data-rack="${r.id}"><td><b>${esc(r.name)}</b><br><span style="color:var(--text3)">${esc(r.func)}</span></td><td>${esc(loc?.aisle.name)}<br><span style="color:var(--text3)">${esc(loc?.row.name)}</span></td><td>${r.width}×${r.depth} cm · ${r.height} HE</td>
      <td><span class="mbar"><i style="width:${(s.used / r.height) * 100}%"></i></span>${s.used}/${r.height}</td>
      <td><span class="mbar"><i style="width:${Math.min(100, p)}%;background:${p > 100 ? 'var(--bad)' : p > 85 ? 'var(--warn)' : 'var(--accent)'}"></i></span>${fmtW(s.e)}${s.unknown ? ` <span class="chip warn">${s.unknown}×?</span>` : ''}</td>
      <td>${fmtW(s.k)}</td><td>${fmtW(r.maxW)}</td>${conns.map((c) => `<td>${s.ports[c] || ''}</td>`).join('')}<td>${s.fib || ''}</td></tr>`;
  }
  h += `</tbody><tfoot><tr><td>Summe</td><td></td><td></td><td>${U}/${T}</td><td>${fmtW(E)}</td><td>${fmtW(K)}</td><td>${fmtW(maxW)}</td>${conns.map((c) => `<td>${ports[c]}</td>`).join('')}<td>${F}</td></tr></tfoot></table>`;
  // Connections per target
  const CL = connections();
  const fr = UI.connRack;
  const shown = CL.filter(
    (c) =>
      !fr ||
      c.a === fr ||
      c.b === fr ||
      (fr.startsWith('x:') && !c.b && 'x:' + c.target.toLowerCase() === fr),
  );
  const extT = [...new Set(CL.filter((c) => !c.b).map((c) => c.target))].sort((a, b) =>
    a.localeCompare(b, 'de', { numeric: true }),
  );
  h += `<div class="sec-h"><h3>Verbindungen je Ziel</h3><span class="chip">${shown.length}</span>
    <select id="connFilter" style="background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:5px 8px;margin-left:auto"><option value="">Alle Gestelle & Ziele</option>
    <optgroup label="Gestelle">${racks.map((r) => `<option value="${r.id}" ${fr === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</optgroup>
    <optgroup label="Externe Ziele">${extT.map((t) => `<option value="x:${esc(t.toLowerCase())}" ${fr === 'x:' + t.toLowerCase() ? 'selected' : ''}>${esc(t)}</option>`).join('')}</optgroup></select></div>
    <table class="t"><thead><tr><th>Von</th><th>Nach</th><th>LC Duplex</th><th>RJ45</th><th>MPO8</th><th>SM-Fasern</th><th>Gegenstelle</th></tr></thead><tbody>`;
  shown.sort(
    (x, y) =>
      rackNo(S.racks[x.a]) - rackNo(S.racks[y.a]) ||
      String(x.target).localeCompare(y.target, 'de', { numeric: true }),
  );
  for (const c of shown) {
    const [t, col, icn] = STATE_TXT[c.state];
    h += `<tr class="click" data-conn="${esc(c.a + '|' + (c.b || '') + '|' + c.target)}" title="${c.state === 'ok' || c.state === 'ext' ? 'Ports in der Gestellansicht markieren' : 'Vergleichsansicht öffnen'}"><td><b>${esc(S.racks[c.a].name)}</b></td><td>${esc(c.target)}</td><td>${c.counts['LC Duplex'] || ''}</td><td>${c.counts['RJ45'] || ''}</td><td>${c.counts['MPO8'] || ''}</td><td>${c.fibers || ''}</td>
      <td style="color:${col}">${ic(icn, 'i', 'width:13px;height:13px;vertical-align:-2px')} ${t}${c.state === 'diff' ? ` <span style="color:var(--text3)">(Gegenseite: ${esc(countsTxt(c.rev.counts))})</span>` : ''}</td></tr>`;
  }
  if (!shown.length)
    h += `<tr><td colspan="7" style="color:var(--text3)">Keine Verbindungen – Ziele werden je Block, Kassette bzw. Segment im Patchfeld eingetragen.</td></tr>`;
  h += '</tbody></table>';
  // Validation
  h += `<div class="sec-h"><h3>Prüfung</h3><span class="chip">${W.length} Hinweise</span>${oi ? `<button class="btn" data-act="wizard" style="margin-left:auto">${ic('wand')}Import-Assistent (${oi} offen)</button>` : ''}</div><div class="warnlist">`;
  if (!W.length)
    h += `<div class="w">${ic('ok', 'i', 'color:var(--ok)')}<div>Keine Auffälligkeiten.</div></div>`;
  for (const w of W)
    h += `<div class="w ${w.lvl}" data-rack="${w.rack}" data-item="${w.item || ''}"><span class="ic">${ic('warn')}</span><div>${esc(w.t)}</div></div>`;
  h += '</div>';
  // Device list
  const all = [];
  for (const { r } of rows) for (const it of r.items) all.push({ r, it });
  all.sort((a, b) => rackNo(a.r) - rackNo(b.r) || b.it.u - a.it.u);
  h += `<div class="sec-h"><h3>Geräteliste</h3><span class="chip">${all.length} Einträge</span></div><table class="t"><thead><tr><th>Gestell</th><th>HE</th><th>Seite</th><th>Name</th><th>Typ / Patchfeld</th><th>Hersteller</th><th>Kategorie</th><th>Elektro</th><th>Klima</th><th>Quelle</th><th>Status</th></tr></thead><tbody>`;
  for (const { r, it } of all)
    h += `<tr class="click" data-item="${it.id}"><td>${esc(r.name)}</td><td>${it.u}${it.h > 1 ? '–' + (it.u + it.h - 1) : ''}</td><td>${it.side === 'F' ? 'V' : 'R'}${posShort(it.half)}</td><td><b>${esc(it.name)}</b></td><td>${esc(it.cat === 'patch' ? patchShort(it) : it.type)}</td><td>${vendorBadge(it.vendor)}</td><td>${esc(catLabel(it))}</td><td>${it.elec != null ? fmtW(it.elec) : ''}</td><td>${klimaOf(it) != null ? fmtW(klimaOf(it)) : ''}</td><td>${SRC[it.src] || ''}</td><td>${STATUS[it.status] || ''}${it.status === 'umzug' ? ' → ' + esc(it.moveTo) : ''}</td></tr>`;
  return h + '</tbody></table></div>';
}

/* ---------- Open points ---------- */
/** Context line for an open point. */
function todoCtx(t) {
  const r = S.racks[t.rack];
  const f = t.item ? findItem(t.item) : null;
  return [r ? r.name : 'Projekt', f ? f.item.name : ''].filter(Boolean).join(' · ');
}
/** Open points view. */
function renderTodos() {
  const f = UI.todoFilter,
    fr = UI.todoRack,
    q = (UI.todoQ || '').toLowerCase();
  const list = S.todos.filter(
    (t) =>
      (f === 'all' || (f === 'open' ? !t.done : t.done)) &&
      (!fr || t.rack === fr) &&
      (!q || (t.text + ' ' + todoCtx(t)).toLowerCase().includes(q)),
  );
  list.sort(
    (a, b) =>
      a.done - b.done || rackNo(S.racks[a.rack] || { name: '' }) - rackNo(S.racks[b.rack] || { name: '' }),
  );
  const open = S.todos.filter((t) => !t.done).length;
  let h = `<div class="tv"><div class="sec-h" style="margin-top:0"><h3 style="font-size:18px">Offene Punkte</h3><span class="chip">${open} offen · ${S.todos.length - open} erledigt</span></div>
    <div class="row2"><div class="seg" id="todoSeg"><button data-tf="open" class="${f === 'open' ? 'on' : ''}">Offen</button><button data-tf="done" class="${f === 'done' ? 'on' : ''}">Erledigt</button><button data-tf="all" class="${f === 'all' ? 'on' : ''}">Alle</button></div>
    <select id="todoRack"><option value="">Alle Gestelle</option>${rackList()
      .map((r) => `<option value="${r.id}" ${fr === r.id ? 'selected' : ''}>${esc(r.name)}</option>`)
      .join('')}</select>
    <input class="f" id="todoQ" placeholder="Filtern…" value="${esc(UI.todoQ || '')}" style="width:220px">
    <span class="grow"></span><input class="f" id="todoNewMain" placeholder="Neuer Punkt${fr ? ' für ' + esc(S.racks[fr]?.name) : ''} …" style="width:300px"><button class="btn primary" data-act="todoAddMain">${ic('plus')}Hinzufügen</button></div>
    <div class="tlist">`;
  for (const t of list)
    h += `<div class="titem ${t.done ? 'done' : ''}" data-todo="${t.id}"><input type="checkbox" data-tf2="done" ${t.done ? 'checked' : ''}><input type="text" data-tf2="text" value="${esc(t.text)}"><span class="ctx2" data-goto="${t.id}" title="Im Gestell zeigen">${ic('rack', 'i', 'width:12px;height:12px;vertical-align:-2px')} ${esc(todoCtx(t))}</span><span class="chip">${t.src === 'import' ? 'Import' : 'manuell'}</span><button class="minibtn" data-tf2="del" title="Löschen">${ic('trash', 'i', 'width:14px;height:14px')}</button></div>`;
  if (!list.length) h += `<div class="empty">Keine Punkte in dieser Auswahl.</div>`;
  return h + '</div></div>';
}
/** Creates an open point. */
function addTodo(text, rack, item, src = 'user') {
  if (!text || !text.trim()) return null;
  const t = {
    id: uid(),
    text: text.trim(),
    rack: rack || '',
    item: item || '',
    done: false,
    src,
    created: Date.now(),
  };
  S.todos.push(t);
  return t;
}
/** Open points block in the inspector. */
function todoBlock(rackId, itemId) {
  const list = S.todos.filter((t) => t.rack === rackId && (itemId ? t.item === itemId : !t.item));
  return `<h4>Offene Punkte</h4>${list.map((t) => `<div class="todo ${t.done ? 'done' : ''}" data-todo="${t.id}"><input type="checkbox" data-tf2="done" ${t.done ? 'checked' : ''}><input type="text" data-tf2="text" value="${esc(t.text)}"><button class="minibtn" data-tf2="del">${ic('x', 'i', 'width:13px;height:13px')}</button></div>`).join('')}
    <div class="inline" style="margin-top:6px"><input id="todoNew" placeholder="Neuen Punkt notieren…" style="flex:1;background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:6px 8px;outline:none"><button class="btn icon" data-act="todoAdd" data-rack="${rackId}" data-itemid="${itemId || ''}">${ic('plus')}</button></div>`;
}
/** Handles clicks inside an open points block. */
function todoEvent(e) {
  const row = e.target.closest('[data-todo]');
  if (!row) return false;
  const t = S.todos.find((x) => x.id === row.dataset.todo);
  if (!t) return false;
  const k = e.target.dataset.tf2;
  if (k === 'done' && e.type === 'change') {
    commit();
    t.done = e.target.checked;
    row.classList.toggle('done', t.done);
    renderHeader();
    renderFooter();
    if (UI.view === 'racks' || UI.view === 'todos') renderMain();
    persist();
    return true;
  }
  if (k === 'text' && e.type === 'change') {
    commit();
    t.text = e.target.value;
    persist();
    return true;
  }
  if (k === 'del' && e.type === 'click') {
    commit();
    S.todos = S.todos.filter((x) => x !== t);
    renderAll();
    return true;
  }
  return false;
}
