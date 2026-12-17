/*
 * Copyright (c) 2026 MrRadkrabbe
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
/*
 * Rackfrog – dialogs.js
 * Modal dialogs, notifications and the template editor.
 *
 * All files in src/js are concatenated in file-name order into one script by tools/build.mjs.
 * Top-level declarations are therefore shared between files.
 */
/** Short notification at the bottom. */
function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.innerHTML = (kind === 'err' ? ic('warn') : kind === 'ok' ? ic('ok') : '') + esc(msg);
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 2800);
}
/** Opens a modal dialog (closes any open one). */
function modal(title, body, buttons, wide) {
  closeModal();
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}"><div class="modal-h"><h3>${title}</h3><button class="btn ghost icon" data-x>${ic('x')}</button></div><div class="modal-b">${body}</div><div class="modal-f">${buttons.map((b, i) => `<button class="btn ${b.primary ? 'primary' : ''}" data-b="${i}">${b.label}</button>`).join('')}</div></div>`;
  document.body.appendChild(bg);
  // close on the backdrop only if the press also started there: selecting text in a field and
  // releasing the mouse outside the dialog must not close it
  let downOnBg = false;
  bg.addEventListener('mousedown', (e) => (downOnBg = e.target === bg));
  bg.addEventListener('click', (e) => {
    if ((e.target === bg && downOnBg) || e.target.closest('[data-x]')) closeModal();
    const b = e.target.closest('[data-b]');
    if (b) {
      const r = buttons[+b.dataset.b].fn?.(bg);
      if (r !== false) closeModal();
    }
  });
  return bg;
}
/** Closes the modal dialog. */
function closeModal() {
  $$('.modal-bg').forEach((m) => m.remove());
}
/** Dialog to create or edit a template. */
function tplEditor(t) {
  const isNew = !t;
  const x = t ? clone(t) : normTpl({ name: 'Neue Vorlage', vendor: '', devtype: '' });
  const segs = x.segs || [];
  const zL = segs.filter((s) => s.conn === 'LCDU').length,
    zC = segs.filter((s) => s.conn === 'CAT').length,
    fsN = segs.filter((s) => s.conn).length,
    dw = segs[0] || { conn: 'LCDU', n: 24 };
  const venOpts = { '': '—', ...Object.fromEntries(VEN.map((v) => [v.name, v.name])) };
  if (x.vendor && !venOpts[x.vendor]) venOpts[x.vendor] = x.vendor;
  const grpOpts = {
    '': 'Automatisch (nach Kategorie)',
    ...Object.fromEntries(UCATS.map((c) => [c.id, c.name])),
  };
  const body = `<div id="tplForm">
    <div class="grid2">${fld('Name', inp('name', x.name))}${fld('Gerätetyp / Modell', inp('type', x.type))}</div>
    <div class="grid3">${fld('Kategorie', sel('cat', x.cat, Object.fromEntries(Object.entries(CATS).map(([k, v]) => [k, v.label]))))}${fld('Höhe (HE)', inp('h', x.h, 'number', 'min="1"'))}${fld('Breite', sel('half', x.half || '', { '': '19" voll', L: '½ Breite', T1: '⅓ Breite' }))}</div>
    <div class="grid2">${fld('Seitenleisten-Kategorie', sel('group', x.group || '', grpOpts))}${fld('Farbe', colorField(itemColor(x), 'data-k="color"'))}</div>
    <div data-sec="vendor"><h4 class="sech">Hersteller</h4><div class="grid2">${fld('Hersteller', sel('vendor', x.vendor || '', venOpts))}<div data-sec="active">${fld('Gerätetyp', sel('devtype', x.devtype || guessType(x) || 'other', DEVTYPES))}</div></div></div>
    <div class="grid2">${fld('Icon', `<input type="hidden" data-k="icon" value="${esc(x.icon || '')}"><button type="button" class="btn ghost iconbtn" id="tplIcon">${ic(devIcon(x))}<span>${x.icon ? 'Eigenes Icon' : 'Automatisch'}</span></button>`)}<div></div></div>
    <div data-sec="nics"><h4 class="sech">Netzwerkschnittstellen</h4><div id="tplNics"></div><div id="tplFace" class="tplface"></div></div>
    <div data-sec="power"><h4 class="sech">Leistungsaufnahme</h4><div class="grid3">${fld('Elektro (W)', inp('elec', x.elec, 'number'))}${fld('Klima (W, leer = automatisch)', inp('klima', x.klimaAuto ? '' : x.klima, 'number'))}${fld('Wertquelle', sel('src', x.src, SRC))}</div>
      <div class="grid3">${fld('Netzteile (Anzahl)', inp('psuN', tplPsuN(x), 'number', 'min="1" max="8"'))}<div class="minihint" style="grid-column:span 2;align-self:end">Beim Einbauen werden die Netzteile reihum auf die Stromkreise verteilt (NT 1 → A, NT 2 → B …).</div></div>
      <div data-sec="active" class="grid2">${fld('Luftstrom', sel('airflow', x.airflow === 'none' ? 'f2b' : x.airflow, AIRFLOW))}<div></div></div></div>
    <div data-sec="patch"><h4 class="sech">Patchfeld</h4><div class="grid2">${fld('Bauart', sel('panel', x.panel || 'block', { block: panelName('block') + ' (6er-Blöcke)', generic: panelName('generic'), breakout: panelName('breakout') }))}${fld('Medium', sel('media', x.media, arrOpts(MEDIA)))}</div>
      <div data-pan="block" class="grid2">${fld('LCDU-Blöcke (je 6)', `<input data-k="zL" type="number" min="0" max="8" value="${x.panel === 'block' ? zL : 8}">`)}${fld('CAT-Blöcke (je 6)', `<input data-k="zC" type="number" min="0" max="8" value="${x.panel === 'block' ? zC : 0}">`)}</div>
      <div data-pan="breakout" class="grid2">${fld('Kassetten (je 12× LCDU / 3× MPO)', `<input data-k="fsN" type="number" min="0" max="4" value="${x.panel === 'breakout' ? fsN : 4}">`)}<div></div></div>
      <div data-pan="generic" class="grid2">${fld('Steckertyp', sel('dwConn', x.panel === 'generic' ? dw.conn : 'LCDU', Object.fromEntries(Object.keys(CONN).map((k) => [k, k]))))}${fld('Anzahl Ports', `<input data-k="dwN" type="number" min="0" max="96" value="${x.panel === 'generic' ? dw.n : 24}">`)}</div></div>
    ${tog('full', x.full, 'Volle Bautiefe (belegt Vorder- und Rückseite)')}</div>`;
  const bg = modal(
    isNew ? 'Neue Vorlage' : 'Vorlage bearbeiten',
    body,
    [
      { label: 'Abbrechen' },
      {
        label: 'Speichern',
        primary: true,
        fn: (bg) => {
          const g = (k) => bg.querySelector(`[data-k=${k}]`);
          x.name = g('name').value || 'Vorlage';
          x.type = g('type').value;
          x.cat = g('cat').value;
          x.h = Math.max(1, num(g('h').value) || 1);
          x.half = g('half').value || null;
          x.group = g('group').value;
          x.icon = g('icon').value;
          x.nics = tnics.filter((n) => +n.n > 0);
          const isP = x.cat === 'patch',
            pow = !['patch', 'cable', 'blank'].includes(x.cat),
            act = ACTIVE.has(x.cat);
          x.vendor = x.cat === 'cable' || x.cat === 'blank' ? '' : g('vendor').value;
          x.devtype = act ? g('devtype').value : '';
          if (pow) {
            x.elec = num(g('elec').value);
            const kl = num(g('klima').value);
            x.klimaAuto = kl == null;
            x.klima = kl;
            x.src = g('src').value;
            const pn = Math.max(1, Math.min(8, Math.round(num(g('psuN').value) || 1)));
            if (pn > 1) x.psuN = pn;
            else delete x.psuN;
          } else {
            delete x.psuN;
            x.elec = null;
            x.klima = null;
            x.klimaAuto = true;
            x.src = '';
          }
          x.airflow = act ? g('airflow').value : 'none';
          if (isP) {
            x.panel = g('panel').value;
            x.media = g('media').value;
            if (x.panel === 'block') {
              const cap = 8 * x.h;
              const a = Math.max(0, Math.min(cap, num(g('zL').value) || 0)),
                b = Math.max(0, Math.min(cap - a, num(g('zC').value) || 0));
              x.segs = [
                ...Array(a)
                  .fill(0)
                  .map(() => ({ conn: 'LCDU', n: 6, target: '' })),
                ...Array(b)
                  .fill(0)
                  .map(() => ({ conn: 'CAT', n: 6, target: '' })),
              ];
            } else if (x.panel === 'breakout') {
              const n = Math.max(0, Math.min(4 * x.h, num(g('fsN').value) || 0));
              x.segs = Array(n)
                .fill(0)
                .map(() => ({ conn: 'CASS', n: 12, target: '' }));
            } else {
              const n = Math.max(0, Math.round(num(g('dwN').value) || 0));
              x.segs = n ? [{ conn: g('dwConn').value, n, target: '' }] : [];
            }
            ensureSlots(x);
          } else {
            x.panel = '';
            x.segs = [];
          }
          x.full = g('full').checked;
          const col = g('color').value;
          const def = (groupOf(x) || CATS[x.cat]).color;
          x.color = col.toLowerCase() === def.toLowerCase() ? '' : col;
          if (isNew) TPL.push(x);
          else {
            Object.assign(t, x);
            if (!x.psuN) delete t.psuN;
          }
          UI.closedCats[x.group ? 'u:' + x.group : x.cat] = false;
          renderTemplates();
          persist();
          toast('Vorlage gespeichert', 'ok');
        },
      },
    ],
    true,
  );
  // network interfaces of the template (same rows as in the inspector)
  let tnics = clone(x.nics || []);
  const drawNics = () => {
    const forms = Object.keys(PORT_FORMS),
      kinds = [{ id: '', name: 'Ohne Funktion' }, ...portKinds()];
    const MARKS = [
      ['', 'Keine Markierung'],
      ['#8fe33a', 'Grün'],
      ['#4fb3e8', 'Blau'],
      ['#e5c33b', 'Gelb'],
      ['#e5484d', 'Rot'],
    ];
    const lay = (n, i) =>
      `<div class="niclay"><select data-tn="${i}" data-nf="rows" title="Reihen auf der Frontplatte"><option value="">Reihen: auto</option><option value="1" ${+n.rows === 1 ? 'selected' : ''}>1 Reihe</option><option value="2" ${+n.rows === 2 ? 'selected' : ''}>2 Reihen</option></select><select data-tn="${i}" data-nf="ord" title="Zählung"><option value="">1 oben, 2 unten</option><option value="row" ${n.ord === 'row' ? 'selected' : ''}>Zeilenweise</option></select><input type="number" min="0" max="32" data-tn="${i}" data-nf="blk" value="${n.blk || ''}" placeholder="Block" title="Spalten je Block (Abstand dazwischen), leer = ohne"><select data-tn="${i}" data-nf="mark" title="Farbige Markierung der Nummern">${MARKS.map(([v, l]) => `<option value="${v}" ${v === (n.mark || '') ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
    bg.querySelector('#tplNics').innerHTML =
      tnics
        .map(
          (n, i) =>
            `<div class="nicrow"><input type="number" min="0" max="128" data-tn="${i}" data-nf="n" value="${n.n}"><select data-tn="${i}" data-nf="form">${forms.map((f) => `<option ${f === n.form ? 'selected' : ''}>${f}</option>`).join('')}</select><select data-tn="${i}" data-nf="kind">${kinds.map((k) => `<option value="${esc(k.id)}" ${k.id === n.kind ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select><button type="button" class="minibtn" data-tndel="${i}">${ic('x', 'i', 'width:13px;height:13px')}</button><input class="nicpre" data-tn="${i}" data-nf="pre" value="${esc(n.pre ?? '')}" placeholder="Präfix" title="Präfix der Portnamen, z. B. Eth1/ (leer = Standard)"><input class="nicstart" type="number" min="0" data-tn="${i}" data-nf="start" value="${n.start ?? ''}" placeholder="auto" title="Erste Portnummer (leer = fortlaufend)">${lay(n, i)}</div>`,
        )
        .join('') + `<button type="button" class="btn ghost" data-tnadd>${ic('plus')}Schnittstelle</button>`;
    drawFace();
  };
  /** Live preview of the front panel (switches and routers). */
  const drawFace = () => {
    const box = bg.querySelector('#tplFace');
    if (!box) return;
    const pv = {
      id: 'tplpv',
      name: bg.querySelector('[data-k=name]')?.value || '',
      type: bg.querySelector('[data-k=type]')?.value || '',
      devtype: bg.querySelector('[data-k=devtype]')?.value || x.devtype,
      h: +(bg.querySelector('[data-k=h]')?.value || x.h || 1),
      nics: tnics,
    };
    box.innerHTML = isFaceDev(pv)
      ? `<div class="setlbl">Vorschau der Frontplatte</div>${faceplateSvg(pv, { px: 1.45 })}`
      : '';
  };
  drawNics();
  const nicBox = bg.querySelector('#tplNics');
  nicBox.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.dataset.tn) return;
    const n = tnics[+t.dataset.tn];
    const f = t.dataset.nf;
    if (f === 'n') n.n = Math.max(0, Math.min(128, Math.round(+t.value || 0)));
    else if (f === 'pre') t.value === '' ? delete n.pre : (n.pre = t.value);
    else if (f === 'start')
      t.value !== '' && +t.value >= 0 ? (n.start = Math.round(+t.value)) : delete n.start;
    else if (f === 'rows' || f === 'blk') +t.value > 0 ? (n[f] = Math.round(+t.value)) : delete n[f];
    else if ((f === 'ord' || f === 'mark') && !t.value) delete n[f];
    else n[f] = t.value;
    drawFace();
  });
  nicBox.addEventListener('change', (e) => {
    if (e.target.dataset.tn) drawFace();
  });
  bg.addEventListener('input', (e) => {
    if (['name', 'type', 'h', 'devtype'].includes(e.target.dataset?.k)) drawFace();
  });
  nicBox.addEventListener('click', (e) => {
    if (e.target.closest('[data-tnadd]')) {
      const last = tnics.at(-1);
      tnics.push({ n: 1, form: last?.form || 'RJ45', kind: last?.kind || 'mgmt' });
      drawNics();
    }
    const d = e.target.closest('[data-tndel]');
    if (d) {
      tnics.splice(+d.dataset.tndel, 1);
      drawNics();
    }
  });
  bg.querySelector('#tplIcon').onclick = (e) => {
    const hid = bg.querySelector('[data-k=icon]'),
      btn = e.currentTarget;
    iconPicker(btn, hid.value, (k) => {
      hid.value = k;
      const cur = {
        ...x,
        icon: k,
        cat: bg.querySelector('[data-k=cat]').value,
        devtype: bg.querySelector('[data-k=devtype]').value,
      };
      btn.innerHTML = `${ic(devIcon(cur))}<span>${k ? 'Eigenes Icon' : 'Automatisch'}</span>`;
    });
  };
  const form = bg.querySelector('#tplForm');
  const upd = () => {
    const c = form.querySelector('[data-k=cat]').value,
      pan = form.querySelector('[data-k=panel]').value;
    const show = (sel, on) =>
      form.querySelectorAll(sel).forEach((el) => (el.style.display = on ? '' : 'none'));
    show('[data-sec=patch]', c === 'patch');
    show('[data-sec=power]', !['patch', 'cable', 'blank'].includes(c));
    show('[data-sec=vendor]', !['cable', 'blank'].includes(c));
    show('[data-sec=nics]', !['patch', 'cable', 'blank'].includes(c));
    show('[data-sec=active]', ACTIVE.has(c));
    ['block', 'breakout', 'generic'].forEach((k) => show(`[data-pan=${k}]`, pan === k));
    const cc = form.querySelector('[data-k=color]');
    const grp = UCATS.find((u) => u.id === form.querySelector('[data-k=group]').value);
    if (!t || !t.color) cc.value = (grp || CATS[c]).color;
  };
  form.addEventListener('change', (e) => {
    if (['cat', 'panel', 'group'].includes(e.target.dataset.k)) upd();
  });
  upd();
}
