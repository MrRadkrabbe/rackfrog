/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – library.js
 * Browser-wide library shared by all projects: colour presets, own device types,
 * names/colours of the base categories and the order of the categories in the sidebar.
 * Travels with the template backup and the project file.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
const LS_LIB = 'rackfrog.library.v1';
Object.assign(ICONS, {
  xlimp: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  extern: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  ix_camera: '<rect x="2" y="7" width="14" height="10" rx="2"/><path d="M16 10.5l6-3.5v10l-6-3.5"/>',
  ix_fiber:
    '<path d="M3 12c4-6 6 6 9 0s5 6 9 0"/><circle cx="3" cy="12" r="1.5"/><circle cx="21" cy="12" r="1.5"/>',
  ix_antenna:
    '<path d="M12 10v11M8 21h8"/><circle cx="12" cy="8" r="2"/><path d="M7.5 3.5a6.5 6.5 0 0 0 0 9M16.5 3.5a6.5 6.5 0 0 1 0 9"/>',
  ix_satellite:
    '<path d="M4 20l5-5M6.5 9.5l8 8a6 6 0 0 0-8-8z"/><path d="M14 4a6 6 0 0 1 6 6M14 7.5a2.5 2.5 0 0 1 2.5 2.5"/>',
  ix_speaker:
    '<rect x="5" y="2" width="14" height="20" rx="2"/><circle cx="12" cy="14" r="4"/><circle cx="12" cy="6.5" r="1.2"/>',
  ix_mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>',
  ix_headphones:
    '<path d="M4 15v-2a8 8 0 0 1 16 0v2"/><path d="M4 15h3v6H5a1 1 0 0 1-1-1zM20 15h-3v6h2a1 1 0 0 0 1-1z"/>',
  ix_tv: '<rect x="2" y="5" width="20" height="13" rx="2"/><path d="M8 21h8M8 2l4 3 4-3"/>',
  ix_record: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  ix_wave: '<path d="M3 12h3l2-6 4 12 2-6h7"/>',
  ix_wifi:
    '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/>',
  ix_firewall: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  ix_cloud: '<path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18z"/>',
  ix_phone:
    '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  ix_cpu:
    '<rect x="6" y="6" width="12" height="12" rx="1.5"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  ix_fuse: '<rect x="3" y="9" width="18" height="6" rx="1.5"/><path d="M1 12h2M21 12h2M7 12h10"/>',
  ix_ups: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M13 6l-4 6h4l-2 6"/>',
  ix_battery: '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 10v4M6 10v4M10 10v4"/>',
  ix_plug: '<path d="M8 3v5M16 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>',
  ix_fan:
    '<circle cx="12" cy="12" r="9"/><path d="M12 12c0-4 3-5 4-3s-1 3-4 3zM12 12c4 0 5 3 3 4s-3-1-3-4zM12 12c0 4-3 5-4 3s1-3 4-3zM12 12c-4 0-5-3-3-4s3 1 3 4z"/>',
  ix_thermo: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
  ix_light:
    '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  ix_cable:
    '<path d="M4 6v4a4 4 0 0 0 4 4h8a4 4 0 0 1 4 4v2"/><rect x="2" y="2" width="4" height="4" rx="1"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff:
    '<path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3 3.8M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.5 4.5-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
});
/** Built-in names and colours of the base categories (before user changes). */
const CATS_DEF = Object.fromEntries(
  Object.entries(CATS).map(([k, v]) => [k, { label: v.label, color: v.color }]),
);
/** Built-in device types (before user additions). */
const DEVTYPES_DEF = { ...DEVTYPES };
/**
 * presets:  [{ name, color }]           colour presets
 * devtypes: [{ id, name }]              own device types (id starts with "u_")
 * cats:     { key: { label, color } }   changed names/colours of base categories
 * order:    [key]                       sidebar order: base keys, "u:<id>" for own categories, "cards"
 */
let LIB = { presets: [], devtypes: [], cats: {}, order: [], portKinds: [], furnTpl: [] };

