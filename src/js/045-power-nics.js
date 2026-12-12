/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – power-nics.js
 * Power circuits of a rack and power supplies of a device (load per circuit, normal and on failure),
 * plus the network interfaces of a device (port kinds, form factors, drawings).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */

/* ---------- Power circuits ---------- */
/** Colours of circuits in order (A blue, B coral, then further ones). */
const CIRC_COLORS = ['#3b8eea', '#e8743b', '#3fbf7f', '#b07cf0', '#e5c33b', '#e0607e', '#4fc4cf', '#9aa0a6'];
/**
 * Circuits of a rack: [{ id, name, maxW, src }]. A rack without own circuits has one virtual circuit "A"
 * with the rack's limit, so existing projects keep working unchanged.
 */
function circuitsOf(r) {
  // mounting places use the circuits of their piece of furniture (e.g. the desk's distribution A/B)
  const a = r && r.form ? rackAisle(r) : null;
  if (isFurn(a)) return furnCircuits(a);
  if (r.circuits && r.circuits.length) return r.circuits;
  return [{ id: 'A', name: 'A', maxW: r.maxW, src: '' }];
}
/** Circuits of a piece of furniture (one virtual circuit "A" until circuits are added). */
function furnCircuits(a) {
  if (a.circuits && a.circuits.length) return a.circuits;
  return [{ id: 'A', name: 'A', maxW: S.settings.defaultMaxW || 3000, src: '' }];
}
/** Load per circuit over all mounting places of a piece of furniture. */
function furnCircuitStats(a, phase) {
  const places = a.rows[0].rackIds.map((id) => S.racks[id]).filter(Boolean);
  return circuitStatsFor(furnCircuits(a), places, phase);
}
/** True if the rack has more than one circuit (only then circuits are shown separately). */
const multiCirc = (r) => circuitsOf(r).length > 1;
/** Colour of a circuit by its position in the rack. */
function circColor(r, id) {
  const i = circuitsOf(r).findIndex((c) => c.id === id);
  return CIRC_COLORS[(i < 0 ? 0 : i) % CIRC_COLORS.length];
}
/** Turns the virtual default circuit into a real one (before the user adds or edits circuits). */
function materializeCircuits(r) {
  const a = r && r.form ? rackAisle(r) : null;
  const o = isFurn(a) ? a : r;
  if (!o.circuits || !o.circuits.length)
    o.circuits = [{ id: 'A', name: 'A', maxW: isFurn(a) ? S.settings.defaultMaxW || 3000 : r.maxW, src: '' }];
  return o.circuits;
}
/**
 * Power supplies of a device in a rack: [{ c: circuitId }]. Default is one supply on the first circuit.
 * Supplies that point to a circuit the rack does not have (device moved) use the circuit at the same position.
 */
function psusOf(it, r) {
  const cs = circuitsOf(r);
  const list = it.psus && it.psus.length ? it.psus : [{ c: cs[0].id }];
  return list.map((p, i) => (cs.some((c) => c.id === p.c) ? p : { ...p, c: cs[i % cs.length].id }));
}
/**
 * Load per circuit of a rack. normal = the device load shared evenly between its supplies;
 * worst = the highest load of the circuit when any one other circuit fails (the remaining supplies of a
 * device then carry its full load). Devices without a power value count as 0.
 */
function circuitStats(r, phase) {
  const a = r && r.form ? rackAisle(r) : null;
  if (isFurn(a)) return furnCircuitStats(a, phase);
  return circuitStatsFor(circuitsOf(r), [r], phase);
}
/** Load per circuit for a set of racks sharing the circuits cs. */
function circuitStatsFor(cs, racks, phase) {
  const res = cs.map((c) => ({ c, normal: 0, worst: 0, n: 0 }));
  const idx = Object.fromEntries(cs.map((c, i) => [c.id, i]));
  const items = racks.flatMap((rr) =>
    viewItems(rr, phase)
      .map((v) => ({ it: v.it, r: rr }))
      .filter((x) => x.it.elec != null && x.it.elec > 0),
  );
  for (const { it, r } of items) {
    const ps = psusOf(it, r);
    for (const p of ps) {
      res[idx[p.c]].normal += it.elec / ps.length;
      res[idx[p.c]].n++;
    }
  }
  for (let y = 0; y < cs.length; y++) {
    let worst = res[y].normal;
    for (let x = 0; x < cs.length; x++) {
      if (x === y) continue;
      let load = 0;
      for (const { it, r } of items) {
        const ps = psusOf(it, r);
        const alive = ps.filter((p) => idx[p.c] !== x);
        if (!alive.length) continue; // device is off when its only circuit fails
        load += (it.elec * alive.filter((p) => idx[p.c] === y).length) / alive.length;
      }
      worst = Math.max(worst, load);
    }
    res[y].worst = worst;
  }
  return res;
}
/** Number of power supplies a template defines (default 1). */
const tplPsuN = (t) => Math.max(1, Math.min(8, Math.round(+t?.psuN || 1)));
/**
 * New device from a template for rack r: remembers the template and spreads the template's supplies
 * round robin over the circuits of the rack or furniture (PSU 1 → A, PSU 2 → B, PSU 3 → A …).
 */
