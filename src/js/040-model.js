/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – model.js
 * Model helpers: rack lookup, placement/collision checks, power, patch counts, connections, validation.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** All racks in display order (aisle → row → position). */
const rackList = () =>
  S.aisles.flatMap((a) => a.rows.flatMap((rw) => rw.rackIds.map((id) => S.racks[id]).filter(Boolean)));
/** Two-digit rack number derived from its name. */
const rackNo = (r) => {
  const m = String(r.name).match(/(\d+)/);
  return m ? +m[1] : 1e9;
};
/** Aisle and row containing a rack. */
function rackLoc(rackId) {
  for (const a of S.aisles)
    for (const [ri, rw] of a.rows.entries()) {
      const i = rw.rackIds.indexOf(rackId);
      if (i >= 0) return { aisle: a, row: rw, rowIdx: ri, idx: i };
    }
  return null;
}
/** Finds an item and its rack by item id. */
function findItem(id) {
  for (const r of Object.values(S.racks)) {
    const it = r.items.find((x) => x.id === id);
    if (it) return { rack: r, item: it };
  }
  return null;
}
/** Resolves UI.sel into the selected objects (rack, item, card, aisle, door). */
function resolveSel() {
  const s = UI.sel;
  if (!s) return null;
  if (s.t === 'item') return findItem(s.id);
  if (s.t === 'card') {
    const f = findItem(s.id);
    if (!f || !f.item.frame || !f.item.cards[s.slot]) return null;
    return { ...f, card: f.item.cards[s.slot], slot: s.slot };
  }
  if (s.t === 'rack') return S.racks[s.id] ? { rack: S.racks[s.id] } : null;
  if (s.t === 'aisle') {
    const a = S.aisles.find((a) => a.id === s.id);
    return a ? { aisle: a } : null;
  }
  if (s.t === 'door') {
    const d = (S.floor?.doors || []).find((d) => d.id === s.id);
    return d ? { door: d } : null;
  }
  return null;
}
/** Finds a rack by free text (name, number or "G01" style). */
function resolveRack(t) {
  t = String(t || '').trim();
  if (!t) return null;
  // "Raum · Platz": a rack or mounting place in a named room of this project
  const parts = t.split(/\s+·\s+/);
  if (parts.length > 1) {
    const room = (S.rooms || []).find((r) => r.name.trim().toLowerCase() === parts[0].toLowerCase());
    if (!room) return null;
    const xr = parts.slice(1).join(' · ');
    const list = roomRacks(room.id);
    const m = room.kind === 'rack' && xr.match(/^(?:G(?:estell)?|Rack)\s*0*(\d+)\b/i);
    if (m) return list.find((r) => rackNo(r) === +m[1]) || null;
    return list.find((r) => r.name.toLowerCase() === xr.toLowerCase()) || null;
  }
  // G-numbers ("G03") are racks of the rack rooms; other names are looked up everywhere
  const m = t.match(/^(?:G(?:estell)?|Rack)\s*0*(\d+)\b/i);
  if (m) return rackRoomRacks().find((r) => rackNo(r) === +m[1]) || null;
  return rackList().find((r) => r.name.toLowerCase() === t.toLowerCase()) || null;
}
/** True if a text looks like a rack reference. */
const looksRack = (t) => /^(?:G(?:estell)?|Rack)\s*\d+\b/i.test(String(t || '').trim());
/** Target text of an external patch target: "Raum" or "Raum · Gestell" (empty without room). */
const composeExt = (sg) => {
  const room = String(sg.room || '').trim(),
    xr = String(sg.xr || '').trim();
  return room ? room + (xr ? ' · ' + xr : '') : '';
};
/**
 * Keeps the internal/external state of a patch segment in step with its target text.
 * Internal: target is a rack of this equipment room ("G03"). External: sg.ext with sg.room (+ sg.xr = rack there);
 * target holds the composed text "Raum · Gestell", so all lists, checks and the Excel use one string.
 * Targets set elsewhere (import, connection wizard, patch view) are classified by their text.
 */
function normSegTarget(sg) {
  if (!sg) return sg;
  const t = String(sg.target || '').trim();
  if (sg.ext) {
    if (t && t !== composeExt(sg)) {
      if (looksRack(t)) sg.ext = false;
      else {
        const [room, ...rest] = t.split(/\s+·\s+/);
        sg.room = room;
        sg.xr = rest.join(' · ');
      }
    }
  } else if (t && !looksRack(t)) {
    sg.ext = true;
    const [room, ...rest] = t.split(/\s+·\s+/);
    sg.room = room;
    sg.xr = rest.join(' · ');
  } else sg.ext = false;
  if (sg.ext) sg.target = composeExt(sg);
  return sg;
}
/** True if a target text points outside the equipment room (external area). */
const isExtTarget = (t) => !!String(t || '').trim() && !looksRack(t);
/** Short rack label, e.g. "G01". */
const shortRack = (r) =>
  isPlace(r)
    ? (rackRoom(r)?.name ? rackRoom(r).name + ' · ' : '') + r.name
    : 'G' + String(rackNo(r)).padStart(2, '0');
