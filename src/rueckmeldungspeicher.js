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

/** Meldung eines Versuchs. «von» (die Kennung des Formulars) nur, wenn es eine gibt. */
function meldung(versuch, zustand, mehr = {}) {
  const neu = { zustand, schluessel: versuch.schluessel, ...mehr };
  if (versuch.von !== undefined) neu.von = versuch.von;
  return neu;
}

/**
 * Speichert Rückmeldungen, immer nur eine gleichzeitig. «melden» bekommt jeden neuen Zustand:
 * - { zustand: 'speichert', schluessel }: ein Versuch läuft oder ist vorgemerkt.
 * - { zustand: 'fehler', schluessel }: Fehler oder «wartezeitMs» ohne Antwort. Pro Versuch einmal.
 * - { zustand: 'gespeichert', schluessel, dokument }: dieses Dokument ist gespeichert,
 *   auch wenn die Antwort erst nach dem Zeitlimit kommt. Ob das Formular dann zuklappt,
 *   entscheidet die Oberfläche durch Vergleich mit den Eingaben.
 *
 * Jedes speichern() ist ein eigener Versuch mit eigener Uhr, auch wenn er noch warten muss.
 * Läuft schon ein Versuch, wird der neue vorgemerkt: pro Einheit nur der neueste Stand,
 * aber jede Einheit für sich, damit keine still verloren geht. Vorgemerkte Stände gehen
 * danach der Reihe nach hinaus. Wartet für eine Einheit schon ein neuerer Stand, meldet
 * ein älterer Versuch dieser Einheit kein «fehler» mehr: Dann zählt die Uhr des neueren.
 * Ist ein Versuch gelungen und der vorgemerkte Stand derselben Einheit inhaltlich gleich
 * (ohne «gespeichert»), wird er nicht nochmals geschickt: Doppeltes Tippen speichert einmal,
 * auch wenn andere Einheiten dazwischen warten. Ist er anders, meldet er gleich nach
 * «gespeichert» wieder «speichert», mit neuer Uhr ab dann, und später «gespeichert» oder
 * «fehler», auch wenn er vorher schon «fehler» gemeldet hatte.
 *
 * speichern(schluessel, dokument, von): «von» ist eine beliebige Kennung, zum Beispiel des Formulars.
 * Sie steht in jeder Meldung dieses Versuchs, damit die Oberfläche Meldungen eines verworfenen
 * Formulars erkennt. Ohne «von» haben die Meldungen kein solches Feld. verwerfen(schluessel) lässt
 * den wartenden Stand einer Einheit weg (siehe dort).
 *
 * @param {{ schreiben: (schluessel: string, dokument: object) => Promise<void>,
 *   melden: (zustand: object) => void, wartezeitMs?: number,
 *   zeitgeber?: { setTimeout: Function, clearTimeout: Function } }} optionen
 */
export function rueckmeldungSpeichererErstellen({
  schreiben, melden, wartezeitMs = SPEICHERN_WARTEZEIT_MS, zeitgeber = globalThis,
}) {
  let laufend = null; // der Versuch, der gerade geschrieben wird
  const vorgemerkt = new Map(); // Schlüssel → neuester wartender Versuch dieser Einheit

  function uhrStoppen(versuch) {
    if (versuch.uhr !== null) zeitgeber.clearTimeout(versuch.uhr);
    versuch.uhr = null;
  }

  function fehlerMelden(versuch) {
    if (versuch.fehlerGemeldet) return;
    const neuester = vorgemerkt.get(versuch.schluessel);
    if (neuester !== undefined && neuester !== versuch) return; // dessen Uhr meldet selbst
    versuch.fehlerGemeldet = true;
    melden(meldung(versuch, 'fehler'));
  }

  function gleicherInhalt(a, b) {
    const text = inhaltText(a.schluessel, a.dokument);
    return text !== null && text === inhaltText(b.schluessel, b.dokument);
  }

  /** Neue Uhr stellen; läuft sie ab, meldet der Versuch «fehler». */
  function uhrStellen(versuch) {
    uhrStoppen(versuch);
    versuch.uhr = zeitgeber.setTimeout(() => {
      versuch.uhr = null;
      fehlerMelden(versuch);
    }, wartezeitMs);
  }

  /**
   * Nach «gespeichert» für einen älteren Stand derselben Einheit zeigt die Oberfläche nicht
   * mehr, wie es dem neueren geht. Er meldet darum wieder «speichert», bekommt eine neue Uhr
   * und darf wieder einmal «fehler» melden.
   */
  function neuMelden(versuch) {
    versuch.fehlerGemeldet = false;
    uhrStellen(versuch); // vor «melden»: ersetzt ein speichern() daraus ihn, stoppt es diese Uhr
    melden(meldung(versuch, 'speichert'));
  }

  /** Nach einem gelungenen Versuch: den wartenden Stand derselben Einheit weglassen oder neu melden. */
  function wartendenNachErfolg(versuch) {
    const naechster = vorgemerkt.get(versuch.schluessel);
    if (naechster === undefined) return;
    if (gleicherInhalt(versuch, naechster)) {
      vorgemerkt.delete(versuch.schluessel);
      uhrStoppen(naechster); // gleicher Inhalt ist schon gespeichert
      return;
    }
    neuMelden(naechster);
  }

  function senden(versuch) {
    laufend = versuch;
    Promise.resolve()
      .then(() => schreiben(versuch.schluessel, versuch.dokument))
      .then(() => beenden(versuch, true), () => beenden(versuch, false));
  }

  function beenden(versuch, gelungen) {
    uhrStoppen(versuch);
    // «laufend» bleibt gesetzt, bis klar ist, was als Nächstes kommt. So wird ein
    // speichern() direkt aus «melden» vorgemerkt und läuft nicht neben dem nächsten.
    if (gelungen) {
      melden(meldung(versuch, 'gespeichert', { dokument: versuch.dokument }));
      wartendenNachErfolg(versuch);
    } else {
      fehlerMelden(versuch);
    }
    laufend = null;
    const erster = vorgemerkt.entries().next();
    if (erster.done) return;
    const [schluessel, naechster] = erster.value;
    vorgemerkt.delete(schluessel);
    senden(naechster);
  }

  function speichern(schluessel, dokument, von) {
    const versuch = { schluessel, dokument, von, uhr: null, fehlerGemeldet: false };
    const alt = vorgemerkt.get(schluessel);
    if (alt !== undefined) uhrStoppen(alt); // wird gleich durch den neuesten Stand ersetzt
    melden(meldung(versuch, 'speichert'));
    uhrStellen(versuch);
    if (laufend !== null) {
      vorgemerkt.set(schluessel, versuch);
      return;
    }
    senden(versuch);
  }

  /**
   * Den wartenden (vorgemerkten) Stand dieser Einheit weglassen, zum Beispiel nach «Verwerfen».
   * Er geht nie hinaus, und seine Uhr meldet nichts. Ein laufender Versuch lässt sich nicht
   * aufhalten: Er meldet weiter «gespeichert» oder «fehler». Andere Einheiten bleiben, wie sie sind.
   */
  function verwerfen(schluessel) {
    const wartend = vorgemerkt.get(schluessel);
    if (wartend === undefined) return;
    uhrStoppen(wartend);
    vorgemerkt.delete(schluessel);
  }

  return { speichern, verwerfen };
}
