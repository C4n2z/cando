# Spec 006: Rückmeldung nach dem Training und Gewichtsvorschlag

Kommt nach Spec 005 (Entscheid von Can am 29.12.2026).

## Ziel
Nach dem Training tippt Can in unter einer Minute ein, wie es war und welche
Gewichte er genommen hat. Beim nächsten Mal steht bei jeder Kraftübung ein
passender Gewichtsvorschlag mit Grund statt «?». Der Coach liest die Rückmeldung
und plant damit die nächste Woche.

**Wort:** Auf der Seite heisst es überall «Feedback», auch für Vorlesegeräte. In dieser
Spec, im Code und in der Sammlung `rueckmeldung` bleibt es bei «Rückmeldung».

## Umfang

### 1. Rückmeldung geben
- Bei Einheiten von heute und von vergangenen Tagen der Woche steht unter der
  Einheit der zurückhaltende Knopf «Feedback geben». Gibt es schon eine, heisst
  er «Feedback ändern» und öffnet sie ausgefüllt. Bei kommenden Tagen, bei
  «Ruhe» und bei Einheiten ohne gültige `id` gibt es ihn nicht. Haben zwei
  Einheiten am selben Tag dieselbe `id`, fehlt er bei beiden.
- Der Knopf steht auch bei zugeklapptem Training, vor «Kurs fällt aus?».
  Einheiten der letzten Woche lassen sich hier nicht nachtragen.
- Er klappt auf derselben Seite ein Formular auf, als eigene, sichtbar getrennte
  Karte mit einer einzigen Hauptaktion. Bei mehreren Einheiten gehört es klar zu
  seiner Einheit. Immer nur ein Formular ist offen.
- **Anstrengung** (Pflicht): 1 bis 10 zum Antippen, «sehr leicht» bis «alles
  gegeben».
- **Gewichte:** eine Zeile pro Schritt oder Teil mit `uebung` und `gewicht`.
  Kommt eine `uebung` in der Einheit mehrmals vor, zählt der letzte Schritt. Gibt
  es keine solche Übung, fehlen Überschrift und Erklärung zu den Gewichten.
  - Kilo mit «−» und «+» (Schritt: `steigerung`, sonst 1 kg) und direkt tippbar,
    Komma und Punkt erlaubt. Gültig: 0,5 bis 500 kg, auf 0,1 kg genau. Bei zwei
    Gewichten gilt das Gewicht pro Hand und ist so beschriftet.
  - Vorausgefüllt mit dem Gewicht aus dem Plan, sonst mit dem Vorschlag, sonst
    leer. Bei leerem Feld beginnt «+» bei 1 Schritt.
  - Ergebnis zum Antippen, gemeint ist der schwächste Satz. Bei einer Spanne von
    6 bis 8: «unter 6», «6 bis 7», «alle Sätze 8». Bei 8 bis 9: «unter 8», «8»,
    «alle Sätze 9». Ohne Spanne: «nicht geschafft», «geschafft». Nochmals tippen
    wählt wieder ab.
  - Gespeichert wird eine Übung nur mit gültigem Gewicht **und** Ergebnis. Ein
    vorausgefülltes Gewicht allein zählt nie als gemacht.
  - Ergebnis gewählt, aber Gewicht leer oder ungültig: Beim Feld steht ruhig «Gib
    0,5 bis 500 kg ein.», gespeichert wird nicht, der Fokus geht dorthin. Hat die Zahl
    mehr als eine Stelle nach dem Komma («50,25»), steht dort «Gib höchstens eine
    Stelle nach dem Komma ein.»
  - Gewicht geändert, aber kein Ergebnis gewählt: Bei der Übung steht ruhig «Tippe
    noch an, wie es ging, oder leere das Feld.», gespeichert wird nicht, der Fokus geht
    zum ersten Ergebnisknopf dieser Übung. Geändert heisst: nicht leer und anders als
    der vorausgefüllte Wert («50» und «50,0» sind gleich). Die Meldung verschwindet,
    sobald ein Ergebnis gewählt, das Feld geleert oder der alte Wert zurück ist. Ein
    leeres Feld oder ein unverändertes Gewicht ohne Ergebnis fällt still weg.
