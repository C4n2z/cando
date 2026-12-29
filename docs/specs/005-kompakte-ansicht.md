# Spec 005: Kompakte Trainingsansicht mit Körperbild

Kommt direkt nach Spec 004 (Entscheid von Can am 28.12.2026).
Wo diese Spec die Anzeige der Schritte anders regelt als Spec 004 Abschnitt 3,
gilt diese Spec. Die Rechenregeln und der Aufbau der Daten aus Spec 004 bleiben.

## Ziel
Can sieht das ganze Training fast auf einem Bildschirm: links die Übung, rechts
gross Menge und Gewicht, die Runden in einem Rahmen, km/h fürs Laufband sofort
im Blick. Ein Körperbild zeigt, was das Training belastet.

## Umfang

### 1. Zeilen statt Blöcke
- Jeder Schritt ist eine Zeile. Links der Name, rechts in einer Spalte die Menge
  («800 m», «15 Wdh.», «10 min»), daneben in Rot das Gewicht («9 kg»). Alle
  Mengen und alle Gewichte stehen untereinander.
- Unter dem Namen steht ruhig der Rest, in der Reihenfolge von Spec 004: Stufe,
  Puls, Anstrengung, Reserve, Pause, Hinweis.
- **Wiederholungen** stehen überall gleich: Zahl gross, «Wdh.» klein wie «kg».
  Vorlesetext «15 Wiederholungen». Spanne: «8–10 Wdh.».
- Hat ein Schritt ohne `teile` Runden, stehen sie in der Menge: «3 × 9 min»,
  «4 × 15 Wdh.», «3 × 8–10 Wdh.». Vorlesetext «4 Runden mit 15 Wiederholungen».
- Hat ein Schritt mehrere Mengen, steht die erste in der Spalte, die weiteren
  ruhig unter dem Namen («je 400 m»).
- Die Spalten bleiben ab 320 px, auch im Rahmen. Nur eine Menge, die nicht passt,
  rutscht unter den Namen.
- **Tempo:** km/h gross und rot unter dem Namen, darunter ruhig Pace und
  Steigung: «12,4–12,6 km/h», dann «4:45–4:50/km · 1 % Steigung». Ist die Pace
  geschätzt, steht «ca.» vor beiden.
- Bei zwei Gewichten «32 kg», darunter ruhig «pro Hand». Ab drei «32 kg»,
  darunter ruhig «3 Stück».
- Unbekanntes Gewicht: in der Gewichtsspalte «?» mit Vorlesetext «Gewicht noch
  nicht bekannt». Einmal pro Einheit steht sichtbar darunter: «? heisst: Gewicht
  noch nicht bekannt. Beginne leicht und steigere, bis noch 2 saubere
  Wiederholungen möglich wären. Dieses Gewicht ist dein Startwert.»

### 2. Rahmen um Runden
- Ein Schritt mit `teile` steht in einem roten Rahmen. Kopfzeile: links gross
  «6 Runden», rechts die Pause, darunter ruhig der Name des Schritts. Besteht
  der Name nur aus derselben Rundenzahl, fällt er weg.
- Ohne gültige `runden` steht der Name gross in der Kopfzeile.
- Darunter die Teile als Zeilen wie in Abschnitt 1. Die Pause eines Teils steht
  ruhig unter seinem Namen.
- Puls, Anstrengung, Reserve und Hinweis des Schritts stehen ruhig unten im
  Rahmen.
- Teile, die nur in bestimmten Runden vorkommen, kennt das Datenformat nicht.
  «Runde 1, 3» kommt aus dem `hinweis` des Teils.

### 3. Körperbild
- Neues, freiwilliges Feld an Einheit und Ausweichtraining:
  `belastung?: { [bereich]: 1 | 2 }`, 1 heisst «etwas», 2 heisst «viel».
- Bereiche, in dieser Reihenfolge auch in Worten: brust (Brust), bauch (Bauch),
  schultern (Schultern), bizeps (Bizeps), trizeps (Trizeps), unterarme
  (Unterarme), ruecken (Rücken), unterruecken (unterer Rücken), gesaess (Gesäss),
  oberschenkel (Oberschenkel), beinrueckseite (Beinrückseite), waden (Waden).
- **Ort:** erst nach «Training ansehen», ganz oben vor den Schritten. Links die
  Worte, rechts zwei einfache Figuren, vorne und hinten. Zugeklappt bleibt die
  Startseite, wie sie ist.
- **Figur vorne:** Brust, Bauch, Schultern, Bizeps, Unterarme, Oberschenkel.
  **Figur hinten:** Schultern, Trizeps, Unterarme, Rücken, unterer Rücken,
  Gesäss, Beinrückseite, Waden. Der untere Rücken ist in der Vorlage das
  Rechteck zwischen Rücken und Gesäss. Kopf, Hals, Hände, Hüfte vorne, Knie,
  Schienbeine und Füsse bleiben immer grau.
