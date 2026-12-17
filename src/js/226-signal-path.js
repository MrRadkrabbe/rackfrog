/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – signal-path.js
 * Follows a signal from a port: patch cable → patch panel → fixed cabling (segment target, 1:1 by order of the
 * segments towards each other and by port) → patch panel in the other rack → patch cable … and through breakout
 * cassettes (LC lane ↔ MPO group). A breakout optic on a switch port gives one path per lane (Eth1/49/1 … /4).
 *
 * A path is a list of steps: { t: 'port' | 'cable' | 'trunk' | 'cass' | 'end', … }.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */

/** Short rack label for the path. */
const rackLabel = (r) => r?.name || '';
/** Segment of a patch panel and its counterpart in the target rack (by order of the segments towards each other). */
function remoteSeg(it, si) {
  const f = findItem(it.id);
  const s = it.segs?.[si];
  if (!f || !s || !s.conn || !s.target) return null;
  const O = resolveRack(s.target);
  if (!O || O.id === f.rack.id) return null;
  const order = (a, b) => b.it.u - a.it.u || a.i - b.i;
  const mine = segsToward(f.rack, O)
    .filter((x) => x.s.conn === s.conn)
    .sort(order);
  const idx = mine.findIndex((x) => x.it === it && x.i === si);
  const theirs = segsToward(O, f.rack)
    .filter((x) => x.s.conn === s.conn)
    .sort(order);
  const t = theirs[idx];
  return t ? { it: t.it, i: t.i, rack: O } : null;
}
/** Step for a port. lane = lane of a breakout (0–3) where known. */
function portStep(e, lane) {
  const f = findItem(e.item);
  const i = endInfo(e) || {};
  let name = i.name || e.port;
  // a breakout optic: the lane is the sub-port Eth1/49/1 …
  if (f && f.item.cat !== 'patch' && lane != null) {
    const pb = portByKey(f.item, e.port);
    if (pb && pb.port.sub[lane]) name = pb.port.sub[lane].name;
  }
  return {
    t: 'port',
    item: e.item,
    port: e.port,
    name,
    dev: f?.item.name || '?',
    rack: f ? rackLabel(f.rack) : '',
    u: f?.item.u,
    panel: f?.item.cat === 'patch',
    lane,
  };
}
const sameEnd = (a, b) => a.item === b.item && a.port === b.port;
/**
 * Passes through a patch panel at a port: cassette LC → MPO of its group (lane = LC), cassette MPO → LC of the
 * lane (or all four if the lane is unknown), block/generic port → the same port of the counterpart panel.
 * Returns [{ end, lane, step }] (empty: no way on).
 */