- **Schmerzen oder krank:** Schalter, am Anfang aus. Eingeschaltet steht darunter:
  «Mach Pause oder nur Lockeres. Wird es nicht besser, lass es abklären.»
- **Notiz:** freiwillig, tippen oder sprechen. Das Feld wächst mit dem Text und hat
  keine feste Sperre, damit nichts verloren geht. Gespeichert werden höchstens 2000
  Zeichen: Ist der Text länger, steht beim Feld ruhig «40 Zeichen zu viel. Kürze
  die Notiz.», und gespeichert wird erst, wenn er passt. Einzelheiten zum Sprechen in Abschnitt 5.
- Hauptknopf «Feedback speichern», daneben «Abbrechen». Fehlt die Anstrengung,
  steht das ruhig beim Feld, und der Fokus geht dorthin.
- Hat «Kurs fällt aus?» das Ausweichtraining gewählt, gilt die Rückmeldung dafür
  und merkt sich `ausweich: true`, mit dem Titel des Ausweichtrainings und der `art`
  des Kurses. Nach dem Neuladen zeigt die Einheit wieder den Kurs, dazu ruhig
  «Erledigt · Ausweichtraining». «Feedback ändern» öffnet das Formular mit den
  Übungen des Ausweichtrainings, auch an vergangenen Tagen.
- Nach dem Speichern klappt das Formular zu. Bei der Einheit steht «Erledigt» und
  ruhig «Anstrengung 7 von 10». Das gilt vor `erledigt` aus dem Plan.

### 2. Gewichtsvorschlag
Die App rechnet nur mit gespeicherten Rückmeldungen und ändert nie den Plan.
Sie zeigt einen Vorschlag, wenn der Plan bei einer `uebung` kein Gewicht nennt
(`kg: null`) und es eine frühere Rückmeldung zu dieser `uebung` gibt. Massgebend
ist die neueste Rückmeldung an einem Tag **vor** dem Tag der Einheit, bei zwei am
selben Tag die später gespeicherte.

| Letztes Ergebnis | Vorschlag | Grund, zum Beispiel |
|---|---|---|
| alle Sätze am oberen Ende | + `steigerung` | «Letztes Mal 50 kg, alle Sätze 8. Darum 2,5 kg mehr.» |
| dazwischen | gleich | «Letztes Mal 50 kg, 6 bis 7 Wiederholungen. Darum gleich viel.» |
| darunter, zum ersten Mal | gleich | «Letztes Mal 50 kg, unter 6 Wiederholungen. Darum nochmals gleich viel.» |
| darunter, zweimal nacheinander mit demselben Gewicht | rund 5 % weniger | «Zweimal unter 6 Wiederholungen mit 50 kg. Darum weniger.» |
| ohne Spanne | gleich | «Letztes Mal 32 kg.» |
| ohne Spanne, zweimal nacheinander «nicht geschafft» mit demselben Gewicht | gleich, der Coach passt den Plan an | «Zweimal nicht geschafft mit 32 kg. Darum nicht mehr.» |

- «Zweimal nacheinander» heisst: die zwei neuesten Rückmeldungen zu dieser Übung.
- «5 % weniger» wird auf das nächste Vielfache von `steigerung` gerundet und ist
  immer tiefer als das letzte Gewicht: Wäre es das nicht, gilt das grösste Vielfache
  darunter. Genau halb wird aufgerundet. Beispiele mit 2,5: 50 → 47,5, 60 → 57,5,
  47 → 45, 25 → 22,5, 5 → 2,5. Fehlt
  `steigerung`, gilt 1 kg als Stufe. Wäre das Ergebnis kleiner als eine Stufe, bleibt
  es beim gleichen Gewicht, mit dem Grund «Darum nochmals gleich viel.»
- Nie ein Vorschlag über 500 kg.
- **Nie mehr**, sondern höchstens gleich viel, wenn
  - `steigerung` fehlt (so plant der Coach Deload und Taper),
  - die letzte Rückmeldung zu dieser Übung älter als 28 Tage ist. Dann steht:
    «Letztes Mal 50 kg vor 5 Wochen. Beginne eher leichter.» (ganze Wochen,
    abgerundet),
  - in der neuesten Rückmeldung überhaupt, egal zu welcher Einheit und wie alt,
    «Schmerzen oder krank» steht. Hier zählen auch Rückmeldungen **am Tag** der
    Einheit, zum Beispiel vom Morgen. Dann steht: «Letztes Mal 50 kg. Du hast Schmerzen
    oder krank gemeldet, darum nicht
    mehr.»
