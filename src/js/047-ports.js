/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – ports.js
 * Single ports of devices and patch panels: names (Cisco style "Eth1/1", breakout "Eth1/1/1"), transceivers
 * with breakout, port states, the port panel drawing and the port editor.
 *
 * A device port is addressed by a stable key "g<group>.<port>" (group = row of the interfaces), a breakout
 * sub-port by "g<group>.<port>.<1–4>". Port properties live in it.ports[key] = { tx, st, note }.
 * Patch panel ports are addressed by "<segment>:<port>" (blocks, generic segments) or
 * "<cassette>:<group>:<lc>" / "<cassette>:<group>:mpo" (breakout cassettes).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */

/**
 * Transceivers (all single mode). bo = breakout into n sub-ports of speed with the partner optic on the other end.
 * conn = connector on the optic: LC duplex, MPO-12 or RJ45.
 */
const TX_TYPES = {
  'QDD-400G-DR4-S': {
    forms: ['QSFP-DD'],
    speed: 400,
    conn: 'MPO-12',
    bo: { n: 4, speed: 100, partner: 'QSFP-100G-DR-S' },
  },
  'QDD-400G-FR4-S': { forms: ['QSFP-DD'], speed: 400, conn: 'LC' },
  'QDD-400G-LR4-S': { forms: ['QSFP-DD'], speed: 400, conn: 'LC' },
  'QSFP-100G-PSM4-S': {
    forms: ['QSFP28'],
    speed: 100,
    conn: 'MPO-12',
    bo: { n: 4, speed: 25, partner: 'SFP-25G-LR-S' },
  },
  'QSFP-100G-DR-S': { forms: ['QSFP28', 'QSFP-DD'], speed: 100, conn: 'LC' },
  'QSFP-100G-LR4-S': { forms: ['QSFP28', 'QSFP-DD'], speed: 100, conn: 'LC' },
  'QSFP-4X10G-LR-S': {
    forms: ['QSFP+', 'QSFP28'],
    speed: 40,
    conn: 'MPO-12',
    bo: { n: 4, speed: 10, partner: 'SFP-10G-LR' },
  },
  'QSFP-40G-LR4': { forms: ['QSFP+', 'QSFP28'], speed: 40, conn: 'LC' },
  'SFP-25G-LR-S': { forms: ['SFP28'], speed: 25, conn: 'LC' },
  'SFP-10G-LR': { forms: ['SFP+', 'SFP28'], speed: 10, conn: 'LC' },
  'GLC-LH-SMD': { forms: ['SFP', 'SFP+'], speed: 1, conn: 'LC' },
  'GLC-TE': { forms: ['SFP', 'SFP+'], speed: 1, conn: 'RJ45' },
};
/** Transceivers that fit a port form. */
const txFor = (form) => Object.keys(TX_TYPES).filter((k) => TX_TYPES[k].forms.includes(form));
/** Port states besides "free"/"in use": reserved and defective. */
const PORT_ST = { '': 'Frei', res: 'Reserviert', def: 'Defekt' };
/** Default port-name settings of a project. */
const portNameDefaults = () => ({
  sw: 'Eth1/',
  block: 'B{B}-{P}',
  generic: '{N}',
  cass: 'K{K}-G{G}-{L}',
  mpo: 'K{K}-G{G}-MPO',
});
const portNameSet = () => ({ ...portNameDefaults(), ...(S.settings.portNames || {}) });
/** Prefix of device ports without an own prefix: Cisco style for switches and routers, none for others. */
const defaultPortPre = (it) => (['switch', 'router'].includes(it.devtype) ? portNameSet().sw : '');
/**
 * All ports of a device in the order of its interface rows:
 * [{ key, name, form, kind, gi, i, tx, st, note, sub: [{ key, name, speed, partner }] }].
 * Numbers continue per prefix unless a row has its own start number.
 */
