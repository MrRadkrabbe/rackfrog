# Changelog

## 0.10.0 (Beta)

### beta9 – Topologie, Prüfungen, Excel und Material (Etappe 4)

- **Topologie:** neue Ansicht „Topologie“ oben in der Leiste. Switches und Router stehen in der Mitte, Endgeräte außen, gruppiert nach Gestell. Verbindungen laufen auch über Patchfelder, feste Verkabelung und Kassetten; mehrere Links zwischen zwei Geräten werden zu einer Linie mit Zähler zusammengefasst. Farbe nach Port-Funktion (ohne Funktion nach Geschwindigkeit), gestrichelt bei einem Hinweis. Filter nach Funktion. Ein Klick auf ein Gerät zeigt seine Links mit Kabelnummern und führt ins Gestell, zu den Signalpfaden oder zum Patchen.
- **Kabel im Gestell:** Der Knopf „Kabel“ in der Werkzeugleiste blendet die Patchkabel über den Gestellen ein (nur innerhalb eines Gestells). Ein Klick auf ein Kabel öffnet es in der Patchansicht.
- **Signalpfad am Gerät:** Knopf „Signalpfad verfolgen“ im Inspektor (Geräte und Patchfelder) und im Rechtsklick-Menü eines Geräts. Rechtsklick auf einen Port der Frontplatte verfolgt genau diesen Port. Im Menü zusätzlich „Ports & Transceiver …“ und „Patchen …“.
- **Prüfungen:** In den Hinweisen erscheinen jetzt doppelt belegte Ports, unpassende Stecker oder Optiken, falsche Breakout-Partner, Geschwindigkeitsunterschiede, offene Enden (der Weg endet in einem Patchfeld) und Kabel ohne Länge.
- **Excel:** neue Blätter „Kabelliste“, „Geräte-Ports“ (mit Transceivern) und „Material“; das Blatt „Ports“ der Patchfelder zeigt zusätzlich Kabel und Gegenstelle. Alle Blätter lassen sich in den Einstellungen abschalten und werden auch englisch ausgegeben.
- **Materialliste:** Patchkabel nach Typ und Länge und Transceiver nach Typ für das ganze Projekt (Knopf in der Topologie).

### beta8 – Signalpfad (Etappe 3)

- **Patch-Knopf im Gestellkopf:** Ein Klick auf das Kettensymbol oben rechts im Gestell öffnet die Patchansicht, mit der Zahl der Kabel im Gestell.
- **Signalpfad verfolgen:** Rechtsklick auf einen Port in der Patchansicht (oder Knopf im Port-Editor und im Kabel-Inspektor). Der Weg führt über Patchkabel, Patchfelder, feste Verkabelung zum Zielgestell (1:1 nach Reihenfolge der Felder und Port), MPO-Trunks zwischen Kassetten und durch die Kassette (MPO-Gruppe ↔ 4× LC).
- **Breakout:** Ein Breakout-Transceiver ergibt einen Weg je Lane (Eth1/49/1 … /4). Am fernen Ende wird geprüft, ob die passende Partner-Optik steckt (z. B. QSFP-100G-PSM4-S → SFP-25G-LR-S); Abweichungen erscheinen als Warnung beim Anlegen des Kabels und im Kabel-Inspektor.
- Die Kabel des Pfads werden hervorgehoben, alle anderen abgeblendet.
- **Single ports:** the network interfaces of a device become single ports with names. Switches and routers
  use Cisco names ("Eth1/1" …); prefix and first number can be set per interface row (inspector and
  template) and the default prefix in Settings → Ports & cables.
- **Port editor** (double-click the port drawing or "Ports & Transceiver …"): click ports (Shift = range,
  Ctrl/⌘ = single), set the transceiver, the state (free / reserved / defective) and a note.
- **Transceivers** (single mode, Cisco): QDD-400G-DR4-S (breakout 4×100G), QSFP-100G-PSM4-S (4×25G),
  QSFP-4X10G-LR-S (4×10G), their partners QSFP-100G-DR-S, SFP-25G-LR-S, SFP-10G-LR and further LC optics. Only
  optics that fit the port form are offered. A breakout optic splits the port into Eth1/1/1 … Eth1/1/4.
