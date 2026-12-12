/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – i18n.js
 * Language of the interface (Deutsch / English). The code writes German texts; in English every text shown
 * on the page is translated through LANG_EN (lang-en.js): text nodes and the attributes title, placeholder and
 * aria-label, watched with a MutationObserver, plus the browser's confirm/prompt/alert. Texts with variable
 * parts are matched by patterns ("{} Gestelle" → "{} racks"). The Excel export translates its cells the same
 * way (own language setting); the Excel import translates English exports back before reading them.
 *
 * Names created by Rackfrog (aisles, rows, racks, rooms …) are written in the language active at that moment
 * with trf(); names the user typed are never changed. Built-in templates are renamed when the language changes.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */

/** Language of the interface: 'de' or 'en'. */
let LANG = 'de';
/** Lookup tables, built on first use: German → English and English → German (exact and patterns). */
const I18N = { de2en: null, en2de: null, cache: new Map() };
const normTxt = (s) => String(s).replace(/\s+/g, ' ').trim();
const escRe = (s) => s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
/** Name patterns only used for names Rackfrog creates (trf) – names in a project are never translated. */
const TRF_ONLY = new Set([
  'Warmgang {}',
  'Kaltgang {}',
  'Reihe {}',
  'Gestell {}',
  'Funktionsraum {}',
  'Gestellraum {}',
  'Arbeitsplatz {}',
  'Geräteraum',
  'Neue Gestellplanung',
]);
/** Builds one direction of the lookup tables. */
function i18nTable(pairs) {
  const exact = new Map(),
    pats = [],
    bareList = [];
  for (const [from, to] of pairs) {
    const f = normTxt(from);
    if (!f.includes('{}')) {
      if (!exact.has(f)) exact.set(f, to);
      continue;
    }
    // "{} Einstellungen" (icon + text) also matches the bare text "Einstellungen"
    const parts = f.split('{}');
    const tt = String(to);
    if (parts.length === 2 && (!parts[0].trim() || !parts[1].trim())) {
      const bare = (parts[0] + parts[1]).trim(),
        bt = tt.replace(/^\{\}\s?|\s?\{\}$/, '').trim();
      if (bare && bt && !bt.includes('{}')) bareList.push([bare, bt]);
    }
    const lit = parts.join('');
    // patterns need some real words, otherwise "{} {}" would match everything
    if (!/[A-Za-zÄÖÜäöüß]{2}/.test(lit)) continue;
    pats.push({
      re: new RegExp('^' + parts.map(escRe).join('([\\s\\S]*?)') + '$'),
      lit: parts.reduce((a, b) => (b.length > a.length ? b : a), ''),
      size: lit.length,
      to,
    });
  }
  // derived bare texts never replace explicit ones; a capital letter stays a capital letter
  for (const [bare, bt] of bareList)
    if (!exact.has(bare))
      exact.set(bare, /^[A-ZÄÖÜ]/.test(bare) ? bt.charAt(0).toUpperCase() + bt.slice(1) : bt);
  pats.sort((a, b) => b.size - a.size); // most specific first
  return { exact, pats };
}
function i18nInit() {
  if (I18N.de2en) return;
  const pairs = Object.entries(LANG_EN).filter(([k]) => !TRF_ONLY.has(k));
  I18N.de2en = i18nTable(pairs);
  I18N.en2de = i18nTable(pairs.map(([a, b]) => [b, a]));
}
/**
 * Translates one text with a table: exact match first, then patterns (variable parts are translated too),
 * then line by line and part by part for texts joined with " · " or " – " (tooltips, lists).
 */
function trWith(tab, s, depth = 0) {
  const k = normTxt(s);
  if (!k || !/[A-Za-zÄÖÜäöüß]/.test(k)) return s;
  const one = trOne(tab, k, depth);
  if (one != null) return one;
  if (/\n/.test(s) && depth < 3)
    return s
      .split('\n')
      .map((l) => trWith(tab, l, depth + 1))
      .join('\n');
  if (depth < 3)
    for (const sep of [' · ', ' – ', ': ']) {
      if (!k.includes(sep)) continue;
      const parts = k.split(sep);
      const t = parts.map((x) => trWith(tab, x, depth + 1));
      if (t.some((x, i) => x !== parts[i])) return t.join(sep);
    }
  return s;
}
/** Exact match or pattern for one text (null if none). */
function trOne(tab, k, depth = 0) {
  const ex = tab.exact.get(k);
  if (ex != null) return ex;
  for (const p of tab.pats) {
    if (p.lit && !k.includes(p.lit)) continue;
    const m = k.match(p.re);
    if (!m) continue;
    const g = m
      .slice(1)
      .map((x) => (depth < 3 ? trWith(tab, x, depth + 1) : (tab.exact.get(normTxt(x)) ?? x)));
    let i = 0;
    return /\{\d\}/.test(p.to)
      ? p.to.replace(/\{(\d)\}/g, (_, n) => g[n - 1] ?? '')
      : p.to.replace(/\{\}/g, () => g[i++] ?? '');
  }
  return null;
}
/** Text in the given language (default: the interface language). German texts pass through unchanged. */
function tr(s, lang = LANG) {
  if (lang !== 'en' || s == null || s === '') return s;
  i18nInit();
  const str = String(s);
  if (I18N.cache.has(str)) return I18N.cache.get(str);
  const m = str.match(/^([ \t]*)([\s\S]*?)([ \t]*)$/);
  const out = m[2] ? m[1] + trWith(I18N.de2en, m[2]) + m[3] : str;
  if (I18N.cache.size > 20000) I18N.cache.clear();
  I18N.cache.set(str, out);
  return out;
}
/** English text back to German (Excel import of English exports). */
function trBack(s) {
  i18nInit();
  return trWith(I18N.en2de, s);
}
/** A name pattern ("Warmgang {}") filled with values, in the interface language – for names Rackfrog creates. */
function trf(key, ...vals) {
  const t = LANG === 'en' ? LANG_EN[key] || key : key;
  let i = 0;
  return t.replace(/\{\}/g, () => vals[i++] ?? '');
}
/** Number and date format of the interface language. */
const LOCALE = () => (LANG === 'en' ? 'en-GB' : 'de-DE');

