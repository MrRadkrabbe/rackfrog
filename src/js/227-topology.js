/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – topology.js
 * Everything built on the planned patch cables: cable checks (shown with the other checks), the cable overlay
 * in the rack view, the topology view (switches in the middle, end devices outside, grouped by rack) and the
 * material list (cables by type and length, transceivers by type).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */

/* ---------- checks ---------- */
/** Findings of the cabling: double-used ports, bad connections, open ends, breakout optics, missing lengths. */
function cableChecks() {
  const W = [],
    seen = new Set();
  const push = (lvl, c, e, t) => {
    if (seen.has(t)) return;
    seen.add(t);
    const f = findItem(e.item);
    W.push({ lvl, kind: 'cable', rack: f?.rack.id, item: e.item, cable: c.id, t });
  };
  const cs = cablesOf();
  if (!cs.length) return W;
  const used = new Map();
  for (const c of cs)
    for (const e of [c.a, c.b]) {
      const k = endKey(e);
      if (!used.has(k)) used.set(k, []);
      used.get(k).push(c);
    }
  for (const [k, list] of used)
    if (list.length > 1) {
      const [item, ...rest] = k.split('|');
      const e = { item, port: rest.join('|') };
      const i = endInfo(e) || {};
      push(
        'bad',
        list[0],
        e,
        `Port doppelt belegt: ${i.dev} ${i.name} (${list.map((c) => c.no).join(', ')})`,
      );
    }
  for (const c of cs) {
    const k = checkCable(c.a, c.b, c);
    for (const t of k.errs) if (!/schon belegt/.test(t)) push('bad', c, c.a, `${c.no}: ${t}`);
    for (const t of k.warns) push('warn', c, c.a, `${c.no}: ${t}`);
    if (!(+c.len > 0)) push('warn', c, c.a, `${c.no}: Kabel ohne Länge`);
    for (const e of [c.a, c.b]) {
      const f = findItem(e.item);
      if (!f || f.item.cat === 'patch') continue;
      const paths = tracePaths(e);
      // notes along longer paths (a direct cable is already checked above)
      for (const p of paths)
        if (p.filter((x) => x.t === 'cable').length > 1)
          for (const n of pathNotes(p)) if (n.bad) push('warn', c, e, n.txt);
      // open ends: a single path that stops in a patch panel; breakout lanes only if none goes anywhere
      const open = paths.filter((p) => p.at(-1).t === 'end' && p.some((s) => s.t === 'port' && s.panel));
      const lanes = paths.length > 1;
      if (open.length && (!lanes || open.length === paths.length)) {
        const i = endInfo(e) || {};
        const last = open[0].filter((s) => s.t === 'port').at(-1);
        push('warn', c, e, `Offenes Ende: ${i.dev} ${i.name} endet an ${last.dev} ${last.name}`);
      }
    }
  }
  return W;
}