- **Reihenfolge am selben Tag:** Eine Rückmeldung mit gültigem Zeitpunkt gilt als neuer
  als eine ohne. Bleibt die Reihenfolge unklar und meldet eine davon Schmerzen, zählen
  die Schmerzen. Nur ein klares Nein in einer neueren Rückmeldung beendet sie.
- Ist unklar, ob noch Schmerzen da sind, oder lässt sich eine neuere Rückmeldung nicht
  lesen, gibt es auch nie mehr. Dann steht: «Letztes Mal 50 kg. Ob du noch Schmerzen hast
  oder krank bist, ist unklar, darum nicht mehr.» oder «Letztes Mal 50 kg. Ein neueres
  Feedback lässt sich nicht lesen, darum nicht mehr.» Beide kommen in der Reihenfolge der
  Gründe direkt nach «Schmerzen oder krank».
- Hat sich die Spanne im Plan geändert (vorher 6 bis 8, jetzt 8 bis 10), gilt
  höchstens gleich viel. Grund: «Letztes Mal 50 kg mit 6 bis 8 Wiederholungen.»
- **Reihenfolge:** Zuerst das Gewicht nach der Tabelle, dann die Regel «nie mehr».
  Weniger bleibt weniger, dann gilt immer der Grund aus der Tabelle. Sonst gilt der
  erste zutreffende Grund: Schmerzen oder krank, älter als 28 Tage, Spanne geändert,
  Tabelle. Fehlt `steigerung` nach «alle Sätze», steht «Darum gleich viel.» Der Grund
  passt immer zum gezeigten Gewicht.
- Kommt eine `uebung` in der Einheit mehrmals vor, bekommt jeder Schritt seinen
  eigenen Vorschlag.
- Anzeige: Gewicht rot wie bisher, darunter ruhig «Vorschlag», bei zwei Gewichten
  «pro Hand · Vorschlag». Der Grund steht ruhig unter dem Namen, vor den anderen
  Angaben.
- Ohne frühere Rückmeldung bleiben «?» und der Satz zum Startgewicht aus Spec 005.
  Der Satz steht nur, solange in der Einheit mindestens ein «?» übrig ist.
- Nennt der Plan ein Gewicht, gilt es. Weicht das letzte gemeldete Gewicht ab,
  steht ruhig dazu: «Letztes Mal 6 kg.» Der Coach passt den Plan an.

### 3. Schmerzen oder krank gemeldet
- Steht das in der neuesten Rückmeldung und ist sie höchstens 7 Tage alt, steht
  über dem Training von heute und kommenden Tagen ein ruhiger Hinweis: «Du hast
  am Dienstag Schmerzen oder krank gemeldet. Mach nichts Hartes, bis es vorbei
  ist. Wird es nicht besser, lass es abklären.»
- Statt des Wochentags steht bei gleichem Tag «heute», beim Vortag «gestern» und bei
  genau 7 Tagen «am letzten Dienstag».
- Aussehen wie eine Warnung in `docs/design.md`, mit Symbol und Wort.
- Eine neuere Rückmeldung ohne Schmerzen beendet den Hinweis. Die App stellt keine
  Diagnose und ändert den Plan nicht.

### 4. Speichern
- Ein Dokument pro Einheit: `db.doc("rueckmeldung/<datum>_<id>")`. Die App
  schreibt **nur** in diese Sammlung, nie in `plan`. Spec 004, Kriterium 3 gilt
  weiter für den Plan.
- Geschrieben wird nur nach «Feedback speichern», nie beim Laden und nie vor
  der ersten Antwort aus dem Datenspeicher. Immer nur ein Schreibvorgang
  gleichzeitig, ein doppeltes Tippen speichert einmal.
