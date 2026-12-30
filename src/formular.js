// Regeln für das Formular «Feedback» nach dem Training (Spec 006, Abschnitte 1 und 4).
// Reine Funktionen, ohne Oberfläche und ohne Datenspeicher. Angezeigt wird ab 6-4b.
//
// Vorausgefüllt wird nur, was es schon gibt: eine gespeicherte Rückmeldung, das Gewicht
// aus dem Plan oder der Vorschlag aus vorschlag.js. Ein Ergebnis kommt nur aus einer
// gespeicherten Rückmeldung. So wird ein vorausgefülltes Gewicht allein nie gespeichert.
import { NBSP, zahlKurz } from './format.js';
import {
  KG_FEHLER, NOTIZ_HOECHSTENS, ergebnisPasst, kgLesen, rueckmeldungPruefen, rueckmeldungSchluessel,
} from './rueckmeldung.js';
import { istObjekt } from './schritt.js';
import { kennungPruefen } from './uebung.js';
import { uebungVorschlagen } from './vorschlag.js';

export const FEEDBACK_GEBEN = 'Feedback geben';
export const FEEDBACK_AENDERN = 'Feedback ändern';
export const GESPERRT_LADEN = 'Dein Feedback wird geladen.';
/** Eigene Auslegung: Die Spec nennt für den Ladefehler keinen Satz beim Knopf. Mit nächstem Schritt. */
export const GESPERRT_FEHLER = 'Dein früheres Feedback lässt sich gerade nicht laden. Versuch es später nochmals.';
export const GESPERRT_ZU_NEU = 'Dieses Feedback braucht eine neuere Version der App.';
export const KOMMA_FEHLER = 'Gib höchstens eine Stelle nach dem Komma ein.';
export const ERGEBNIS_FEHLT = 'Tippe noch an, wie es ging, oder leere das Feld.';
export const ERLEDIGT_WORT = 'Erledigt';

/** Mitte einer Spanne: 6 bis 8 → «6 bis 7», 8 bis 9 → «8». */
const mitteText = (von, bis) => (bis - 1 === von ? `${von}` : `${von} bis ${bis - 1}`);

/**
 * Ergebnisse zum Antippen, gemeint ist der schwächste Satz.
 * Mit Spanne (bis ist eine Zahl): unten, mitte, oben. Ohne Spanne: nicht, geschafft.
 */
export function ergebnisWahl(von, bis) {
  if (Number.isInteger(von) && Number.isInteger(bis) && von < bis) {
    return [
      { wert: 'unten', text: `unter ${von}` },
      { wert: 'mitte', text: mitteText(von, bis) },
      { wert: 'oben', text: `alle Sätze ${bis}` },
    ];
  }
  return [{ wert: 'nicht', text: 'nicht geschafft' }, { wert: 'geschafft', text: 'geschafft' }];
}

/** Ids, die an einem Tag mehr als einmal vorkommen. Dort gibt es keinen Knopf. */
export function doppelteIds(einheitenDesTags) {
  const gesehen = new Set();
  const doppelt = new Set();
  for (const einheit of Array.isArray(einheitenDesTags) ? einheitenDesTags : []) {
    const id = kennungPruefen(einheit?.id);
    if (id === null) continue;
    if (gesehen.has(id)) doppelt.add(id);
    gesehen.add(id);
  }
  return doppelt;
}

/**
 * Die gespeicherte Rückmeldung zu «schluessel» im Stand der Seite.
 * { zustand: 'keine' | 'zu-neu' | 'ok', rueckmeldung? }. Unlesbares zählt wie keine
 * (eigene Auslegung: sonst liesse es sich nie mehr reparieren). Passen Datum oder
 * einheitId nicht zum Schlüssel, gilt es als unlesbar.
 */
function bestehendeSuchen(daten, schluessel) {
  const eintrag = (Array.isArray(daten) ? daten : []).filter((e) => istObjekt(e) && e.schluessel === schluessel).at(-1);
  if (eintrag === undefined) return { zustand: 'keine' };
  const geprueft = rueckmeldungPruefen(eintrag.daten);
  if (geprueft.zustand === 'zu-neu') return { zustand: 'zu-neu' };
  if (geprueft.zustand !== 'ok') return { zustand: 'keine' };
  const { datum, einheitId } = geprueft.rueckmeldung;
  if (rueckmeldungSchluessel(datum, einheitId) !== schluessel) return { zustand: 'keine' };
  return { zustand: 'ok', rueckmeldung: geprueft.rueckmeldung };
}

