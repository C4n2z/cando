// Gewichtsvorschlag aus früheren Rückmeldungen (Spec 006, Abschnitt 2).
// Reine Funktionen, ohne Oberfläche und ohne Datenspeicher. Das Datum der
// Einheit wird übergeben. Die App ändert nie den Plan, sie rechnet nur.
//
// Ablauf: rueckmeldungenOrdnen macht aus den Dokumenten eine Liste, neueste
// zuerst. schmerzenStand und gewichtVorschlagen lesen diese Liste.
// Vorsicht geht vor: Was sich nicht lesen lässt, macht nie mehr Gewicht.
import { istDatum } from './datum.js';
import { NBSP, zahlKurz } from './format.js';
import { rueckmeldungPruefen, rueckmeldungSchluessel } from './rueckmeldung.js';
import { istObjekt, zehntel } from './schritt.js';
import { schrittUebung } from './uebung.js';

/** Gewicht höchstens, auch nach «+» (in Zehntel-kg). */
const HOECHSTENS_ZEHNTEL = 5000;
/** Ohne «steigerung» gilt 1 kg als Stufe (in Zehntel-kg). */
const STUFE_OHNE = 10;
/** Älter als so viele Tage: höchstens gleich viel. */
const ALT_TAGE = 28;
const TAG_MS = 24 * 60 * 60 * 1000;

const kgText = (kg) => `${zahlKurz(kg)}${NBSP}kg`;
const tageZwischen = (von, bis) => Math.round((Date.parse(`${bis}T00:00:00Z`) - Date.parse(`${von}T00:00:00Z`)) / TAG_MS);
const DATUM_IM_SCHLUESSEL = /^rueckmeldung\/(\d{4}-\d{2}-\d{2})_/;

/**
 * Reihenfolge, neueste zuerst. Am selben Tag (Entscheid von Can):
 * - Unlesbares steht zuoberst: Es könnte später gespeichert sein, darum gilt es als neuer.
 * - Mit gültigem «gespeichert» ist neuer als ohne. Beide gültig: der spätere ist neuer.
 * - Sonst entscheidet der Schlüssel: der alphabetisch grössere gilt als neuer.
 */
function neuerZuerst(a, b) {
  if (a.datum !== b.datum) return a.datum < b.datum ? 1 : -1;
  const aUnklar = a.rueckmeldung === null;
  if (aUnklar !== (b.rueckmeldung === null)) return aUnklar ? -1 : 1;
  if ((a.gespeichert === null) !== (b.gespeichert === null)) return a.gespeichert === null ? 1 : -1;
  if (a.gespeichert !== null) {
    const unterschied = Date.parse(b.gespeichert) - Date.parse(a.gespeichert);
    if (unterschied !== 0) return unterschied;
  }
  if (a.schluessel === b.schluessel) return 0;
  return a.schluessel < b.schluessel ? 1 : -1;
}

/**
 * true, wenn sich zwei lesbare Rückmeldungen nicht sicher ordnen lassen: gleicher
 * Tag und beide ohne gültigen Zeitpunkt oder beide mit demselben Zeitpunkt.
 */
function reihenfolgeUnklar(a, b) {
  if (a.datum !== b.datum || a.rueckmeldung === null || b.rueckmeldung === null) return false;
  if (a.gespeichert === null || b.gespeichert === null) return a.gespeichert === b.gespeichert;
  return Date.parse(a.gespeichert) === Date.parse(b.gespeichert);
}

/**
 * Ordnet die Dokumente aus dem Datenspeicher: [{ schluessel, daten }].
 * Ergebnis, neueste zuerst: [{ datum, schluessel, gespeichert, rueckmeldung }].
 * - Lesbar: rueckmeldung ist die geprüfte Rückmeldung. Nur, wenn der Schlüssel genau
 *   zu Datum und einheitId passt.
 * - Unklar (zu neu, unlesbar oder Schlüssel passt nicht): rueckmeldung ist null,
 *   das Datum kommt aus dem Schlüssel.
 * - Lässt sich auch aus dem Schlüssel kein Datum lesen, fällt der Eintrag weg.
 */
export function rueckmeldungenOrdnen(eintraege) {
  if (!Array.isArray(eintraege)) return [];
  const liste = [];
  for (const eintrag of eintraege) {
    if (!istObjekt(eintrag) || typeof eintrag.schluessel !== 'string') continue;
    const { schluessel } = eintrag;
    const geprueft = rueckmeldungPruefen(eintrag.daten);
    const rueckmeldung = geprueft.zustand === 'ok' ? geprueft.rueckmeldung : null;
    if (rueckmeldung !== null && rueckmeldungSchluessel(rueckmeldung.datum, rueckmeldung.einheitId) === schluessel) {
      liste.push({ datum: rueckmeldung.datum, schluessel, gespeichert: rueckmeldung.gespeichert, rueckmeldung });
      continue;
    }
    const datum = DATUM_IM_SCHLUESSEL.exec(schluessel)?.[1];
    if (istDatum(datum)) liste.push({ datum, schluessel, gespeichert: null, rueckmeldung: null });
  }
  return liste.sort(neuerZuerst);
}

