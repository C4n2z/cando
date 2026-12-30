# Spec 009: Tagesform und erste Karten

Baut auf Spec 002, 006 und 008 auf (Entscheid von Can am 30.12.2026). Ersetzt den Satz «Sie
kommt mit den Live-Daten» aus Spec 004.

## Ziel
Can öffnet CanDo am Morgen und sieht sofort, wie erholt er ist und was das für das Training
von heute heisst. Er kann nachschauen, warum. Dazu zeigen zwei Karten seinen Schlaf und
seine letzte Woche.

## Umfang

### 1. Woher
Connector `athletedata` wie in Spec 008, neu mit diesen zwei lesenden Werkzeugen:

| Werkzeug | Eingabe | Wofür |
|---|---|---|
| `get_readiness_today` | keine | Tagesform, HRV, Ruhepuls und deren Normalwerte |
| `get_sleep` | `days: 2` | Schlafdauer und Schlafwert der letzten Nacht |

Für die Karte «Letzte Woche» dient `garmin_get_activities` aus Spec 008.

- Es gelten die Regeln aus Spec 008: nie zwei Aufrufe gleichzeitig (auch nicht mit dem Holen
  der Trainings), Frist 60 Sekunden, eine Wiederholung nur bei `retryable`, alles gilt als
  fremd und wird geprüft, nichts davon kommt in die Konsole.
- Antwortet ein Werkzeug mit einem Satz statt mit Daten, heisst das: keine Daten. Kein Fehler.
- Reihenfolge beim Öffnen: Tagesform, Schlaf, neue Trainings, letzte Woche. Scheitert eines,
  laufen die anderen trotzdem.

### 2. Wann
- Beim Öffnen und beim Zurückkehren. Gibt es für heute schon eine Tagesform, frühestens nach
  60 Minuten wieder, sonst frühestens nach 5 Minuten. Keine Schleife.
- Was gespeichert ist, steht sofort da. Die Startseite wartet nie.

### 3. Tagesform
- Der Ring zeigt `readiness_score`, gerundet, 0 bis 100. Der Wert vergleicht Can mit seinen
  eigenen letzten 60 Tagen. Etwa 65 ist sein normaler Tag.
- **Nur von heute:** `as_of` muss das heutige Datum sein. Ist es älter, gibt es keinen Ring
  und keine Empfehlung. Titel «Noch keine Tagesform», Satz «Die Daten der letzten Nacht
  fehlen noch. Gleich deine Uhr mit Garmin ab.»
- Die Empfehlung rechnet die App selbst. Das `verdict` von athletedata wird nicht benutzt.

**Zeichen** (jedes zählt 1):
- HRV tief: `hrv_z` ≤ −1
- Ruhepuls hoch: `rhr_z` ≥ 1
- Schlecht geschlafen: Schlafwert der letzten Nacht unter 60

**Empfehlung,** die erste zutreffende Zeile gilt:

| Bedingung | Empfehlung |
|---|---|
| Schmerzen oder krank gemeldet, oder unklar (Regel aus Spec 006) | «Locker machen» |
| Tagesform unter 35, oder mindestens 2 Zeichen | «Locker machen» |
| Tagesform unter 50, oder 1 Zeichen | «Anpassen» |
| sonst | «Durchziehen» |

- Schmerzen gehen immer vor, auch ohne Tagesform. Sind die Rückmeldungen nicht geladen,
  steht der Ring, aber noch keine Empfehlung.
- Fehlen HRV und Ruhepuls beide, gibt es keine Empfehlung («Keine Empfehlung», wie heute).

### 4. Der Satz darunter
Feste Sätze, kein Text von Claude. Zuerst der Grund, dann was er heute tun kann. Höchstens
120 Zeichen.

**Grund:**
- Schmerzen: «Du hast Schmerzen oder Krankheit gemeldet.» Unklar: «Ob du noch Schmerzen hast,
  ist unklar.»
- Zeichen: «Du hast schlecht geschlafen.», «Dein Ruhepuls ist höher als sonst.», «Deine HRV
  ist tiefer als sonst.» Bei mehreren steht nur das erste in dieser Reihenfolge.
