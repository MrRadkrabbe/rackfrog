/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – core.js
 * Core: constants (categories, connectors, statuses), small helpers, icon set, app version and logo.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
const APP_VER = '0.10.0-beta9';
const LOGO = `<svg viewBox="0 0 140 140" class="rflogo" aria-hidden="true"><rect width="140" height="140" rx="30" fill="#16181d"/><rect x="35" y="52" width="70" height="66" rx="7" fill="none" stroke="#fff" stroke-width="6"/><line x1="48" y1="71" x2="92" y2="71" stroke="#4797ff" stroke-width="6" stroke-linecap="round"/><line x1="48" y1="86" x2="92" y2="86" stroke="#4797ff" stroke-width="6" stroke-linecap="round"/><line x1="48" y1="101" x2="80" y2="101" stroke="#4797ff" stroke-width="6" stroke-linecap="round"/><circle cx="49" cy="43" r="12" fill="#16181d" stroke="#fff" stroke-width="6"/><circle cx="91" cy="43" r="12" fill="#16181d" stroke="#fff" stroke-width="6"/><circle cx="51" cy="43" r="4.5" fill="#3ccf8e"/><circle cx="93" cy="43" r="4.5" fill="#3ccf8e"/></svg>`;

/* ======================================================================
   Rackfrog – Gestellplanung für 19"-Racks
   ====================================================================== */
const CATS = {
  device: { label: 'Gerät', color: '#4797ff', icon: 'dev' },
  network: { label: 'Netzwerk', color: '#3ccf8e', icon: 'net' },
  server: { label: 'Server / PC', color: '#8f7bff', icon: 'srv' },
  patch: { label: 'Patchfeld', color: '#f5c542', icon: 'patch' },
  cable: { label: 'Kabelführung', color: '#6f727a', icon: 'cable' },
  power: { label: 'Strom / PDU', color: '#ff8a3d', icon: 'pwr' },
  blank: { label: 'Blindplatte', color: '#55585f', icon: 'blank' },
};
const ACTIVE = new Set(['device', 'network', 'server']);
const CONN = {
  LCDU: { l: 'LC Duplex', f: 2 },
  SCDU: { l: 'SC Duplex', f: 2 },
  CAT: { l: 'RJ45', f: 0 },
  E2000: { l: 'E2000', f: 1 },
  MPO: { l: 'MPO', f: 0 },
  BNC: { l: 'BNC', f: 0 },
  XLR: { l: 'XLR', f: 0 },
};
const PANELS = {
  block: 'Modulares Blocksystem',
  generic: 'Generisches Patchfeld 19"',
  breakout: 'Breakout-Kassettenträger (MPO)',
};
/* Short labels for the small in-rack graphics */
const PANELS_SHORT = { block: 'Block', generic: 'Patchfeld', breakout: 'Breakout' };
const PANEL_INFO = {
  block: '6er-Blöcke (3×2), 8 Blöcke je HE, LCDU und CAT mischbar',
  generic: 'Klassisches Patchfeld, Buchsen nebeneinander',
  breakout: 'Breakout-Kassetten: je Kassette 3× MPO8 → 12× LCDU, 4 Kassetten je HE (MPO hinten)',
};
const MEDIA = ['SMF (OS2)', 'MMF (OM3)', 'MMF (OM4)', 'Kupfer', 'Koax', 'Sonstige'];
const STATUS = {
  geplant: 'Geplant',
  bestand: 'Bestand',
  reserve: 'Ausbaureserve',
  umzug: 'Umzug',
  rueckbau: 'Rückbau',
};
const SRC = { '': '—', hersteller: 'Herstellerangabe', schaetzung: 'Schätzung', gemessen: 'Gemessen' };
const AIRFLOW = { f2b: 'Front → Rück', b2f: 'Rück → Front', side: 'Seitlich', none: 'Passiv / keine' };
const LS_KEY = 'rackfrog.project.v1',
  LS_TPL = 'rackfrog.templates.v1',
  LS_UI = 'rackfrog.ui.v1';

/** Short random id for racks, items, aisles, doors etc. */
const uid = () => Math.random().toString(36).slice(2, 10);
/** querySelector shortcut. */
const $ = (s, el = document) => el.querySelector(s);
/** querySelectorAll shortcut returning an array. */
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
/** Escapes a value for safe use inside HTML. */
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
/** Deep copy of plain JSON data. */
const clone = (o) => JSON.parse(JSON.stringify(o));
/** Formats watts for display ("1.234 W"). */
const fmtW = (w) => (w == null || isNaN(w) ? '–' : Math.round(w).toLocaleString(LOCALE()) + ' W');
/** Formats watts as kilowatts with one decimal. */
const fmtKW = (w) =>
  (w / 1000).toLocaleString(LOCALE(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Parses a user-entered number (comma or dot); returns null for empty/invalid input. */
const num = (v) => {
  if (v === '' || v == null) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? null : n;
};

const ICONS = {
  dev: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h.01M10 12h.01"/>',
  net: '<rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M6 12h1M9 12h1M12 12h1M15 12h1"/>',
  srv: '<rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M8 7.5h.01M8 16.5h.01"/>',
  patch:
    '<rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M6 11v2M9 11v2M12 11v2M15 11v2M18 11v2"/>',
  cable: '<path d="M3 9h18M3 15h18M7 9v6M12 9v6M17 9v6"/>',
  pwr: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  blank: '<rect x="3" y="8" width="18" height="8" rx="1.5"/>',
  rack: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h8"/>',
  aisle: '<path d="M4 4v16M20 4v16M12 6v3M12 11v2M12 15v3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3z"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  warn: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>',
  ok: '<path d="m5 12 5 5 9-10"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  snow: '<path d="M12 2v20M4.9 7l14.2 10M4.9 17 19.1 7"/>',
  file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5z"/><path d="M14 3v5h5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  print: '<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z"/>',
  fill: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M4 14h16"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  filedl:
    '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5z"/><path d="M14 3v5h5"/><path d="M12 11v6"/><path d="m9 14.5 3 3 3-3"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  move: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  skip: '<path d="M5 5l7 7-7 7M13 5l7 7-7 7"/>',
  wand: '<path d="m4 20 10-10M14 4v3M18 6l-2 2M20 10h-3M12 8l4 4"/>',
};
/** Returns an inline SVG icon from the ICONS table. */
const ic = (n, cls = 'i', st = '') =>
  `<svg class="${cls}" viewBox="0 0 24 24" style="${st}">${ICONS[n] || ''}</svg>`;