/* ---------- Translating the page ---------- */
const TR_ATTRS = ['title', 'placeholder', 'aria-label'];
/** Original (German) text of translated text nodes and attributes. */
const TR_NODE = new WeakMap(),
  TR_ATTR = new WeakMap();
/** Translates (or, in German, restores) one text node. */
function trTextNode(n) {
  const p = n.parentNode;
  if (!p || p.nodeName === 'TEXTAREA' || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE') return;
  const rec = TR_NODE.get(n);
  const orig = rec && n.data === rec.t ? rec.o : n.data;
  if (!rec && LANG === 'de') return;
  if (orig.length > 800) return;
  const t = tr(orig);
  // an <option> without value attribute uses its text as value – keep the German value for the code
  if (p.nodeName === 'OPTION' && t !== orig && !p.hasAttribute('value')) p.setAttribute('value', orig);
  if (n.data !== t) n.data = t;
  TR_NODE.set(n, { o: orig, t });
}
/** Translates (or restores) one attribute of an element. */
function trAttrOf(el, a) {
  const v = el.getAttribute(a);
  if (v == null) return;
  let rec = TR_ATTR.get(el);
  const r = rec && rec[a];
  const orig = r && v === r.t ? r.o : v;
  if (!r && LANG === 'de') return;
  const t = tr(orig);
  if (!rec) TR_ATTR.set(el, (rec = {}));
  rec[a] = { o: orig, t };
  if (v !== t) el.setAttribute(a, t);
}
/** Translates a subtree. */
function trTree(root) {
  if (!root) return;
  if (root.nodeType === 3) return trTextNode(root);
  if (root.nodeType !== 1 && root.nodeType !== 11) return;
  if (root.nodeType === 1) for (const a of TR_ATTRS) if (root.hasAttribute(a)) trAttrOf(root, a);
  for (const el of root.querySelectorAll('[title],[placeholder],[aria-label]'))
    for (const a of TR_ATTRS) if (el.hasAttribute(a)) trAttrOf(el, a);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) trTextNode(n);
}
/** True while translated nodes may exist (English, or German right after switching back). */
let trActive = false;
const trObserver = new MutationObserver((muts) => {
  if (!trActive) return;
  for (const m of muts) {
    if (m.type === 'childList') m.addedNodes.forEach(trTree);
    else if (m.type === 'characterData') trTextNode(m.target);
    else if (m.type === 'attributes') trAttrOf(m.target, m.attributeName);
  }
});
trObserver.observe(document.documentElement, {
  childList: true,
  subtree: true,
  characterData: true,
  attributes: true,
  attributeFilter: TR_ATTRS,
});
/* the browser's own dialogs */
{
  const c = window.confirm.bind(window),
    p = window.prompt.bind(window),
    a = window.alert.bind(window);
  window.confirm = (m) => c(tr(String(m ?? '')));
  window.prompt = (m, d) => p(tr(String(m ?? '')), d);
  window.alert = (m) => a(tr(String(m ?? '')));
}
/** Names of the built-in templates in both languages (to rename them when the language changes). */
function renameBuiltins() {
  if (typeof DEFAULT_TEMPLATES === 'undefined' || !Array.isArray(TPL)) return;
  const de = new Set(DEFAULT_TEMPLATES.flatMap((t) => [t.name, t.type].filter(Boolean)));
  const en = new Map([...de].filter((x) => LANG_EN[x]).map((x) => [LANG_EN[x], x]));
  for (const t of TPL)
    for (const k of ['name', 'type']) {
      const v = t[k];
      if (!v) continue;
      if (LANG === 'en' && de.has(v) && LANG_EN[v]) t[k] = LANG_EN[v];
      else if (LANG === 'de' && en.has(v)) t[k] = en.get(v);
    }
}
/** Sets the interface language (initial: from the browser on first start). */
function setLang(l, initial) {
  LANG = l === 'en' ? 'en' : 'de';
  UI.lang = LANG;
  document.documentElement.lang = LANG;
  I18N.cache.clear();
  if (LANG === 'en') trActive = true;
  renameBuiltins();
  // the empty project before the start page gets its names in the new language
  if (typeof STARTED !== 'undefined' && !STARTED && !rackList().length) S = blankProject();
  if (initial && LANG === 'de') return;
  trTree(document.body);
  if (initial) return;
  renderAll();
  if (!$('#startScreen').classList.contains('hidden')) showStart();
  persist();
}
