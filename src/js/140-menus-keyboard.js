/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – menus-keyboard.js
 * Context menu, keyboard shortcuts, search and header buttons.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Context menu at the mouse position. */
function ctxMenu(x, y, items, minW, cls = '') {
  closeCtx();
  const m = document.createElement('div');
  m.className = 'ctx ' + cls;
  if (minW) m.style.minWidth = minW + 'px';
  // an item is '-', [icon, label, fn] or { html, click(ev) } for a custom row (click returns true to close)
  m.innerHTML = items
    .map((it, i) =>
      it === '-'
        ? '<hr>'
        : Array.isArray(it)
          ? `<button data-i="${i}">${ic(it[0])}${it[1]}</button>`
          : `<div class="ctxrow" data-ci="${i}">${it.html}</div>`,
    )
    .join('');
  document.body.appendChild(m);
  m.style.left = Math.min(x, innerWidth - (minW || 220) - 10) + 'px';
  m.style.top = Math.min(y, innerHeight - m.offsetHeight - 10) + 'px';
  m.addEventListener('click', (ev) => {
    const row = ev.target.closest('[data-ci]');
    if (row) {
      if (items[+row.dataset.ci].click(ev)) closeCtx();
      return;
    }
    const b = ev.target.closest('button');
    if (!b) return;
    closeCtx();
    items[+b.dataset.i][2]();
  });
}
$('#main').addEventListener('contextmenu', (e) => {
  const dv = e.target.closest('.dev[data-item]');
  const rk = e.target.closest('.rack[data-rack]');
  if (!dv && !rk) return;
  e.preventDefault();
  let items = [];
  if (dv) {
    UI.sel = { t: 'item', id: dv.dataset.item };
    const f = findItem(dv.dataset.item);
    // right-click on a port of a front panel: path of that port, otherwise of the whole device
    const pg = e.target.closest('[data-port]');
    const pend = pg && { item: f.item.id, port: pg.dataset.port };
    const hasCab = cabledEnds(f.item).length;
    items = [
      ...(pend && cableAt(pend.item, pend.port)
        ? [['link', `Signalpfad ${endInfo(pend)?.name || ''} verfolgen`, () => openPathDialog(pend)]]
        : []),
      ...(hasCab ? [['link', 'Signalpfad verfolgen …', () => openDevicePaths(f.item.id)]] : []),
      ...(nicsOf(f.item).length ? [['edit', 'Ports & Transceiver …', () => openNicView(f.item.id)]] : []),
      ['cable', 'Patchen …', () => openCablingView(f.rack.id)],
      '-',
      [
        'edit',
        'Umbenennen',
        () => {
          renderInspector();
          const i = $('#inspector input[data-k=name]');
          i.focus();
          i.select();
        },
      ],
      ['copy', 'Duplizieren', () => duplicateItem(f.rack, f.item)],
      [
        'copy',
        'Kopieren (Strg+C)',
        () => {
          UI.sel = { t: 'item', id: f.item.id };
          copySel();
        },
      ],
      ...(CLIP ? [['file', 'Einfügen (Strg+V)', () => pasteClip()]] : []),
      [
        'filedl',
        'In anderes Projekt kopieren …',
        () => {
          if (!(UI.msel.length > 1 && UI.msel.includes(f.item.id))) UI.sel = { t: 'item', id: f.item.id };
          copyToProjectDialog();
        },
      ],
      [
        'rack',
        f.item.side === 'F' ? 'Auf Rückseite setzen' : 'Auf Vorderseite setzen',
        () => {
          const c = { ...f.item, side: f.item.side === 'F' ? 'B' : 'F' };
          if (c.side === 'B' && !c.full && !hasRear(f.rack))
            return toast(`${formLabel(f.rack.form)} hat keine Rückseite`, 'err');
          if (!fits(f.rack, c, f.item.id)) return toast('Kein Platz auf der anderen Seite', 'err');
          commit();
          f.item.side = c.side;
          renderAll();
        },
      ],
      [
        'move',
        'Umzug planen…',
        () => {
          commit();
          f.item.status = 'umzug';
          renderAll();
          setTimeout(() => $('#inspector input[data-k=moveTo]')?.focus(), 30);
        },
      ],
      [
        'check',
        'Offenen Punkt notieren…',
        () => {
          renderInspector();
          setTimeout(() => $('#todoNew')?.focus(), 30);
        },
      ],
      ['star', 'Als Vorlage speichern', () => actions('saveTpl', f)],
      '-',
      ['trash', 'Löschen', () => actions('delItem', f)],
    ];
  } else {
    UI.sel = { t: 'rack', id: rk.dataset.rack };
    const r = S.racks[rk.dataset.rack];
    items = [
      ['print', 'Gestellblatt (PDF)', () => printRacks([r.id])],
      ['cable', 'Patchen …', () => openCablingView(r.id)],
      ...(isPlace(r) ? [] : [['copy', 'Gestell duplizieren', () => actions('dupRack', { rack: r })]]),
      ...(isPlace(r)
        ? []
        : [
            ['copy', 'Gestell kopieren (Strg+C)', () => copySel()],
            ['filedl', 'In anderes Projekt kopieren …', () => copyToProjectDialog()],
          ]),
      ...(CLIP ? [['file', 'Einfügen (Strg+V)', () => pasteClip()]] : []),
      ['fill', 'Lücken mit Blindplatten füllen', () => actions('fillBlank', { rack: r })],
      '-',
      ['trash', 'Gestell löschen', () => actions('delRack', { rack: r })],
    ];
  }
  afterSelect();
  ctxMenu(e.clientX, e.clientY, items);
});
/** Closes the context menu. */
function closeCtx() {
  $$('.ctx').forEach((x) => x.remove());
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.ctx')) closeCtx();
  if (!e.target.closest('.search')) $('#searchRes').classList.add('hidden');
});