/** Cooling load of an item (explicit or factor × electrical). */
const klimaOf = (it) =>
  it.klimaAuto ? (it.elec == null ? null : it.elec * S.settings.klimaFactor) : it.klima;

// Patch panels
/** Port and fibre counts per segment of a patch panel. */
function segParts(it) {
  // je belegtem Segment: {target, counts:{label:n}, fibers}
  if (it.cat !== 'patch') return [];
  const out = [];
  for (const s of it.segs || []) {
    if (!s.conn) continue;
    if (it.panel === 'breakout') {
      out.push({ target: s.target || '', counts: { 'LC Duplex': 12, MPO8: 3 }, fibers: 24 });
      continue;
    }
    const c = CONN[s.conn] || CONN.LCDU;
    const n = it.panel === 'block' ? 6 : +s.n || 0;
    out.push({ target: s.target || '', counts: { [c.l]: n }, fibers: n * c.f });
  }
  return out;
}
/** Port totals per connector type of a patch panel. */
function portsOf(it) {
  const p = {};
  for (const s of segParts(it)) for (const [k, v] of Object.entries(s.counts)) p[k] = (p[k] || 0) + v;
  return p;
}
/** Single-mode fibre count of a patch panel. */
const fibersOf = (it) => segParts(it).reduce((a, s) => a + s.fibers, 0);
/** Long patch panel description (used in Excel). */
function patchDesc(it) {
  if (it.cat !== 'patch') return it.type || '';
  const segs = (it.segs || []).filter((s) => s.conn);
  if (it.panel === 'breakout') {
    const c = segs.length;
    return c ? `${panelName('breakout')} ${c * 3}x MPO (${c * 12}x LCDU)` : `${panelName('breakout')} (leer)`;
  }
  const groups = [];
  for (const s of segs) {
    const n = it.panel === 'block' ? 6 : +s.n || 0;
    const g = groups[groups.length - 1];
    if (g && g.c === s.conn && it.panel === 'block') g.n += n;
    else groups.push({ c: s.conn, n });
  }
  const f = fibersOf(it);
  const pre = panelName(it.panel);
  return groups.length
    ? `${pre} ${groups.map((g) => g.n + 'x ' + g.c).join(' / ')}${f ? ` (${f} Fasern)` : ''}`
    : pre + ' (leer)';
}
/**
 * Display name of a patch panel type in this project: the label from Settings → "Bauarten & Kürzel",
 * otherwise the first import abbreviation, otherwise the full built-in name.
 */
function panelName(k) {
  const l = S && S.settings && S.settings.panelLabels && String(S.settings.panelLabels[k] || '').trim();
  return l || aliasList(k)[0] || PANELS[k] || PANELS.generic;
}
/** Short variant for the small in-rack labels (own label/abbreviation, else a short built-in word). */
function panelShort(k) {
  const own = panelName(k);
  return own !== PANELS[k] ? own : PANELS_SHORT[k] || PANELS_SHORT.generic;
}
/** Short patch panel summary for the rack view. */
function patchShort(it) {
  const p = portsOf(it);
  const parts = Object.entries(p)
    .filter(([k]) => k !== 'MPO8')
    .map(([k, v]) => v + '× ' + k.replace(' Duplex', '-D'));
  if (it.panel === 'block') {
    const used = (it.segs || []).filter((s) => s.conn).length;
    return `${panelShort('block')} ${used}/${8 * it.h}` + (parts.length ? ' · ' + parts.join(' · ') : '');
  }
  if (it.panel === 'breakout') {
    const used = (it.segs || []).filter((s) => s.conn).length;
    return `${panelShort('breakout')} ${used}/${4 * it.h} Kass.` + (used ? ` · ${used * 3}× MPO8` : '');
  }
  return panelShort('generic') + (parts.length ? ' · ' + parts.join(' · ') : '');
}

