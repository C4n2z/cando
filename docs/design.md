# Design-Leitsätze

Leitplanken, keine Schienen. Gilt für Plan, Mockup und Umsetzung.
Die allgemeinen Leitsätze sind aus Fränkli übernommen, mit gleichen Nummern.

- 🔒 **Muss**: gilt immer. Ein Verstoss ist 🔴.
- 🧭 **Soll**: gibt die Richtung vor. Abweichen ist erlaubt, wenn es im Plan
  oder PR in einem Satz begründet wird. Ohne Begründung ist es 🟡.

Die Nummern der Leitsätze bleiben fest. Neue Leitsätze bekommen die nächste
freie Nummer.

Die Leitsätze beschreiben, **wie** etwas aussieht und sich bedient.
**Was** auf einer Seite steht, entscheidet die Spec.

Vorbilder in den Prinzipien (nicht im Aussehen): einfache Banking-Apps wie
Trade Republic. Gegenbeispiel: überladene Oberflächen mit vielen
gleichwertigen Tabs. Keine Marken, Logos oder Bildschirme nachbauen.

## Allgemein (für alle Apps)

### 🔒 Muss

1. **Erkennbare Hauptaktion.** Jede Seite hat eine Hauptaktion, die sofort ins Auge fällt.
2. **Kurze Handy-Leiste.** Die Hauptnavigation auf dem Handy hat höchstens 5 Einträge.
3. **Bedienbar für alle.** Genug Kontrast, jedes Eingabefeld beschriftet, alles auch mit der Tastatur bedienbar.
4. **Handy und Laptop.** Jede Seite funktioniert auf beiden.
12. **Arten auf einen Blick unterscheidbar.** Verschiedene Arten von Dingen
    (zum Beispiel Trainingsarten wie «Lauf», «Kraft», «Kurs»,
    oder Zustände wie «erholt», «müde»)
    unterscheiden sich durch **Farbe + Symbol + Wort**. Nie durch Farbe allein.

### 🧭 Soll

5. **Nebensachen treten zurück.** Weitere Aktionen sind zurückhaltender gestaltet, Details erscheinen erst bei Bedarf.
6. **Übersichtliche Navigation.** Die wichtigsten Bereiche sind direkt erreichbar, alles Weitere ist geordnet dahinter.
7. **Sofort verständlich.** Alltagssprache statt Fachbegriffe. Man findet sich ohne Erklärung zurecht.
8. **Ruhig und modern.** Viel Weissraum, abgerundete Ecken, wenige Farben, gut lesbare Zahlen.
9. **Handy zuerst gedacht.** Mit dem Daumen bedienbar. Auf dem Laptop breiter, aber nicht voller.
10. **Ruhige Hinweise.** Warnungen und Fehler sind klar erkennbar, aber ohne Alarmstimmung.
13. **Klare Bereiche.** Eine Seite ist in wenige, sichtbar getrennte Bereiche
    gegliedert, zum Beispiel oben der Überblick, dann die Aktionen, dann der
    Verlauf. Was zusammengehört, steht nah beieinander; was nicht
    zusammengehört, ist durch Abstand oder eine eigene Karte getrennt.
14. **Knöpfe, die Sinn ergeben.** Pro Bereich höchstens eine Hauptaktion.
    Eine Aktion steht bei dem Bereich, den sie betrifft. Die Beschriftung sagt,
    was passiert (Verb + Ding, zum Beispiel «Änderung übernehmen»).
15. **Fünf-Sekunden-Test.** Wer die Seite zum ersten Mal sieht, versteht in
    fünf Sekunden, was sie zeigt und was man hier tun kann.

## Nur CanDo

### 🔒 Muss

11. **Werte immer eindeutig.** Jeder Wert steht mit Einheit (zum Beispiel
    min/km, bpm, kcal) und ist immer gleich formatiert. Bei Messwerten ist
    erkennbar, von wann sie sind.
16. **Fehlende Daten sind sichtbar.** Statt 0 oder einer leeren Karte steht
    da, was fehlt und was man tun kann.
17. **Schätzung bleibt Schätzung.** Geschätzte Werte stehen als Spanne oder mit
    «geschätzt», nie wie ein gemessenes Ergebnis.

