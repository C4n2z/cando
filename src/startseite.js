// Anzeige der Startseite. Alle Werte kommen mit textContent auf die Seite,
// nie als HTML. Gerechnet wird in datum.js und kopf.js.
import { datumLang } from './datum.js';
import { kopfBestimmen } from './kopf.js';

/** Kopfbereich: Datum, Ring mit der Tagesform und Empfehlung. */
function kopfFuellen(dokument, tagesform, heuteIso) {
  const kopf = kopfBestimmen(tagesform);
  dokument.getElementById('datum').textContent = datumLang(heuteIso);

  const ring = dokument.getElementById('ring');
  ring.setAttribute('aria-label', kopf.ringLabel);
  ring.classList.toggle('ring--leer', kopf.wert === null);
  // Der Bogen ist 100 lang: ein Abstand von 100 minus Wert zeigt genau den Wert.
  const bogen = dokument.getElementById('ring-bogen');
  bogen.setAttribute('stroke-dashoffset', String(kopf.wert === null ? 100 : 100 - kopf.wert));
  dokument.getElementById('ring-zahl').textContent = kopf.ringText;

  const einleitung = dokument.getElementById('empfehlung-einleitung');
  einleitung.textContent = kopf.einleitung;
  einleitung.hidden = kopf.einleitung === '';
  dokument.getElementById('empfehlung-titel').textContent = kopf.titel;
  dokument.getElementById('empfehlung-satz').textContent = kopf.satz;
}

/**
 * Baut die Startseite auf. Das heutige Datum wird übergeben, damit Tests und
 * Screenshots ein festes Datum nutzen können.
 * @param {Document} dokument
 * @param {{ tagesform: object }} daten
 * @param {string} heuteIso zum Beispiel «2026-12-31»
 */
export function startseiteAufbauen(dokument, daten, heuteIso) {
  kopfFuellen(dokument, daten?.tagesform, heuteIso);
}