/* ---- Current vs. target view (planned moves) ---- */
/** True if two items occupy the same rack space (height, side, width). */
function occ(a, b) {
  const v = a.u <= b.u + b.h - 1 && b.u <= a.u + a.h - 1;
  if (!v) return false;
  const d = a.full || b.full || a.side === b.side;
  if (!d) return false;
  const x = wspan(a.half),
    y = wspan(b.half);
  return x[0] < y[1] && y[0] < x[1];
}
/** True if an item occupies a given rack unit on a given face. */
const occupies = (a, b) => occ(a, b);
/** Collision test against a list of items. */
function fitsList(list, cand, H) {
  if (cand.u < 1 || cand.u + cand.h - 1 > H) return false;
  return !list.some((o) => o.id !== cand.id && occ(cand, o));
}
/** True if an item can be placed in a rack without collisions. */
function fits(rack, cand, ignoreId) {
  return fitsList(
    rack.items.filter((o) => o.id !== ignoreId),
    cand,
    rack.height,
  );
}
/** First free position for an item in a list of items. */
function firstFreeList(list, proto, H, side) {
  for (let u = H - proto.h + 1; u >= 1; u--)
    for (const half of proto.half ? (isThird(proto.half) ? ['T1', 'T2', 'T3'] : ['L', 'R']) : [null]) {
      const c = { ...proto, u, side: side || proto.side || 'F', half };
      if (fitsList(list, c, H)) return c;
    }
  return null;
}
/** First free position for an item in a rack (top to bottom). */
function firstFree(rack, proto, side) {
  return firstFreeList(rack.items, proto, rack.height, side);
}
let _zielCache = null;
/** Target ("Ziel") layout after planned moves. */
function zielMap() {
  if (_zielCache) return _zielCache;
  const m = {};
  for (const r of rackList())
    m[r.id] = {
      list: r.items
        .filter((it) => it.status !== 'rueckbau' && !(it.status === 'umzug' && resolveRack(it.moveTo)))
        .map((it) => ({ it, u: it.u, side: it.side, half: it.half, h: it.h, full: it.full, id: it.id })),
      unplaced: [],
    };
  for (const r of rackList())
    for (const it of r.items) {
      if (it.status !== 'umzug') continue;
      const t = resolveRack(it.moveTo);
      if (!t) continue;
      const L = m[t.id];
      let pos = null;
      if (it.moveU) {
        const c = { id: it.id, u: it.moveU, h: it.h, side: it.side, half: it.half, full: it.full };
        if (fitsList(L.list, c, t.height)) pos = c;
      }
      let unsure = false;
      if (!pos) {
        pos = firstFreeList(
          L.list,
          { id: it.id, h: it.h, side: it.side, half: it.half, full: it.full },
          t.height,
          it.side,
        );
        unsure = true;
      }
      if (pos)
        L.list.push({
          it,
          u: pos.u,
          side: pos.side,
          half: pos.half,
          h: it.h,
          full: it.full,
          id: it.id,
          incoming: true,
          from: r,
          unsure: unsure && !it.moveU ? true : unsure,
        });
      else L.unplaced.push({ it, from: r });
    }
  _zielCache = m;
  return m;
}
/** Items to draw for the current phase (current state or target state). */
function viewItems(r, phase) {
  phase = phase || 'ist';
  if (phase === 'ziel') return zielMap()[r.id]?.list || [];
  return r.items.map((it) => ({
    it,
    u: it.u,
    side: it.side,
    half: it.half,
    h: it.h,
    full: it.full,
    id: it.id,
  }));
}
/** Power, cooling and height usage of a rack. */
function rackStats(r, phase) {
  let e = 0,
    k = 0,
    used = new Set(),
    unknown = 0,
    ports = {},
    fib = 0;
  for (const v of viewItems(r, phase)) {
    const it = v.it;
    if (it.elec != null) e += it.elec;
    const kk = klimaOf(it);
    if (kk != null) k += kk;
    if (
      it.elec == null &&
      (it.klimaAuto || it.klima == null) &&
      ACTIVE.has(it.cat) &&
      it.status !== 'reserve'
    )
      unknown++;
    for (let u = v.u; u < v.u + v.h; u++) used.add(u);
    for (const [c, n] of Object.entries(portsOf(it))) ports[c] = (ports[c] || 0) + n;
    fib += fibersOf(it);
  }
  return { e, k, used: used.size, free: r.height - used.size, unknown, ports, fib };
}
/** True if an item blows its exhaust towards the front. */
function exhaustFront(it) {
  if (it.airflow === 'f2b') return it.side === 'B';
  if (it.airflow === 'b2f') return it.side === 'F';
  return false;
}
/** Increases rack height (new units are added at the bottom). */
function growRack(r, newH, where) {
  // Höhe ändern; unten: Netz-AP/PDU bleiben auf den untersten HE
  newH = Math.round(newH);
  if (!(newH >= 1 && newH <= 60)) return 'Ungültige Höhe';
  const delta = newH - r.height;
  if (!delta) return null;
  const moves = {};
  if (where === 'bottom') {
    const pinned = new Set();
    let top = 0,
      found = true;
    while (found) {
      found = false;
      for (const it of r.items)
        if (it.cat === 'power' && !pinned.has(it.id) && it.u === top + 1) {
          pinned.add(it.id);
          top = Math.max(top, it.u + it.h - 1);
          found = true;
        }
    }
    for (const it of r.items) moves[it.id] = pinned.has(it.id) ? it.u : it.u + delta;
  } else for (const it of r.items) moves[it.id] = it.u;
  const test = r.items.map((it) => ({ ...it, u: moves[it.id] }));
  for (const t of test) {
    if (t.u < 1 || t.u + t.h - 1 > newH) return 'Geräte passen nicht in die neue Höhe';
    if (test.some((o) => o.id !== t.id && occ(t, o))) return 'Geräte würden sich überlappen';
  }
  r.items.forEach((it) => (it.u = moves[it.id]));
  r.height = newH;
  return null;
}

