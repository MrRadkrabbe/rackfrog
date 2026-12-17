/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – cabling.js
 * Patch cables between single ports: S.cables = [{ id, no, a: { item, port }, b: { item, port }, type, len,
 * lenAuto, st, note }]. A device port is addressed by its port key ("g0.3"), a patch panel port by its panel
 * key ("2:4", "1:0:3", "1:0:mpo"). Breakout optics are cabled at the port itself (MPO); their sub-ports are
 * reached through the cassette.
 *
 * The patch view of a rack shows all devices with ports one below the other at the same scale (switches as
 * front panel, patch panels as in the detail view, other devices with their port drawing). Cables are drawn
 * from port to port: drag a port onto another one, or click one and then the other.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */

/** Cable types: connector, label and default colour. */
const CABLE_TYPES = {
  LC: { l: 'LC-LC Duplex SM', conn: 'LC', color: '#f2c94c' },
  MPO: { l: 'MPO-12 SM', conn: 'MPO-12', color: '#3fbf7f' },
  RJ45: { l: 'RJ45 Cat6a', conn: 'RJ45', color: '#9aa0a6' },
  SC: { l: 'SC-SC Duplex SM', conn: 'SC', color: '#f2c94c' },
};
/** States of a cable. */
const CABLE_ST = { plan: 'Geplant', laid: 'Verlegt', tested: 'Gemessen' };
/** Standard lengths in metres for the length suggestion. */
const CABLE_LENS = [0.5, 1, 1.5, 2, 2.5, 3, 5, 7, 10, 15, 20];
const cablesOf = () => (Array.isArray(S.cables) ? S.cables : (S.cables = []));
const endKey = (e) => e.item + '|' + e.port;
/** Cable at an end (item + port), or null. */
const cableAt = (item, port) =>
  cablesOf().find(
    (c) => (c.a.item === item && c.a.port === port) || (c.b.item === item && c.b.port === port),
  ) || null;
/** Cables with at least one end in a rack. */
function rackCables(r) {
  const ids = new Set(r.items.map((i) => i.id));
  return cablesOf().filter((c) => ids.has(c.a.item) || ids.has(c.b.item));
}
/** Removes cables whose device no longer exists. */
function pruneCables() {
  if (!Array.isArray(S.cables) || !S.cables.length) return;
  const n = S.cables.length;
  S.cables = S.cables.filter((c) => findItem(c.a.item) && findItem(c.b.item));
  return n - S.cables.length;
}
/**
 * Describes one end: { name, dev, rack, conn, speed, kind, st, form } – conn is the connector the cable needs
 * (LC, MPO-12, RJ45, SC …) or '' if not known (cage without transceiver).
 */
