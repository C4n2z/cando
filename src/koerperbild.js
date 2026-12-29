// Formen der zwei Figuren des Körperbilds (Spec 005, Abschnitt 3).
// Reine Daten und eine reine Funktion, ohne Oberfläche. Die Zahlen sind aus der
// Vorlage der Spec abgeschrieben. Nichts aus dem Plan landet in den Formen:
// Aus der Belastung kommt nur die Stufe 0, 1 oder 2.

/** Ausschnitt und Grösse beider Figuren, wie in der Vorlage. */
export const FIGUR_RAHMEN = { viewBox: '8 0 84 214', breite: 62, hoehe: 158 };

const ellipse = (cx, cy, rx, ry, drehung, bereich = null) => ({
  form: 'ellipse',
  masse: { cx, cy, rx, ry, transform: `rotate(${drehung} ${cx} ${cy})` },
  bereich,
});
/** Eine Form pro Seite, gespiegelt an der Mitte (x = 50). Die Drehung kehrt sich mit um. */
const paar = (cx, cy, rx, ry, drehung, bereich = null) => [
  ellipse(cx, cy, rx, ry, -drehung, bereich),
  ellipse(100 - cx, cy, rx, ry, drehung, bereich),
];
const pfad = (d, bereich = null) => ({ form: 'path', masse: { d }, bereich });
const rechteck = (x, y, width, height, rx, bereich = null) => ({ form: 'rect', masse: { x, y, width, height, rx }, bereich });

// Immer grau: Kopf, Hals, Hände, Knie, Füsse. Vorne zusätzlich Hüfte und Schienbeine.
const KOPF = [ellipse(50, 13, 8.5, 11, 0), rechteck(45, 22, 10, 10, 4)];
const HAENDE = paar(82.5, 99, 3.2, 5, 9);
const KNIE = paar(61.5, 151, 4.5, 4.5, 0);
const FUESSE = paar(62.5, 192, 5.5, 4.5, 0);

/** Figur von vorne: Brust, Bauch, Schultern, Bizeps, Unterarme, Oberschenkel. */
export const FIGUR_VORNE = [
  ...KOPF,
  pfad('M49 34 L36 36 Q31 46 37 54 Q44 57 49 53Z M51 34 L64 36 Q69 46 63 54 Q56 57 51 53Z', 'brust'),
  pfad('M39 57 Q50 62 61 57 L59 90 Q50 96 41 90Z', 'bauch'),
  ...paar(71, 40, 6.5, 7.5, 15, 'schultern'),
  ...paar(75, 58, 4.8, 12, 9, 'bizeps'),
  ...paar(79.5, 82, 3.9, 13, 9, 'unterarme'),
  ...HAENDE,
  pfad('M39 92 Q50 98 61 92 L63 102 L50 108 L37 102Z'),
  ...paar(60.5, 125, 8, 22, 3, 'oberschenkel'),
  ...paar(61, 168, 5, 17, 0),
  ...KNIE,
  ...FUESSE,
];

/** Figur von hinten: Schultern, Trizeps, Unterarme, Rücken, unterer Rücken, Gesäss, Beinrückseite, Waden. */
export const FIGUR_HINTEN = [
  ...KOPF,
  pfad('M50 29 L66 36 Q71 50 63 66 L56 78 L44 78 L37 66 Q29 50 34 36Z', 'ruecken'),
  // Der untere Rücken ist das Rechteck zwischen Rücken und Gesäss
  rechteck(41, 75, 18, 17, 6, 'unterruecken'),
  ...paar(71, 40, 6.5, 7.5, 15, 'schultern'),
  ...paar(75, 58, 4.8, 12, 9, 'trizeps'),
  ...paar(79.5, 82, 3.9, 13, 9, 'unterarme'),
  ...HAENDE,
  ...paar(58.7, 99, 8.7, 9.5, 0, 'gesaess'),
  ...paar(60, 128, 7.6, 19, 3, 'beinrueckseite'),
  ...paar(61, 168, 5.8, 17, 0, 'waden'),
  ...KNIE,
  ...FUESSE,
];

/**
 * Beide Figuren mit der Stufe jeder Form: 2 (viel), 1 (etwas) oder 0 (grau).
 * «stufen» kommt aus belastungPruefen. Alles ausser der Zahl 1 oder 2 wird 0,
 * Formen ohne Bereich sind immer 0.
 * @returns {{ vorne: object[], hinten: object[] }} je { form, masse, stufe }
 */
export function figurenBestimmen(stufen) {
  const stufeVon = (bereich) => {
    const wert = bereich && stufen && Object.hasOwn(stufen, bereich) ? stufen[bereich] : 0;
    return wert === 1 || wert === 2 ? wert : 0;
  };
  const mitStufe = (formen) => formen.map(({ form, masse, bereich }) => ({ form, masse, stufe: stufeVon(bereich) }));
  return { vorne: mitStufe(FIGUR_VORNE), hinten: mitStufe(FIGUR_HINTEN) };
}