/* ---------- overlay in the rack view ---------- */
/** Position of a cable end inside a bay (pixels of the bay), or null when the port is not visible there. */
function ovAnchor(bay, e) {
  const dev = bay.querySelector(`.dev[data-item="${e.item}"]:not(.ghost)`);
  const f = findItem(e.item);
  if (!dev || !f) return null;
  const it = f.item;
  let el = null,
    frac = null;
  if (it.cat === 'patch') {
    const p = String(e.port).split(':');
    const seg = dev.querySelector(`[data-seg="${p[0]}"]`);
    if (!seg) return null;
    const is = seg.querySelectorAll('i');
    if (it.panel === 'breakout') {
      const rear = seg.classList.contains('rear');
      if (p[2] === 'mpo') el = rear ? is[+p[1]] : null;
      else el = rear ? null : is[+p[1] * 4 + +p[2]];
      if (!el) return null;
    } else el = is[+p[1]] || seg;
  } else {
    const base = String(e.port).split('.').slice(0, 2).join('.');
    el = dev.querySelector(`[data-port="${base}"]`);
    if (!el) {
      const ps = devPorts(it);
      const i = ps.findIndex((x) => x.key === base);
      frac = 0.3 + (0.65 * (Math.max(0, i) + 0.5)) / Math.max(1, ps.length);
    }
  }
  const br = bay.getBoundingClientRect(),
    s = br.width / (bay.offsetWidth || 1) || 1;
  const r = (el || dev).getBoundingClientRect();
  return {
    x: (frac != null ? r.left + r.width * frac : r.left + r.width / 2) / s - br.left / s,
    y: (r.top + r.height / 2 - br.top) / s,
  };
}
/** Draws the patch cables of each rack over its elevation (cables whose two ends are visible in the bay). */
function drawCableOverlay() {
  for (const bay of $$('#main .bay[data-bay]')) {
    const r = S.racks[bay.dataset.bay];
    if (!r) continue;
    let h = '';
    for (const c of rackCables(r)) {
      const a = ovAnchor(bay, c.a),
        b = ovAnchor(bay, c.b);
      if (!a || !b) continue;
      const drop = 10 + Math.abs(b.x - a.x) * 0.12 + Math.abs(b.y - a.y) * 0.06;
      const y = Math.max(a.y, b.y) + drop;
      const d = `M${a.x} ${a.y} C${a.x} ${y} ${b.x} ${y} ${b.x} ${b.y}`;
      const col = cableColor(c);
      h += `<g class="covw" data-covc="${c.id}"><title>${esc(c.no)} · ${esc(endInfo(c.a)?.dev)} ${esc(endInfo(c.a)?.name)} → ${esc(endInfo(c.b)?.dev)} ${esc(endInfo(c.b)?.name)}${c.len ? ' · ' + String(c.len).replace('.', ',') + ' m' : ''}</title><path d="${d}" stroke="#000" stroke-opacity=".5" stroke-width="3.6" fill="none"/><path d="${d}" stroke="${col}" stroke-width="2" fill="none" ${c.st === 'plan' ? 'stroke-dasharray="5 3"' : ''}/><path class="hit" d="${d}" stroke="transparent" stroke-width="9" fill="none"/><circle cx="${a.x}" cy="${a.y}" r="2.4" fill="${col}"/><circle cx="${b.x}" cy="${b.y}" r="2.4" fill="${col}"/></g>`;
    }
    if (!h) continue;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'cov');
    svg.setAttribute('width', bay.offsetWidth);
    svg.setAttribute('height', bay.offsetHeight);
    svg.innerHTML = h;
    bay.appendChild(svg);
  }
}

