// Anzeige der Startseite. Alle Werte kommen mit textContent auf die Seite,
// nie als HTML. Gerechnet wird in datum.js, kopf.js und training.js.
import { datumLang, wocheBerechnen } from './datum.js';
import { kopfBestimmen } from './kopf.js';
import { tagWort, tageszeileBestimmen } from './training.js';

/** Neues Element mit Klasse und Text. */
function element(dokument, tag, klasse, text) {
  const neu = dokument.createElement(tag);
  if (klasse) neu.className = klasse;
  if (text !== undefined) neu.textContent = text;
  return neu;
}

/** Kopfbereich: Datum, Ring und Empfehlung. Wird beim Tageswechsel nicht angefasst. */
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
 * Knopf für einen Tag der Woche. Sichtbar sind Kürzel und Kurzwort,
 * Vorlesegeräte hören einen ganzen Satz, zum Beispiel «Donnerstag, heute, Locker».
 */
function tagKnopf(dokument, tag, wort) {
  const knopf = element(dokument, 'button', 'tag');
  knopf.type = 'button';
  knopf.setAttribute('data-datum', tag.iso);
  if (tag.istHeute) knopf.setAttribute('aria-current', 'date');

  const vorlesen = `${tag.name}${tag.istHeute ? ', heute' : ''}, ${wort ?? 'kein Plan'}`;
  const kuerzel = element(dokument, 'span', 'tag-kuerzel', tag.kuerzel);
  const wortTeil = element(dokument, 'span', 'tag-wort', wort ?? '–');
  kuerzel.setAttribute('aria-hidden', 'true');
  wortTeil.setAttribute('aria-hidden', 'true');
  knopf.append(kuerzel, wortTeil, element(dokument, 'span', 'nur-vorlesen', vorlesen));
  if (tag.istHeute) {
    const punkt = element(dokument, 'span', 'tag-punkt');
    punkt.setAttribute('aria-hidden', 'true');
    knopf.append(punkt);
  }
  return knopf;
}

/**
 * Baut die Startseite auf. Das heutige Datum wird übergeben, damit Tests und
 * Screenshots ein festes Datum nutzen können.
 * @param {Document} dokument
 * @param {{ tagesform: object, trainings: object[] | null }} daten
 * @param {string} heuteIso zum Beispiel «2026-12-31»
 */
export function startseiteAufbauen(dokument, daten, heuteIso) {
  kopfFuellen(dokument, daten?.tagesform, heuteIso);

  const trainings = daten?.trainings;
  const zeile = dokument.getElementById('tageszeile');
  const knoepfe = wocheBerechnen(heuteIso).map((tag) => {
    const knopf = tagKnopf(dokument, tag, tagWort(trainings, tag.iso));
    knopf.addEventListener('click', () => waehlen(tag.iso));
    return { iso: tag.iso, knopf };
  });
  dokument.getElementById('woche').replaceChildren(...knoepfe.map((k) => k.knopf));

  // Nur Woche und Zeile ändern sich, der Kopfbereich bleibt auf heute.
  function waehlen(iso) {
    for (const { iso: tagIso, knopf } of knoepfe) knopf.setAttribute('aria-pressed', String(tagIso === iso));
    zeile.textContent = tageszeileBestimmen(trainings, iso, heuteIso);
  }
  waehlen(heuteIso);
}