/**
 * Stand von «Schmerzen oder krank» bis und mit bisDatum, egal wie alt.
 * - { zustand: 'ja', datum }: die neueste klare Meldung sagt ja.
 * - { zustand: 'nein' }: die neueste klare Meldung sagt nein, und nichts Neueres ist unbekannt.
 * - { zustand: 'unklar' }: kein Ja, aber vor dem Nein steht Unbekanntes.
 * Unbekannt (schmerzen null oder unlesbar) beendet nie eine frühere Meldung.
 * Ohne gültiges bisDatum: unklar.
 * Bei unklarer Reihenfolge zählen die Schmerzen (Entscheide von Can).
 */
export function schmerzenStand(liste, bisDatum) {
  // Ohne gültiges Datum lässt sich nichts sagen: nie «nein» erfinden
  if (!istDatum(bisDatum)) return { zustand: 'unklar' };
  const relevant = Array.isArray(liste) ? liste.filter((eintrag) => eintrag.datum <= bisDatum) : [];
  let unbekanntNeuer = false;
  for (let i = 0; i < relevant.length;) {
    const gruppe = [relevant[i]];
    for (i += 1; i < relevant.length && reihenfolgeUnklar(gruppe[0], relevant[i]); i += 1) gruppe.push(relevant[i]);
    const werte = gruppe.map((eintrag) => eintrag.rueckmeldung?.schmerzen ?? null);
    if (werte.includes(true)) return { zustand: 'ja', datum: gruppe[0].datum };
    if (werte.includes(false)) return { zustand: unbekanntNeuer || werte.includes(null) ? 'unklar' : 'nein' };
    unbekanntNeuer = true;
  }
  return { zustand: unbekanntNeuer ? 'unklar' : 'nein' };
}

/** Texte zur Spanne aus der Rückmeldung «letzte», zum Beispiel 6 bis 8. */
function mitteText(von, bis) {
  return bis - 1 === von ? `${von}` : `${von} bis ${bis - 1}`;
}

function spanneText(von, bis) {
  if (bis !== null) return ` mit ${von} bis ${bis} Wiederholungen`;
  return von !== null ? ` mit ${von} Wiederholungen` : '';
}

/**
 * 5 % weniger, gerundet auf das nächste Vielfache der Stufe (genau halb: aufrunden). Ist das nicht
 * tiefer als das letzte Gewicht, gilt das grösste Vielfache darunter. In Zehntel-kg.
 * Entscheid Can: «immer tiefer», statt «mindestens eine Stufe tiefer» aus der Spec.
 */
function wenigerZehntel(kg10, stufe10) {
  const ziel = Math.floor((2 * kg10 * 95 + 100 * stufe10) / (200 * stufe10)) * stufe10;
  if (ziel < kg10) return ziel;
  return Math.floor((kg10 - 1) / stufe10) * stufe10;
}

/** Schritt A: das Gewicht nach der Tabelle, in Zehntel-kg, mit Grund. */
function tabelle(letzte, vorletzte, steigerung) {
  const kg10 = Math.round(letzte.kg * 10);
  const davor = `Letztes Mal ${kgText(letzte.kg)}`;
  const gleichesKg = vorletzte !== undefined && vorletzte.kg === letzte.kg;
  switch (letzte.ergebnis) {
    case 'oben':
      return {
        kg10: steigerung === null ? kg10 : kg10 + Math.round(steigerung * 10),
        richtung: steigerung === null ? 'gleich' : 'mehr',
        grund: steigerung === null ? `${davor}, alle Sätze ${letzte.bis}. Darum gleich viel.`
          : `${davor}, alle Sätze ${letzte.bis}. Darum ${kgText(steigerung)} mehr.`,
        gleichGrund: `${davor}, alle Sätze ${letzte.bis}. Darum gleich viel.`,
      };
    case 'mitte':
      return {
        kg10, richtung: 'gleich', grund: `${davor}, ${mitteText(letzte.von, letzte.bis)} Wiederholungen. Darum gleich viel.`,
      };
    case 'unten': {
      const erstesMal = { kg10, richtung: 'gleich', grund: `${davor}, unter ${letzte.von} Wiederholungen. Darum nochmals gleich viel.` };
      // «Zweimal» nur mit gleicher Spanne: sonst stimmt «zweimal unter 6» nicht
      const zweimal = gleichesKg && vorletzte.ergebnis === 'unten' && vorletzte.von === letzte.von && vorletzte.bis === letzte.bis;
      if (!zweimal) return erstesMal;
      const stufe10 = steigerung === null ? STUFE_OHNE : Math.round(steigerung * 10);
      const neu = wenigerZehntel(kg10, stufe10);
      if (neu < stufe10) return erstesMal;
      return { kg10: neu, richtung: 'weniger', grund: `Zweimal unter ${letzte.von} Wiederholungen mit ${kgText(letzte.kg)}. Darum weniger.` };
    }
    case 'nicht':
      if (gleichesKg && vorletzte.ergebnis === 'nicht') {
        return { kg10, richtung: 'gleich', grund: `Zweimal nicht geschafft mit ${kgText(letzte.kg)}. Darum nicht mehr.` };
      }
      return { kg10, richtung: 'gleich', grund: `${davor}.` };
    default:
      return { kg10, richtung: 'gleich', grund: `${davor}.` };
  }
}

