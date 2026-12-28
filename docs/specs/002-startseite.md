# Spec 002: Startseite mit Woche und Karten

## Ziel
Can öffnet CanDo und sieht sofort: Was mache ich heute, wie erholt bin ich, und
wie stehe ich da? Welche Karten er sieht und in welcher Reihenfolge, bestimmt
er selbst. Alles mit erfundenen Testdaten.

Aussehen: `docs/design.md`, Abschnitt «Startseite (Entwurf D)», und das Bild
`docs/entwuerfe/startseite-d.png`.

## Umfang

### 1. Kopfbereich
- Schriftzug «CanDo» und das heutige Datum (zum Beispiel «Montag, 28. Dezember»).
- Ring mit der Tagesform von 0 bis 100.
- Empfehlung: «Heute kannst du», gross «Durchziehen», «Anpassen» oder «Locker
  machen», darunter ein Satz Begründung. Text und Wert kommen aus den Testdaten,
  gerechnet wird noch nichts.

### 2. Woche
- Sieben Tage, Montag bis Sonntag der aktuellen Woche. Beim Öffnen ist heute gewählt.
- Jeder Tag zeigt Kürzel und ein kurzes Wort zum Training (höchstens 6 Zeichen).
- Antippen zeigt das Training dieses Tags. Kopfbereich und Karten bleiben auf heute.

### 3. Training des gewählten Tags
- «Heute» oder der Wochentag, geschätzte Dauer, Titel.
- Zustand: vergangene Tage «Erledigt» oder «Ausgelassen», kommende Tage
  «Geplant». Heute steht kein Zustand, dafür gibt es die Empfehlung oben.
- Mehrere Einheiten am Tag stehen untereinander. Ein Tag ohne Training zeigt
  «Ruhetag» und keinen Knopf.
- Hauptknopf «Training ansehen» klappt darunter die Schritte auf (zum Beispiel
  Einlaufen, 3 × 3 km, Auslaufen) und heisst dann «Training schliessen».
  Bei einem Tageswechsel klappt er wieder zu.

### 4. Meine Karten
- Sieben Karten, in dieser Reihenfolge: Rennzeit (geschätzt), Schlaf, Essen,
  Letzte Woche, Lauftempo im Rennen, Laufen nach Stationen, Lunges.
  Am Anfang sind die ersten vier sichtbar.
- Jede Karte: Name, Wert mit Einheit, Balken von 0 bis 100 %, ein Satz Einordnung.
- Fehlt ein Wert, steht «Noch keine Daten» und kein Balken. Nie 0.

### 5. Anpassen
- «Anpassen» öffnet auf derselben Seite die Liste aller Karten: ein- und
  ausblenden per Schalter, verschieben mit den Knöpfen «nach oben» und «nach
  unten». «Fertig» schliesst die Liste.
- Jede Änderung wird sofort gespeichert.
- Sind alle Karten ausgeblendet, steht «Keine Karten ausgewählt» mit «Anpassen».

### 6. Navigation
- Fünf Einträge: Heute, Plan, Analyse, Essen, Coach. «Heute» ist aktiv.
- Die anderen vier zeigen eine kurze Seite mit Titel und dem Satz «Dieser
  Bereich kommt später.»

### 7. Hinweis auf Testdaten
- Unter den Karten steht gut lesbar: «Alle Werte sind erfundene Testdaten.»

## Nicht im Umfang
- Keine Anbindung an Garmin, Yazio, athletedata oder Claude
- Keine Berechnung von Tagesform, Rennzeit oder Empfehlung (Spec 003)
- Kein Blättern in andere Wochen, kein Ändern von Trainings

## Kartenauswahl speichern
- Gespeichert wird nur die Liste der Karten mit Kennung und sichtbar ja/nein,
  in der gewählten Reihenfolge. Keine Werte.
- Ein Modul `src/speicher.js` kapselt das Speichern. Die Oberfläche kennt nur
  `laden()` und `speichern(auswahl)`.
- **Im Artefakt:** `const db = await claude.use("db")`, Dokument
  `db.doc("einstellungen/startseite")` mit `get()` und `set(…)`. So gilt die
  Auswahl auf Handy und Laptop.
  - `claude.use("db")` kann `null` liefern oder über 60 Sekunden brauchen. Die
    Seite erscheint deshalb sofort mit der Standardauswahl.
  - `snap.exists` ist ein Wahrheitswert, keine Funktion. `snap.data()` ist
    eingefroren, zum Ändern eine Kopie nehmen.
  - Nie beim Laden speichern. Bis die gespeicherte Auswahl gelesen ist, ist
    «Anpassen» gesperrt und zeigt «Wird geladen». Nach 10 Sekunden ohne Antwort
    oder bei einem Fehler: Anpassen ist möglich, gilt nur bis zum Schliessen und
    sagt das. Gespeichert wird dann nicht.
  - Immer nur ein Schreibvorgang gleichzeitig. Kommen weitere Änderungen dazu,
    wird danach der letzte Stand gespeichert.
  - Scheitert das Speichern, steht das ruhig in der Liste. Die Auswahl bleibt
    auf dem Bildschirm.
- **Lokal:** `localStorage`, jeder Zugriff mit try/catch.
- Unbekannte Karten in der gespeicherten Auswahl ignorieren. Neue Karten, die
  dort fehlen, ans Ende setzen, ausgeblendet.

## Akzeptanzkriterien
1. Beim Öffnen ist der heutige Tag gewählt, auch am Sonntag und am 1. Januar.
2. Ein Tag lässt sich mit Finger, Maus und Tastatur wählen. Der gewählte Tag ist
   auch für Vorlesegeräte erkennbar (`aria-pressed` oder gleichwertig).
3. Kopfbereich und Karten ändern sich beim Tageswechsel nicht.
4. Die Zustände Erledigt, Ausgelassen und Geplant unterscheiden sich durch
   Farbe, Symbol und Wort.
5. Reihenfolge und Sichtbarkeit bleiben nach dem Neuladen erhalten.
6. Ein fehlender Wert zeigt «Noch keine Daten», nie 0 oder einen leeren Balken.
7. Ohne `claude`, mit `db` gleich `null`, bei einem Fehler und bei keiner
   Antwort bleibt die Seite benutzbar. Vor dem Lesen wird nie geschrieben.
8. Alle Werte werden mit `textContent` eingesetzt, nie als HTML.
9. Bei 320 px Breite scrollt nichts waagrecht. Wird es dort zu eng, zeigt die
   Woche nur die Tageskürzel. Tage sind mindestens 44 px hoch.
10. Die Navigation verdeckt am Seitenende keinen Inhalt.
11. `npm run screenshots` zeigt Startseite, anderer Tag, aufgeklapptes Training,
    Anpassen offen, fehlende Daten und Ruhetag in allen vier Grössen.
12. `npm test` deckt 1 und 3 bis 8 ab, alle Tests sind grün.

## Technische Vorgaben
- Keine neuen Pakete, kein Framework.
- Testdaten in einem eigenen Modul `src/testdaten.js`, im gleichen Aufbau, den
  später die echten Daten haben. Das heutige Datum wird übergeben, nicht in den
  Funktionen gelesen, damit Tests und Screenshots ein festes Datum nutzen.
- Rechnen (Woche, Zustände, Kartenreihenfolge) getrennt von der Anzeige.
- `<meta name="claude:search">` direkt nach dem Titel: zwei Sätze, was die Seite
  ist und zeigt, ohne Namen und persönliche Angaben.
- In mehrere PRs aufteilen, zum Beispiel: Kopfbereich, Woche und Training;
  danach Karten, Anpassen und Speichern.