function endInfo(e) {
  const f = findItem(e.item);
  if (!f) return null;
  const it = f.item;
  if (it.cat === 'patch') {
    const p = panelPorts(it).find((x) => x.key === e.port);
    if (!p) return { name: '?', dev: it.name, rack: f.rack, conn: '', it };
    const conn =
      { LCDU: 'LC', LCDUQ: 'LC', CAT: 'RJ45', SCDU: 'SC', MPO: 'MPO-12', CASS: 'LC' }[p.conn] || p.conn || '';
    return { name: p.name, dev: it.name, rack: f.rack, conn, it, panel: true };
  }
  const pb = portByKey(it, e.port);
  if (!pb) return { name: '?', dev: it.name, rack: f.rack, conn: '', it };
  const p = pb.port,
    t = TX_TYPES[p.tx];
  return {
    name: pb.name,
    dev: it.name,
    rack: f.rack,
    conn: t ? t.conn : p.form === 'RJ45' ? 'RJ45' : '',
    speed: t ? t.speed : null,
    tx: p.tx,
    kind: p.kind,
    st: p.st,
    form: p.form,
    it,
  };
}
/** Cable type for two ends (by their connectors). */
function cableTypeFor(a, b) {
  const c = a?.conn || b?.conn || 'LC';
  return c === 'MPO-12' ? 'MPO' : c === 'RJ45' ? 'RJ45' : c === 'SC' ? 'SC' : 'LC';
}
/** Checks a new connection: { errs: [], warns: [] }. */
function checkCable(ea, eb, ignore) {
  const errs = [],
    warns = [];
  if (endKey(ea) === endKey(eb)) errs.push('Gleicher Port');
  for (const e of [ea, eb]) {
    const c = cableAt(e.item, e.port);
    if (c && c !== ignore) errs.push(`${endInfo(e)?.name || e.port} ist schon belegt (${c.no})`);
  }
  const a = endInfo(ea),
    b = endInfo(eb);
  if (!a || !b) return { errs: [...errs, 'Port unbekannt'], warns };
  if (a.conn && b.conn && a.conn !== b.conn) errs.push(`Stecker passen nicht: ${a.conn} ↔ ${b.conn}`);
  for (const x of [a, b]) {
    if (!x.panel && !x.conn) warns.push(`${x.dev} ${x.name}: kein Transceiver gesteckt`);
    if (x.st === 'def') warns.push(`${x.dev} ${x.name} ist als defekt markiert`);
    if (x.st === 'res') warns.push(`${x.dev} ${x.name} ist reserviert`);
  }
  if (a.speed && b.speed && a.speed !== b.speed && !a.panel && !b.panel)
    warns.push(`Geschwindigkeit: ${a.speed}G ↔ ${b.speed}G`);
  return { errs, warns };
}
/** Suggested length in m: height difference plus slack for the way to the side, rounded up to a standard length. */
function cableLenSuggest(ea, eb) {
  const fa = findItem(ea.item),
    fb = findItem(eb.item);
  if (!fa || !fb || fa.rack !== fb.rack) return null;
  const ua = fa.item.u + (fa.item.h - 1) / 2,
    ub = fb.item.u + (fb.item.h - 1) / 2;
  const m = Math.abs(ua - ub) * 0.04445 + 0.6;
  return CABLE_LENS.find((l) => l >= m) || Math.ceil(m);
}
/** Fills the cable number pattern: {Nr} or {Nr:4} (padded), {GestellA} {PortA} {GeraetA} {GestellB} {PortB} {GeraetB} {Typ}. */
function cableNoFor(c) {
  const pat = (S.settings.cableNo || 'K-{Nr:4}').trim() || 'K-{Nr:4}';
  const a = endInfo(c.a) || {},
    b = endInfo(c.b) || {};
  const nr = (S.cableSeq = (S.cableSeq || 0) + 1);
  return pat.replace(/\{(\w+)(?::(\d+))?\}/g, (m, k, pad) => {
    const v = {
      Nr: String(nr),
      GestellA: a.rack ? shortRack(a.rack) : '',
      GestellB: b.rack ? shortRack(b.rack) : '',
      PortA: a.name || '',
      PortB: b.name || '',
      GeraetA: a.dev || '',
      GeraetB: b.dev || '',
      Typ: c.type || '',
    }[k];
    if (v == null) return m;
    return pad ? v.padStart(+pad, '0') : v;
  });
}
/** Colour of a cable: the port kind of a device end, else the colour of its type. */
function cableColor(c) {
  for (const e of [c.a, c.b]) {
    const i = endInfo(e);
    if (i && i.kind) return portKind(i.kind).color;
  }
  return (CABLE_TYPES[c.type] || CABLE_TYPES.LC).color;
}
/** Length text: "2 m", "2 m (Vorschlag)". */
const cableLenTxt = (c) => (c.len ? `${String(c.len).replace('.', ',')} m` : '–');
/** Creates a cable between two ends (after the checks); returns it or null. */
function addCable(ea, eb) {
  const chk = checkCable(ea, eb);
  if (chk.errs.length) {
    toast(chk.errs[0], 'err');
    return null;
  }
  commit();
  const a = endInfo(ea),
    b = endInfo(eb);
  const c = {
    id: uid(),
    a: { ...ea },
    b: { ...eb },
    type: cableTypeFor(a, b),
    len: cableLenSuggest(ea, eb),
    lenAuto: true,
    st: 'plan',
    note: '',
  };
  c.no = cableNoFor(c);
  cablesOf().push(c);
  // breakout over cassettes: does the far end carry the partner optic?
  const bad = [c.a, c.b].flatMap((e) => tracePaths(e).flatMap(pathNotes)).find((n) => n.bad);
  if (bad) chk.warns.unshift(bad.txt);
  toast(
    `${c.no}: ${a.dev} ${a.name} → ${b.dev} ${b.name}${chk.warns.length ? ' – ' + chk.warns[0] : ''}`,
    chk.warns.length ? 'err' : 'ok',
  );
  return c;
}

