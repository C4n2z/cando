# Spec 007: Auswertung nach dem Training

Kommt nach Spec 006 (Entscheid von Can am 29.12.2026).

## Ziel
Nach dem Training sieht Can in CanDo auf einen Blick, wie es lief: die wichtigsten
Zahlen, bei Läufen die Strecke auf der Karte, Puls, Herzfrequenzzonen und Pace, dazu
eine kurze Einschätzung vom Coach. Von dort kommt er zu seinem eigenen Feedback.

## Umfang

### 1. Wo sie steht
- Gibt es zu einer Einheit eine Auswertung, gilt die Einheit als «Erledigt». Eine
  gespeicherte Rückmeldung zählt vor der Auswertung, die Auswertung vor `erledigt`
  aus dem Plan. Der Text «Anstrengung 7 von 10» bleibt daneben stehen.
- Bei der Einheit stehen dann statt der Kurzfassung des Plans die wichtigsten Zahlen
  und der Knopf «Auswertung ansehen». Er klappt die Auswertung auf derselben Seite
  auf, «Auswertung schliessen» klappt sie zu. «Training ansehen» bleibt erreichbar,
  aber zurückhaltend.
- Ohne Auswertung bleibt alles wie bisher, ohne Hinweis und ohne leere Karte.
- Keine Auswertung erscheint bei «Ruhe», an kommenden Tagen, bei einer `id`, die nicht
  den Regeln aus Spec 006 entspricht, und wenn zwei Einheiten am selben Tag dieselbe `id`
  haben.
- Lassen sich die Auswertungen nicht laden, steht bei heute und vergangenen Tagen ruhig
  «Die Auswertung lässt sich gerade nicht laden.», einmal pro Tag unter der letzten
  Einheit. Eine leere Antwort nur aus dem Zwischenspeicher zählt wie in Spec 006 als
  Fehler. Das Training bleibt nutzbar.
- Während des Ladens bleibt die Kurzfassung stehen, ohne Hinweis. Kommt die Auswertung,
  wechselt die Einheit, ohne dass die Seite scrollt oder der Fokus verloren geht. Hat Can
  das Training gerade offen, wechselt sie erst nach dem Zuklappen.
- «Auswertung ansehen» ist zugeklappt die Hauptaktion der Einheit. In der offenen
  Auswertung ist es «Feedback geben» oder «Feedback ändern». Sonst bleibt der
  Feedback-Knopf zurückhaltend wie in Spec 006. Das offene Formular ersetzt den Knopf,
  nach «Abbrechen» ist er wieder da. So gibt es immer nur eine Hauptaktion.
- «Auswertung schliessen» bei offenem Formular: gleiche Regel wie beim Schliessen des
  Trainings in Spec 006, bei geänderten Eingaben wird gefragt.
- **Wort:** «Feedback» auf der Seite, wie in Spec 006.

### 2. Was sie zeigt, in dieser Reihenfolge
Jeder Teil erscheint nur, wenn seine Daten da und gültig sind. Fehlt einer, rücken die
anderen nach. Nie steht 0 oder «–» für einen fehlenden Messwert. Die App rechnet nichts
selbst aus: Fehlt zum Beispiel `paceSek` oder `puls.max`, fehlt dieser Wert.

1. **Titel und geplant:** Titel der Auswertung, darunter ruhig der Ort und «geplant
   waren 45 min». Hat das Feedback `ausweich: true`, fällt «geplant waren …» weg.
2. **Zahlen:** Dauer (min), Distanz (km, eine Nachkommastelle), Pace (/km),
   durchschnittlicher Puls («bpm Puls»). Ohne Distanz nur Dauer und Puls. Die Dauer wird
   auf ganze Minuten gerundet, ab 60 Minuten steht «1:12 h», auch bei «geplant waren».
   **Alles zur Pace gibt es nur, wenn `art` in der Auswertung «lauf» ist:** die Zahl, die
   Kurve, das Ziel und der schnellste und langsamste Kilometer.
3. **Karte** (Abschnitt 3).
4. **Puls:** Kurve über die ganze Dauer, Zielbereich grau dahinter mit «Ziel 130–152
   bpm», darunter «Höchster Puls 144 bpm».
5. **Herzfrequenzzonen:** fünf Zeilen, Zone 5 oben, mit Pulsbereich, Balken und Zeit
   («28:00 min», auch über einer Stunde: «75:00 min»). Über den Spalten steht «bpm» und «Zeit». Alle Balken sind im Hauptrot.
   Der Balken zeigt den Anteil an der Zeit in allen Zonen. Eine Zone ohne Zeit
   hat «–» und einen leeren Balken. Die Grenzen kommen aus den Daten, die App rechnet
   keine eigenen.