- Während des Speicherns: «Wird gespeichert». Fehler oder 10 Sekunden ohne
  Antwort: Formular und Eingaben bleiben, darüber steht «Nicht gespeichert. Prüfe
  die Verbindung.» als Warnung mit Symbol, der Hauptknopf heisst «Nochmals
  speichern». Hängt der erste Versuch noch, merkt sich die App den neuesten Stand
  und schickt ihn danach.
- Kommt die Antwort später doch noch: Ohne Änderung seither klappt das Formular zu
  und gilt als gespeichert. Mit Änderung bleibt es offen, ruhig steht «Der frühere
  Stand ist gespeichert.» Auch ein geändertes Gewicht ohne Ergebnis zählt als Änderung.
- Gelesen werden die Rückmeldungen der letzten 60 Tage, einmal beim Start und beim
  Zurückkehren zusammen mit dem stillen Neuladen des Plans. Lassen sie sich nicht
  laden, erscheint das Training trotzdem, mit «?» und dem ruhigen Satz «Deine
  letzten Gewichte lassen sich gerade nicht laden.» «Feedback geben» ist dann
  gesperrt und sagt warum, damit nichts überschrieben wird. Dasselbe gilt, wenn die
  Abfrage leer ist und nur aus dem Zwischenspeicher kommt (`metadata.fromCache`).
- Gesperrt ist der Knopf auch, solange die Rückmeldungen laden («Dein Feedback
  wird geladen.»), und bei höherem `schema` («Dieses Feedback braucht eine neuere
  Version der App.»). Er bleibt mit der Tastatur erreichbar (`aria-disabled`).
- **Ein offenes Formular geht nie verloren:** Stilles Neuladen und neuer Tag bauen
  den Bereich erst neu, wenn es gespeichert oder abgebrochen ist. Wählt Can einen
  anderen Tag, schliesst er das Training, wechselt er mit «Kurs fällt aus?» oder
  öffnet er ein anderes Formular, fragt die Seite bei geänderten Eingaben selbst
  (kein Browser-Dialog): «Eingaben verwerfen?» Das gilt auch für «Abbrechen».
  - Die Frage steht im Formular an der Stelle von «Feedback speichern» und
    «Abbrechen», mit «Weiter ausfüllen» (Hauptknopf) und «Verwerfen». Ohne geänderte
    Eingaben kommt sie nicht.
  - Darunter steht «Deine Eingaben sind nicht gespeichert.» Läuft das Speichern genau
    dieser Eingaben noch: «Dein Feedback wird gerade gespeichert. Verwerfen schliesst nur
    das Formular.» Ist ein früherer Stand gespeichert oder unterwegs: «Deine letzten
    Änderungen sind nicht gespeichert.»
  - Kommt die Antwort, während die Frage steht: Ohne Änderung seither schliesst das
    Formular, und der Wunsch wird ausgeführt. Sonst bleibt die Frage.
  - Ein neuer Plan oder Tag erscheint erst, wenn das Formular zu ist. Gibt es den
    gewünschten Tag in einer neuen Woche nicht, gilt heute.
- Inhalte von Rückmeldungen kommen nie in die Konsole. Lesen und schreiben darf im
  Datenspeicher nur Can.
- **Lokal:** nur im Arbeitsspeicher, mit erfundenen Rückmeldungen als Testdaten.
  Im Artefakt nie Testdaten.

### 5. Notiz sprechen
Can spricht, wie es war, und der Text steht in der Notiz. Es wird nur Text
gespeichert, nie eine Tonaufnahme.

- **Mit Knopf:** Über `await claude.use("dictation")`. Liefert es ein Objekt, steht
  beim Notizfeld der Knopf «Notiz sprechen», während des Zuhörens «Fertig» mit dem
  ruhigen Satz «Ich höre zu.»
  - `start({ language: "de" })` direkt aus dem Tippen aufrufen, vorher nichts
    abwarten. `onState` steuert den Knopf.
  - `onFinal` hängt den Text am Ende der Notiz an, Getipptes bleibt stehen.
    `onPartial` steht ruhig und als vorläufig erkennbar unter dem Feld.
  - Speichern, Abbrechen oder Schliessen beendet das Zuhören. Gespeichert wird erst,
    wenn `stop()` die letzten Worte geliefert hat, höchstens nach 5 Sekunden.
  - Lehnt Can das Mikrofon ab (`not_granted`) oder geht es hier gar nicht
    (`unavailable`), verschwindet der Knopf und es wird
    nicht nochmals gefragt. Bei anderen Fehlern steht «Sprechen geht gerade nicht. Du
    kannst tippen.» Der Text bisher bleibt.