/* ---------- topology ---------- */
const isSwitchDev = (it) => it.devtype === 'switch' || it.devtype === 'router';
/** Graph of the devices connected by cables (through patch panels and cassettes). kind filters by port kind. */
function topoGraph(kind) {
  const nodes = new Map(),
    edges = new Map(),
    links = new Set();
  const node = (id) => {
    if (!nodes.has(id)) {
      const f = findItem(id);
      nodes.set(id, { id, it: f.item, rack: f.rack, sw: isSwitchDev(f.item), n: 0 });
    }
    return nodes.get(id);
  };
  for (const c of cablesOf())
    for (const e of [c.a, c.b]) {
      const f = findItem(e.item);
      if (!f || f.item.cat === 'patch') continue;
      for (const p of tracePaths(e)) {
        const devs = p.filter((s) => s.t === 'port' && !s.panel);
        if (devs.length < 2) continue;
        const A = devs[0],
          B = devs.at(-1);
        if (A.item === B.item) continue;
        const ka = A.item + '|' + A.name,
          kb = B.item + '|' + B.name;
        const lk = [ka, kb].sort().join('#');
        if (links.has(lk)) continue;
        links.add(lk);
        const ia = endInfo(A) || {},
          ib = endInfo(B) || {};
        if (kind && ia.kind !== kind && ib.kind !== kind) continue;
        const [x, y] = A.item < B.item ? [A, B] : [B, A];
        const ek = x.item + '#' + y.item;
        if (!edges.has(ek)) edges.set(ek, { a: x.item, b: y.item, links: [] });
        const ix = x === A ? ia : ib,
          iy = x === A ? ib : ia;
        const t = TX_TYPES[ix.tx] || TX_TYPES[iy.tx];
        edges.get(ek).links.push({
          pa: x.name,
          pb: y.name,
          kind: ix.kind || iy.kind || '',
          speed: (x.lane != null || y.lane != null) && t?.bo ? t.bo.speed : t?.speed || null,
          cables: p.filter((s) => s.t === 'cable').map((s) => s.no),
          bad: pathNotes(p).some((n) => n.bad),
        });
        node(A.item).n++;
        node(B.item).n++;
      }
    }
  return { nodes, edges };
}
/** Layout: switches in the middle, end devices in rack groups left and right. */
function topoLayout(g) {
  const NW = 200,
    NH = 34,
    GAP = 8,
    GH = 26,
    COLX = [40, 420, 800],
    W = 1040;
  const byRack = (list) => {
    const m = new Map();
    for (const n of list.sort((a, b) => rackNo(a.rack) - rackNo(b.rack) || b.it.u - a.it.u)) {
      if (!m.has(n.rack.id)) m.set(n.rack.id, []);
      m.get(n.rack.id).push(n);
    }
    return [...m.values()];
  };
  const all = [...g.nodes.values()];
  const sws = byRack(all.filter((n) => n.sw)),
    eps = byRack(all.filter((n) => !n.sw));
  const groups = [];
  const place = (grps, col) => {
    let y = 0;
    for (const list of grps) {
      groups.push({ col, x: COLX[col], y, h: GH + list.length * (NH + GAP) + 4, rack: list[0].rack });
      y += GH;
      for (const n of list) {
        Object.assign(n, { x: COLX[col], y, col });
        y += NH + GAP;
      }
      y += 18;
    }
    return y;
  };
  // end-device groups: balance left and right; without switches all go left and right too
  const L = [],
    R = [];
  let hl = 0,
    hr = 0;
  for (const list of eps) {
    const h = GH + list.length * (NH + GAP) + 18;
    if (hl <= hr) {
      L.push(list);
      hl += h;
    } else {
      R.push(list);
      hr += h;
    }
  }
  const H = Math.max(place(L, 0), place(R, 2), place(sws, 1), 60);
  // centre the columns vertically
  for (const col of [0, 1, 2]) {
    const ns = all.filter((n) => n.col === col),
      gs = groups.filter((x) => x.col === col);
    const ch = Math.max(0, ...gs.map((x) => x.y + x.h));
    const off = (H - ch) / 2;
    ns.forEach((n) => (n.y += off));
    gs.forEach((x) => (x.y += off));
  }
  return { W, H: H + 20, NW, NH, groups };
}
/** Colour of a link: port kind, else by speed. */
function linkColor(l) {
  const k = portKinds().find((x) => x.id === l.kind);
  if (k) return k.color;
  return l.speed >= 100 ? '#3fbf7f' : l.speed >= 25 ? '#f2c94c' : l.speed >= 10 ? '#5aa9ff' : '#9aa0a6';
}
/** SVG of the topology. */
function topoSvg(g, L) {
  const sel = UI.topoSel && g.nodes.has(UI.topoSel) ? UI.topoSel : null;
  let wires = '',
    boxes = '';
  for (const x of L.groups)
    boxes += `<g class="tp-grp"><rect x="${x.x - 10}" y="${x.y - 4}" width="${L.NW + 20}" height="${x.h}" rx="12"/><text x="${x.x}" y="${x.y + 13}">${esc(x.rack.name)}</text></g>`;
  const side = (n, toward) => (toward > n.x + L.NW / 2 ? n.x + L.NW : n.x);
  let arc = 0;
  for (const e of g.edges.values()) {
    const a = g.nodes.get(e.a),
      b = g.nodes.get(e.b);
    const ay = a.y + L.NH / 2,
      by = b.y + L.NH / 2;
    let d;
    if (a.col === b.col) {
      // same column: an arc out to the side (switches to the right, end devices to the outside)
      const right = a.col !== 0;
      const xs = right ? a.x + L.NW : a.x;
      const out = (right ? 1 : -1) * (34 + (arc++ % 4) * 12);
      d = `M${xs} ${ay} C${xs + out} ${ay} ${xs + out} ${by} ${xs} ${by}`;
    } else {
      const ax = side(a, b.x + L.NW / 2),
        bx = side(b, a.x + L.NW / 2);
      const m = (bx - ax) / 2;
      d = `M${ax} ${ay} C${ax + m} ${ay} ${bx - m} ${by} ${bx} ${by}`;
    }
    const l0 = e.links[0],
      n = e.links.length,
      bad = e.links.some((l) => l.bad);
    const kinds = new Set(e.links.map((l) => l.kind));
    const col = kinds.size === 1 ? linkColor(l0) : '#c9ccd1';
    const on = sel && (e.a === sel || e.b === sel),
      dim = sel && !on;
    const tip = e.links
      .map(
        (l) =>
          `${a.it.name} ${l.pa} ↔ ${b.it.name} ${l.pb}${l.speed ? ` · ${l.speed}G` : ''}${l.cables.length ? ' · ' + l.cables.join(', ') : ''}`,
      )
      .join('&#10;');
    wires += `<g class="tp-w${on ? ' on' : ''}${dim ? ' dim' : ''}"><title>${esc(tip)}</title><path d="${d}" stroke="${col}" stroke-width="${Math.min(7, 1.6 + Math.log2(n) * 1.4)}" fill="none" ${bad ? 'stroke-dasharray="6 4"' : ''}/><path d="${d}" stroke="transparent" stroke-width="12" fill="none"/></g>`;
    if (n > 1) {
      const mx = a.col === b.col ? (a.col !== 0 ? a.x + L.NW + 30 : a.x - 30) : (a.x + b.x + L.NW) / 2,
        my = (ay + by) / 2;
      wires += `<g class="tp-cnt${dim ? ' dim' : ''}"><rect x="${mx - 14}" y="${my - 9}" width="28" height="18" rx="9" fill="${col}"/><text x="${mx}" y="${my + 4}">${n}×</text></g>`;
    }
  }
  for (const n of g.nodes.values()) {
    const c = itemColor(n.it);
    const on = sel === n.id,
      dim =
        sel &&
        !on &&
        ![...g.edges.values()].some((e) => (e.a === sel && e.b === n.id) || (e.b === sel && e.a === n.id));
    boxes += `<g class="tp-n${n.sw ? ' sw' : ''}${on ? ' on' : ''}${dim ? ' dim' : ''}" data-topo="${n.id}"><rect x="${n.x}" y="${n.y}" width="${L.NW}" height="${L.NH}" rx="8" style="--c:${c}"/><rect x="${n.x}" y="${n.y}" width="4" height="${L.NH}" rx="2" fill="${c}"/><text class="nm" x="${n.x + 12}" y="${n.y + 15}">${esc(n.it.name.length > 26 ? n.it.name.slice(0, 25) + '…' : n.it.name)}</text><text class="sb" x="${n.x + 12}" y="${n.y + 27}">HE ${n.it.u} · Links: ${n.n}</text></g>`;
  }
  return `<svg class="tp-svg" viewBox="-60 -10 ${L.W + 120} ${L.H + 20}" style="width:100%;min-width:${L.W + 120}px;max-width:${(L.W + 120) * 1.4}px;height:auto">${wires}${boxes}</svg>`;
}
/** The topology view. */
function renderTopo() {
  const kinds = portKinds();
  const kind = UI.topoKind || '';
  const g = topoGraph(kind);
  const n = g.nodes.size;
  const nl = [...g.edges.values()].reduce((a, e) => a + e.links.length, 0);
  let h = `<div class="toolbar">
    <div class="seg"><button data-tk="" class="${kind ? '' : 'on'}">Alle</button>${kinds.map((k) => `<button data-tk="${k.id}" class="${kind === k.id ? 'on' : ''}"><i class="tp-dot" style="background:${k.color}"></i>${esc(k.name)}</button>`).join('')}</div>
    <span class="wctx">${n} Geräte · ${nl} Verbindungen · ${cablesOf().length} Kabel</span>
    <span class="grow"></span>
    <button class="btn ghost" data-tact="material">${ic('list')}Materialliste</button>
  </div>`;
  if (!n) {
    h += `<div class="tp-empty">${ic('link', 'i', 'width:28px;height:28px')}<div><b>Noch keine Verbindungen</b></div><div class="wctx">Patche in einem Gestell Kabel von Port zu Port (Kettensymbol im Gestellkopf). Hier erscheinen dann alle verbundenen Geräte – auch über Patchfelder und Kassetten hinweg.</div></div>`;
    return h;
  }
  const L = topoLayout(g);
  h += `<div class="tp-wrap"><div class="tp-canvas">${topoSvg(g, L)}</div>${topoSide(g)}</div>`;
  return h;
}
/** Side panel of the topology: legend or the selected device with its links. */
function topoSide(g) {
  const sel = UI.topoSel && g.nodes.get(UI.topoSel);
  if (!sel)
    return `<div class="tp-side"><div class="pe-h">Topologie</div><div class="wctx">Switches und Router stehen in der Mitte, Endgeräte außen – gruppiert nach Gestell. Verbindungen laufen auch über Patchfelder, feste Verkabelung und Kassetten. Gestrichelt = Hinweis am Signalpfad.</div>
      <div class="pe-h" style="margin-top:14px">Farben</div>${portKinds()
        .map((k) => `<div class="tp-leg"><i style="background:${k.color}"></i>${esc(k.name)}</div>`)
        .join(
          '',
        )}<div class="tp-leg"><i style="background:#3fbf7f"></i>ohne Funktion · ≥ 100G</div><div class="tp-leg"><i style="background:#f2c94c"></i>ohne Funktion · 25–40G</div><div class="tp-leg"><i style="background:#5aa9ff"></i>ohne Funktion · 10G</div>
      <div class="wctx" style="margin-top:12px">Klick auf ein Gerät zeigt seine Verbindungen.</div></div>`;
  const rows = [];
  for (const e of g.edges.values()) {
    if (e.a !== sel.id && e.b !== sel.id) continue;
    const me = e.a === sel.id;
    const o = g.nodes.get(me ? e.b : e.a);
    for (const l of e.links)
      rows.push(
        `<div class="tp-link${l.bad ? ' bad' : ''}"><i style="background:${linkColor(l)}"></i><b>${esc(me ? l.pa : l.pb)}</b><span>→ ${esc(o.it.name)} ${esc(me ? l.pb : l.pa)}</span><em>${l.speed ? l.speed + 'G · ' : ''}${esc(l.cables.join(', '))}</em></div>`,
      );
  }
  return `<div class="tp-side"><div class="pe-h">${esc(sel.it.name)}</div><div class="wctx">${esc(sel.rack.name)} · HE ${sel.it.u}${sel.it.type ? ' · ' + esc(sel.it.type) : ''}</div>
    <div class="nicbtns" style="margin:10px 0"><button class="btn ghost" data-tact="show">${ic('rack')}Im Gestell zeigen</button><button class="btn ghost" data-tact="paths">${ic('link')}Signalpfade</button><button class="btn ghost" data-tact="patch">${ic('cable')}Patchen</button></div>
    <div class="tp-links">${rows.join('')}</div>
    <div class="nicbtns" style="margin-top:10px"><button class="btn ghost" data-tact="desel">Auswahl aufheben</button></div></div>`;
}
/** Clicks in the topology view and on the cable overlay. Returns true if handled. */
function topoClick(e) {
  const t = e.target;
  const cw = t.closest('[data-covc]');
  if (cw) {
    const c = cablesOf().find((x) => x.id === cw.dataset.covc);
    const f = c && findItem(c.a.item);
    if (f) {
      openCablingView(f.rack.id);
      PCV.sel = c.id;
      renderCV();
    }
    return true;
  }
  if (UI.view !== 'topo') return false;
  const tk = t.closest('[data-tk]');
  if (tk) {
    UI.topoKind = tk.dataset.tk;
    renderMain();
    persist();
    return true;
  }
  const n = t.closest('[data-topo]');
  if (n) {
    UI.topoSel = UI.topoSel === n.dataset.topo ? null : n.dataset.topo;
    UI.sel = { t: 'item', id: n.dataset.topo };
    renderMain();
    renderInspector();
    return true;
  }
  const a = t.closest('[data-tact]');
  if (a) {
    const id = UI.topoSel,
      f = id && findItem(id);
    const act = a.dataset.tact;
    if (act === 'material') openMaterial();
    else if (act === 'desel') {
      UI.topoSel = null;
      renderMain();
    } else if (f && act === 'paths') openDevicePaths(id);
    else if (f && act === 'patch') openCablingView(f.rack.id);
    else if (f && act === 'show') {
      UI.view = 'racks';
      UI.sel = { t: 'item', id };
      renderAll();
      scrollToSel();
    }
    return true;
  }
  return false;
}