function itemFromTpl(t, r, extra = {}) {
  const it = normItem({ ...clone(t), id: uid(), ...extra });
  delete it.psuN;
  it.tplId = t.id;
  const n = tplPsuN(t);
  if (n > 1 && r) {
    const cs = circuitsOf(r);
    it.psus = Array.from({ length: n }, (_, i) => ({ c: cs[i % cs.length].id }));
  }
  return it;
}
/**
 * Template a device was made from: by its remembered template id, for older devices by vendor and
 * model (both set) or else by name – only if exactly one template matches.
 */
function tplOfItem(it) {
  if (it.tplId) return TPL.find((t) => t.id === it.tplId) || null;
  const pool = TPL.filter((t) => !t.card && t.cat === it.cat);
  let m = [];
  if (it.vendor && it.type) m = pool.filter((t) => t.vendor === it.vendor && t.type === it.type);
  else m = pool.filter((t) => t.name === it.name);
  return m.length === 1 ? m[0] : null;
}
/** Short text of the circuits of a device: "A+B". */
function psuText(it, r) {
  return psusOf(it, r)
    .map((p) => circuitsOf(r).find((c) => c.id === p.c)?.name || '?')
    .join('+');
}

/* ---------- Network interfaces ---------- */
/** Form factors of network ports with their drawing size (mm-like units) and a short label. */
const PORT_FORMS = {
  RJ45: { w: 11.5, h: 9, l: 'RJ45' },
  SFP: { w: 13.5, h: 7, l: 'SFP' },
  'SFP+': { w: 13.5, h: 7, l: 'SFP+' },
  SFP28: { w: 13.5, h: 7, l: 'SFP28' },
  'QSFP+': { w: 18.5, h: 8.5, l: 'QSFP+' },
  QSFP28: { w: 18.5, h: 8.5, l: 'QSFP28' },
  'QSFP-DD': { w: 18.5, h: 10, l: 'QSFP-DD' },
};
/** Built-in port kinds (functions) with their colour. Own kinds live in LIB.portKinds. */
const PORT_KINDS_DEF = [
  { id: 'moipA', name: 'MoIP Amber', color: '#e5484d' },
  { id: 'moipB', name: 'MoIP Blue', color: '#3b82f6' },
  { id: 'mgmt', name: 'Management', color: '#9aa0a6' },
  { id: 'kvm', name: 'KVM', color: '#a78bfa' },
];
/** All port kinds: built-in first, then the own ones. */
const portKinds = () => [...PORT_KINDS_DEF, ...((typeof LIB !== 'undefined' && LIB.portKinds) || [])];
/** Port kind by id (unknown kinds are shown grey with their id). */
const portKind = (id) =>
  portKinds().find((k) => k.id === id) || { id, name: id || 'Ohne Funktion', color: '#7d828c' };
/** Interfaces of a device: [{ n, form, kind }]. */
const nicsOf = (it) => (Array.isArray(it.nics) ? it.nics.filter((x) => x && +x.n > 0) : []);
/** Interfaces grouped by kind (order of first appearance), each with its ports in order. */
function nicGroups(it) {
  const groups = [];
  for (const x of nicsOf(it)) {
    let g = groups.find((y) => y.kind === x.kind);
    if (!g) groups.push((g = { kind: x.kind, ports: [] }));
    for (let i = 0; i < Math.min(+x.n, 128); i++) g.ports.push(PORT_FORMS[x.form] ? x.form : 'RJ45');
  }
  return groups;
}
/** Text of the interfaces for Excel and tooltips: "2× SFP28 MoIP Amber, 1× RJ45 Management". */
function nicText(it) {
  return nicsOf(it)
    .map((x) => `${x.n}× ${x.form} ${portKind(x.kind).name}`)
    .join(', ');
}
/** Compact port strip for a device in the rack view: coloured port symbols grouped by kind; long groups show a count. */
function nicStrip(it) {
  const gs = nicGroups(it);
  if (!gs.length) return '';
  const sym = (f, col) =>
    `<i class="nic ${f.startsWith('QSFP') ? 'q' : f === 'RJ45' ? 'r' : 's'}" style="--c:${col}"></i>`;
  const html = gs
    .map((g) => {
      const k = portKind(g.kind);
      const many = g.ports.length > 6;
      return `<span class="nicg">${(many ? g.ports.slice(0, 2) : g.ports).map((f) => sym(f, k.color)).join('')}${many ? `<b style="color:${k.color}">${g.ports.length}</b>` : ''}</span>`;
    })
    .join('');
  return `<div class="nics" title="${esc(nicText(it))}">${html}</div>`;
}
/**
 * SVG front view of the interfaces: ports grouped by kind, the kind's name above each group.
 * Groups flow left to right and wrap to a new line when wider than maxW (drawing units ≈ mm);
 * a group with many ports wraps its ports into several rows.
 */