/* ---------- Keyboard shortcuts ---------- */
document.addEventListener('keydown', (e) => {
  const typing = e.target.matches('input,textarea,select');
  const mod = e.ctrlKey || e.metaKey;
  if ($('.modal-bg')) {
    if (e.key === 'Escape') closeModal();
    return;
  }
  if (!STARTED) return;
  if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey && !typing) {
    e.preventDefault();
    undo();
    return;
  }
  if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) && !typing) {
    e.preventDefault();
    redo();
    return;
  }
  if (mod && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveJson();
    return;
  }
  if (typing) {
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  if (e.key === 'Escape') {
    closeCtx();
    UI.sel = null;
    UI.msel = [];
    afterSelect();
    return;
  }
  if (mod && e.key.toLowerCase() === 'c' && UI.view === 'racks') {
    if (copySel()) e.preventDefault();
    return;
  }
  if (mod && e.key.toLowerCase() === 'v' && UI.view === 'racks') {
    e.preventDefault();
    pasteClip();
    return;
  }
  if (UI.msel.length > 1 && selIds().length > 1) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      multiDelete();
      return;
    }
    if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      multiDuplicate();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      multiMove(e.key === 'ArrowUp' ? 1 : -1);
      return;
    }
  }
  if (e.key === '/') {
    e.preventDefault();
    $('#globalSearch').focus();
    return;
  }
  if (e.key.toLowerCase() === 'f' && !mod && UI.view === 'racks') {
    UI.face = UI.face === 'F' ? 'B' : 'F';
    renderMain();
    return;
  }
  const s = resolveSel();
  if (!s) return;
  if (s.card) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      actions('cardDel', s);
    }
    return;
  }
  if (s.item) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      actions('delItem', s);
    }
    if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      duplicateItem(s.rack, s.item);
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const d = e.key === 'ArrowUp' ? 1 : -1;
      const c = { ...s.item, u: s.item.u + d };
      if (fits(s.rack, c, s.item.id)) {
        commit();
        s.item.u = c.u;
        renderAll();
      }
    }
  } else if (s.door && (e.key === 'Delete' || e.key === 'Backspace')) {
    e.preventDefault();
    actions('delDoor', s);
  } else if (s.rack && e.key === 'Delete') {
    actions('delRack', s);
  }
});