/* ---------- material ---------- */
/** Material of the whole project: cables by type and length, transceivers by type. */
function materialList() {
  const cab = new Map(),
    tx = new Map();
  for (const c of cablesOf()) {
    const k = c.type + '|' + (+c.len > 0 ? +c.len : '');
    cab.set(k, (cab.get(k) || 0) + 1);
  }
  for (const r of Object.values(S.racks))
    for (const it of r.items) {
      if (it.cat === 'patch' || !it.ports) continue;
      for (const p of devPorts(it)) if (p.tx) tx.set(p.tx, (tx.get(p.tx) || 0) + 1);
    }
  const cables = [...cab]
    .map(([k, n]) => {
      const [type, len] = k.split('|');
      return { type, label: CABLE_TYPES[type]?.l || type, len: len ? +len : null, n };
    })
    .sort((a, b) => a.label.localeCompare(b.label) || (a.len ?? 1e9) - (b.len ?? 1e9));
  const txs = [...tx]
    .map(([t, n]) => ({ tx: t, n, conn: TX_TYPES[t]?.conn || '', speed: TX_TYPES[t]?.speed || null }))
    .sort((a, b) => (b.speed || 0) - (a.speed || 0) || a.tx.localeCompare(b.tx));
  return { cables, txs };
}
/** Dialog with the material list. */
function openMaterial() {
  const m = materialList();
  const nC = m.cables.reduce((a, x) => a + x.n, 0),
    nT = m.txs.reduce((a, x) => a + x.n, 0);
  const lenTxt = (l) =>
    l == null ? '<span style="color:var(--warn)">ohne Länge</span>' : String(l).replace('.', ',') + ' m';
  modal(
    `${ic('list', 'i', 'vertical-align:-3px')} Materialliste`,
    `<div class="mat">
      <div class="pe-h">Patchkabel <span class="wctx">${nC} Stück</span></div>
      ${m.cables.length ? `<table class="t"><thead><tr><th>Typ</th><th>Länge</th><th style="text-align:right">Anzahl</th></tr></thead><tbody>${m.cables.map((x) => `<tr><td><i class="tp-dot" style="background:${CABLE_TYPES[x.type]?.color || '#999'}"></i>${esc(x.label)}</td><td>${lenTxt(x.len)}</td><td style="text-align:right"><b>${x.n}</b></td></tr>`).join('')}</tbody></table>` : '<div class="wctx">Noch keine Kabel geplant.</div>'}
      <div class="pe-h" style="margin-top:16px">Transceiver <span class="wctx">${nT} Stück</span></div>
      ${m.txs.length ? `<table class="t"><thead><tr><th>Typ</th><th>Stecker</th><th>Geschwindigkeit</th><th style="text-align:right">Anzahl</th></tr></thead><tbody>${m.txs.map((x) => `<tr><td>${esc(x.tx)}</td><td>${esc(x.conn)}</td><td>${x.speed ? x.speed + 'G' : ''}</td><td style="text-align:right"><b>${x.n}</b></td></tr>`).join('')}</tbody></table>` : '<div class="wctx">Noch keine Transceiver gesteckt.</div>'}
      <div class="wctx" style="margin-top:12px">Ganzes Projekt. Auch als Blatt „Material“ im Excel-Export.</div></div>`,
    [{ label: 'Schließen', primary: true }],
  );
}