- **Farben, ohne neue Farbe in `docs/design.md`:** «viel» ist Hauptrot, «etwas»
  ist Hauptrot zu 60 % mit Weiss gemischt
  (`color-mix(in srgb, <Hauptrot> 60%, white)`, ergibt `#D17179`, 3.3:1 auf
  Weiss), alles andere die Farbe für Linien `#E2E8F0`. Als CSS-Variablen an der
  bestehenden Stelle.
- **Nie nur Farbe:** In Worten steht «Viel: Gesäss, Oberschenkel» und
  «Etwas: Schultern, Rücken». Die Figuren sind für Vorlesegeräte versteckt
  (`aria-hidden="true"`, kein `role="img"`).
- Direkt unter den Worten steht immer ruhig: «Grobe Einschätzung, keine Messung.»
  So hängt der Satz nicht davon ab, ob es «Warum?» gibt.
- Fehlt `belastung` oder ist nichts davon gültig: keine Figuren, keine Worte,
  kein Satz. Unbekannte Bereiche und andere Werte fallen einzeln weg.
- «Kurs fällt aus?» zeigt die Belastung des Ausweichtrainings. Hat es keine,
  fehlt das Körperbild. Die Belastung des Kurses wird nie übernommen.
- Hat ein Tag mehrere Einheiten, hat jede ihr eigenes Körperbild.
- Unter 360 px Breite stehen die Figuren unter den Worten statt daneben.

### 4. Was bleibt
- «Training ansehen», «Warum?», «Kurs fällt aus?» und das Laden aus Spec 004.
- `schema` bleibt 1, weil `belastung` freiwillig ist.

## Nicht im Umfang
- Belastung berechnen, Verlauf der Belastung über die Woche
- Bilder oder Symbole für einzelne Übungen
- Änderungen am Plan

## Akzeptanzkriterien
1. Eine Runde mit fünf Teilen, Ein- und Auslaufen und Körperbild ist bei
   390 px Breite höchstens 900 px hoch, aufgeklappt gemessen vom Körperbild bis
   zur letzten Zeile der Schritte.
2. Mengen und Gewichte stehen in allen Zeilen untereinander.
3. km/h und Pace stimmen mit Spec 004 überein (285 bis 290 s/km ergibt
   «12,4–12,6 km/h» und «4:45–4:50/km»).
4. Bei 320 px scrollt nichts waagrecht, Zahl und Einheit bleiben zusammen, auch
   bei langen Namen und «pro Hand».
5. Unbekanntes Gewicht zeigt nie 0 und nie eine erfundene Zahl.
6. Ungültige Belastung bricht nichts, ohne Belastung fehlt das Körperbild ganz.
7. Die Belastung steht immer auch in Worten.
8. Kontraste nach `docs/design.md`, Text auf Weiss mindestens 4.5:1.
9. Alle Werte kommen mit `textContent` auf die Seite, auch in den Figuren.
10. `npm run screenshots` zeigt Lauf, Kraft mit unbekanntem Gewicht, Runde mit
    Körperbild, zwei Einheiten an einem Tag und Einheit ohne Belastung in allen
    vier Grössen.
11. `npm test` deckt 3 und 5 bis 7 und 9 ab, alle Tests sind grün.

## Vorlage
Von Can am 28.12.2026 freigegeben, am 29.12.2026 an die Entscheide oben
angepasst. Alle Werte sind erfunden. Zum Ansehen als HTML-Datei speichern.
Die Masse sind Richtwerte: Schrift und Grössen kommen aus `docs/design.md`, nur
Menge, Gewicht und km/h sind grösser, damit man sie aus Armlänge lesen kann.
Rot für Gewicht und km/h ist gewollt (Entscheid von Can). Widerspricht die
Vorlage dem Text, gilt der Text.

