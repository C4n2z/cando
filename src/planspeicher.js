// Liest den Plan der Woche aus dem Datenspeicher des Artefakts (Spec 004, Abschnitt 1).
// Die App liest nur. Den Plan schreibt der Coach, nie die App: Hier stehen nur
// claude.use, db.doc und get. Ohne Oberfläche, damit es sich einzeln testen lässt.

/** So lange wartet die Seite, bevor sie «Der Plan lässt sich gerade nicht laden.» zeigt. */
export const WARTEZEIT_MS = 10000;

/** Ist die letzte Antwort älter, lädt die Seite beim Zurückkehren im Hintergrund neu. */
export const AUFFRISCHEN_NACH_MS = 5 * 60 * 1000;

/**
 * Liest ein Plan-Dokument einmal.
 * - { zustand: 'da', daten }: das Dokument ist da. «daten» ist eingefroren und wird nie verändert.
 * - { zustand: 'fehlt' }: es gibt kein Dokument für diese Woche.
 * Wirft, wenn kein Datenspeicher da ist (zum Beispiel `null` von claude.use) oder das Lesen scheitert.
 * Wirft auch, wenn das Dokument nur im Zwischenspeicher fehlt (`metadata.fromCache`):
 * Dann ist nicht sicher, dass der Plan fehlt, und die Seite zeigt den Ladefehler.
 * @param {{ use: Function } | undefined} claude
 * @param {string} schluessel zum Beispiel «plan/2026-12-28»
 */
export async function planLesen(claude, schluessel) {
  if (typeof claude?.use !== 'function') throw new Error('Kein Datenspeicher in dieser Umgebung');
  const db = await claude.use('db');
  if (!db) throw new Error('Keine Verbindung zum Datenspeicher');
  const snap = await db.doc(schluessel).get();
  // «exists» ist ein Wahrheitswert, keine Funktion.
  if (snap?.exists !== true) {
    if (snap?.metadata?.fromCache === true) throw new Error('Plan nur im Zwischenspeicher gesucht');
    return { zustand: 'fehlt' };
  }
  return { zustand: 'da', daten: snap.data() };
}

/**
 * Lader mit Zeitlimit. «melden» bekommt jeden neuen Zustand:
 * { zustand: 'laden' | 'fehler' | 'fehlt' } oder { zustand: 'da', daten }, immer mit «schluessel».
 *
 * - Sofort «laden». Nach «wartezeitMs» ohne Antwort oder bei einem Fehler: «fehler».
 * - Kommt die Antwort später doch noch, wird sie gemeldet (der Plan erscheint).
 * - Pro Woche gilt die erste Antwort. Spätere Antworten derselben Woche und
 *   Antworten einer alten Woche fallen weg, damit nichts doppelt neu gebaut wird.
 * - Der Fehler eines alten Versuchs überschreibt einen neueren Versuch nicht.
 * - Geladen wird nur, wenn laden() oder auffrischen() gerufen wird: nie von selbst, nie in einer Schleife.
 *
 * auffrischen() lädt dieselbe Woche still im Hintergrund neu, siehe dort.
 *
 * @param {{ lesen: (schluessel: string) => Promise<object>, melden: (zustand: object) => void,
 *   wartezeitMs?: number, auffrischenNachMs?: number,
 *   zeitgeber?: { setTimeout: Function, clearTimeout: Function }, zeit?: () => number }} optionen
 *   «zeit» gibt die Uhrzeit in Millisekunden, zum Beispiel Date.now.
 */
