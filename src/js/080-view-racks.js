/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – view-racks.js
 * Main rack view: aisles, rows, racks, elevations, in-rack patch graphics.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Renders the main area for the active view. */
function renderMain() {
  const m = $('#main');
  const sc = [m.scrollLeft, m.scrollTop];
  m.classList.toggle('dots', UI.view === 'racks');
  CUR_HL = UI.view === 'racks' && UI.hl && UI.hl.on ? hlFor(UI.hl.a, UI.hl.b, UI.hl.ext) : null;
  CONFL = null;
  if (UI.view === 'racks') {
    const CL = connections();
    CONFL = {};
    for (const r of rackList()) CONFL[r.id] = rackConflicts(r.id, CL).filter((c) => c.state !== 'ack').length;
  }
  if (UI.view === 'racks') m.innerHTML = renderRacksView();
  else if (UI.view === 'floor') m.innerHTML = renderFloor();
  else if (UI.view === 'todos') m.innerHTML = renderTodos();
  else if (UI.view === 'topo') m.innerHTML = renderTopo();
  else m.innerHTML = renderOverview();
  if (UI.view === 'racks' && UI.cableOv) drawCableOverlay();
  m.scrollLeft = sc[0];
  m.scrollTop = sc[1];
}
/** Rack view: aisles, rows and racks. */
function renderRacksView() {
  const z = UI.zoom;
  const oi = S.issues.filter((i) => i.status === 'open').length;
  let h = `<div class="toolbar">
    <div class="seg" id="faceSeg"><button data-f="F" class="${UI.face === 'F' ? 'on' : ''}">Vorderseite</button><button data-f="B" class="${UI.face === 'B' ? 'on' : ''}">Rückseite</button><button data-f="FB" class="${UI.face === 'FB' ? 'on' : ''}">Beide</button></div>
    <button class="btn ghost ${UI.hideGhosts ? '' : 'on'}" data-ghosts title="Gegenseite durchscheinen lassen: Geräte mit voller Bautiefe von der anderen Seite schattiert anzeigen (an/aus)">${ic(UI.hideGhosts ? 'eyeoff' : 'eye')}</button>
    <div class="seg" title="Ist-Zustand oder Zielzustand nach Umzügen/Rückbau"><button data-ph="ist" class="${UI.phase === 'ist' ? 'on' : ''}">Ist</button><button data-ph="ziel" class="${UI.phase === 'ziel' ? 'on' : ''}">${ic('move', 'i', 'width:13px;height:13px')}Ziel</button></div>
    <div class="seg" title="Zoom – auch mit Strg + Mausrad"><button data-z="-">−</button><button data-z="0" id="zoomLbl" style="min-width:56px;justify-content:center" title="Auf 100 % zurücksetzen">${Math.round(z * 100)} %</button><button data-z="+">+</button><button data-z="fit" title="An Breite anpassen">${ic('fill', 'i', 'width:14px;height:14px')}</button></div>
    <button class="btn ghost" data-act="rackOrder" title="Anordnung der Gänge">${ic('aisle')}Anordnung</button>
    ${oi ? `<button class="btn" data-act="wizard" style="color:var(--warn)">${ic('wand')}Import-Assistent · ${oi} offen</button>` : ''}
    ${hlBar()}
    <button class="btn ghost ${UI.cableOv ? 'on' : ''}" data-cov title="Patchkabel im Gestell einblenden (an/aus)">${ic('link')}Kabel</button>
    <span class="grow"></span>
    <button class="btn ghost" data-act="print" title="Gestellblätter drucken / als PDF speichern">${ic('print')}Gestellblatt</button>
  </div><div class="canvas" style="zoom:${z}">`;
  const room = curRoom();
  const VA = viewAisles();
  // "as in the floor plan" orders the aisles of rack rooms; furniture keeps its own order
  const AL =
    UI.rackOrder === 'floor'
      ? [
          ...floorCfg()
            .order.map((id) => VA.find((a) => a.id === id))
            .filter(Boolean),
          ...VA.filter((a) => !floorCfg().order.includes(a.id)),
        ]
      : VA;
  let lastRoom = null;
  for (const a of AL) {
    if (!room && a.room !== lastRoom) {
      lastRoom = a.room;
      const rm = aisleRoom(a);
      h += `<div class="roomhead">${ic(rm?.kind === 'func' ? 'dt_audio' : 'rack')}<h2>${esc(rm?.name || 'Raum')}</h2><span class="meta">${ROOM_KINDS[rm?.kind] || ''}</span></div>`;
    }
    if (isFurn(a)) {
      h += renderFurniture(a);
      continue;
    }
    const sel = UI.sel && UI.sel.t === 'aisle' && UI.sel.id === a.id;
    let e = 0,
      n = 0;
    a.rows.forEach((rw) =>
      rw.rackIds.forEach((id) => {
        const r = S.racks[id];
        if (r) {
          e += rackStats(r, UI.phase).e;
          n++;
        }
      }),
    );
    h += `<section class="aisle ${sel ? 'sel' : ''}" data-aisle="${a.id}">
      <div class="aisle-h" data-act="selAisle"><span class="pill ${a.type}">${a.type === 'warm' ? 'Warmgang' : 'Kaltgang'}</span><h2>${esc(a.name)}</h2><span class="meta">${n} Gestelle · ${fmtKW(e)} kW${UI.phase === 'ziel' ? ' · Zielzustand' : ''}</span></div>`;
    (UI.rackOrder === 'floor' ? rowsDisplayFloor(a) : a.rows).forEach((rw, ri) => {
      if (ri === 1)
        h += `<div class="aisleband ${a.type}">${a.type === 'warm' ? 'Warmgang – Rückseiten der Reihen zeigen hierher' : 'Kaltgang – Vorderseiten der Reihen zeigen hierher'} · ${esc(a.name)}</div>`;
      h += `<div class="rowwrap"><div class="rowlabel">${esc(rw.name)} · Blick von vorne</div><div class="row" data-row="${rw.id}">`;
      // "as in the floor plan": the left/right mirroring of the floor plan reverses the racks of every row
      const mirrorH = UI.rackOrder === 'floor' && (floorCfg().mirror[a.id] || {}).h;
      for (const id of mirrorH ? [...rw.rackIds].reverse() : rw.rackIds) {
        const r = S.racks[id];
        if (r) h += renderRack(r);
      }
      h += `<button class="addrack" data-act="addRack" data-row="${rw.id}">${ic('plus', 'i', 'width:22px;height:22px')}<span>Gestell</span></button></div></div>`;
    });
    h += '</section>';
  }
  if (room && room.kind === 'func')
    h += `<button class="addfurn" data-act="addFurn">${ic('plus', 'i', 'width:22px;height:22px')}<span>Möbel hinzufügen</span><small>Arbeitsplatz, Regietisch, Wandgehäuse … – auch aus Vorlagen</small></button>`;
  else if (!VA.length)
    h += `<div class="empty">Noch keine Gänge angelegt.<br><button class="btn primary" data-act="addAisle" style="margin-top:10px">${ic('plus')}Gang hinzufügen</button></div>`;
  return h + '</div>';
}
/** A piece of furniture (functional room): header with circuits, then its mounting places side by side. */
function renderFurniture(a) {
  const sel = UI.sel && UI.sel.t === 'aisle' && UI.sel.id === a.id;
  const places = a.rows[0].rackIds.map((id) => S.racks[id]).filter(Boolean);
  const e = places.reduce((x, r) => x + rackStats(r, UI.phase).e, 0);
  const cst = furnCircuitStats(a, UI.phase);
  const meters =
    cst.length > 1
      ? `<div class="furncirc">${cst
          .map((x) => {
            const mx = x.c.maxW || 1,
              col = CIRC_COLORS[cst.indexOf(x) % CIRC_COLORS.length];
            const on = UI.circHl && UI.circHl.rack === 'furn:' + a.id && UI.circHl.id === x.c.id;
            return `<div class="meter circ ${on ? 'on' : ''}" data-circ="${esc(x.c.id)}" data-crack="furn:${a.id}" title="Kreis ${esc(x.c.name)}${x.c.src ? ' · ' + esc(x.c.src) : ''}: normal ${fmtW(x.normal)}, bei Ausfall eines anderen Kreises ${fmtW(x.worst)} von ${fmtW(mx)}"><span><i class="cdot" style="background:${col}"></i>${esc(x.c.name)}</span><span class="bar"><i style="width:${Math.min(100, (x.worst / mx) * 100)}%;background:${x.worst > mx ? 'var(--bad)' : col};opacity:.38"></i><i style="width:${Math.min(100, (x.normal / mx) * 100)}%;background:${x.normal > mx ? 'var(--bad)' : col}"></i></span><b>${fmtKW(x.normal)} / ${fmtKW(x.worst)}</b></div>`;
          })
          .join('')}</div>`
      : '';
  let h = `<section class="aisle furn ${sel ? 'sel' : ''}" data-aisle="${a.id}">
    <div class="aisle-h" data-act="selAisle"><span class="pill furn">${esc(a.short || 'AP')}</span><h2>${esc(a.name)}</h2><span class="meta">${places.length} Einbauplätze · ${fmtKW(e)} kW${UI.phase === 'ziel' ? ' · Zielzustand' : ''}</span>${meters}</div>
    <div class="rowwrap"><div class="row" data-row="${a.rows[0].id}">`;
  for (const r of places) h += renderRack(r);
  h += `<button class="addrack" data-act="addPlace" data-furn="${a.id}" data-row="${a.rows[0].id}">${ic('plus', 'i', 'width:22px;height:22px')}<span>Einbauplatz</span></button></div></div></section>`;
  return h;
}
let CONFL = null;
/** Pixel width of a rack. */
function rackPx(r) {
  const extra = Math.max(0, r.width - 60) * 2.2;
  return { chan: Math.round(extra / 2) };
}
/** One rack with header, chips and elevation. */
function renderRack(r, opts = {}) {
  const ph = opts.print ? 'ist' : UI.phase;
  const st = rackStats(r, ph);
  const sel = !opts.print && UI.sel && UI.sel.t === 'rack' && UI.sel.id === r.id;
  const faces = opts.faces || (UI.face === 'FB' ? ['F', 'B'] : [UI.face]);
  const eP = Math.min(100, (st.e / r.maxW) * 100),
    kP = Math.min(100, (st.k / r.maxW) * 100),
    uP = (st.used / r.height) * 100;
  const col = (p) => (p >= 100 ? 'var(--bad)' : p > 85 ? 'var(--warn)' : 'var(--accent)');
  const todos = S.todos.filter((t) => !t.done && t.rack === r.id).length;
  const unpl = ph === 'ziel' ? zielMap()[r.id]?.unplaced.length || 0 : 0;
  // power circuits: one meter per circuit (dark = normal load, light up to the load on failure of another circuit)
  const circ = multiCirc(r) && !isPlace(r) ? circuitStats(r, ph) : null; // places: shown at the furniture
  const circOver = circ && circ.some((x) => x.c.maxW && x.worst > x.c.maxW);
  const circMeters = circ
    ? circ
        .map((x) => {
          const mx = x.c.maxW || r.maxW || 1,
            col = circColor(r, x.c.id);
          const pN = Math.min(100, (x.normal / mx) * 100),
            pW = Math.min(100, (x.worst / mx) * 100);
          const on = UI.circHl && UI.circHl.rack === r.id && UI.circHl.id === x.c.id;
          return `<div class="meter circ ${on ? 'on' : ''}" data-circ="${esc(x.c.id)}" data-crack="${r.id}" title="Kreis ${esc(x.c.name)}${x.c.src ? ' · ' + esc(x.c.src) : ''}: normal ${fmtW(x.normal)}, bei Ausfall eines anderen Kreises ${fmtW(x.worst)} von ${fmtW(mx)} – klicken hebt die Geräte hervor"><span><i class="cdot" style="background:${col}"></i>${esc(x.c.name)}</span><span class="bar"><i style="width:${pW}%;background:${x.worst > mx ? 'var(--bad)' : col};opacity:.38"></i><i style="width:${pN}%;background:${x.normal > mx ? 'var(--bad)' : col}"></i></span><b>${fmtKW(x.normal)} / ${fmtKW(x.worst)}</b></div>`;
        })
        .join('')
    : '';
  const portChips =
    Object.entries(st.ports)
      .map(([c, n]) => `<span class="chip">${n}× ${esc(c.replace(' Duplex', '-D'))}</span>`)
      .join('') + (st.fib ? `<span class="chip">${st.fib} Fasern</span>` : '');
  let h = `<div class="rack ${sel ? 'sel' : ''}" data-rack="${r.id}">
    <div class="rack-h" draggable="${!opts.print}" data-act="selRack">
      <div class="nm">${ic('rack', 'i', 'width:15px;height:15px;color:var(--text3)')}${esc(r.name)}${opts.print ? '' : `<button class="rk-patch" data-cvopen="${r.id}" title="Patchen – Kabel von Port zu Port planen">${ic('link', 'i', 'width:13px;height:13px')}${rackCables(r).length ? `<span>${rackCables(r).length}</span>` : ''}</button>`}</div>
      <div class="fn">${esc(r.func || '—')}</div>
      <div class="dims">${r.form ? `<span class="chip form">${esc(formLabel(r.form))}</span>` : ''}<span class="chip">${r.width}×${r.depth} cm</span><span class="chip">${r.height} HE</span>${CONFL && CONFL[r.id] ? `<span class="chip bad cl" data-rconf="${r.id}" title="Konflikte anzeigen">${ic('link', 'i', 'width:11px;height:11px;vertical-align:-1px')} ${CONFL[r.id]} Gegenstelle${CONFL[r.id] > 1 ? 'n' : ''}</span>` : ''}${st.unknown ? `<span class="chip warn cl" data-rconf="${r.id}">${st.unknown}× ? W</span>` : ''}${st.e > r.maxW || circOver ? `<span class="chip bad cl" data-rconf="${r.id}">Überlast</span>` : ''}${todos ? `<span class="chip warn cl" data-rconf="${r.id}">${todos} offen</span>` : ''}${unpl ? `<span class="chip bad">${unpl} Umzug ohne Platz</span>` : ''}</div>
    </div><div class="rack-b">`;
  for (const f of faces)
    h +=
      f === 'B' && !hasRear(r)
        ? faces.length > 1
          ? ''
          : `<div class="norear">${esc(formLabel(r.form))} – keine Rückseite</div>`
        : renderElev(r, f, faces.length > 1 && hasRear(r), ph);
  h += renderPwr(r, ph);
  h += `</div><div class="rack-f">
      <div class="meter"><span>HE</span><span class="bar"><i style="width:${uP}%;background:${col(uP > 95 ? 90 : 0)}"></i></span><b>${st.used}/${r.height}</b></div>
      ${
        circ
          ? `<div class="meter"><span>${ic('bolt', 'i', 'width:11px;height:11px;vertical-align:-1px')} Elektro</span><span class="bar" style="visibility:hidden"></span><b>${fmtW(st.e)}</b></div>${circMeters}<div class="circleg">kW normal / bei Ausfall eines Kreises</div>`
          : `<div class="meter"><span>${ic('bolt', 'i', 'width:11px;height:11px;vertical-align:-1px')} Elektro</span><span class="bar"><i style="width:${eP}%;background:${col((st.e / r.maxW) * 100)}"></i></span><b>${fmtW(st.e)}</b></div>`
      }
      <div class="meter"><span>${ic('snow', 'i', 'width:11px;height:11px;vertical-align:-1px')} Klima</span><span class="bar"><i style="width:${kP}%;background:${st.k > r.maxW ? 'var(--bad)' : 'var(--cold)'}"></i></span><b>${fmtW(st.k)}</b></div>
      ${portChips ? `<div class="dims">${portChips}</div>` : ''}
    </div></div>`;
  return h;
}
/** CSS class for a patch target (ok, mismatch, unknown). */
/** Target text as shown on a device: external areas get an arrow. */
const tgtDisp = (t) => (isExtTarget(t) ? '↗ ' + t : t);
/** Tooltip of a target on a device. */
const tgtHint = (t) =>
  !t
    ? ''
    : isExtTarget(t)
      ? 'Extern: ' + t
      : resolveRack(t)
        ? t
        : t + ' – Gestell im Geräteraum, noch nicht im Plan';