6. **Pace:** Kurve, oben ist schneller, Zielbereich grau dahinter mit «Ziel 6:00–6:31
   /km», darunter «Schnellster km 6:07 /km · langsamster km 6:22 /km». Nie km/h. Stehzeiten
   (`null`) bleiben ohne Punkt, die Linie geht darüber hinweg.
7. **Dein Coach:** höchstens 3 kurze Absätze, darunter ruhig die Herkunft, zum Beispiel
   «Aus deinen Garmin-Daten vom 7. Januar», mit dem Datum des Trainings. Bei anderer
   `quelle` fehlt nur diese Zeile.
8. **Feedback:** der Knopf «Feedback geben» oder «Feedback ändern» aus Spec 006. Ist die
   Auswertung offen, steht er nur hier, sonst am bisherigen Ort.

- Eine Kurve braucht mindestens 2 gültige Werte, sonst fehlt der ganze Teil.
- Beide Kurven werden leicht geglättet: Mittel der gültigen Werte in einem Fenster von 5,
  `null` bleibt `null`. Sie bekommen für
  Vorlesegeräte einen Satz mit Durchschnitt und Höchst- oder Bestwert.
- Die Skala wird nach dem Glätten bestimmt. Sie umfasst immer den Zielbereich und
  mindestens 90 % der Werte.
  Einzelne Ausreisser laufen am Rand entlang.
- Vor dem Glätten fallen Messfehler aus der Linie: Spitzen bis 10 s, die mehr als 25 bpm oder
  90 s/km danebenliegen. Das ändert nur die Linie, nie eine Zahl.

### 3. Karte
- Die Strecke ist eine rote Linie mit weissem Rand, ein Kreis markiert den Start. Liegt
  das Ende weniger als 200 m vom Start, steht darunter «Start und Ziel», sonst «Start».
- Dahinter liegt ein **gespeichertes** Kartenbild, abgeschwächt. Die App lädt nie Karten
  von fremden Servern und schickt die Strecke nirgends hin.
- Welche Bilder es gibt, steht in `karten` im Datenspeicher. Genommen wird das kleinste
  Gebiet, in dem die ganze Strecke liegt. Bei gleich grossen gilt das erste nach
  Kennung. Der Ausschnitt hat das feste Verhältnis 350 zu 260 und auf jeder Seite
  mindestens 10 % Rand um die Strecke. Er ist nie stärker vergrössert als 2-fach
  (2 CSS-Pixel pro Bildpunkt). Was über das Bild hinausgeht, ist ruhige Fläche.
- Die Bilder liegen als eigene Dateien unter `kartenbilder/` im Artefakt. Claude legt sie
  dort ab, nicht der Build. `dist/index.html` bleibt die einzige gebaute Datei.
- Unter dem Kartenbild steht immer die Quelle aus den Daten, zum Beispiel «© swisstopo». Ohne
  Bild steht keine Quelle.
- Passt kein Bild oder lädt es nicht, steht die Linie allein auf ruhiger Fläche.
- Verschieben und Zoomen gibt es nicht.
- Umrechnung: Ort nach Web Mercator (EPSG:3857), eigene reine Funktion. Bei der Linie
  ohne Bild gilt dieselbe Umrechnung.
- **Datenschutz:** Echte Kartenbilder, Orte und Strecken kommen nie ins Repo. Lokal
  gibt es ein selbst gezeichnetes, erfundenes Bild und eine erfundene Strecke mitten
  im Atlantik. Das Bild liegt bei den Testdaten und kommt nur lokal, in Tests und auf
  Screenshots auf die Seite, nie ins Artefakt.

### 4. Laden
- Der Teil aus dieser Spec liest nur. In `auswertung` schreibt erst Spec 008, in `karten` die
  App nie. Wie die Auswertung
  dort hinkommt, ist nicht Teil dieser Spec.
- Gelesen werden die Auswertungen der gezeigten Woche, einmal beim Start, beim
  Zurückkehren zusammen mit dem stillen Neuladen des Plans und mit dem Plan einer neuen
  Woche. `karten` erst, wenn eine
  Auswertung mit Strecke aufgeht.