/**
 * Knopf «Feedback geben» bei einer Einheit, oder null, wenn es keinen gibt:
 * an kommenden Tagen, bei «Ruhe», ohne gültige id und wenn die id am Tag doppelt ist.
 * - einheit: geprüft aus planPruefen (plan.js)
 * - stand: Stand der Rückmeldungen, { zustand: 'laden' | 'fehler' } oder { zustand: 'da', daten }
 * Ergebnis: { schluessel, text, gesperrt: null | Satz, bestehend: Rückmeldung | null }.
 * Gesperrt ist er, solange geladen wird, nach einem Ladefehler und bei höherem schema.
 */
export function feedbackKnopfBestimmen({ einheit, tagIso, heuteIso, doppelt = new Set(), stand }) {
  if (!istObjekt(einheit) || typeof tagIso !== 'string' || tagIso > heuteIso) return null;
  if (einheit.art === 'ruhe') return null;
  const id = kennungPruefen(einheit.id);
  if (id === null || doppelt.has(id)) return null;
  const schluessel = rueckmeldungSchluessel(tagIso, id);
  if (schluessel === null) return null;
  const knopf = (text, gesperrt, bestehend = null) => ({ schluessel, text, gesperrt, bestehend });
  if (stand?.zustand !== 'da') return knopf(FEEDBACK_GEBEN, stand?.zustand === 'laden' ? GESPERRT_LADEN : GESPERRT_FEHLER);
  const bestehend = bestehendeSuchen(stand.daten, schluessel);
  if (bestehend.zustand === 'zu-neu') return knopf(FEEDBACK_AENDERN, GESPERRT_ZU_NEU);
  if (bestehend.zustand === 'ok') return knopf(FEEDBACK_AENDERN, null, bestehend.rueckmeldung);
  return knopf(FEEDBACK_GEBEN, null);
}

/**
 * Was bei einer Einheit mit gespeicherter Rückmeldung steht: das Wort «Erledigt» und ruhig
 * zum Beispiel «Ausweichtraining» und «Anstrengung 7 von 10». Gilt vor «erledigt» aus dem Plan.
 * Spec 007: Ohne Rückmeldung, aber mit Auswertung («mitAuswertung») steht «Erledigt» ohne ruhige Angaben.
 * Reihenfolge: Rückmeldung vor Auswertung vor «erledigt» aus dem Plan (null heisst: der Plan entscheidet).
 */
export function erledigtBestimmen(bestehend, mitAuswertung = false) {
  if (!istObjekt(bestehend)) return mitAuswertung === true ? { wort: ERLEDIGT_WORT, ruhig: [] } : null;
  const ruhig = [];
  if (bestehend.ausweich === true) ruhig.push('Ausweichtraining');
  if (Number.isInteger(bestehend.anstrengung)) ruhig.push(`Anstrengung ${bestehend.anstrengung} von 10`);
  return { wort: ERLEDIGT_WORT, ruhig };
}

/**
 * Kurs oder Ausweichtraining? Gibt es eine gespeicherte Rückmeldung, entscheidet ihr «ausweich»,
 * auch an vergangenen Tagen. Sonst die Wahl bei «Kurs fällt aus?». Ohne Ausweichtraining im Plan
 * gilt immer der Kurs. Ergebnis: { ausweich, quelle }, quelle ist die Einheit mit den Übungen.
 */
export function formularQuelleBestimmen({ einheit, bestehend = null, gewaehlt = false }) {
  const hatAusweich = istObjekt(einheit?.ausweich);
  const ausweich = hatAusweich && (istObjekt(bestehend) ? bestehend.ausweich === true : gewaehlt === true);
  return { ausweich, quelle: ausweich ? einheit.ausweich : einheit };
}

