/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – boot.js
 * Boot: load data and show the start screen.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
load();
// language: the stored choice, else the browser's language on first start
setLang(UI.lang || ((navigator.language || '').toLowerCase().startsWith('de') ? 'de' : 'en'), true);
renderAll();
showStart();
window.addEventListener('beforeunload', () => {
  try {
    localStorage.setItem(LS_VEN, JSON.stringify(VEN));
    localStorage.setItem(LS_UC, JSON.stringify(UCATS));
  } catch (e) {}
  if (!STARTED) return;
  try {
    saveCurrentProject();
    localStorage.setItem(LS_TPL, JSON.stringify(TPL));
  } catch (e) {}
});
