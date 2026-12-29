// Regeln für Kraftübungen im Plan (Spec 006, Aufbau der Daten).
// Reine Funktionen, ohne Oberfläche. Ein Schritt kann eine «uebung» (feste
// Kennung über die Wochen) und eine «steigerung» (kg pro Stufe) haben.
// Ungültiges wird null. Gewicht und Steigerung werden nie gerundet oder
// erfunden. Nur «anzahl» wird wie in der Anzeige auf eine ganze Zahl gerundet
// (ganz aus schritt.js), damit Formular und Plan dasselbe sagen.
import {
  OHNE_BESCHREIBUNG, bereichPruefen, ganz, istObjekt, istZahl, textVon,
} from './schritt.js';

export const KG_MINDESTENS = 0.5;
export const KG_HOECHSTENS = 500;

/** Höchstens eine Nachkommastelle. Kleine Rechenfehler wie bei 0.1 + 0.2 zählen nicht. */
const hoechstensZehntel = (x) => Math.abs(x * 10 - Math.round(x * 10)) < 1e-6;
/** Entfernt nur Rechenfehler, nie eine echte Stelle: 52.50000000001 → 52.5. */
const sauber = (x) => Math.round(x * 10) / 10;

/**
 * Kennung aus a-z, 0-9 und «-», 1 bis 40 Zeichen, sonst null. Nichts wird
 * umgebaut: «Bankdruecken» oder « bank » sind ungültig.
 * Gilt für «uebung» und für die «id» einer Einheit bei der Rückmeldung.
 */
export function kennungPruefen(x) {
  return typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x) ? x : null;
}

/** Steigerung in kg pro Stufe: 0,5 bis 20 mit höchstens einer Nachkommastelle, sonst null. */
export function steigerungPruefen(x) {
  if (!istZahl(x) || !hoechstensZehntel(x)) return null;
  const wert = sauber(x);
  return wert >= 0.5 && wert <= 20 ? wert : null;
}

/** true, wenn x ein Gewicht von 0,5 bis 500 kg mit höchstens einer Nachkommastelle ist. */
export function kgGueltig(x) {
  return istZahl(x) && hoechstensZehntel(x) && sauber(x) >= KG_MINDESTENS && sauber(x) <= KG_HOECHSTENS;
}

/**
 * Eine Übung für das Formular aus einem Schritt oder Teil.
 * kg: das Gewicht aus dem Plan, nur wenn gültig, sonst null.
 * von/bis: aus «wiederholungen». bis ist null, wenn es keine Spanne gibt.
 */
function uebungAusSchritt(schritt, uebung) {
  const wdh = bereichPruefen(schritt.wiederholungen);
  return {
    uebung,
    name: textVon(schritt.text) || OHNE_BESCHREIBUNG,
    kg: kgGueltig(schritt.gewicht.kg) ? sauber(schritt.gewicht.kg) : null,
    anzahl: ganz(schritt.gewicht.anzahl),
    von: wdh ? wdh[0] : null,
    bis: wdh && wdh.length === 2 ? wdh[1] : null,
    steigerung: steigerungPruefen(schritt.steigerung),
  };
}

/**
 * Die Übung eines einzelnen Schritts oder Teils, wie in uebungenSammeln, oder null
 * ohne gültige «uebung» oder ohne «gewicht». Für den Gewichtsvorschlag: Jeder
 * Schritt wird einzeln gerechnet, auch wenn die «uebung» mehrmals vorkommt.
 */
export function schrittUebung(schritt) {
  if (!istObjekt(schritt) || !istObjekt(schritt.gewicht)) return null;
  const uebung = kennungPruefen(schritt.uebung);
  return uebung === null ? null : uebungAusSchritt(schritt, uebung);
}

/**
 * Die Übungen einer Einheit für die Rückmeldung, aus den rohen Schritten.
 * Jeder Schritt und jeder Teil (eine Ebene tief) mit gültiger «uebung» und
 * einem «gewicht». Kommt eine «uebung» mehrmals vor, zählt der letzte Schritt,
 * an seiner Stelle.
 */
export function uebungenSammeln(schritte) {
  if (!Array.isArray(schritte)) return [];
  const gefunden = new Map();
  for (const schritt of schritte.filter(istObjekt)) {
    const teile = Array.isArray(schritt.teile) ? schritt.teile.filter(istObjekt) : [];
    for (const kandidat of [schritt, ...teile]) {
      const eintrag = schrittUebung(kandidat);
      if (eintrag === null) continue;
      // Löschen und neu setzen: so steht die Übung an der Stelle des letzten Schritts
      gefunden.delete(eintrag.uebung);
      gefunden.set(eintrag.uebung, eintrag);
    }
  }
  return [...gefunden.values()];
}
