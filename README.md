<p align="center"><img src="docs/logo.svg" width="96" alt="Rackfrog logo"></p>

# Rackfrog

**Plan 19" racks in the browser – with Excel import and export.**
Rackfrog is a single, offline HTML file. No server, no installation, no account: open it in a browser and start planning.
Your data stays on your computer (browser storage and the files you save).

🇩🇪 [Deutsche Version](README.de.md)

> The user interface is currently German.
>
> ⚠️ Private project – no support, no warranty, use at your own risk (see [below](#no-support-no-warranty)).

## Features

- **Racks, aisles and rows** – width, depth, height in rack units (HE), hot/cold aisles, floor plan with doors.
- **Rooms** – several rooms per project: rack rooms and functional rooms (e.g. control rooms) with furniture such as workplaces and control desks; mounting places as desk housing, container, wall cabinet or stand rack (AP1-H1, AP1-C1 …), furniture templates, targets across rooms.
- **German and English** – interface language switchable in the ⋮ menu, Excel export language set separately in the settings; English exports can be read back.
- **Several projects** – project list on the start page with switching, duplicating, renaming, deleting and a browser storage meter.
- **Devices** – front or rear mounting, full or partial depth, full, ½ or ⅓ width, electrical and cooling load, status, vendor badge, device type icon.
- **Card frames** – frames with up to 8 slots; cards are separate devices and add up to the frame's load.
- **Patch panels**
  - *Modulares Blocksystem* – 8 blocks of 6 ports per unit, LC duplex and RJ45 mixable, target per block.
  - *Generisches Patchfeld 19"* – segments with LC/SC duplex, RJ45, MPO, E2000, BNC, XLR (male/female).
  - *Breakout-Kassettenträger (MPO)* – 4 cassettes per unit, 3 × MPO8 → 12 × LC duplex each.
  - True-to-scale detail view, port status per block/group/segment.
- **Connections** – counterpart check between racks, compare dialog, highlighting.
- **Planning aids** – templates (drag & drop), copy/paste, multi-selection, planned moves (current vs. target), open points, validation, undo/redo.
- **Categories and colours** – own categories and device types, colour presets, sidebar order by drag & drop; light design and three dark variants; collapsible sidebars.
- **Power and network** – several power circuits per rack, several power supplies per device, also in templates (load normal and on failure of a circuit), network interfaces with port kinds (e.g. MoIP Amber/Blue, management, KVM) and form factors RJ45/SFP/QSFP.
- **Excel import** – reads rack layout sheets (one column block per rack, one row per unit) with an import assistant for anything it cannot interpret.
- **Excel export** – rack layout, device list, racks, connections, ports, open points; plus hidden project data for lossless re-import. Layout, colours, sheets, columns, rear side, page setup and file name are configurable per project (menu ⋮ → Einstellungen).
- **Print** – rack sheets via the browser's print dialog (PDF).

## Getting started

1. Download `Rackfrog_vX.Y.html` from the [Releases](../../releases) page.
2. Open it in a current browser (Chrome, Edge, Firefox, Safari).
3. Choose *Neuer Plan*, *Excel importieren* or *Projekt öffnen*.

Save your work regularly as a project file (menu **⋮ → Projekt sichern (.json)** or **Ctrl+S**). Browser storage is convenient but can be cleared by the browser.
Templates, vendors, custom categories and import abbreviations can be backed up with **Sichern** at the bottom of the template sidebar.

### Importing your own Excel lists

The importer recognises the full patch panel names automatically. If your lists use other short forms
(e.g. `PF 24x LCDU`), enter them once under **menu ⋮ → Einstellungen → Import**.
An example file is in [`examples/`](examples/).

## Development

Requirements: Node.js 18 or newer.

```bash
npm install          # ExcelJS, Prettier, Playwright
npm run build        # → dist/Rackfrog_v<version>.html
npm test             # browser smoke tests (needs Chromium: npx playwright install chromium, or set CHROME_PATH)
npm run format       # Prettier
```

### Project structure

```
src/
  index.html            page skeleton (styles and scripts are inlined by the build)
  styles/               base.css (theme, layout), components.css (rack, patch panels, dialogs …)
  js/                   application code, concatenated in file-name order into ONE script
    000-core.js         constants, helpers, icons, version
    004-lang-en.js      English texts (German text → English text)
    005-i18n.js         language switch, translation of the page, the dialogs and the Excel files
    010-vendors.js      vendor list, device types
    020-templates.js    default templates, item normalisation, conversion of old data
    030-state.js        project state, browser storage, undo/redo
    032-projects.js     project list, one storage slot per project, start page actions
    042-rooms.js        rooms, furniture, mounting places, furniture templates
    045-power-nics.js   power circuits, power supplies, network interfaces
    047-ports.js        single ports, Cisco names, transceivers and breakout, port editor
    040-model.js        placement, collisions, power, patch counts, connections, validation
    060-widths-frames.js  ½/⅓ widths, card frames, range selection, connector symbols
    080-view-racks.js   rack view
    100-inspector.js    inspector (right side)
    120-drag-drop.js    drag & drop, clipboard, multi-selection
    125-transfer.js     copying racks and furniture, also into another project
    155-settings.js     settings dialog (project, import abbreviations, Excel options)
    170-excel-import.js Excel import
    175-import-rooms.js table re-import of functional rooms (mounting places → furniture)
    190-excel-export.js Excel export
    210-patch-view.js   patch panel detail view
    225-cabling.js      patch cables from port to port, patch view
    226-signal-path.js  signal path through panels, fixed cabling and cassettes
    227-topology.js     cable checks, cable overlay, topology view, material list
    …                   (every file starts with a short description)
tools/build.mjs         build script
tools/make-example.mjs  regenerates the example Excel file
tests/smoke.mjs         end-to-end tests
```

The code writes German texts; `src/js/004-lang-en.js` maps them to English (`{}` marks a variable part). When you change or add a German text, add or update its English entry there.

The version number lives in `APP_VER` in `src/js/000-core.js`; the build file name follows it.

## No support, no warranty

Rackfrog is a private spare-time project. **There is no support, no maintenance commitment and no warranty.**
You use it **at your own risk** – check plans, calculations (power, cooling, weight, occupancy) and exported files
yourself before relying on them, and back up your data regularly.
Issues and suggestions are welcome, but there is no guarantee of a reply or a fix.
Legally, sections 6 (Disclaimer of Warranty) and 7 (Limitation of Liability) of the [license](LICENSE) apply.

## License

Rackfrog is released under the [Mozilla Public License 2.0](LICENSE) (MPL-2.0).
You may use, modify and distribute it, also commercially and as part of other software.
If you distribute modified Rackfrog files, those modifications must be made available under the MPL-2.0.

The built file embeds [ExcelJS](https://github.com/exceljs/exceljs) (MIT) and the packages it bundles;
see [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt). All license texts are also shown in the app
under menu ⋮ → "Über Rackfrog / Lizenzen".

Product and company names that users enter into their plans are trademarks of their respective owners.
Rackfrog is an independent project and not affiliated with any manufacturer.
