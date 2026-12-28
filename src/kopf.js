// Entscheidet, was im roten Kopfbereich steht. Reine Funktion, ohne Oberfläche.
// Gerechnet wird hier nichts (Spec 003): Wert und Empfehlung kommen aus den Daten.
// Fehlt etwas, steht das ehrlich da. Nie eine 0, nie ein ausgedachter Text.

export const EMPFEHLUNGEN = ['Durchziehen', 'Anpassen', 'Locker machen'];

const nichtLeer = (text) => typeof text === 'string' && text.trim() !== '';

/**
 * @param {{ wert?: number | null, empfehlung?: string, begruendung?: string } | null | undefined} tagesform
 */
export function kopfBestimmen(tagesform) {
  const wert = tagesform?.wert;
  if (typeof wert !== 'number' || !Number.isFinite(wert) || wert < 0 || wert > 100) {
    return {
      wert: null,
      ringText: 'Keine Daten',
      ringLabel: 'Tagesform: keine Daten',
      einleitung: '',
      titel: 'Noch keine Tagesform',
      satz: 'Sie erscheint, sobald Schlaf- und Erholungsdaten da sind. Bis dahin nach Gefühl trainieren.',
    };
  }

  const zahl = Math.round(wert);
  const ring = { wert: zahl, ringText: String(zahl), ringLabel: `Tagesform ${zahl} von 100` };
  const { empfehlung, begruendung } = tagesform;
  if (!EMPFEHLUNGEN.includes(empfehlung) || !nichtLeer(begruendung)) {
    return {
      ...ring,
      einleitung: '',
      titel: 'Keine Empfehlung',
      satz: 'Für heute fehlt eine Begründung. Entscheide nach Gefühl.',
    };
  }
  return { ...ring, einleitung: 'Heute kannst du', titel: empfehlung, satz: begruendung };
}
