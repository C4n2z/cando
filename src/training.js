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
 * Mit «Kurs fällt aus?» steht der Titel des Ausweichtrainings da.
 */
export function tageszeileBestimmen(trainings, tagIso, heuteIso, gewaehlt = new Set()) {
  if (!planVorhanden(trainings)) return OHNE_PLAN_SATZ;
  const titel = trainingBestimmen(trainings, tagIso, heuteIso, gewaehlt).einheiten.map((einheit) => einheit.titel);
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

/** Texte beim Laden aus dem Datenspeicher (Spec 004, Abschnitt 1). «Fehlt» nutzt OHNE_PLAN_TITEL. */
export const LADEN_TITEL = 'Plan wird geladen';
export const FEHLER_TITEL = 'Plan nicht geladen';
export const FEHLER_SATZ = 'Der Plan lässt sich gerade nicht laden.';
export const NOCHMALS_KNOPF = 'Nochmals versuchen';
export const FEHLT_SATZ = 'Für diese Woche ist noch kein Plan da.';
/** Eigene Auslegung: Die Spec nennt für einen unlesbaren Plan keinen Satz. */
export const UNLESBAR_TITEL = 'Plan fehlerhaft';
export const UNLESBAR_SATZ = 'Der Plan dieser Woche lässt sich nicht lesen.';
export const IM_CHAT_FRAGEN = 'Frag Claude im Chat danach.';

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

/** Satz bei einem Kurs ohne Schritte: Dort sagt die Kursleitung, was zu tun ist. */
export const KURS_OHNE_SCHRITTE_SATZ = 'Training nach Anleitung im Kurs.';

/** Knopf-Texte für «Kurs fällt aus?» (Spec 004, Abschnitt 5). */
export const AUSWEICH_KNOPF = 'Kurs fällt aus?';
export const ZURUECK_KNOPF = 'Zurück zum Kurs';

/**
 * Schlüssel einer Einheit für die Wahl «Kurs fällt aus?»: die id, wenn es eine
 * gibt, sonst Tag und Position am Tag. So trifft die Wahl auch dann die richtige
 * Einheit, wenn sich die Reihenfolge am Tag ändert.
 */
export function einheitSchluessel(einheit, tagIso, position) {
  const id = typeof einheit?.id === 'string' ? einheit.id.trim() : '';
  return id === '' ? `${tagIso}#${position}` : `id:${id}`;
}

/** Was eine Einheit zeigt: Titel, Dauer, Schritte, «Warum?» und den Satz, wenn Schritte fehlen. */
function inhaltBestimmen(einheit, art) {
  return {
    titel: textOder(einheit.titel, 'Einheit ohne Titel'),
    dauer: dauerGeschaetztText(einheit.dauerMin),
    schritte: Array.isArray(einheit.schritte) ? einheit.schritte : [],
    anzeigen: Array.isArray(einheit.anzeigen) ? einheit.anzeigen : [],
    warum: warumBestimmen(einheit),
    // Geprüft aus planPruefen. Beim Ausweichtraining dessen eigene oder null, nie die des Kurses.
    belastung: einheit.belastung ?? null,
    ohneSchritteSatz: art === 'kurs' ? KURS_OHNE_SCHRITTE_SATZ : OHNE_SCHRITTE_SATZ,
  };
}

/**
 * Alles, was der Trainingsbereich für einen Tag zeigt. Reine Funktion.
 * «trainings» sind die geprüften Einheiten aus wochenplanBestimmen.
 * «gewaehlt»: Schlüssel der Einheiten, bei denen Can «Kurs fällt aus?» gewählt hat.
 * art: «ohne-plan», «ruhetag» oder «training».
 * Bei «heute» gibt es kein Zustandswort (zustandWort ist null).
 * Pro Einheit zusätzlich:
 * - ausweichKnopf: Text des Knopfs oder null. Nur mit Ausweichtraining und nur
 *   heute oder an kommenden Tagen. An vergangenen Tagen gilt eine Wahl nicht.
 * - stattTitel: Titel des Kurses, wenn das Ausweichtraining gezeigt wird, sonst null.
 * Das Ausweichtraining zeigt nur eigene Werte, nichts wird vom Kurs geliehen.
 * Der Zustand bleibt der des Kurses.
 */
export function trainingBestimmen(trainings, tagIso, heuteIso, gewaehlt = new Set()) {
  const tag = tagesbezeichnung(tagIso, heuteIso);
  if (!planVorhanden(trainings)) return { art: 'ohne-plan', tag, einheiten: [] };
  const einheiten = trainingsDesTags(trainings, tagIso).map((einheit, position) => {
    const zustand = zustandBestimmen(einheit, tagIso, heuteIso);
    const schluessel = einheitSchluessel(einheit, tagIso, position);
    const kurs = inhaltBestimmen(einheit, einheit.art);
    const ausweich = einheit.ausweich !== null && typeof einheit.ausweich === 'object' && !Array.isArray(einheit.ausweich);
    const moeglich = ausweich && (zustand === 'heute' || zustand === 'geplant');
    const statt = moeglich && gewaehlt.has(schluessel);
    return {
      schluessel,
      ...(statt ? inhaltBestimmen(einheit.ausweich, null) : kurs),
      zustand,
      zustandWort: ZUSTAND_WORT[zustand] ?? null,
      ausweichKnopf: moeglich ? (statt ? ZURUECK_KNOPF : AUSWEICH_KNOPF) : null,
      stattTitel: statt ? kurs.titel : null,
    };
  });
  return { art: einheiten.length === 0 ? 'ruhetag' : 'training', tag, einheiten };
}