- Kommt eine Auswertung neu dazu, während ein Formular mit Feedback offen ist, gelten
  die Regeln aus Spec 006: Das Formular bleibt, der Bereich wird erst danach neu gebaut.
- Im Artefakt nie Testdaten. Werte und Orte nie in die Konsole.

## Aufbau der Daten
```
auswertung/<datum>_<id der Einheit>:
{ schema: 1, datum, einheitId, titel, ort?,
  art?: "lauf" | "kraft" | "kurs" | "geraet" | "anderes",     was wirklich gemacht wurde
  quelle: "garmin", erstellt: ISO-Zeitpunkt,
  dauerSek, distanzM?, paceSek?, puls?: { schnitt, max? },
  ziel?: { puls?: { von, bis }, pace?: { vonSek, bisSek } },
  zonen?: [ { zone: 1 bis 5, von, bis?, sek } ],
  km?: { schnellsterSek, langsamsterSek },
  verlauf?: { abstandSek, puls?: [ Zahl | null ], pace?: [ s/km | null ] },
  strecke?: { breite: [ Zahl ], laenge: [ Zahl ] },
  coach?: [ Absatz ] }

karten/<kennung>:
{ schema: 1, bild: "kartenbilder/<name>.jpg", breitePx, hoehePx, quelle: "© swisstopo",
  gebiet: { west, sued, ost, nord } }     in Metern, EPSG:3857
```
- Grenzen: Dauer 1 bis 86 400 s, Distanz bis 300 000 m, Puls 30 bis 230, Pace 120 bis
  1200 s/km, höchstens 1500 Werte pro Kurve und Punkte pro Strecke, Breite −85 bis 85,
  Länge −180 bis 180. Coach: höchstens 3 Absätze zu 400 Zeichen.
- Ungültige einzelne Werte in Kurven zählen als `null`. Bei der Strecke fällt ein Punkt
  weg, wenn eine seiner zwei Zahlen ungültig ist. Unter 2 Punkten gibt es keine Karte,
  bei ungleich langen Listen auch nicht.
- Karten: `breitePx` und `hoehePx` ganze Zahlen von 100 bis 8000, `west` kleiner als `ost`,
  `sued` kleiner als `nord`. Sonst gibt es dieses Bild nicht.
- Zonen nur, wenn alle fünf da und gültig sind: `von` und `bis` 30 bis 230, `bis`
  mindestens `von`, aufsteigend ohne Überschneidung, `sek` 0 bis 86 400. Sind alle `sek`
  0, fehlt der Teil. `bis` fehlt nur bei Zone 5. Gezeigt wird
  «132–166», auch wenn die nächste Zone bei 167 beginnt.
- Ohne gültiges `datum`, `einheitId` oder `dauerSek` gibt es keine Auswertung, auch nicht,
  wenn `datum` und `einheitId` nicht genau zum Schlüssel passen. Höheres
  `schema` wird ignoriert. Unbekannte Felder werden ignoriert.
- `bild` gilt nur in der Form `kartenbilder/` + a-z, 0-9 und «-» + `.jpg` oder `.png`. Alles
  andere, auch jede Adresse mit `https:`, wird nicht geladen.

## Nicht im Umfang
- Trainings bei Garmin oder athletedata abholen, der Einheit zuordnen, Coach-Text
  schreiben (eigene Spec)
- Trainings, die nicht im Plan stehen
- Eigene Zonen berechnen, Trittfrequenz, Leistung, Höhenprofil, Wetter
- Verlauf über mehrere Wochen, Vergleich mit früheren Läufen
- Verschieben und Zoomen der Karte

## Akzeptanzkriterien
1. Zu einer Einheit mit Auswertung erscheinen Zahlen und «Auswertung ansehen», ohne
   Auswertung bleibt alles wie in Spec 006.
2. Fehlt oder stimmt ein Teil nicht, fehlt nur dieser Teil. Nie steht 0 für fehlend.
3. 374 s/km ergibt «6:14», 3005 s ergibt «50 min», 3590 s ergibt
   «1:00 h», 8026 m ergibt «8,0 km».
4. Eine schnellere Pace steht in der Kurve höher. Stehzeiten ergeben keinen Zacken.
5. Ein bekannter Ort landet auf dem Kartenbild auf 1 Bildpunkt genau. Test mit den
   Ecken und der Mitte eines erfundenen Gebiets.
6. Liegt nur ein Punkt ausserhalb aller Gebiete, erscheint die Linie ohne Bild. Es gibt
   nie eine Anfrage an einen fremden Server.