/**
 * Gewichtsvorschlag für einen einzelnen Schritt oder Teil (roh, aus dem Plan).
 * Zählt nur Rückmeldungen an Tagen vor einheitDatum; Schmerzen und Unlesbares
 * auch am Tag der Einheit.
 * - null: keine «uebung», kein «gewicht» oder keine frühere Rückmeldung dazu.
 *   Dann bleiben «?» und der Satz zum Startgewicht.
 * - { art: 'plan', hinweis }: Der Plan nennt ein Gewicht, es gilt. hinweis ist
 *   «Letztes Mal 6 kg.», wenn das gemeldete Gewicht abweicht, sonst null.
 * - { art: 'vorschlag', kg, grund }: Der Plan nennt kein Gewicht.
 * Hat sich die Anzahl der Gewichte geändert (fehlend zählt als 1), gibt es weder
 * Vorschlag noch Hinweis: 20 kg in einer Hand sind nicht 20 kg pro Hand.
 */
export function gewichtVorschlagen({ schritt, einheitDatum, liste }) {
  const plan = schrittUebung(schritt);
  if (plan === null) return null;
  return uebungVorschlagen({ uebung: plan, planKg: zehntel(schritt.gewicht.kg), einheitDatum, liste });
}

/**
 * Wie gewichtVorschlagen, aber für eine Übung aus uebungenSammeln (uebung.js), zum Beispiel
 * für das Formular. «planKg» ist das Gewicht aus dem Plan oder null; ohne Angabe gilt uebung.kg.
 */
export function uebungVorschlagen({ uebung: plan, planKg = plan?.kg ?? null, einheitDatum, liste }) {
  if (!istObjekt(plan) || !istDatum(einheitDatum) || !Array.isArray(liste)) return null;

  // Die zwei neuesten Rückmeldungen zu dieser Übung, vor dem Tag der Einheit
  const frueher = [];
  let unlesbarNeuer = false;
  for (const eintrag of liste) {
    if (eintrag.datum > einheitDatum) continue;
    if (eintrag.rueckmeldung === null) {
      if (frueher.length === 0) unlesbarNeuer = true;
      continue;
    }
    if (eintrag.datum === einheitDatum) continue;
    // Steht eine Übung doppelt darin, gilt der letzte Eintrag
    const treffer = eintrag.rueckmeldung.uebungen.filter((u) => u.uebung === plan.uebung).at(-1);
    if (treffer !== undefined) frueher.push({ ...treffer, datum: eintrag.datum });
    if (frueher.length === 2) break;
  }
  const [letzte, vorletzte] = frueher;
  if (letzte === undefined) return null;
  const gleicheAnzahl = (letzte.anzahl ?? 1) === (plan.anzahl ?? 1);

  if (planKg !== null) {
    return { art: 'plan', hinweis: gleicheAnzahl && letzte.kg !== planKg ? `Letztes Mal ${kgText(letzte.kg)}.` : null };
  }
  if (!gleicheAnzahl) return null;

  const a = tabelle(letzte, vorletzte, plan.steigerung);
  if (a.richtung === 'weniger') return { art: 'vorschlag', kg: a.kg10 / 10, grund: a.grund };

  const davor = `Letztes Mal ${kgText(letzte.kg)}`;
  const alter = tageZwischen(letzte.datum, einheitDatum);
  const schmerzen = schmerzenStand(liste, einheitDatum).zustand;
  const spanneGeaendert = plan.von !== letzte.von || plan.bis !== letzte.bis;
  // Regel «nie mehr» und der erste zutreffende Grund
  let grund = null;
  if (schmerzen === 'ja') grund = `${davor}. Du hast Schmerzen oder krank gemeldet, darum nicht mehr.`;
  else if (schmerzen === 'unklar') grund = `${davor}. Ob du noch Schmerzen hast oder krank bist, ist unklar, darum nicht mehr.`;
  else if (unlesbarNeuer) grund = `${davor}. Eine neuere Rückmeldung lässt sich nicht lesen, darum nicht mehr.`;
  else if (alter > ALT_TAGE) grund = `${davor} vor ${Math.floor(alter / 7)} Wochen. Beginne eher leichter.`;
  else if (spanneGeaendert) grund = `${davor}${spanneText(letzte.von, letzte.bis)}.`;

  const zuViel = a.kg10 > HOECHSTENS_ZEHNTEL;
  if (a.richtung === 'mehr' && (grund !== null || zuViel)) {
    return { art: 'vorschlag', kg: letzte.kg, grund: grund ?? a.gleichGrund };
  }
  return { art: 'vorschlag', kg: a.kg10 / 10, grund: grund ?? a.grund };
}