/* ---------- Patch view of a rack ---------- */
/** State of the open patch view: rack, side, selected cable, first port of a click connection, drag. */
let PCV = null;
/** Opens the patch view of a rack. */
function openCablingView(rackId) {
  const r = S.racks[rackId];
  if (!r) return;
  PCV = { rack: rackId, face: UI.face === 'B' ? 'B' : 'F', sel: null, first: null, drag: null };
  const bg = modal(
    `${ic('link', 'i', 'vertical-align:-3px')} Patchen – ${esc(r.name)}`,
    '<div class="pcv" id="pcvBody"></div>',
    [{ label: 'Schließen', primary: true }],
    true,
  );
  bg.querySelector('.modal').style.width = 'min(1500px,97vw)';
  const body = bg.querySelector('#pcvBody');
  body.addEventListener('pointerdown', pcvDown);
  body.addEventListener('click', pcvClick);
  body.addEventListener('change', pcvChange);
  body.addEventListener('input', pcvInput);
  body.addEventListener('contextmenu', pcvMenu);
  bg.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (PCV?.first || PCV?.drag)) {
      e.stopPropagation();
      PCV.first = null;
      renderCV();
    }
    if (
      (e.key === 'Delete' || e.key === 'Backspace') &&
      PCV?.sel &&
      !e.target.closest('input,select,textarea')
    ) {
      e.preventDefault();
      pcvDelete();
    }
  });
  renderCV();
}
/** Devices of the rack side with ports, from top to bottom. */
function cvItems(r, face) {
  return r.items
    .filter((it) => it.side === face || it.full)
    .filter((it) => (it.cat === 'patch' ? panelPorts(it).length : devPorts(it).length))
    .sort((a, b) => b.u + b.h - (a.u + a.h));
}
/** Drawing of one device in the patch view (19" = full width). */
function cvDraw(it) {
  if (it.cat === 'patch' && it.panel === 'breakout')
    // cassettes: LC at the front, MPO at the rear – both are needed to patch a breakout
    return (
      pvSvg(it, false, { sel: new Set(), hl: null, grp: null }) +
      `<div class="cv-rear">Rückseite (MPO)</div>` +
      pvSvg(it, true, { sel: new Set(), hl: null, grp: null })
    );
  if (it.cat === 'patch') return pvSvg(it, false, { sel: new Set(), hl: null, grp: null });
  if (isFaceDev(it)) return faceplateSvg(it, { act: true });
  return `<div class="cv-ports">${portPanelSvg(it, { maxW: 230, px: 2.4, act: true })}</div>`;
}
/** Renders the patch view. */
function renderCV() {
  const body = $('#pcvBody');
  const r = PCV && S.racks[PCV.rack];
  if (!body || !r) return;
  const its = cvItems(r, PCV.face);
  const cabs = rackCables(r);
  const rows = its
    .map(
      (it) =>
        `<div class="cv-dev" data-cvitem="${it.id}"><div class="cv-lbl"><b>${esc(it.name)}</b><span>HE ${it.u}${it.h > 1 ? '–' + (it.u + it.h - 1) : ''}</span></div><div class="cv-draw">${cvDraw(it)}</div></div>`,
    )
    .join('');
  const sel = PCV.sel && cablesOf().find((c) => c.id === PCV.sel);
  let side;
  if (PCV.path) {
    const i = endInfo(PCV.path.start) || {};
    side = `<div class="pe-h">Signalpfad</div><div class="wctx">${esc(i.dev || '')} ${esc(i.name || '')} · Wege: ${PCV.path.paths.length}</div>
      <div class="spt-box">${pathHtml(PCV.path.paths)}</div>
      <div class="nicbtns" style="margin-top:10px"><button class="btn ghost" data-cva="pathclose">Zurück zur Liste</button></div>`;
  } else if (sel) {
    const a = endInfo(sel.a) || {},
      b = endInfo(sel.b) || {};
    const sug = cableLenSuggest(sel.a, sel.b);
    side = `<div class="pe-h">${esc(sel.no)}</div>
      <div class="cv-ends"><div><span>A</span><b>${esc(a.dev)}</b> ${esc(a.name)}</div><div><span>B</span><b>${esc(b.dev)}</b> ${esc(b.name)}</div></div>
      ${fld('Kabelnummer', `<input data-cv="no" value="${esc(sel.no)}">`)}
      ${fld(
        'Typ',
        `<select data-cv="type">${Object.entries(CABLE_TYPES)
          .map(([k, t]) => `<option value="${k}" ${k === sel.type ? 'selected' : ''}>${t.l}</option>`)
          .join('')}</select>`,
      )}
      <div class="grid2">${fld('Länge (m)', `<input data-cv="len" type="number" min="0" step="0.5" value="${sel.len ?? ''}" placeholder="${sug ?? ''}">`)}${fld(
        'Status',
        `<select data-cv="st">${Object.entries(CABLE_ST)
          .map(([k, l]) => `<option value="${k}" ${k === sel.st ? 'selected' : ''}>${l}</option>`)
          .join('')}</select>`,
      )}</div>
      <div class="wctx">${sel.lenAuto ? 'Länge vorgeschlagen' : 'Länge von Hand eingetragen'}${sug ? ` · Vorschlag ${String(sug).replace('.', ',')} m` : ''}${!sel.lenAuto && sug ? ' · <a href="#" class="cv-link" data-cva="lenauto">Vorschlag übernehmen</a>' : ''}</div>
      ${fld('Notiz', `<input data-cv="note" value="${esc(sel.note || '')}">`)}
      ${cvPortFields(sel.a, 'A')}${cvPortFields(sel.b, 'B')}
      ${(() => {
        const w = checkCable(sel.a, sel.b, sel);
        const pn = [sel.a, sel.b]
          .flatMap((e) => tracePaths(e).flatMap(pathNotes))
          .filter((n) => n.bad)
          .map((n) => n.txt);
        return [...w.errs, ...w.warns, ...new Set(pn)]
          .map(
            (t) =>
              `<div class="cv-warn">${ic('warn', 'i', 'width:12px;height:12px;vertical-align:-2px')} ${esc(t)}</div>`,
          )
          .join('');
      })()}
      <div class="nicbtns" style="margin-top:10px"><button class="btn ghost" data-cva="path">${ic('link')}Signalpfad</button><button class="btn ghost" data-cva="desel">Zurück zur Liste</button><button class="btn danger" data-cva="del">${ic('trash')}Kabel löschen</button></div>`;
  } else {
    side = `<div class="pe-h">${cabs.length} Kabel</div>
      <div class="wctx">Port auf einen anderen Port ziehen – oder erst den einen, dann den anderen anklicken. Esc bricht ab.</div>
      ${PCV.first ? `<div class="cv-first">Start: <b>${esc(endInfo(PCV.first)?.dev || '')} ${esc(endInfo(PCV.first)?.name || '')}</b> – jetzt den zweiten Port anklicken</div>${cvPortFields(PCV.first)}` : ''}
      <div class="cv-list">${
        cabs
          .map((c) => {
            const a = endInfo(c.a) || {},
              b = endInfo(c.b) || {};
            return `<div class="cv-row" data-cvsel="${c.id}"><i style="background:${cableColor(c)}"></i><b>${esc(c.no)}</b><span>${esc(a.dev)} ${esc(a.name)} → ${esc(b.dev)} ${esc(b.name)}</span><em>${esc((CABLE_TYPES[c.type] || {}).conn || c.type)} · ${cableLenTxt(c)} · ${esc(CABLE_ST[c.st] || '')}</em></div>`;
          })
          .join('') || '<div class="wctx">Noch keine Kabel in diesem Gestell.</div>'
      }</div>`;
  }
  body.innerHTML = `<div class="cv-main"><div class="cv-tools"><div class="seg"><button data-cvface="F" class="${PCV.face === 'F' ? 'on' : ''}">Vorderseite</button><button data-cvface="B" class="${PCV.face === 'B' ? 'on' : ''}">Rückseite</button></div><span class="wctx">${its.length} Geräte mit Ports</span></div>
      <div class="cv-scroll"><div class="cv-stack" id="cvStack">${rows || '<div class="wctx" style="padding:20px">Keine Geräte mit Ports auf dieser Seite.</div>'}<svg class="cv-wires" id="cvWires"></svg></div></div></div>
    <div class="pe-side">${side}</div>`;
  requestAnimationFrame(drawWires);
}
/** Element of a port in the patch view (device or panel port). */
function cvPortEl(e) {
  const box = document.querySelector(`#cvStack [data-cvitem="${e.item}"]`);
  if (!box) return null;
  return box.querySelector(`[data-port="${e.port}"],[data-pport="${e.port}"]`);
}
/** Centre of a port relative to the stack. */
function cvPt(el) {
  const st = $('#cvStack').getBoundingClientRect(),
    r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2 - st.left, y: r.top + r.height / 2 - st.top };
}
/** Draws the cables of the rack as curves to the right side (like a patch cable to the cable manager). */
function drawWires() {
  const svg = $('#cvWires'),
    st = $('#cvStack');
  const r = PCV && S.racks[PCV.rack];
  if (!svg || !st || !r) return;
  const W = st.scrollWidth,
    H = st.scrollHeight;
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  let h = '';
  const used = new Set();
  for (const c of rackCables(r)) {
    const ea = cvPortEl(c.a),
      eb = cvPortEl(c.b);
    if (!ea || !eb) continue;
    const p = cvPt(ea),
      q = cvPt(eb);
    used.add(endKey(c.a));
    used.add(endKey(c.b));
    const col = cableColor(c),
      on = c.id === PCV.sel || !!PCV.path?.cables.has(c.id),
      dim = PCV.path && !PCV.path.cables.has(c.id);
    // patch cables hang down between their ends
    const drop = 26 + Math.abs(q.x - p.x) * 0.12 + Math.abs(q.y - p.y) * 0.08;
    const d = `M${p.x} ${p.y} C${p.x} ${Math.max(p.y, q.y) + drop} ${q.x} ${Math.max(p.y, q.y) + drop} ${q.x} ${q.y}`;
    h += `<g class="wire${on ? ' on' : ''}${dim ? ' dim' : ''}" data-cvsel="${c.id}"><path d="${d}" stroke="#000" stroke-opacity=".45" stroke-width="${on ? 6 : 5}" fill="none"/><path d="${d}" stroke="${col}" stroke-width="${on ? 4 : 2.6}" fill="none" ${c.st === 'plan' ? 'stroke-dasharray="7 4"' : ''}/><path d="${d}" stroke="transparent" stroke-width="12" fill="none"/>
      <circle cx="${p.x}" cy="${p.y}" r="${on ? 4.5 : 3.6}" fill="${col}" stroke="#111" stroke-width="1"/><circle cx="${q.x}" cy="${q.y}" r="${on ? 4.5 : 3.6}" fill="${col}" stroke="#111" stroke-width="1"/></g>`;
  }
  if (PCV.first) {
    const el = cvPortEl(PCV.first);
    if (el) {
      const p = cvPt(el);
      h += `<circle cx="${p.x}" cy="${p.y}" r="7" fill="none" stroke="#4797ff" stroke-width="2.5"/>`;
    }
  }
  if (PCV.drag && PCV.drag.p1) {
    const { p0, p1 } = PCV.drag;
    h += `<path d="M${p0.x} ${p0.y} C${p0.x} ${Math.max(p0.y, p1.y) + 30} ${p1.x} ${Math.max(p0.y, p1.y) + 30} ${p1.x} ${p1.y}" stroke="#4797ff" stroke-width="3" fill="none" stroke-dasharray="6 4"/><circle cx="${p0.x}" cy="${p0.y}" r="5" fill="#4797ff"/>`;
  }
  svg.innerHTML = h;
}
/** Port end under an event target (item + port key), or null. */
function cvEndOf(t) {
  const pe = t.closest('[data-port],[data-pport]');
  const box = t.closest('[data-cvitem]');
  if (!pe || !box) return null;
  return { item: box.dataset.cvitem, port: pe.dataset.port || pe.dataset.pport };
}
function pcvDown(e) {
  const end = cvEndOf(e.target);
  if (!end || e.button !== 0) return;
  const st = $('#cvStack');
  const p0 = cvPt(cvPortEl(end) || e.target);
  PCV.drag = { end, p0, p1: null, moved: false };
  const move = (ev) => {
    const r = st.getBoundingClientRect();
    PCV.drag.p1 = { x: ev.clientX - r.left, y: ev.clientY - r.top };
    if (Math.hypot(PCV.drag.p1.x - p0.x, PCV.drag.p1.y - p0.y) > 6) PCV.drag.moved = true;
    if (PCV.drag.moved) drawWires();
  };
  const up = (ev) => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    const d = PCV.drag;
    PCV.drag = null;
    if (!d || !d.moved) return drawWires();
    PCV.noClick = true;
    setTimeout(() => PCV && (PCV.noClick = false), 0);
    const target = cvEndOf(document.elementFromPoint(ev.clientX, ev.clientY) || document.body);
    if (target) {
      const c = addCable(d.end, target);
      if (c) {
        PCV.sel = c.id;
        PCV.first = null;
        renderAll();
      }
    }
    renderCV();
  };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
}
function pcvClick(e) {
  if (PCV.noClick) return;
  const f = e.target.closest('[data-cvface]');
  if (f) {
    PCV.face = f.dataset.cvface;
    PCV.first = null;
    return renderCV();
  }
  const a = e.target.closest('[data-cva]');
  if (a) {
    e.preventDefault();
    const c = cablesOf().find((x) => x.id === PCV.sel);
    if (a.dataset.cva === 'desel') PCV.sel = null;
    else if (a.dataset.cva === 'pathclose') PCV.path = null;
    else if (a.dataset.cva === 'path' && c) return cvShowPath(c.a);
    else if (a.dataset.cva === 'del') return pcvDelete();
    else if (a.dataset.cva === 'lenauto' && c) {
      commit();
      c.len = cableLenSuggest(c.a, c.b);
      c.lenAuto = true;
      renderAll();
    }
    return renderCV();
  }
  const w = e.target.closest('[data-cvsel]');
  if (w) {
    PCV.path = null;
    PCV.sel = w.dataset.cvsel;
    PCV.first = null;
    return renderCV();
  }
  const end = cvEndOf(e.target);
  if (!end) return;
  // a port with a cable selects the cable; otherwise first/second port of a click connection
  const has = cableAt(end.item, end.port);
  if (has && !PCV.first) {
    PCV.sel = has.id;
    return renderCV();
  }
  if (!PCV.first) {
    PCV.first = end;
    PCV.sel = null;
    return renderCV();
  }
  const c = addCable(PCV.first, end);
  PCV.first = null;
  if (c) {
    PCV.sel = c.id;
    renderAll();
  }
  renderCV();
}
function pcvChange(e) {
  const pf = e.target.closest('[data-cvp]');
  if (pf) {
    const [item, port] = pf.dataset.cvport.split('|');
    const f = findItem(item);
    if (!f) return;
    commit();
    setPortProps(f.item, [port], { [pf.dataset.cvp]: pf.value });
    renderAll();
    return renderCV();
  }
  const t = e.target.closest('[data-cv]');
  const c = t && cablesOf().find((x) => x.id === PCV.sel);
  if (!c) return;
  commit();
  const k = t.dataset.cv;
  if (k === 'len') {
    const v = parseFloat(String(t.value).replace(',', '.'));
    c.len = v > 0 ? v : null;
    c.lenAuto = false;
  } else c[k] = t.value;
  renderAll();
  renderCV();
}
function pcvInput(e) {
  const t = e.target.closest('[data-cv="no"],[data-cv="note"]');
  const c = t && cablesOf().find((x) => x.id === PCV.sel);
  if (c) c[t.dataset.cv] = t.value;
}
function pcvDelete() {
  const i = cablesOf().findIndex((x) => x.id === PCV.sel);
  if (i < 0) return;
  commit();
  const [c] = S.cables.splice(i, 1);
  PCV.sel = null;
  toast(`${c.no} gelöscht`);
  renderAll();
  renderCV();
}

