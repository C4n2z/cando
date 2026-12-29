// Liest und schreibt Rückmeldungen im Datenspeicher des Artefakts (Spec 006, Abschnitt 4).
// Die App schreibt nur in die Sammlung «rueckmeldung», nie in «plan», und nur mit set.
// Ohne Oberfläche, damit es sich einzeln testen lässt. Inhalte kommen nie in die Konsole.
import { istDatum, tageVerschieben } from './datum.js';

/** So viele Tage zurück werden Rückmeldungen gelesen. */
export const TAGE_ZURUECK = 60;

/** So lange wartet das Speichern, bevor es «Nicht gespeichert» meldet. */
export const SPEICHERN_WARTEZEIT_MS = 10000;

const SAMMLUNG = 'rueckmeldung';
const SCHLUESSEL_MUSTER = /^rueckmeldung\/(\d{4}-\d{2}-\d{2})_[a-z0-9-]{1,40}$/;

/** Datenspeicher holen. Wirft, wenn es ihn nicht gibt (lokal oder `null` von claude.use). */
async function datenspeicher(claude) {
  if (typeof claude?.use !== 'function') throw new Error('Kein Datenspeicher in dieser Umgebung');
  const db = await claude.use('db');
  if (!db) throw new Error('Keine Verbindung zum Datenspeicher');
  return db;
}

/**
 * Liest die Rückmeldungen ab «heute minus 60 Tage».
 * Ergebnis: { zustand: 'da', daten: [{ schluessel, daten }] }, passend für rueckmeldungenOrdnen.
 * Wirft bei Fehlern und wenn die Antwort leer ist und nur aus dem Zwischenspeicher kommt
 * (`metadata.fromCache`): Dann ist nicht sicher, dass es keine Rückmeldungen gibt.
 * @param {{ use: Function } | undefined} claude
 * @param {string} heuteIso zum Beispiel «2026-12-29»
 */
export async function rueckmeldungenLesen(claude, heuteIso) {
  const ab = tageVerschieben(heuteIso, -TAGE_ZURUECK);
  const db = await datenspeicher(claude);
  const snap = await db.collection(SAMMLUNG).where('datum', '>=', ab).get();
  if (!Array.isArray(snap?.docs)) throw new Error('Antwort ohne Dokumente');
  if (snap.docs.length === 0 && snap.metadata?.fromCache === true) {
    throw new Error('Rückmeldungen nur im Zwischenspeicher gesucht');
  }
  const daten = snap.docs
    .filter((doc) => doc?.exists === true && typeof doc.id === 'string')
    .map((doc) => ({ schluessel: `${SAMMLUNG}/${doc.id}`, daten: doc.data() }));
  return { zustand: 'da', daten };
}

/** true für genau «rueckmeldung/<JJJJ-MM-TT>_<id>» mit gültigem Datum und gültiger id. */
export function schluesselZumSchreiben(schluessel) {
  if (typeof schluessel !== 'string') return false;
  const treffer = SCHLUESSEL_MUSTER.exec(schluessel);
  return treffer !== null && istDatum(treffer[1]);
}

/**
 * Schreibt eine Rückmeldung als ganzes Dokument (set). Ein anderer Schlüssel, zum Beispiel
 * «plan/…», wird abgelehnt, bevor etwas zum Datenspeicher geht.
 */
export async function rueckmeldungSchreiben(claude, schluessel, dokument) {
  if (!schluesselZumSchreiben(schluessel)) throw new Error('Ungültiger Schlüssel für eine Rückmeldung');
  const db = await datenspeicher(claude);
  await db.doc(schluessel).set(dokument);
}

/** Inhalt zum Vergleichen, ohne den Zeitpunkt «gespeichert». null, wenn das nicht geht. */
function inhaltText(schluessel, dokument) {
  try {
    const { gespeichert: _zeit, ...rest } = dokument ?? {};
    return `${schluessel}:${JSON.stringify(rest)}`;
  } catch {
    return null;
  }
}

/**
 * Speichert Rückmeldungen, immer nur eine gleichzeitig. «melden» bekommt jeden neuen Zustand:
 * - { zustand: 'speichert', schluessel }: ein Versuch läuft oder ist vorgemerkt.
 * - { zustand: 'fehler', schluessel }: Fehler oder «wartezeitMs» ohne Antwort. Pro Versuch einmal.
 * - { zustand: 'gespeichert', schluessel, dokument }: dieses Dokument ist gespeichert,
 *   auch wenn die Antwort erst nach dem Zeitlimit kommt. Ob das Formular dann zuklappt,
 *   entscheidet die Oberfläche durch Vergleich mit den Eingaben.
 *
 * speichern() während eines laufenden Versuchs merkt sich den neuesten Stand und schickt
 * ihn danach. Ist der laufende Versuch gelungen und der neueste Stand inhaltlich gleich
 * (ohne «gespeichert»), wird er nicht nochmals geschickt: Doppeltes Tippen speichert einmal.
 *
 * @param {{ schreiben: (schluessel: string, dokument: object) => Promise<void>,
 *   melden: (zustand: object) => void, wartezeitMs?: number,
 *   zeitgeber?: { setTimeout: Function, clearTimeout: Function } }} optionen
 */
export function rueckmeldungSpeichererErstellen({
  schreiben, melden, wartezeitMs = SPEICHERN_WARTEZEIT_MS, zeitgeber = globalThis,
}) {
  let laeuft = false;
  let vorgemerkt = null; // neuester Stand, der nach dem laufenden Versuch kommt

  function senden(schluessel, dokument) {
    laeuft = true;
    let fehlerGemeldet = false;
    let uhr = null;
    melden({ zustand: 'speichert', schluessel });
    const fehlerMelden = () => {
      if (fehlerGemeldet) return;
      fehlerGemeldet = true;
      melden({ zustand: 'fehler', schluessel });
    };
    uhr = zeitgeber.setTimeout(() => {
      uhr = null;
      fehlerMelden();
    }, wartezeitMs);

    const beenden = (gelungen) => {
      if (uhr !== null) zeitgeber.clearTimeout(uhr);
      uhr = null;
      laeuft = false;
      if (gelungen) melden({ zustand: 'gespeichert', schluessel, dokument });
      else fehlerMelden();
      const naechster = vorgemerkt;
      vorgemerkt = null;
      if (naechster === null) return;
      const gleich = gelungen && inhaltText(schluessel, dokument) !== null
        && inhaltText(schluessel, dokument) === inhaltText(naechster.schluessel, naechster.dokument);
      if (!gleich) senden(naechster.schluessel, naechster.dokument);
    };

    Promise.resolve()
      .then(() => schreiben(schluessel, dokument))
      .then(() => beenden(true), () => beenden(false));
  }

  function speichern(schluessel, dokument) {
    if (laeuft) {
      vorgemerkt = { schluessel, dokument };
      melden({ zustand: 'speichert', schluessel });
      return;
    }
    senden(schluessel, dokument);
  }

  return { speichern };
}