/* ---------- Search ---------- */
/** Shows the clear button (×) of a search field only while it holds text. */
function syncClear() {
  $$('[data-clear]').forEach((b) => b.classList.toggle('show', !!$('#' + b.dataset.clear).value));
}
$$('[data-clear]').forEach((b) => {
  const f = $('#' + b.dataset.clear);
  f.addEventListener('input', syncClear);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    f.value = '';
    f.dispatchEvent(new Event('input', { bubbles: true }));
    f.focus();
  });
});
$('#globalSearch').addEventListener('input', (e) => {
  const q = e.target.value.trim().toLowerCase();
  UI.hilite = q;
  const box = $('#searchRes');
  if (UI.view === 'racks') renderMain();
  if (!q) {
    box.classList.add('hidden');
    return;
  }
  const res = [];
  for (const r of rackList()) if ((r.name + ' ' + r.func).toLowerCase().includes(q)) res.push({ r });
  for (const r of rackList())
    for (const it of r.items) {
      const tg = (it.segs || []).map((s) => s.target).join(' ');
      if (
        (it.name + ' ' + it.type + ' ' + it.note + ' ' + tg + ' ' + (it.vendor || ''))
          .toLowerCase()
          .includes(q)
      )
        res.push({ r, it });
    }
  box.innerHTML =
    res
      .slice(0, 60)
      .map(
        (x, i) =>
          `<div class="r" data-i="${i}"><b>${esc(x.it ? x.it.name : x.r.name)}</b><div class="s">${x.it ? `${esc(x.r.name)} · HE ${x.it.u} · ${esc(x.it.cat === 'patch' ? patchShort(x.it) : x.it.type)}` : 'Gestell · ' + esc(x.r.func)}</div></div>`,
      )
      .join('') || '<div class="r s">Nichts gefunden</div>';
  box.classList.remove('hidden');
  box._res = res;
});
$('#searchRes').addEventListener('click', (e) => {
  const r = e.target.closest('[data-i]');
  if (!r) return;
  const x = $('#searchRes')._res[+r.dataset.i];
  UI.sel = x.it ? { t: 'item', id: x.it.id } : { t: 'rack', id: x.r.id };
  if (x.it && !(x.it.side === UI.face || x.it.full || UI.face === 'FB')) UI.face = x.it.side;
  UI.view = 'racks';
  renderAll();
  scrollToSel();
  $('#searchRes').classList.add('hidden');
});

/* ---------- Header buttons ---------- */
$('#viewSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  if (b.dataset.v === 'floor' && curRoom()?.kind === 'func') {
    toast('Funktionsräume haben keinen Grundriss', 'err');
    return;
  }
  UI.view = b.dataset.v;
  renderAll();
});
$('#projName').addEventListener('change', (e) => {
  commit();
  S.name = e.target.value || 'Gestellplanung';
  persist();
});
$('#undoBtn').onclick = undo;
$('#redoBtn').onclick = redo;
$('#warnBtn').onclick = () => {
  UI.view = 'overview';
  renderAll();
  setTimeout(() => {
    const w = $('.warnlist');
    w && w.scrollIntoView({ behavior: 'smooth' });
  }, 30);
};
$('#exportBtn').onclick = () =>
  exportXlsx().catch((err) => {
    console.error(err);
    toast('Export fehlgeschlagen: ' + err.message, 'err');
  });
$('#newTplBtn').onclick = () => tplEditor(null);
$('#newCatBtn').onclick = () => ucatEditor(null);
$('#tplExport').onclick = () =>
  download(
    new Blob(
      [
        JSON.stringify(
          {
            rackfrog: 'templates',
            version: APP_VER,
            templates: TPL,
            vendors: VEN,
            categories: UCATS,
            library: LIB,
            importAliases: IMPORT_ALIASES,
          },
          null,
          1,
        ),
      ],
      { type: 'application/json' },
    ),
    'Rackfrog-Vorlagen_' + fileStamp() + '.json',
  );
