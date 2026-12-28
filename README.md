# CanDo

Persönlicher HYROX-Coach: Training, Erholung und Essen an einem Ort.

## Status

In Entwicklung. Die erste, noch leere Seite steht (Spec 001).

## Aufbau

CanDo ist eine einzelne HTML-Seite, die als privates Claude-Artefakt läuft.
Der Code liegt hier, die echten Daten nie. Im Repo gibt es nur erfundene
Testdaten.

## Lokal starten

Voraussetzung: Node.js ab Version 20.

```bash
npm ci        # Pakete installieren
npm test      # Tests ausführen
```

### Seite bauen: `npm run build`

Baut aus den Dateien in `src/` genau eine Datei: `dist/index.html`.
CSS und JavaScript stehen darin, die Seite lädt nichts nach. Diese Datei wird
später als privates Claude-Artefakt veröffentlicht.

### Lokal ansehen: `npm start`

Baut zuerst und zeigt die Seite dann auf http://localhost:3001 an.
Der Server ist nur auf dem eigenen Rechner erreichbar (127.0.0.1).
Einen anderen Port wählst du mit der Umgebungsvariable `PORT`, zum Beispiel
in der PowerShell `$env:PORT=4000; npm start`. Beenden mit Ctrl+C.

### Bilder machen: `npm run screenshots`

Baut zuerst und fotografiert die Seite in vier Grössen (Handy schmal, Handy,
Tablet, Laptop). Die Bilder landen in `screenshots/`, zum Beispiel
`screenshots/startseite__handy.png`. Dafür braucht es den installierten
Microsoft Edge. Das Netz ist dabei gesperrt: Versucht die Seite etwas
nachzuladen, oder gibt es einen Fehler im Browser, scheitert der Befehl.

## Regeln

Änderungen an main nur über Pull Request.

CanDo ist ein privates Projekt und steht in keiner Verbindung zu HYROX.