/* ---- Connections and counterparts ---- */
/** All rack-to-rack patch connections with their consistency state. */
function connections() {
  const map = new Map();
  for (const A of rackList())
    for (const it of A.items) {
      if (it.status === 'rueckbau') continue;
      for (const s of segParts(it)) {
        const t = s.target.trim();
        if (!t) continue;
        const B = resolveRack(t);
        const key = A.id + '|' + (B ? B.id : 'x:' + t.toLowerCase());
        let c = map.get(key);
        if (!c) {
          c = {
            a: A.id,
            b: B ? B.id : null,
            target: B ? shortRack(B) : t,
            dangling: !B && looksRack(t),
            counts: {},
            fibers: 0,
            items: new Set(),
          };
          map.set(key, c);
        }
        for (const [k, v] of Object.entries(s.counts)) c.counts[k] = (c.counts[k] || 0) + v;
        c.fibers += s.fibers;
        c.items.add(it.id);
      }
    }
  const list = [...map.values()];
  for (const c of list) {
    if (!c.b) {
      c.state = c.dangling ? 'dangling' : 'ext';
      continue;
    }
    const rev = map.get(c.b + '|' + c.a);
    if (!rev) {
      c.state = 'missing';
      continue;
    }
    const keys = new Set([...Object.keys(c.counts), ...Object.keys(rev.counts)]);
    const diff = [...keys].filter((k) => (c.counts[k] || 0) !== (rev.counts[k] || 0));
    c.state = diff.length ? 'diff' : 'ok';
    c.rev = rev;
  }
  for (const c of list) {
    if ((c.state === 'diff' || c.state === 'missing') && c.b) {
      const ak = S.connAck && S.connAck[connKeyOf(c.a, c.b)];
      if (ak && ak.sig === sigOf(c.a, c.b)) c.state = 'ack';
    }
  }
  return list;
}
/** Readable summary of port counts. */
const countsTxt = (c) =>
  Object.entries(c)
    .map(([k, v]) => `${v}× ${k}`)
    .join(', ') || '–';