$('#tplImport').onclick = () => $('#fileTpl').click();
$('#fileTpl').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const raw = JSON.parse(await f.text());
    // Accepts the old format (plain array) and the new backup object
    const a = Array.isArray(raw) ? raw : Array.isArray(raw && raw.templates) ? raw.templates : null;
    if (!a) throw Error('Keine Vorlagenliste');
    const names = new Set(TPL.map((t) => t.name));
    let n = 0;
    a.forEach((t) => {
      if (!names.has(t.name)) {
        TPL.push(normTpl({ ...t, id: uid() }));
        n++;
      }
    });
    const extra = [];
    if (!Array.isArray(raw)) {
      const v0 = VEN.length,
        c0 = UCATS.length;
      absorbExtras({ vendors: raw.vendors, ucats: raw.categories });
      if (raw.library && absorbLib(raw.library)) extra.push('Farben und Gerätetypen');
      if (VEN.length > v0) extra.push(VEN.length - v0 + ' Hersteller');
      if (UCATS.length > c0) extra.push(UCATS.length - c0 + ' Kategorien');
      if (raw.importAliases) {
        for (const k of ['block', 'generic', 'breakout']) {
          const merged = [
            ...new Set([
              ...aliasList(k),
              ...String(raw.importAliases[k] || '')
                .split(/[,;]/)
                .map((x) => x.trim())
                .filter(Boolean),
            ]),
          ];
          IMPORT_ALIASES[k] = merged.join(', ');
        }
        extra.push('Import-Kürzel');
      }
    }
    renderTemplates();
    renderInspector();
    persist();
    toast(n + ' Vorlagen geladen' + (extra.length ? ' · ' + extra.join(', ') : ''), 'ok');
  } catch (err) {
    toast('Datei ungültig: ' + err.message, 'err');
  }
};
$('#menuBtn').onclick = (e) => {
  e.stopPropagation();
  // a second click on the three dots closes the menu again
  if ($('.ctx.mainmenu')) {
    closeCtx();
    return;
  }
  const r = e.currentTarget.getBoundingClientRect();
  ctxMenu(
    r.right - 300,
    r.bottom + 6,
    [
      ['plus', 'Neuer Plan …', () => newPlanDialog()],
      ['home', 'Zur Startseite (Projekte)', goStart],
      ['file', 'Projekt öffnen (.json)', () => $('#fileJson').click()],
      ['xlimp', 'Excel importieren …', () => $('#fileXlsx').click()],
      ['filedl', 'Projekt sichern (.json)  Strg+S', saveJson],
      '-',
      ['wand', 'Import-Assistent öffnen', () => openWizard()],
      ['gear', 'Einstellungen …', () => openSettings()],
      ['tag', 'Hersteller verwalten …', () => vendorManager()],
      ['print', 'Gestellblätter drucken / PDF', () => printDialog()],
      {
        html: `<span class="ctxlbl">${ic(UI.theme === 'light' ? 'sun' : 'moon')}Design</span><div class="seg full themeseg">${THEMES.map(([k, l]) => `<button data-theme-set="${k}" class="${UI.theme === k ? 'on' : ''}" title="${esc(l)}">${esc(l.replace(/^Dunkel [ABC] – /, ''))}</button>`).join('')}</div>`,
        click: (ev) => {
          const b = ev.target.closest('[data-theme-set]');
          if (!b) return false;
          setTheme(b.dataset.themeSet);
          $$('.themeseg button').forEach((x) => x.classList.toggle('on', x === b));
          return false; // stay open so the designs can be compared
        },
      },
      {
        html: `<span class="ctxlbl">${ic('info')}Sprache</span><div class="seg full langseg">${[
          ['de', 'Deutsch'],
          ['en', 'English'],
        ]
          .map(([k, l]) => `<button data-lang-set="${k}" class="${LANG === k ? 'on' : ''}">${l}</button>`)
          .join('')}</div>`,
        click: (ev) => {
          const b = ev.target.closest('[data-lang-set]');
          if (!b) return false;
          if (b.dataset.langSet !== LANG) setLang(b.dataset.langSet);
          return true;
        },
      },
      '-',
      [
        'trash',
        'Vorlagen auf Standard zurücksetzen',
        () => {
          if (confirm('Alle Vorlagen durch die Standardvorlagen ersetzen?')) {
            TPL = [...DEFAULT_TEMPLATES, ...NEXUS_TEMPLATES.map(clone)].map(normTpl);
            renderTemplates();
            persist();
          }
        },
      ],
      '-',
      ['info', 'Über Rackfrog / Lizenzen', aboutDialog],
    ],
    300,
    'mainmenu',
  );
};
/** Saves the project as JSON file. */
function saveJson() {
  download(
    new Blob([JSON.stringify({ ...S, templates: TPL, vendors: VEN, ucats: UCATS, library: LIB }, null, 1)], {
      type: 'application/json',
    }),
    safeName(S.name || 'Rackfrog') + '_' + fileStamp() + '.json',
  );
  toast('Projekt gesichert', 'ok');
}
$('#fileJson').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const p = JSON.parse(await f.text());
    if (!p.aisles || !p.racks) throw Error('Kein Gestellplan-Projekt');
    absorbExtras(p);
    beginNewProject(); // opened files become a new project, nothing is overwritten
    S = p;
    migrate(S);
    UI.room = S.rooms[0]?.id || null;
    STARTED = false;
    startDone();
    persist();
    toast('Projekt geladen', 'ok');
  } catch (err) {
    toast('Datei ungültig: ' + err.message, 'err');
  }
};
/** Adds templates that are not yet present. */
function mergeTemplates(list) {
  const names = new Set(TPL.map((t) => t.name));
  list.forEach((t) => {
    if (!names.has(t.name)) TPL.push(normTpl({ ...t, id: uid() }));
  });
}
/** File-system safe name. */
const safeName = (s) => (s || 'Rackfrog').replace(/[^\wäöüÄÖÜß .-]+/g, '_').trim();
/** Downloads a blob as file. */
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

