# Teller – Projektregeln

Teller ist eine Nährwert-Tracker-Web-App (PWA) für den eigenen Gebrauch, vor allem auf dem iPhone.
Man trägt Mahlzeiten ein, sieht eine Tagesübersicht gegen frei einstellbare kcal- und Makroziele
und kann Produkte per Barcode scannen (Daten von Open Food Facts).

## Wer hier arbeitet

- Der Besitzer ist **Programmier-Anfänger**. Erkläre jede Änderung kurz in einfachem Deutsch:
  was wurde geändert, warum, und wie man es selbst ausprobiert.
- Fachbegriffe beim ersten Auftauchen in einem Satz erklären.
- Arbeite in **kleinen Schritten** (siehe `PLAN.md`). Pro Schritt: umsetzen → im Browser testen →
  zusammenfassen → erst dann der nächste Schritt. Nie mehrere Plan-Schritte auf einmal.
- Vor größeren Umbauten oder neuen Abhängigkeiten zuerst fragen.

## Technik (bewusst einfach)

- **Reines HTML, CSS und JavaScript** mit ES-Modulen (`<script type="module">`).
- **Kein Framework, kein Build-Schritt, kein Node/npm.** Die Dateien im Ordner sind genau das,
  was der Browser lädt. Wer etwas davon ändern will (z. B. React, Vite), fragt vorher.
- Fremd-Bibliotheken werden als Datei nach `vendor/` kopiert (mit Versionsnummer im Ordnernamen),
  nicht live von einem CDN geladen. Aktuell: `barcode-detector` 3.2.6 (Barcode-Erkennung, MIT-Lizenz,
  nutzt intern zxing-wasm), weil Safari auf dem iPhone die eingebaute `BarcodeDetector`-API nicht hat.
  Dazu die Schriften Outfit (v15) und Inter (v21) mit ihrer Lizenz (OFL). **Nichts von Google Fonts laden**, sonst
  erfährt Google die Internetadresse der Nutzer.
- Speicherung lokal im Browser über **ein** Modul (`js/store.js`). Kein anderer Code greift
  direkt auf `localStorage` zu.
- Die App ist eine **PWA**: `manifest.webmanifest` + Service Worker `sw.js`, damit sie auf dem
  iPhone über „Teilen → Zum Home-Bildschirm“ wie eine App läuft.

## Geplante Ordnerstruktur

```
index.html              Grundgerüst der Seite
css/style.css           alle Styles
js/app.js               Start, Ereignisse, Zusammenspiel
js/util.js              kleine Helfer ($, esc, num, fmt, dateKey)
js/store.js             Laden/Speichern (localStorage), Datenformat
js/nutrition.js         Rechnen: Skalierung pro Menge, Summen
js/render.js            Tagesübersicht + Mahlzeiten zeichnen
js/sheets.js            Detailansicht, Ziele, manuelle Eingabe
js/off.js               Open-Food-Facts-Abfrage und Umrechnung
js/foods.js             Textsuche in den Durchschnittswerten (BLS)
js/extra-foods.js       von Hand ergänzte Lebensmittel, die im BLS fehlen (Whey …)
js/portions.js          übliche Stückgewichte und Portionen, Dichte von Getränken
js/units.js             Mengen und Einheiten (½ Stück, 250 ml), Mengen-Auswahl
js/backup.js            Sicherungs-Datei anlegen und einlesen
js/crypto.js            verschlüsselt die Sicherung mit einem Passwort (Web Crypto)
js/scanner.js           Kamera + Barcode-Erkennung
js/sharpen.js           schärft unscharfe Kamerabilder für die Erkennung nach
vendor/                 kopierte Fremd-Bibliotheken
daten/                  Lebensmittel mit Durchschnittswerten (Auszug aus dem BLS)
werkzeuge/              Hilfsskripte für den Mac, die App lädt sie nicht
icons/                  App-Icons für das iPhone
manifest.webmanifest    Name, Icon und Farben der App
sw.js                   Service Worker: Kopien der App-Dateien für den Start ohne Internet
prototyp/index.html     der ursprüngliche Prototyp (nur zum Nachschauen, nicht ändern)
```

## Datenformat (kompatibel zum Prototyp halten)