- **Ohne Knopf:** In der Claude-App auf dem Handy, in Safari und in Firefox gibt es
  `dictation` nicht (`null`). Dann steht auf Geräten mit Touch unter dem Feld: «Zum
  Sprechen: ins Feld tippen, dann auf das Mikrofon deiner Tastatur.» Das Notizfeld
  ist ein normales `textarea`, damit die Diktierfunktion der Tastatur funktioniert.
  Text, der dabei auf einmal eingesetzt oder ersetzt wird, geht nie verloren.
- `claude.use("dictation")` kann über 60 Sekunden brauchen. Das Formular wartet nie
  darauf, der Knopf kommt dazu, ohne dass etwas springt oder der Fokus wandert.
- Bei 2000 Zeichen hört das Zuhören auf. Beim Feld steht ruhig «Die Notiz ist voll.» Nichts wird still
  abgeschnitten.
- Die App deutet die Notiz nicht. Sie erkennt darin keine Schmerzen und keine
  Gewichte. Der Coach liest sie.

## Aufbau der Daten
```
Schritt (neu, beide freiwillig):
  uebung?: Kennung aus a-z, 0-9 und «-», höchstens 40 Zeichen, bleibt über die
           Wochen gleich, zum Beispiel "bankdruecken"
  steigerung?: kg pro Stufe, 0,5 bis 20, zum Beispiel 2.5

rueckmeldung/<datum>_<id>:
{ schema: 1, datum, einheitId, titel, art, ausweich: true | false,
  anstrengung: 1 bis 10, schmerzen: true | false, notiz: "",
  uebungen: [ { uebung, name, kg, anzahl?, von?, bis?,
                ergebnis: "oben" | "mitte" | "unten" | "geschafft" | "nicht" } ],
  gespeichert: ISO-Zeitpunkt }
```
- `schema` des Plans bleibt 1. Schritte ohne `uebung` erscheinen wie bisher und
  nicht im Formular.
- Für die Rückmeldung gilt die `id` der Einheit nur mit a-z, 0-9 und «-», höchstens
  40 Zeichen. Für «Kurs fällt aus?» bleibt es wie in Spec 004.
- Ungültige Felder in gespeicherten Rückmeldungen fallen einzeln weg, eine Übung
  ohne gültiges Gewicht oder Ergebnis ganz. Rückmeldungen mit höherem `schema`
  werden ignoriert und nicht überschrieben.

## Nicht im Umfang
- «Heute auslassen» mit Grund (eigene Spec)
- Rückmeldungen für die letzte Woche nachtragen (eigene Spec)
- Daten von Garmin oder athletedata, Bewertung von Läufen
- Plan ändern, Verlauf oder Diagramme der Gewichte
- Zusatzgewicht oder Unterstützung bei Klimmzügen mit Körpergewicht
- Tonaufnahmen speichern, Notizen automatisch auswerten

## Akzeptanzkriterien
1. Eine Rückmeldung mit Anstrengung und zwei Gewichten ist mit höchstens
   10 Berührungen gespeichert, wenn die vorausgefüllten Gewichte stimmen.
2. Nach dem Neuladen ist sie da, auf Handy und Laptop, und lässt sich ändern.
3. Alle Zeilen der Tabelle in Abschnitt 2, die Rundung und die Ausnahmen darunter
   ergeben genau den beschriebenen Vorschlag und Grund.
4. Ein vorausgefülltes, nicht bestätigtes Gewicht wird nie gespeichert. Nie
   erscheint 0 kg oder ein erfundenes Gewicht.
5. Die App schreibt nie in `plan` und nie ohne Tippen auf «Speichern».
6. Ohne `db`, bei Fehlern und bei zu langem Warten bleibt das Training nutzbar.
   Eingaben im Formular bleiben erhalten.