function devPorts(it) {
  const out = [],
    next = {},
    dpre = defaultPortPre(it);
  (it.nics || []).forEach((x, gi) => {
    const n = Math.min(128, Math.max(0, Math.round(+x?.n || 0)));
    if (!n) return;
    const pre = x.pre != null ? String(x.pre) : dpre;
    const num = +x.start > 0 ? Math.round(+x.start) : next[pre] || 1;
    for (let i = 0; i < n; i++) {
      const key = `g${gi}.${i}`,
        name = pre + (num + i),
        pr = it.ports?.[key] || {},
        t = TX_TYPES[pr.tx];
      const p = {
        key,
        name,
        form: PORT_FORMS[x.form] ? x.form : 'RJ45',
        kind: x.kind,
        gi,
        i,
        tx: t ? pr.tx : '',
        st: pr.st || '',
        note: pr.note || '',
        sub: [],
      };
      if (t?.bo)
        p.sub = Array.from({ length: t.bo.n }, (_, k) => ({
          key: `${key}.${k + 1}`,
          name: `${name}/${k + 1}`,
          speed: t.bo.speed,
          partner: t.bo.partner,
        }));
      out.push(p);
    }
    next[pre] = num + n;
  });
  return out;
}
/** Port (or breakout sub-port) of a device by key, with the name: { port, sub, name }. */
function portByKey(it, key) {
  const base = String(key).split('.').slice(0, 2).join('.');
  const p = devPorts(it).find((x) => x.key === base);
  if (!p) return null;
  const sub = key === base ? null : p.sub.find((s) => s.key === key) || null;
  if (key !== base && !sub) return null;
  return { port: p, sub, name: sub ? sub.name : p.name };
}
/** Sets properties of device ports (keys); removes empty entries. */
function setPortProps(it, keys, props) {
  it.ports = { ...(it.ports || {}) };
  for (const k of keys) {
    const v = { ...(it.ports[k] || {}), ...props };
    for (const f of Object.keys(v)) if (v[f] === '' || v[f] == null) delete v[f];
    if (Object.keys(v).length) it.ports[k] = v;
    else delete it.ports[k];
  }
  if (!Object.keys(it.ports).length) delete it.ports;
}
/** Short text of the transceivers of a device: "4× QSFP-100G-PSM4-S, 2× SFP-10G-LR". */
function txText(it) {
  const c = {};
  for (const p of devPorts(it)) if (p.tx) c[p.tx] = (c[p.tx] || 0) + 1;
  return Object.entries(c)
    .map(([k, n]) => `${n}× ${k}`)
    .join(', ');
}
/** "Eth1/1–8" for a list of port names with the same prefix, else first–last. */
function portRange(ps) {
  if (!ps.length) return '';
  if (ps.length === 1) return ps[0].name;
  const a = ps[0].name,
    b = ps.at(-1).name;
  const m = b.match(/(\d+)$/),
    pa = a.replace(/\d+$/, ''),
    pb = b.replace(/\d+$/, '');
  return pa === pb && m ? `${a}–${m[1]}` : `${a} – ${b}`;
}

/* ---------- Patch panel ports ---------- */
/** Fills a port name pattern: {B} block, {P} port in block, {N} running number, {K} cassette, {G} group, {L} LC. */
const fillPortPat = (pat, v) => String(pat).replace(/\{([BPNKGL])\}/g, (_, k) => (v[k] != null ? v[k] : ''));
/**
 * All ports of a patch panel: [{ key, name, seg, k, grp, conn, rear }]. Blocks have 6 ports, generic segments
 * their count, breakout cassettes 3 groups of 4 LC duplex (front) plus one MPO per group (rear).
 */