- Speicher-Schlüssel: `teller:settings` → `{ goals: { kcal, protein, kh, fett } }`
  und `teller:dYYYY-MM-DD` → `{ entries: [...] }`. Dazu `teller:backup` → `{ am }` (letzte Sicherung).
- Sicherungs-Datei: immer mit Passwort verschlüsselt, `{ app: 'teller', version: 2, runden, salt, iv, daten }`.
  Entschlüsselter Inhalt: `{ app: 'teller', version: 1, erstellt, goals, days: { 'YYYY-MM-DD': [Einträge] } }`.
  Wiederherstellen ergänzt nur Fehlendes. Neue Eintragsfelder auch in `isValidEntry()` in `store.js` bedenken.
- Ein Eintrag: `{ id, name, menge, g, meal, per100: { kcal, protein, kh, zucker, fett, gfs, bst, salz },
  mikro: [{ n, v, u }], src, barcode?,
  einheiten?: [{ n, g }], einheit?, anzahl?, ml? }`
  - Alle Nährwerte werden **pro 100 g** gespeichert; angezeigt wird `per100 × g / 100`.
  - Ein Wert `null` in `per100` heißt **unbekannt** (nicht 0). Beim Summieren zählt er als 0.
  - `mikro[].v` ist pro 100 g in der Einheit `u` (`mg` oder `µg`).
  - `src`: `manual` | `off` (Open Food Facts) | `bls` (Durchschnittswerte) | `typ` (typische Werte aus `extra-foods.js`) | alte Werte `ai`/`label` aus dem Prototyp weiter anzeigen können.
  - Gerechnet wird immer mit `g`. `einheit` + `anzahl` (z. B. `Stück`, `0.5`) sind nur die Anzeige dazu und
    dürfen fehlen (alte Einträge). `ml` = Gramm pro 1 ml, nur bei Getränken. Menge nur über `setAmount()` ändern.
  - `meal`: `fruehstueck` | `mittag` | `abend` | `snack`.
- Kurze Schlüsselnamen (`kh`, `gfs`, `bst`) nicht umbenennen – sonst gehen gespeicherte Daten verloren.
  Wenn das Format sich ändern muss: Migration in `store.js` schreiben.

## Open Food Facts

- Abfrage: `https://world.openfoodfacts.org/api/v2/product/<barcode>.json?fields=...`
  – immer nur die benötigten Felder per `fields=` anfordern.
- Deutschen Namen bevorzugen: `product_name_de`, sonst `product_name`, sonst `generic_name`.
- Nährwerte aus `nutriments` mit Endung `_100g` (z. B. `energy-kcal_100g`, `proteins_100g`,
  `carbohydrates_100g`, `sugars_100g`, `fat_100g`, `saturated-fat_100g`, `fiber_100g`, `salt_100g`).
  Fehlt `energy-kcal_100g`, aus `energy-kj_100g` umrechnen (÷ 4,184).
- **Achtung Einheiten:** Mikronährstoffe stehen in `_100g` in **Gramm**. Für die Anzeige in mg (× 1000)
  bzw. µg (× 1 000 000) umrechnen.
- Fehlende Werte als „unbekannt“ behandeln, nicht stillschweigend als 0 anzeigen.
- Gescannte Werte vor dem Eintragen immer in der Vorschau zeigen – die Datenbank wird von
  Freiwilligen gepflegt und kann Fehler enthalten.
- Nur den Barcode an Open Food Facts senden, keine anderen Daten. Nicht mehr als nötig abfragen
  (Limit ca. 100 Produktabfragen pro Minute).

## Textsuche (BLS)

- Quelle: Bundeslebensmittelschlüssel 4.0 des Max Rubner-Instituts, https://blsdb.de/download, Lizenz CC BY 4.0.
  **Die Quellenangabe mit Lizenz im Such-Fenster muss bleiben.**
- `daten/bls-4.0.json` nie von Hand ändern, sondern mit `werkzeuge/bls_umwandeln.py` erzeugen.
  Die Reihenfolge der Nährwerte muss dort und in `js/foods.js` gleich sein.
- Der Service Worker behält Dateien in `daten/` und `vendor/` dauerhaft. Geänderte Daten brauchen
  darum einen neuen Dateinamen.
