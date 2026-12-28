# Spec 004: Echter Trainingsplan in der App

Kommt vor Spec 003 und vor «Speichern», «Anpassen» und «Navigation» aus Spec 002
(Entscheid von Can am 28.12.2026).

## Ziel
Can öffnet CanDo und sieht sein echtes Training für heute, so genau, dass er
ohne Nachdenken loslegen kann: Pace, km/h fürs Laufband, Puls, Wiederholungen,
Pausen und Kilo. Dazu, warum diese Einheit da ist, und was er macht, wenn der
Kurs ausfällt.

## Umfang

### 1. Plan laden
- Der Plan liegt im privaten Datenspeicher des Artefakts, ein Dokument pro
  Woche: `db.doc("plan/JJJJ-MM-TT")`, das Datum ist der Montag der Woche.
- Die App liest nur. Geschrieben wird der Plan vom Coach, nie von der App.
- Ein Modul `src/planspeicher.js` kapselt das Lesen.
  - `claude.use("db")` kann `null` liefern oder über 60 Sekunden brauchen. Die
    Seite erscheint sofort, im Trainingsbereich steht «Plan wird geladen».
  - Nach 10 Sekunden ohne Antwort oder bei einem Fehler: «Der Plan lässt sich
    gerade nicht laden.» und ein Knopf «Nochmals versuchen». Kommt die Antwort
    später doch noch, erscheint der Plan.
  - `snap.exists` ist ein Wahrheitswert, keine Funktion. `snap.data()` ist
    eingefroren.
  - Dokument fehlt: «Für diese Woche ist noch kein Plan da.»
- **Im Artefakt nie Testdaten als Ersatz zeigen.** Lokal, in Tests und auf
  Screenshots gibt es nur Testdaten.

### 2. Keine erfundenen Werte neben dem echten Plan
Solange die Live-Daten fehlen, gilt im Artefakt:
- Ring ohne Wert, Titel «Noch keine Tagesform», Satz «Sie kommt mit den
  Live-Daten. Fühlst du dich heute schlecht, mach es lockerer.»
- «Meine Karten» und der Hinweis auf Testdaten sind ausgeblendet.
Lokal bleibt alles wie bisher, mit dem Hinweis auf Testdaten.

### 3. Schritte im Detail
«Training ansehen» zeigt pro Schritt, was da ist, in dieser Reihenfolge:
Runden, Dauer oder Distanz oder Wiederholungen, Gewicht, Pace und km/h,
Steigung, Puls, Anstrengung, Wiederholungen in Reserve, Pause, Hinweis.

- **Pace und Laufband immer zusammen**, zum Beispiel
  «4:45–4:50/km · 12,4–12,6 km/h · 1 % Steigung». km/h rechnet die App:
  3600 geteilt durch Sekunden pro km, eine Nachkommastelle. Die langsamere
  Pace gehört zur kleineren Geschwindigkeit.
- `geschaetzt: true` zeigt «ca.» vor der Pace. Fehlt die Pace, steht keine da.
- **Gewicht:** «9 kg · Pro», mit Anzahl «2 × 32 kg · Pro».
- Ist ein Gewicht vorgesehen, aber unbekannt (`kg: null`): «Gewicht noch nicht
  bekannt». Einmal pro Einheit darunter: «Beginne leicht und steigere, bis noch
  2 saubere Wiederholungen möglich wären. Dieses Gewicht ist dein Startwert.»
  Nie eine Zahl erfinden.
- Hat ein Schritt `teile`, stehen sie eingerückt darunter (zum Beispiel eine
  Runde aus Laufen, Wall Balls und Lunges).
- Das Wichtigste des Schritts ist gross und fett, der Rest ruhig darunter.
  Auf dem Handy während des Trainings aus Armlänge lesbar.

### 4. Warum?
- Hat eine Einheit `warum`, steht unter den Schritten «Warum?» zum Aufklappen:
  Satz, Quellen als Links und Herkunft: `cando` → «Plan von CanDo»,
  `angepasst` → «Vorschlag von athletedata, von CanDo angepasst»,
  `athletedata` → «Vorschlag von athletedata, von CanDo geprüft».
