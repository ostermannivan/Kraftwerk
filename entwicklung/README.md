# Kraftwerk – Entwicklung

Die App selbst sind die Dateien im Hauptverzeichnis (`index.html`, `sw.js`, Icons, Startbilder, Manifest).
GitHub Pages liefert sie aus. `index.html` wird **nicht von Hand bearbeitet**, sondern aus diesem Ordner gebaut.

## Aufbau

| Ordner / Datei | Inhalt |
|---|---|
| `src/kopf.html` | Kopf der Seite (Titel, Icons, Startbilder) |
| `src/app.css` | Gestaltung |
| `src/body.html` | Grundgerüst der Seite |
| `src/js/01-…` bis `13-…` | das Programm in Teilen, wird in dieser Reihenfolge zusammengesetzt |
| `src/liesmich.txt` | „LIES MICH – Installation.txt“ |
| `vorlage/sw.js` | Service-Worker; der Cache-Name wird beim Bauen auf die Version gesetzt |
| `tools/bauen.js` | baut `index.html`, `sw.js` und „LIES MICH“ ins Hauptverzeichnis |
| `tools/ersetze.py` | Hilfsmittel: Textstelle im Programm ersetzen, egal in welchem Teil sie steht |
| `test/pruefen.js` | Prüfungen (siehe unten) |

Programmteile: 01 Grundlagen und Übungsbibliothek · 02 Plan · 03 Daten (Laden, Umwandlung, Speichern) ·
04 Übungen und Orte · 05 Vorgaben · 06 Auswertung · 07 Training · 08 Fortschritt · 09 Einstellungen ·
10 Blätter · 11 Bedienung · 12 Aktionen · 12b Automatische Sicherung und Abgleich · 13 Start und Selbsttest.

## Ablauf bei einer Änderung

1. Version in `src/js/01-grundlagen.js` erhöhen (`APPVER`, Schema Monat.Jahr.Nummer).
2. Bauen: `node entwicklung/tools/bauen.js`
3. Prüfen: `node entwicklung/test/pruefen.js pfad/zur/sicherung.json` (einzelne Teile: `TEILE=1,7`)
   – vergleicht mit der zuletzt hochgeladenen Version (git HEAD), spielt automatische Sicherung und
   Abgleich zwischen zwei Geräten gegen ein nachgebautes GitHub durch. Braucht Node, Playwright und Chrome.
4. In der App: Einstellungen → Über Kraftwerk → Selbsttest.
5. Hochladen.

## Feste Regeln

- Speicherschlüssel `kraftwerk.v1` bleibt. Strukturänderungen nur über eine geprüfte, einmalige Umwandlung,
  die den alten Stand vorher unter einem eigenen Schlüssel ablegt.
- Alte Sicherungen (JSON) müssen sich immer importieren lassen.
- **Keine persönlichen Daten in dieses Repository.** Es ist öffentlich. Sicherungen nur als Pfad an die Prüfung übergeben.
  Der Abgleich nutzt ein eigenes, privates Repository; der Zugangsschlüssel liegt nur auf dem Gerät.
