<p align="center"><img src="docs/logo.svg" width="96" alt="Rackfrog Logo"></p>

# Rackfrog

**19"-Gestelle im Browser planen – mit Excel-Import und -Export.**
Rackfrog ist eine einzelne HTML-Datei, die offline läuft. Kein Server, keine Installation, kein Konto: im Browser öffnen und losplanen.
Die Daten bleiben auf deinem Rechner (Browser-Speicher und die Dateien, die du speicherst).

🇬🇧 [English version](README.md)

> ⚠️ Privates Projekt – kein Support, keine Gewähr, Nutzung auf eigene Gefahr (siehe [unten](#kein-support-keine-gewähr)).

## Funktionen

- **Gestelle, Gänge und Reihen** – Breite, Tiefe, Höhe in HE, Warm-/Kaltgänge, Grundriss mit Türen.
- **Räume** – mehrere Räume in einem Projekt: Gestellräume und Funktionsräume (z. B. Regie) mit Möbeln wie Arbeitsplätzen und Regietischen; Einbauplätze als Hutze, Container, Wandgehäuse oder Stand-Rack (AP1-H1, AP1-C1 …), Möbel-Vorlagen, Ziele über Raumgrenzen.
- **Deutsch und Englisch** – Sprache der Oberfläche im Menü ⋮ umschaltbar, die Sprache des Excel-Exports getrennt in den Einstellungen; englische Exporte lassen sich wieder einlesen.
- **Mehrere Projekte** – Projektliste auf der Startseite mit Wechseln, Duplizieren, Umbenennen, Löschen und Anzeige des Browser-Speichers.
- **Geräte** – Einbau vorne oder hinten, volle oder halbe Tiefe, volle, ½ oder ⅓ Breite, Elektro- und Klimalast, Status, Hersteller-Badge, Gerätetyp-Icon.
- **Karten-Frames** – Frames mit bis zu 8 Slots; Karten sind eigene Geräte und werden zur Leistung des Frames addiert.
- **Patchfelder**
  - *Modulares Blocksystem* – 8 Blöcke à 6 Ports je HE, LC Duplex und RJ45 mischbar, Ziel je Block.
  - *Generisches Patchfeld 19"* – Segmente mit LC/SC Duplex, RJ45, MPO, E2000, BNC, XLR (Male/Female).
  - *Breakout-Kassettenträger (MPO)* – 4 Kassetten je HE, je 3 × MPO8 → 12 × LC Duplex.
  - Maßstäbliche Detailansicht, Port-Status je Block/Gruppe/Segment.
- **Verbindungen** – Gegenstellen-Prüfung zwischen Gestellen, Vergleichsansicht, Markierung.
- **Planungshilfen** – Vorlagen per Drag & Drop, Kopieren/Einfügen, Mehrfachauswahl, Umzüge (Ist/Ziel), offene Punkte, Prüfung, Rückgängig/Wiederholen.
- **Kategorien und Farben** – eigene Kategorien und Gerätetypen, Farb-Presets, Reihenfolge der Seitenleiste per Drag & Drop; Designs Hell und drei Dunkel-Varianten; einklappbare Seitenleisten.
- **Strom und Netzwerk** – mehrere Stromkreise je Gestell, mehrere Netzteile je Gerät, auch schon in der Vorlage (Last normal und bei Ausfall eines Kreises), Netzwerkschnittstellen mit Port-Arten (z. B. MoIP Amber/Blue, Management, KVM) und Bauformen RJ45/SFP/QSFP.
- **Excel-Import** – liest Gestell-Layouts (ein Spaltenblock je Gestell, eine Zeile je HE) mit Import-Assistent für alles, was nicht eindeutig ist.
- **Excel-Export** – Gestellplanung, Geräteliste, Gestelle, Verbindungen, Ports, offene Punkte sowie versteckte Projektdaten für einen verlustfreien Re-Import. Darstellung, Farben, Blätter, Spalten, Rückseite, Druckeinrichtung und Dateiname sind pro Projekt einstellbar (Menü ⋮ → Einstellungen).
- **Drucken** – Gestellblätter über den Druckdialog des Browsers (PDF).

## Loslegen

1. `Rackfrog_vX.Y.html` von der Seite [Releases](../../releases) herunterladen.
2. In einem aktuellen Browser öffnen (Chrome, Edge, Firefox, Safari).
3. *Neuer Plan*, *Excel importieren* oder *Projekt öffnen* wählen.

Speichere regelmäßig eine Projektdatei (Menü **⋮ → Projekt sichern (.json)** oder **Strg+S**). Der Browser-Speicher ist praktisch, kann aber vom Browser gelöscht werden.
Vorlagen, Hersteller, eigene Kategorien und Import-Kürzel sicherst du mit **Sichern** unten in der Vorlagenleiste.

### Eigene Excel-Listen importieren

Die ausgeschriebenen Patchfeld-Namen erkennt der Import automatisch. Verwenden deine Listen eigene Kürzel
(z. B. `PF 24x LCDU`), trage sie einmal unter **Menü ⋮ → Einstellungen → Import** ein.
Eine Beispieldatei liegt in [`examples/`](examples/).

## Entwicklung

Voraussetzung: Node.js 18 oder neuer.

```bash
npm install          # ExcelJS, Prettier, Playwright
npm run build        # → dist/Rackfrog_v<version>.html
npm test             # Browser-Tests (braucht Chromium: npx playwright install chromium, oder CHROME_PATH setzen)
npm run format       # Prettier
```

Der Aufbau des Quellcodes ist in der [englischen README](README.md#project-structure) beschrieben; jede Datei beginnt mit einer kurzen Beschreibung, Funktionen sind kommentiert.

## Kein Support, keine Gewähr

Rackfrog ist ein privates Freizeitprojekt. **Es gibt keinen Support, keine Wartungszusage und keine Gewähr.**
Die Nutzung erfolgt **auf eigene Gefahr** – prüfe Pläne, Berechnungen (Leistung, Klima, Gewicht, Belegung) und
exportierte Dateien selbst, bevor du dich darauf verlässt, und sichere deine Daten regelmäßig.
Issues und Vorschläge sind willkommen, eine Antwort oder Umsetzung ist aber nicht garantiert.
Rechtlich gelten die Abschnitte 6 (Gewährleistungsausschluss) und 7 (Haftungsbeschränkung) der [Lizenz](LICENSE).

## Lizenz

Rackfrog steht unter der [Mozilla Public License 2.0](LICENSE) (MPL-2.0).
Du darfst Rackfrog nutzen, verändern und weitergeben – auch kommerziell und als Teil anderer Software.
Wer veränderte Rackfrog-Dateien weitergibt, muss diese Änderungen unter der MPL-2.0 offenlegen.

Die gebaute Datei enthält [ExcelJS](https://github.com/exceljs/exceljs) (MIT) und die darin gebündelten Pakete;
siehe [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt). Alle Lizenztexte sind auch in der Anwendung
unter Menü ⋮ → „Über Rackfrog / Lizenzen“ abrufbar.

Produkt- und Firmennamen, die Nutzer in ihre Pläne eintragen, sind Marken ihrer jeweiligen Inhaber.
Rackfrog ist ein unabhängiges Projekt und mit keinem Hersteller verbunden.