7. Die App schreibt nie in `plan` oder `karten`, in `auswertung` nur nach Spec 008.
8. Alle Werte kommen mit `textContent` auf die Seite, auch der Text vom Coach.
9. Bei 320 px scrollt nichts waagrecht, Zahl und Einheit brechen nicht auseinander.
10. Alles geht mit Finger, Maus und Tastatur. Karte und Kurven sind für Vorlesegeräte
    beschrieben, Zonen nicht nur durch Farbe unterscheidbar.
11. `npm run screenshots` zeigt Lauf mit Karte, Lauf ohne passendes Kartenbild, Kraft
    ohne Distanz und eine zugeklappte Einheit mit Auswertung in allen vier Grössen.
12. `npm test` deckt 1 bis 8 ab, alle Tests sind grün.

## Technische Vorgaben
- Keine neuen Pakete. Prüfen, Rechnen und Anzeige getrennt, zum Beispiel
  `src/auswertung.js`, `src/kurve.js`, `src/kartenbild.js`, `src/auswertungspeicher.js`.
- Kurven und Karte als SVG, Zahlen darin nur aus geprüften Werten.
- Die Dauer der Auswertung bekommt eine eigene Funktion, `zeitText` bleibt für Übungen.
- Fünf Teile in zwei PRs. Erster PR: 7-1 Daten prüfen und rechnen, 7-2 Laden, 7-3 Anzeige
  mit Zahlen, Zonen und Coach. Zweiter PR: 7-4 Kurven, 7-5 Karte.

## Vorlage
Alle Werte, der Ort und die Karte sind erfunden. Zum Ansehen als HTML-Datei speichern.
Die Masse sind Richtwerte, Farben, Schrift und Grössen kommen aus `docs/design.md`.
Widerspricht die Vorlage dem Text, gilt der Text.