- **Port drawing:** ports in the order of the interface rows with their name range, LED for a fitted
  transceiver, "4×25G" for breakout, dashed frame for reserved, red cross for defective, tooltip with all data.
- **Patch panel ports:** every port of a block, generic segment and cassette (LC front, MPO rear) has a name;
  the patterns are set in Settings → Ports & cables ("B{B}-{P}", "{N}", "K{K}-G{G}-{L}", "K{K}-G{G}-MPO").
  The detail view shows the name on hover.
- **Front panels (beta3):** switches and routers are drawn as a real 19" front panel: rack ears, name and status
  LEDs, port cages in true size with the numbers above (top row) and below (bottom row), coloured edge for the
  port kind, LED for a fitted transceiver. Shown in the port editor (double-click the device) and in the rack
  view from 125 % zoom.
- **Layout per interface row** (template dialog, with live preview): rows (auto / 1 / 2), numbering (1 top /
  2 bottom, or row by row), columns per block, coloured marking of the numbers. Start number 0 is allowed
  (mgmt0).
- **Port kind per port** in the port editor (e.g. single MoIP Amber ports in an otherwise unassigned row).
- **Cisco Nexus templates:** 9332D-GX2B, 93600CD-GX, 93180YC-FX3, 93108TC-FX3P, 9348GC-FX3 with their port
  layout, mgmt0 and two power supplies (power as an estimate). They are added once to the templates of the
  browser.
- **Patch cables (beta5):** "Patchen …" (rack inspector or right-click on the rack) opens the patch view of a
  rack: all devices with ports one below the other at the same scale – switches as front panel, patch panels
  and cassettes (front LC, rear MPO) as in the detail view. Drag a port onto another one, or click one and
  then the other; cables hang as curves in the colour of the port kind (dashed while planned).
- **Checks when connecting:** port already in use, connectors that do not match (LC / MPO-12 / RJ45 / SC),
  no transceiver fitted, different speeds, defective or reserved ports.
- **Cable data:** number from a pattern (Settings → Ports & cables, e.g. "K-{Nr:4}" or
  "{GestellA}-{PortA}/{GestellB}-{PortB}"), type, length (suggested from the height difference plus slack,
  rounded to standard lengths, or entered by hand), state (planned / laid / measured) and note. Cables of a
  deleted device are removed.
- **Fitted transceivers are drawn (beta7)** in the port (front panel, port drawing, patch view): metal housing,
  connector (LC duplex, MPO or RJ45) and pull tab – blue for LC optics, green for MPO breakout optics, grey for
  RJ45.
- **Transceivers in the patch view (beta6):** right-click a device port to fit or remove a transceiver (only
  the ones fitting the port form) or set its state; the side panel shows transceiver and state of the clicked
  port and of both ends of a selected cable.
- **QSFP-DD ports (beta4)** take all three breakout optics: QDD-400G-DR4-S, QSFP-100G-PSM4-S and
  QSFP-4X10G-LR-S (QSFP-DD is backwards compatible with QSFP28 and QSFP+), and QSFP-40G-LR4.
- Fix (beta2): a name clash in beta1 broke the port counts of patch panels (chips below the rack, Excel import
  and export); the build now refuses two top-level functions with the same name.

## 0.9.0
- **English user interface:** Deutsch / English in the ⋮ menu; on the first start the browser's language is
  used. All texts, dialogs and messages are translated, as well as the built-in templates, categories, device
  types, port kinds, furniture templates and panel type names. Names in your projects stay as they are; names
  Rackfrog creates (aisles, rows, racks, rooms) follow the language active at that moment ("Rack 01",
  "Hot aisle 1"). Numbers and dates follow the language.
- **Excel language:** Settings → Excel export → "Sprache / Language": same as the interface, German or English
  (sheet names, column headers, status values, notes). The Excel import recognises English Rackfrog exports and
  reads them like German ones; rack names "Rack 01" are understood as well as "Gestell 01".
- **Copy racks and furniture:** Ctrl+C / Ctrl+V now also works with a rack or a piece of furniture (with its
  mounting places) selected. Copies keep their patch targets; inside the same project a rack copy is named
  "… (Kopie)", a pasted piece of furniture gets the next free short code (AP2 …).