function crossPanel(e, lane) {
  const f = findItem(e.item);
  if (!f || f.item.cat !== 'patch') return [];
  const it = f.item,
    parts = String(e.port).split(':');
  const si = +parts[0];
  if (it.panel === 'breakout') {
    const g = +parts[1];
    if (parts[2] === 'mpo') {
      const lanes = lane != null ? [lane] : [0, 1, 2, 3];
      return lanes.map((l) => ({
        end: { item: it.id, port: `${si}:${g}:${l}` },
        lane: l,
        step: { t: 'cass', txt: `Kassette: MPO Gruppe ${g + 1} → LC ${l + 1}` },
      }));
    }
    return [
      {
        end: { item: it.id, port: `${si}:${g}:mpo` },
        lane: +parts[2],
        step: { t: 'cass', txt: `Kassette: LC ${+parts[2] + 1} → MPO Gruppe ${g + 1}` },
      },
    ];
  }
  const rs = remoteSeg(it, si);
  if (!rs) return [];
  return [
    {
      end: { item: rs.it.id, port: `${rs.i}:${parts[1]}` },
      lane,
      step: { t: 'trunk', txt: `Feste Verkabelung → ${rackLabel(rs.rack)}`, rack: rs.rack.id },
    },
  ];
}
/** At a cassette MPO without patch cable: the trunk of the cassette (segment target) to the cassette in the other rack. */
function mpoTrunk(e) {
  const f = findItem(e.item);
  if (!f || f.item.panel !== 'breakout') return null;
  const [si, g, k] = String(e.port).split(':');
  if (k !== 'mpo') return null;
  const rs = remoteSeg(f.item, +si);
  return rs
    ? {
        end: { item: rs.it.id, port: `${rs.i}:${g}:mpo` },
        step: { t: 'trunk', txt: `MPO-Trunk → ${rackLabel(rs.rack)}`, rack: rs.rack.id },
      }
    : null;
}
/** Walks on from a port; returns a list of paths (several where a cassette fans out). */
function walkPath(start, lane, steps, seen, mode = 'out', depth = 0) {
  let cur = start;
  const out = [];
  for (let guard = 0; guard < 60; guard++) {
    const key = endKey(cur) + '|' + mode + '|' + lane;
    if (seen.has(key)) {
      steps.push({ t: 'end', txt: 'Schleife – Weg führt zurück' });
      return [steps];
    }
    seen.add(key);
    if (mode === 'out') {
      const c = cableAt(cur.item, cur.port);
      if (!c) {
        const tr = mpoTrunk(cur);
        if (tr) {
          steps.push(tr.step, portStep(tr.end, lane));
          cur = tr.end;
          mode = 'through';
          continue;
        }
        steps.push({ t: 'end', txt: 'Kein Kabel – der Weg endet hier' });
        return [steps];
      }
      const other = sameEnd(c.a, cur) ? c.b : c.a;
      steps.push({ t: 'cable', cable: c.id, no: c.no, type: c.type, len: c.len }, portStep(other, lane));
      cur = other;
      if (!findItem(cur.item) || findItem(cur.item).item.cat !== 'patch') return [steps]; // reached a device
      mode = 'through';
    } else {
      const x = crossPanel(cur, lane);
      if (!x.length) {
        steps.push({ t: 'end', txt: 'Patchfeld ohne Gegenstelle – der Weg endet hier' });
        return [steps];
      }
      if (x.length > 1 && depth < 3) {
        // fan out: one path per LC of the group
        for (const b of x)
          out.push(
            ...walkPath(
              b.end,
              b.lane,
              [...steps, b.step, portStep(b.end, b.lane)],
              new Set(seen),
              'out',
              depth + 1,
            ),
          );
        return out;
      }
      steps.push(x[0].step, portStep(x[0].end, x[0].lane));
      cur = x[0].end;
      lane = x[0].lane;
      mode = 'out';
    }
  }
  steps.push({ t: 'end', txt: 'Weg zu lang' });
  return [steps];
}
/**
 * All paths from a port. A device port with a breakout optic gives one path per lane; a sub-port key
 * ("g1.0.2") follows only that lane.
 */