export function planLaderErstellen({
  lesen, melden, wartezeitMs = WARTEZEIT_MS, auffrischenNachMs = AUFFRISCHEN_NACH_MS,
  zeitgeber = globalThis, zeit = () => Date.now(),
}) {
  let aktuell = null; // Schlüssel der Woche, die gerade gilt
  let beantwortet = false; // Ist für «aktuell» schon eine Antwort da?
  let versuch = 0;
  let uhr = null;
  // Letzte Antwort der Woche: wann, was («da» oder «fehlt») und Inhalt als Text zum Vergleichen
  let antwortZeit = 0;
  let antwortArt = null;
  let antwortInhalt = null;
  let auffrischenLaeuft = false;

  /** Antwort merken. Gibt sie so zurück, wie sie gemeldet wird. */
  const merken = (ergebnis) => {
    const antwort = ergebnis?.zustand === 'da' ? { zustand: 'da', daten: ergebnis.daten } : { zustand: 'fehlt' };
    antwortZeit = zeit();
    antwortArt = antwort.zustand;
    antwortInhalt = inhaltText(antwort);
    return antwort;
  };

  const uhrStoppen = () => {
    if (uhr !== null) zeitgeber.clearTimeout(uhr);
    uhr = null;
  };

  /**
   * Lädt den Plan für «schluessel». Gibt false zurück, wenn für diese Woche
   * schon eine Antwort da ist (dann passiert nichts).
   */
  function laden(schluessel) {
    if (schluessel !== aktuell) {
      aktuell = schluessel;
      beantwortet = false;
      antwortArt = null;
      antwortInhalt = null;
    }
    if (beantwortet) return false;
    versuch += 1;
    const meiner = versuch;
    uhrStoppen();
    melden({ zustand: 'laden', schluessel });
    // Pro Versuch höchstens ein «fehler»: nach dem Zeitlimit oder beim Fehler, nicht beides.
    let fehlerGemeldet = false;
    const fehlerMelden = () => {
      if (fehlerGemeldet || meiner !== versuch || schluessel !== aktuell || beantwortet) return;
      fehlerGemeldet = true;
      uhrStoppen();
      melden({ zustand: 'fehler', schluessel });
    };
    uhr = zeitgeber.setTimeout(() => {
      uhr = null;
      fehlerMelden();
    }, wartezeitMs);

    Promise.resolve()
      .then(() => lesen(schluessel))
      .then((ergebnis) => {
        if (schluessel !== aktuell || beantwortet) return;
        beantwortet = true;
        uhrStoppen();
        melden({ ...merken(ergebnis), schluessel });
      }, fehlerMelden);
    return true;
  }

  /**
   * Lädt dieselbe Woche still neu, zum Beispiel wenn die Seite wieder sichtbar wird.
   * Nur wenn für «schluessel» schon eine Antwort da ist und sie älter ist als «auffrischenNachMs».
   * - Kein «laden», kein «fehler»: Scheitert es oder kommt nach «wartezeitMs» nichts,
   *   bleibt alles, wie es ist. Beim nächsten Mal wird es wieder versucht.
   * - Gemeldet wird nur ein anderer Inhalt, mit «hintergrund: true». Gleicher Inhalt: nichts.
   * - War ein Plan da und meldet das Neuladen «fehlt», bleibt der alte Plan.
   * - Höchstens ein Neuladen gleichzeitig. Gibt true zurück, wenn neu geladen wird.
   */
  function auffrischen(schluessel) {
    if (schluessel !== aktuell || !beantwortet || auffrischenLaeuft) return false;
    if (zeit() - antwortZeit <= auffrischenNachMs) return false;
    auffrischenLaeuft = true;
    // Startet inzwischen ein neuer Ladeversuch, gehört diese Antwort nicht mehr dazu.
    const meiner = versuch;
    let vorbei = false;
    let grenze = null;
    // Beendet diesen Versuch genau einmal. false: er war schon vorbei, zum Beispiel nach dem Zeitlimit.
    const beenden = () => {
      if (vorbei) return false;
      vorbei = true;
      auffrischenLaeuft = false;
      if (grenze !== null) zeitgeber.clearTimeout(grenze);
      return true;
    };
    grenze = zeitgeber.setTimeout(beenden, wartezeitMs);

    Promise.resolve()
      .then(() => lesen(schluessel))
      .then((ergebnis) => {
        if (!beenden() || schluessel !== aktuell || meiner !== versuch || !beantwortet) return;
        if (ergebnis?.zustand !== 'da' && antwortArt === 'da') return;
        const vorher = antwortInhalt;
        const antwort = merken(ergebnis);
        if (antwortInhalt !== null && antwortInhalt === vorher) return;
        melden({ ...antwort, schluessel, hintergrund: true });
      }, beenden);
    return true;
  }

  return { laden, auffrischen };
}

/**
 * Inhalt einer Antwort als Text, zum Vergleichen. null, wenn er sich nicht als Text schreiben lässt:
 * Dann gilt er immer als neu. Andere Reihenfolge der Felder gilt auch als neu. Das baut höchstens
 * einmal zu viel neu, zeigt aber nie einen alten Plan.
 */
function inhaltText(antwort) {
  if (antwort.zustand !== 'da') return 'fehlt';
  try {
    return `da:${JSON.stringify(antwort.daten) ?? ''}`;
  } catch {
    return null;
  }
}
