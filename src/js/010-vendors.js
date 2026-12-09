/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – vendors.js
 * Vendors (user-maintained list) and device types used for icons.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
const LS_VEN = 'rackfrog.vendors.v1',
  LS_UC = 'rackfrog.tplcats.v1';
/* No manufacturers ship with the app. Users maintain their own list
   (name, short code, colour, optional recognition pattern, optional logo). */
const DEFAULT_VENDORS = [];
const DEVTYPES = {
  switch: 'Switch',
  router: 'Router / Gateway',
  server: 'Server',
  pc: 'PC / Client',
  codec: 'Encoder / Decoder',
  vgw: 'Videogateway / Wandler',
  intercom: 'Intercom / KDO',
  audio: 'Audio-Gerät',
  meter: 'Messgerät',
  kvm: 'KVM',
  monitor: 'Monitor / Multiviewer',
  clock: 'Uhr / Takt',
  frame: 'Frame / Matrix',
  storage: 'Speicher',
  other: 'Sonstiges',
};
Object.assign(ICONS, {
  dt_switch:
    '<rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M6.5 12h1M9.5 12h1M12.5 12h1M15.5 12h1"/>',
  dt_router: '<circle cx="12" cy="12" r="8"/><path d="M8 10h6l-2-2M16 14h-6l2 2"/>',
  dt_server:
    '<rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M8 7.5h.01M8 16.5h.01"/>',
  dt_pc: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  dt_codec:
    '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h4M9.5 10l1.5 2-1.5 2M17 10l-2 2 2 2"/>',
  dt_intercom:
    '<path d="M4 14a8 8 0 0 1 16 0"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/>',
  dt_audio: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4"/>',
  dt_meter: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/>',
  dt_kvm:
    '<rect x="3" y="4" width="13" height="9" rx="1.5"/><rect x="8" y="15" width="13" height="5" rx="1"/><path d="M11 17.5h1M14 17.5h1M17 17.5h1"/>',
  dt_monitor: '<rect x="3" y="4" width="18" height="13" rx="1.5"/><path d="M3 10.5h18M12 4v13M9 21h6"/>',
  dt_clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  dt_frame: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8.5 3v18M12 3v18M15.5 3v18"/>',
  dt_storage:
    '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  dt_other: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h.01M10 12h.01"/>',
  dt_vgw:
    '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M5.5 9.5v5l4-2.5z"/><path d="M12.5 12h6M16 9.5l2.5 2.5-2.5 2.5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  folderplus:
    '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10v6M9 13h6"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
});
let VEN = DEFAULT_VENDORS.map((v) => ({ ...v })),
  UCATS = [];
/** Finds the vendor whose recognition pattern matches an item's name/type (user-defined vendor list). */
function guessVendor(it) {
  const s = it.name + ' ' + (it.type || '');
  for (const v of VEN) {
    let re = null;
    try {
      re = new RegExp(v.m || v.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    } catch (e) {}
    if (re && re.test(s)) return v.name;
  }
  return '';
}
/** Guesses the device type (icon) from generic keywords in name and type. */
function guessType(it) {
  const s = it.name + ' ' + (it.type || '');
  if (!ACTIVE.has(it.cat)) return '';
  // Generic keywords only – no product or manufacturer names
  if (/\bkvm\b/i.test(s)) return 'kvm';
  if (/switch|leaf|spine/i.test(s)) return 'switch';
  if (
    /videogateway|gateway.*(video|sdi|hdmi)|(video|sdi|hdmi).*(gateway|wandler|konverter|converter)|wandler/i.test(
      s,
    )
  )
    return 'vgw';
  if (/router|gateway|firewall/i.test(s)) return 'router';
  if (/encoder|decoder|codec|\bsrt\b/i.test(s)) return 'codec';
  if (/kdo|intercom|kommando/i.test(s)) return 'intercom';
  if (/audio|dante|madi/i.test(s)) return 'audio';
  if (/mess|monitoring|waveform/i.test(s)) return 'meter';
  if (/uhr|clock|takt|\bptp\b|grandmaster/i.test(s)) return 'clock';
  if (/frame|matrix|router/i.test(s)) return 'frame';
  if (/multiview|monitor/i.test(s)) return 'monitor';
  if (/storage|\bnas\b|\bsan\b/i.test(s)) return 'storage';
  if (/server|\bsrv/i.test(s)) return 'server';
  if (/\bpc\b|client|workstation|tool/i.test(s)) return 'pc';
  return it.cat === 'network' ? 'switch' : it.cat === 'server' ? 'server' : 'other';
}
/** Looks up a vendor entry by name. */
const vendorOf = (name) => VEN.find((v) => v.name === name) || null;
/** HTML badge (logo or short code) for a vendor. */
function vendorBadge(name, big) {
  const v = vendorOf(name);
  if (!name) return '';
  if (v && v.img)
    return `<span class="vbadge img${big ? ' big' : ''}" title="${esc(v.name)}"><img src="${v.img}" alt="${esc(v.name)}"></span>`;
  const code = v ? v.code : name.slice(0, 4).toUpperCase();
  const col = v ? v.color : '#5d6b7a';
  return `<span class="vbadge${big ? ' big' : ''}" style="background:${col}" title="${esc(name)}">${esc(code)}</span>`;
}
/** Icon name for an item: device type for active gear, category icon otherwise. */
const devIcon = (it) =>
  it.icon && ICONS[it.icon]
    ? it.icon
    : ACTIVE.has(it.cat)
      ? 'dt_' + (it.devtype && DEVTYPES[it.devtype] ? it.devtype : 'other')
      : CATS[it.cat]?.icon || 'dev';
/** Merges templates, vendors and custom categories that travel inside a project or backup file. */
function absorbExtras(p) {
  if (p.templates) {
    mergeTemplates(p.templates);
    delete p.templates;
  }
  if (Array.isArray(p.vendors)) {
    const have = new Set(VEN.map((v) => v.name));
    p.vendors.forEach((v) => {
      if (v && v.name && !have.has(v.name))
        VEN.push({
          id: v.id || uid(),
          name: v.name,
          code: v.code || v.name.slice(0, 4).toUpperCase(),
          color: v.color || '#5d6b7a',
          m: v.m || '',
          img: v.img || '',
        });
      else if (v && v.img) {
        const o = VEN.find((x) => x.name === v.name);
        if (o && !o.img) o.img = v.img;
      }
    });
    delete p.vendors;
  }
  if (Array.isArray(p.ucats)) {
    const have = new Set(UCATS.map((c) => c.id));
    p.ucats.forEach((c) => {
      if (c && c.id && !have.has(c.id)) UCATS.push({ id: c.id, name: c.name, color: c.color || '#4797ff' });
    });
    delete p.ucats;
  }
  if (p.library) {
    absorbLib(p.library);
    delete p.library;
  }
}
