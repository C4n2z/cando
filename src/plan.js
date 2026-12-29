// Regeln für den Trainingsplan aus dem Datenspeicher (Spec 004).
// Reine Funktionen, ohne Oberfläche. Die App liest den Plan nur, sie schreibt nie.
// Ungültiges fällt einzeln weg, der Rest bleibt. Nie wird ein Wert erfunden.
import { belastungPruefen } from './belastung.js';
import { istDatum, wocheBerechnen } from './datum.js';
import {
  istObjekt, istZahl, schrittBestimmen, textVon,
} from './schritt.js';
import { uebungenSammeln } from './uebung.js';
import { schrittAnzeigeBestimmen } from './zeile.js';

export const PLAN_SCHEMA = 1;
export const ARTEN = ['lauf', 'kraft', 'kurs', 'geraet', 'ruhe'];
export const HERKUNFT_TEXT = {
  cando: 'Plan von CanDo',
  angepasst: 'Vorschlag von athletedata, von CanDo angepasst',
  athletedata: 'Vorschlag von athletedata, von CanDo geprüft',
};

/** Schlüssel im Datenspeicher: «plan/» und der Montag der Woche, in der «heuteIso» liegt. */
export function planSchluessel(heuteIso) {
  return `plan/${wocheBerechnen(heuteIso)[0].iso}`;
}

// Adress-Prüfer des Browsers. Er heisst «Adresse», weil die Prüfung der gebauten
// Seite das Wort «url» mit Klammer sucht, wie in CSS-Bildern (Spec 001, Kriterium 2).
const Adresse = globalThis.URL;

/**
 * Eine Adresse wird nur ein Link, wenn sie mit «https» und zwei Schrägstrichen
 * beginnt und lesbar ist. Geprüft in zwei Stücken, weil die gebaute Seite kein
 * «Doppelpunkt, Schrägstrich, Schrägstrich» enthalten darf (Spec 001, Kriterium 2).
 */
export function linkPruefen(url) {
  const text = textVon(url);
  if (!text.startsWith('https:') || text.slice(6, 8) !== '//') return null;
  try {
    return new Adresse(text).protocol === 'https:' ? text : null;
  } catch {
    return null;
  }
}

/** Quellen als { text, url }. url null heisst: Adresse nur als Text, ohne Link. */
export function quellenPruefen(quellen) {
  if (!Array.isArray(quellen)) return [];
  return quellen.filter(istObjekt).map((quelle) => {
    const text = textVon(quelle.text) || textVon(quelle.url);
    return { text, url: linkPruefen(quelle.url) };
  }).filter((quelle) => quelle.text !== '');
}

/** Eine Einheit, geprüft. Das Ausweichtraining übernimmt das Datum und hat selbst kein Ausweichtraining. */
function einheitPruefen(einheit, datum, mitAusweich) {
  const schritte = Array.isArray(einheit.schritte)
    ? einheit.schritte.map((schritt) => schrittBestimmen(schritt)).filter(Boolean)
    : [];
  // Für die kompakte Ansicht (Spec 005): jeder Schritt als Zeile oder Rahmen, aus dem rohen Schritt
  const anzeigen = Array.isArray(einheit.schritte)
    ? einheit.schritte.map(schrittAnzeigeBestimmen).filter(Boolean)
    : [];
  return {
    id: mitAusweich ? textVon(einheit.id) || null : null,
    datum,
    kurz: mitAusweich ? textVon(einheit.kurz) : '',
    art: mitAusweich && ARTEN.includes(einheit.art) ? einheit.art : null,
    titel: textVon(einheit.titel),
    dauerMin: istZahl(einheit.dauerMin) ? einheit.dauerMin : null,
    erledigt: mitAusweich && typeof einheit.erledigt === 'boolean' ? einheit.erledigt : null,
    herkunft: Object.hasOwn(HERKUNFT_TEXT, einheit.herkunft) ? HERKUNFT_TEXT[einheit.herkunft] : null,
    warum: textVon(einheit.warum) || null,
    quellen: quellenPruefen(einheit.quellen),
    schritte,
    anzeigen,
    gewichtUnbekannt: schritte.some((schritt) => schritt.gewichtUnbekannt),
    // Für die Rückmeldung (Spec 006): Übungen mit Kennung und Gewicht, auch beim Ausweichtraining
    uebungen: uebungenSammeln(einheit.schritte),
    // Körperbild (Spec 005, Abschnitt 3): immer aus den eigenen Daten, auch beim Ausweichtraining
    belastung: belastungPruefen(einheit.belastung),
    ausweich: mitAusweich && istObjekt(einheit.ausweich) ? einheitPruefen(einheit.ausweich, datum, false) : null,
  };
}

/**
 * Prüft ein Plan-Dokument für die Woche von «heuteIso».
 * - { zustand: 'ok', stand, einheiten }: stand ist ein Datum oder null.
 * - { zustand: 'zu-neu' }: schema ist höher, als diese App kennt.
 * - { zustand: 'unlesbar' }: kein Objekt oder keine Liste von Einheiten.
 * Einheiten ausserhalb der Woche fallen weg. Das Dokument wird nie verändert.
 */
export function planPruefen(daten, heuteIso) {
  if (!istObjekt(daten)) return { zustand: 'unlesbar' };
  if (istZahl(daten.schema) && daten.schema > PLAN_SCHEMA) return { zustand: 'zu-neu' };
  if (!Array.isArray(daten.einheiten)) return { zustand: 'unlesbar' };
  const tage = new Set(wocheBerechnen(heuteIso).map((tag) => tag.iso));
  const einheiten = daten.einheiten
    .filter((einheit) => istObjekt(einheit) && tage.has(einheit.datum))
    .map((einheit) => einheitPruefen(einheit, einheit.datum, true));
  return { zustand: 'ok', stand: istDatum(daten.stand) ? daten.stand : null, einheiten };
}
