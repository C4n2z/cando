# Produktvision CanDo (Kurzfassung für Agents)

Hauptquelle ist die Confluence-Seite «Konzept CanDo». Diese Datei ändert nur
Can.

## Wofür
CanDo ist ein persönlicher HYROX-Coach. Die App führt Training, Erholung und
Essen zusammen, zeigt die aktuelle Leistung und sagt, was heute sinnvoll ist.

## Für wen
Nur für Can. Kein Login, keine weiteren Rollen.

## Leitplanken
- Echte Trainings-, Gesundheits- und Essensdaten, persönliche Ziele, Termine
  und Transkripte kommen nie ins Repo. Sie liegen im privaten Datenspeicher
  des Artefakts. Im Repo gibt es nur erfundene Testdaten.
- Die App schlägt vor, Can bestätigt. Kein Plan ändert sich von selbst.
- Ehrlicher Coach: negative Entwicklungen klar ansprechen, nicht schönreden.
- Kein Arztersatz: Bei Schmerzen, Krankheit oder auffälligen Werten rät die
  App zu Pause und Abklärung, nicht zu Training.
- Fehlen Daten, sagt die App das. Sie rät nie und erfindet keine Werte.
- Etappe für Etappe. Jede Etappe bringt für sich Nutzen.
- Design nach `docs/design.md`, Planlogik nach `docs/planungsregeln.md`.

## Etappen
- **A · Fundament und Startseite (Testdaten):** leere Seite als Artefakt;
  Startseite mit Karten zum Ein- und Ausblenden und Sortieren; Fitness-Skala
  mit zwei Werten: Leistung (geschätzte HYROX-Zeit als Spanne, mit Trend) und
  Tagesform (0 bis 100, aus Schlaf, Erholung und Belastung).
- **B · Garmin:** echte Daten über athletedata, Abruf jede Minute bei offener
  App und beim Öffnen, Analyse der Trainings.
- **C · Coach und Plan:** bestehenden Plan übernehmen, Empfehlung für heute,
  Änderungsvorschläge mit Begründung, Chat.
- **D · Wissensdatenbank:** Kernaussagen von Athleten und Coaches in eigenen
  Worten, mit Link und Datum. Bei Widersprüchen zählt zuerst die Studienlage,
  dann was zu Cans Daten passt. Beide Meinungen bleiben sichtbar.
- **E · Essen:** Yazio-Daten über athletedata, Bedarf nach Trainingstag,
  Essensvorschläge.