/** Name der Ergebnisgruppe für Vorlesegeräte, mit der Einheit «Wiederholungen». */
const gruppenName = (uebung) => (uebung.bis !== null
  ? `Wiederholungen im schwächsten Satz, ${uebung.name}` : `Geschafft?, ${uebung.name}`);

/**
 * Gewicht vorausfüllen: gespeicherte Rückmeldung, sonst Plan, sonst Vorschlag, sonst leer.
 * Die gespeicherte Übung gilt nur bei gleicher Anzahl Gewichte (fehlend zählt als 1): 20 kg in
 * einer Hand sind nicht 20 kg pro Hand. Ihr Ergebnis gilt nur bei genau gleicher Spanne, sonst
 * würde «oben» bei 6 bis 8 still zu «alle Sätze 10» bei 8 bis 10.
 * Ein ungültiges Gewicht im Plan (zum Beispiel 600 kg) ist hier null: Es liesse sich nicht
 * speichern, darum gilt dann der gekennzeichnete Vorschlag oder ein leeres Feld (eigene Auslegung).
 */
function gewichtStart(uebung, gespeichert, { liste, datum }) {
  if (gespeichert !== undefined && (gespeichert.anzahl ?? 1) === (uebung.anzahl ?? 1)) {
    const gleicheSpanne = (gespeichert.von ?? null) === uebung.von && (gespeichert.bis ?? null) === uebung.bis;
    const ergebnis = gleicheSpanne && ergebnisPasst(gespeichert.ergebnis, uebung.bis !== null) ? gespeichert.ergebnis : null;
    // Andere Spanne: Das Ergebnis lässt sich nicht abbilden, die Übung geht unverändert mit
    const behalten = gleicheSpanne ? null : gespeichert;
    return { kgText: zahlKurz(gespeichert.kg), ergebnis, herkunft: 'rueckmeldung', grund: null, behalten };
  }
  // Andere Anzahl: ebenso
  const behalten = gespeichert ?? null;
  if (uebung.kg !== null) return { kgText: zahlKurz(uebung.kg), ergebnis: null, herkunft: 'plan', grund: null, behalten };
  const vorschlag = uebungVorschlagen({ uebung, planKg: null, einheitDatum: datum, liste });
  if (vorschlag?.art === 'vorschlag') {
    return { kgText: zahlKurz(vorschlag.kg), ergebnis: null, herkunft: 'vorschlag', grund: vorschlag.grund, behalten };
  }
  return { kgText: '', ergebnis: null, herkunft: null, grund: null, behalten };
}

/**
 * Startwerte des Formulars.
 * - quelle: Kurs oder Ausweichtraining aus formularQuelleBestimmen, mit «uebungen»
 * - bestehend: gespeicherte Rückmeldung oder null
 * - liste: geordnete Rückmeldungen aus rueckmeldungenOrdnen, für den Vorschlag
 * - datum: Tag der Einheit
 * Ergebnis: { eingaben, zeilen }. eingaben passt zu rueckmeldungErstellen. Pro Zeile:
 * uebung, name, proHand, steigerung, ergebnisse, gruppe (Name für Vorlesegeräte),
 * herkunft ('rueckmeldung' | 'plan' | 'vorschlag' | null), grund beim Vorschlag,
 * startKgText (der vorausgefüllte Text, für vorschlagZeigen) und gespeichert: die gespeicherte
 * Übung, wenn das Formular sie nicht genau abbilden kann (andere Spanne oder Anzahl), sonst null.
 * Sie geht beim Speichern unverändert mit, solange in der Zeile kein Ergebnis gewählt ist.
 */
export function formularStartwerte({ quelle, bestehend = null, liste = [], datum }) {
  const alt = istObjekt(bestehend) ? bestehend : null;
  const uebungen = Array.isArray(quelle?.uebungen) ? quelle.uebungen : [];
  const gewichte = {};
  const zeilen = uebungen.map((uebung) => {
    const gespeichert = alt?.uebungen.filter((u) => u.uebung === uebung.uebung).at(-1);
    const start = gewichtStart(uebung, gespeichert, { liste, datum });
    gewichte[uebung.uebung] = { kgText: start.kgText, ergebnis: start.ergebnis };
    return {
      uebung: uebung.uebung,
      name: uebung.name,
      proHand: uebung.anzahl === 2,
      steigerung: uebung.steigerung,
      ergebnisse: ergebnisWahl(uebung.von, uebung.bis),
      gruppe: gruppenName(uebung),
      herkunft: start.herkunft,
      grund: start.grund,
      startKgText: start.kgText,
      gespeichert: start.behalten,
    };
  });
  return {
    eingaben: {
      anstrengung: alt?.anstrengung ?? null,
      schmerzen: alt?.schmerzen === true,
      notiz: alt?.notiz ?? '',
      gewichte,
    },
    zeilen,
  };
}