/** Transceiver and state of a device port, editable in the side panel of the patch view ('' for panel ports). */
function cvPortFields(e, tag = '') {
  const f = findItem(e.item);
  if (!f || f.item.cat === 'patch') return '';
  const pb = portByKey(f.item, e.port);
  if (!pb) return '';
  const p = pb.port,
    key = esc(e.item + '|' + e.port);
  const txs = txFor(p.form);
  return `<div class="cv-port"><div class="setlbl">${tag ? tag + ' · ' : ''}${esc(f.item.name)} ${esc(pb.name)} · ${esc(p.form)}</div><div>
    ${
      txs.length
        ? fld(
            'Transceiver',
            `<select data-cvp="tx" data-cvport="${key}"><option value="">– keiner –</option>${txs
              .map(
                (t) =>
                  `<option value="${t}" ${p.tx === t ? 'selected' : ''}>${t}${TX_TYPES[t].bo ? ` · ${TX_TYPES[t].bo.n}×${TX_TYPES[t].bo.speed}G` : ''}</option>`,
              )
              .join('')}</select>`,
          )
        : ''
    }${fld(
      'Status',
      `<select data-cvp="st" data-cvport="${key}">${Object.entries(PORT_ST)
        .map(([k, l]) => `<option value="${k}" ${p.st === k ? 'selected' : ''}>${l}</option>`)
        .join('')}</select>`,
    )}</div></div>`;
}
/** Right-click on a port in the patch view: transceiver, state, delete cable. */
function pcvMenu(e) {
  const end = cvEndOf(e.target);
  if (!end) return;
  e.preventDefault();
  const f = findItem(end.item);
  if (!f) return;
  const c = cableAt(end.item, end.port);
  const items = [['link', 'Signalpfad verfolgen', () => cvShowPath(end)], '-'];
  const set = (props, msg) => () => {
    commit();
    setPortProps(f.item, [end.port], props);
    toast(msg, 'ok');
    renderAll();
    renderCV();
  };
  if (f.item.cat !== 'patch') {
    const pb = portByKey(f.item, end.port);
    if (pb) {
      items.push({
        html: `<div class="ctxhead">${esc(f.item.name)} ${esc(pb.name)} · ${esc(pb.port.form)}</div>`,
        click: () => false,
      });
      for (const t of txFor(pb.port.form))
        items.push([
          pb.port.tx === t ? 'check' : 'circle',
          `${t}${TX_TYPES[t].bo ? ` · Breakout ${TX_TYPES[t].bo.n}×${TX_TYPES[t].bo.speed}G` : ` · ${TX_TYPES[t].speed}G`}`,
          set({ tx: t }, `${pb.name}: ${t}`),
        ]);
      if (pb.port.tx)
        items.push(['x', 'Transceiver entfernen', set({ tx: '' }, `${pb.name}: kein Transceiver`)]);
      items.push('-');
      for (const [k, l] of Object.entries(PORT_ST))
        items.push([
          pb.port.st === k ? 'check' : 'circle',
          `Status: ${l}`,
          set({ st: k }, `${pb.name}: ${l}`),
        ]);
    }
  }
  if (c) {
    if (items.length) items.push('-');
    items.push(['edit', `Kabel ${c.no} bearbeiten`, () => ((PCV.sel = c.id), renderCV())]);
    items.push([
      'trash',
      `Kabel ${c.no} löschen`,
      () => {
        PCV.sel = c.id;
        pcvDelete();
      },
    ]);
  }
  if (items.length) ctxMenu(e.clientX, e.clientY, items, 260, 'cvmenu');
}

/** Shows the signal path of a port in the side panel of the patch view and highlights its cables. */
function cvShowPath(e) {
  const paths = tracePaths(e);
  const cables = new Set(
    paths
      .flat()
      .filter((s) => s.t === 'cable')
      .map((s) => s.cable),
  );
  PCV.path = { start: e, paths, cables };
  PCV.sel = null;
  PCV.first = null;
  renderCV();
}
