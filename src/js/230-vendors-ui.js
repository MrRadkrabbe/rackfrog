/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – vendors-ui.js
 * Dialogs for vendors and custom template categories.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Dialog to manage vendors. */
function vendorManager(focusNew) {
  let V = clone(VEN);
  const rowsHtml = () =>
    V.map(
      (v, i) => `<div class="vrow" data-i="${i}">
     <span class="vprev">${v.img ? `<span class="vbadge img"><img src="${v.img}"></span>` : `<span class="vbadge" style="background:${v.color}">${esc(v.code || '?')}</span>`}</span>
     <input data-vf="name" value="${esc(v.name)}" placeholder="Name">
     <input data-vf="code" value="${esc(v.code)}" maxlength="5" placeholder="Kürzel">
     <input data-vf="color" type="color" value="${v.color || '#5d6b7a'}">
     <label class="btn ghost" title="Eigenes Bild (PNG/SVG/JPG) hochladen">${ic('file')}Bild<input type="file" accept="image/*" data-vf="img" hidden></label>
     ${v.img ? `<button class="minibtn" data-va="noimg" title="Bild entfernen">${ic('x', 'i', 'width:13px;height:13px')}</button>` : '<span></span>'}
     <button class="minibtn" data-va="del" title="Hersteller löschen">${ic('trash', 'i', 'width:14px;height:14px')}</button></div>`,
    ).join('');
  const body = `<p class="wctx" style="margin-top:0">Hersteller erscheinen als Badge oben rechts im Eigenschaftenbereich. Statt des Kürzels kann ein eigenes Bild hinterlegt werden (z. B. aus euren Unterlagen); es wird im Projekt gespeichert.</p><div id="vlist">${rowsHtml()}</div>
    <div class="actions"><button class="btn" data-va="add">${ic('plus')}Hersteller hinzufügen</button></div>`;
  const bg = modal(
    `${ic('tag', 'i', 'vertical-align:-3px')} Hersteller verwalten`,
    body,
    [
      { label: 'Abbrechen' },
      {
        label: 'Übernehmen',
        primary: true,
        fn: () => {
          const old = new Map(VEN.map((v) => [v.id, v.name]));
          V = V.filter((v) => v.name.trim());
          const ren = new Map();
          V.forEach((v) => {
            const o = old.get(v.id);
            if (o && o !== v.name) ren.set(o, v.name);
          });
          if (ren.size) {
            commit();
            for (const r of Object.values(S.racks))
              for (const it of r.items) if (ren.has(it.vendor)) it.vendor = ren.get(it.vendor);
            TPL.forEach((t) => {
              if (ren.has(t.vendor)) t.vendor = ren.get(t.vendor);
            });
          }
          VEN = V;
          renderAll();
          toast('Hersteller gespeichert', 'ok');
        },
      },
    ],
    true,
  );
  const list = bg.querySelector('#vlist');
  const redraw = () => {
    list.innerHTML = rowsHtml();
  };
  list.addEventListener('input', (e) => {
    const row = e.target.closest('.vrow');
    const f = e.target.dataset.vf;
    if (!row || !f || f === 'img') return;
    const v = V[+row.dataset.i];
    v[f] = f === 'code' ? e.target.value.toUpperCase() : e.target.value;
    if (f !== 'name') {
      const pv = row.querySelector('.vprev');
      pv.innerHTML = v.img
        ? `<span class="vbadge img"><img src="${v.img}"></span>`
        : `<span class="vbadge" style="background:${v.color}">${esc(v.code || '?')}</span>`;
    }
  });
  list.addEventListener('change', (e) => {
    if (e.target.dataset.vf !== 'img') return;
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 400000) {
      toast('Bild ist zu groß (max. 400 kB)', 'err');
      return;
    }
    const row = e.target.closest('.vrow');
    const rd = new FileReader();
    rd.onload = () => {
      V[+row.dataset.i].img = rd.result;
      redraw();
    };
    rd.readAsDataURL(file);
  });
  bg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-va]');
    if (!b) return;
    const a = b.dataset.va;
    const row = b.closest('.vrow');
    if (a === 'add') {
      V.push({ id: uid(), name: '', code: '', color: '#5d6b7a', m: '', img: '' });
      redraw();
      const ins = list.querySelectorAll('.vrow:last-child input[data-vf=name]');
      ins[0]?.focus();
      list.scrollTop = 1e6;
    }
    if (a === 'del' && row) {
      V.splice(+row.dataset.i, 1);
      redraw();
    }
    if (a === 'noimg' && row) {
      V[+row.dataset.i].img = '';
      redraw();
    }
  });
  if (focusNew) bg.querySelector('[data-va=add]').click();
}

/* ---------- Custom template categories ---------- */
/** Dialog to create or edit a custom template category. */
function ucatEditor(c, onSave) {
  const isNew = !c;
  const x = c ? { ...c } : { id: 'uc_' + uid(), name: '', color: '#4797ff' };
  const bg = modal(
    isNew ? 'Neue Kategorie' : 'Kategorie bearbeiten',
    `<div class="grid2">${fld('Name', `<input id="ucName" value="${esc(x.name)}" placeholder="z. B. Video-Infrastruktur">`)}${fld('Farbe', colorField(x.color, 'id="ucColor"'))}</div>
    <div class="wctx">Eigene Kategorien ordnen die Vorlagen in der Seitenleiste und lassen sich Geräten im Inspector zuweisen. Die Geräte übernehmen die Farbe der Kategorie (auch in der Excel bei „Einfärbung nach Kategorie“).</div>`,
    [
      ...(isNew
        ? []
        : [
            {
              label: `${ic('trash')}Löschen`,
              fn: () => {
                if (
                  !confirm(
                    `Kategorie „${x.name}“ löschen? Die Vorlagen bleiben erhalten und wandern in ihre Grundkategorie.`,
                  )
                )
                  return false;
                UCATS = UCATS.filter((u) => u.id !== x.id);
                TPL.forEach((t) => {
                  if (t.group === x.id) t.group = '';
                });
                for (const r of Object.values(S.racks))
                  for (const it of r.items) if (it.group === x.id) it.group = '';
                renderAll();
                persist();
              },
            },
          ]),
      { label: 'Abbrechen' },
      {
        label: 'Speichern',
        primary: true,
        fn: (bg) => {
          x.name = bg.querySelector('#ucName').value.trim();
          x.color = bg.querySelector('#ucColor').value;
          if (!x.name) {
            toast('Bitte einen Namen eingeben', 'err');
            return false;
          }
          if (isNew) UCATS.push(x);
          else Object.assign(c, x);
          renderAll();
          persist();
          if (isNew && onSave) onSave(x);
          toast('Kategorie gespeichert', 'ok');
        },
      },
    ],
  );
  setTimeout(() => bg.querySelector('#ucName').focus(), 30);
}