- **Copy into another project:** the clipboard stays when another project is opened, so you can copy, switch
  via the start page and paste. "In anderes Projekt kopieren …" (context menu of devices and racks, furniture
  inspector) does this in one step: choose project (and target rack for devices), it opens and pastes. Missing
  rooms are created, clashing rack names are renamed, devices with several supplies get missing circuits by
  name (e.g. "USV").
- **Table re-import of functional rooms:** "Tabellenlayout neu einlesen" now recognises mounting places and
  rebuilds furniture and a functional room (named after the sheet or the " - Room" part of the file name).
  Exports write form and furniture into the place header ("AP1-H1 | 60x30 [Tischhutze schräg · Regietisch]");
  older exports are read by the place names. The import assistant asks when the form is not clear (H = slanted
  or straight desk housing) or a place has no furniture (choose one, it is renamed to its scheme). Racks lower
  than their neighbours (e.g. desk housings) are no longer skipped by the re-import.
- **Forms without rear side:** switching a mounting place to a form without rear side offers to move rear
  devices to the front (same height if free, else first free space); what does not fit is reported in the
  validation. "Auf Rückseite setzen" is refused for such places.

## 0.8.0
- **Several projects:** the start page lists all projects of this browser (rooms, racks, entries, last change)
  and switches between them with one click; new, duplicate, rename, delete (with confirmation) and JSON backup
  per project. "Zur Startseite" in the ⋮ menu saves the open project first. Opening a JSON file or restoring an
  Excel export creates a new project instead of replacing the open one. Room, view and side are remembered per
  project; undo starts fresh after a switch. Each project has its own storage slot; the single project of
  older versions is copied into the list once (the old slot stays for older versions).
- **Storage meter:** the start page shows how full the browser storage is (about 5 MB for everything);
  above 80 % Rackfrog warns and suggests backing up and deleting old projects.
- **Second tab:** a warning appears when Rackfrog is open in another tab of the same browser.
- **Power supplies in templates:** templates define the number of power supplies; on insertion they are
  spread round robin over the circuits of the rack or furniture (PSU 1 → A, PSU 2 → B, PSU 3 → A …).
  Changing a template only affects devices inserted afterwards. New devices remember their template; the
  validation reports devices with fewer supplies than their template (older devices are matched by vendor
  and model, or by name).
- **Rooms:** a project holds several rooms – rack rooms (aisles and rows as before) and functional rooms.
  Room selector in the header with "Alle Räume", adding, renaming, ordering and deleting rooms. Existing
  projects become one rack room "Geräteraum".
- **Furniture and mounting places:** functional rooms contain furniture (e.g. workplaces, control desks) with
  mounting places: desk housing slanted / straight, under-desk container, wall cabinet, stand rack (size per
  place, rear side only where the form has one). Names follow the workplace and form, e.g. AP1-H1, AP1-C1.
- **Furniture templates:** built-in ones (control desk, workplace, wall cabinet, stand rack) and own ones
  ("Als Möbel-Vorlage speichern", places and circuits without devices).
- **Targets across rooms:** a patch target "Regie 2 · AP1-H1" links to a mounting place in another room,
  counterparts are checked in both directions; renaming rooms or places keeps the targets.
- **Power per furniture:** circuits belong to the piece of furniture and are shared by its mounting places;
  load normal / on failure is shown in the furniture header.
- **Excel:** one file per room (default) or one file with a layout sheet per room; device list and rack sheet
  with a "Raum" column; every file carries the whole project for "Projekt wiederherstellen".

## 0.7.0
- **Fix:** dialogs closed when a text selection was released outside the dialog (e.g. while editing a
  template). They now close only when the click starts and ends on the backdrop.
- **Patch panel detail view:** drag a segment / block onto another place to move it (blocks and cassettes swap
  their places, generic segments are re-ordered), Alt + ← → moves by keyboard, Delete empties fixed places or
  removes generic segments. The bar has the internal/external switch with room and rack, and a medium per
  segment.
- **Medium per segment:** each segment may override the panel's medium; port colours follow it, the device
  list in Excel lists all media of a panel.