function panelPorts(it) {
  const pn = portNameSet(),
    out = [];
  if (it.cat !== 'patch' || !Array.isArray(it.segs)) return out;
  if (it.panel === 'breakout') {
    it.segs.forEach((s, i) => {
      if (!s.conn) return;
      for (let g = 0; g < 3; g++) {
        for (let l = 0; l < 4; l++)
          out.push({
            key: `${i}:${g}:${l}`,
            name: fillPortPat(pn.cass, { K: i + 1, G: g + 1, L: l + 1 }),
            seg: i,
            grp: g,
            k: l,
            conn: 'LCDU',
          });
        out.push({
          key: `${i}:${g}:mpo`,
          name: fillPortPat(pn.mpo, { K: i + 1, G: g + 1 }),
          seg: i,
          grp: g,
          k: 'mpo',
          conn: 'MPO',
          rear: true,
        });
      }
    });
    return out;
  }
  let nr = 0;
  it.segs.forEach((s, i) => {
    const n = it.panel === 'block' ? (s.conn ? 6 : 0) : +s.n || 0;
    for (let k = 0; k < n; k++) {
      nr++;
      out.push({
        key: `${i}:${k}`,
        name: fillPortPat(it.panel === 'block' ? pn.block : pn.generic, { B: i + 1, P: k + 1, N: nr }),
        seg: i,
        k,
        conn: s.conn,
      });
    }
    // blocks keep their numbering even when a block is empty (B4 stays B4)
    if (it.panel === 'block' && !s.conn) nr += 6;
  });
  return out;
}
/** Name of a panel port by key ('' if unknown). */
const panelPortName = (it, key) => panelPorts(it).find((p) => p.key === key)?.name || '';

/* ---------- Port panel drawing ---------- */
/**
 * SVG front view of the ports of a device: one group per interface row with its kind and name range above,
 * every port with its number, an LED for a fitted transceiver and a "4×" mark for breakout.
 * opts: maxW (drawing units), px (pixels per unit), sel (Set of keys), act (clickable).
 */
function portPanelSvg(it, opts = {}) {
  const maxW = opts.maxW || 160,
    px = opts.px || 1.8,
    sel = opts.sel || new Set();
  const ps = devPorts(it);
  if (!ps.length) return '';
  const groups = [];
  for (const p of ps) {
    let g = groups.find((x) => x.gi === p.gi);
    if (!g) groups.push((g = { gi: p.gi, kind: p.kind, ports: [] }));
    g.ports.push(p);
  }
  const gap = 2.2,
    groupGap = 8,
    labelH = 7,
    rowH = 15,
    pad = 3;
  let svg = '',
    x = pad,
    y = pad,
    lineH = 0,
    W = 0;
  for (const grp of groups) {
    const k = portKind(grp.kind);
    const pw = Math.max(...grp.ports.map((p) => PORT_FORMS[p.form].w)) + gap;
    const perRow = Math.max(1, Math.min(grp.ports.length, Math.floor((maxW - 2 * pad + gap) / pw)));
    const rows = Math.ceil(grp.ports.length / perRow);
    const label = `${k.name} · ${portRange(grp.ports)}`;
    const w = Math.max(Math.min(grp.ports.length, perRow) * pw - gap, label.length * 2.2);
    if (x > pad && x + w > maxW - pad) {
      x = pad;
      y += lineH + 4;
      lineH = 0;
    }
    svg += `<text x="${x + w / 2}" y="${y + 4.6}" font-size="4" font-weight="700" fill="${k.color}" text-anchor="middle">${esc(label)}</text><line x1="${x}" y1="${y + 6}" x2="${x + w}" y2="${y + 6}" stroke="${k.color}" stroke-width=".5"/>`;
    grp.ports.forEach((p, i) => {
      const f = PORT_FORMS[p.form];
      const ppx = x + (i % perRow) * pw,
        ppy = y + labelH + Math.floor(i / perRow) * rowH;
      const on = sel.has(p.key);
      const tip = [
        p.name,
        p.form,
        p.tx,
        p.sub.length ? `Breakout ${p.sub.map((s) => s.name).join(', ')}` : '',
        PORT_ST[p.st] && p.st ? PORT_ST[p.st] : '',
        p.note,
      ]
        .filter(Boolean)
        .join(' · ');
      svg += `<g class="pport${opts.act ? ' act' : ''}" data-port="${p.key}"><title>${esc(tip)}</title>`;
      if (on)
        svg += `<rect x="${ppx - 1.1}" y="${ppy - 1.1}" width="${f.w + 2.2}" height="${f.h + 2.2}" rx="1.2" fill="rgba(71,151,255,.18)" stroke="#4797ff" stroke-width=".7"/>`;
      svg += nicPortSvg(p.form, ppx, ppy, p.st === 'def' ? '#e5484d' : k.color);
      if (p.st === 'res')
        svg += `<rect x="${ppx - 0.6}" y="${ppy - 0.6}" width="${f.w + 1.2}" height="${f.h + 1.2}" rx="1" fill="none" stroke="#e5c33b" stroke-width=".5" stroke-dasharray="1.2 .8"/>`;
      if (p.st === 'def')
        svg += `<path d="M${ppx + 2} ${ppy + 1.5}l${f.w - 4} ${f.h - 3}M${ppx + f.w - 2} ${ppy + 1.5}l${-(f.w - 4)} ${f.h - 3}" stroke="#e5484d" stroke-width=".7"/>`;
      // LED: transceiver fitted
      if (p.tx) svg += `<circle cx="${ppx + f.w - 1.6}" cy="${ppy + 1.6}" r=".9" fill="#3fbf7f"/>`;
      const num = (p.name.match(/(\d+)$/) || [])[1] || String(i + 1);
      svg += `<text x="${ppx + f.w / 2}" y="${ppy + f.h + 3.2}" font-size="2.6" fill="${on ? '#cfe1ff' : '#8b8e96'}" text-anchor="middle">${esc(num)}</text>`;
      if (p.sub.length)
        svg += `<text x="${ppx + f.w / 2}" y="${ppy + f.h + 6.1}" font-size="2.3" font-weight="700" fill="${k.color}" text-anchor="middle">${p.sub.length}×${p.sub[0].speed}G</text>`;
      svg += '</g>';
    });
    lineH = Math.max(lineH, labelH + rows * rowH);
    x += w + groupGap;
    W = Math.max(W, x - groupGap + pad);
  }
  const H = y + lineH + pad - 2;
  return `<svg class="nicsvg" viewBox="0 0 ${W} ${H}" width="${Math.round(W * px)}" font-family="Lato,Inter,Segoe UI,Arial,sans-serif"><rect x="0" y="0" width="${W}" height="${H}" rx="1.5" fill="#26282d"/>${svg}</svg>`;
}