/* ---------- About / licenses ---------- */
/** Dialog with version, license of Rackfrog, disclaimer and the third-party notices embedded in the page. */
function aboutDialog() {
  const txt = (id) => ($('#' + id) ? $('#' + id).textContent.trim() : 'Lizenztext nicht gefunden.');
  const bg = modal(
    'Über Rackfrog',
    `<div class="about">
      <p><b>Rackfrog ${APP_VER}</b> – Planung von 19"-Gestellen im Browser.<br>Copyright © 2026 MrRadkrabbe</p>
      <p>Lizenz: <b>Mozilla Public License 2.0</b> (MPL-2.0). Rackfrog ist ein privates Projekt. Es gibt keinen Support und keine Gewähr;
        die Nutzung erfolgt auf eigene Gefahr (siehe Abschnitte 6 und 7 der Lizenz).</p>
      <p>Eingebettet ist ExcelJS 4.4.0 (MIT) mit den davon mitgelieferten Paketen – deren Lizenzhinweise stehen unter „Drittanbieter“.</p>
      <div class="seg full" style="margin:10px 0"><button class="on" data-lic="lic-own">Rackfrog (MPL 2.0)</button><button data-lic="lic-third">Drittanbieter</button></div>
      <pre class="lictext">${esc(txt('lic-own'))}</pre>
    </div>`,
    [{ label: 'Schließen', primary: true }],
  );
  bg.querySelector('.modal').classList.add('wide');
  bg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lic]');
    if (!b) return;
    bg.querySelectorAll('[data-lic]').forEach((x) => x.classList.toggle('on', x === b));
    const pre = bg.querySelector('.lictext');
    pre.textContent = txt(b.dataset.lic);
    pre.scrollTop = 0;
  });
}