- **Power circuits:** racks can have several circuits (name, limit, protection / source); default stays one
  circuit "A". Devices can have several power supplies, each on a circuit; default stays one supply. Load is
  shared evenly; on failure of a circuit the remaining supplies carry the full load. The rack shows one meter
  per circuit (normal / on failure), devices show a dot per supply, a click on a circuit highlights its
  devices. Overload on failure is reported as a problem.
- **Network interfaces:** rows of *count × form factor × kind* (RJ45, SFP, SFP+, SFP28, QSFP+, QSFP28,
  QSFP-DD; kinds MoIP Amber, MoIP Blue, Management, KVM and own kinds with colour). Shown as a compact port
  strip on the device, as a front view with the kind above each group in the inspector (double click
  enlarges). Templates carry interfaces too.
- **Excel:** option "Elektro: Gesamtlast | je Stromkreis eine Spalte" for the device list and the rack sheet
  (normal / on failure / limit per circuit); new columns Medium, Netzteile and Schnittstellen in the device list.

## 0.6.1
- **License changed to the Mozilla Public License 2.0** (MPL-2.0). Every source file carries the MPL notice.
- Menu ⋮ → "Über Rackfrog / Lizenzen": version, license, disclaimer and the full license texts of Rackfrog and
  of all embedded third-party packages (the built file now carries them itself).
- README: no support, no warranty, use at your own risk.

## 0.6.0
- **Fix:** the "Anordnung" menu in the rack view closed immediately and could not be used. "Gänge und Reihen
  wie im Grundriss" now also follows the left/right mirroring of the floor plan (drag & drop and ◀ ▶ respect it).
- **New device type "Videogateway / Wandler"** with its own icon (detected from names such as "Gateway SDI").
- **Icon selection:** field "Icon" in the inspector and the template dialog with about 40 icons (device types plus
  camera, fibre, antenna, speaker, microphone, fuse, fan, UPS …). Own device types get a fixed icon under
  Einstellungen → Kategorien.
- **Patch targets internal / external:** each target has a switch. Internal = rack of this equipment room (link
  symbol if it is in the plan, house symbol and yellow if not yet); external = room (required, suggestions per
  project) plus optional rack there, shown as "Regie 2 · G05" with an arrow. Existing targets are classified by
  their text.
- **Patch panel label:** the field "Bezeichnung / Excel-Text" now shows in the second line of the device as soon
  as something is written; a switch "Bezeichnung | Bauart" chooses. In Excel the label stands in front of the
  description in the type column (re-import recognises both).
- **Excel option "Gestell-Layout":** narrow with wrapping (as before) or wide without wrapping – columns as wide
  as the longest text, all racks the same width, one line per rack unit; notes wrap after about 60 characters
  and only make their own row taller.

## 0.5.1
- **Fix:** the inspector opens on every click on an element, also after it was collapsed by hand.
- **Fix:** mouse wheel in the rack view scrolls only vertically (Shift or a tilted wheel: only horizontally);
  scrolling is animated by Rackfrog, so the view no longer drifts diagonally after a sideways scroll (Edge).
- Excel layout sheet: device names bold, type / model and patch panel description italic, blank panels italic.
- "Gang hinzufügen" moved from the rack view to the floor plan toolbar (still shown in an empty rack view).
- Aisle inspector: "+" next to each row adds a rack to that row.
- Clear button (×) in the header search and the template filter.
- "Excel importieren" moved from the header into the menu ⋮.
- Menu ⋮: design as one four-way switch (Hell, Graphit, Mittelgrau, Schiefer); a second click on ⋮ closes
  the menu.

## 0.5.0
- **Collapsible sidebars.** Arrow button on the edge of each sidebar; the state is remembered. The inspector
  opens when something is selected and collapses again when the selection is cleared.
- **Sidebar drag & drop:** drag a template onto another category (own category, or a base category such as
  Gerät, Netzwerk, Server/PC, Strom/PDU, Kabelführung). Patch panels, blank panels and frame cards keep their
  category. Category headers can be dragged to change the order.
- **Colour presets** (all projects): swatches below every colour field, "+" saves the current colour with a
  name, right click deletes.
- **Settings → Kategorien:** own categories (add, rename, colour, order, delete), names and colours of the base
  categories, own device types (add, rename, delete).
- **Inspector:** category dropdown with own categories and "＋ Neue Kategorie …"; devices take the colour of
  their own category (also in Excel with colouring by category, with legend). "＋ Neuer Gerätetyp …".