```html
<!doctype html><meta charset=utf-8><style>
*{box-sizing:border-box;margin:0}body{width:390px;padding:24px 20px 26px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1A202C;background:#fff;font-variant-numeric:tabular-nums}
.t{font-size:14px;color:#4A5568;font-weight:600}h1{font-size:22px;margin:2px 0 2px}.s{font-size:13px;color:#4A5568;line-height:1.45}.ok{float:right;font-size:13px;font-weight:600;background:#EDF2F7;border-radius:12px;padding:4px 10px}
.z{display:grid;grid-template-columns:repeat(4,1fr);margin:18px 0 16px}.z b{display:block;font-size:21px}.z i{font:600 13px system-ui;color:#4A5568}
.karte{background:#F6F7F9;border-radius:16px;display:block}h3{font-size:15px;margin:18px 0 6px;display:flex;justify-content:space-between;align-items:baseline}h3 span{font-weight:600;color:#4A5568;font-size:13px}
.coach{background:#F6F7F9;border-radius:16px;padding:16px;margin-top:20px}.coach h3{margin:0 0 6px;color:#B3121F}.coach p{font-size:15px;line-height:1.5;margin-bottom:8px}
.haupt{margin-top:18px;height:52px;line-height:52px;text-align:center;font-weight:700;border-radius:16px;background:#FDE4E6;color:#B3121F}svg{display:block}
</style><span class=ok>✓ Erledigt</span><div class=t>Heute</div><h1>Lockerer Lauf</h1><div class=s>Musterstadt · Erfundenes Beispiel · geplant waren 40 min</div>
<div class=z><div><b>42</b><i>min</i></div><div><b>7,0</b><i>km</i></div><div><b>6:00</b><i>/km</i></div><div><b>138</b><i>bpm Puls</i></div></div>
<svg class=karte width=350 height=260 viewBox="0 0 350 260"><path d="M150 0C170 80 220 130 350 190V0Z" fill=#D8ECF7 /><path d="M0 60L160 200M40 260L120 0M0 180L350 240" stroke=#fff stroke-width=6 fill=none /><g fill=none stroke-linejoin=round stroke-linecap=round><path id=w d="M210 215L190 185L160 150L150 110L130 60L145 40L160 90L175 130L205 170L225 195L212 214" stroke=#fff stroke-width=8 /><path d="M210 215L190 185L160 150L150 110L130 60L145 40L160 90L175 130L205 170L225 195L212 214" stroke=#B3121F stroke-width=4.5 /></g><circle cx=210 cy=215 r=7 fill=#fff stroke=#1A202C stroke-width=3 /></svg><div class=s style="display:flex;justify-content:space-between;margin-top:6px"><span>○ Start und Ziel</span><span>© Kartenquelle</span></div>
<h3>Puls <span>Ziel 125–145 bpm</span></h3><svg width=350 height=70 viewBox="0 0 350 70"><rect width=350 y=9.3 height=25.7 fill=#EDF2F7 /><polyline points="0,62 9,50 18,38 26,35 35,35 44,34 52,32 61,31 70,30 79,29 88,29 96,30 105,32 114,33 122,34 131,35 140,35 149,34 158,32 166,31 175,30 184,29 192,29 201,30 210,31 219,33 228,34 236,35 245,35 254,34 262,33 271,31 280,30 289,29 298,29 306,30 315,31 324,33 332,34 341,35 350,35" fill=none stroke=#B3121F stroke-width=2.5 stroke-linejoin=round /></svg>
<div class=s>Höchster Puls 149 bpm</div>
<h3>Herzfrequenzzonen (bpm) <span>Zeit</span></h3><div style="display:grid;grid-template-columns:56px 66px 1fr 80px;align-items:center;height:28px;font-size:14px"><b>Zone 5</b><span style="color:#4A5568;font-size:13px">ab 181</span><span style="height:12px;border-radius:6px;background:#EDF2F7;overflow:hidden"><span style="display:block;height:12px;border-radius:6px;width:0%;background:none"></span></span><b style="text-align:right;color:#4A5568;font-weight:400">–</b></div><div style="display:grid;grid-template-columns:56px 66px 1fr 80px;align-items:center;height:28px;font-size:14px"><b>Zone 4</b><span style="color:#4A5568;font-size:13px">166–180</span><span style="height:12px;border-radius:6px;background:#EDF2F7;overflow:hidden"><span style="display:block;height:12px;border-radius:6px;width:0%;background:none"></span></span><b style="text-align:right;color:#4A5568;font-weight:400">–</b></div><div style="display:grid;grid-template-columns:56px 66px 1fr 80px;align-items:center;height:28px;font-size:14px"><b>Zone 3</b><span style="color:#4A5568;font-size:13px">151–165</span><span style="height:12px;border-radius:6px;background:#EDF2F7;overflow:hidden"><span style="display:block;height:12px;border-radius:6px;width:0%;background:none"></span></span><b style="text-align:right;color:#4A5568;font-weight:400">–</b></div><div style="display:grid;grid-template-columns:56px 66px 1fr 80px;align-items:center;height:28px;font-size:14px"><b>Zone 2</b><span style="color:#4A5568;font-size:13px">136–150</span><span style="height:12px;border-radius:6px;background:#EDF2F7;overflow:hidden"><span style="display:block;height:12px;border-radius:6px;width:67%;background:#B3121F"></span></span><b style="text-align:right">28:00 min</b></div><div style="display:grid;grid-template-columns:56px 66px 1fr 80px;align-items:center;height:28px;font-size:14px"><b>Zone 1</b><span style="color:#4A5568;font-size:13px">110–135</span><span style="height:12px;border-radius:6px;background:#EDF2F7;overflow:hidden"><span style="display:block;height:12px;border-radius:6px;width:33%;background:#B3121F"></span></span><b style="text-align:right">14:00 min</b></div>
<h3>Pace <span>Ziel 5:50–6:20 /km</span></h3><svg width=350 height=70 viewBox="0 0 350 70"><rect width=350 y=17.5 height=18.1 fill=#EDF2F7 /><polyline points="0,30 9,34 18,37 26,37 35,36 44,35 52,34 61,34 70,36 79,36 88,35 96,32 105,28 114,24 122,22 131,22 140,24 149,25 158,26 166,26 175,25 184,25 192,27 201,30 210,34 219,37 228,39 236,38 245,36 254,34 262,33 271,33 280,34 289,33 298,32 306,28 315,24 324,21 332,20 341,22 350,24" fill=none stroke=#1A202C stroke-width=2.5 stroke-linejoin=round /></svg><div class=s>Schnellster km 5:52 · langsamster km 6:09</div>
<div class=coach><h3>Dein Coach</h3><p>Ruhig und gleichmässig gelaufen. Genau so soll ein lockerer Lauf sein.</p><p>Der letzte Kilometer war etwas schneller. Nimm ihn nächstes Mal wie die anderen.</p><div class=s>Aus deinen Garmin-Daten vom 7. Januar</div></div>
<div class=haupt>Feedback geben</div>
```