function nicSvg(it, maxW = 160, pxPerUnit = 1.8) {
  const gs = nicGroups(it);
  if (!gs.length) return '';
  const gap = 2.2,
    groupGap = 8,
    labelH = 7,
    rowH = 13.5,
    pad = 3;
  let g = '',
    x = pad,
    y = pad,
    lineH = 0,
    W = 0;
  for (const grp of gs) {
    const k = portKind(grp.kind);
    const pw = Math.max(...grp.ports.map((f) => PORT_FORMS[f].w)) + gap;
    const perRow = Math.max(1, Math.min(grp.ports.length, Math.floor((maxW - 2 * pad + gap) / pw)));
    const rows = Math.ceil(grp.ports.length / perRow);
    const label = k.name + (grp.ports.length > 1 ? ` · ${grp.ports.length}` : '');
    // the group is at least as wide as its label, so short groups do not cut their name
    const w = Math.max(Math.min(grp.ports.length, perRow) * pw - gap, label.length * 2.35);
    if (x > pad && x + w > maxW - pad) {
      x = pad;
      y += lineH + 4;
      lineH = 0;
    }
    g += `<text x="${x + w / 2}" y="${y + 4.6}" font-size="4.2" font-weight="700" fill="${k.color}" text-anchor="middle">${esc(label)}</text><line x1="${x}" y1="${y + 6}" x2="${x + w}" y2="${y + 6}" stroke="${k.color}" stroke-width=".5"/>`;
    grp.ports.forEach((f, i) => {
      const px = x + (i % perRow) * pw,
        py = y + labelH + Math.floor(i / perRow) * rowH;
      g +=
        nicPortSvg(f, px, py, k.color) +
        `<text x="${px + PORT_FORMS[f].w / 2}" y="${py + PORT_FORMS[f].h + 3.2}" font-size="2.6" fill="#8b8e96" text-anchor="middle">${i + 1}</text>`;
    });
    lineH = Math.max(lineH, labelH + rows * rowH);
    x += w + groupGap;
    W = Math.max(W, x - groupGap + pad);
  }
  const H = y + lineH + pad - 2;
  return `<svg class="nicsvg" viewBox="0 0 ${W} ${H}" width="${Math.round(W * pxPerUnit)}" font-family="Lato,Inter,Segoe UI,Arial,sans-serif"><rect x="0" y="0" width="${W}" height="${H}" rx="1.5" fill="#26282d"/>${g}</svg>`;
}
/** SVG of one port: RJ45 with latch notch, SFP cage, wider QSFP cage; outlined in the kind's colour. */
function nicPortSvg(f, x, y, col) {
  const p = PORT_FORMS[f];
  if (f === 'RJ45')
    return `<rect x="${x}" y="${y}" width="${p.w}" height="${p.h}" rx=".8" fill="#0f1012" stroke="${col}" stroke-width=".8"/><rect x="${x + p.w / 2 - 2.2}" y="${y + p.h - 2.4}" width="4.4" height="2" fill="${col}" opacity=".85"/><rect x="${x + 1.6}" y="${y + 1.4}" width="${p.w - 3.2}" height="1" fill="#3a3d44"/>`;
  return `<rect x="${x}" y="${y}" width="${p.w}" height="${p.h}" rx=".6" fill="#0f1012" stroke="${col}" stroke-width=".8"/><rect x="${x + 1.3}" y="${y + 1.3}" width="${p.w - 2.6}" height="${p.h - 2.6}" rx=".4" fill="none" stroke="#4a4d55" stroke-width=".4"/>${f.startsWith('QSFP') ? `<rect x="${x + 2.4}" y="${y + p.h / 2 - 0.5}" width="${p.w - 4.8}" height="1" fill="#3a3d44"/>` : ''}`;
}
/** Large view of the interfaces of a device (double click on the drawing in the inspector). */
function openNicView(id) {
  const f = findItem(id);
  if (!f) return;
  const it = f.item;
  modal(
    `${ic('dt_switch', 'i', 'vertical-align:-3px')} Schnittstellen – ${esc(it.name)}`,
    `<div class="wctx" style="margin-bottom:10px">${esc(f.rack.name)} · HE ${it.u}${it.h > 1 ? '–' + (it.u + it.h - 1) : ''} · ${esc(nicText(it))}</div><div class="nicbig">${nicSvg(it, 290, 2.6)}</div>`,
    [{ label: 'Schließen', primary: true }],
    true,
  );
}
