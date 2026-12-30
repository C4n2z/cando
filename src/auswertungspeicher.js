// Liest die Auswertungen der gezeigten Woche aus dem Datenspeicher (Spec 007, Abschnitt 4).
// Die App liest nur: Hier stehen nur claude.use, collection, where und get, nie set, update oder
// delete. Wie eine Auswertung in den Datenspeicher kommt, ist nicht Teil dieser Spec.
// «karten» wird erst gelesen, wenn eine Auswertung mit Strecke aufgeht (Teil 7-5, kartenLesen).
// Ohne Oberfläche, damit es sich einzeln testen lässt. Inhalte kommen nie in die Konsole.
import { istDatum, tageVerschieben } from './datum.js';

const SAMMLUNG = 'auswertung';
const KARTEN = 'karten';

/**
 * Liest die Auswertungen der Woche ab «montagIso» (Montag bis Sonntag).
 * Ergebnis: { zustand: 'da', daten: [{ schluessel, daten }] }. Die Dokumente werden nicht verändert.
 * Wirft bei Fehlern, ohne Datenspeicher (lokal oder `null` von claude.use) und wenn die Antwort leer
 * ist und nur aus dem Zwischenspeicher kommt (`metadata.fromCache`): Dann ist nicht sicher, dass es
 * keine Auswertungen gibt (wie bei den Rückmeldungen in Spec 006).
 * @param {{ use: Function } | undefined} claude
 * @param {string} montagIso zum Beispiel «2026-12-28»
 */
export async function auswertungenLesen(claude, montagIso) {
  if (!istDatum(montagIso)) throw new Error('Ungültiger Montag');
  if (typeof claude?.use !== 'function') throw new Error('Kein Datenspeicher in dieser Umgebung');
  const db = await claude.use('db');
  if (!db) throw new Error('Keine Verbindung zum Datenspeicher');
  const snap = await db.collection(SAMMLUNG).where('datum', '>=', montagIso).get();
  if (!Array.isArray(snap?.docs)) throw new Error('Antwort ohne Dokumente');
  if (snap.docs.length === 0 && snap.metadata?.fromCache === true) {
    throw new Error('Auswertungen nur im Zwischenspeicher gesucht');
  }
  // Nur die Woche: Das Datum steht vorne in der Kennung des Dokuments («<datum>_<id>»).
  // Ob es zum Inhalt passt, prüft auswertungPruefen.
  const sonntag = tageVerschieben(montagIso, 6);
  const daten = snap.docs
    .filter((doc) => doc?.exists === true && typeof doc.id === 'string')
    .filter((doc) => {
      const datum = doc.id.slice(0, 10);
      return datum >= montagIso && datum <= sonntag;
    })
    .map((doc) => ({ schluessel: `${SAMMLUNG}/${doc.id}`, daten: doc.data() }));
  return { zustand: 'da', daten };
}

/**
 * Liest alle Kartenbilder aus «karten» (Spec 007, Abschnitt 3). Nur lesen, nie schreiben.
 * Ergebnis: [{ schluessel: «karten/<kennung>», daten }], unverändert. Geprüft wird in kartenbild.js.
 * Wirft wie auswertungenLesen: ohne Datenspeicher, bei Fehlern und bei einer leeren Antwort nur aus
 * dem Zwischenspeicher.
 * @param {{ use: Function } | undefined} claude
 */
export async function kartenLesen(claude) {
  if (typeof claude?.use !== 'function') throw new Error('Kein Datenspeicher in dieser Umgebung');
  const db = await claude.use('db');
  if (!db) throw new Error('Keine Verbindung zum Datenspeicher');
  const snap = await db.collection(KARTEN).get();
  if (!Array.isArray(snap?.docs)) throw new Error('Antwort ohne Dokumente');
  if (snap.docs.length === 0 && snap.metadata?.fromCache === true) {
    throw new Error('Karten nur im Zwischenspeicher gesucht');
  }
  return snap.docs
    .filter((doc) => doc?.exists === true && typeof doc.id === 'string')
    .map((doc) => ({ schluessel: `${KARTEN}/${doc.id}`, daten: doc.data() }));
}