- All dropdowns are sorted alphabetically except status.
- Toolbar button (eye) to show or hide full-depth devices of the opposite side.
- File names with date and time: `Project_2026-12-07_1346.json`, `Rackfrog-Vorlagen_2026-12-07_1346.json`.
- Template backup and project file include colour presets, device types and category settings.

## 0.4.1
- **Fix:** Excel reported damaged content ("Wir haben ein Problem bei einigen Inhalten …") when export
  options such as font size or row height were changed. Cell styles are no longer modified in shared objects.
- Space above/below text in Excel: subtle 1.5 pt, clear 5 pt.
- **Excel layout sheet: partial widths.** Each rack block has 12 device sub-columns (2 per sixth of 19").
  ½ and ⅓ width devices fill only their own area, name and type side by side in the same colour with a
  strong outline. Column widths "Name" and "Typ" set the left and right half of the device area.
  Table re-import converts the new layout back, including widths and positions.
- **Design** in menu ⋮: light, dark A graphite (default), dark B mid-grey, dark C slate. Light mode shows
  devices in pastel versions of their category colour.
- **Blank panels** subtle or transparent (Einstellungen → Projekt), in the app and in Excel.
- **"Neu in der Planung"**: checkbox in the inspector (also for multiple selection), set automatically for
  devices dragged or inserted from templates, copied, pasted or duplicated. Shown as a yellow "NEU" tag in the
  app; in Excel the device area is neon yellow and the note says "Neu in der Planung". Survives restore and
  table re-import.

## 0.4.0
- **Patch panel type labels per project** (Einstellungen → Bauarten & Kürzel). Default: the first import
  abbreviation, otherwise the full name. Used in the rack view, selections, detail and compare views and in
  all Excel sheets; recognised again on import.
- **Excel layout sheet: complete texts.** Name, type and note cells wrap, are left-aligned and vertically
  centred. Row heights are calculated from the text so nothing is cut off; all rack unit rows of a rack row
  get the same height (the configured row height is the minimum). New options: space above/below text
  (subtle/clear) and column widths for name, type and note.

## 0.3.0
- New **settings dialog** (menu ⋮ → Einstellungen) with the tabs Projekt, Import and Excel-Export.
- **Excel export options** (stored per project): font size, row height per rack unit, colouring by row, rack,
  function, category or status (or none) with strong/subtle intensity, choice of sheets, show/hide the side,
  electrical, cooling and note columns, rear side as shared column block, separate columns, separate sheet or
  omitted, page setup (none, or A4/A3, portrait/landscape, fit to width, page header, repeated header rows),
  sums as formulas or fixed values, grey free units, file name pattern with {Projekt} {Datum} {Zeit} {Version}.
- Patch panel detail view: ports of generic patch panels are spread over the full panel width.
- Excel table re-import of Rackfrog exports: split front/rear layouts are merged back into one rack,
  ½ and ⅓ width devices are recognised from the width note (also without sum formulas).

## 0.2.0
Clean-up and restructuring for publication. No functional changes to planning, import or export.

- Source split into documented files (`src/js`, `src/styles`), build script produces one offline HTML file.
- Patch panel types renamed: **Modulares Blocksystem**, **Generisches Patchfeld 19"**, **Breakout-Kassettenträger (MPO)**.
- Neutral example plan and generic default templates (one or more per category, incl. KVM device and monitor). No manufacturer names.
- No built-in vendor list or vendor recognition; the vendor list is maintained by the user.
- New setting "Kürzel für den Import": own abbreviations per patch panel type for Excel import.
- Template backup now also contains vendors, custom categories and import abbreviations.
- Browser storage uses `rackfrog.*` keys; data of v0.1 is copied once on first start (never removed).
- Projects, templates and Excel exports of v0.1 are converted automatically when opened.
- Fix: re-importing an exported Excel file as table layout no longer turns coloured empty rack units into devices or stretches devices over them.
- Automated smoke tests, example Excel file, license files.

## 0.1.0
First version under the name Rackfrog: ⅓-width devices, card frames, range selection, port statuses,
conflict dialog, copy/paste, multi-selection, E2000/BNC/XLR symbols, versioned file names.
