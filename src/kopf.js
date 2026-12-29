// Entscheidet, was im roten Kopfbereich steht. Reine Funktion, ohne Oberfläche.
// Gerechnet wird hier nichts (Spec 003): Wert und Empfehlung kommen aus den Daten.
// Fehlt etwas, steht das ehrlich da. Nie eine 0, nie ein ausgedachter Text.

export const EMPFEHLUNGEN = ['Durchziehen', 'Anpassen', 'Locker machen'];

/** Satz im Artefakt, solange die Live-Daten fehlen (Spec 004, Abschnitt 2). */
export const LIVE_DATEN_SATZ = 'Sie kommt mit den Live-Daten. Fühlst du dich heute schlecht, mach es lockerer.';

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
      satz: 'Dafür fehlen heute Angaben. Trainiere nach Gefühl.',
    };
  }
  return { ...ring, einleitung: 'Heute kannst du', titel: empfehlung, satz: begruendung };
}

/** Kopf im Artefakt: Ring ohne Wert, «Noch keine Tagesform» und der Satz zu den Live-Daten. */
export function kopfOhneLiveDaten() {
  return { ...kopfBestimmen(null), satz: LIVE_DATEN_SATZ };
}
