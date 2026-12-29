// Rechnen mit Kalendertagen. Reine Funktionen: Das heutige Datum wird immer
// übergeben, nie hier gelesen. Gerechnet wird mit UTC, damit Zeitzone und
// Sommerzeit keinen Tag verschieben.

const TAG_MS = 24 * 60 * 60 * 1000;
const NAMEN = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const KUERZEL = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONATE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

const zweistellig = (zahl) => String(zahl).padStart(2, '0');

/** Lokales Datum eines Date-Objekts als «JJJJ-MM-TT». */
export function isoAusDatum(datum) {
  return `${datum.getFullYear()}-${zweistellig(datum.getMonth() + 1)}-${zweistellig(datum.getDate())}`;
}

/**
 * «JJJJ-MM-TT» in Millisekunden (UTC, Mitternacht). Wirft bei ungültigem Datum.
 * Die Meldung nennt den Wert nicht: Er kann aus dem Plan stammen und so in die Konsole kommen.
 */
function zerlegen(iso) {
  const teile = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (teile) {
    const ms = Date.UTC(Number(teile[1]), Number(teile[2]) - 1, Number(teile[3]));
    if (new Date(ms).toISOString().slice(0, 10) === iso) return ms;
  }
  throw new Error('Ungültiges Datum');
}

const isoAusMs = (ms) => new Date(ms).toISOString().slice(0, 10);
/** 0 = Montag … 6 = Sonntag */
const wochentag = (ms) => (new Date(ms).getUTCDay() + 6) % 7;

/** Die sieben Tage Montag bis Sonntag der Woche, in der «heuteIso» liegt. */
export function wocheBerechnen(heuteIso) {
  const heute = zerlegen(heuteIso);
  const montag = heute - wochentag(heute) * TAG_MS;
  return KUERZEL.map((kuerzel, i) => {
    const iso = isoAusMs(montag + i * TAG_MS);
    return { iso, kuerzel, name: NAMEN[i], istHeute: iso === heuteIso };
  });
}

/** Wochentag ausgeschrieben, zum Beispiel «Donnerstag». */
export function wochentagName(iso) {
  return NAMEN[wochentag(zerlegen(iso))];
}

/** true, wenn «iso» ein gültiges Datum «JJJJ-MM-TT» ist. Wirft nie. */
export function istDatum(iso) {
  try {
    zerlegen(iso);
    return true;
  } catch {
    return false;
  }
}

/** Datum um ganze Tage verschoben, zum Beispiel ('2027-01-01', -1) → '2026-12-31'. */
export function tageVerschieben(iso, tage) {
  return isoAusMs(zerlegen(iso) + tage * TAG_MS);
}

/** Zum Beispiel «14. Dezember», mit Jahr «14. Dezember 2025». */
export function datumMitMonat(iso, mitJahr = false) {
  const datum = new Date(zerlegen(iso));
  const text = `${datum.getUTCDate()}. ${MONATE[datum.getUTCMonth()]}`;
  return mitJahr ? `${text} ${datum.getUTCFullYear()}` : text;
}

/** Zum Beispiel «Donnerstag, 31. Dezember». */
export function datumLang(iso) {
  const ms = zerlegen(iso);
  const datum = new Date(ms);
  return `${NAMEN[wochentag(ms)]}, ${datum.getUTCDate()}. ${MONATE[datum.getUTCMonth()]}`;
}