/**
 * «Vorschlag» und Grund unter dem Feld: { grund } nur, solange im Feld genau das vorgeschlagene
 * Gewicht steht («52,5» und «52.5» sind gleich). Nach «−», «+» oder einem anderen Wert null,
 * denn der Grund passt immer zum gezeigten Gewicht.
 */
export function vorschlagZeigen(zeile, kgText) {
  if (!istObjekt(zeile) || zeile.herkunft !== 'vorschlag') return null;
  const jetzt = kgLesen(kgText);
  return jetzt !== null && jetzt === kgLesen(zeile.startKgText) ? { grund: zeile.grund } : null;
}

/**
 * true, wenn zwei Texte im Feld dasselbe Gewicht meinen: beide gültig und gleich («50», «50,0»,
 * «50.0» und «50 kg» sind gleich) oder ohne Leerzeichen am Rand genau gleich.
 */
export function gleichesGewicht(a, b) {
  const textA = typeof a === 'string' ? a.trim() : '';
  const textB = typeof b === 'string' ? b.trim() : '';
  const kgA = kgLesen(textA);
  return (kgA !== null && kgA === kgLesen(textB)) || textA === textB;
}

/**
 * Gewichts-Regel von Can: true, wenn kein Ergebnis gewählt ist, das Feld nicht leer ist und das
 * Gewicht vom vorausgefüllten Wert (zeile.startKgText) abweicht. Dann wird nicht gespeichert.
 * Leer oder unverändert ohne Ergebnis: false, die Übung fällt still weg wie bisher.
 * Auch ungültiger Text weicht ab: Ohne Ergebnis gibt es keine Meldung zum Gewicht selbst.
 */
export function ergebnisFehlt(zeile, eingabe) {
  if (!istObjekt(zeile) || !istObjekt(eingabe) || eingabe.ergebnis) return false;
  const text = typeof eingabe.kgText === 'string' ? eingabe.kgText.trim() : '';
  return text !== '' && !gleichesGewicht(text, zeile.startKgText);
}

/** Gespeicherte Übung im Speicherformat: anzahl, von und bis nur, wenn bekannt. */
export function uebungWieGespeichert({ uebung, name, kg, anzahl = null, von = null, bis = null, ergebnis }) {
  const eintrag = { uebung, name, kg };
  if (anzahl !== null) eintrag.anzahl = anzahl;
  if (von !== null) eintrag.von = von;
  if (bis !== null) eintrag.bis = bis;
  eintrag.ergebnis = ergebnis;
  return eintrag;
}

/**
 * Ruhiger Satz bei einer Zeile mit «gespeichert», zum Beispiel «Gespeichert: 50 kg mit 6 bis 8
 * Wiederholungen.» oder «Gespeichert: 20 kg pro Hand.». null ohne gespeicherte Übung.
 */
export function gespeichertText(gespeichert) {
  if (!istObjekt(gespeichert) || typeof gespeichert.kg !== 'number') return null;
  let text = `Gespeichert: ${zahlKurz(gespeichert.kg)}${NBSP}kg`;
  if ((gespeichert.anzahl ?? 1) === 2) text += ' pro Hand';
  const von = gespeichert.von ?? null;
  const bis = gespeichert.bis ?? null;
  if (von !== null && bis !== null) text += ` mit ${von} bis ${bis} Wiederholungen`;
  else if (von !== null) text += ` mit ${von} Wiederholungen`;
  return `${text}.`;
}