/** Applies the library to the base categories and the device type list. */
function applyLib() {
  for (const k in CATS_DEF) {
    const o = LIB.cats[k] || {};
    CATS[k].label = o.label || CATS_DEF[k].label;
    CATS[k].color = o.color || CATS_DEF[k].color;
  }
  for (const k of Object.keys(DEVTYPES)) if (!(k in DEVTYPES_DEF)) delete DEVTYPES[k];
  for (const d of LIB.devtypes) {
    DEVTYPES[d.id] = d.name;
    ICONS['dt_' + d.id] = (d.icon && ICONS[d.icon]) || ICONS.dt_other;
  }
}
/** Loads the library from browser storage. */
function loadLib() {
  try {
    const l = JSON.parse(localStorage.getItem(LS_LIB));
    if (l && typeof l === 'object') LIB = normLib(l);
  } catch (e) {}
  applyLib();
}
/** Cleans a library object read from storage or a file. */
function normLib(l) {
  return {
    presets: (Array.isArray(l.presets) ? l.presets : [])
      .filter((p) => p && /^#[0-9a-f]{6}$/i.test(p.color))
      .map((p) => ({ name: String(p.name || ''), color: p.color.toLowerCase() })),
    devtypes: (Array.isArray(l.devtypes) ? l.devtypes : [])
      .filter((d) => d && d.id && d.name)
      .map((d) => ({ id: String(d.id), name: String(d.name), icon: d.icon ? String(d.icon) : '' })),
    cats: l.cats && typeof l.cats === 'object' ? l.cats : {},
    order: Array.isArray(l.order) ? l.order.map(String) : [],
    furnTpl: (Array.isArray(l.furnTpl) ? l.furnTpl : []).filter(
      (t) => t && t.id && t.name && Array.isArray(t.places),
    ),
    portKinds: (Array.isArray(l.portKinds) ? l.portKinds : [])
      .filter((k) => k && k.id && k.name)
      .map((k) => ({
        id: String(k.id),
        name: String(k.name),
        color: /^#[0-9a-f]{6}$/i.test(k.color) ? k.color : '#7d828c',
      })),
  };
}
/** Merges a library from a backup or project file: adds missing presets, device types and categories. */
function absorbLib(l) {
  if (!l || typeof l !== 'object') return 0;
  l = normLib(l);
  let n = 0;
  for (const p of l.presets)
    if (!LIB.presets.some((x) => x.color === p.color)) {
      LIB.presets.push(p);
      n++;
    }
  for (const d of l.devtypes)
    if (!LIB.devtypes.some((x) => x.id === d.id)) {
      LIB.devtypes.push(d);
      n++;
    }
  for (const k in l.cats) if (!LIB.cats[k] && CATS_DEF[k]) LIB.cats[k] = l.cats[k];
  for (const t of l.furnTpl)
    if (!LIB.furnTpl.some((x) => x.id === t.id)) {
      LIB.furnTpl.push(t);
      n++;
    }
  for (const k of l.portKinds)
    if (!LIB.portKinds.some((x) => x.id === k.id)) {
      LIB.portKinds.push(k);
      n++;
    }
  if (!LIB.order.length) LIB.order = l.order;
  applyLib();
  return n;
}
/** Saves the library in browser storage. */
function saveLib() {
  try {
    localStorage.setItem(LS_LIB, JSON.stringify(LIB));
  } catch (e) {}
}

/* ---------- Categories ---------- */
/** Own category of an item or template (or null). */
const groupOf = (it) => (it && it.group && UCATS.find((c) => c.id === it.group)) || null;
/** Display colour of an item or template: own colour, else own category, else base category. */
function itemColor(it) {
  const g = groupOf(it);
  return it.color || (g && g.color) || CATS[it.cat]?.color || '#4797ff';
}
/** Category name shown for an item: own category if set, else the base category. */
function catLabel(it) {
  const g = groupOf(it);
  return g ? g.name : CATS[it.cat]?.label || '';
}
/** Sidebar order of all category keys (own categories, base categories, frame cards). */
function catOrder() {
  const all = [...UCATS.map((c) => 'u:' + c.id), ...Object.keys(CATS), 'cards'];
  const known = LIB.order.filter((k) => all.includes(k));
  return [...known, ...all.filter((k) => !known.includes(k))];
}
/** Moves category key a before key b (or to the end if b is null). */
function moveCat(a, b, after) {
  const o = catOrder().filter((k) => k !== a);
  let i = b ? o.indexOf(b) : o.length;
  if (i < 0) i = o.length;
  if (after) i++;
  o.splice(i, 0, a);
  LIB.order = o;
  saveLib();
}
/** Base categories a template or item may be moved into by drag & drop (special ones keep their fields). */
const MOVABLE_CATS = new Set(['device', 'network', 'server', 'power', 'cable']);

/* ---------- Device types ---------- */
/** Adds an own device type and returns its id. */
function addDevtype(name) {
  name = String(name || '').trim();
  if (!name) return '';
  const ex = Object.entries(DEVTYPES).find(([, v]) => v.toLowerCase() === name.toLowerCase());
  if (ex) return ex[0];
  const id = 'u_' + uid();
  LIB.devtypes.push({ id, name });
  applyLib();
  saveLib();
  return id;
}

/* ---------- Sorted dropdowns ---------- */
/** Option keys that stay on top ("none", "mixed") or at the bottom ("other", "add new …"). */
const OPT_TOP = new Set(['', '__mixed']),
  OPT_BOTTOM = ['other', '__new', '__newcat', '__newdt'];
/** Returns the option entries sorted alphabetically by label, pinned keys excluded. */
function sortOpts(opts) {
  const e = Object.entries(opts);
  const top = e.filter(([k]) => OPT_TOP.has(k));
  const bottom = OPT_BOTTOM.map((k) => e.find(([x]) => x === k)).filter(Boolean);
  const rest = e
    .filter(([k]) => !OPT_TOP.has(k) && !OPT_BOTTOM.includes(k))
    .sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'de', { numeric: true, sensitivity: 'base' }));
  return [...top, ...rest, ...bottom];
}