function tgtCls(t) {
  if (!t) return '';
  if (resolveRack(t)) return '';
  return looksRack(t) ? 'notin' : 'ext';
}
/** Groups equal neighbouring segments for compact display. */
function groupSegs(segs, from, to) {
  // aufeinanderfolgende Slots gleichen Ziels
  const g = [];
  for (let i = from; i < to; i++) {
    const s = segs[i] || { conn: '' };
    const key = s.conn ? s.target || '' : '\u0000' + i;
    const last = g[g.length - 1];
    if (last && last.key === key && s.conn) last.n++;
    else g.push({ key, start: i - from, n: 1, t: s.conn ? s.target || '' : '' });
  }
  return g;
}
/** Small patch panel graphic inside the rack. */
function patchHtml(it, face) {
  const segs = it.segs || [];
  const hs = CUR_HL ? CUR_HL.slots.get(it.id) : null;
  const md = (it.media || '').includes('OM3') ? ' om3' : (it.media || '').includes('OM4') ? ' om4' : '';
  if (it.panel === 'block') {
    let out = '';
    for (let row = 0; row < it.h; row++) {
      const from = row * 8,
        to = from + 8;
      let g = '';
      for (const grp of groupSegs(segs, from, to))
        if (grp.t)
          g += `<span class="zl ${tgtCls(grp.t)}" style="grid-row:1;grid-column:${grp.start + 1} / span ${grp.n}" title="${esc(tgtHint(grp.t))}">${esc(tgtDisp(grp.t))}</span>`;
      for (let i = from; i < to; i++) {
        const s = segs[i] || { conn: '' };
        g += `<div data-seg="${i}" class="zb ${s.conn || 'e'} ${hs && hs.has(i) ? 'hl' : ''} ${segBad(it, s) ? 'stbad' : ''}" style="grid-column:${i - from + 1}" title="Block ${i + 1}${s.conn ? ': ' + s.conn + (s.target ? ' → ' + esc(s.target) : '') : ' (leer)'}">${'<i></i>'.repeat(6)}</div>`;
      }
      out += `<div class="blk">${g}</div>`;
    }
    return `<div class="pp${md}">${out}</div>`;
  }
  if (it.panel === 'breakout') {
    const rear = face === 'rear';
    let out = '';
    for (let row = 0; row < it.h; row++) {
      const from = row * 4,
        to = from + 4;
      let g = '';
      for (const grp of groupSegs(segs, from, to))
        if (grp.t)
          g += `<span class="zl ${tgtCls(grp.t)}" style="grid-row:1;grid-column:${grp.start + 1} / span ${grp.n}" title="${esc(tgtHint(grp.t))}">${esc(tgtDisp(grp.t))}</span>`;
      for (let i = from; i < to; i++) {
        const s = segs[i] || {};
        g += `<div data-seg="${i}" class="fc ${rear ? 'rear' : ''} ${s.conn ? '' : 'e'} ${hs && hs.has(i) ? 'hl' : ''} ${s.conn && segBad(it, s) ? 'stbad' : ''}" style="grid-column:${i - from + 1}" title="Kassette ${i + 1}${s.conn ? (rear ? ': 3× MPO8' : ': 12× LCDU') + (s.target ? ' → ' + esc(s.target) : '') : ' (leer)'}">${'<i></i>'.repeat(rear ? 3 : 12)}</div>`;
      }
      out += `<div class="brk">${g}</div>`;
    }
    return `<div class="pp${md}">${out}</div>`;
  }
  // Generic patch panel
  const used = segs.filter((s) => s.conn && +s.n > 0);
  if (!used.length) return '';
  const total = used.reduce((a, s) => a + (+s.n || 0), 0);
  const twoRows = total > 24 || it.h > 1;
  let g = '';
  segs.forEach((s, si) => {
    if (!(s.conn && +s.n > 0)) return;
    const n = Math.min(+s.n || 0, 96);
    const cols = twoRows ? Math.ceil(n / 2) : n;
    g += `<div data-seg="${si}" class="dg ${hs && hs.has(si) ? 'hl' : ''} ${segBad(it, s) ? 'stbad' : ''}">${s.target ? `<span class="gl ${tgtCls(s.target)}" title="${esc(tgtHint(s.target))}">${esc(tgtDisp(s.target))}</span>` : `<span class="gl" style="border-color:transparent">&nbsp;</span>`}<div class="dp ${s.conn}" style="grid-template-columns:repeat(${cols},${s.conn === 'MPO' ? 8 : s.conn === 'SCDU' ? 5 : 4}px)" title="${n}× ${esc(CONN[s.conn]?.l || s.conn)}${s.target ? ' → ' + esc(s.target) : ''}">${'<i></i>'.repeat(n)}</div></div>`;
  });
  return `<div class="pp${md}"><div class="dw">${g}</div></div>`;
}
/** True if a circuit of this rack is highlighted and the item has no supply on it (it is dimmed). */
function circDim(r, it, mode) {
  const h = UI.circHl;
  if (!h || mode === 'ghost') return false;
  if (h.rack !== r.id && !(isPlace(r) && h.rack === 'furn:' + rackAisle(r)?.id)) return false;
  if (it.elec == null || it.cat === 'blank' || it.cat === 'patch' || it.cat === 'cable') return true;
  return !psusOf(it, r).some((p) => p.c === h.id);
}
/** Rack elevation (front or rear) with all items. */
function renderElev(r, face, showLbl, ph) {
  const { chan } = rackPx(r);
  const H = r.height;
  let rail = '';
  for (let u = H; u >= 1; u--) rail += `<div>${u}</div>`;
  let devs = '';
  const hiQ = (UI.hilite || '').toLowerCase();
  const todoSet = new Set(S.todos.filter((t) => !t.done && t.item).map((t) => t.item));
  for (const v of viewItems(r, ph)) {
    const it = v.it;
    let mode;
    if (v.side === face) mode = 'solid';
    else if (it.full) mode = it.cat === 'patch' && it.panel === 'breakout' ? 'rear' : 'ghost';
    else continue;
    if (mode === 'ghost' && UI.hideGhosts) continue;
    const top = H - (v.u + v.h - 1);
    const c = itemColor(it);
    let half = v.half;
    if (half && face === 'B') half = mirrorPos(half);
    const sel = isSel(it.id);
    const hit = hiQ && (it.name + ' ' + it.type).toLowerCase().includes(hiQ);
    const cls = [
      'dev',
      half ? 'half ' + half : '',
      it.frame && mode === 'solid' ? 'isframe' : '',
      mode === 'ghost' ? 'ghost' : '',
      mode === 'rear' ? 'rearface' : '',
      it.status === 'reserve' ? 'reserve' : '',
      it.status === 'rueckbau' ? 'rueckbau' : '',
      it.cat === 'cable' ? 'cable' : '',
      it.cat === 'blank' ? 'blank' + (S.settings.blankStyle === 'transparent' ? ' transparent' : '') : '',
      sel ? 'sel' : '',
      hit ? 'hit' : '',
      v.incoming ? 'incoming' : '',
      v.unsure ? 'unsure' : '',
      CUR_HL && CUR_HL.items.has(it.id) ? 'hlpanel' : '',
      circDim(r, it, mode) ? 'circdim' : '',
      mode === 'solid' && !half && isFaceDev(it) && UI.zoom >= FACE_ZOOM ? 'faceon' : '',
    ].join(' ');
    const isPatch = it.cat === 'patch' && !half && (mode === 'solid' || mode === 'rear');
    const sub = it.cat === 'patch' ? (it.subShow === 'label' && it.type ? it.type : patchShort(it)) : it.type;
    let inner_ = `<div class="dtx"><div class="dn">${esc(it.name)}</div>${sub && it.cat !== 'cable' && (it.h > 1 || !isPatch || true) ? `<div class="dt">${esc(sub)}</div>` : ''}</div>`;
    // switches show their real front panel from a certain zoom on
    const showFace = mode === 'solid' && !half && isFaceDev(it) && UI.zoom >= FACE_ZOOM;
    if (showFace) inner_ = faceplateSvg(it);
    else if (isPatch) inner_ += patchHtml(it, mode === 'rear' ? 'rear' : 'front');
    else if (it.frame && mode === 'solid') inner_ += frameHtml(it, ph !== 'ziel');
    else if (mode === 'solid' && nicsOf(it).length) inner_ += nicStrip(it);
    else if (mode === 'solid' && ACTIVE.has(it.cat) && it.status !== 'reserve')
      inner_ += `<div class="leds"><i></i><i class="${it.cat === 'network' ? 'b' : ''}"></i></div>`;
    if (
      mode === 'solid' &&
      multiCirc(r) &&
      it.elec != null &&
      !it.card &&
      it.cat !== 'blank' &&
      it.cat !== 'patch'
    )
      inner_ += `<span class="psud" title="Netzteile: ${esc(psuText(it, r))}">${psusOf(it, r)
        .map((p) => `<i style="background:${circColor(r, p.c)}"></i>`)
        .join('')}</span>`;
    if (it.status === 'umzug' && !v.incoming && mode !== 'ghost')
      inner_ += `<span class="mv" title="Umzug geplant">→ ${esc(it.moveTo || '?')}</span>`;
    if (v.incoming && mode !== 'ghost')
      inner_ += `<span class="mv" title="Umzug aus ${esc(v.from.name)}${v.unsure ? ' – Position automatisch gewählt' : ''}">← ${esc(shortRack(v.from))}</span>`;
    if (mode === 'ghost') inner_ += `<span class="sidebadge">${it.side === 'F' ? 'V' : 'R'}</span>`;
    if (mode === 'rear') inner_ += `<span class="sidebadge">MPO</span>`;
    if (it.isNew && it.cat !== 'blank' && mode !== 'ghost')
      inner_ += `<span class="newtag" title="Neu in der Planung">NEU</span>`;
    if (todoSet.has(it.id)) inner_ += `<span class="tdot" title="Offener Punkt"></span>`;
    if (exhaustFront(it) && mode === 'solid')
      inner_ += `<span class="warnico" title="Abluft zur Vorderseite">${ic('warn', 'i', 'width:11px;height:11px')}</span>`;
    const drag = mode === 'solid' && ph !== 'ziel';
    devs += `<div class="${cls}" draggable="${drag}" data-item="${it.id}" style="--c:${c};top:calc(var(--he)*${top});height:calc(var(--he)*${v.h} - 1px)" title="${esc(it.name)}${sub ? ' – ' + esc(sub) : ''}&#10;HE ${v.u}${v.h > 1 ? '–' + (v.u + v.h - 1) : ''} · ${it.side === 'F' ? 'Vorderseite' : 'Rückseite'}${it.elec != null ? '&#10;' + fmtW(it.elec) : ''}">${inner_}</div>`;
  }
  return `<div class="elev">${showLbl ? `<div class="sidelbl">${face === 'F' ? 'Vorne' : 'Hinten'}</div>` : ''}<div class="frame">
    ${chan ? `<div class="chan" style="width:${chan}px"></div>` : ''}<div class="rail">${rail}</div>
    <div class="bay ${CUR_HL ? 'dim' : ''}" data-bay="${r.id}" data-face="${face}" style="width:var(--bayw);height:calc(var(--he)*${H})">${devs}</div>
    <div class="rail r">${rail}</div>${chan ? `<div class="chan" style="width:${chan}px"></div>` : ''}</div></div>`;
}
/** Power column next to a rack. */
function renderPwr(r, ph) {
  let h = `<div class="pwr" style="height:calc(var(--he)*${r.height})">`;
  const rows = {};
  for (const v of viewItems(r, ph)) {
    const it = v.it;
    if (it.cat === 'cable' || it.cat === 'blank' || it.cat === 'patch') continue;
    if (it.elec == null && it.klimaAuto && !ACTIVE.has(it.cat)) continue;
    const key = v.u + '_' + v.h;
    (rows[key] = rows[key] || []).push(v);
  }
  for (const list of Object.values(rows)) {
    const v = list[0];
    const top = r.height - (v.u + v.h - 1);
    let e = 0,
      k = 0,
      unk = false;
    for (const x of list) {
      if (x.it.elec == null) unk = true;
      else e += x.it.elec;
      const kk = klimaOf(x.it);
      if (kk != null) k += kk;
    }
    const src = list.map((x) => x.it.src).filter(Boolean)[0];
    h += `<div class="pv ${unk && !e ? 'unk' : ''}" style="top:calc(var(--he)*${top});height:calc(var(--he)*${Math.max(v.h, 1)})" title="Elektro / Klima${src ? ' · ' + SRC[src] : ''}"><span class="e">${unk && !e ? '? W' : fmtW(e)}</span><span class="k">${k ? fmtW(k) : ''}</span></div>`;
  }
  return h + '</div>';
}
