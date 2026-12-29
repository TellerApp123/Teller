# Teller – Bauplan

Jeder Schritt ist klein, endet mit etwas, das man im Browser ausprobieren kann,
und wird abgehakt, bevor der nächste beginnt.

## Schritt 0 – Werkzeuge und Sicherung
- [x] Apple Command Line Tools installieren (`xcode-select --install`) → bringt `git` und `python3`.
- [x] Git-Repository anlegen, damit jeder Schritt rückgängig gemacht werden kann.
- [x] Prototyp nach `prototyp/index.html` kopieren (bleibt unverändert zum Nachschauen).
- **Test:** `python3 -m http.server 8000` → Prototyp öffnet sich unter `http://localhost:8000/prototyp/`.

## Schritt 1 – Prototyp in Dateien aufteilen
- [x] HTML, CSS und JavaScript trennen; JavaScript in Module (`store`, `nutrition`, `render`, `sheets`, `app`).
- [x] Claude-Funktionen („Erkennen“, „Etikett-Foto“) entfernen – sie funktionieren nur innerhalb von Claude.
- [x] Speichern nur noch über `localStorage` in `js/store.js`.
- **Test:** Tagesübersicht, Tage wechseln, Ziele ändern, manuell eintragen, Detailansicht – alles wie vorher.

## Schritt 2 – Eingabe-Bereich neu ordnen
- [x] Statt Textfeld: zwei große Knöpfe „Barcode scannen“ und „Manuell“, darunter Mahlzeit-Auswahl.
- [x] Vorschau-Liste bleibt (Menge prüfen → „Hinzufügen“).
- **Test:** Manuell eintragen läuft über die neue Oberfläche.

## Schritt 3 – Open Food Facts (erst ohne Kamera)
- [x] `js/off.js`: Barcode → Produkt abfragen → in unser Eintragsformat umrechnen
      (Name, kcal, Protein, Kohlenhydrate, Zucker, Fett, ges. Fettsäuren, Ballaststoffe, Salz).
- [x] Feld „Barcode eintippen“ als Zwischenlösung und späterer Notfall-Weg.
- [x] Meldungen für „nicht gefunden“, „offline“, „Werte unvollständig“.
- **Test:** `3017620422003` eintippen → Nutella mit Nährwerten erscheint in der Vorschau.

## Schritt 4 – Mikronährstoffe und Portionsgröße
- [x] Vitamine und Mineralstoffe aus Open Food Facts übernehmen (Umrechnung g → mg/µg).
- [x] Portionsgröße (`serving_quantity`) als Vorschlag für die Menge nutzen.
- [x] Detailansicht: Herkunft „Open Food Facts“ + Barcode anzeigen, fehlende Werte als „–“.
- **Test:** Ein Produkt mit Vitaminangaben zeigt sie in der Detailansicht korrekt umgerechnet.

## Schritt 5 – Live-Kamera-Scanner
- [x] Bibliothek `barcode-detector` nach `vendor/` kopieren.
- [x] `js/scanner.js`: Rückkamera starten, Bild laufend auf EAN-13/EAN-8/UPC prüfen, bei Treffer
      kurz vibrieren/markieren, Kamera stoppen und Produkt abfragen.
- [x] Vollbild-Sheet mit Video, Zielrahmen, „Abbrechen“ und „Barcode eintippen“.
- [x] Verständliche Hinweise, wenn Kamera-Zugriff verweigert wurde.
- **Test:** Am Mac mit Webcam einen Barcode vor die Kamera halten.

## Schritt 6 – Zuletzt gegessen
- [x] Gescannte/eingetragene Produkte merken und als „Zuletzt“-Liste anbieten,
      damit Dinge wie der tägliche Joghurt ohne erneuten Scan eingetragen werden.
- **Test:** Ein gestern gescanntes Produkt heute mit einem Tipp eintragen.

## Schritt 7 – PWA für das iPhone
- [x] `manifest.webmanifest`, App-Icons, `apple-touch-icon`, Statusleisten-Farbe.
- [x] Service Worker: App-Dateien offline verfügbar (Scannen braucht weiterhin Internet).
- [x] Safe-Area-Abstände für Notch und Home-Leiste.
- **Test:** Lighthouse/Browser zeigt die App als installierbar.

## Schritt 8 – Online stellen und am iPhone testen
(Vorgezogen vor Schritt 6 und 7, um den Scanner früh auf dem iPhone zu testen.)
- [x] GitHub-Konto + Repository, GitHub Pages einschalten (kostenlos, mit HTTPS).
- [x] Auf dem iPhone in Safari öffnen und den Scanner testen.
- [x] „Teilen → Zum Home-Bildschirm“ (erst nach Schritt 7).
- **Test:** Echter Barcode-Scan im Supermarkt-Regal bzw. in der Küche.

## Schritt 8b – Lebensmittel per Text suchen
(Nachträglich gewünscht: Durchschnittswerte für Dinge ohne Barcode, z. B. Haferflocken.)
- [x] Bundeslebensmittelschlüssel (BLS 4.0) verkleinern: `werkzeuge/bls_umwandeln.py` → `daten/bls-4.0.json`.
- [x] `js/foods.js` und Such-Fenster: tippen → Treffer antippen → Menge in der Vorschau einstellen.
- [x] Suche funktioniert auch ohne Internet.
- **Test:** „Haferflocken“ suchen, 50 g eintragen.

## Schritt 8c – Einheiten und Standardgewichte
- [x] Stück, Scheibe, Glas, Becher … mit üblichem Gewicht (`js/portions.js`), Getränke in ml.
- [x] Mengen-Auswahl mit ¼ ⅓ ½ ¾ 1 2 in Vorschau und Detailansicht (`js/units.js`).
- [x] Fehlende Lebensmittel wie Whey ergänzt (`js/extra-foods.js`).
- **Test:** „Banane“ → ½ Stück, „Milch“ → 250 ml, „Whey“ → 1 Messlöffel.

## Schritt 9 – Datensicherung
- [x] Export aller Daten als JSON-Datei und Import zurück (ergänzt nur, überschreibt nichts).
- [x] Sicherung mit Passwort verschlüsselt, damit niemand sonst die Mahlzeiten lesen kann.
- [x] Datum der letzten Sicherung am Seitenende.
- **Test:** Exportieren, Browser-Daten löschen, importieren → alles wieder da.

## Schritt 10 – Teller für andere
- [x] Schriften liegen im Projekt statt bei Google (Datenschutz, und sie sind auch offline da).
- **Test:** Netzwerk-Protokoll zeigt keine Abfrage an Google.

## Später (optional)
- Foto-Erkennung von Mahlzeiten nur, wenn sie ganz auf dem Gerät läuft. **Entscheidung des Besitzers
  (29.12.2026): Bilder gehen an keinen KI-Anbieter.**
- Wochen-/Verlaufsansicht, eigene Rezepte, Sync zwischen Geräten.