/* ---- Validation ---- */
/** Plan validation: overload, collisions, inconsistent counterparts, missing values, ... */
function checks() {
  const W = [];
  const furnSeen = new Set(); // furniture circuits are checked once, not per mounting place
  _zielCache = null;
  for (const r of rackList()) {
    const st = rackStats(r);
    if (st.e > r.maxW)
      W.push({
        lvl: 'bad',
        rack: r.id,
        t: `${r.name}: Elektro ${fmtW(st.e)} über Grenzwert ${fmtW(r.maxW)}`,
      });
    else if (st.e > r.maxW * 0.85)
      W.push({ lvl: 'warn', rack: r.id, t: `${r.name}: Elektro ${fmtW(st.e)} – über 85 % des Grenzwerts` });
    if (st.k > r.maxW)
      W.push({
        lvl: 'bad',
        rack: r.id,
        t: `${r.name}: Klimalast ${fmtW(st.k)} über Grenzwert ${fmtW(r.maxW)}`,
      });
    // power circuits: the load on failure of another circuit must stay below the circuit's limit
    const furn = isPlace(r) ? rackAisle(r) : null;
    let doCirc = multiCirc(r);
    if (doCirc && furn) {
      if (furnSeen.has(furn.id)) doCirc = false;
      else furnSeen.add(furn.id);
    }
    if (doCirc)
      for (const x of circuitStats(r))
        if (x.c.maxW && x.worst > x.c.maxW)
          W.push({
            lvl: 'bad',
            rack: r.id,
            t: `${furn ? furn.name : r.name}: Kreis ${x.c.name} trägt bei Ausfall eines anderen Kreises ${fmtW(x.worst)} – über Grenzwert ${fmtW(x.c.maxW)}`,
          });
        else if (x.c.maxW && x.worst > x.c.maxW * 0.85)
          W.push({
            lvl: 'warn',
            rack: r.id,
            t: `${furn ? furn.name : r.name}: Kreis ${x.c.name} bei Ausfall ${fmtW(x.worst)} – über 85 % des Grenzwerts`,
          });
    if (!hasRear(r))
      for (const it of rearOnly(r))
        W.push({
          lvl: 'bad',
          rack: r.id,
          item: it.id,
          t: `${it.name}: hinten montiert, ${r.name} (${formLabel(r.form)}) hat keine Rückseite – nach vorne setzen`,
        });
    for (const it of r.items) {
      if (it.u < 1 || it.u + it.h - 1 > r.height)
        W.push({
          lvl: 'bad',
          rack: r.id,
          item: it.id,
          t: `${it.name} ragt über das Gestell hinaus (${r.name})`,
        });
      if (r.items.some((o) => o.id !== it.id && occ(it, o) && o.id < it.id))
        W.push({
          lvl: 'bad',
          rack: r.id,
          item: it.id,
          t: `${it.name} überlappt mit einem anderen Gerät (${r.name})`,
        });
      if (
        ACTIVE.has(it.cat) &&
        it.elec == null &&
        (it.klimaAuto || it.klima == null) &&
        it.status !== 'reserve'
      )
        W.push({
          lvl: 'warn',
          rack: r.id,
          item: it.id,
          t: `${it.name}: Leistungsaufnahme fehlt (${r.name})`,
        });
      if (exhaustFront(it))
        W.push({
          lvl: 'warn',
          rack: r.id,
          item: it.id,
          t: `${it.name}: Abluft zeigt zur Gestell-Vorderseite (Warmgang-Prinzip) – Luftstrom prüfen (${r.name})`,
        });
      if (
        it.cat === 'patch' &&
        it.panel === 'block' &&
        (it.segs || []).filter((s) => s.conn).length > 8 * it.h
      )
        W.push({
          lvl: 'bad',
          rack: r.id,
          item: it.id,
          t: `${it.name}: mehr Blöcke als Steckplätze (${r.name})`,
        });
      if (!['patch', 'cable', 'blank'].includes(it.cat)) {
        const tp = tplOfItem(it);
        const want = tp ? tplPsuN(tp) : 1,
          have = psusOf(it, r).length;
        if (want > have)
          W.push({
            lvl: 'warn',
            rack: r.id,
            item: it.id,
            t: `${it.name}: ${have} Netzteil${have === 1 ? '' : 'e'}, Vorlage „${tp.name}“ sieht ${want} vor (${r.name})`,
          });
      }
      if (it.status === 'umzug' && !resolveRack(it.moveTo))
        W.push({
          lvl: 'warn',
          rack: r.id,
          item: it.id,
          t: `${it.name}: Umzugsziel „${it.moveTo || '–'}“ ist kein bekanntes Gestell (${r.name})`,
        });
    }
  }
  const zm = zielMap();
  for (const [rid, z] of Object.entries(zm))
    for (const u of z.unplaced)
      W.push({
        lvl: 'warn',
        rack: u.from.id,
        item: u.it.id,
        t: `${u.it.name}: Umzug nach ${S.racks[rid].name} – dort ist kein Platz (${u.it.h} HE)`,
      });
  for (const c of connections()) {
    const A = S.racks[c.a];
    if (c.state === 'missing')
      W.push({
        lvl: 'warn',
        kind: 'conn',
        rack: c.a,
        t: `Gegenstelle fehlt: ${A.name} → ${c.target} (${countsTxt(c.counts)}), aber ${c.target} hat keine Blöcke/Ports zu ${shortRack(A)}`,
      });
    else if (c.state === 'diff' && c.a < c.b)
      W.push({
        lvl: 'warn',
        kind: 'conn',
        rack: c.a,
        t: `Gegenstelle abweichend: ${A.name} → ${c.target}: ${countsTxt(c.counts)} · ${c.target} → ${shortRack(A)}: ${countsTxt(c.rev.counts)}`,
      });
    else if (c.state === 'dangling')
      W.push({
        lvl: 'warn',
        kind: 'conn',
        rack: c.a,
        t: `${A.name}: Ziel „${c.target}“ ist ein Gestell im Geräteraum, das noch nicht im Plan ist`,
      });
  }
  W.push(...cableChecks());
  return W;
}
