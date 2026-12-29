// Regeln für die Belastung einer Einheit (Spec 005, Abschnitt 3).
// Reine Funktionen, ohne Oberfläche. Die App berechnet keine Belastung, sie
// prüft nur das freiwillige Feld «belastung» aus dem Plan und macht daraus Worte.
// Ungültiges fällt einzeln weg. Nie wird ein Wert erfunden.
import { istObjekt } from './schritt.js';

/** Die Bereiche in der Reihenfolge der Spec. In dieser Reihenfolge stehen sie auch in Worten. */
export const BEREICHE = [
  { schluessel: 'brust', wort: 'Brust' },
  { schluessel: 'bauch', wort: 'Bauch' },
  { schluessel: 'schultern', wort: 'Schultern' },
  { schluessel: 'bizeps', wort: 'Bizeps' },
  { schluessel: 'trizeps', wort: 'Trizeps' },
  { schluessel: 'unterarme', wort: 'Unterarme' },
  { schluessel: 'ruecken', wort: 'Rücken' },
  { schluessel: 'unterruecken', wort: 'unterer Rücken' },
  { schluessel: 'gesaess', wort: 'Gesäss' },
  { schluessel: 'oberschenkel', wort: 'Oberschenkel' },
  { schluessel: 'beinrueckseite', wort: 'Beinrückseite' },
  { schluessel: 'waden', wort: 'Waden' },
];

/** Steht immer ruhig unter den Worten, wenn es ein Körperbild gibt. */
export const BELASTUNG_SATZ = 'Grobe Einschätzung, keine Messung.';

/** 2 heisst «viel», 1 heisst «etwas». Alles andere gilt nicht. */
const STUFE_VIEL = 2;
const STUFE_ETWAS = 1;

/**
 * Prüft das Feld «belastung» einer Einheit.
 * - null, wenn es fehlt, kein Objekt ist oder kein Bereich gültig ist.
 *   Dann gibt es keine Figuren, keine Worte und keinen Satz.
 * - Sonst { stufen, viel, etwas, worte }:
 *   stufen: alle 12 Bereiche mit 0 (nicht belastet), 1 (etwas) oder 2 (viel),
 *   viel und etwas: die Worte der Bereiche in der Reihenfolge der Spec,
 *   worte: «Viel: …» und «Etwas: …», eine Zeile fehlt, wenn sie leer wäre.
 * Gültig ist nur die Zahl 1 oder 2. Unbekannte Bereiche fallen weg.
 * Das Dokument wird nie verändert.
 */
export function belastungPruefen(roh) {
  if (!istObjekt(roh)) return null;
  const stufen = {};
  const viel = [];
  const etwas = [];
  for (const { schluessel, wort } of BEREICHE) {
    const wert = Object.hasOwn(roh, schluessel) ? roh[schluessel] : undefined;
    if (wert === STUFE_VIEL) viel.push(wort);
    else if (wert === STUFE_ETWAS) etwas.push(wort);
    stufen[schluessel] = wert === STUFE_VIEL || wert === STUFE_ETWAS ? wert : 0;
  }
  if (viel.length === 0 && etwas.length === 0) return null;
  const worte = [];
  if (viel.length > 0) worte.push(`Viel: ${viel.join(', ')}`);
  if (etwas.length > 0) worte.push(`Etwas: ${etwas.join(', ')}`);
  return { stufen, viel, etwas, worte };
}