/* ---------- Colour presets ---------- */
/** Colour field with preset swatches. attrs go onto the <input type="color">. */
function colorField(value, attrs, style = '') {
  return `<div class="cpwrap"><input type="color" value="${esc(value)}" ${attrs} ${style ? `style="${style}"` : ''}>${presetRow()}</div>`;
}
/** Swatches of all presets plus the "save current colour" button. */
function presetRow() {
  return `<div class="cprow">${LIB.presets
    .map(
      (p, i) =>
        `<button type="button" class="cpre" data-cpi="${i}" style="background:${p.color}" title="${esc(p.name || p.color)} – Rechtsklick löscht"></button>`,
    )
    .join(
      '',
    )}<button type="button" class="cpadd" title="Aktuelle Farbe als Preset speichern">${ic('plus', 'i', 'width:12px;height:12px')}</button></div>`;
}
/** Redraws all swatch rows on screen (after a preset was added or removed). */
function refreshPresetRows() {
  $$('.cprow').forEach((r) => (r.outerHTML = presetRow()));
}
/** Sets a colour input and lets its normal handlers react. */
function setColorInput(inp, color) {
  inp.value = color;
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
}
document.addEventListener('click', (e) => {
  const sw = e.target.closest('.cpre');
  if (sw) {
    const inp = sw.closest('.cpwrap')?.querySelector('input[type=color]');
    const p = LIB.presets[+sw.dataset.cpi];
    if (inp && p) setColorInput(inp, p.color);
    return;
  }
  const add = e.target.closest('.cpadd');
  if (add) {
    const wrap = add.closest('.cpwrap');
    const inp = wrap?.querySelector('input[type=color]');
    if (!inp) return;
    // inline name field instead of a dialog (works inside open dialogs too)
    const f = document.createElement('input');
    f.className = 'cpname';
    f.placeholder = 'Name, Enter';
    add.replaceWith(f);
    f.focus();
    let done = false;
    const fin = (ok) => {
      if (done) return;
      done = true;
      if (ok) {
        const color = inp.value.toLowerCase();
        const name = f.value.trim();
        const ex = LIB.presets.find((p) => p.color === color);
        if (ex) ex.name = name || ex.name;
        else LIB.presets.push({ name, color });
        saveLib();
        toast('Farbe als Preset gespeichert', 'ok');
      }
      refreshPresetRows();
    };
    f.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') fin(true);
      if (ev.key === 'Escape') fin(false);
    });
    f.addEventListener('blur', () => fin(!!f.value.trim()));
  }
});
document.addEventListener('contextmenu', (e) => {
  const sw = e.target.closest('.cpre');
  if (!sw) return;
  e.preventDefault();
  const p = LIB.presets[+sw.dataset.cpi];
  if (!p || !confirm(`Farb-Preset „${p.name || p.color}“ löschen?`)) return;
  LIB.presets.splice(+sw.dataset.cpi, 1);
  saveLib();
  refreshPresetRows();
});

