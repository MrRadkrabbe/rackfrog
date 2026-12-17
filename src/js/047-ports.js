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
 * Transceivers (all single mode). QSFP-DD cages also take QSFP28 and QSFP+ optics (backwards compatible),
 * a QSFP-DD optic does not fit a QSFP28 or QSFP+ cage. bo = breakout into n sub-ports of speed with the partner optic on the other end.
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
    forms: ['QSFP28', 'QSFP-DD'],
    speed: 100,
    conn: 'MPO-12',
    bo: { n: 4, speed: 25, partner: 'SFP-25G-LR-S' },
  },
  'QSFP-100G-DR-S': { forms: ['QSFP28', 'QSFP-DD'], speed: 100, conn: 'LC' },
  'QSFP-100G-LR4-S': { forms: ['QSFP28', 'QSFP-DD'], speed: 100, conn: 'LC' },
  'QSFP-4X10G-LR-S': {
    forms: ['QSFP+', 'QSFP28', 'QSFP-DD'],
    speed: 40,
    conn: 'MPO-12',
    bo: { n: 4, speed: 10, partner: 'SFP-10G-LR' },
  },
  'QSFP-40G-LR4': { forms: ['QSFP+', 'QSFP28', 'QSFP-DD'], speed: 40, conn: 'LC' },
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
    const num = x.start != null && x.start !== '' && +x.start >= 0 ? Math.round(+x.start) : next[pre] || 1;
    for (let i = 0; i < n; i++) {
      const key = `g${gi}.${i}`,
        name = pre + (num + i),
        pr = it.ports?.[key] || {},
        t = TX_TYPES[pr.tx];
      const p = {
        key,
        name,
        form: PORT_FORMS[x.form] ? x.form : 'RJ45',
        kind: pr.kind === '-' ? '' : pr.kind || x.kind, // a port can have its own kind ('-' = none)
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

/**
 * SVG of a fitted transceiver seen from the front, filling the cage (x, y, w, h): metal housing, the connector
 * (LC duplex, MPO or RJ45) and the pull tab – blue for LC optics, green for MPO (breakout), grey for RJ45.
 */
function txModuleSvg(tx, x, y, w, h) {
  const t = TX_TYPES[tx];
  if (!t) return '';
  const tab = t.conn === 'MPO-12' ? '#8fe33a' : t.conn === 'RJ45' ? '#9aa0a6' : '#4fb3e8';
  const cx = x + w / 2,
    cy = y + h * 0.44;
  let s = `<g class="txm"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) * 0.08}" fill="#cfd3da" stroke="#7d838c" stroke-width="${Math.min(w, h) * 0.04}"/>`;
  if (t.conn === 'LC') {
    const pw = w * 0.2,
      ph = h * 0.46,
      gap = w * 0.08;
    for (const dx of [-gap / 2 - pw, gap / 2])
      s += `<rect x="${cx + dx}" y="${cy - ph / 2}" width="${pw}" height="${ph}" rx="${pw * 0.15}" fill="#1b1d22"/><circle cx="${cx + dx + pw / 2}" cy="${cy}" r="${pw * 0.22}" fill="#e8eaee"/>`;
  } else if (t.conn === 'MPO-12') {
    const mw = w * 0.56,
      mh = h * 0.3;
    s += `<rect x="${cx - mw / 2}" y="${cy - mh / 2}" width="${mw}" height="${mh}" rx="${mh * 0.2}" fill="#1b1d22"/><rect x="${cx - mw * 0.12}" y="${cy - mh / 2 - mh * 0.35}" width="${mw * 0.24}" height="${mh * 0.35}" fill="#1b1d22"/>`;
  } else {
    const jw = w * 0.62,
      jh = h * 0.5;
    s += `<rect x="${cx - jw / 2}" y="${cy - jh / 2}" width="${jw}" height="${jh}" rx="${jh * 0.08}" fill="#1b1d22"/><rect x="${cx - jw * 0.18}" y="${cy + jh / 2 - jh * 0.05}" width="${jw * 0.36}" height="${jh * 0.22}" fill="#1b1d22"/>`;
  }
  // pull tab (bail) at the bottom edge
  s += `<rect x="${x + w * 0.12}" y="${y + h * 0.8}" width="${w * 0.76}" height="${h * 0.12}" rx="${h * 0.05}" fill="${tab}"/></g>`;
  return s;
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
      if (p.tx) svg += txModuleSvg(p.tx, ppx + 0.4, ppy + 0.4, f.w - 0.8, f.h - 0.8);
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
      ${fld(
        'Port-Art',
        `<select data-pe="kind">${same('kind') === null ? '<option value="__keep" selected>— (verschieden)</option>' : ''}${[
          { id: '', name: 'Ohne Funktion' },
          ...portKinds(),
        ]
          .map(
            (k) =>
              `<option value="${esc(k.id)}" ${same('kind') === k.id ? 'selected' : ''}>${esc(k.name)}</option>`,
          )
          .join('')}</select>`,
      )}
      ${one ? fld('Notiz', `<input data-pe="note" value="${esc(one.note)}">`) : ''}
      ${one ? `<button class="btn ghost" data-pea="path" style="margin-top:8px">${ic('link')}Signalpfad verfolgen</button>` : ''}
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
  const draw = isFaceDev(it)
    ? faceplateSvg(it, { px: 1.62, sel: PE.sel, act: true })
    : portPanelSvg(it, { maxW: 300, px: 2.6, sel: PE.sel, act: true });
  body.innerHTML = `<div class="pe-main"><div class="pe-svg">${draw}</div>
      <div class="pe-tools"><button class="btn ghost" data-pea="all">Alle auswählen</button><button class="btn ghost" data-pea="none">Auswahl aufheben</button>
      <span class="pe-leg"><i style="background:#3fbf7f"></i>Transceiver <i class="res"></i>Reserviert <i style="background:#e5484d"></i>Defekt</span></div></div>
    <div class="pe-side">${side}</div>`;
}
function peClick(e) {
  const f = PE && findItem(PE.id);
  if (!f) return;
  const a = e.target.closest('[data-pea]');
  if (a) {
    if (a.dataset.pea === 'path') return openPathDialog({ item: f.item.id, port: [...PE.sel][0] });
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
  if (t.dataset.pe === 'kind') {
    // a port kind equal to the row's kind is not stored separately
    for (const k of PE.sel) {
      const gk = f.item.nics?.[+k.slice(1).split('.')[0]]?.kind || '';
      setPortProps(f.item, [k], { kind: t.value === gk ? '' : t.value || '-' });
    }
  } else setPortProps(f.item, [...PE.sel], { [t.dataset.pe]: t.value });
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

/* ---------- Front panel (switches and routers) ---------- */
/** Switches and routers with interfaces are drawn as a real front panel. */
const isFaceDev = (it) => ['switch', 'router'].includes(it.devtype) && nicsOf(it).length > 0;
/** Zoom from which the rack view shows the front panel instead of the plain device bar. */
const FACE_ZOOM = 1.25;
/** Size of the port cages in mm (opening incl. frame). */
const FP_DIM = {
  RJ45: { w: 11.8, h: 9.8 },
  SFP: { w: 13.8, h: 8.8 },
  'SFP+': { w: 13.8, h: 8.8 },
  SFP28: { w: 13.8, h: 8.8 },
  'QSFP+': { w: 18.6, h: 9.2 },
  QSFP28: { w: 18.6, h: 9.2 },
  'QSFP-DD': { w: 19.4, h: 10 },
};
/** Port layout of an interface row: rows (1/2), numbering (odd top / even bottom, or row by row), block size. */
function fpLayout(x, n) {
  const rows = +x.rows === 1 || +x.rows === 2 ? +x.rows : n >= 2 ? 2 : 1;
  return {
    rows,
    ord: x.ord === 'row' ? 'row' : 'oe',
    blk: Math.max(0, Math.round(+x.blk || 0)),
    mark: x.mark || '',
  };
}
/** Position (column, row) of the i-th port of a row with n ports. */
function fpPos(lay, i, n) {
  if (lay.rows === 1) return { c: i, r: 0 };
  if (lay.ord === 'row') {
    const cols = Math.ceil(n / 2);
    return { c: i % cols, r: Math.floor(i / cols) };
  }
  return { c: Math.floor(i / 2), r: i % 2 };
}
/**
 * SVG of the front panel in mm (19" = 482.6 mm, 1 RU = 44.45 mm): rack ears, name and status LEDs on the left,
 * the interface rows from left to right with port numbers above (top row) and below (bottom row) like on the
 * device. LEDs: green = transceiver fitted; dashed yellow frame = reserved; red cross = defective.
 * opts: px (pixels per mm; 0 = fill the parent), sel (Set of keys), act (clickable).
 */
function faceplateSvg(it, opts = {}) {
  const ps = devPorts(it),
    sel = opts.sel || new Set();
  const ru = Math.max(1, Math.round(it.h || 1));
  const W = 482.6,
    H = 44.45 * ru;
  const LAB = 3.6,
    RG = 1.4,
    CG = 1.6,
    BG = 3.2,
    SG = 5;
  const groups = [];
  for (const p of ps) {
    let g = groups.find((x) => x.gi === p.gi);
    if (!g) {
      const x = it.nics[p.gi] || {};
      groups.push((g = { gi: p.gi, x, ports: [] }));
    }
    g.ports.push(p);
  }
  for (const g of groups) {
    const n = g.ports.length;
    g.lay = fpLayout(g.x, n);
    g.d = FP_DIM[g.ports[0].form] || FP_DIM.RJ45;
    g.cols = g.lay.rows === 1 ? n : Math.ceil(n / 2);
    const nb = g.lay.blk ? Math.ceil(g.cols / g.lay.blk) - 1 : 0;
    g.colX = (c) => c * (g.d.w + CG) + (g.lay.blk ? Math.floor(c / g.lay.blk) * BG : 0);
    g.w = g.cols * (g.d.w + CG) - CG + nb * BG;
    g.h = g.lay.rows * g.d.h + (g.lay.rows - 1) * RG + 2 * LAB;
  }
  const x0 = 50,
    x1 = W - 19;
  const total = groups.reduce((a, g) => a + g.w, 0) + Math.max(0, groups.length - 1) * SG;
  const s = Math.min(1, (x1 - x0) / total, (H - 4) / Math.max(...groups.map((g) => g.h)));
  const pid = 'fp' + String(it.id).replace(/\W/g, '');
  let body = '';
  let gx = x0;
  for (const g of groups) {
    const gy = (H - g.h * s) / 2;
    let q = `<g transform="translate(${gx.toFixed(2)} ${gy.toFixed(2)}) scale(${s.toFixed(4)})">`;
    if (g.lay.mark) {
      q += `<rect x="-1" y="0" width="${g.w + 2}" height="${LAB}" rx=".8" fill="${esc(g.lay.mark)}"/>`;
      if (g.lay.rows === 2)
        q += `<rect x="-1" y="${g.h - LAB}" width="${g.w + 2}" height="${LAB}" rx=".8" fill="${esc(g.lay.mark)}"/>`;
    }
    if (g.lay.blk)
      for (let b = g.lay.blk; b < g.cols; b += g.lay.blk) {
        const lx = g.colX(b) - BG / 2 - CG / 2;
        q += `<line x1="${lx}" y1="${LAB - 0.6}" x2="${lx}" y2="${g.h - LAB + 0.6}" stroke="#5b5f68" stroke-width=".35"/>`;
      }
    g.ports.forEach((p, i) => {
      const { c, r } = fpPos(g.lay, i, g.ports.length);
      const px = g.colX(c),
        py = LAB + r * (g.d.h + RG);
      const k = portKind(p.kind);
      const on = sel.has(p.key);
      const num = (p.name.match(/(\d+)$/) || [])[1] || String(i + 1);
      const tip = [
        p.name,
        p.form,
        p.tx,
        p.sub.length ? `Breakout ${p.sub.map((x) => x.name).join(', ')}` : '',
        p.kind ? k.name : '',
        p.st ? PORT_ST[p.st] : '',
        p.note,
      ]
        .filter(Boolean)
        .join(' · ');
      const ly = r === 0 ? LAB - 1 : g.h - 0.9;
      let e = `<g class="pport${opts.act ? ' act' : ''}" data-port="${p.key}"><title>${esc(tip)}</title>`;
      e += `<text x="${px + g.d.w / 2}" y="${ly}" font-size="2.5" font-weight="700" fill="${g.lay.mark ? '#14161a' : '#c9ccd3'}" text-anchor="middle">${esc(num)}${p.sub.length ? `<tspan font-size="1.8" fill="${g.lay.mark ? '#14161a' : k.color}"> ×${p.sub.length}</tspan>` : ''}</text>`;
      if (on)
        e += `<rect x="${px - 0.9}" y="${py - 0.9}" width="${g.d.w + 1.8}" height="${g.d.h + 1.8}" rx="1.2" fill="rgba(71,151,255,.25)" stroke="#4797ff" stroke-width=".6"/>`;
      // cage: silver frame, dark opening; RJ45 with the latch notch
      e += `<rect x="${px}" y="${py}" width="${g.d.w}" height="${g.d.h}" rx=".5" fill="#0c0d10" stroke="${p.st === 'def' ? '#e5484d' : '#aeb3bb'}" stroke-width=".45"/>`;
      if (p.form === 'RJ45')
        e += `<path d="M${px + 1.4} ${py + 1.4}h${g.d.w - 2.8}v${g.d.h - 4}h-${(g.d.w - 2.8) * 0.3}v1.4h-${(g.d.w - 2.8) * 0.4}v-1.4h-${(g.d.w - 2.8) * 0.3}z" fill="#1b1d22" stroke="#3a3e46" stroke-width=".25"/>`;
      else
        e += `<rect x="${px + 1}" y="${py + 1.1}" width="${g.d.w - 2}" height="${g.d.h - 2.2}" rx=".3" fill="#16181c" stroke="#30343b" stroke-width=".25"/><line x1="${px + 2}" y1="${py + g.d.h / 2}" x2="${px + g.d.w - 2}" y2="${py + g.d.h / 2}" stroke="#2a2d33" stroke-width=".5"/>`;
      if (p.tx) e += txModuleSvg(p.tx, px + 0.25, py + 0.25, g.d.w - 0.5, g.d.h - 0.5);
      // port kind as a coloured edge, transceiver as LED
      if (p.kind)
        e += `<rect x="${px + 0.6}" y="${py + g.d.h - 1.1}" width="${g.d.w - 1.2}" height=".55" rx=".25" fill="${k.color}"/>`;
      if (p.tx) e += `<circle cx="${px + g.d.w - 1.5}" cy="${py + 1.5}" r=".75" fill="#3fbf7f"/>`;
      if (p.st === 'res')
        e += `<rect x="${px - 0.5}" y="${py - 0.5}" width="${g.d.w + 1}" height="${g.d.h + 1}" rx=".8" fill="none" stroke="#e5c33b" stroke-width=".45" stroke-dasharray="1.1 .7"/>`;
      if (p.st === 'def')
        e += `<path d="M${px + 2} ${py + 1.5}L${px + g.d.w - 2} ${py + g.d.h - 1.5}M${px + g.d.w - 2} ${py + 1.5}L${px + 2} ${py + g.d.h - 1.5}" stroke="#e5484d" stroke-width=".6"/>`;
      e += '</g>';
      q += e;
    });
    body += q + '</g>';
    gx += (g.w + SG) * s;
  }
  // chassis, ears, name and status LEDs
  const ear = (x) =>
    `<rect x="${x}" y="0" width="15.4" height="${H}" fill="url(#${pid}e)"/>` +
    [6.35, H - 6.35]
      .map((y) => `<rect x="${x + 4.6}" y="${y - 1.6}" width="6.2" height="3.2" rx="1.6" fill="#16181c"/>`)
      .join('');
  const nameX = 19.5;
  const svg = `<svg class="fpsvg" viewBox="0 0 ${W} ${H}" ${opts.px ? `width="${Math.round(W * opts.px)}"` : 'preserveAspectRatio="none"'} font-family="Lato,Inter,Segoe UI,Arial,sans-serif">
    <defs><linearGradient id="${pid}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3f46"/><stop offset="1" stop-color="#25282d"/></linearGradient>
    <linearGradient id="${pid}e" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a2d33"/><stop offset="1" stop-color="#3a3e45"/></linearGradient>
    <pattern id="${pid}p" width="1.8" height="1.8" patternUnits="userSpaceOnUse"><circle cx=".9" cy=".9" r=".34" fill="#1a1c20"/></pattern></defs>
    <rect x="0" y="0" width="${W}" height="${H}" rx="1" fill="url(#${pid}b)"/>
    <rect x="16" y="1.2" width="${W - 32}" height="${H - 2.4}" fill="url(#${pid}p)" opacity=".55"/>
    ${ear(0)}${ear(W - 15.4)}
    <rect x="${nameX - 1.5}" y="2" width="30" height="${H - 4}" rx="1" fill="#23262b"/>
    <text x="${nameX}" y="${H / 2 - 4}" font-size="${Math.min(3.3, 27 / Math.max(1, String(it.name || '').length * 0.58)).toFixed(2)}" font-weight="800" fill="#eef0f3">${esc(String(it.name || '').slice(0, 28))}</text>
    <text x="${nameX}" y="${H / 2}" font-size="2.2" fill="#9ca1aa">${esc(String(it.type || '').slice(0, 24))}</text>
    ${['BCN', 'STS', 'ENV']
      .map(
        (l, i) =>
          `<circle cx="${nameX + 1 + i * 8}" cy="${H - 7.5}" r=".85" fill="${i === 1 ? '#3fbf7f' : '#4a4e56'}"/><text x="${nameX + 2.6 + i * 8}" y="${H - 6.8}" font-size="1.9" fill="#8b9098">${l}</text>`,
      )
      .join('')}
    ${body}</svg>`;
  return svg;
}

/* ---------- Built-in Nexus templates ---------- */
/** Cisco Nexus front panels (port counts from the Cisco data sheets, power as an estimate). */
const NEXUS_TEMPLATES = [
  {
    id: 'tpl_n9k_9332d_gx2b',
    name: 'Nexus 9332D-GX2B',
    type: 'N9K-C9332D-GX2B',
    elec: 600,
    nics: [
      { n: 2, form: 'SFP+', kind: '', start: 33, rows: 2 },
      { n: 24, form: 'QSFP-DD', kind: '', start: 1, blk: 2 },
      { n: 8, form: 'QSFP-DD', kind: '', blk: 2, mark: '#8fe33a' },
      { n: 1, form: 'RJ45', kind: 'mgmt', pre: 'mgmt', start: 0 },
    ],
  },
  {
    id: 'tpl_n9k_93600cd_gx',
    name: 'Nexus 93600CD-GX',
    type: 'N9K-C93600CD-GX',
    elec: 700,
    nics: [
      { n: 28, form: 'QSFP28', kind: '' },
      { n: 8, form: 'QSFP-DD', kind: '', mark: '#4fb3e8' },
      { n: 1, form: 'RJ45', kind: 'mgmt', pre: 'mgmt', start: 0 },
    ],
  },
  {
    id: 'tpl_n9k_93180yc_fx3',
    name: 'Nexus 93180YC-FX3',
    type: 'N9K-C93180YC-FX3',
    elec: 400,
    nics: [
      { n: 48, form: 'SFP28', kind: '', blk: 12 },
      { n: 6, form: 'QSFP28', kind: '' },
      { n: 1, form: 'RJ45', kind: 'mgmt', pre: 'mgmt', start: 0 },
    ],
  },
  {
    id: 'tpl_n9k_93108tc_fx3p',
    name: 'Nexus 93108TC-FX3P',
    type: 'N9K-C93108TC-FX3P',
    elec: 450,
    nics: [
      { n: 48, form: 'RJ45', kind: '', blk: 8 },
      { n: 6, form: 'QSFP28', kind: '' },
      { n: 1, form: 'RJ45', kind: 'mgmt', pre: 'mgmt', start: 0 },
    ],
  },
  {
    id: 'tpl_n9k_9348gc_fx3',
    name: 'Nexus 9348GC-FX3',
    type: 'N9K-C9348GC-FX3',
    elec: 250,
    nics: [
      { n: 48, form: 'RJ45', kind: '', blk: 6 },
      { n: 4, form: 'SFP28', kind: '' },
      { n: 2, form: 'QSFP28', kind: '' },
      { n: 1, form: 'RJ45', kind: 'mgmt', pre: 'mgmt', start: 0 },
    ],
  },
].map((t) => ({ cat: 'network', devtype: 'switch', h: 1, src: 'schaetzung', psuN: 2, vendor: '', ...t }));
/** Adds the Nexus templates once to the templates of this browser (kept if the user deletes them later). */
function addNexusTemplates() {
  const KEY = 'rackfrog.builtins.v1';
  let done = [];
  try {
    done = JSON.parse(localStorage.getItem(KEY)) || [];
  } catch (e) {}
  if (done.includes('nexus1')) return;
  for (const t of NEXUS_TEMPLATES) if (!TPL.some((x) => x.id === t.id)) TPL.push(normTpl(clone(t)));
  try {
    localStorage.setItem(KEY, JSON.stringify([...done, 'nexus1']));
    localStorage.setItem(LS_TPL, JSON.stringify(TPL));
  } catch (e) {}
}