/* ---------- Port editor ---------- */
/** State of the open port editor: device id, selected keys, anchor of a Shift range. */
let PE = null;
/** Port editor of a device (double click on the port drawing, or "Ports & Transceiver …"). */
function openNicView(id) {
  const f = findItem(id);
  if (!f) return;
  PE = { id, sel: new Set(), anchor: null };
  const bg = modal(
    `${ic('dt_switch', 'i', 'vertical-align:-3px')} Ports – ${esc(f.item.name)}`,
    '<div class="pe" id="peBody"></div>',
    [{ label: 'Schließen', primary: true }],
    true,
  );
  bg.querySelector('.modal').style.width = 'min(1180px,96vw)';
  const body = bg.querySelector('#peBody');
  body.addEventListener('click', peClick);
  body.addEventListener('change', peChange);
  renderPE();
}
/** Renders the port editor. */
function renderPE() {
  const body = $('#peBody');
  const f = PE && findItem(PE.id);
  if (!body || !f) return;
  const it = f.item,
    ps = devPorts(it);
  PE.sel = new Set([...PE.sel].filter((k) => ps.some((p) => p.key === k)));
  const sel = ps.filter((p) => PE.sel.has(p.key));
  const forms = [...new Set(sel.map((p) => p.form))];
  // transceivers that fit every selected port
  const txs = forms.length
    ? txFor(forms[0]).filter((t) => forms.every((fm) => TX_TYPES[t].forms.includes(fm)))
    : [];
  const same = (k) => (sel.length && sel.every((p) => p[k] === sel[0][k]) ? sel[0][k] : null);
  const curTx = same('tx'),
    curSt = same('st');
  let side;
  if (!sel.length)
    side = `<div class="pe-empty">Port anklicken (Shift = Bereich, Strg/⌘ = einzeln dazu).<br><br>${ps.length} Ports · ${esc(txText(it) || 'keine Transceiver')}</div>`;
  else {
    const one = sel.length === 1 ? sel[0] : null;
    side = `<div class="pe-h">${one ? esc(one.name) : `${sel.length} Ports ausgewählt`}</div>
      <div class="wctx">${esc(forms.join(', '))}${one ? ' · ' + esc(portKind(one.kind).name) : ''}</div>
      ${fld(
        'Transceiver',
        `<select data-pe="tx"><option value="">– keiner –</option>${curTx === null ? '<option value="__keep" selected>— (verschieden)</option>' : ''}${txs
          .map(
            (t) =>
              `<option value="${t}" ${curTx === t ? 'selected' : ''}>${t}${TX_TYPES[t].bo ? ` · Breakout ${TX_TYPES[t].bo.n}×${TX_TYPES[t].bo.speed}G` : ` · ${TX_TYPES[t].speed}G`}</option>`,
          )
          .join('')}</select>`,
      )}
      ${fld(
        'Status',
        `<select data-pe="st">${curSt === null ? '<option value="__keep" selected>— (verschieden)</option>' : ''}${Object.entries(
          PORT_ST,
        )
          .map(([k, l]) => `<option value="${k}" ${curSt === k ? 'selected' : ''}>${l}</option>`)
          .join('')}</select>`,
      )}
      ${one ? fld('Notiz', `<input data-pe="note" value="${esc(one.note)}">`) : ''}
      ${
        one && one.tx
          ? `<div class="pe-tx">${esc(one.tx)} · ${TX_TYPES[one.tx].speed}G · ${esc(TX_TYPES[one.tx].conn)} · Singlemode</div>`
          : ''
      }
      ${
        one && one.sub.length
          ? `<div class="pe-sub"><div class="setlbl">Breakout</div>${one.sub
              .map(
                (s) =>
                  `<div class="pe-subrow"><b>${esc(s.name)}</b><span>${s.speed}G · Gegenstück ${esc(s.partner)}</span></div>`,
              )
              .join('')}</div>`
          : ''
      }`;
  }
  body.innerHTML = `<div class="pe-main"><div class="pe-svg">${portPanelSvg(it, { maxW: 300, px: 2.6, sel: PE.sel, act: true })}</div>
      <div class="pe-tools"><button class="btn ghost" data-pea="all">Alle auswählen</button><button class="btn ghost" data-pea="none">Auswahl aufheben</button>
      <span class="pe-leg"><i style="background:#3fbf7f"></i>Transceiver <i class="res"></i>Reserviert <i style="background:#e5484d"></i>Defekt</span></div></div>
    <div class="pe-side">${side}</div>`;
}
function peClick(e) {
  const f = PE && findItem(PE.id);
  if (!f) return;
  const a = e.target.closest('[data-pea]');
  if (a) {
    PE.sel = a.dataset.pea === 'all' ? new Set(devPorts(f.item).map((p) => p.key)) : new Set();
    return renderPE();
  }
  const g = e.target.closest('[data-port]');
  if (!g) return;
  const k = g.dataset.port;
  const ps = devPorts(f.item).map((p) => p.key);
  if (e.shiftKey && PE.anchor) {
    const [i, j] = [ps.indexOf(PE.anchor), ps.indexOf(k)].sort((x, y) => x - y);
    PE.sel = new Set(ps.slice(i, j + 1));
  } else if (e.ctrlKey || e.metaKey) {
    PE.sel.has(k) ? PE.sel.delete(k) : PE.sel.add(k);
    PE.anchor = k;
  } else {
    PE.sel = new Set([k]);
    PE.anchor = k;
  }
  renderPE();
}
function peChange(e) {
  const t = e.target.closest('[data-pe]');
  const f = PE && findItem(PE.id);
  if (!t || !f || !PE.sel.size || t.value === '__keep') return;
  commit();
  setPortProps(f.item, [...PE.sel], { [t.dataset.pe]: t.value });
  // a breakout optic replaced by another: properties of the old sub-ports go
  if (t.dataset.pe === 'tx' && f.item.ports)
    for (const k of Object.keys(f.item.ports))
      if (
        k.split('.').length === 3 &&
        PE.sel.has(k.split('.').slice(0, 2).join('.')) &&
        !TX_TYPES[t.value]?.bo
      )
        delete f.item.ports[k];
  renderAll();
  renderPE();
}