/* ---------- File names ---------- */
/** Date and time for file names: 2026-12-07_1346. */
function fileStamp(d = new Date()) {
  const p2 = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}`;
}

/* ---------- Icon picker ---------- */
/** Icons offered in the picker: the device type icons plus extra symbols. */
const ICON_LABELS = {
  ix_camera: 'Kamera',
  ix_fiber: 'Glasfaser',
  ix_antenna: 'Antenne / Funk',
  ix_satellite: 'Satellit',
  ix_speaker: 'Lautsprecher',
  ix_mic: 'Mikrofon',
  ix_headphones: 'Kopfhörer',
  ix_tv: 'TV / Empfang',
  ix_record: 'Aufzeichnung',
  ix_wave: 'Signal / Sync',
  ix_wifi: 'WLAN',
  ix_firewall: 'Firewall / Sicherheit',
  ix_cloud: 'Cloud',
  ix_phone: 'Telefon',
  ix_cpu: 'Prozessor / Steuerung',
  ix_fuse: 'Sicherung',
  ix_ups: 'USV',
  ix_battery: 'Batterie',
  ix_plug: 'Stecker / Strom',
  ix_fan: 'Lüfter',
  ix_thermo: 'Temperatur',
  ix_light: 'Licht',
  ix_cable: 'Kabel',
};
/** All icon keys of the picker with a label: device types first, then the extra symbols. */
function pickerIcons() {
  return [
    ...Object.keys(DEVTYPES_DEF).map((k) => ['dt_' + k, DEVTYPES_DEF[k]]),
    ...Object.entries(ICON_LABELS),
  ];
}
/** Opens the icon grid below an element; onPick(key) gets '' for "automatic". */
function iconPicker(anchor, current, onPick, autoLabel = 'Automatisch (Gerätetyp)') {
  const r = anchor.getBoundingClientRect();
  // opened after the current click, so the document click handler does not close it at once
  setTimeout(
    () =>
      ctxMenu(
        Math.min(r.left, innerWidth - 330),
        r.bottom + 6,
        [
          {
            html: `<button type="button" class="btn ghost ipauto ${current ? '' : 'on'}" data-ip="">${esc(autoLabel)}</button>
              <div class="ipgrid">${pickerIcons()
                .map(
                  ([k, l]) =>
                    `<button type="button" data-ip="${k}" class="${current === k ? 'on' : ''}" title="${esc(l)}">${ic(k)}</button>`,
                )
                .join('')}</div>`,
            click: (ev) => {
              const b = ev.target.closest('[data-ip]');
              if (!b) return false;
              onPick(b.dataset.ip);
              return true;
            },
          },
        ],
        320,
        'iconmenu',
      ),
    0,
  );
}
