# Spec 008: Garmin-Trainings automatisch holen

Baut auf Spec 006 und 007 auf (Entscheid von Can am 30.12.2026).

## Ziel
Can öffnet CanDo nach dem Training, und die Auswertung ist da: Zahlen, Karte, Kurven,
Zonen und ein paar Sätze vom Coach. Niemand muss etwas eintragen.

## Umfang

### 1. Wann geholt wird
- Nach dem Laden von Plan und Auswertungen und beim Zurückkehren in die App, frühestens
  5 Minuten nach dem letzten Versuch. Keine Schleife. Meldet ein Aufruf `retryable: true`, gibt es
  genau eine Wiederholung nach `retryAfterMs`, sonst nach 2 Sekunden, höchstens nach 10.
- Geholt wird nur, was in der gezeigten Woche liegt und höchstens heute ist, und nur für
  Tage mit einer Einheit ohne Auswertung. Fehlt nichts, gibt es keinen Aufruf.
- Pro Öffnen höchstens 4 neue Trainings, das neueste zuerst, eines nach dem anderen, nur ganze
  Tage. Spaziergänge und Wanderungen zählen nicht und werden nie einzeln abgefragt.
- Nur, wenn die Auswertungen sicher geladen sind (nicht «laden», nicht «fehler»). Sonst
  könnte eine bestehende überschrieben werden.
- Die Startseite wartet nie darauf. Alles bleibt bedienbar.

### 2. Woher
Connector `athletedata` über `claude.use("mcp")`, nur diese drei lesenden Werkzeuge:

| Werkzeug | Eingabe | Wofür |
|---|---|---|
| `garmin_get_activities` | `start_date`, `end_date`, `limit: 50` | Liste der Trainings |
| `get_activity_detail` | `source_activity_id`, `source: "garmin"` | Art, Zonen der Uhr, Kilometer |
| `get_activity_stream` | `source_activity_id`, `source: "garmin"`, `channels`, `sample_seconds` | Verlauf, Strecke |

- `channels` beim Laufen «hr,velocity,lat,lng», sonst «hr». `sample_seconds` ist 10, bei
  langen Trainings so gross, dass höchstens 1500 Werte kommen.
- Die Antwort steht in `payload`, als Objekt oder als JSON-Text. Alles gilt als fremd und
  wird geprüft. Unbekannte Felder werden ignoriert.
- Jeder Aufruf hat eine Frist von 60 Sekunden. Danach zählt er als Fehler.
- Gibt es im Zeitraum kein Training, antwortet die Liste mit einem Satz statt mit Daten. Das
  heisst «keine Trainings» und ist kein Fehler.
- Ohne brauchbare Einzelansicht wird nichts gespeichert, sonst fehlten die Zonen für immer.

### 3. Welches Training gehört zu welcher Einheit
- Die Art kommt aus `activity.sportType` der Einzelansicht, sonst aus `activityType` der
  Liste. Can korrigiert die Art manchmal in athletedata, die Einzelansicht weiss das.
- Zuordnung ohne Gross- und Kleinschreibung und Trennzeichen:
  - lauf: alles mit «run» oder «running»
  - kraft: alles mit «strength» oder «weight»
  - kurs: «hiit», «hyrox», «crossfit», «cardio», «functional»
  - geraet: alles mit «rowing», «ski erg», «indoor cardio», «elliptical», «stair»
  - Sonst «anderes». «anderes» gehört nie zu einer Einheit.
- Ein Training gehört zu einer Einheit, wenn der Tag (`local_date`) und die Art gleich sind.
  Nie zu «ruhe» und nie zu einer Einheit an einem anderen Tag.
- Gibt es mehrere mögliche Paare, gewinnt das mit dem kleinsten Unterschied zwischen
  geplanter und gemachter Dauer. Danach die Reihenfolge der Startzeit. Jedes Training und
  jede Einheit kommt höchstens einmal vor.
- Trainings unter 5 Minuten zählen nicht (versehentlich gestartet).
- Schon verwendet ist ein Training, wenn seine Kennung in einer geladenen Auswertung als
  `quelleId` steht.
- Trainings ohne passende Einheit werden nicht gespeichert und nicht gezeigt. Sie kommen
  mit «Meine Trainings» in einer eigenen Spec.

### 4. Was gespeichert wird
Ein Dokument nach Spec 007 in `auswertung/<datum>_<id>`, dazu neu
`quelleId?: Kennung bei Garmin` und `coachStand?: "offen" | "fertig" | "ohne"`.

- `titel` aus der Einheit im Plan. `art` nach Abschnitt 3. `quelle` «garmin».
- `ort` nur beim Laufen, wenn der Name bei Garmin die Form «<Ort> Laufen» oder «<Ort>
  Running» hat und der Ort 2 bis 40 Zeichen lang ist. Sonst fehlt er.
- `dauerSek`, `distanzM`, `puls` aus der Liste. `paceSek` aus
  `averagePaceInMinutesPerKilometer`. 0 heisst: fehlt.