- Gesucht wird nur auf dem Gerät. Heißt ein Alltagswort in der Datenbank anders (Nudeln → Teigwaren),
  kommt es in `SYNONYMS` in `js/foods.js`.

## iPhone-Regeln

- Kamera geht nur über **HTTPS** (oder `localhost`). Zum Testen auf dem iPhone die App online stellen
  (geplant: GitHub Pages).
- Kamera-Video mit `playsinline` und `muted`, sonst startet es auf iOS im Vollbild bzw. gar nicht.
- Eingabefelder mindestens 16 px Schrift (sonst zoomt Safari), Tipp-Flächen mindestens 44 × 44 px.
- `env(safe-area-inset-*)` beachten (Notch / Home-Leiste).
- Safari kann lokale Daten von selten besuchten Websites löschen. Darum: App zum Home-Bildschirm
  hinzufügen und die Export-Funktion für Backups anbieten.

## Offline (sw.js)

- **Neue Dateien der App in `APP_FILES` in `sw.js` eintragen**, sonst fehlen sie ohne Internet.
  Ein falscher Name dort verhindert, dass der Offline-Speicher überhaupt angelegt wird.
- Mit Internet gilt immer die neueste Datei. Eine Versionsnummer hochzählen ist nicht nötig.
- Reagiert nach einer Änderung kein Knopf, mischt der Browser meist alte und neue JS-Dateien. Das kleine Skript in
  `index.html` holt dann alles aus `APP_FILES` frisch. Es erkennt den Start an `window.tellerStarted` (`js/app.js`).
- Der eingebaute Browser der Claude-App blockiert Service Worker. Offline in Chrome oder Safari testen.

## Code-Stil

- Oberflächentexte auf Deutsch, freundlich und kurz (Du-Form). Code-Namen dürfen Englisch sein,
  Datenschlüssel bleiben wie oben.
- Lesbarer Code vor kurzem Code: sprechende Namen, eine Funktion = eine Aufgabe,
  kurze Kommentare dort, wo ein Anfänger stolpern würde.
- Alles, was aus Eingaben oder von Open Food Facts kommt, vor dem Einfügen ins HTML mit `esc()` escapen.
- Hell- und Dunkelmodus erhalten (CSS-Variablen in `:root`).
- Keine API-Schlüssel oder Passwörter in den Code.
- **Niemand außer dem Besitzer darf die Mahlzeiten sehen** (Entscheidung des Besitzers): Einträge nie an
  Server senden, Sicherungen nur verschlüsselt ausgeben, das Passwort nie speichern.
- **Keine Bilder an KI-Anbieter oder andere Server senden** (Entscheidung des Besitzers). Auch Kamerabilder
  des Scanners bleiben auf dem Gerät.

## Git und Veröffentlichung

- Online-Kopie: `https://github.com/TellerApp123/Teller` (**öffentlich**), Branch `main`.
  App-Adresse nach dem Einschalten von GitHub Pages: `https://tellerapp123.github.io/Teller/`.
- Darum gehören keine privaten Daten ins Projekt oder in Commit-Nachrichten. Commits nur mit Spitzname
  und anonymer GitHub-Adresse (ist in diesem Ordner eingestellt).
- Nur **relative** Pfade verwenden (`js/app.js`, nicht `/js/app.js`), weil die App in einem Unterordner liegt.
- Alles auf `main` geht live. Hochladen (push) nur, wenn der Besitzer es möchte.
- `.nojekyll` sorgt dafür, dass GitHub die Dateien unverändert ausliefert.

## Starten und Testen

- Lokal: im Projektordner `python3 -m http.server 8000`, dann `http://localhost:8000` öffnen.
  (`python3` und `git` kommen mit den Apple Command Line Tools: `xcode-select --install`.)
- Nach Änderungen an CSS/JS mit Cmd+Shift+R neu laden, sonst zeigt der Browser evtl. die alte Datei.
- Nicht per Doppelklick auf `index.html` öffnen – ES-Module und Kamera funktionieren über `file://` nicht.
- Test-Barcodes: `3017620422003` (Nutella), `80177173` (Nutella mit Vitaminen und Portionsgröße). Weitere bekannte Barcodes hier ergänzen, sobald sie geprüft sind.
- Nach jedem Schritt prüfen: Konsole ohne Fehler, Hell- und Dunkelmodus, schmale Breite (375 px).
