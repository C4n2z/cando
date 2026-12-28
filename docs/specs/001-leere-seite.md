# Spec 001: Leere Seite als Artefakt

## Ziel
Der ganze Weg funktioniert einmal von Anfang bis Ende: Code schreiben, testen,
zu einer Datei bauen, als privates Artefakt öffnen.

## Umfang
- Eine Seite im CanDo-Look: roter Kopfbereich mit dem Schriftzug «CanDo»,
  darunter das weisse Blatt mit dem Satz «Hier entsteht dein HYROX-Coach.»
- `npm run build` erzeugt `dist/index.html`.
- `npm start` zeigt den gebauten Stand auf http://localhost:3001.
- `npm run screenshots` fotografiert die Seite in vier Grössen (Handy schmal,
  Handy, Tablet, Laptop) nach `screenshots/`, mit gesperrtem Netz und dem
  installierten Edge.

## Nicht im Umfang
- Keine Karten, keine Navigation, keine Daten, kein Logo-Bild
- Keine Anbindung an Garmin, Yazio oder Claude

## Akzeptanzkriterien
1. `npm run build` erzeugt genau eine Datei `dist/index.html`, die mit
   `<!DOCTYPE html>` beginnt und `lang="de"` sowie den Titel «CanDo» hat.
2. Die Datei lädt nichts nach: keine Verweise auf andere Dateien oder Server.
3. `npm start` baut zuerst und liefert dann unter / die Seite mit Status 200,
   jede andere Adresse mit Status 404. Der Server lauscht nur auf 127.0.0.1.
4. Der Port kommt aus der Umgebungsvariable PORT, sonst gilt 3001.
5. Die Seite funktioniert ohne `claude` im Browser und ohne Fehlermeldung.
6. Alle Farben aus `docs/design.md` stehen als CSS-Variablen an einer Stelle.
7. `npm test` prüft die Kriterien 1 bis 6, und alle Tests sind grün.
8. Die README beschreibt `npm run build`, `npm start` und
   `npm run screenshots`.

## Technische Vorgaben
- Nur die vorhandenen Pakete esbuild und @playwright/test.
- Server mit dem eingebauten `node:http`, Tests mit `node --test`.
- Leitsatz 1 (Hauptaktion) gilt hier als begründete Ausnahme, von Can mit
  dieser Spec freigegeben: Auf der leeren Seite gibt es noch nichts zu tun.