- `zonen` **nur aus `watchHrZones`**, das sind die Zonen von Cans Uhr. Nie `hrZones`, das
  ist eine eigene Rechnung von athletedata. Aus «96-132 bpm» und «132-167 bpm» wird 96–131
  und 132–166, die letzte Zone hat kein `bis`. Zeiten wie «33m34s» und «1h02m13s» werden zu
  Sekunden. `belowZ1` wird nicht gezeigt.
- `km` aus den Runden (`lap_dynamics.laps`), die 980 bis 1020 m lang sind, auf 1000 m
  umgerechnet, ab 2 solchen Runden.
- `ziel` aus dem längsten Schritt der Einheit, wenn er mindestens die Hälfte von `dauerMin`
  dauert. Bei Runden zählen alle Runden ohne Pausen zusammen. Sonst fehlt das Ziel. Auch eine
  geschätzte Pace ist ein Ziel.
- `verlauf` und `strecke` aus dem Verlauf. Aus km/h wird s/km. Unter 3 km/h oder ohne Wert
  steht `null`. Fehlt der Verlauf, wird die Auswertung ohne ihn gespeichert.
- Vor dem Schreiben prüft `auswertungPruefen` das Dokument. Ungültiges wird nicht gespeichert.
- **Nie überschreiben:** Direkt vor dem Schreiben wird das Dokument gelesen. Gibt es schon
  eines, wird nichts geschrieben. Kommt keine sichere Antwort, auch nicht.
- Die App löscht nie etwas in `auswertung` und schreibt nie in `plan` und `karten`.

### 5. Text vom Coach
- Zuerst wird ohne Text gespeichert und gezeigt (`coachStand: "offen"`), damit Can nicht
  warten muss. Danach fragt die App `claude.use("sample")` einmal pro Training und ergänzt
  `coach` und `coachStand: "fertig"` mit `update`.
- In der Frage stehen nur die Einheit aus dem Plan, die Zahlen der Auswertung und, falls da,
  Cans Feedback zu dieser Einheit. Nie Strecke, Ort oder Verlauf.
- **Auftrag an Claude:** Deutsch, Schweizer ss, du, 1 bis 2 Absätze zu je höchstens 300
  Zeichen, einfache Sätze ohne Fachwörter. Zuerst, was auffällt im Vergleich zum Plan, dann
  höchstens ein Hinweis. Ehrlich, auch wenn es nicht nach Plan lief. Nur die gegebenen Zahlen,
  höchstens 3 im ganzen Text, nie eigene berechnen und nie aufzählen: Der Text sagt, was sie für
  Can bedeuten. Keine allgemeinen Tipps. Keine Diagnose, keine Änderung am Plan versprechen. Bei Schmerzen oder
  krank: Pause und abklären, kein Ansporn. Antwort als JSON `{ "absaetze": [ … ] }`.
- **Prüfung:** Jede Zahl im Text muss in den gegebenen Daten stehen, auch als «6:14», «8,0»
  oder gerundet. Sonst wird der Text verworfen. Lieber kein Text als ein falscher.
- Wird der Text verworfen oder schlägt die Frage fehl: `coachStand` bleibt «offen», beim
  nächsten Öffnen gibt es genau einen weiteren Versuch, danach gilt «ohne». Nie eine Schleife.
  Gezählt wird im Dokument selbst (`coachVersuche`), damit es auf allen Geräten gilt.
- Erlaubt Can den Zugriff auf Claude nicht, gibt es bis zum Neuladen keine weitere Frage.
- Ein Dokument ohne `coachStand` (von Hand eingetragen) bleibt, wie es ist.
- Nachträge ändert die App nur in Dokumenten mit `coachStand: "offen"`.

### 6. Was Can sieht
- Dauert das Holen länger als eine Sekunde, steht unter der Tageszeile ruhig «Neue Trainings
  werden geholt.» Danach verschwindet der Satz. Der Platz ist fest, nichts springt.
- Kommt eine Auswertung dazu, gelten die Regeln aus Spec 007 (kein Scrollen, Fokus bleibt,
  offenes Formular und offenes Training warten).
- In einer offenen Auswertung steht «Dein Coach schreibt noch.», solange die Frage läuft.
  Kommt der Text, erscheint er dort, ohne dass die Seite scrollt. Kommt keiner, verschwindet
  der Teil erst beim nächsten Aufklappen.
- **Fehler,** ruhig an derselben Stelle wie der Satz oben, nur wenn heute oder gestern eine
  Einheit ohne Auswertung ist:

| Grund | Satz |
|---|---|
| `mcp` ist null, `server_not_connected`, `needs_reauth`, `selection_required` | «Garmin ist nicht verbunden. Prüfe athletedata in den Einstellungen von Claude.» |
| `not_granted`, `approval_required`, `consent_required`, `blocked_by_policy`, `not_in_manifest` | «CanDo darf deine Trainings nicht lesen. Erlaube athletedata, wenn Claude danach fragt.» |
| alles andere, auch die Frist | «Neue Trainings lassen sich gerade nicht laden.» |