function tracePaths(e) {
  const f = findItem(e.item);
  if (!f) return [];
  if (f.item.cat === 'patch') {
    // from a panel port both directions: through the panel and along the cable
    const back = walkPath(e, null, [portStep(e, null)], new Set(), 'through');
    const fwd = walkPath(e, null, [portStep(e, null)], new Set(), 'out');
    return [...fwd, ...back];
  }
  const parts = String(e.port).split('.');
  const base = { item: e.item, port: parts.slice(0, 2).join('.') };
  const pb = portByKey(f.item, base.port);
  let lanes = [null];
  if (parts.length === 3) lanes = [+parts[2] - 1];
  else if (pb && pb.port.sub.length) lanes = pb.port.sub.map((_, i) => i);
  return lanes.flatMap((l) => walkPath(base, l, [portStep(base, l)], new Set(), 'out'));
}
/** Findings of a path: breakout partner and speed at the far end, open end. */
function pathNotes(path) {
  const notes = [];
  const first = path[0],
    last = path.filter((s) => s.t === 'port').at(-1);
  const end = path.at(-1);

  const devs = path.filter((s) => s.t === 'port' && !s.panel);
  if (devs.length >= 2) {
    const [a, b] = [devs[0], devs.at(-1)];
    const ia = endInfo(a),
      ib = endInfo(b);
    const ta = TX_TYPES[ia?.tx],
      tb = TX_TYPES[ib?.tx];
    // breakout: the far end needs the partner optic
    for (const [x, tx, y, ty] of [
      [a, ta, b, ib],
      [b, tb, a, ia],
    ]) {
      if (tx?.bo && x.lane != null) {
        if (ty?.tx !== tx.bo.partner)
          notes.push({
            bad: true,
            txt: `${y.dev} ${y.name}: erwartet ${tx.bo.partner}, gesteckt ${ty?.tx || 'nichts'}`,
          });
        else
          notes.push({ bad: false, txt: `Breakout passt: ${x.name} ↔ ${y.dev} ${y.name} (${tx.bo.speed}G)` });
      }
    }
    if (!ta?.bo && !tb?.bo && ta && tb && ta.speed !== tb.speed)
      notes.push({
        bad: true,
        txt:
          'Geschwindigkeit: ' +
          [`${a.dev} ${a.name} ${ta.speed}G`, `${b.dev} ${b.name} ${tb.speed}G`].sort().join(' ↔ '),
      });
  }
  if (first && last && first !== last && devs.length < 2 && end.t !== 'end')
    notes.push({ bad: false, txt: 'Endet an einem Patchfeld' });
  return notes;
}
/** HTML of the paths (cards connected by lines). */
function pathHtml(paths) {
  if (!paths.length) return '<div class="wctx">Kein Weg gefunden.</div>';
  return paths
    .map((p, n) => {
      const notes = pathNotes(p);
      const steps = p
        .map((s) => {
          if (s.t === 'port')
            return `<div class="spt-port ${s.panel ? 'panel' : 'dev'}" data-spitem="${s.item}"><b>${esc(s.dev)}</b><span>${esc(s.name)}</span><em>${esc(s.rack)}${s.u ? ' · HE ' + s.u : ''}</em></div>`;
          if (s.t === 'cable')
            return `<div class="spt-link cable" data-cvsel="${s.cable}"><i></i>${esc(s.no)} · ${esc((CABLE_TYPES[s.type] || {}).conn || s.type)}${s.len ? ' · ' + String(s.len).replace('.', ',') + ' m' : ''}</div>`;
          if (s.t === 'trunk') return `<div class="spt-link trunk"><i></i>${esc(s.txt)}</div>`;
          if (s.t === 'cass') return `<div class="spt-link cass"><i></i>${esc(s.txt)}</div>`;
          return `<div class="spt-end">${esc(s.txt)}</div>`;
        })
        .join('');
      return `<div class="spt-path">${paths.length > 1 ? `<div class="spt-h">Weg ${n + 1}</div>` : ''}${steps}${notes
        .map(
          (x) =>
            `<div class="spt-note ${x.bad ? 'bad' : ''}">${ic(x.bad ? 'warn' : 'check', 'i', 'width:12px;height:12px;vertical-align:-2px')} ${esc(x.txt)}</div>`,
        )
        .join('')}</div>`;
    })
    .join('');
}
/** Signal path dialog (from the port editor or the rack view). */
function openPathDialog(e) {
  const i = endInfo(e);
  if (!i) return;
  modal(
    `${ic('link', 'i', 'vertical-align:-3px')} Signalpfad – ${esc(i.dev)} ${esc(i.name)}`,
    `<div class="spt-box">${pathHtml(tracePaths(e))}</div>`,
    [{ label: 'Schließen', primary: true }],
  );
}
/** Cabled ports of an item (device or patch panel), in port order. */
function cabledEnds(it) {
  const keys = new Set();
  for (const c of cablesOf()) for (const e of [c.a, c.b]) if (e.item === it.id) keys.add(e.port);
  const order = it.cat === 'patch' ? panelPorts(it).map((p) => p.key) : devPorts(it).map((p) => p.key);
  return [...keys].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((port) => ({ item: it.id, port }));
}
/** Signal paths of all cabled ports of an item (inspector and context menu of a device). */
function openDevicePaths(id) {
  const f = findItem(id);
  if (!f) return;
  const ends = cabledEnds(f.item);
  if (!ends.length) return toast('An diesem Gerät ist noch kein Kabel gepatcht', 'err');
  const body = ends
    .map((e) => {
      const i = endInfo(e) || {};
      return `<details class="spt-grp" ${ends.length <= 3 ? 'open' : ''}><summary><b>${esc(i.name || e.port)}</b>${i.tx ? ` <span class="wctx">${esc(i.tx)}</span>` : ''}</summary><div class="spt-box">${pathHtml(tracePaths(e))}</div></details>`;
    })
    .join('');
  modal(
    `${ic('link', 'i', 'vertical-align:-3px')} Signalpfade – ${esc(f.item.name)}`,
    `<div class="wctx" style="margin-bottom:8px">Gepatchte Ports: ${ends.length}</div><div class="spt-list">${body}</div>`,
    [{ label: 'Schließen', primary: true }],
    true,
  );
}
