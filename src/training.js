// Regeln für die Trainings einer Woche. Reine Funktionen, ohne Oberfläche.
import { wochentagName } from './datum.js';

/** Wort pro Zustand. «heute» hat kein Etikett, dafür gilt die Empfehlung oben. */
export const ZUSTAND_WORT = {
  erledigt: 'Erledigt',
  ausgelassen: 'Ausgelassen',
  geplant: 'Geplant',
  unbekannt: 'Keine Daten',
};

/** Ein Plan ist da, wenn die Liste da ist, auch wenn sie leer ist. */
export function planVorhanden(trainings) {
  return Array.isArray(trainings);
}

export function trainingsDesTags(trainings, iso) {
  if (!planVorhanden(trainings)) return [];
  return trainings.filter((einheit) => einheit && einheit.datum === iso);
}

/** Steht in der Woche, wenn eine Einheit kein Kurzwort hat. Höchstens 6 Zeichen. */
export const TAG_WORT_ERSATZ = 'Sport';

/** Kurzes Wort für die Woche. «Ruhe» ohne Einheit, null ohne Plan. */
export function tagWort(trainings, iso) {
  if (!planVorhanden(trainings)) return null;
  const einheiten = trainingsDesTags(trainings, iso);
  if (einheiten.length === 0) return 'Ruhe';
  const kurz = String(einheiten[0].kurz ?? '').trim();
  return kurz === '' ? TAG_WORT_ERSATZ : kurz;
}

/**
 * Zustand einer Einheit. Fehlt die Angabe bei einem vergangenen Tag, wird
 * nichts erfunden: Dann ist der Zustand «unbekannt».
 * ISO-Daten lassen sich als Text vergleichen.
 */
export function zustandBestimmen(einheit, tagIso, heuteIso) {
  if (tagIso === heuteIso) return 'heute';
  if (tagIso > heuteIso) return 'geplant';
  if (einheit?.erledigt === true) return 'erledigt';
  if (einheit?.erledigt === false) return 'ausgelassen';
  return 'unbekannt';
}

/** «Heute» oder der Wochentag. */
export function tagesbezeichnung(tagIso, heuteIso) {
  return tagIso === heuteIso ? 'Heute' : wochentagName(tagIso);
}

/** Geschätzte Dauer, zum Beispiel «ca. 70 min». */
export function dauerText(minuten) {
  if (typeof minuten !== 'number' || !Number.isFinite(minuten) || minuten <= 0) return 'Dauer unbekannt';
  return `ca. ${Math.round(minuten)} min`;
}
