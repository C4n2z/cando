// Liest den Plan der Woche aus dem Datenspeicher des Artefakts (Spec 004, Abschnitt 1).
// Die App liest nur. Den Plan schreibt der Coach, nie die App: Hier stehen nur
// claude.use, db.doc und get. Ohne Oberfläche, damit es sich einzeln testen lässt.

/** So lange wartet die Seite, bevor sie «Der Plan lässt sich gerade nicht laden.» zeigt. */
export const WARTEZEIT_MS = 10000;

/**
 * Liest ein Plan-Dokument einmal.
 * - { zustand: 'da', daten }: das Dokument ist da. «daten» ist eingefroren und wird nie verändert.
 * - { zustand: 'fehlt' }: es gibt kein Dokument für diese Woche.
 * Wirft, wenn kein Datenspeicher da ist (zum Beispiel `null` von claude.use) oder das Lesen scheitert.
 * @param {{ use: Function } | undefined} claude
 * @param {string} schluessel zum Beispiel «plan/2026-12-28»
 */
export async function planLesen(claude, schluessel) {
  if (typeof claude?.use !== 'function') throw new Error('Kein Datenspeicher in dieser Umgebung');
  const db = await claude.use('db');
  if (!db) throw new Error('Keine Verbindung zum Datenspeicher');
  const snap = await db.doc(schluessel).get();
  // «exists» ist ein Wahrheitswert, keine Funktion.
  if (snap?.exists !== true) return { zustand: 'fehlt' };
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
 * - Geladen wird nur, wenn laden() gerufen wird: nie von selbst, nie in einer Schleife.
 *
 * @param {{ lesen: (schluessel: string) => Promise<object>, melden: (zustand: object) => void,
 *   wartezeitMs?: number, zeitgeber?: { setTimeout: Function, clearTimeout: Function } }} optionen
 */
export function planLaderErstellen({ lesen, melden, wartezeitMs = WARTEZEIT_MS, zeitgeber = globalThis }) {
  let aktuell = null; // Schlüssel der Woche, die gerade gilt
  let beantwortet = false; // Ist für «aktuell» schon eine Antwort da?
  let versuch = 0;
  let uhr = null;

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
        melden(ergebnis?.zustand === 'da' ? { zustand: 'da', daten: ergebnis.daten, schluessel } : { zustand: 'fehlt', schluessel });
      }, fehlerMelden);
    return true;
  }

  return { laden };
}
