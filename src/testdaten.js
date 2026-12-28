// ERFUNDENE TESTDATEN. Kein Wert hier stammt von einer echten Person.
// Der Aufbau entspricht dem, was später aus den echten Daten kommt.
//
// Die Woche wird um das übergebene Datum gelegt, damit die Seite an jedem
// Tag etwas zeigt. Abstand Kurs (Mi) zu VO₂max (Fr): zwei Kalendertage.
// Ohne Uhrzeit ist nicht geprüft, ob es wirklich 48 Stunden sind.
import { tageVerschieben, wocheBerechnen } from './datum.js';

const einheit = (kurz, titel, dauerMin, schritte, erledigt) => ({ kurz, titel, dauerMin, schritte, erledigt });
const schritt = (text, dauerMin) => ({ text, dauerMin });

// Pro Wochentag (0 = Montag) die Einheiten. Ein leeres Feld ist ein Ruhetag.
// «erledigt» zählt nur für vergangene Tage.
const WOCHE = [
  [einheit('Tempo', 'Schwellenlauf', 75, [
    schritt('Einlaufen, locker', 15),
    schritt('3 × 3 km im Schwellentempo, dazwischen 3 min traben', 49),
    schritt('Auslaufen, locker', 10),
  ], true)],
  [einheit('Pull', 'Kraft: Ziehen', 50, [
    schritt('Aufwärmen', 10),
    schritt('Rudern am Kabel, 4 × 8', 12),
    schritt('Klimmzüge, 4 × 6', 12),
    schritt('Farmer’s Carry, 4 × 40 m', 10),
    schritt('Dehnen', 6),
  ], false)],
  [
    einheit('Kurs', 'HYROX-Kurs', 60, [
      schritt('Aufwärmen', 10),
      schritt('Stationen im Wechsel mit 1 km Laufen', 40),
      schritt('Auslaufen und Dehnen', 10),
    ], true),
    einheit('Mobil', 'Mobilität', 20, [schritt('Hüfte und Sprunggelenke', 20)], false),
  ],
  [einheit('Locker', 'Lockerer Lauf', 45, [schritt('Ruhig laufen, du kannst dabei sprechen', 45)])],
  [einheit('VO₂max', 'Intervalle VO₂max', 55, [
    schritt('Einlaufen, locker', 15),
    schritt('5 × 3 min schnell, dazwischen 3 min traben', 30),
    schritt('Auslaufen, locker', 10),
  ])],
  [],
  [einheit('Long', 'Langer Lauf', 90, [schritt('Ruhig und gleichmässig laufen', 90)])],
];

/**
 * Erfundene Werte für «Meine Karten», pro Kennung. Das Datum liegt relativ zu heute.
 * «anteil» (0–100) kommt hier aus den Daten, gerechnet wird er erst in Spec 003.
 */
function kartenErstellen(heuteIso, fall) {
  const vorTagen = (tage) => tageVerschieben(heuteIso, -tage);
  const karten = {
    rennzeit: { vonMin: 72, bisMin: 75, anteil: 85, satz: 'Ziel 1:10 h', datum: heuteIso },
    schlaf: { minuten: 440, anteil: 92, satz: '40 min mehr als dein Schnitt', datum: heuteIso },
    essen: { kcal: 1840, zielKcal: 2900, satz: 'Noch 60 g Protein offen', datum: heuteIso },
    'letzte-woche': { stunden: 8.3, geplantStunden: 8.5, satz: 'Eine Einheit ausgelassen' },
    lauftempo: { sekundenProKm: 312, anteil: 90, satz: 'Ziel 5:00 min/km', datum: vorTagen(46) },
    'laufen-stationen': { sekundenProKm: 338, anteil: 75, satz: '26 s/km langsamer als im Rennen', datum: vorTagen(1) },
    lunges: { sekunden: 290, anteil: 80, satz: 'Ziel unter 4:30 min', datum: vorTagen(1) },
  };
  if (fall === 'ohne-kartenwerte') {
    delete karten.schlaf;
    karten.essen = { kcal: 'viel', zielKcal: 0, datum: heuteIso };
  }
  return karten;
}

/**
 * @param {string} heuteIso zum Beispiel «2026-12-31»
 * @param {'normal' | 'ohne-tagesform' | 'ohne-empfehlung' | 'ohne-plan' | 'ohne-zustand' | 'ohne-kartenwerte'} [fall]
 *   für Tests und Screenshots.
 *   «ohne-zustand»: bei keiner Einheit steht, ob sie erledigt wurde.
 *   «ohne-kartenwerte»: Schlaf fehlt ganz, Essen hat keinen gültigen Wert.
 */
export function testdatenErstellen(heuteIso, fall = 'normal') {
  const trainings = wocheBerechnen(heuteIso).flatMap((tag, i) =>
    WOCHE[i].map(({ erledigt, ...e }) => ({
      datum: tag.iso,
      ...e,
      ...(fall === 'ohne-zustand' || erledigt === undefined ? {} : { erledigt }),
    })),
  );
  const TAGESFORM = {
    'ohne-tagesform': { wert: null },
    'ohne-empfehlung': { wert: 61 },
  };
  return {
    erfunden: true,
    tagesform: TAGESFORM[fall]
      ?? { wert: 78, empfehlung: 'Durchziehen', begruendung: 'Du bist gut erholt und die Beine sind frisch.' },
    trainings: fall === 'ohne-plan' ? null : trainings,
    karten: kartenErstellen(heuteIso, fall),
  };
}