- Links nur mit `https://`. Andere Adressen stehen als Text ohne Link.

### 5. Kurs fällt aus
- Hat eine Einheit `ausweich`, steht bei heute und kommenden Tagen der
  zurückhaltende Knopf «Kurs fällt aus?». Er zeigt das Ausweichtraining an
  Stelle des Kurses, mit demselben Aufbau. «Zurück zum Kurs» macht es
  rückgängig.
- Die Wahl gilt nur bis zum Schliessen der Seite, gespeichert wird nichts.

## Aufbau der Daten
```
{ schema: 1, montag: "2030-01-07", stand: "2030-01-06", einheiten: [ Einheit ] }

Einheit: { id, datum, kurz, art, titel, dauerMin, erledigt?, herkunft?, warum?,
           quellen?: [{ text, url }], schritte: [ Schritt ], ausweich?: Einheit
           ohne id, datum, kurz und art }
art: "lauf" | "kraft" | "kurs" | "geraet" | "ruhe"

Schritt: { text, runden?, dauerMin?, dauerSek?, distanzM?,
           wiederholungen?: { von, bis }, gewicht?: { kg, anzahl?, stufe? },
           pace?: { vonSek, bisSek, geschaetzt? }, steigungProzent?,
           puls?: { von, bis }, anstrengung?: { von, bis },
           reserve?: { von, bis }, pause?: { sek, text? }, hinweis?,
           teile?: [ Schritt ohne teile ] }
```
- `vonSek` ist die schnellere Pace, `bisSek` die langsamere, je in Sekunden pro
  km. Sind sie gleich oder fehlt `bisSek`, steht ein einzelner Wert.
- Alle Felder mit `?` können fehlen. Ungültige Werte (Text statt Zahl, 0,
  negativ, von grösser als bis) werden weggelassen, der Rest der Einheit
  erscheint trotzdem.
- Unbekannte Felder ignorieren. Ist `schema` höher als 1: «Dieser Plan braucht
  eine neuere Version der App.»

## Nicht im Umfang
- Rückmeldung nach dem Training, Gewichte melden, «Heute auslassen»
- Ausblick auf andere Wochen, Wettkampfkalender
- Live-Daten, Tagesform berechnen, Plan ändern

## Akzeptanzkriterien
1. Im Artefakt erscheint der Plan der aktuellen Woche, auch am Sonntag und über
   den Jahreswechsel (die Woche mit dem 1. Januar gehört zu ihrem Montag).
2. Fehlt der Plan, gibt es keine Verbindung oder dauert es zu lange, steht der
   passende Satz da. Nie erscheinen im Artefakt Testdaten.
3. Es wird nie in den Datenspeicher geschrieben.
4. 285 bis 290 s/km ergibt «4:45–4:50/km · 12,4–12,6 km/h».
5. Unbekanntes Gewicht zeigt den Satz aus Abschnitt 3, nie 0 kg.
6. Ungültige Felder brechen die Anzeige nicht.
7. «Kurs fällt aus?» wechselt hin und zurück und ändert Kopfbereich und Woche
   nicht.
8. Alle Werte kommen mit `textContent` auf die Seite. Eine Adresse mit
   `javascript:` wird nie ein Link.
9. Bei 320 px scrollt nichts waagrecht, Zahl und Einheit brechen nicht
   auseinander.
10. `npm run screenshots` zeigt Schwellenlauf, Kraft mit unbekanntem Gewicht,
    Runde mit Teilen, Ausweichtraining, «Warum?» offen, «Plan wird geladen»,
    Ladefehler und fehlenden Plan in allen vier Grössen.
11. `npm test` deckt 1 bis 8 ab, alle Tests sind grün.

## Technische Vorgaben
- Keine neuen Pakete. Rechnen und Prüfen getrennt von der Anzeige.
- Testdaten auf den neuen Aufbau umstellen, alle Werte erfunden.
- Aufteilen, zum Beispiel: Rechenregeln und Testdaten; Schritte im Detail und
  «Warum?»; «Kurs fällt aus?»; Laden aus dem Datenspeicher.