- Bei den ersten zwei steht kein Knopf, beim dritten «Nochmals versuchen». Der Knopf darf
  sofort holen, auch vor Ablauf der 5 Minuten.
- Das Training bei Garmin noch nicht angekommen ist kein Fehler: dann bleibt alles wie vorher.

### 7. Datenschutz
- Nichts aus Antworten, Fehlern oder dem Text kommt in die Konsole.
- Im Repo, in Tests und auf Bildern stehen nur erfundene Antworten. Die Form der Antworten
  unten ist nachgebaut, die Werte sind erfunden.
- Lokal gibt es keinen Connector. Ein Testfall zeigt das Holen mit einem Nachbau.

## Form der Antworten (Werte erfunden)
```
garmin_get_activities: { activities: [ { activityId: 11111111111, activityName: "Musterstadt Laufen",
  activityType: "RUNNING", local_date: "2026-01-06", startTimeInSeconds: 1767690000,
  durationInSeconds: 2700, distanceInMeters: 7000.4, averageHeartRateInBeatsPerMinute: 135,
  maxHeartRateInBeatsPerMinute: 151, averagePaceInMinutesPerKilometer: 6.43 } ] }
  oder direkt eine Liste. Kraft und Kurs haben distanceInMeters 0 und keine Pace.

get_activity_detail: { status: "ok", activity: { sportType: "Run", name: "…",
  watchHrZones: { zones: { z1: { range: "95-130 bpm", time: "20m10s" }, …,
  z5: { range: "185+ bpm", time: "0s" } } } },
  lap_dynamics: { laps: [ { duration_s: 384, distance_m: 1000 } ] } }

get_activity_stream: { status: "ok", stream: { sample_interval_seconds: 10,
  samples: [ "t=0 hr95 5.3km/h pos30.00000,-40.00000", "t=10 hr101", … ] } }
  Fehlt ein Wert in einer Zeile, gab es dort keine Messung. status "no_stream": kein Verlauf.
```

## Nicht im Umfang
- Trainings ohne passende Einheit, ältere Wochen und eine Liste («Meine Trainings»)
- Tagesform, Schlaf, Karten auf der Startseite
- Plan anpassen, Gewichte aus Garmin lesen
- Neue Kartenbilder. Ohne passendes Bild steht die Linie allein.
- Holen, wenn die App zu ist

## Akzeptanzkriterien
1. Ein Lauf von heute mit passender Einheit erscheint nach dem Öffnen als Auswertung, ohne
   dass Can etwas tippt. Beim nächsten Öffnen gibt es dafür keinen Aufruf mehr.
2. Ein Krafttraining an einem Tag, an dem nur ein Lauf geplant ist, wird nie zugeordnet.
3. Zwei Läufe und zwei Einheiten am selben Tag werden nach der Dauer richtig zugeordnet.
4. Eine bestehende Auswertung wird nie überschrieben, auch wenn zwei Geräte gleichzeitig
   offen sind oder die Auswertungen nicht sicher geladen sind.
5. Die Zonen stimmen mit `watchHrZones` überein, `hrZones` kommt im Code nicht vor.
6. Ein Text mit einer fremden Zahl wird verworfen. Pro Training gibt es höchstens zwei Fragen.
7. Die drei Fehlersätze erscheinen beim richtigen Grund, die Startseite bleibt bedienbar.
8. Es gibt höchstens 4 Trainings pro Öffnen und nie zwei Aufrufe gleichzeitig.
9. Nur die drei genannten Werkzeuge werden gerufen, keines davon schreibt.
10. In der Konsole steht nie ein Wert, ein Ort oder eine Fehlermeldung aus einer Antwort.
11. Bei 320 px scrollt nichts waagrecht. Alles geht mit Finger, Maus und Tastatur.
12. `npm run screenshots` zeigt das Holen, die drei Fehlersätze und «Dein Coach schreibt noch.»
13. `npm test` deckt 1 bis 10 ab, alle Tests sind grün.

## Technische Vorgaben
- Keine neuen Pakete. Zuordnen, Umrechnen und Prüfen als reine Funktionen, getrennt vom Holen,
  Speichern und Anzeigen, zum Beispiel `src/garmin.js`, `src/zuordnung.js`, `src/coachtext.js`,
  `src/holen.js`.
- Uhr, Zeitgeber und `claude` werden übergeben.
- Vier Teile, möglichst in einem PR, sonst in zwei: 8-1 Umrechnen und Zuordnen, 8-2 Holen und
  Speichern, 8-3 Text vom Coach, 8-4 Anzeige.
- Vor dem Veröffentlichen meldet Claude im Chat `mcp` (nur die drei Werkzeuge) und `sample`
  für das Artefakt an.
