// Regeln für die Trainings einer Woche. Reine Funktionen, ohne Oberfläche.
// Die Einheiten kommen geprüft aus planPruefen (plan.js).
import { wochentagName } from './datum.js';
import { planPruefen } from './plan.js';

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

/** Satz unter der Woche, wenn es noch keinen Trainingsplan gibt. */
export const OHNE_PLAN_SATZ = 'Noch kein Trainingsplan da. Er erscheint hier, sobald er eingerichtet ist.';

/**
 * Eine Zeile zum gewählten Tag, zum Beispiel «Mittwoch: HYROX-Kurs, Mobilität».
 * Nie leer: ohne Titel «Einheit ohne Titel», ohne Einheit «Ruhetag».
 */
export function tageszeileBestimmen(trainings, tagIso, heuteIso) {
  if (!planVorhanden(trainings)) return OHNE_PLAN_SATZ;
  const titel = trainingsDesTags(trainings, tagIso).map((einheit) => {
    const text = String(einheit.titel ?? '').trim();
    return text === '' ? 'Einheit ohne Titel' : text;
  });
  const inhalt = titel.length === 0 ? 'Ruhetag' : titel.join(', ');
  return `${tagesbezeichnung(tagIso, heuteIso)}: ${inhalt}`;
}

/** Geschätzte Dauer, zum Beispiel «ca. 70 min». */
export function dauerText(minuten) {
  if (typeof minuten !== 'number' || !Number.isFinite(minuten) || minuten <= 0) return 'Dauer unbekannt';
  return `ca. ${Math.round(minuten)} min`;
}

/** Dauer einer Einheit als Schätzung erkennbar (Leitsatz 17), zum Beispiel «ca. 45 min (geschätzt)». */
export function dauerGeschaetztText(minuten) {
  const text = dauerText(minuten);
  return text.startsWith('ca.') ? `${text} (geschätzt)` : text;
}

/** Sichtbarer Satz, wenn es noch keinen Plan gibt. Der Titel sagt schon «Noch kein Plan da». */
export const OHNE_PLAN_TITEL = 'Noch kein Plan da';
export const OHNE_PLAN_KURZ = 'Er erscheint hier, sobald er eingerichtet ist.';

const textOder = (wert, ersatz) => {
  const text = String(wert ?? '').trim();
  return text === '' ? ersatz : text;
};

/** Titel und Satz, wenn der Plan neuer ist als die App (Satz aus Spec 004). */
export const ZU_NEU_TITEL = 'Neuere App nötig';
export const ZU_NEU_SATZ = 'Dieser Plan braucht eine neuere Version der App.';
/** Was man dann tun kann (Leitsatz 16): Die App veröffentlicht Claude im Chat. */
export const ZU_NEU_TUN = 'Bitte Claude im Chat, CanDo zu aktualisieren.';

/** Satz bei einer Einheit ohne Schritte: was fehlt und wen man fragt. */
export const OHNE_SCHRITTE_SATZ = 'Für diese Einheit sind noch keine Schritte da. Frag Claude im Chat danach.';

/**
 * Plan-Dokument der Woche, geprüft. Reine Funktion.
 * - { zustand: 'ok', einheiten }: der Plan ist lesbar.
 * - { zustand: 'zu-neu', einheiten: null }: schema ist höher, als die App kennt.
 * - { zustand: 'ohne-plan', einheiten: null }: kein Plan oder unlesbar.
 *   Eigene Sätze fürs Laden und für «unlesbar» kommen mit dem Datenspeicher.
 */
export function wochenplanBestimmen(plan, heuteIso) {
  if (plan === null || plan === undefined) return { zustand: 'ohne-plan', einheiten: null };
  const geprueft = planPruefen(plan, heuteIso);
  if (geprueft.zustand === 'ok') return { zustand: 'ok', einheiten: geprueft.einheiten };
  if (geprueft.zustand === 'zu-neu') return { zustand: 'zu-neu', einheiten: null };
  return { zustand: 'ohne-plan', einheiten: null };
}

/** «Warum?» einer Einheit, nur wenn es einen Satz gibt. Herkunft fehlt lieber, als dass sie erfunden wird. */
function warumBestimmen(einheit) {
  if (!einheit.warum) return null;
  return { satz: einheit.warum, quellen: einheit.quellen ?? [], herkunft: einheit.herkunft ?? null };
}

/**
 * Alles, was der Trainingsbereich für einen Tag zeigt. Reine Funktion.
 * «trainings» sind die geprüften Einheiten aus wochenplanBestimmen.
 * art: «ohne-plan», «ruhetag» oder «training».
 * Bei «heute» gibt es kein Zustandswort (zustandWort ist null).
 */
export function trainingBestimmen(trainings, tagIso, heuteIso) {
  const tag = tagesbezeichnung(tagIso, heuteIso);
  if (!planVorhanden(trainings)) return { art: 'ohne-plan', tag, einheiten: [] };
  const einheiten = trainingsDesTags(trainings, tagIso).map((einheit) => {
    const zustand = zustandBestimmen(einheit, tagIso, heuteIso);
    return {
      titel: textOder(einheit.titel, 'Einheit ohne Titel'),
      dauer: dauerGeschaetztText(einheit.dauerMin),
      zustand,
      zustandWort: ZUSTAND_WORT[zustand] ?? null,
      schritte: Array.isArray(einheit.schritte) ? einheit.schritte : [],
      warum: warumBestimmen(einheit),
    };
  });
  return { art: einheiten.length === 0 ? 'ruhetag' : 'training', tag, einheiten };
}