- Ohne Zeichen, unter 50: «Du bist weniger erholt als sonst.» Ab 50: «Du bist normal erholt.»
  Ab 80: «Du bist gut erholt.»

**Was tun:**

| Heute im Plan | Durchziehen | Anpassen | Locker machen |
|---|---|---|---|
| Lauf | «Lauf wie geplant.» | «Lauf am langsamen Ende der Pace.» | «Lauf nur ganz locker oder mach Pause.» |
| Kraft | «Trainier wie geplant.» | «Mach pro Übung 1 Satz weniger.» | «Lass die Kraft heute weg oder mach sie leicht.» |
| Kurs, Geräte | «Trainier wie geplant.» | «Nimm heute etwas Tempo raus.» | «Geh nur locker mit oder mach Pause.» |
| Ruhetag, kein Plan | «Heute ist Ruhe geplant.» oder kein Satz | gleich | gleich |

- Bei Schmerzen steht immer: «Mach Pause und lass es abklären, wenn es bleibt.»
- Mehrere Einheiten am Tag: Es zählt die erste, die noch nicht erledigt ist. Sind alle
  erledigt: «Für heute bist du fertig.» und als Titel «Erholen». «Erledigt» gilt wie in Spec
  006 und 007.
- Die App ändert den Plan nicht. Sie rät nur (Planungsregel 4).

### 5. «Warum?»
- Unter dem Satz steht im Kopfbereich ein ruhiger Knopf «Warum?», 44 px hoch. Er klappt vier
  Zeilen auf und heisst dann «Schliessen»:

| Zeile | Beispiel |
|---|---|
| Schlaf | «7 h 40 min, Schlafwert 82 von 100» |
| HRV | «45 ms, sonst um 41» |
| Ruhepuls | «54 bpm, sonst um 55» |
| Tagesform | «71 von 100, dein normaler Tag liegt um 65» |

- Darunter ruhig: «HRV ist der Abstand zwischen deinen Herzschlägen. Höher als sonst heisst
  meist: gut erholt.» und «Werte von Garmin, Tagesform von athletedata.»
- Fehlt ein Wert, steht «Keine Messung». Nie 0, nie der Normalwert als Ersatz.
- Ohne Tagesform und ohne Schmerzen gibt es keinen Knopf.

### 6. Karten
«Meine Karten» erscheint im Artefakt, aber nur mit Karten, die eine Quelle haben:
- **Schlaf:** Dauer der letzten Nacht. Der Balken ist neu der Schlafwert von Garmin. Satz: ab
  80 «Gut geschlafen.», 60 bis 79 «Mittel geschlafen.», darunter «Wenig erholt geschlafen.»
  Der Stand nennt das Datum der Nacht wie bisher.
- **Letzte Woche:** Stunden aller Läufe, Kraft-, Kurs- und Gerätetrainings ab 5 Minuten,
  Montag bis Sonntag. Skifahren, Spaziergänge und anderes zählen nicht. Gibt es einen Plan zu
  dieser Woche, steht «7,5 von 8,0 h» mit Balken, sonst nur «7,5 h» ohne Balken und der Satz
  «Für diese Woche gab es noch keinen Plan.»
- Die Woche wird am Montag und Dienstag neu geholt, falls Trainings spät ankommen, frühestens
  nach 60 Minuten. Danach gilt der gespeicherte Wert.
- Alle anderen Karten bleiben im Artefakt weg, bis sie eine Quelle haben. «Anpassen» der
  Karten ist nicht Teil dieser Spec.

### 7. Speichern
```
tagesform/<JJJJ-MM-TT>: { schema: 1, datum, stand: ISO-Zeit, wert?, hrv?: { ms, normal, z },
  ruhepuls?: { bpm, normal, z }, schlaf?: { min, wert? } }
woche/<Montag>: { schema: 1, montag, stand: ISO-Zeit, stunden, geplantStunden? }
```
- Geschrieben wird nur das Dokument von heute und das der letzten Woche, nur gültige Werte und
  nur, wenn sich etwas geändert hat. Ein vorhandener Wert wird nie durch «fehlt» ersetzt.
- Tage davor werden nie geändert. Daraus entsteht der Verlauf für spätere Funktionen.
- Die Empfehlung wird nicht gespeichert, sie wird immer neu bestimmt.

