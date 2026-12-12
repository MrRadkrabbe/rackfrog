/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – templates.js
 * Default templates and normalisation of items/templates (incl. conversion of data from v0.1).
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Creates the 8 block slots of one "Modulares Blocksystem" unit. */
const blockSegs = (k, n = 8) =>
  Array.from({ length: 8 }, (_, i) => ({ conn: i < n ? k : '', n: 6, target: '' }));
const DEFAULT_TEMPLATES = [
  // Patch panels
  { name: 'Modulares Blocksystem 8× LC Duplex', cat: 'patch', h: 1, panel: 'block', segs: blockSegs('LCDU') },
  {
    name: 'Modulares Blocksystem 8× RJ45',
    cat: 'patch',
    h: 1,
    panel: 'block',
    segs: blockSegs('CAT'),
    media: 'Kupfer',
  },
  { name: 'Modulares Blocksystem leer', cat: 'patch', h: 1, panel: 'block', segs: blockSegs('', 0) },
  {
    name: 'Generisches Patchfeld 24× LC Duplex',
    cat: 'patch',
    h: 1,
    panel: 'generic',
    segs: [{ conn: 'LCDU', n: 24, target: '' }],
  },
  {
    name: 'Generisches Patchfeld 12× SC Duplex',
    cat: 'patch',
    h: 1,
    panel: 'generic',
    segs: [{ conn: 'SCDU', n: 12, target: '' }],
  },
  {
    name: 'Generisches Patchfeld 24× RJ45',
    cat: 'patch',
    h: 1,
    panel: 'generic',
    segs: [{ conn: 'CAT', n: 24, target: '' }],
    media: 'Kupfer',
  },
  {
    name: 'Breakout-Kassettenträger (4 Kassetten)',
    cat: 'patch',
    h: 1,
    panel: 'breakout',
    segs: Array.from({ length: 4 }, () => ({ conn: 'CASS', n: 12, target: '' })),
  },
  // Cable management, power, blanks
  { name: 'Kabelführung 1 HE', cat: 'cable', h: 1, airflow: 'none' },
  { name: 'Kabeldurchführung 1 HE', type: 'Bürstenleiste', cat: 'cable', h: 1, airflow: 'none' },
  { name: 'PDU 1 HE', type: 'Steckdosenleiste', cat: 'power', h: 1, airflow: 'none' },
  { name: 'Stromverteilung 3 HE', type: 'PDU', cat: 'power', h: 3, airflow: 'none' },
  { name: 'Blindplatte 1 HE', cat: 'blank', h: 1, airflow: 'none' },
  { name: 'Blindplatte 2 HE', cat: 'blank', h: 2, airflow: 'none' },
  // Network
  { name: 'Switch 1 HE', type: 'Switch 48 Port', cat: 'network', h: 1, devtype: 'switch' },
  { name: 'Router 1 HE', type: 'Router', cat: 'network', h: 1, devtype: 'router' },
  // Servers / PCs
  { name: 'Server 1 HE', type: 'Rack-Server', cat: 'server', h: 1, devtype: 'server' },
  { name: 'Server 2 HE', type: 'Rack-Server', cat: 'server', h: 2, devtype: 'server' },
  { name: 'PC (½ Breite)', type: 'PC', cat: 'server', h: 1, half: 'L', devtype: 'pc' },
  // Devices
  { name: 'Gerät 1 HE', type: '', cat: 'device', h: 1 },
  { name: 'Gerät (½ Breite)', type: '', cat: 'device', h: 1, half: 'L' },
  { name: 'Gerät (⅓ Breite)', type: '', cat: 'device', h: 1, half: 'T1' },
  { name: 'KVM-Gerät 1 HE', type: 'KVM', cat: 'device', h: 1, devtype: 'kvm' },
  { name: 'Monitor 2 HE', type: 'Rack-Monitor', cat: 'device', h: 2, devtype: 'monitor' },
  {
    name: 'Karten-Frame 6 HE (5 Slots)',
    type: 'Karten-Frame',
    cat: 'device',
    h: 6,
    frame: true,
    slots: 5,
    fElec: null,
    devtype: 'frame',
  },
  { name: 'Karte', type: 'Karte', cat: 'device', card: true, h: 1, elec: null },
];
/** Normalises connector names from free text (LC, SC, RJ45, MPO, ...) to internal keys. */
function connKey(c) {
  c = String(c || '').toUpperCase();
  if (c.startsWith('LC')) return 'LCDU';
  if (c.startsWith('SC')) return 'SCDU';
  if (c.startsWith('RJ') || c.startsWith('CAT')) return 'CAT';
  if (c.startsWith('MPO')) return 'MPO';
  if (c.startsWith('E2')) return 'E2000';
  if (c.startsWith('BNC')) return 'BNC';
  if (c.startsWith('XLR')) return 'XLR';
  return 'LCDU';
}
/* Panel ids used up to v0.1 → current ids (old projects and templates are converted on load) */
const LEGACY_PANEL = { zvk: 'block', daetw: 'generic', fs: 'breakout' };
/** Fills defaults, converts legacy data and validates one rack item (device, patch panel, ...). */
function normItem(t) {
  const it = Object.assign(
    {
      id: uid(),
      name: 'Neues Gerät',
      type: '',
      cat: 'device',
      u: 1,
      h: 1,
      side: 'F',
      full: true,
      half: null,
      elec: null,
      klima: null,
      klimaAuto: true,
      src: '',
      status: 'geplant',
      airflow: 'f2b',
      panel: '',
      segs: [],
      media: 'SMF (OS2)',
      moveTo: '',
      moveU: null,
      note: '',
      color: '',
      vendor: '',
      devtype: '',
    },
    t || {},
  );
  if (!t || !('vendor' in t)) it.vendor = it.cat === 'cable' || it.cat === 'blank' ? '' : guessVendor(it);
  if (!t || !('devtype' in t)) it.devtype = guessType(it);
  if (it.cat === 'patch') {
    if (LEGACY_PANEL[it.panel]) it.panel = LEGACY_PANEL[it.panel];
    (it.segs || []).forEach((sg) => {
      if (sg && sg.conn === 'FS') sg.conn = 'CASS';
      normSegTarget(sg);
    });
    if (!it.panel) {
      // very old format (before panel types existed)
      it.panel = String(it.conn || '').startsWith('MPO') ? 'breakout' : 'generic';
      const n = +it.ports || 0,
        k = connKey(it.conn);
      if (it.panel === 'block') {
        const b = Math.ceil(n / 6);
        it.segs = Array.from({ length: Math.max(8 * it.h, b) }, (_, i) => ({
          conn: i < b ? k : '',
          n: 6,
          target: '',
        }));
      } else if (it.panel === 'breakout') {
        const c = Math.ceil(n / 3);
        it.segs = Array.from({ length: Math.max(4 * it.h, c) }, (_, i) => ({
          conn: i < c ? 'CASS' : '',
          n: 12,
          target: '',
        }));
      } else it.segs = n ? [{ conn: k, n, target: '' }] : [];
    }
    ensureSlots(it);
  }
  delete it.ports;
  delete it.conn;
  delete it.link;
  if (it.frame) syncFrame(it);
  return it;
}
/** Normalises a template (an item without position). */
function normTpl(t) {
  const x = normItem(clone(t));
  delete x.u;
  delete x.side;
  delete x.psus; // supplies of a template are only a count, the circuits come from the rack
  delete x.tplId;
  const n = Math.round(+x.psuN || 0);
  if (n > 1) x.psuN = Math.min(8, n);
  else delete x.psuN;
  x.id = t.id || uid();
  return x;
}
/** Makes sure block/breakout panels have exactly the number of slots their height provides. */
function ensureSlots(it) {
  if (it.cat !== 'patch') return;
  if (!Array.isArray(it.segs)) it.segs = [];
  const cap = it.panel === 'block' ? 8 * it.h : it.panel === 'breakout' ? 4 * it.h : 0;
  if (cap) {
    const n = it.panel === 'block' ? 6 : 12;
    while (it.segs.length < cap) it.segs.push({ conn: '', n, target: '' });
    // cut off surplus empty slots at the end
    while (it.segs.length > cap && !it.segs[it.segs.length - 1].conn) it.segs.pop();
  }
}