```html
<!doctype html>
<meta charset=utf-8>
<style>*{box-sizing:border-box;margin:0}body{width:390px;padding:24px 20px 28px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1A202C;background:#fff;font-variant-numeric:tabular-nums}
.t{font-size:14px;color:#4A5568;font-weight:600}.auf{margin:14px 0 16px;height:52px;line-height:52px;text-align:center;font-weight:700;border-radius:16px;background:#FDE4E6;color:#B3121F}h1{font-size:22px;line-height:1.2;margin:2px 0 6px}.kopf{display:flex;justify-content:space-between;gap:8px}.s{font-size:14px;color:#4A5568;line-height:1.5}
.fi{display:flex;gap:2px;flex:none}.leg{display:grid;gap:4px;line-height:1.35;font-size:13px;color:#4A5568;margin-top:10px}.leg b{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:5px;vertical-align:-1px}
.z{display:flex;justify-content:space-between;align-items:baseline;padding:15px 0}.z b{font-size:19px}.z .n{font-size:15px;font-weight:600}.p{font-size:13.5px;color:#4A5568;font-weight:400;margin-top:2px}
.box{border:2px solid #B3121F;border-radius:16px;padding:13px 14px 4px;margin:2px -6px}.bt{display:flex;justify-content:space-between;align-items:baseline;color:#B3121F;font-weight:700;font-size:20px}.bt span{font-size:14px;font-weight:600}
.r{display:grid;grid-template-columns:1fr auto 58px;align-items:start;padding:12px 0;border-top:1px solid #E2E8F0}.box .r:nth-child(3){margin-top:10px}.r .n{font-size:15px;font-weight:600}.m,.k{text-align:right;font-size:21px;font-weight:700;line-height:1.15;white-space:nowrap}.k{color:#B3121F}.k i,.m i{font:600 13px system-ui;color:#4A5568;margin-left:3px}
.tempo{font-size:18px;font-weight:700;color:#B3121F;margin-top:3px;white-space:nowrap}.tempo+.p{margin-top:1px}</style>
<div class=t>Mittwoch · Erfundenes Beispiel</div>
<h1>Stationen im Wechsel</h1>
<div class=s>ca. 60 min (geschätzt)</div>
<div class=auf>Training schliessen</div>
<div class=kopf>
<div>
<div class=leg>
<span>
<b style="background:#B3121F">
</b>Viel: Gesäss, Oberschenkel</span>
<span>
<b style="background:#D17179">
</b>Etwas: Brust, Schultern, Rücken, Beinrückseite, Waden</span>
<span>Grobe Einschätzung, keine Messung.</span>
</div>
</div>
<div class=fi>
<svg viewBox="8 0 84 214" width="62" height="158" aria-hidden="true">
<ellipse cx="50" cy="13" rx="8.5" ry="11" fill="#E2E8F0"/>
<rect x="45" y="22" width="10" height="10" rx="4" fill="#E2E8F0"/>
<path d="M49 34 L36 36 Q31 46 37 54 Q44 57 49 53Z M51 34 L64 36 Q69 46 63 54 Q56 57 51 53Z" fill="#D17179"/>
<path d="M39 57 Q50 62 61 57 L59 90 Q50 96 41 90Z" fill="#E2E8F0"/>
<ellipse cx="71" cy="40" rx="6.5" ry="7.5" fill="#D17179" transform="rotate(-15 71 40)"/>
<ellipse cx="29" cy="40" rx="6.5" ry="7.5" fill="#D17179" transform="rotate(15 29 40)"/>
<ellipse cx="75" cy="58" rx="4.8" ry="12" fill="#E2E8F0" transform="rotate(-9 75 58)"/>
<ellipse cx="25" cy="58" rx="4.8" ry="12" fill="#E2E8F0" transform="rotate(9 25 58)"/>
<ellipse cx="79.5" cy="82" rx="3.9" ry="13" fill="#E2E8F0" transform="rotate(-9 79.5 82)"/>
<ellipse cx="20.5" cy="82" rx="3.9" ry="13" fill="#E2E8F0" transform="rotate(9 20.5 82)"/>
<ellipse cx="82.5" cy="99" rx="3.2" ry="5" fill="#E2E8F0" transform="rotate(-9 82.5 99)"/>
<ellipse cx="17.5" cy="99" rx="3.2" ry="5" fill="#E2E8F0" transform="rotate(9 17.5 99)"/>
<path d="M39 92 Q50 98 61 92 L63 102 L50 108 L37 102Z" fill="#E2E8F0"/>
<ellipse cx="60.5" cy="125" rx="8" ry="22" fill="#B3121F" transform="rotate(-3 60.5 125)"/>
<ellipse cx="39.5" cy="125" rx="8" ry="22" fill="#B3121F" transform="rotate(3 39.5 125)"/>
<ellipse cx="61" cy="168" rx="5" ry="17" fill="#E2E8F0" transform="rotate(0 61 168)"/>
<ellipse cx="39" cy="168" rx="5" ry="17" fill="#E2E8F0" transform="rotate(0 39 168)"/>
<ellipse cx="61.5" cy="151" rx="4.5" ry="4.5" fill="#E2E8F0" transform="rotate(0 61.5 151)"/>
<ellipse cx="38.5" cy="151" rx="4.5" ry="4.5" fill="#E2E8F0" transform="rotate(0 38.5 151)"/>
<ellipse cx="62.5" cy="192" rx="5.5" ry="4.5" fill="#E2E8F0" transform="rotate(0 62.5 192)"/>
<ellipse cx="37.5" cy="192" rx="5.5" ry="4.5" fill="#E2E8F0" transform="rotate(0 37.5 192)"/>
</svg>
<svg viewBox="8 0 84 214" width="62" height="158" aria-hidden="true">
<ellipse cx="50" cy="13" rx="8.5" ry="11" fill="#E2E8F0"/>
<rect x="45" y="22" width="10" height="10" rx="4" fill="#E2E8F0"/>
<path d="M50 29 L66 36 Q71 50 63 66 L56 78 L44 78 L37 66 Q29 50 34 36Z" fill="#D17179"/>
<rect x="41" y="75" width="18" height="17" rx="6" fill="#E2E8F0"/>
<ellipse cx="71" cy="40" rx="6.5" ry="7.5" fill="#D17179" transform="rotate(-15 71 40)"/>
<ellipse cx="29" cy="40" rx="6.5" ry="7.5" fill="#D17179" transform="rotate(15 29 40)"/>
<ellipse cx="75" cy="58" rx="4.8" ry="12" fill="#E2E8F0" transform="rotate(-9 75 58)"/>
<ellipse cx="25" cy="58" rx="4.8" ry="12" fill="#E2E8F0" transform="rotate(9 25 58)"/>
<ellipse cx="79.5" cy="82" rx="3.9" ry="13" fill="#E2E8F0" transform="rotate(-9 79.5 82)"/>
<ellipse cx="20.5" cy="82" rx="3.9" ry="13" fill="#E2E8F0" transform="rotate(9 20.5 82)"/>
<ellipse cx="82.5" cy="99" rx="3.2" ry="5" fill="#E2E8F0" transform="rotate(-9 82.5 99)"/>
<ellipse cx="17.5" cy="99" rx="3.2" ry="5" fill="#E2E8F0" transform="rotate(9 17.5 99)"/>
<ellipse cx="58.7" cy="99" rx="8.7" ry="9.5" fill="#B3121F" transform="rotate(0 58.7 99)"/>
<ellipse cx="41.3" cy="99" rx="8.7" ry="9.5" fill="#B3121F" transform="rotate(0 41.3 99)"/>
<ellipse cx="60" cy="128" rx="7.6" ry="19" fill="#D17179" transform="rotate(-3 60 128)"/>
<ellipse cx="40" cy="128" rx="7.6" ry="19" fill="#D17179" transform="rotate(3 40 128)"/>
<ellipse cx="61" cy="168" rx="5.8" ry="17" fill="#D17179" transform="rotate(0 61 168)"/>
<ellipse cx="39" cy="168" rx="5.8" ry="17" fill="#D17179" transform="rotate(0 39 168)"/>
<ellipse cx="61.5" cy="151" rx="4.5" ry="4.5" fill="#E2E8F0" transform="rotate(0 61.5 151)"/>
<ellipse cx="38.5" cy="151" rx="4.5" ry="4.5" fill="#E2E8F0" transform="rotate(0 38.5 151)"/>
<ellipse cx="62.5" cy="192" rx="5.5" ry="4.5" fill="#E2E8F0" transform="rotate(0 62.5 192)"/>
<ellipse cx="37.5" cy="192" rx="5.5" ry="4.5" fill="#E2E8F0" transform="rotate(0 37.5 192)"/>
</svg>
</div>
</div>
<div class=z>
<div>
<div class=n>Einlaufen</div>
<div class=p>Puls 130–145 bpm</div>
</div>
<b>10 min</b>
</div>
<div class=box>
<div class=bt>4 Runden<span>Pause 2 min</span>
</div>
<div class=p>Stationen im Wechsel</div>
<div class="r">
<div class="n">Laufband<div class=tempo>ca. 11,4–12,0 km/h</div>
<div class=p>ca. 5:00–5:15/km · 1 % Steigung</div>
</div>
<div class="m">1 km</div>
<div class="k">
</div>
</div>
<div class="r">
<div class="n">Wall Balls<div class=p>Pro</div>
</div>
<div class="m">20<i>Wdh.</i></div>
<div class="k">9<i>kg</i>
</div>
</div>
<div class="r">
<div class="n">Sandbag Lunges<div class=p>Pro</div>
</div>
<div class="m">20 m</div>
<div class="k">30<i>kg</i>
</div>
</div>
<div class="r">
<div class="n">Rudern<div class=p>Runde 1, 3</div>
</div>
<div class="m">300 m</div>
<div class="k">
</div>
</div>
<div class="r">
<div class="n">Burpee Broad Jumps<div class=p>Runde 2, 4</div>
</div>
<div class="m">10 m</div>
<div class="k">
</div>
</div>
</div>
<div class=z>
<div>
<div class=n>Auslaufen</div>
<div class=p>Puls 130–140 bpm</div>
</div>
<b>10 min</b>
</div>
```