7. Stilles Neuladen, neuer Tag und späte Antworten löschen kein offenes Formular.
8. Nach gemeldeten Schmerzen schlägt die App nie mehr Gewicht vor, und der Hinweis
   aus Abschnitt 3 steht da.
9. Alles geht mit Finger, Maus und Tastatur. Auswahl nie nur durch Farbe, für
   Vorlesegeräte erkennbar. Tippflächen mindestens 44 px hoch.
10. Alle Werte kommen mit `textContent` oder als `value` auf die Seite, auch die
    Notiz.
11. Bei 320 px scrollt nichts waagrecht, auch mit langen Namen und «102,5 kg».
12. Gesprochenes und Getipptes stehen zusammen in der Notiz, nichts davon geht beim
    Speichern, bei einem Fehler oder ohne `dictation` verloren. Ohne Tippen auf
    «Notiz sprechen» startet nie ein Mikrofon.
13. `npm run screenshots` zeigt leeres und ausgefülltes Formular, Fehler beim
    Speichern, gespeicherte Rückmeldung, Vorschlag mit Grund, Hinweis nach
    Schmerzen, Notiz beim Zuhören und ohne `dictation` in allen vier Grössen.
14. `npm test` deckt 3 bis 8, 10 und 12 ab, alle Tests sind grün.

## Technische Vorgaben
- Keine neuen Pakete. Rechnen, Speichern und Anzeige getrennt, zum Beispiel
  `src/rueckmeldung.js`, `src/vorschlag.js`, `src/rueckmeldungspeicher.js`.
- Das heutige Datum und die Uhr werden übergeben.
- Sieben Teile: 6-1 Daten prüfen, 6-2 Vorschlag rechnen, 6-3 Laden und
  Speichern, 6-4 Formular, 6-5 Offenes Formular schützen, 6-6 Vorschlag und Hinweis
  anzeigen, 6-7 Notiz sprechen. Bis 6-3 ändert sich an der Oberfläche nichts. Mit 6-4
  muss das stille Neuladen ein offenes Formular schon in Ruhe lassen, 6-5 bringt die
  Nachfrage und die übrigen Fälle. Mehrere Teile dürfen in einen PR.

## Vorlage
Alle Werte sind erfunden. Zum Ansehen als HTML-Datei speichern. Die Masse sind
Richtwerte, Farben, Schrift und Grössen kommen aus `docs/design.md`. Widerspricht
die Vorlage dem Text, gilt der Text. Der gewählte Knopf braucht neben der Farbe ein
zweites Zeichen, zum Beispiel einen Haken.

Formular:

```html
<!doctype html>
<meta charset=utf-8>
<style>
*{box-sizing:border-box;margin:0}body{width:390px;padding:24px 20px 28px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1A202C;background:#fff;font-variant-numeric:tabular-nums}
h2{font-size:22px;line-height:1.2}.s{font-size:13px;color:#4A5568;line-height:1.4}h3{font-size:15px;margin:22px 0 8px}
.skala{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}.skala b,.wahl b{display:grid;place-items:center;min-height:44px;border-radius:12px;background:#F6F7F9;font-weight:600;font-size:15px;text-align:center;padding:4px 6px}
.an{background:#B3121F!important;color:#fff}.enden{display:flex;justify-content:space-between;margin-top:6px}
.ueb{border-top:1px solid #E2E8F0;padding:14px 0}.oben{display:flex;justify-content:space-between;align-items:center;gap:10px}.n{font-size:15px;font-weight:600}
.kg{display:flex;align-items:center;gap:6px}.kg i{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:#F6F7F9;font:700 20px system-ui;color:#B3121F}.kg span{min-width:74px;text-align:center;font-size:19px;font-weight:700}.kg small{font-size:13px;color:#4A5568;font-weight:600;margin-left:3px}
.wahl{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}.wahl b{font-size:13px}
.feld{border:1px solid #4A5568;border-radius:12px;padding:12px;color:#4A5568;font-size:15px;min-height:66px}
.schalter{display:flex;justify-content:space-between;align-items:center;min-height:44px;margin-top:14px;font-size:15px;font-weight:600}.schalter u{width:48px;height:28px;border-radius:14px;background:#4A5568;position:relative}.schalter u:after{content:'';position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff}
.sprechen{display:flex;align-items:center;gap:8px;min-height:44px;color:#B3121F;font-weight:600;font-size:15px}.haupt{margin-top:18px;height:52px;line-height:52px;text-align:center;font-weight:700;border-radius:16px;background:#FDE4E6;color:#B3121F}.zwei{height:44px;line-height:44px;text-align:center;color:#B3121F;font-weight:600;font-size:15px}
</style>
<h2>Wie war es?</h2>
<p class=s>Kraft Oberkörper · Erfundenes Beispiel</p>
<h3>Anstrengung</h3>
<div class=skala><b>1</b><b>2</b><b>3</b><b>4</b><b>5</b><b>6</b><b class=an>7</b><b>8</b><b>9</b><b>10</b></div>
<div class="enden s"><span>sehr leicht</span><span>alles gegeben</span></div>
<h3>Gewichte</h3>
<div class=ueb><div class=oben><div class=n>Bankdrücken</div><div class=kg><i>−</i><span>50<small>kg</small></span><i>+</i></div></div>
<div class=wahl><b>unter 6</b><b>6 bis 7</b><b class=an>alle Sätze 8</b></div></div>
<div class=ueb><div class=oben><div class=n>Rudern am Kabel</div><div class=kg><i>−</i><span>40<small>kg</small></span><i>+</i></div></div>
<div class=wahl><b>unter 8</b><b>8 bis 9</b><b>alle Sätze 10</b></div></div>
<p class=s>Tippe an, wie viele Wiederholungen dein schwächster Satz hatte. Was du offen lässt, wird nicht gespeichert.</p>
<div class=schalter><span>Schmerzen oder krank</span><u></u></div>
<h3>Notiz (freiwillig)</h3>
<div class=feld>Zum Beispiel: Schultern noch müde</div>
<div class=sprechen><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B3121F" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>Notiz sprechen</div>
<div class=haupt>Feedback speichern</div>
<div class=zwei>Abbrechen</div>
```

Vorschlag eine Woche später:

```html
<!doctype html>
<meta charset=utf-8>
<style>
*{box-sizing:border-box;margin:0}body{width:390px;padding:24px 20px 28px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1A202C;background:#fff;font-variant-numeric:tabular-nums}
.s,.p{font-size:13px;color:#4A5568;line-height:1.4}.t{font-size:14px;color:#4A5568;font-weight:600}h1{font-size:22px;line-height:1.2;margin:2px 0 14px}
.box{border:2px solid #B3121F;border-radius:16px;padding:13px 12px 4px}.bt{display:flex;justify-content:space-between;align-items:baseline;color:#B3121F;font-weight:700;font-size:20px}.bt span{font-size:14px;font-weight:600}
.r{display:grid;grid-template-columns:1fr auto 76px;column-gap:10px;align-items:start;padding:12px 0;border-top:1px solid #E2E8F0}.box .r:first-of-type{margin-top:8px}.n{font-size:15px;font-weight:600}.m,.k{text-align:right;font-size:21px;font-weight:700;line-height:1.15;white-space:nowrap}.k{color:#B3121F}i{font:600 13px system-ui;color:#4A5568;margin-left:3px}.r .p{grid-column:1/-1;margin-top:2px}.k small{display:block;font-size:13px;color:#4A5568;font-weight:600;line-height:1.3}
</style>
<div class=t>Eine Woche später · Erfundenes Beispiel</div>
<h1>Kraft Oberkörper</h1>
<div class=box><div class=bt>4 Runden<span>Pause 2 min</span></div>
<div class=r><div class=n>Bankdrücken</div><div class=m>6–8<i>Wdh.</i></div><div class=k>52,5<i>kg</i><small>Vorschlag</small></div><div class=p>Letztes Mal 50 kg, alle Sätze 8. Darum 2,5 kg mehr.</div></div>
<div class=r><div class=n>Rudern am Kabel</div><div class=m>8–10<i>Wdh.</i></div><div class=k>40<i>kg</i><small>Vorschlag</small></div><div class=p>Letztes Mal 40 kg, 8 bis 9 Wiederholungen. Darum gleich viel.</div></div>
</div>
```