/**
 * Die Übungen zum Speichern, in der Reihenfolge des Formulars.
 * - zeilen: aus formularStartwerte; gewichte: die Eingaben pro Übung
 * - erstellt: «uebungen» aus rueckmeldungErstellen (nur Zeilen mit gültigem Gewicht und Ergebnis)
 * - bestehend: gespeicherte Rückmeldung oder null
 * Pro Zeile: Mit Ergebnis gilt die Zeile. Ohne Ergebnis geht «gespeichert» unverändert mit (das
 * Formular konnte die Übung nicht genau abbilden), sonst fällt sie weg (bewusst abgewählt).
 * Gespeicherte Übungen, die im Formular nicht vorkommen, gehen am Ende unverändert mit.
 * So geht nie eine bestätigte Übung still verloren, und nie kommt ein Gewicht ohne Ergebnis dazu.
 */
export function uebungenZumSpeichern({ zeilen, gewichte, erstellt, bestehend = null }) {
  const liste = [];
  for (const zeile of zeilen) {
    const neu = erstellt.find((u) => u.uebung === zeile.uebung);
    if (neu !== undefined && gewichte[zeile.uebung]?.ergebnis) liste.push(neu);
    else if (zeile.gespeichert) liste.push(uebungWieGespeichert(zeile.gespeichert));
  }
  const imFormular = new Set(zeilen.map((z) => z.uebung));
  const alte = istObjekt(bestehend) && Array.isArray(bestehend.uebungen) ? bestehend.uebungen : [];
  for (const alt of alte) if (!imFormular.has(alt.uebung)) liste.push(uebungWieGespeichert(alt));
  return liste;
}

const HOECHSTENS_ZEHNTEL = 5000;
const MINDESTENS_ZEHNTEL = 5;

/**
 * «−» oder «+» (richtung -1 oder 1): neuer Text im Feld, oder null, wenn sich nichts ändert.
 * Stufe ist «steigerung», sonst 1 kg. Leeres Feld und «+»: eine Stufe. Leeres Feld und «−»
 * und ungültiger Text: null, damit nichts Getipptes still verschwindet. Immer 0,5 bis 500 kg.
 */
export function kgSchritt(kgText, steigerung, richtung) {
  const stufe10 = Math.round((typeof steigerung === 'number' && steigerung > 0 ? steigerung : 1) * 10);
  const leer = typeof kgText !== 'string' || kgText.trim() === '';
  let neu;
  if (leer) {
    if (richtung !== 1) return null;
    neu = stufe10;
  } else {
    const kg = kgLesen(kgText);
    if (kg === null) return null;
    const alt = Math.round(kg * 10);
    neu = alt + (richtung === 1 ? stufe10 : -stufe10);
    neu = Math.min(HOECHSTENS_ZEHNTEL, Math.max(MINDESTENS_ZEHNTEL, neu));
    if (neu === alt) return null;
  }
  return zahlKurz(neu / 10);
}

/** Meldung beim Gewicht oder null, wenn es gültig ist. «50,25» bekommt einen eigenen Satz. */
export function kgFehlerText(kgText) {
  if (kgLesen(kgText) !== null) return null;
  if (typeof kgText === 'string' && /^\s*\d+[.,]\d{2,}\s*(kg)?\s*$/i.test(kgText)) return KOMMA_FEHLER;
  return KG_FEHLER;
}

/** Meldung bei der Notiz oder null. Gezählt in Zeichen, wie rueckmeldungErstellen. */
export function notizFehlerText(notiz) {
  const zuViel = (typeof notiz === 'string' ? [...notiz].length : 0) - NOTIZ_HOECHSTENS;
  return zuViel > 0 ? `${zuViel} Zeichen zu viel. Kürze die Notiz.` : null;
}

/** Satzzeichen, vor denen nie ein Leerzeichen eingefügt wird. */
const SATZZEICHEN_AM_ANFANG = /^[.,;:!?…)\]»]/;