## CanDo-Look (Geschwister von Fränkli, in sportlichem Rot)

Wunsch von Can am 28.12.2026: so einfach wie Fränkli, aber rot statt blau.
Der Look ist **🧭 Soll**. Die Kontraste unten sind **🔒 Muss** (Leitsatz 3).

### Startseite (Entwurf D, entschieden von Can am 28.12.2026)

Bild: `docs/entwuerfe/startseite-d.png`. Alle Werte darauf sind erfunden.

1. **Roter Kopfbereich:** Logo und Datum, darunter links der Ring mit der
   Tagesform, rechts die Empfehlung («Heute kannst du», gross «Durchziehen»,
   ein Satz Begründung).
2. **Weisses Blatt:** zuerst die Woche mit sieben antippbaren Tagen, dann das
   Training des gewählten Tags mit dem Hauptknopf, dann «Meine Karten».
3. **Karten sind Zeilen mit Balken:** Name und Wert, dünner roter Balken,
   ein Satz Einordnung. Keine Kacheln mit Rahmen.
4. **Navigation unten:** Heute, Plan, Analyse, Essen, Coach.

Andere Hauptseiten folgen dem gleichen Aufbau: roter Kopfbereich mit der
wichtigsten Aussage, darunter das weisse Blatt, unten die Navigation.

Zusatzfarben: Tag in der Woche `#F6F7F9` mit Text `#1A202C`, gewählter Tag
`#B3121F` mit Weiss, Zustand «Geplant» `#EEF1F5` mit Text `#4A5568`.

Auf dem Laptop bleibt der Inhalt in einer Spalte von höchstens 560 px Breite,
mittig. Der rote Kopfbereich geht über die ganze Breite. Das Blatt darf dort
nicht wie ein Reiter am roten Rand wirken: Ab 700 px Breite ist die Seite
hinter dem Blatt `#F6F7F9`, und der rote Bereich reicht mindestens 80 px
hinter das Blatt.

### Farben

| Rolle | Wert |
|---|---|
| Kopfbereich, Verlauf von oben nach unten | `#D7192B` → `#B3121F` (bei 200 px) → `#7F0D18` (ab 400 px) |
| Glanzlicht im Kopfbereich | weisser Schein oben rechts, höchstens 32 % Deckkraft, nie hinter Text |
| Hauptrot: Balken, Links, aktive Navigation, Logo | `#B3121F` |
| Zartrot: Hauptknopf auf dem Blatt, Kreise | `#FDE4E6` |
| Infokacheln im Kopfbereich | `rgba(127, 13, 24, 0.45)`, Rand `rgba(255, 255, 255, 0.24)` |
| Text / Nebentext | `#1A202C` / `#4A5568` |
| Linien und leere Balken | `#E2E8F0` |
| Warnung und Fehler: Text / Fläche | `#8A4B00` / `#FFF1D6` |
| Gut: Text / Fläche | `#1F6B3A` / `#E3F5E9` |

**🔒 Rot ist die Hausfarbe, nie ein Alarm.** Warnungen und Fehler sind
bernsteinfarben, immer mit Symbol und Wort (Leitsätze 10 und 12).

Farben stehen nur als CSS-Variablen an einer Stelle.

Kontraste (nachgerechnet, WCAG): Weiss auf `#D7192B` 5.17:1 · Weiss auf
`#B3121F` 6.95:1 · `#B3121F` auf Zartrot 5.76:1 · Warnung auf ihrer
Fläche 6.09:1 · Gut auf seiner Fläche 5.74:1.

### Formen und Schrift

- Rundungen: Blatt 28 px, Knöpfe und Karten 16 px, Infokacheln 14 px,
  Kreise und Balken ganz rund.
- Systemschrift (`system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`),
  keine Schriften von fremden Servern.
- Zahlen mit gleich breiten Ziffern (`font-variant-numeric: tabular-nums`).
- Grössen: wichtigste Zahl oder Aussage 30 bis 46 px fett · Seitentitel 22 px fett ·
  Zeilen 15 px halbfett · Nebentext 12–13 px, nichts kleiner als 12 px.
- Tippflächen mindestens 44 px hoch, Hauptknopf 52 px und volle Breite.