### 8. Fehler
- Lässt sich die Tagesform nicht holen und ist nichts von heute gespeichert, steht im Kopf
  «Noch keine Tagesform» und der Satz «Sie lässt sich gerade nicht laden. Trainiere nach
  Gefühl.» Dafür gibt es keinen gelben Kasten.
- Ist Garmin nicht verbunden oder der Zugriff nicht erlaubt, gelten die Sätze unter der Woche
  aus Spec 008, dann auch ohne offene Einheit. Es steht immer nur ein Kasten da.

### 9. Dazu im selben PR
- Ist ein Kurs erledigt, stehen «Kurs fällt aus?» und das Ersatztraining nicht mehr da.
- Lassen sich die Rückmeldungen nicht laden, sagt der Kopf nie «Durchziehen».

## Nicht im Umfang
- Rennzeit, Essen, Lauftempo, Laufen nach Stationen, Lunges
- Plan ändern, Kalender, Verlauf der Tagesform als Kurve
- Karten anpassen und verschieben

## Form der Antworten (Werte erfunden)
```
get_readiness_today: { status: "ok", as_of: "2026-01-06", readiness_score: 71, recovery_score: 70,
  context: { hrv: 45, hrv_baseline_60d: 41, hrv_z: 0.5, resting_hr: 54, rhr_baseline_60d: 55,
  rhr_z: -0.2 } }   dazu viele Felder, die ignoriert werden. Einzelne Werte können null sein.

get_sleep: { nights: [ { date: "2026-01-06", asleep_min: 460, score: 82, still_syncing: true } ] }
  date ist der Tag des Aufwachens. still_syncing steht nur da, solange die Nacht nicht fertig ist:
  dann zeigen, aber bei der nächsten Gelegenheit wieder holen.
```

## Akzeptanzkriterien
1. Mit Daten von heute zeigt der Kopf Ring, Empfehlung und Satz. Mit Daten von gestern keinen
   Ring und den Satz zum Abgleichen.
2. Jede Zeile der Empfehlungstabelle ist getestet, auch die Grenzen 34, 35, 49, 50 und z = −1, 1.
3. Gemeldete Schmerzen führen immer zu «Locker machen», auch bei Tagesform 100 und ohne
   Tagesform. Kopf und Hinweis bei den Gewichten widersprechen sich nie.
4. Speichert Can neues Feedback, stimmt der Kopf sofort, ohne Neuladen.
5. Beim zweiten Öffnen am selben Tag steht die Tagesform sofort da, noch vor jedem Aufruf.
6. Nie laufen zwei Aufrufe gleichzeitig. Scheitert die Tagesform, kommen die Trainings trotzdem.
7. Am neuen Tag verschwindet die alte Tagesform, auch wenn die App über Mitternacht offen war.
8. «Letzte Woche» zählt Skifahren und Spaziergänge nicht mit.
9. Alte Tage in `tagesform` werden nie geändert. Kein vorhandener Wert wird durch nichts ersetzt.
10. Klappt «Warum?» auf, bleibt der Fokus, und nichts verdeckt die Woche. Bei 320 px scrollt
    nichts waagrecht.
11. In der Konsole steht nie ein Wert oder eine Fehlermeldung aus einer Antwort.
12. `npm run screenshots` zeigt die drei Empfehlungen, Schmerzen, keine Daten von heute, «Warum?»
    offen, alle Einheiten erledigt und beide Karten.
13. `npm test` deckt 1 bis 9 und 11 ab, alle Tests sind grün.

## Technische Vorgaben
- Keine neuen Pakete. Lesen, Empfehlung und Sätze als reine Funktionen, getrennt vom Holen,
  Speichern und Anzeigen. Das Rufen der Werkzeuge aus Spec 008 wird geteilt, nicht kopiert.
- Drei Teile, möglichst in einem PR: 9-1 Lesen, Empfehlung und Sätze, 9-2 Holen und Speichern,
  9-3 Kopf, «Warum?», Karten und Abschnitt 9.
- Vor dem Veröffentlichen meldet Claude im Chat die zwei neuen Werkzeuge an und schützt
  `tagesform` und `woche` (nur Can liest und schreibt).