/**
 * Gesprochenes ans Ende der Notiz (Spec 006, Abschnitt 5). Die Schnittstelle «dictation» kennt
 * getippte Änderungen nicht: Ein Stück direkt nach Getipptem kann ohne Leerzeichen kommen.
 * - Leerzeichen am Anfang des Stücks fallen weg, wenn die Notiz leer ist oder auf Leerraum endet.
 * - Ein Leerzeichen kommt genau dann dazu, wenn «getipptSeither» (Can hat seit dem letzten gesprochenen
 *   Stück getippt, oder es ist das erste Stück) und die Notiz nicht leer ist, nicht auf Leerraum endet
 *   und das Stück weder mit Leerraum noch mit einem Satzzeichen beginnt.
 * - Zwischen zwei gesprochenen Stücken ohne Tippen fügt die App nichts ein.
 * Gibt den Teil zurück, der angefügt wird (leer, wenn nichts dazukommt).
 */
export function gesprochenAnfuegen(alt, text, getipptSeither) {
  const notiz = typeof alt === 'string' ? alt : '';
  const stueck = typeof text === 'string' ? text : '';
  if (notiz === '' || /\s$/.test(notiz)) return stueck.replace(/^\s+/, '');
  if (getipptSeither && stueck !== '' && !/^\s/.test(stueck) && !SATZZEICHEN_AM_ANFANG.test(stueck)) return ` ${stueck}`;
  return stueck;
}

/** true, wenn zwei Dokumente bis auf «gespeichert» gleich sind («Der frühere Stand ist gespeichert.»). */
export function gleicherStand(a, b) {
  if (!istObjekt(a) || !istObjekt(b)) return false;
  const ohneZeit = ({ gespeichert: _zeit, ...rest }) => JSON.stringify(rest);
  return ohneZeit(a) === ohneZeit(b);
}

// Spec 006, Abschnitt 4 (Teil 6-5b): Nachfrage, bevor offene Eingaben verloren gehen
export const NACHFRAGE_FRAGE = 'Eingaben verwerfen?';
const NACHFRAGE_SAETZE = Object.freeze({
  normal: 'Deine Eingaben sind nicht gespeichert.',
  speichert: 'Dein Feedback wird gerade gespeichert. Verwerfen schliesst nur das Formular.',
  letzte: 'Deine letzten Änderungen sind nicht gespeichert.',
});

/**
 * true, wenn Can seit dem Öffnen etwas geändert hat: Anstrengung, Schmerzen, Notiz oder bei einer
 * Übung Ergebnis oder Gewicht. «50» und «50,0» sind dasselbe Gewicht (gleichesGewicht). Wer eine
 * Eingabe zurück auf den Startwert stellt, hat nichts geändert. Fehlt etwas, gilt es als geändert.
 * - start: die Eingaben beim Öffnen (eine Kopie, siehe formularStartwerte)
 * - eingaben: die Eingaben jetzt
 * - zeilen: die Zeilen «Gewichte» aus formularStartwerte
 */
export function eingabenGeaendert({ start, eingaben, zeilen = [] }) {
  if (!istObjekt(start) || !istObjekt(eingaben)) return true;
  if (start.anstrengung !== eingaben.anstrengung || start.schmerzen !== eingaben.schmerzen
    || start.notiz !== eingaben.notiz) return true;
  return zeilen.some((zeile) => {
    const vorher = start.gewichte?.[zeile.uebung];
    const jetzt = eingaben.gewichte?.[zeile.uebung];
    if (!istObjekt(vorher) || !istObjekt(jetzt)) return true;
    return vorher.ergebnis !== jetzt.ergebnis || !gleichesGewicht(vorher.kgText, jetzt.kgText);
  });
}

/**
 * Satz unter «Eingaben verwerfen?» (Wortlaut von Can):
 * - Speichern läuft mit genau diesen Eingaben: «Dein Feedback wird gerade gespeichert. …»
 * - Speichern läuft und seit dem Senden geändert, oder es läuft nichts, aber ein älterer Stand
 *   ist gespeichert («Der frühere Stand ist gespeichert.»): «Deine letzten Änderungen sind
 *   nicht gespeichert.»
 * - sonst: «Deine Eingaben sind nicht gespeichert.»
 */
export function nachfrageSatz({ speichert = false, geaendertSeitSenden = false, frueherGespeichert = false } = {}) {
  if (speichert) return geaendertSeitSenden ? NACHFRAGE_SAETZE.letzte : NACHFRAGE_SAETZE.speichert;
  return frueherGespeichert ? NACHFRAGE_SAETZE.letzte : NACHFRAGE_SAETZE.normal;
}
